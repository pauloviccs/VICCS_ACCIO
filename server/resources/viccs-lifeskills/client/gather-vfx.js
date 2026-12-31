// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Orquestrador Client-Side de VFX/SFX de Coleta (Niagara Real)
// Arquivo: server/resources/viccs-lifeskills/client/gather-vfx.js
// Regras:
//  - ZERO geometria amadora no gathering (somente Fx.spawn Niagara real)
//  - ZERO paths de ability quebrados (evita Asset load failed)
//  - Auto-equipa varinha silenciosamente via localPlayer.wand.equip()
//  - Magia na ponta da varinha ao mirar nó (setSelectionGlow): Lumos sutil, throttle >= 220ms, zero fala/Spells.castRecord
//  - Gate rígido de áudio: só toca Wwise se isAudioAllowed() e volume > 0
//  - Sempre passa owner válido em hmpAudio.sounds.play; NUNCA passa volume
//  - Bloqueio explícito contra stinger proibido de baú (ver FORBIDDEN_SFX)
//  - Cleanup completo em stop() / cancel() (zero vazamento de handle)
//  - Gancho futuro Degrau 1: tryEquipFocusProp(ritual)
// ═══════════════════════════════════════════════════════════════

'use strict';

(function initGatherVfxModule(root) {
    const RESOURCE_NAME = 'viccs-lifeskills';
    const AUDIO_OWNER = Object.freeze({ resource: RESOURCE_NAME, id: 'gather-vfx' });
    const FORBIDDEN_SFX = new Set(['com_38_chest_appearing_stinger']);

    const VFX_LUMOS_MUZZLE = '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle';
    const VFX_FIREFLIES = '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies';
    const VFX_INCENDO_IMPACT = '/Game/VFX/Particles/Magic/Incendo/VFX_NS_Incendo_Impact_AOE.VFX_NS_Incendo_Impact_AOE';
    const VFX_ACCIO_AOE = '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE';
    const VFX_DUST_MOTES = '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local';

    const SELECTION_GLOW_SCALE = 0.42;
    const SELECTION_THROTTLE_MS = 220;

    // Offsets em cm no referencial UE left-handed:
    // forward = (cos(yaw), sin(yaw), 0), right = (-sin(yaw), cos(yaw), 0)
    const MUZZLE_OFFSETS = Object.freeze({
        selection: Object.freeze({ forward: 26, right: 26, z: 74 }),
        channel: Object.freeze({ forward: 56, right: 22, z: 106 }),
    });

    const CHAIN_PROFILES = Object.freeze({
        herbology: Object.freeze({
            chain: 'herbology',
            fx: Object.freeze({
                channel: Object.freeze([
                    Object.freeze({ path: VFX_LUMOS_MUZZLE, scale: 0.55, at: 'muzzle' }),
                    Object.freeze({ path: VFX_FIREFLIES, scale: 0.65, at: 'lerp', t: 0.45 }),
                    Object.freeze({ path: VFX_FIREFLIES, scale: 0.82, at: 'ground' }),
                ]),
                complete: Object.freeze([
                    Object.freeze({ path: VFX_FIREFLIES, scale: 0.95, at: 'target' }),
                    Object.freeze({ path: VFX_FIREFLIES, scale: 0.72, at: 'lerp', t: 0.65 }),
                    Object.freeze({ path: VFX_LUMOS_MUZZLE, scale: 0.55, at: 'target' }),
                ]),
                extra: Object.freeze({ path: VFX_FIREFLIES, scale: 0.68 }),
            }),
            sfx: Object.freeze({
                channel: Object.freeze({ event: 'lumos_cast', duration: 0.9 }),
                complete: Object.freeze({ event: 'diffindo_whoosh', duration: 1.2 }),
            }),
            targetHeightOffset: 38,
        }),
        mining: Object.freeze({
            chain: 'mining',
            fx: Object.freeze({
                channel: Object.freeze([
                    Object.freeze({ path: VFX_LUMOS_MUZZLE, scale: 0.6, at: 'muzzle' }),
                    Object.freeze({ path: VFX_DUST_MOTES, scale: 0.72, at: 'lerp', t: 0.55 }),
                    Object.freeze({
                        path: VFX_INCENDO_IMPACT,
                        fallbackPath: VFX_ACCIO_AOE,
                        scale: 0.35,
                        at: 'target',
                    }),
                ]),
                complete: Object.freeze([
                    Object.freeze({
                        path: VFX_INCENDO_IMPACT,
                        fallbackPath: VFX_ACCIO_AOE,
                        scale: 0.55,
                        at: 'target',
                    }),
                    Object.freeze({ path: VFX_DUST_MOTES, scale: 0.88, at: 'ground' }),
                    Object.freeze({ path: VFX_LUMOS_MUZZLE, scale: 0.6, at: 'muzzle' }),
                ]),
                extra: Object.freeze({ path: VFX_DUST_MOTES, scale: 0.65 }),
            }),
            sfx: Object.freeze({
                channel: Object.freeze({ event: 'diffindo_cast', duration: 1.1 }),
                complete: Object.freeze({ event: 'diffindo_impact', duration: 1.3 }),
            }),
            targetHeightOffset: 64,
        }),
        woodcutting: Object.freeze({
            chain: 'woodcutting',
            fx: Object.freeze({
                channel: Object.freeze([
                    Object.freeze({ path: VFX_LUMOS_MUZZLE, scale: 0.58, at: 'muzzle' }),
                    Object.freeze({ path: VFX_DUST_MOTES, scale: 0.78, at: 'ground' }),
                    Object.freeze({ path: VFX_ACCIO_AOE, scale: 0.55, at: 'lerp', t: 0.6 }),
                ]),
                complete: Object.freeze([
                    Object.freeze({ path: VFX_ACCIO_AOE, scale: 0.82, at: 'target' }),
                    Object.freeze({ path: VFX_ACCIO_AOE, scale: 0.62, at: 'lerp', t: 0.5 }),
                    Object.freeze({ path: VFX_DUST_MOTES, scale: 0.9, at: 'ground' }),
                ]),
                extra: Object.freeze({ path: VFX_ACCIO_AOE, scale: 0.58 }),
            }),
            sfx: Object.freeze({
                channel: Object.freeze({ event: 'diffindo_pulse', duration: 1.0 }),
                complete: Object.freeze({
                    event: 'accio_pull',
                    duration: 1.4,
                    stopEvent: 'accio_loop_stop_motion',
                }),
            }),
            targetHeightOffset: 42,
        }),
    });

    const RITUAL_SCALES = Object.freeze({
        hand: Object.freeze({
            mode: 'hand',
            fxScale: 1.0,
            extraPulses: 0,
        }),
        orbit: Object.freeze({
            mode: 'orbit',
            fxScale: 1.08,
            extraPulses: 1,
        }),
        wand_only: Object.freeze({
            mode: 'wand_only',
            fxScale: 1.18,
            extraPulses: 2,
        }),
    });

    function normalizeChain(rawSkill) {
        const value = String(rawSkill || '').trim().toLowerCase();
        if (!value) return null;
        if (value === 'herbology' || value === 'herbs' || value === 'herbologia' || value === 'potions') {
            return 'herbology';
        }
        if (value === 'mining' || value === 'mineração' || value === 'mineracao' || value === 'ore' || value === 'blacksmithing') {
            return 'mining';
        }
        if (value === 'woodcutting' || value === 'wood' || value === 'lenha' || value === 'carpentry') {
            return 'woodcutting';
        }
        return null;
    }

    function resolveRitualScale(payload) {
        const rawMode = String(payload?.ritual?.mode || payload?.mode || '').trim().toLowerCase();
        if (rawMode && RITUAL_SCALES[rawMode]) return RITUAL_SCALES[rawMode];
        const tier = Number(payload?.tier ?? payload?.ritual?.tier ?? 1) || 1;
        if (tier >= 5) return RITUAL_SCALES.wand_only;
        if (tier >= 3) return RITUAL_SCALES.orbit;
        return RITUAL_SCALES.hand;
    }

    function toVec3(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        const z = Number(raw.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        return { x, y, z };
    }

    function lerpVec3(a, b, t) {
        const k = Math.max(0, Math.min(1, Number(t) || 0));
        return {
            x: a.x + (b.x - a.x) * k,
            y: a.y + (b.y - a.y) * k,
            z: a.z + (b.z - a.z) * k,
        };
    }

    function parseJsonSafe(raw, fallback = {}) {
        if (typeof raw === 'string') {
            try {
                const parsed = JSON.parse(raw || '{}');
                return parsed && typeof parsed === 'object' ? parsed : fallback;
            } catch (_) {
                return fallback;
            }
        }
        return raw && typeof raw === 'object' ? raw : fallback;
    }

    function createGatherVfxController(options = {}) {
        const lp = options.localPlayer !== undefined
            ? options.localPlayer
            : (typeof LocalPlayer !== 'undefined' ? LocalPlayer : null);
        const fxApi = options.fx !== undefined
            ? options.fx
            : (typeof Fx !== 'undefined' ? Fx : null);
        const audioApi = options.audio !== undefined
            ? options.audio
            : (typeof Audio !== 'undefined' ? Audio : null);
        const hmpAudioApi = options.hmpAudio !== undefined ? options.hmpAudio : null;
        const logger = options.logger || null;
        const isAudioAllowedFn = typeof options.isAudioAllowed === 'function'
            ? options.isAudioAllowed
            : () => true;
        const getAudioVolumeFn = typeof options.getAudioVolume === 'function'
            ? options.getAudioVolume
            : null;
        const setTimeoutFn = typeof options.setTimeoutFn === 'function' ? options.setTimeoutFn : setTimeout;
        const clearTimeoutFn = typeof options.clearTimeoutFn === 'function' ? options.clearTimeoutFn : clearTimeout;
        const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();

        const activeFx = new Set();
        const activeSounds = new Set();
        const activeTimers = new Set();
        let sequence = 0;
        let currentSession = null;

        let selectionFxHandle = null;
        let selectionState = null;
        let lastSelectionSpawnAt = -Infinity;

        function logWarn(msg) {
            try {
                if (logger && typeof logger.warn === 'function') logger.warn(msg);
            } catch (_) {}
        }

        function scheduleTimer(fn, ms) {
            const handle = setTimeoutFn(() => {
                activeTimers.delete(handle);
                fn();
            }, ms);
            activeTimers.add(handle);
            return handle;
        }

        function clearAllTimers() {
            for (const handle of activeTimers) {
                try { clearTimeoutFn(handle); } catch (_) {}
            }
            activeTimers.clear();
        }

        function destroyHandle(handle) {
            if (handle === null || handle === undefined || handle === false) return;
            if (!fxApi || typeof fxApi.destroy !== 'function') return;
            try { fxApi.destroy(handle); } catch (_) {}
        }

        function destroyFx() {
            for (const handle of activeFx) {
                destroyHandle(handle);
            }
            activeFx.clear();
        }

        function destroySelectionGlow() {
            if (selectionFxHandle !== null && selectionFxHandle !== undefined) {
                destroyHandle(selectionFxHandle);
                selectionFxHandle = null;
            }
            selectionState = null;
        }

        function stopSounds() {
            if (hmpAudioApi?.sounds && typeof hmpAudioApi.sounds.stop === 'function') {
                for (const handle of activeSounds) {
                    try { hmpAudioApi.sounds.stop(AUDIO_OWNER, handle); } catch (_) {}
                }
            }
            activeSounds.clear();
        }

        function canPlayAudio() {
            try {
                if (!isAudioAllowedFn()) return false;
            } catch (_) {
                return false;
            }
            if (getAudioVolumeFn) {
                try {
                    const vol = Number(getAudioVolumeFn());
                    if (!Number.isFinite(vol) || vol <= 0) return false;
                } catch (_) {
                    return false;
                }
            }
            return true;
        }

        function playSfx(spec) {
            if (!spec || !spec.event) return null;
            const eventName = String(spec.event).trim();
            if (!eventName || FORBIDDEN_SFX.has(eventName.toLowerCase())) return null;
            if (!canPlayAudio()) return null;

            if (hmpAudioApi?.sounds && typeof hmpAudioApi.sounds.play === 'function') {
                const playOpts = {};
                if (Number.isFinite(Number(spec.duration)) && Number(spec.duration) > 0) {
                    playOpts.duration = Number(spec.duration);
                }
                if (spec.stopEvent) {
                    playOpts.stopEvent = String(spec.stopEvent);
                }
                try {
                    const handle = Object.keys(playOpts).length > 0
                        ? hmpAudioApi.sounds.play(AUDIO_OWNER, eventName, playOpts)
                        : hmpAudioApi.sounds.play(AUDIO_OWNER, eventName);
                    if (handle) activeSounds.add(handle);
                    return handle || null;
                } catch (err) {
                    logWarn(`gather-vfx audio.play falhou (${eventName}): ${err instanceof Error ? err.message : String(err)}`);
                    return null;
                }
            }

            if (audioApi && typeof audioApi.playSound === 'function') {
                try {
                    audioApi.playSound(eventName);
                    return eventName;
                } catch (_) {}
            }
            return null;
        }

        function ensureWandEquipped() {
            let equipped = false;
            try {
                if (lp?.wand && typeof lp.wand.isEquipped === 'function' && lp.wand.isEquipped() === false) {
                    if (typeof lp.wand.equip === 'function') {
                        lp.wand.equip();
                        equipped = true;
                    }
                }
            } catch (err) {
                logWarn(`gather-vfx ensureWandEquipped falhou: ${err instanceof Error ? err.message : String(err)}`);
            }
            return equipped;
        }

        function tryEquipFocusProp(ritual) {
            const meshPath = ritual?.equipPropReady?.meshPath ?? null;
            if (!meshPath) {
                return {
                    used: false,
                    fallbackStep: 2,
                    reason: 'no_3d_tool_mesh',
                };
            }
            return {
                used: false,
                fallbackStep: 2,
                reason: 'equip_prop_pending_mesh',
                meshPath: String(meshPath),
            };
        }

        function getPlayerOriginAndForward() {
            let origin = null;
            let yawDeg = 0;
            try {
                if (lp && typeof lp.getPosition === 'function') {
                    origin = toVec3(lp.getPosition());
                } else if (lp?.position) {
                    origin = toVec3(lp.position);
                }
            } catch (_) {}
            try {
                if (lp && typeof lp.getRotation === 'function') {
                    yawDeg = Number(lp.getRotation()?.yaw) || 0;
                }
            } catch (_) {}
            const rad = yawDeg * (Math.PI / 180);
            return {
                origin: origin || { x: 0, y: 0, z: 0 },
                forward: { x: Math.cos(rad), y: Math.sin(rad), z: 0 },
                right: { x: -Math.sin(rad), y: Math.cos(rad), z: 0 },
            };
        }

        function computeMuzzlePoint(pose = 'channel') {
            const { origin, forward, right } = getPlayerOriginAndForward();
            const resolvedPose = pose === 'selection' ? 'selection' : 'channel';
            const offset = MUZZLE_OFFSETS[resolvedPose];
            return {
                origin,
                forward,
                right,
                pose: resolvedPose,
                muzzle: {
                    x: origin.x + forward.x * offset.forward + right.x * offset.right,
                    y: origin.y + forward.y * offset.forward + right.y * offset.right,
                    z: origin.z + offset.z,
                },
            };
        }

        function resolvePoints(payload, profile) {
            const { origin, forward, right, muzzle } = computeMuzzlePoint('channel');
            const rawTarget = toVec3(payload?.position || payload?.nodePosition || payload?.targetPosition || payload?.pos);
            const target = rawTarget
                ? { x: rawTarget.x, y: rawTarget.y, z: rawTarget.z + (profile.targetHeightOffset || 0) }
                : {
                    x: origin.x + forward.x * 210,
                    y: origin.y + forward.y * 210,
                    z: origin.z + (profile.targetHeightOffset || 45),
                };
            const ground = rawTarget
                ? { x: rawTarget.x, y: rawTarget.y, z: rawTarget.z }
                : {
                    x: origin.x + forward.x * 210,
                    y: origin.y + forward.y * 210,
                    z: origin.z,
                };
            return { origin, muzzle, target, ground };
        }

        function resolveFxPos(entry, points) {
            if (entry.at === 'muzzle') return points.muzzle;
            if (entry.at === 'ground') return points.ground;
            if (entry.at === 'lerp') return lerpVec3(points.muzzle, points.target, entry.t ?? 0.5);
            return points.target;
        }

        function spawnFxAt(entry, points, ritualScale) {
            if (!fxApi || typeof fxApi.spawn !== 'function' || !entry?.path) return null;
            const pos = entry.pos || resolveFxPos(entry, points);
            const scale = (Number(entry.scale) || 1) * (ritualScale?.fxScale || 1);
            const tryPath = (assetPath) => {
                try {
                    const handle = fxApi.spawn(assetPath, {
                        x: pos.x,
                        y: pos.y,
                        z: pos.z,
                        scale,
                    });
                    if (handle === false || handle === null || handle === undefined) return null;
                    activeFx.add(handle);
                    return handle;
                } catch (_) {
                    return null;
                }
            };
            const primary = tryPath(entry.path);
            if (primary !== null) return primary;
            if (entry.fallbackPath) return tryPath(entry.fallbackPath);
            return null;
        }

        function spawnExtraTierPulses(profile, points, ritualScale) {
            const extraSpec = profile.fx?.extra;
            const extraCount = Number(ritualScale?.extraPulses) || 0;
            if (!extraSpec || extraCount <= 0) return;
            for (let i = 0; i < extraCount; i++) {
                const t = extraCount === 1 ? 0.35 : (i === 0 ? 0.28 : 0.78);
                spawnFxAt(
                    { path: extraSpec.path, fallbackPath: extraSpec.fallbackPath, scale: extraSpec.scale, at: 'lerp', t },
                    points,
                    ritualScale,
                );
            }
        }

        function setSelectionGlow(rawPayload) {
            const payload = parseJsonSafe(rawPayload, {});
            const active = Boolean(payload.active);
            const onCooldown = payload.cooldown === true;

            if (!active || onCooldown) {
                destroySelectionGlow();
                return {
                    active: false,
                    cooldown: onCooldown,
                    handle: null,
                    throttled: false,
                };
            }

            // Equipa varinha silenciosamente (ZERO Spells.castRecord, ZERO fala/áudio, ZERO playAbility)
            const wandAutoEquipped = ensureWandEquipped();
            const now = Number(nowFn());

            if (selectionFxHandle !== null && Number.isFinite(now) && (now - lastSelectionSpawnAt) < SELECTION_THROTTLE_MS) {
                return {
                    active: true,
                    cooldown: false,
                    handle: selectionFxHandle,
                    throttled: true,
                    wandAutoEquipped,
                };
            }

            if (Number.isFinite(now) && Number.isFinite(lastSelectionSpawnAt) && (now - lastSelectionSpawnAt) < SELECTION_THROTTLE_MS) {
                return {
                    active: selectionFxHandle !== null,
                    cooldown: false,
                    handle: selectionFxHandle,
                    throttled: true,
                    wandAutoEquipped,
                };
            }

            destroySelectionGlow();

            if (!fxApi || typeof fxApi.spawn !== 'function') {
                return {
                    active: false,
                    cooldown: false,
                    handle: null,
                    throttled: false,
                    wandAutoEquipped,
                };
            }

            const { muzzle } = computeMuzzlePoint('selection');
            let handle = null;
            try {
                const spawned = fxApi.spawn(VFX_LUMOS_MUZZLE, {
                    x: muzzle.x,
                    y: muzzle.y,
                    z: muzzle.z,
                    scale: SELECTION_GLOW_SCALE,
                });
                if (spawned !== false && spawned !== null && spawned !== undefined) {
                    handle = spawned;
                }
            } catch (err) {
                logWarn(`gather-vfx selectionGlow spawn falhou: ${err instanceof Error ? err.message : String(err)}`);
            }

            if (handle !== null) {
                selectionFxHandle = handle;
                lastSelectionSpawnAt = Number.isFinite(now) ? now : Date.now();
                selectionState = {
                    active: true,
                    pos: toVec3(payload.pos || payload.position || payload.nodePosition),
                    muzzle: { x: muzzle.x, y: muzzle.y, z: muzzle.z },
                    skillId: payload.skillId || null,
                    cooldown: false,
                };
            }

            return {
                active: handle !== null,
                cooldown: false,
                handle,
                throttled: false,
                wandAutoEquipped,
            };
        }

        function stop() {
            clearAllTimers();
            destroySelectionGlow();
            destroyFx();
            stopSounds();
            currentSession = null;
        }

        function cancel(reason = 'cancelled') {
            const hadSession = currentSession !== null
                || selectionFxHandle !== null
                || activeFx.size > 0
                || activeSounds.size > 0;
            stop();
            return { cancelled: hadSession, reason };
        }

        function startGather(rawPayload) {
            const payload = parseJsonSafe(rawPayload, {});
            const chain = normalizeChain(payload.skillId || payload.chain || payload.chainId);
            if (!chain) return { ok: false, reason: 'unknown_chain' };
            const profile = CHAIN_PROFILES[chain];
            const ritualScale = resolveRitualScale(payload);

            // Limpa qualquer sessão anterior (e glow de mira) antes de iniciar nova
            stop();
            sequence += 1;

            const focusResult = tryEquipFocusProp(payload.ritual);
            const wandAutoEquipped = ensureWandEquipped();
            const points = resolvePoints(payload, profile);

            currentSession = {
                id: sequence,
                chain,
                nodeId: payload.nodeId || null,
                ritualMode: ritualScale.mode,
                points,
                startedAt: nowFn(),
            };

            for (const entry of profile.fx.channel) {
                spawnFxAt(entry, points, ritualScale);
            }
            spawnExtraTierPulses(profile, points, ritualScale);
            const sfxHandle = playSfx(profile.sfx.channel);

            const maxChannelMs = Math.max(1200, Math.min(12000, Number(payload.durationMs) || 6000));
            const sessionId = sequence;
            scheduleTimer(() => {
                if (currentSession && currentSession.id === sessionId) {
                    stop();
                }
            }, maxChannelMs + 1500);

            return {
                ok: true,
                chain,
                ritualMode: ritualScale.mode,
                wandAutoEquipped,
                focusProp: focusResult,
                sfxHandle,
                shapesCount: 0,
                fxCount: activeFx.size,
            };
        }

        function completeGather(rawPayload) {
            const payload = parseJsonSafe(rawPayload, {});
            const chain = normalizeChain(payload.skillId || payload.chain || payload.chainId) || currentSession?.chain || null;
            if (!chain) {
                stop();
                return { ok: false, reason: 'unknown_chain' };
            }
            const profile = CHAIN_PROFILES[chain];
            const ritualScale = resolveRitualScale(payload);
            const points = (payload.position || payload.nodePosition || payload.targetPosition || payload.pos)
                ? resolvePoints(payload, profile)
                : (currentSession?.points || resolvePoints(payload, profile));

            // Encerra canalização anterior (fx, glow e som de loop)
            stop();
            sequence += 1;

            const sessionId = sequence;
            currentSession = {
                id: sessionId,
                chain,
                nodeId: payload.nodeId || null,
                ritualMode: ritualScale.mode,
                points,
                completing: true,
            };

            ensureWandEquipped();

            for (const entry of profile.fx.complete) {
                spawnFxAt(entry, points, ritualScale);
            }
            spawnExtraTierPulses(profile, points, ritualScale);
            const sfxHandle = playSfx(profile.sfx.complete);

            const cleanupMs = Math.max(600, Math.min(4000, Number(payload.cleanupMs) || 1600));
            scheduleTimer(() => {
                if (currentSession && currentSession.id === sessionId) {
                    stop();
                }
            }, cleanupMs);

            return {
                ok: true,
                chain,
                ritualMode: ritualScale.mode,
                sfxHandle,
                shapesCount: 0,
                fxCount: activeFx.size,
            };
        }

        function getProfile(rawSkill) {
            const chain = normalizeChain(rawSkill);
            return chain ? CHAIN_PROFILES[chain] : null;
        }

        function getState() {
            return {
                active: currentSession !== null,
                session: currentSession ? { ...currentSession } : null,
                selectionGlowActive: selectionFxHandle !== null,
                selectionState: selectionState ? { ...selectionState } : null,
                shapesCount: 0,
                fxCount: activeFx.size,
                soundsCount: activeSounds.size,
                timersCount: activeTimers.size,
            };
        }

        return Object.freeze({
            startGather,
            completeGather,
            cancel,
            stop,
            setSelectionGlow,
            ensureWandEquipped,
            tryEquipFocusProp,
            getProfile,
            getState,
        });
    }

    const exported = {
        RESOURCE_NAME,
        AUDIO_OWNER,
        CHAIN_PROFILES,
        RITUAL_SCALES,
        VFX_LUMOS_MUZZLE,
        VFX_FIREFLIES,
        VFX_INCENDO_IMPACT,
        VFX_ACCIO_AOE,
        VFX_DUST_MOTES,
        SELECTION_GLOW_SCALE,
        SELECTION_THROTTLE_MS,
        MUZZLE_OFFSETS,
        normalizeChain,
        resolveRitualScale,
        createGatherVfxController,
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    }
    if (root && typeof root === 'object') {
        root.ViccsGatherVfx = exported;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
