// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Orquestrador Client-Side de VFX/SFX de Coleta (Degrau 2)
// Arquivo: server/resources/viccs-lifeskills/client/gather-vfx.js
// Regras:
//  - Shapes.create client-local (line, ring, sphere) + Fx.spawn + playAbility
//  - Auto-equipa varinha via localPlayer.wand.equip() + ABL_WandEquip_C
//  - Gate rígido de áudio: só toca Wwise se isAudioAllowed() e volume > 0
//  - Sempre passa owner válido em hmpAudio.sounds.play; NUNCA passa volume
//  - NUNCA usa COM_38_Chest_Appearing_Stinger
//  - Cleanup completo em stop() / cancel() (zero vazamento de handle)
//  - Gancho futuro Degrau 1: tryEquipFocusProp(ritual)
// ═══════════════════════════════════════════════════════════════

'use strict';

(function initGatherVfxModule(root) {
    const RESOURCE_NAME = 'viccs-lifeskills';
    const AUDIO_OWNER = Object.freeze({ resource: RESOURCE_NAME, id: 'gather-vfx' });
    const FORBIDDEN_SFX = new Set(['com_38_chest_appearing_stinger']);

    const ABILITY_WAND_EQUIP = '/Game/Pawn/Student/Abilities/Interactions/PartialBody/ABL_WandEquip.ABL_WandEquip_C';
    const ABILITY_WAND_TWIRL = '/Game/Pawn/Student/Abilities/Interactions/PartialBody/ABL_WandTwirl.ABL_WandTwirl';
    const ABILITY_DIFFINDO = '/Game/Pawn/Student/Abilities/Attacks/ABL_WandCast_Diffindo.ABL_WandCast_Diffindo';
    const ABILITY_ACCIO = '/Game/Pawn/Student/Abilities/Attacks/ABL_WandCast.ABL_WandCast';

    const VFX_LUMOS_MUZZLE = '/Game/VFX/Particles/Magic/Lumos/VFX_NS_Lumos_LensFlare_Muzzle.VFX_NS_Lumos_LensFlare_Muzzle';
    const VFX_FIREFLIES = '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies';
    const VFX_INCENDO_IMPACT = '/Game/VFX/Particles/Magic/Incendo/VFX_NS_Incendo_Impact_AOE.VFX_NS_Incendo_Impact_AOE';
    const VFX_ACCIO_AOE = '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE';
    const VFX_DUST_MOTES = '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local';

    const CHAIN_PROFILES = Object.freeze({
        herbology: Object.freeze({
            chain: 'herbology',
            abilities: Object.freeze({
                channel: ABILITY_WAND_TWIRL,
                complete: ABILITY_DIFFINDO,
            }),
            colors: Object.freeze({
                line: '#3ecf8e',
                ring: '#e8c468',
                accent: '#7fe3b2',
            }),
            fx: Object.freeze({
                channel: Object.freeze([
                    Object.freeze({ path: VFX_LUMOS_MUZZLE, scale: 0.72, at: 'muzzle' }),
                    Object.freeze({ path: VFX_FIREFLIES, scale: 0.85, at: 'target' }),
                ]),
                complete: Object.freeze([
                    Object.freeze({ path: VFX_LUMOS_MUZZLE, scale: 0.9, at: 'target' }),
                    Object.freeze({ path: VFX_FIREFLIES, scale: 1.0, at: 'target' }),
                ]),
            }),
            sfx: Object.freeze({
                channel: Object.freeze({ event: 'lumos_cast', duration: 0.9 }),
                complete: Object.freeze({ event: 'diffindo_whoosh', duration: 1.2 }),
            }),
            baseRadius: 58,
            targetHeightOffset: 38,
        }),
        mining: Object.freeze({
            chain: 'mining',
            abilities: Object.freeze({
                channel: ABILITY_DIFFINDO,
                complete: ABILITY_DIFFINDO,
            }),
            colors: Object.freeze({
                line: '#f0a43b',
                ring: '#f0a43b',
                sphere: '#ffbe66',
                accent: '#ffd38a',
            }),
            fx: Object.freeze({
                channel: Object.freeze([]),
                complete: Object.freeze([
                    Object.freeze({
                        path: VFX_INCENDO_IMPACT,
                        fallbackPath: VFX_ACCIO_AOE,
                        scale: 0.55,
                        at: 'target',
                    }),
                ]),
            }),
            sfx: Object.freeze({
                channel: Object.freeze({ event: 'diffindo_cast', duration: 1.1 }),
                complete: Object.freeze({ event: 'diffindo_impact', duration: 1.3 }),
            }),
            baseRadius: 68,
            targetHeightOffset: 64,
        }),
        woodcutting: Object.freeze({
            chain: 'woodcutting',
            abilities: Object.freeze({
                channel: ABILITY_DIFFINDO,
                complete: ABILITY_ACCIO,
            }),
            colors: Object.freeze({
                line: '#d9b15f',
                rings: Object.freeze(['#d9b15f', '#82d4a6', '#d9b15f']),
                accent: '#a7e6c2',
            }),
            fx: Object.freeze({
                channel: Object.freeze([
                    Object.freeze({ path: VFX_DUST_MOTES, scale: 0.85, at: 'target' }),
                ]),
                complete: Object.freeze([
                    Object.freeze({ path: VFX_ACCIO_AOE, scale: 0.85, at: 'target' }),
                    Object.freeze({ path: VFX_DUST_MOTES, scale: 1.0, at: 'target' }),
                ]),
            }),
            sfx: Object.freeze({
                channel: Object.freeze({ event: 'diffindo_pulse', duration: 1.0 }),
                complete: Object.freeze({
                    event: 'accio_pull',
                    duration: 1.4,
                    stopEvent: 'accio_loop_stop_motion',
                }),
            }),
            baseRadius: 72,
            targetHeightOffset: 42,
            trunkRingOffsets: Object.freeze([8, 42, 78]),
            trunkRingScaleMultipliers: Object.freeze([1.0, 0.82, 0.64]),
        }),
    });

    const RITUAL_SCALES = Object.freeze({
        hand: Object.freeze({
            mode: 'hand',
            radiusScale: 1.0,
            thickness: 4,
            fxScale: 0.9,
            extraRings: 0,
        }),
        orbit: Object.freeze({
            mode: 'orbit',
            radiusScale: 1.22,
            thickness: 5,
            fxScale: 1.12,
            extraRings: 1,
        }),
        wand_only: Object.freeze({
            mode: 'wand_only',
            radiusScale: 1.45,
            thickness: 7,
            fxScale: 1.32,
            extraRings: 2,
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
        const shapesApi = options.shapes !== undefined
            ? options.shapes
            : (typeof Shapes !== 'undefined' ? Shapes : null);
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

        const activeShapes = new Set();
        const activeFx = new Set();
        const activeSounds = new Set();
        const activeTimers = new Set();
        let sequence = 0;
        let currentSession = null;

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

        function destroyShapes() {
            if (!shapesApi || typeof shapesApi.destroy !== 'function') {
                activeShapes.clear();
                return;
            }
            for (const key of activeShapes) {
                try { shapesApi.destroy(key); } catch (_) {}
            }
            activeShapes.clear();
        }

        function destroyFx() {
            if (!fxApi || typeof fxApi.destroy !== 'function') {
                activeFx.clear();
                return;
            }
            for (const handle of activeFx) {
                try { fxApi.destroy(handle); } catch (_) {}
            }
            activeFx.clear();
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

        function playAbilitySafe(abilityPath, slot = 'PartialBody') {
            if (!abilityPath || !lp || typeof lp.playAbility !== 'function') return false;
            try {
                return lp.playAbility(abilityPath, slot) !== false;
            } catch (err) {
                logWarn(`gather-vfx playAbility falhou (${abilityPath}): ${err instanceof Error ? err.message : String(err)}`);
                return false;
            }
        }

        function ensureWandEquipped() {
            let equipped = false;
            try {
                if (lp?.wand && typeof lp.wand.isEquipped === 'function' && lp.wand.isEquipped() === false) {
                    if (typeof lp.wand.equip === 'function') {
                        lp.wand.equip();
                        equipped = true;
                    }
                    playAbilitySafe(ABILITY_WAND_EQUIP, 'PartialBody');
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
            // Gancho Degrau 1 pronto para quando /Game/... existir no cliente.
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
            };
        }

        function resolvePoints(payload, profile) {
            const { origin, forward } = getPlayerOriginAndForward();
            const muzzle = {
                x: origin.x + forward.x * 58,
                y: origin.y + forward.y * 58,
                z: origin.z + 128,
            };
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

        function createShape(suffix, spec) {
            if (!shapesApi || typeof shapesApi.create !== 'function') return null;
            if (spec && spec.type === 'line') {
                const from = spec.from;
                const to = spec.to;
                if (!from || !to) return null;
                const dx = Number(to.x) - Number(from.x);
                const dy = Number(to.y) - Number(from.y);
                const dz = Number(to.z) - Number(from.z);
                const dist = Math.hypot(dx, dy, dz);
                if (!Number.isFinite(dist) || dist < 2) return null;
            }
            const key = `viccs:gather:${sequence}:${suffix}`;
            try {
                const res = shapesApi.create(key, spec);
                if (res === false) return null;
                activeShapes.add(key);
                return key;
            } catch (err) {
                logWarn(`gather-vfx Shapes.create falhou (${suffix}): ${err instanceof Error ? err.message : String(err)}`);
                return null;
            }
        }

        function spawnFxAt(entry, points, ritualScale) {
            if (!fxApi || typeof fxApi.spawn !== 'function' || !entry?.path) return null;
            const pos = entry.at === 'muzzle' ? points.muzzle : points.target;
            const scale = (Number(entry.scale) || 1) * (ritualScale.fxScale || 1);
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

        function buildChannelShapes(profile, points, ritualScale) {
            const radius = profile.baseRadius * ritualScale.radiusScale;
            const thickness = ritualScale.thickness;

            if (profile.chain === 'herbology') {
                createShape('herb-line', {
                    type: 'line',
                    from: points.muzzle,
                    to: points.target,
                    thickness,
                    color: profile.colors.line,
                });
                createShape('herb-ring-main', {
                    type: 'ring',
                    center: points.ground,
                    radius,
                    thickness,
                    color: profile.colors.ring,
                });
            } else if (profile.chain === 'mining') {
                createShape('mine-line', {
                    type: 'line',
                    from: points.muzzle,
                    to: points.target,
                    thickness,
                    color: profile.colors.line,
                });
                createShape('mine-ring-main', {
                    type: 'ring',
                    center: points.ground,
                    radius,
                    thickness,
                    color: profile.colors.ring,
                });
            } else if (profile.chain === 'woodcutting') {
                // 3 rings concêntricos horizontais na base do tronco + line guia
                createShape('wood-line', {
                    type: 'line',
                    from: points.muzzle,
                    to: { x: points.ground.x, y: points.ground.y, z: points.ground.z + profile.trunkRingOffsets[1] },
                    thickness,
                    color: profile.colors.line,
                });
                for (let i = 0; i < 3; i++) {
                    const zOff = profile.trunkRingOffsets[i] ?? (i * 35 + 8);
                    const mult = profile.trunkRingScaleMultipliers[i] ?? 1;
                    createShape(`wood-ring-${i}`, {
                        type: 'ring',
                        center: { x: points.ground.x, y: points.ground.y, z: points.ground.z + zOff },
                        radius: radius * mult,
                        thickness,
                        color: profile.colors.rings[i] || profile.colors.line,
                    });
                }
            }

            // Anéis extras para orbit (T3-T4) e wand_only (T5/Mestre)
            for (let extra = 0; extra < ritualScale.extraRings; extra++) {
                createShape(`tier-ring-${extra}`, {
                    type: 'ring',
                    center: {
                        x: points.ground.x,
                        y: points.ground.y,
                        z: points.ground.z + 16 + (extra * 38),
                    },
                    radius: radius * (1.28 + extra * 0.24),
                    thickness: Math.max(2, thickness - 1),
                    color: profile.colors.accent,
                });
            }
        }

        function stop() {
            clearAllTimers();
            destroyShapes();
            destroyFx();
            stopSounds();
            currentSession = null;
        }

        function cancel(reason = 'cancelled') {
            const hadSession = currentSession !== null || activeShapes.size > 0 || activeFx.size > 0 || activeSounds.size > 0;
            stop();
            return { cancelled: hadSession, reason };
        }

        function startGather(rawPayload) {
            const payload = parseJsonSafe(rawPayload, {});
            const chain = normalizeChain(payload.skillId || payload.chain || payload.chainId);
            if (!chain) return { ok: false, reason: 'unknown_chain' };
            const profile = CHAIN_PROFILES[chain];
            const ritualScale = resolveRitualScale(payload);

            // Limpa qualquer sessão anterior antes de iniciar nova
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
                startedAt: Date.now(),
            };

            playAbilitySafe(profile.abilities.channel, 'PartialBody');
            buildChannelShapes(profile, points, ritualScale);
            for (const entry of profile.fx.channel) {
                spawnFxAt(entry, points, ritualScale);
            }
            const sfxHandle = playSfx(profile.sfx.channel);

            // Safety timeout: evita handles presos caso gathered/cancel nunca chegue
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
                shapesCount: activeShapes.size,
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
            const points = (payload.position || payload.nodePosition || payload.targetPosition)
                ? resolvePoints(payload, profile)
                : (currentSession?.points || resolvePoints(payload, profile));

            // Encerra canalização anterior (shapes, fx e som de loop)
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
            playAbilitySafe(profile.abilities.complete, 'PartialBody');

            // Pulso de conclusão (sphere no mining, ring/line nos outros + extras em wand_only)
            const radius = profile.baseRadius * ritualScale.radiusScale;
            if (chain === 'mining') {
                createShape('mine-pulse-sphere', {
                    type: 'sphere',
                    center: points.target,
                    radius: radius * 0.85,
                    thickness: ritualScale.thickness,
                    color: profile.colors.sphere,
                });
                createShape('mine-pulse-ring', {
                    type: 'ring',
                    center: points.ground,
                    radius: radius * 1.15,
                    thickness: ritualScale.thickness,
                    color: profile.colors.ring,
                });
            } else if (chain === 'woodcutting') {
                createShape('wood-complete-line', {
                    type: 'line',
                    from: points.muzzle,
                    to: points.target,
                    thickness: ritualScale.thickness,
                    color: profile.colors.line,
                });
                for (let i = 0; i < 3; i++) {
                    const zOff = profile.trunkRingOffsets[i] ?? (i * 35 + 8);
                    createShape(`wood-complete-ring-${i}`, {
                        type: 'ring',
                        center: { x: points.ground.x, y: points.ground.y, z: points.ground.z + zOff },
                        radius: radius * (profile.trunkRingScaleMultipliers[i] ?? 1) * 1.12,
                        thickness: ritualScale.thickness,
                        color: profile.colors.rings[i] || profile.colors.line,
                    });
                }
            } else {
                createShape('herb-complete-ring', {
                    type: 'ring',
                    center: points.ground,
                    radius: radius * 1.18,
                    thickness: ritualScale.thickness,
                    color: profile.colors.ring,
                });
            }

            for (let extra = 0; extra < ritualScale.extraRings; extra++) {
                createShape(`complete-tier-ring-${extra}`, {
                    type: 'ring',
                    center: { x: points.ground.x, y: points.ground.y, z: points.ground.z + 20 + (extra * 36) },
                    radius: radius * (1.35 + extra * 0.25),
                    thickness: Math.max(2, ritualScale.thickness - 1),
                    color: profile.colors.accent,
                });
            }

            for (const entry of profile.fx.complete) {
                spawnFxAt(entry, points, ritualScale);
            }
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
                shapesCount: activeShapes.size,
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
                shapesCount: activeShapes.size,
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
        ABILITY_WAND_EQUIP,
        ABILITY_WAND_TWIRL,
        ABILITY_DIFFINDO,
        ABILITY_ACCIO,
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
