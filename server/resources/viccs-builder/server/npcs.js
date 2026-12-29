// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Interactive NPC & Animation Engine
// Arquivo: server/npcs.js
// Descrição: Spawn de NPCs humanos (Character.create) e criaturas
//            (hmp-npcs), agenda única de animações em loop/sequência,
//            comportamentos de patrulha e vínculo com hmp-interact.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const {
    HUMAN_CHARACTER_CATALOG,
    ARCHETYPE_NPC_CATALOG,
    BEAST_CATALOG,
    CURATED_NPC_ANIMATIONS,
    HL_NEUTRAL_TRANSITION_CLIP,
    buildSmoothTransitionChain,
} = require('../shared/constants');
const { normalizeNpcInput, normalizePosition, finiteNumber, sanitizeAnimPath } = require('../shared/validation');

function resolveAnimationTickMs(config) {
    const raw = Number(config?.npc?.animationTickMs);
    const candidate = Number.isFinite(raw) && raw > 0 ? raw : 500;
    return Math.min(5000, Math.max(150, candidate));
}

function createNpcService({
    config,
    database,
    spatialIndex,
    worldStreamer,
    characterApi,
    beastApi,
    hmpNpcsApi,
    nativeNpcApi,
    interactApi,
    colliderSync = null,
    onPublicNametagsChanged = null,
    coreApi,
    viccsCore,
    listPlayers,
    onInteractNpc,
    logger,
}) {
    const npcs = new Map(); // npcId -> normalized definition
    const runtimeHandles = new Map(); // npcId -> { engine, handle, hmpNpcId, interactId, animIndex, nextAnimAt, appliedYaw, appliedScale }
    const pendingRespawns = new Map(); // npcId -> timeout
    let emoteIndex = null;
    let animTimer = null;

    function loadEmoteIndex() {
        if (emoteIndex) return emoteIndex;
        emoteIndex = [...CURATED_NPC_ANIMATIONS];
        try {
            const p = path.resolve(process.cwd(), 'resources', 'hmp-emotes', 'dist', 'emote_assets.json');
            if (fs.existsSync(p)) {
                const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
                const seen = new Set(emoteIndex.map((x) => x.clip));
                for (const [dir, list] of Object.entries(raw?.poses || {})) {
                    for (const item of (Array.isArray(list) ? list : [])) {
                        const clipName = String(item).split('|')[0].trim();
                        if (!clipName) continue;
                        const clipPath = `/Game/${dir}/${clipName}.${clipName}`;
                        if (seen.has(clipPath)) continue;
                        seen.add(clipPath);
                        emoteIndex.push({
                            id: clipName.toLowerCase(),
                            label: clipName.replace(/^Hu_|^HU_|_anm$/g, '').replace(/_/g, ' ').trim(),
                            category: dir.split('/').slice(-2).join(' / '),
                            clip: clipPath,
                            loop: clipName.toLowerCase().includes('idle') || clipName.toLowerCase().includes('loop'),
                            durationMs: clipName.toLowerCase().includes('idle') || clipName.toLowerCase().includes('loop') ? 0 : 3500,
                        });
                    }
                }
            }
        } catch (err) {
            logger?.warn?.(`[viccs-builder] Não foi possível indexar emote_assets.json: ${err instanceof Error ? err.message : String(err)}`);
        }
        return emoteIndex;
    }

    function queryAnimations({ query = '', category = '', offset = 0, limit = 60 } = {}) {
        const list = loadEmoteIndex();
        const q = String(query || '').trim().toLowerCase();
        const cat = String(category || '').trim();
        const maxLim = Math.min(80, Math.max(1, Number(limit) || 60));
        const off = Math.max(0, Math.trunc(Number(offset) || 0));

        const matches = list.filter((entry) => {
            if (cat && entry.category !== cat) return false;
            if (!q) return true;
            return (
                entry.label.toLowerCase().includes(q) ||
                entry.id.includes(q) ||
                entry.category.toLowerCase().includes(q) ||
                entry.clip.toLowerCase().includes(q)
            );
        });

        return {
            total: matches.length,
            offset: off,
            limit: maxLim,
            items: matches.slice(off, off + maxLim),
        };
    }

    function characterKey(npcId) {
        return `viccs-builder:npc:${npcId}`.slice(0, 64);
    }

    function interactKey(npcId) {
        return `b_npc_${npcId}`.slice(0, 64);
    }

    function clearSpawnAnimTimers(rt) {
        if (!rt) return;
        if (rt.interactRestoreTimer) {
            clearTimeout(rt.interactRestoreTimer);
            rt.interactRestoreTimer = null;
        }
        if (Array.isArray(rt.spawnAnimTimers)) {
            for (const t of rt.spawnAnimTimers) {
                clearTimeout(t);
            }
            rt.spawnAnimTimers.length = 0;
        }
    }

    function destroyRuntimeNpc(npcId) {
        const timer = pendingRespawns.get(npcId);
        if (timer) {
            clearTimeout(timer);
            pendingRespawns.delete(npcId);
        }
        colliderSync?.removeNpc?.(npcId);
        const rt = runtimeHandles.get(npcId);
        runtimeHandles.delete(npcId);
        if (!rt) return;
        clearSpawnAnimTimers(rt);

        if (rt.interactId && interactApi?.unregister) {
            try {
                interactApi.unregister(rt.interactId, 'viccs-builder');
            } catch (_) { }
        }
        if (rt.engine === 'human' && characterApi?.destroy) {
            try {
                characterApi.destroy(characterKey(npcId));
            } catch (_) { }
        }
        if (rt.hmpNpcId && hmpNpcsApi?.destroy) {
            try {
                hmpNpcsApi.destroy(rt.hmpNpcId, 'viccs-builder');
            } catch (_) { }
        }
        if (rt.handle && typeof rt.handle.destroy === 'function') {
            try {
                rt.handle.destroy();
            } catch (_) { }
        }
    }

    const BROKEN_CLIP_REMAP = new Map([
        [
            '/game/animation/human/animforge/body/posegroups/_professors/abraham_ronen/hndsbent/layered_animation/greet/hu_am_conv_ronen_greet_v01_anm.hu_am_conv_ronen_greet_v01_anm',
            '/Game/Animation/Human/Hu_BM_AncMag_Wave_anm.Hu_BM_AncMag_Wave_anm',
        ],
        [
            '/game/animation/human/animforge/body/posegroups/sit/hndslap/hu_ym_conv_sit_hndslap_idle_anm.hu_ym_conv_sit_hndslap_idle_anm',
            '/Game/Animation/Human/Hu_Cart_Bench_Idle_Cntr_anm.Hu_Cart_Bench_Idle_Cntr_anm',
        ],
    ]);

    function resolveClipPath(clipOrId, npc = null) {
        const raw = sanitizeAnimPath(clipOrId, 240) || String(clipOrId || '').trim();
        if (!raw) return null;
        const lower = raw.toLowerCase();
        if (BROKEN_CLIP_REMAP.has(lower)) return BROKEN_CLIP_REMAP.get(lower);
        if (raw.startsWith('/Game/')) return raw;

        const fromNpc = (npc?.animations?.items || []).find(
            (a) => String(a?.id || '').trim().toLowerCase() === lower || String(a?.clip || '').trim().toLowerCase() === lower,
        );
        if (fromNpc?.clip && String(fromNpc.clip).startsWith('/Game/')) {
            const cleanedNpcClip = sanitizeAnimPath(fromNpc.clip, 240) || String(fromNpc.clip);
            return BROKEN_CLIP_REMAP.get(cleanedNpcClip.toLowerCase()) || cleanedNpcClip;
        }

        const fromCurated = CURATED_NPC_ANIMATIONS.find(
            (a) => String(a.id).toLowerCase() === lower || String(a.clip).toLowerCase() === lower,
        );
        if (fromCurated?.clip) return String(fromCurated.clip);

        const idx = loadEmoteIndex();
        const fromIdx = idx.find(
            (a) => String(a.id).toLowerCase() === lower || String(a.clip).toLowerCase() === lower,
        );
        return fromIdx?.clip ? (BROKEN_CLIP_REMAP.get(String(fromIdx.clip).toLowerCase()) || String(fromIdx.clip)) : null;
    }

    function applyCharacterClip(handle, clipPath, loop = true, hold = loop) {
        if (!handle || !clipPath || typeof handle.playClip !== 'function') return false;
        try {
            const optsRes = handle.playClip(clipPath, { loop: Boolean(loop), hold: Boolean(hold) });
            if (optsRes === false) {
                const singleRes = handle.playClip(clipPath);
                return singleRes !== false;
            }
            return true;
        } catch (_) {
            try {
                const singleRes = handle.playClip(clipPath);
                return singleRes !== false;
            } catch (_2) {
                return false;
            }
        }
    }

    function registerInteractZone(npc) {
        if (!interactApi?.register || !npc.enabled) return null;
        const id = interactKey(npc.npcId);
        const promptLabel = npc.interaction?.promptLabel || `Falar com ${npc.name}`;

        try {
            interactApi.register({
                id,
                resource: 'viccs-builder',
                label: promptLabel,
                description: npc.title || undefined,
                position: { ...npc.position },
                radius: Number(npc.interaction?.radius || config?.npc?.defaultInteractRadiusCm || 240),
                promptDistance: Number(npc.interaction?.promptDistance || config?.npc?.defaultPromptDistanceCm || 210),
                promptOffsetZ: Number(npc.interaction?.promptOffsetZ ?? 45),
                virtualWorld: Number(npc.virtualWorld || 0),
                areaId: npc.areaId || undefined,
                cooldownMs: Number(npc.interaction?.cooldownMs ?? 600),
                requirements: {
                    character: true,
                    allow: async (ctx) => {
                        const req = npc.interaction || {};
                        if (req.requiredHouse) {
                            const house = String(ctx.player?.house || '').toLowerCase();
                            if (house !== req.requiredHouse) {
                                return req.blockedMessage || `Apenas membros de ${req.requiredHouse} podem falar com ${npc.name}.`;
                            }
                        }
                        if (req.requiredGroup && coreApi?.groups?.has) {
                            const hasGrp = await coreApi.groups.has(ctx.player, req.requiredGroup, 1);
                            if (!hasGrp) {
                                return req.blockedMessage || `Requer permissão '${req.requiredGroup}'.`;
                            }
                        }
                        return true;
                    },
                },
                handler: async (ctx) => {
                    if (typeof onInteractNpc === 'function') {
                        await onInteractNpc(ctx.player, npc);
                    }
                },
            });
            return id;
        } catch (err) {
            logger?.warn?.(`[viccs-builder] Erro ao registrar interação para NPC '${npc.npcId}': ${err instanceof Error ? err.message : String(err)}`);
            return null;
        }
    }

    function needsVirtualWorldPlacement(npc) {
        const vw = Math.max(0, Math.trunc(Number(npc?.virtualWorld) || 0));
        const mapName = String(npc?.map || '').trim();
        return vw > 0 || Boolean(mapName && mapName.toLowerCase() !== 'overland');
    }

    function applyHandleVirtualWorld(handle, npc) {
        if (!handle || typeof handle.setVirtualWorld !== 'function') return;
        if (!needsVirtualWorldPlacement(npc)) return;
        const vw = Math.max(0, Math.trunc(Number(npc?.virtualWorld) || 0));
        const mapName = String(npc?.map || '').trim();
        const hasCustomMap = Boolean(mapName && mapName.toLowerCase() !== 'overland');
        try {
            if (hasCustomMap) handle.setVirtualWorld(vw, mapName);
            else handle.setVirtualWorld(vw);
        } catch (_) { }
    }

    function spawnRuntimeNpc(npc) {
        if (!npc || !npc.enabled) return false;
        destroyRuntimeNpc(npc.npcId);

        const rt = {
            engine: npc.engine,
            modelId: npc.modelId,
            handle: null,
            hmpNpcId: null,
            interactId: null,
            animIndex: 0,
            activeClip: null,
            transitionQueue: [],
            pendingTarget: null,
            nextAnimAt: Date.now() + 4000,
            holdAnimUntil: 0,
            lastInteractAnimAt: 0,
            lastInteractClip: null,
            interactRestoreTimer: null,
            spawnAnimTimers: [],
            appliedYaw: Number(npc.yaw || 0),
            appliedScale: Number(npc.scale || 1),
        };

        if (npc.engine === 'human' && characterApi?.create) {
            try {
                if (typeof characterApi.isAllowed === 'function' && !characterApi.isAllowed(npc.modelId)) {
                    logger?.warn?.(`[viccs-builder] Character ID '${npc.modelId}' não permitido em Character.isAllowed.`);
                    return false;
                }
                const opts = {
                    x: npc.position.x,
                    y: npc.position.y,
                    z: npc.position.z,
                    yaw: Number(npc.yaw || 0),
                    scale: Number(npc.scale || 1),
                };
                if (needsVirtualWorldPlacement(npc)) {
                    opts.virtualWorld = Math.max(0, Math.trunc(Number(npc.virtualWorld) || 0));
                    if (npc.map) opts.map = npc.map;
                }
                // Nametags de NPCs não são passados para opts.label de Character.create porque
                // Post::CharacterOverlays desenha por cima das WebViews; viccs-ui exibe via HUD camada baixa.
                if (npc.look) opts.look = npc.look;

                const handle = characterApi.create(characterKey(npc.npcId), npc.modelId, opts);
                if (!handle) return false;
                applyHandleVirtualWorld(handle, npc);
                rt.handle = handle;

                if (npc.wand && typeof handle.setWand === 'function') {
                    try {
                        handle.setWand(true, typeof npc.wand === 'string' ? npc.wand : undefined);
                    } catch (_) { }
                }
                if (npc.prop?.path && typeof handle.equipProp === 'function') {
                    try {
                        handle.equipProp(npc.prop.path, { socket: npc.prop.socket || 'WandSocket' });
                    } catch (_) { }
                }
                const firstClip = npc.animations?.items?.[0];
                const resolvedFirstClip = firstClip ? (resolveClipPath(firstClip.clip || firstClip.id, npc)) : null;
                if (resolvedFirstClip) {
                    const canPlay = typeof characterApi?.canPlayClip === 'function' ? characterApi.canPlayClip(npc.modelId) !== false : true;
                    if (canPlay) {
                        const isLoop = firstClip.loop !== false;
                        const firstDur = firstClip.loop === false
                            ? Math.max(1800, Number(firstClip.durationMs || 3500))
                            : Math.max(2500, Number(firstClip.durationMs || 4000));
                        const firstGap = Math.max(0, Number(firstClip.gapMs || 0));
                        rt.activeClip = resolvedFirstClip;
                        rt.nextAnimAt = Date.now() + firstDur + firstGap;
                        applyCharacterClip(handle, resolvedFirstClip, isLoop, isLoop);
                        // CcdWire monta a malha esquelética do personagem ~2-3 ticks após Character.create
                        for (const delayMs of [350, 950]) {
                            const retryTimer = setTimeout(() => {
                                const currentRt = runtimeHandles.get(npc.npcId);
                                if (!currentRt || currentRt.handle !== handle) return;
                                if (currentRt.animIndex !== 0 || currentRt.activeClip !== resolvedFirstClip) return;
                                if (currentRt.transitionQueue?.length > 0 || currentRt.pendingTarget) return;
                                if (Date.now() < Number(currentRt.holdAnimUntil || 0)) return;
                                applyCharacterClip(handle, resolvedFirstClip, isLoop, isLoop);
                            }, delayMs);
                            rt.spawnAnimTimers.push(retryTimer);
                        }
                    }
                }
                if (npc.behavior?.type === 'patrol' && npc.behavior.waypoints?.length > 0 && typeof handle.moveAlong === 'function') {
                    try {
                        handle.moveAlong(npc.behavior.waypoints, {
                            gait: npc.behavior.gait || 'walk',
                            loop: npc.behavior.loop || 'loop',
                        });
                    } catch (_) { }
                }
            } catch (err) {
                logger?.warn?.(`[viccs-builder] Falha ao criar Character '${npc.npcId}': ${err instanceof Error ? err.message : String(err)}`);
                return false;
            }
        } else if (npc.engine === 'beast' && beastApi?.create) {
            try {
                const opts = {
                    x: npc.position.x,
                    y: npc.position.y,
                    z: npc.position.z,
                    yaw: Number(npc.yaw || 0),
                    gender: npc.gender === 'female' ? 'female' : 'male',
                };
                if (npc.coatColor && npc.coatColor !== 'Default') {
                    opts.color = npc.coatColor;
                }
                if (needsVirtualWorldPlacement(npc)) {
                    opts.virtualWorld = Math.max(0, Math.trunc(Number(npc.virtualWorld) || 0));
                    if (npc.map) opts.map = npc.map;
                }
                const handle = beastApi.create(npc.modelId, opts);
                if (!handle) return false;
                applyHandleVirtualWorld(handle, npc);
                if (Number(npc.scale || 1) !== 1 && typeof handle.setScale === 'function') {
                    try { handle.setScale(Number(npc.scale || 1)); } catch (_) { }
                }
                if (npc.behavior?.type === 'patrol' && npc.behavior.waypoints?.length > 0 && typeof handle.moveAlong === 'function') {
                    try {
                        handle.moveAlong(npc.behavior.waypoints, {
                            gait: npc.behavior.gait || 'walk',
                            loop: npc.behavior.loop || 'loop',
                        });
                    } catch (_) { }
                }
                rt.handle = handle;
            } catch (err) {
                logger?.warn?.(`[viccs-builder] Falha ao criar Fera '${npc.npcId}' (${npc.modelId}): ${err instanceof Error ? err.message : String(err)}`);
                return false;
            }
        } else if (hmpNpcsApi?.spawn && hmpNpcsApi?.catalog?.has?.(npc.modelId)) {
            try {
                const snap = hmpNpcsApi.spawn({
                    resource: 'viccs-builder',
                    enemyId: npc.modelId,
                    position: { ...npc.position },
                    yaw: Number(npc.yaw || 0),
                    disposition: npc.disposition || 'friendly',
                    maxHealth: Number(npc.maxHealth || 500),
                    scale: Number(npc.scale || 1),
                });
                rt.hmpNpcId = snap?.id || null;
                if (rt.hmpNpcId && needsVirtualWorldPlacement(npc) && typeof hmpNpcsApi.setVirtualWorld === 'function') {
                    hmpNpcsApi.setVirtualWorld(
                        rt.hmpNpcId,
                        'viccs-builder',
                        Math.max(0, Math.trunc(Number(npc.virtualWorld) || 0)),
                        npc.map || undefined,
                    );
                }
                if (rt.hmpNpcId && hmpNpcsApi.movement) {
                    if (npc.behavior?.type === 'patrol' && npc.behavior.waypoints?.length > 0) {
                        hmpNpcsApi.movement.along(rt.hmpNpcId, 'viccs-builder', npc.behavior.waypoints, {
                            gait: npc.behavior.gait || 'walk',
                            loop: npc.behavior.loop || 'loop',
                        });
                    } else if (npc.behavior?.type === 'wander') {
                        hmpNpcsApi.movement.setIdle(rt.hmpNpcId, 'viccs-builder', 'wander', npc.position);
                    } else {
                        hmpNpcsApi.movement.setIdle(rt.hmpNpcId, 'viccs-builder', 'stand', npc.position);
                    }
                }
            } catch (err) {
                logger?.warn?.(`[viccs-builder] Falha ao spawnar hmp-npc '${npc.npcId}': ${err instanceof Error ? err.message : String(err)}`);
                return false;
            }
        } else if (nativeNpcApi?.create) {
            try {
                rt.handle = nativeNpcApi.create(npc.modelId, {
                    x: npc.position.x,
                    y: npc.position.y,
                    z: npc.position.z,
                    yaw: Number(npc.yaw || 0),
                    disposition: npc.disposition || 'friendly',
                });
            } catch (_) {
                return false;
            }
        } else {
            return false;
        }

        rt.interactId = registerInteractZone(npc);
        runtimeHandles.set(npc.npcId, rt);
        colliderSync?.syncNpc?.(npc);
        return true;
    }

    function hasPlayerNearNpc(npc, rangeCm) {
        const players = Array.isArray(listPlayers?.()) ? listPlayers() : [];
        for (const p of players) {
            if (!p || p.connected === false || !p.position) continue;
            if (Number(p.virtualWorld || 0) !== Number(npc.virtualWorld || 0)) continue;
            const d = Math.hypot(
                Number(p.position.x) - npc.position.x,
                Number(p.position.y) - npc.position.y,
                Number(p.position.z) - npc.position.z,
            );
            if (d <= rangeCm) return true;
        }
        return false;
    }

    function pickWeightedIndex(items) {
        const total = items.reduce((acc, item) => acc + Math.max(1, Number(item.weight) || 1), 0);
        let roll = Math.random() * total;
        for (let i = 0; i < items.length; i++) {
            roll -= Math.max(1, Number(items[i].weight) || 1);
            if (roll <= 0) return i;
        }
        return 0;
    }

    function enqueueClipWithTransition(rt, npc, targetClip, opts = {}) {
        const useSmooth = opts.smoothTransitions !== false && npc?.animations?.smoothTransitions !== false;
        const durationMs = Math.max(1500, Number(opts.durationMs || 4000));
        const gapMs = Math.max(0, Number(opts.gapMs || 0));
        const loop = Boolean(opts.loop);
        const now = Date.now();

        if (useSmooth && rt.activeClip && rt.activeClip.toLowerCase() !== String(targetClip).toLowerCase()) {
            const chain = buildSmoothTransitionChain(rt.activeClip, targetClip);
            if (chain.length > 0) {
                const firstStep = chain[0];
                rt.transitionQueue = chain.slice(1);
                rt.pendingTarget = { clip: targetClip, loop, durationMs, gapMs };
                rt.activeClip = firstStep.clip;
                rt.nextAnimAt = now + Math.max(450, Number(firstStep.durationMs || 750));
                return applyCharacterClip(rt.handle, firstStep.clip, false, false);
            }
        }

        rt.transitionQueue = [];
        rt.pendingTarget = null;
        rt.activeClip = targetClip;
        rt.nextAnimAt = now + durationMs + gapMs;
        return applyCharacterClip(rt.handle, targetClip, loop, loop);
    }

    function runAnimationTick() {
        const now = Date.now();
        const animRange = Math.max(800, Number(config?.npc?.playerAnimActivationRangeCm) || 4500);

        for (const [npcId, rt] of runtimeHandles.entries()) {
            const npc = npcs.get(npcId);
            if (!npc || !npc.enabled || rt.engine !== 'human' || !rt.handle) continue;

            if (now < rt.nextAnimAt) continue;

            if (rt.transitionQueue && rt.transitionQueue.length > 0) {
                const step = rt.transitionQueue.shift();
                if (step?.clip) {
                    applyCharacterClip(rt.handle, step.clip, false, false);
                    rt.activeClip = step.clip;
                    rt.nextAnimAt = now + Math.max(450, Number(step.durationMs || 750));
                    continue;
                }
            }

            if (rt.pendingTarget?.clip) {
                const target = rt.pendingTarget;
                rt.pendingTarget = null;
                applyCharacterClip(rt.handle, target.clip, target.loop, target.loop);
                rt.activeClip = target.clip;
                rt.nextAnimAt = now + Math.max(1500, Number(target.durationMs || 4000) + Number(target.gapMs || 0));
                continue;
            }

            if (now < Number(rt.holdAnimUntil || 0)) continue;

            const animCfg = npc.animations;
            if (!animCfg || !Array.isArray(animCfg.items) || animCfg.items.length === 0) continue;
            if (animCfg.mode === 'loop' && animCfg.items.length === 1) continue;
            if (animCfg.playOnlyWhenPlayersNear && !hasPlayerNearNpc(npc, animRange)) {
                rt.nextAnimAt = now + 1500;
                continue;
            }

            let nextIdx = 0;
            if (animCfg.mode === 'sequence') {
                rt.animIndex = (rt.animIndex + 1) % animCfg.items.length;
                nextIdx = rt.animIndex;
            } else if (animCfg.mode === 'random') {
                nextIdx = pickWeightedIndex(animCfg.items);
                rt.animIndex = nextIdx;
            } else if (animCfg.mode === 'idleThenRandom') {
                if (rt.animIndex === 0 && animCfg.items.length > 1) {
                    nextIdx = 1 + Math.floor(Math.random() * (animCfg.items.length - 1));
                } else {
                    nextIdx = 0;
                }
                rt.animIndex = nextIdx;
            }

            const chosen = animCfg.items[nextIdx];
            const chosenClip = chosen ? resolveClipPath(chosen.clip || chosen.id, npc) : null;
            if (chosenClip) {
                const dur = Number(chosen.durationMs || 4000);
                const gap = Number(chosen.gapMs || 0);
                enqueueClipWithTransition(rt, npc, chosenClip, {
                    loop: chosen.loop !== false,
                    durationMs: dur,
                    gapMs: gap,
                    smoothTransitions: animCfg.smoothTransitions !== false,
                });
            }
        }
    }

    function startAnimationScheduler() {
        if (animTimer) return;
        const ms = resolveAnimationTickMs(config);
        animTimer = setInterval(runAnimationTick, ms);
    }

    function stopAnimationScheduler() {
        if (animTimer) {
            clearInterval(animTimer);
            animTimer = null;
        }
    }

    async function hydrateFromDb() {
        const rows = await database.listNpcs();
        npcs.clear();
        let migratedInteractAnim = 0;
        for (const row of rows) {
            const rawInteractAnim = String(row?.interaction?.interactAnim ?? '').trim();
            const norm = normalizeNpcInput(row, { config });
            const cleanNpc = norm.ok ? { ...row, ...norm.value, npcId: row.npcId } : row;
            if (
                norm.ok &&
                rawInteractAnim.toLowerCase() === 'gesture_greet_ronen' &&
                row?.interaction?.interactAnimOptIn !== true &&
                cleanNpc.interaction?.interactAnim === 'none'
            ) {
                migratedInteractAnim += 1;
            }
            npcs.set(cleanNpc.npcId, cleanNpc);
            spatialIndex.upsert(cleanNpc.npcId, 'npc', cleanNpc);
        }
        if (migratedInteractAnim > 0) {
            logger?.info?.(`[viccs-builder] Migrados ${migratedInteractAnim} NPC(s) legado(s) de interactAnim='gesture_greet_ronen' para 'none' (opt-in explícito).`);
        }
        return rows.length;
    }

    async function saveNpc(rawInput, actorName = 'Admin') {
        if (config?.featureToggles?.enableNpcs === false) {
            return { ok: false, error: 'Módulo de NPCs desativado.' };
        }
        const maxNpcs = Math.max(10, Number(config?.limits?.maxNpcsTotal) || 200);
        const norm = normalizeNpcInput(rawInput, { config, actorName });
        if (!norm.ok) return norm;
        const rec = norm.value;

        if (!npcs.has(rec.npcId) && npcs.size >= maxNpcs) {
            return { ok: false, error: `Limite de NPCs (${maxNpcs}) atingido.` };
        }

        const existing = npcs.get(rec.npcId);
        if (existing) rec.rev = existing.rev + 1;

        npcs.set(rec.npcId, rec);
        const cellKey = spatialIndex.upsert(rec.npcId, 'npc', rec);
        if (rec.enabled) {
            const spawned = spawnRuntimeNpc(rec);
            worldStreamer.notifyItemUpdated('npc', rec.npcId, cellKey, spawned);
        } else {
            destroyRuntimeNpc(rec.npcId);
        }
        await database.upsertNpc(rec);
        try { onPublicNametagsChanged?.(); } catch (_) { }

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'npc.save',
                actorName,
                reason: rec.npcId,
                after: { npcId: rec.npcId, name: rec.name, modelId: rec.modelId, dialogueId: rec.links?.dialogueId },
            });
        } catch (_) { }

        return { ok: true, npc: serializeNpc(rec) };
    }

    function getRuntimeEntityId(npcId) {
        const rt = runtimeHandles.get(npcId);
        if (!rt) return null;
        if (rt.hmpNpcId !== null && rt.hmpNpcId !== undefined && Number.isFinite(Number(rt.hmpNpcId))) {
            return Number(rt.hmpNpcId);
        }
        const eid = rt.handle?.id;
        return eid !== undefined && Number.isFinite(Number(eid)) ? Number(eid) : null;
    }

    function serializeNpc(npc) {
        if (!npc) return null;
        return {
            ...npc,
            entityId: getRuntimeEntityId(npc.npcId),
        };
    }

    function toEnginePosition(pos) {
        const x = Number(pos?.x || 0);
        const y = Number(pos?.y || 0);
        const z = Number(pos?.z || 0);
        if (typeof Vector3 === 'function') {
            try { return new Vector3(x, y, z); } catch (_) { }
        }
        return { x, y, z };
    }

    function toEngineYawRotation(yawDeg) {
        const yaw = Number(yawDeg || 0);
        if (typeof Quaternion !== 'undefined' && typeof Quaternion.fromEuler === 'function') {
            try {
                return Quaternion.fromEuler(0, yaw * (Math.PI / 180), 0);
            } catch (_) { }
        }
        if (typeof Vector3 === 'function') {
            try { return new Vector3(0, yaw, 0); } catch (_) { }
        }
        return { x: 0, y: yaw, z: 0 };
    }

    function syncInteractAnchor(rt, npc) {
        if (!rt || !interactApi?.register || !npc.enabled) return;
        if (rt.interactId && interactApi?.unregister) {
            try { interactApi.unregister(rt.interactId, 'viccs-builder'); } catch (_) { }
        }
        rt.interactId = registerInteractZone(npc);
    }

    function tryMoveNpcHandleInPlace(rt, npc) {
        const h = rt?.handle;
        if (!h) return false;
        const targetYaw = Number(npc.yaw || 0);
        const targetScale = Number(npc.scale || 1);
        const yawChanged = Math.abs(targetYaw - Number(rt.appliedYaw ?? targetYaw)) > 0.05;
        const scaleChanged = Math.abs(targetScale - Number(rt.appliedScale ?? targetScale)) > 0.01;

        let posMoved = false;
        try {
            if (typeof h.setPosition === 'function') {
                h.setPosition(npc.position.x, npc.position.y, npc.position.z);
                posMoved = true;
            } else if ('position' in h && h.position !== undefined) {
                h.position = toEnginePosition(npc.position);
                posMoved = true;
            }
        } catch (_) {
            posMoved = false;
        }
        if (!posMoved) return false;

        let rotUpdated = !yawChanged;
        if (yawChanged) {
            try {
                if (typeof h.setRotation === 'function') {
                    h.setRotation(0, targetYaw, 0);
                    rotUpdated = true;
                } else if (typeof h.setYaw === 'function') {
                    h.setYaw(targetYaw);
                    rotUpdated = true;
                } else if ('rotation' in h && h.rotation !== undefined) {
                    h.rotation = toEngineYawRotation(targetYaw);
                    rotUpdated = true;
                } else if ('yaw' in h) {
                    h.yaw = targetYaw;
                    rotUpdated = true;
                }
            } catch (_) {
                rotUpdated = false;
            }
        }

        let scaleUpdated = !scaleChanged;
        if (scaleChanged) {
            try {
                if (typeof h.setScale === 'function') {
                    h.setScale(targetScale);
                    scaleUpdated = true;
                }
            } catch (_) {
                scaleUpdated = false;
            }
        }

        // Character.create proxies no cliente nao aplicam setScale nem rotacao/teleporte confiavel via setter
        if (rt.engine === 'human') {
            return false;
        }
        if (!rotUpdated || !scaleUpdated) {
            return false;
        }

        rt.appliedYaw = targetYaw;
        rt.appliedScale = targetScale;
        return true;
    }

    function scheduleNpcRespawnSync(npcId, delayMs = 200) {
        const existingTimer = pendingRespawns.get(npcId);
        if (existingTimer) clearTimeout(existingTimer);
        const timer = setTimeout(() => {
            pendingRespawns.delete(npcId);
            const cur = npcs.get(npcId);
            if (cur && cur.enabled) {
                spawnRuntimeNpc(cur);
            }
        }, Math.max(80, delayMs));
        pendingRespawns.set(npcId, timer);
    }

    function applyNpcPoseUpdate(npcId, payload) {
        const id = String(npcId || '').trim();
        const existing = npcs.get(id);
        if (!existing) return { ok: false, error: 'NPC não encontrado.' };

        if (payload?.position) {
            const nextPos = normalizePosition(payload.position);
            if (!nextPos) return { ok: false, error: 'Posição inválida para o NPC.' };
            existing.position = nextPos;
        }
        if (payload?.yaw !== undefined) {
            existing.yaw = finiteNumber(payload.yaw, existing.yaw || 0, -360, 360);
        }
        if (payload?.scale !== undefined) {
            existing.scale = finiteNumber(payload.scale, existing.scale || 1, 0.25, 4);
        }
        return { ok: true, npc: existing };
    }

    function transformNpc(payload, actorName = 'Admin') {
        const res = applyNpcPoseUpdate(payload?.npcId, payload);
        if (!res.ok) return res;
        const npc = res.npc;
        npc.updatedBy = actorName;

        const cellKey = spatialIndex.upsert(npc.npcId, 'npc', npc);
        const rt = runtimeHandles.get(npc.npcId);
        let movedInPlace = false;
        if (rt) {
            movedInPlace = tryMoveNpcHandleInPlace(rt, npc);
            if (!movedInPlace && npc.enabled) {
                scheduleNpcRespawnSync(npc.npcId, 180);
            }
        }
        worldStreamer.notifyItemUpdated('npc', npc.npcId, cellKey, Boolean(rt));
        return { ok: true, npc: serializeNpc(npc), movedInPlace };
    }

    async function commitNpc(payload, actorName = 'Admin') {
        const res = applyNpcPoseUpdate(payload?.npcId, payload);
        if (!res.ok) return res;
        const npc = res.npc;
        npc.rev = Number(npc.rev || 1) + 1;
        npc.updatedBy = actorName;

        const pending = pendingRespawns.get(npc.npcId);
        if (pending) {
            clearTimeout(pending);
            pendingRespawns.delete(npc.npcId);
        }

        const cellKey = spatialIndex.upsert(npc.npcId, 'npc', npc);
        const rt = runtimeHandles.get(npc.npcId);
        let movedInPlace = rt ? tryMoveNpcHandleInPlace(rt, npc) : false;
        let spawned = Boolean(movedInPlace);
        if (movedInPlace && rt) {
            syncInteractAnchor(rt, npc);
            colliderSync?.syncNpc?.(npc);
        } else if (npc.enabled) {
            spawned = spawnRuntimeNpc(npc);
        }
        worldStreamer.notifyItemUpdated('npc', npc.npcId, cellKey, spawned);
        await database.upsertNpc(npc);
        try { onPublicNametagsChanged?.(); } catch (_) { }

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'npc.commit',
                actorName,
                reason: npc.npcId,
                after: { rev: npc.rev, position: npc.position, yaw: npc.yaw, scale: npc.scale },
            });
        } catch (_) { }

        return { ok: true, npc: serializeNpc(npc), spawned };
    }

    async function removeNpc(npcId, actorName = 'Admin') {
        const id = String(npcId || '').trim();
        if (!npcs.has(id)) return { ok: false, error: 'NPC não encontrado.' };
        npcs.delete(id);
        spatialIndex.remove(id, 'npc');
        worldStreamer.notifyItemRemoved('npc', id);
        destroyRuntimeNpc(id);
        await database.softDeleteNpc(id, actorName);
        try { onPublicNametagsChanged?.(); } catch (_) { }

        try {
            viccsCore?.audit?.record?.({
                resource: 'viccs-builder',
                action: 'npc.remove',
                actorName,
                reason: id,
            });
        } catch (_) { }

        return { ok: true, npcId: id };
    }

    function previewAnimation(npcId, clipOrId, loop = false) {
        const cleanId = String(npcId || '').trim();
        const npc = npcs.get(cleanId);
        const rt = runtimeHandles.get(cleanId);
        if (!rt || !rt.handle) return { ok: false, error: 'NPC não está ativo na cena.' };
        if (rt.engine !== 'human') {
            return { ok: false, error: 'Apenas NPCs humanos (Character) aceitam animações de clipe.' };
        }
        if (typeof characterApi?.canPlayClip === 'function' && npc?.modelId && characterApi.canPlayClip(npc.modelId) === false) {
            return { ok: false, error: `O modelo '${npc.modelId}' não suporta clipes neste servidor.` };
        }
        const clipPath = resolveClipPath(clipOrId, npc);
        if (!clipPath) return { ok: false, error: 'Clipe de animação não encontrado no catálogo.' };
        if (!loop) {
            const okOnce = triggerDialogueNodeAnimation(cleanId, clipPath, {
                bypassDebounce: true,
                durationMs: 3000,
                smoothTransitions: true,
            });
            return okOnce ? { ok: true, clip: clipPath } : { ok: false, error: 'Clipe não aceito pelo personagem no momento.' };
        }
        const now = Date.now();
        rt.holdAnimUntil = now + 12000;
        const ok = enqueueClipWithTransition(rt, npc, clipPath, {
            loop: true,
            durationMs: 12000,
            gapMs: 0,
            smoothTransitions: npc?.animations?.smoothTransitions !== false,
        });
        return ok ? { ok: true, clip: clipPath } : { ok: false, error: 'Clipe não aceito pelo personagem no momento.' };
    }

    function triggerDialogueNodeAnimation(npcId, animIdOrPath, opts = {}) {
        const rawAnim = String(animIdOrPath || '').trim();
        if (!rawAnim || rawAnim.toLowerCase() === 'none') return false;
        const cleanId = String(npcId || '').trim();
        const npc = npcs.get(cleanId);
        const rt = runtimeHandles.get(cleanId);
        if (!npc || !rt || !rt.handle || rt.engine !== 'human') return false;
        if (typeof characterApi?.canPlayClip === 'function' && npc.modelId && characterApi.canPlayClip(npc.modelId) === false) {
            return false;
        }
        const clip = resolveClipPath(rawAnim, npc);
        if (!clip) return false;
        const now = Date.now();
        if (!opts.bypassDebounce && rt.lastInteractClip === clip && (now - Number(rt.lastInteractAnimAt || 0)) < 900) {
            return false;
        }
        rt.lastInteractAnimAt = now;
        rt.lastInteractClip = clip;
        if (rt.interactRestoreTimer) {
            clearTimeout(rt.interactRestoreTimer);
            rt.interactRestoreTimer = null;
        }

        const durationMs = Math.max(1500, Math.min(4200, Number(opts.durationMs) || 2600));
        rt.holdAnimUntil = now + durationMs;
        const ok = enqueueClipWithTransition(rt, npc, clip, {
            loop: false,
            durationMs,
            gapMs: 0,
            smoothTransitions: opts.smoothTransitions === true && npc?.animations?.smoothTransitions !== false,
        });
        if (!ok) return false;

        const firstIdle = npc.animations?.items?.[0];
        const firstIdleClip = firstIdle ? resolveClipPath(firstIdle.clip || firstIdle.id, npc) : null;
        const restoreAsLoopIdle = Boolean(firstIdleClip && firstIdle?.loop !== false);
        const restoreClip = restoreAsLoopIdle ? firstIdleClip : HL_NEUTRAL_TRANSITION_CLIP;

        if (!restoreAsLoopIdle || restoreClip.toLowerCase() !== clip.toLowerCase()) {
            const restoreTimer = setTimeout(() => {
                const currentRt = runtimeHandles.get(cleanId);
                if (!currentRt || currentRt.handle !== rt.handle) return;
                if (currentRt.interactRestoreTimer === restoreTimer) {
                    currentRt.interactRestoreTimer = null;
                }
                if (Date.now() < Number(currentRt.holdAnimUntil || 0) - 200) return;
                if (!restoreAsLoopIdle && typeof currentRt.handle?.stopClip === 'function') {
                    try {
                        currentRt.handle.stopClip();
                        currentRt.activeClip = null;
                        currentRt.holdAnimUntil = 0;
                        return;
                    } catch (_) { }
                }
                enqueueClipWithTransition(currentRt, npc, restoreClip, {
                    loop: true,
                    durationMs: Number(firstIdle?.durationMs || 4000),
                    gapMs: Number(firstIdle?.gapMs || 0),
                    smoothTransitions: npc?.animations?.smoothTransitions !== false,
                });
            }, durationMs + 120);
            rt.interactRestoreTimer = restoreTimer;
            rt.spawnAnimTimers.push(restoreTimer);
        }
        return true;
    }

    function destroyAllRuntime() {
        stopAnimationScheduler();
        for (const npcId of [...runtimeHandles.keys()]) {
            destroyRuntimeNpc(npcId);
        }
    }

    function formatPresetLabel(id) {
        return String(id || '')
            .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .replace(/[_-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function inferPresetGroup(id) {
        const s = String(id || '').toLowerCase();
        if (/^t[1-4]|^generic|^crowd|student|townsperson|worker|authority|merchant/.test(s)) return 'Multidão HL';
        if (/prefect|monitor/.test(s)) return 'Monitores';
        if (/vendor|shop|ollivander|pippin|sirona|weekes|beaumont|babcocke|brown|hill|choudhary|sehmi|ndiaye|teasdale|dunne/.test(s)) return 'Comerciantes';
        if (/professor|prof|fig|weasley|hecat|sharp|garlick|ronen|onai|shah|binns|kogawa|howin|black|blainey|moon|rackham|bakar/.test(s)) return 'Professores';
        if (/nick|baron|friar|helena|deek|scrope|sortinghat|howler|lodgok|arn|ragnok|ranrok|garnuff|bragbor|goblin|elf|peeves/.test(s)) return 'Fantasmas & Especiais';
        if (/singer|fawley|osric|fitzgerald|floo|rookwood|harlow|auror/.test(s)) return 'Autoridades';
        return 'Catálogo Oficial HL';
    }

    function readDynamicApiCatalog(apiObj) {
        if (!apiObj || typeof apiObj !== 'object') return [];
        const out = [];
        for (const fn of ['catalog', 'list', 'all', 'getAllowed', 'allowedIds', 'ids']) {
            if (typeof apiObj[fn] !== 'function') continue;
            try {
                const res = apiObj[fn]();
                if (Array.isArray(res) && res.length) {
                    out.push(...res);
                }
            } catch (_) { }
        }
        for (const prop of ['CATALOG', 'ALLOWED', 'IDS']) {
            if (Array.isArray(apiObj[prop]) && apiObj[prop].length) {
                out.push(...apiObj[prop]);
            }
        }
        return out;
    }

    function buildCharactersPreset() {
        const merged = new Map();
        const checkAllowed = typeof characterApi?.isAllowed === 'function';
        for (const entry of HUMAN_CHARACTER_CATALOG) {
            let ok = true;
            if (checkAllowed) {
                try { ok = Boolean(characterApi.isAllowed(entry.id)); } catch (_) { ok = false; }
            }
            if (ok) merged.set(entry.id, { ...entry, supported: true });
        }

        for (const rawItem of readDynamicApiCatalog(characterApi)) {
            const id = typeof rawItem === 'string'
                ? rawItem.trim()
                : String(rawItem?.id || rawItem?.characterId || rawItem?.name || '').trim();
            if (!id || merged.has(id)) continue;
            if (checkAllowed) {
                try {
                    if (!characterApi.isAllowed(id)) continue;
                } catch (_) { }
            }
            merged.set(id, {
                id,
                label: String(rawItem?.label || formatPresetLabel(id)),
                group: String(rawItem?.group || inferPresetGroup(id)),
                supported: true,
            });
        }
        return [...merged.values()];
    }

    function buildArchetypesPreset() {
        const baseMap = new Map(ARCHETYPE_NPC_CATALOG.map((e) => [e.id, { ...e }]));
        const sources = [
            ...(Array.isArray(hmpNpcsApi?.catalog?.list?.()) ? hmpNpcsApi.catalog.list() : []),
            ...readDynamicApiCatalog(nativeNpcApi),
        ];
        for (const item of sources) {
            const id = typeof item === 'string' ? item.trim() : String(item?.id || item?.enemyId || '').trim();
            if (!id || baseMap.has(id)) continue;
            baseMap.set(id, {
                id,
                label: String(item?.label || formatPresetLabel(id)),
                group: String(item?.group || 'Catálogo Oficial HL'),
            });
        }
        return [...baseMap.values()];
    }

    function buildBeastsPreset() {
        const colorsById = new Map();
        const extraSpecies = [];
        try {
            const live = beastApi?.catalog?.();
            if (Array.isArray(live)) {
                for (const sp of live) {
                    const id = String(sp?.species || sp?.id || '').trim();
                    if (!id) continue;
                    const colors = Array.isArray(sp?.colors) ? sp.colors.map((c) => String(c?.name || c?.id || c)).filter(Boolean) : [];
                    colorsById.set(id, colors);
                    if (!BEAST_CATALOG.some((b) => b.id === id)) {
                        extraSpecies.push({
                            id,
                            label: String(sp?.label || formatPresetLabel(id)),
                            group: id.toLowerCase().includes('offspring') ? 'Filhotes' : 'Feras Mágicas',
                        });
                    }
                }
            }
        } catch (_) { }
        return [...BEAST_CATALOG, ...extraSpecies].map((b) => ({
            ...b,
            colors: colorsById.get(b.id) || ['Default'],
        }));
    }

    return {
        getPresets: () => ({
            characters: buildCharactersPreset(),
            archetypes: buildArchetypesPreset(),
            beasts: buildBeastsPreset(),
            curatedAnimations: CURATED_NPC_ANIMATIONS,
        }),
        queryAnimations,
        hydrateFromDb,
        saveNpc,
        transformNpc,
        commitNpc,
        removeNpc,
        getNpc: (id) => serializeNpc(npcs.get(String(id || '')) || null),
        listAllNpcs: () => [...npcs.values()].map(serializeNpc),
        listPublicNametags: () => [...npcs.values()]
            .filter((n) => n && n.enabled !== false && n.showNametag !== false && n.name)
            .map((n) => ({
                npcId: n.npcId,
                name: n.name,
                title: n.title || '',
                engine: n.engine,
                modelId: n.modelId,
                position: { ...n.position },
                scale: Number(n.scale || 1),
                virtualWorld: Number(n.virtualWorld || 0),
                map: n.map || 'Overland',
                areaId: n.areaId || n.map || 'Overland',
                shopId: n.links?.shopId || null,
                dialogueId: n.links?.dialogueId || null,
            })),
        activateNpc: (id) => {
            const npc = npcs.get(id);
            return npc && npc.enabled ? spawnRuntimeNpc(npc) : false;
        },
        spawnRuntimeNpc,
        hibernateNpc: (id) => {
            destroyRuntimeNpc(id);
            return true;
        },
        previewAnimation,
        triggerDialogueNodeAnimation,
        startAnimationScheduler,
        stopAnimationScheduler,
        destroyAllRuntime,
        stats: () => ({
            totalNpcs: npcs.size,
            activeRuntimeNpcs: runtimeHandles.size,
        }),
    };
}

module.exports = {
    createNpcService,
    resolveAnimationTickMs,
};

