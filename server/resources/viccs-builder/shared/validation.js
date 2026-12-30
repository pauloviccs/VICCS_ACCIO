// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Validation & Normalization
// Arquivo: shared/validation.js
// Descrição: Sanitização e validação server-authoritative de props,
//            NPCs, animações, diálogos e recompensas.
// ═══════════════════════════════════════════════════════════════

'use strict';

const {
    NPC_ENGINE_TYPES,
    NPC_INTERACTION_MODES,
    NPC_BEHAVIORS,
    NPC_GAITS,
    NPC_DISPOSITIONS,
    ANIM_MODES,
    CURATED_NPC_ANIMATIONS,
    REWARD_TYPES,
    CONDITION_TYPES,
    HOUSES,
} = require('./constants');

const SLUG_RE = /^[a-z0-9][a-z0-9_.-]{1,63}$/i;
const SAFE_MODEL_RE = /^\/[A-Za-z0-9_./-]+$/;

function cleanText(raw, maxLen = 160) {
    return String(raw ?? '')
        .replace(/[\x00-\x1f\x7f]/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function finiteNumber(raw, fallback, min, max) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    if (min !== undefined && n < min) return min;
    if (max !== undefined && n > max) return max;
    return Math.round(n * 1000) / 1000;
}

function isFiniteVector3(v) {
    return Boolean(
        v &&
        typeof v === 'object' &&
        Number.isFinite(Number(v.x)) &&
        Number.isFinite(Number(v.y)) &&
        Number.isFinite(Number(v.z)),
    );
}

const LOOP_RISK_AUDIO_CUES = new Set([
    'nurturing_brewing_completebrewing_play',
    'nurturing_brewing_cauldronspawn_play',
    'brewdone',
    'cauldron',
    'accio',
    'accio_cast',
]);

const LEGACY_ANIM_REMAP = new Map([
    [
        '/game/animation/human/animforge/body/posegroups/_professors/abraham_ronen/hndsbent/layered_animation/greet/hu_am_conv_ronen_greet_v01_anm.hu_am_conv_ronen_greet_v01_anm',
        '/Game/Animation/Human/Hu_BM_AncMag_Wave_anm.Hu_BM_AncMag_Wave_anm',
    ],
    [
        '/game/animation/human/animforge/body/posegroups/sit/hndslap/hu_ym_conv_sit_hndslap_idle_anm.hu_ym_conv_sit_hndslap_idle_anm',
        '/Game/Animation/Human/Hu_Cart_Bench_Idle_Cntr_anm.Hu_Cart_Bench_Idle_Cntr_anm',
    ],
]);

const LEGACY_VFX_REMAP = new Map([
    [
        '/game/vfx/niagara/ambientfx/vfx_ns_dustmotes_local.vfx_ns_dustmotes_local',
        '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local',
    ],
]);

/**
 * Sanitiza eventos sonoros evitando cues Wwise contínuos sem terminador em UI/NPCs.
 */
function sanitizeAudioCue(rawCue, maxLen = 96) {
    const rawTrimmed = String(rawCue ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
    if (!rawTrimmed) return null;
    const mapped = LEGACY_VFX_REMAP.get(rawTrimmed.toLowerCase()) || rawTrimmed;
    const clean = cleanText(mapped, maxLen);
    if (!clean) return null;
    const lower = clean.toLowerCase();
    if (LOOP_RISK_AUDIO_CUES.has(lower)) {
        return lower === 'cauldron' ? 'COM_38_Chest_Appearing_Stinger' : 'fgb_magic_item_pickup_Play';
    }
    return clean;
}

/**
 * Remapeia clipes de animação legados inválidos para equivalentes verificados no HL.
 */
function sanitizeAnimPath(rawAnim, maxLen = 240) {
    const rawTrimmed = String(rawAnim ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
    if (!rawTrimmed) return null;
    const remapped = LEGACY_ANIM_REMAP.get(rawTrimmed.toLowerCase()) || rawTrimmed;
    return cleanText(remapped, Math.max(160, maxLen)) || null;
}

/**
 * Remapeia caminhos de VFX legados inválidos para variantes funcionais no UE4/HL.
 */
function sanitizeVfxPath(rawVfx) {
    const rawTrimmed = String(rawVfx ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
    if (!rawTrimmed) return null;
    const remapped = LEGACY_VFX_REMAP.get(rawTrimmed.toLowerCase()) || rawTrimmed;
    return normalizeModelPath(remapped) || null;
}

/**
 * Resolve cue/alias/soundbank Wwise com proteção anti-loop e toca via hmp-audio (ou fallback para cliente).
 */
function dispatchWorldAudioFx({
    player,
    cue = null,
    vfx = null,
    position = null,
    positional = false,
    preferServerAudio = false,
    audioApi = null,
    viccsUiApi = null,
    resourceName = 'viccs-builder',
    ownerId = 'fx',
} = {}) {
    if (!player || player.connected === false) return { emitted: false, audioPlayedByServer: false };

    const safeCue = sanitizeAudioCue(cue);
    let resolvedCue = safeCue;
    let bank = null;
    if (resolvedCue && typeof audioApi?.catalog?.resolve === 'function') {
        try {
            resolvedCue = sanitizeAudioCue(audioApi.catalog.resolve(resolvedCue)) || resolvedCue;
        } catch (_) { }
    }
    if (resolvedCue && typeof audioApi?.catalog?.bankFor === 'function') {
        try {
            bank = String(audioApi.catalog.bankFor(resolvedCue) || '').trim() || null;
        } catch (_) { bank = null; }
    }
    if (!bank && resolvedCue && typeof Audio !== 'undefined' && typeof Audio.bankFor === 'function') {
        try {
            bank = String(Audio.bankFor(resolvedCue) || '').trim() || null;
        } catch (_) { bank = null; }
    }

    const safeVfx = vfx ? sanitizeVfxPath(vfx) : null;
    if (!resolvedCue && !safeVfx) return { emitted: false, audioPlayedByServer: false };

    let audioPlayedByServer = false;
    const is2dUiCue = Boolean(resolvedCue && /^(?:ui_|fgb_|dueling_|com_)/i.test(resolvedCue));
    if (preferServerAudio && resolvedCue && audioApi?.sounds) {
        try {
            const owner = { resource: resourceName, id: `${ownerId}-${player.id}` };
            const opts = { duration: 3.5 };
            let handle = null;
            if (!is2dUiCue && positional && position && Number.isFinite(Number(position.x)) && typeof audioApi.sounds.playAt === 'function') {
                handle = audioApi.sounds.playAt(owner, resolvedCue, position, { ...opts, range: 2800 });
            } else if (typeof audioApi.sounds.playForPlayer === 'function') {
                handle = audioApi.sounds.playForPlayer(owner, player, resolvedCue, opts);
            }
            audioPlayedByServer = Boolean(handle);
        } catch (_) {
            audioPlayedByServer = false;
        }
    }

    if (preferServerAudio && resolvedCue && !audioPlayedByServer && typeof viccsUiApi?.audioCue === 'function') {
        try {
            audioPlayedByServer = Boolean(viccsUiApi.audioCue(player, String(resolvedCue), 3.5));
        } catch (_) {
            audioPlayedByServer = false;
        }
    }

    let emitted = false;
    try {
        player.emit('viccs:builder:shop:fx', JSON.stringify({
            cue: resolvedCue || null,
            bank,
            vfx: safeVfx || null,
            position: position || null,
            positional: Boolean(positional && position),
            audioPlayedByServer,
        }));
        emitted = true;
    } catch (_) { }

    if (resolvedCue && !audioPlayedByServer && !emitted && typeof viccsUiApi?.audioCue === 'function') {
        try { viccsUiApi.audioCue(player, String(resolvedCue)); } catch (_) { }
    }
    return { emitted, audioPlayedByServer, cue: resolvedCue, bank, vfx: safeVfx };
}

function normalizeModelPath(rawModel) {
    const s = String(rawModel || '').trim();
    if (!s || s.length > 240) return '';
    if (!s.startsWith('/Game/')) return '';
    if (!SAFE_MODEL_RE.test(s)) return '';
    if (s.includes('.')) return s;
    const leaf = s.split('/').filter(Boolean).pop();
    if (!leaf) return '';
    return `${s}.${leaf}`;
}

function normalizePosition(raw, coordBound = 5e6) {
    if (!isFiniteVector3(raw)) return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const z = Number(raw.z);
    if (
        Math.abs(x) > coordBound ||
        Math.abs(y) > coordBound ||
        Math.abs(z) > coordBound
    ) {
        return null;
    }
    return {
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        z: Math.round(z * 100) / 100,
    };
}

function normalizeRotation(raw = {}) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const wrap = (val) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return 0;
        let a = n % 360;
        if (a > 180) a -= 360;
        if (a < -180) a += 360;
        return Math.round(a * 1000) / 1000;
    };
    return {
        pitch: wrap(r.pitch),
        yaw: wrap(r.yaw),
        roll: wrap(r.roll),
    };
}

function normalizeScale(raw, limits = {}) {
    const minS = Math.max(0.05, Number(limits.minScale) || 0.1);
    const maxS = Math.min(50, Number(limits.maxScale) || 10.0);
    if (typeof raw === 'number') {
        const s = finiteNumber(raw, 1, minS, maxS);
        return { x: s, y: s, z: s };
    }
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
        x: finiteNumber(obj.x, 1, minS, maxS),
        y: finiteNumber(obj.y, 1, minS, maxS),
        z: finiteNumber(obj.z, 1, minS, maxS),
    };
}

function normalizeBounds(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const extRaw = raw.extent || raw;
    const ex = Math.abs(Number(extRaw?.x));
    const ey = Math.abs(Number(extRaw?.y));
    const ez = Math.abs(Number(extRaw?.z));
    if (!Number.isFinite(ex) || !Number.isFinite(ey) || !Number.isFinite(ez)) return null;
    const clampExt = (v) => Math.max(4, Math.min(50000, Math.round(v * 100) / 100));
    const offRaw = raw.offset || {};
    const clampOff = (v) => finiteNumber(v, 0, -50000, 50000);
    return {
        offset: {
            x: clampOff(offRaw.x),
            y: clampOff(offRaw.y),
            z: clampOff(offRaw.z),
        },
        extent: {
            x: clampExt(ex),
            y: clampExt(ey),
            z: clampExt(ez),
        },
    };
}

function normalizeSlug(raw, fallbackPrefix = 'id') {
    const base = String(raw || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_.-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64);
    if (base.length >= 2 && SLUG_RE.test(base)) return base;
    return `${fallbackPrefix}_${Date.now().toString(36)}`.slice(0, 64);
}

/**
 * Normaliza e valida um Prop persistido.
 * @param {object} raw
 * @param {object} opts - { config, catalogMap, actorName }
 */
function normalizePropInput(raw, opts = {}) {
    if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'Payload de prop inválido.' };
    }
    const limits = opts.config?.limits || {};
    const pos = normalizePosition(raw.position);
    if (!pos) {
        return { ok: false, error: 'Posição 3D inválida ou fora dos limites do mapa.' };
    }

    let catalogId = cleanText(raw.catalogId, 96);
    let model = normalizeModelPath(raw.model);
    if (opts.catalogMap && catalogId && opts.catalogMap.has(catalogId)) {
        const catEntry = opts.catalogMap.get(catalogId);
        if (catEntry?.model) model = normalizeModelPath(catEntry.model);
    } else if (!model && opts.catalogMap) {
        return { ok: false, error: 'Informe um catalogId ou model /Game/... válido.' };
    }
    if (!model) {
        return { ok: false, error: 'Caminho de modelo deve começar com /Game/ e incluir Asset.Asset.' };
    }
    if (opts.config?.featureToggles?.requireValidatedCatalogModel && opts.catalogMap) {
        const byModel = [...opts.catalogMap.values()].find((e) => e.model === model);
        if (!byModel || byModel.validated === false) {
            return { ok: false, error: 'Modelo não validado no catálogo oficial.' };
        }
        if (!catalogId) catalogId = byModel.id;
    }

    const propId = raw.propId ? normalizeSlug(raw.propId, 'p') : `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const rot = normalizeRotation(raw.rotation || { yaw: raw.yaw });
    const scl = normalizeScale(raw.scale, limits);
    const mapId = cleanText(raw.map || raw.mapId || 'Overland', 120) || 'Overland';
    const areaId = cleanText(raw.areaId || '', 120) || null;
    const virtualWorld = Math.max(0, Math.min(2147483647, Math.trunc(Number(raw.virtualWorld) || 0)));
    const floorId = raw.floorId === null || raw.floorId === undefined || raw.floorId === ''
        ? null
        : Math.trunc(finiteNumber(raw.floorId, 0, -50, 200));

    return {
        ok: true,
        value: {
            propId: propId.slice(0, 40),
            catalogId: catalogId || 'custom_mesh',
            label: cleanText(raw.label || catalogId || model.split('.').pop(), 120),
            model,
            position: pos,
            rotation: rot,
            scale: scl,
            map: mapId,
            areaId,
            virtualWorld,
            floorId,
            collision: raw.collision !== false,
            locked: Boolean(raw.locked),
            groupId: cleanText(raw.groupId || '', 40) || null,
            material: cleanText(raw.material || '', 200) || null,
            drawDistance: Math.max(0, Math.min(200000, Math.trunc(Number(raw.drawDistance) || 0))),
            bounds: normalizeBounds(raw.bounds),
            sourceLevelKey: cleanText(raw.sourceLevelKey || '', 160) || null,
            rev: Math.max(1, Math.trunc(Number(raw.rev) || 1)),
            createdBy: cleanText(raw.createdBy || opts.actorName || '', 120) || null,
            updatedBy: cleanText(opts.actorName || raw.updatedBy || '', 120) || null,
        },
    };
}

function normalizeNpcAnimations(raw = {}) {
    const mode = ANIM_MODES.includes(raw.mode) ? raw.mode : 'loop';
    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    const items = [];
    for (const entry of rawItems.slice(0, 20)) {
        if (!entry || typeof entry !== 'object') continue;
        let clip = normalizeModelPath(sanitizeAnimPath(entry.clip, 240));
        let resolvedLabel = entry.label;
        const cleanAnimId = sanitizeAnimPath(entry.id || '', 96) || entry.id;
        if (!clip && cleanAnimId) {
            const curated = CURATED_NPC_ANIMATIONS.find(
                (c) => String(c.id).toLowerCase() === String(cleanAnimId).trim().toLowerCase(),
            );
            if (curated) {
                clip = normalizeModelPath(curated.clip);
                if (!resolvedLabel) resolvedLabel = curated.label;
            }
        }
        if (!clip) continue;
        items.push({
            id: normalizeSlug(entry.id || resolvedLabel || `anim_${items.length + 1}`, 'anim'),
            label: cleanText(resolvedLabel || clip.split('.').pop(), 80),
            clip,
            loop: entry.loop !== false,
            durationMs: Math.max(0, Math.min(600000, Math.trunc(Number(entry.durationMs) || 0))),
            gapMs: Math.max(0, Math.min(600000, Math.trunc(Number(entry.gapMs) || 0))),
            weight: Math.max(1, Math.min(100, Math.trunc(Number(entry.weight) || 1))),
        });
    }
    return {
        mode,
        items,
        smoothTransitions: raw.smoothTransitions !== false,
        playOnlyWhenPlayersNear: raw.playOnlyWhenPlayersNear !== false,
    };
}

/**
 * Normaliza e valida definição completa de NPC interativo.
 */
function normalizeNpcInput(raw, opts = {}) {
    if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'Payload de NPC inválido.' };
    }
    const pos = normalizePosition(raw.position);
    if (!pos) {
        return { ok: false, error: 'Posição do NPC inválida.' };
    }
    const npcCfg = opts.config?.npc || {};
    const engine = NPC_ENGINE_TYPES.includes(raw.engine) ? raw.engine : 'human';
    const modelId = cleanText(raw.modelId || raw.characterId || raw.archetypeId || 'EleazarFig', 96);
    if (!modelId || !/^[A-Za-z0-9_.-]{2,96}$/.test(modelId)) {
        return { ok: false, error: 'ID do personagem/arquétipo inválido.' };
    }

    const behaviorIds = NPC_BEHAVIORS.map((b) => b.id);
    const behaviorType = behaviorIds.includes(raw.behavior?.type) ? raw.behavior.type : 'idle';
    const waypoints = [];
    if (Array.isArray(raw.behavior?.waypoints)) {
        for (const wp of raw.behavior.waypoints.slice(0, 64)) {
            const p = normalizePosition(wp);
            if (!p) continue;
            waypoints.push({
                ...p,
                wait: finiteNumber(wp.wait, 2, 0, 3600),
                gait: NPC_GAITS.includes(wp.gait) ? wp.gait : 'walk',
            });
        }
    }

    let look = null;
    if (raw.look !== undefined && raw.look !== null && raw.look !== '') {
        if (typeof raw.look === 'string') {
            if (raw.look.length <= 65536) look = raw.look;
        } else if (typeof raw.look === 'object') {
            const s = JSON.stringify(raw.look);
            if (s.length <= 65536) look = raw.look;
        }
    }

    const radius = finiteNumber(raw.interaction?.radius, Number(npcCfg.defaultInteractRadiusCm) || 240, 50, 1500);
    const promptDistance = finiteNumber(
        raw.interaction?.promptDistance,
        Math.min(radius, Number(npcCfg.defaultPromptDistanceCm) || 210),
        40,
        radius,
    );

    const npcId = normalizeSlug(raw.npcId || raw.name || 'npc', 'npc');
    const propPath = raw.prop?.path ? normalizeModelPath(raw.prop.path) : '';

    return {
        ok: true,
        value: {
            npcId,
            name: cleanText(raw.name || modelId, 80) || npcId,
            title: cleanText(raw.title || '', 80),
            role: cleanText(raw.role || 'generic', 40) || 'generic',
            showNametag: raw.showNametag !== false,
            enabled: raw.enabled !== false,
            engine,
            modelId,
            coatColor: cleanText(raw.coatColor || raw.color || '', 64) || null,
            gender: raw.gender === 'female' ? 'female' : 'male',
            look,
            wand: typeof raw.wand === 'string' && raw.wand.trim()
                ? cleanText(raw.wand, 64)
                : Boolean(raw.wand),
            prop: propPath ? {
                path: propPath,
                socket: cleanText(raw.prop?.socket || 'WandSocket', 64) || 'WandSocket',
            } : null,
            position: pos,
            yaw: finiteNumber(raw.yaw, 0, -360, 360),
            scale: finiteNumber(raw.scale, 1, 0.2, 5.0),
            map: cleanText(raw.map || raw.mapId || 'Overland', 120) || 'Overland',
            areaId: cleanText(raw.areaId || '', 120) || null,
            virtualWorld: Math.max(0, Math.min(2147483647, Math.trunc(Number(raw.virtualWorld) || 0))),
            invincible: raw.invincible !== false,
            disposition: NPC_DISPOSITIONS.includes(raw.disposition) ? raw.disposition : 'friendly',
            maxHealth: finiteNumber(raw.maxHealth, 500, 10, 1000000),
            behavior: {
                type: behaviorType,
                wanderRadiusCm: finiteNumber(raw.behavior?.wanderRadiusCm, 450, 100, 5000),
                gait: NPC_GAITS.includes(raw.behavior?.gait) ? raw.behavior.gait : 'walk',
                loop: ['once', 'loop', 'pingpong'].includes(raw.behavior?.loop) ? raw.behavior.loop : 'loop',
                lookAtNearestPlayer: Boolean(raw.behavior?.lookAtNearestPlayer),
                waypoints,
            },
            animations: normalizeNpcAnimations(raw.animations || {}),
            interaction: {
                primaryAction: NPC_INTERACTION_MODES.some((m) => m.id === raw.interaction?.primaryAction)
                    ? String(raw.interaction.primaryAction)
                    : 'auto',
                interactAnim: (() => {
                    const rawAnim = String(raw.interaction?.interactAnim ?? '').trim();
                    const lower = rawAnim.toLowerCase();
                    if (!rawAnim || lower === 'none') return 'none';
                    if (lower === 'gesture_greet_ronen' && raw.interaction?.interactAnimOptIn !== true) return 'none';
                    return sanitizeAnimPath(rawAnim, 160) || rawAnim || 'none';
                })(),
                interactAnimOptIn: (() => {
                    const rawAnim = String(raw.interaction?.interactAnim ?? '').trim();
                    const lower = rawAnim.toLowerCase();
                    if (!rawAnim || lower === 'none') return false;
                    if (lower === 'gesture_greet_ronen') return raw.interaction?.interactAnimOptIn === true;
                    return true;
                })(),
                promptLabel: cleanText(raw.interaction?.promptLabel || `Falar com ${cleanText(raw.name || modelId, 60)}`, 80),
                radius,
                promptDistance,
                promptOffsetZ: finiteNumber(raw.interaction?.promptOffsetZ, 45, -200, 400),
                cooldownMs: Math.max(0, Math.min(3600000, Math.trunc(Number(raw.interaction?.cooldownMs ?? npcCfg.defaultCooldownMs ?? 600)))),
                requiredHouse: HOUSES.includes(String(raw.interaction?.requiredHouse || '').toLowerCase())
                    ? String(raw.interaction.requiredHouse).toLowerCase()
                    : null,
                requiredGroup: cleanText(raw.interaction?.requiredGroup || '', 48) || null,
                blockedMessage: cleanText(raw.interaction?.blockedMessage || '', 140),
            },
            links: {
                dialogueId: raw.links?.dialogueId ? normalizeSlug(raw.links.dialogueId, 'dlg') : null,
                shopId: cleanText(raw.links?.shopId || '', 64) || null,
                locationBehaviorId: cleanText(raw.links?.locationBehaviorId || '', 64) || null,
                questId: cleanText(raw.links?.questId || '', 64) || null,
            },
            audio: {
                onOpenCue: sanitizeAudioCue(raw.audio?.onOpenCue),
                onCloseCue: sanitizeAudioCue(raw.audio?.onCloseCue),
                onTradeCue: sanitizeAudioCue(raw.audio?.onTradeCue),
            },
            vfx: {
                onOpenVfx: raw.vfx?.onOpenVfx ? sanitizeVfxPath(raw.vfx.onOpenVfx) : null,
                onTradeVfx: raw.vfx?.onTradeVfx ? sanitizeVfxPath(raw.vfx.onTradeVfx) : null,
            },
            notes: cleanText(raw.notes || '', 300),
            rev: Math.max(1, Math.trunc(Number(raw.rev) || 1)),
            createdBy: cleanText(raw.createdBy || opts.actorName || '', 120) || null,
            updatedBy: cleanText(opts.actorName || raw.updatedBy || '', 120) || null,
        },
    };
}

function normalizeCondition(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const allowed = CONDITION_TYPES.map((c) => c.id);
    const type = String(raw.type || '').trim();
    if (!allowed.includes(type)) return null;
    return {
        type,
        value: cleanText(raw.value ?? '', 120),
        amount: Math.max(0, Math.min(1000000, Math.trunc(Number(raw.amount) || 0))),
        negate: Boolean(raw.negate),
    };
}

function normalizeReward(raw, rewardCfg = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const allowed = REWARD_TYPES.map((r) => r.id);
    const type = String(raw.type || '').trim();
    if (!allowed.includes(type)) return null;

    if (type === 'item') {
        const itemId = cleanText(raw.itemId || raw.value || '', 96);
        if (!itemId) return null;
        const maxItems = Math.max(1, Number(rewardCfg.maxItemsPerOption) || 5);
        const count = Math.max(1, Math.min(maxItems, Math.trunc(Number(raw.count ?? raw.amount) || 1)));
        return { type: 'item', itemId, count };
    }
    if (type === 'galleons') {
        const maxG = Math.max(1, Number(rewardCfg.maxGalleonsPerOption) || 50);
        const amount = Math.max(1, Math.min(maxG, Math.trunc(Number(raw.amount ?? raw.value) || 1)));
        return { type: 'galleons', amount };
    }
    if (type === 'xp') {
        const scope = String(raw.scope || 'step').trim().toLowerCase() === 'quest' ? 'quest' : 'step';
        const maxXp = scope === 'quest'
            ? Math.max(1, Number(rewardCfg.maxQuestXp) || 500)
            : Math.max(1, Number(rewardCfg.maxStepXp || rewardCfg.maxXpPerOption) || 200);
        const rawAmt = raw.amount ?? raw.value;
        const parsedAmt = (rawAmt === undefined || rawAmt === null || rawAmt === '')
            ? (Number(rewardCfg.defaultQuestXp) || 80)
            : Math.trunc(Number(rawAmt) || 0);
        if (parsedAmt <= 0) return null;
        return {
            type: 'xp',
            scope,
            amount: Math.min(maxXp, parsedAmt),
            reason: cleanText(raw.reason || '', 160) || null,
        };
    }
    if (type === 'spell') {
        const spellId = cleanText(raw.spellId || raw.value || '', 64).toLowerCase();
        if (!spellId) return null;
        return { type: 'spell', spellId };
    }
    if (type === 'housePoints') {
        const maxP = Math.max(1, Number(rewardCfg.maxHousePointsPerOption) || 10);
        const amount = Math.max(1, Math.min(maxP, Math.trunc(Number(raw.amount ?? raw.value) || 1)));
        const house = HOUSES.includes(String(raw.house || '').toLowerCase()) ? String(raw.house).toLowerCase() : 'player';
        return { type: 'housePoints', amount, house };
    }
    if (type === 'flag') {
        const flagKey = cleanText(raw.flagKey || raw.value || '', 64);
        if (!flagKey) return null;
        return { type: 'flag', flagKey, flagValue: cleanText(raw.flagValue ?? '1', 64) || '1' };
    }
    if (type === 'notify') {
        const message = cleanText(raw.message || raw.value || '', 180);
        if (!message) return null;
        return { type: 'notify', message, tone: cleanText(raw.tone || 'success', 24) || 'success' };
    }
    return null;
}

/**
 * Normaliza e valida um grafo completo de diálogo com nós, opções, condições e recompensas.
 */
function normalizeDialogueInput(raw, opts = {}) {
    if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'Payload de diálogo inválido.' };
    }
    const dlgCfg = opts.config?.dialogue || {};
    const rewardCfg = opts.config?.rewards || {};
    const maxNodes = Math.max(2, Number(dlgCfg.maxNodes) || 60);
    const maxOpts = Math.max(1, Number(dlgCfg.maxOptionsPerNode) || 6);
    const maxTextLen = Math.max(60, Number(dlgCfg.maxTextLength) || 600);

    const dialogueId = normalizeSlug(raw.dialogueId || raw.label || 'dialogo', 'dlg');
    const label = cleanText(raw.label || dialogueId, 160) || dialogueId;
    const rawNodes = raw.nodes && typeof raw.nodes === 'object' ? raw.nodes : {};
    const nodeEntries = Object.entries(rawNodes).slice(0, maxNodes);

    if (nodeEntries.length === 0) {
        return { ok: false, error: 'O diálogo precisa ter ao menos um nó.' };
    }

    const nodes = {};
    for (const [rawKey, rawNode] of nodeEntries) {
        if (!rawNode || typeof rawNode !== 'object') continue;
        const nodeId = normalizeSlug(rawKey, 'n');
        const options = [];
        const usedOptIds = new Set();
        for (const rawOpt of (Array.isArray(rawNode.options) ? rawNode.options : []).slice(0, maxOpts)) {
            if (!rawOpt || typeof rawOpt !== 'object') continue;
            let optId = normalizeSlug(rawOpt.id || rawOpt.label || `opt_${options.length + 1}`, 'o');
            while (usedOptIds.has(optId)) optId = `${optId}_2`.slice(0, 64);
            usedOptIds.add(optId);

            const conditions = (Array.isArray(rawOpt.conditions) ? rawOpt.conditions : [])
                .map(normalizeCondition)
                .filter(Boolean);
            const rewards = (Array.isArray(rawOpt.rewards) ? rawOpt.rewards : [])
                .map((r) => normalizeReward(r, rewardCfg))
                .filter(Boolean);

            const nextNode = rawOpt.end ? null : (rawOpt.next ? normalizeSlug(rawOpt.next, 'n') : null);
            options.push({
                id: optId,
                label: cleanText(rawOpt.label || 'Continuar', 120) || 'Continuar',
                conditions,
                rewards,
                once: Boolean(rawOpt.once),
                cooldownMs: Math.max(0, Math.min(86400000, Math.trunc(Number(rawOpt.cooldownMs) || 0))),
                next: nextNode,
                end: Boolean(rawOpt.end || !nextNode),
                openShop: Boolean(rawOpt.openShop),
                shopId: rawOpt.shopId ? cleanText(rawOpt.shopId, 64) : null,
                locationBehaviorId: rawOpt.locationBehaviorId ? cleanText(rawOpt.locationBehaviorId, 80) : null,
            });
        }
        if (options.length === 0) {
            options.push({
                id: 'o_fechar',
                label: 'Encerrar conversa',
                conditions: [],
                rewards: [],
                once: false,
                cooldownMs: 0,
                next: null,
                end: true,
                openShop: false,
                shopId: null,
                locationBehaviorId: null,
            });
        }

        nodes[nodeId] = {
            speaker: cleanText(rawNode.speaker || '{npc.name}', 80) || '{npc.name}',
            text: cleanText(rawNode.text || '', maxTextLen),
            anim: sanitizeAnimPath(rawNode.anim || '', 160),
            audioCue: sanitizeAudioCue(rawNode.audioCue || '', 96),
            vfx: rawNode.vfx ? sanitizeVfxPath(rawNode.vfx) : null,
            options,
        };
    }

    const start = normalizeSlug(raw.start || Object.keys(nodes)[0], 'n');
    const graphCheck = validateDialogueGraph({ start, nodes });
    if (!graphCheck.ok) {
        return { ok: false, error: graphCheck.errors[0], warnings: graphCheck.warnings };
    }

    return {
        ok: true,
        warnings: graphCheck.warnings,
        value: {
            dialogueId,
            label,
            start,
            nodes,
            rev: Math.max(1, Math.trunc(Number(raw.rev) || 1)),
            updatedBy: cleanText(opts.actorName || raw.updatedBy || '', 120) || null,
        },
    };
}

/**
 * Valida integridade estrutural de uma árvore de diálogo.
 */
function validateDialogueGraph(dialogue) {
    const errors = [];
    const warnings = [];
    const nodes = dialogue?.nodes && typeof dialogue.nodes === 'object' ? dialogue.nodes : {};
    const nodeIds = new Set(Object.keys(nodes));
    const start = String(dialogue?.start || '');

    if (!start || !nodeIds.has(start)) {
        errors.push(`Nó inicial '${start || '(vazio)'}' não existe no diálogo.`);
    }

    for (const [id, node] of Object.entries(nodes)) {
        if (!node.text || !String(node.text).trim()) {
            errors.push(`Nó '${id}' está sem texto.`);
        }
        const opts = Array.isArray(node.options) ? node.options : [];
        if (opts.length === 0) {
            errors.push(`Nó '${id}' precisa de pelo menos 1 opção.`);
        }
        for (const opt of opts) {
            if (!opt.end && (!opt.next || !nodeIds.has(opt.next))) {
                errors.push(`Opção '${opt.id}' no nó '${id}' aponta para nó inexistente '${opt.next}'.`);
            }
        }
    }

    // BFS para detectar nós inalcançáveis
    if (nodeIds.has(start)) {
        const visited = new Set([start]);
        const queue = [start];
        while (queue.length > 0) {
            const cur = queue.shift();
            const opts = Array.isArray(nodes[cur]?.options) ? nodes[cur].options : [];
            for (const opt of opts) {
                if (!opt.end && opt.next && nodeIds.has(opt.next) && !visited.has(opt.next)) {
                    visited.add(opt.next);
                    queue.push(opt.next);
                }
            }
        }
        for (const id of nodeIds) {
            if (!visited.has(id)) {
                warnings.push(`Nó '${id}' está inalcançável a partir de '${start}'.`);
            }
        }
    }

    return { ok: errors.length === 0, errors, warnings };
}

/**
 * Substitui placeholders seguros ({player.name}, {player.house}, {npc.name}) no servidor.
 */
function resolveTemplateText(text, vars = {}) {
    return String(text ?? '')
        .replace(/\{player\.name\}/g, cleanText(vars.playerName || 'Bruxo(a)', 80))
        .replace(/\{player\.house\}/g, cleanText(vars.playerHouse || 'Sem Casa', 40))
        .replace(/\{npc\.name\}/g, cleanText(vars.npcName || 'Habitante', 80));
}

function normalizeShopOfferInput(raw, index = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const item = cleanText(raw.item || raw.itemId || '', 96);
    if (!item) return null;

    const rawBuy = raw.buyPrice !== null && raw.buyPrice !== undefined && raw.buyPrice !== ''
        ? Math.trunc(Number(raw.buyPrice))
        : null;
    const rawSell = raw.sellPrice !== null && raw.sellPrice !== undefined && raw.sellPrice !== ''
        ? Math.trunc(Number(raw.sellPrice))
        : null;

    const buyPrice = rawBuy !== null && Number.isFinite(rawBuy) && rawBuy >= 0 ? Math.min(10000000, rawBuy) : null;
    const sellPrice = rawSell !== null && Number.isFinite(rawSell) && rawSell >= 0 ? Math.min(10000000, rawSell) : null;
    if (buyPrice === null && sellPrice === null) return null;

    const rawStock = raw.stock !== null && raw.stock !== undefined && raw.stock !== '' && raw.unlimitedStock !== true
        ? Math.trunc(Number(raw.stock))
        : null;
    const stock = rawStock !== null && Number.isFinite(rawStock) && rawStock >= 0 ? Math.min(999999, rawStock) : null;

    const maxQuantity = Math.max(1, Math.min(999, Math.trunc(Number(raw.maxQuantity) || 20)));
    const offerId = normalizeSlug(raw.id || `offer_${index + 1}_${item}`, 'of');

    return {
        id: offerId,
        item,
        label: cleanText(raw.label || '', 120) || null,
        description: cleanText(raw.description || '', 220) || null,
        icon: cleanText(raw.icon || '', 260) || null,
        category: cleanText(raw.category || '', 48) || null,
        buyPrice,
        sellPrice,
        stock,
        maxQuantity,
    };
}

function normalizeShopInput(raw, opts = {}) {
    if (!raw || typeof raw !== 'object') {
        return { ok: false, error: 'Payload de loja inválido.' };
    }
    const maxOffers = Math.max(1, Math.min(24, Number(opts.config?.shop?.maxOffersPerShop) || 24));
    const shopId = normalizeSlug(raw.shopId || raw.id || raw.label || 'loja', 'shop');
    const label = cleanText(raw.label || shopId, 120) || shopId;
    const rawOffers = Array.isArray(raw.offers) ? raw.offers : [];

    const offers = [];
    const usedIds = new Set();
    for (let i = 0; i < rawOffers.length && offers.length < maxOffers; i++) {
        const norm = normalizeShopOfferInput(rawOffers[i], i);
        if (!norm) continue;
        let oid = norm.id;
        let suffix = 2;
        while (usedIds.has(oid)) {
            oid = `${norm.id.slice(0, 56)}_${suffix++}`;
        }
        usedIds.add(oid);
        norm.id = oid;
        offers.push(norm);
    }

    if (rawOffers.length > 0 && offers.length === 0) {
        return { ok: false, error: 'Nenhuma oferta válida na loja. Informe ao menos preço de venda ou compra.' };
    }

    const houseRaw = String(raw.requiredHouse || '').toLowerCase();
    return {
        ok: true,
        value: {
            shopId,
            label,
            description: cleanText(raw.description || '', 260),
            currency: 'galleons',
            npcId: raw.npcId ? normalizeSlug(raw.npcId, 'npc') : null,
            enabled: raw.enabled !== false,
            greeting: cleanText(raw.greeting || 'Bem-vindo(a)! Veja o que tenho no estoque hoje.', 240),
            thanksBuyMsg: cleanText(raw.thanksBuyMsg || 'Obrigado pela compra! Faça bom uso.', 180),
            thanksSellMsg: cleanText(raw.thanksSellMsg || 'Negócio fechado! Aqui estão os seus Galeões.', 180),
            openCue: sanitizeAudioCue(raw.openCue || 'UI_Menu_Open') || 'UI_Menu_Open',
            buyCue: sanitizeAudioCue(raw.buyCue || 'fgb_magic_item_pickup_Play') || 'fgb_magic_item_pickup_Play',
            sellCue: sanitizeAudioCue(raw.sellCue || 'COM_38_Chest_Appearing_Stinger') || 'COM_38_Chest_Appearing_Stinger',
            errorCue: sanitizeAudioCue(raw.errorCue || 'UI_Vendor_Not_Enough_Money') || 'UI_Vendor_Not_Enough_Money',
            openVfx: raw.openVfx === undefined
                ? (opts.config?.shop?.defaultOpenVfx || '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies')
                : (raw.openVfx ? sanitizeVfxPath(raw.openVfx) : null),
            tradeVfx: raw.tradeVfx === undefined
                ? (opts.config?.shop?.defaultTradeVfx || '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE')
                : (raw.tradeVfx ? sanitizeVfxPath(raw.tradeVfx) : null),
            thanksAnim: (() => {
                const rawAnim = String(raw.thanksAnim ?? '').trim();
                if (!rawAnim || rawAnim.toLowerCase() === 'none') return 'none';
                return sanitizeAnimPath(rawAnim, 160) || rawAnim || 'none';
            })(),
            requiredHouse: HOUSES.includes(houseRaw) ? houseRaw : null,
            requiredGroup: cleanText(raw.requiredGroup || '', 48) || null,
            offers,
            rev: Math.max(1, Math.trunc(Number(raw.rev) || 1)),
            createdBy: cleanText(raw.createdBy || opts.actorName || '', 120) || null,
            updatedBy: cleanText(opts.actorName || raw.updatedBy || '', 120) || null,
        },
    };
}

module.exports = {
    SLUG_RE,
    cleanText,
    finiteNumber,
    isFiniteVector3,
    sanitizeAudioCue,
    sanitizeAnimPath,
    sanitizeVfxPath,
    dispatchWorldAudioFx,
    normalizeModelPath,
    normalizePosition,
    normalizeRotation,
    normalizeScale,
    normalizeSlug,
    normalizePropInput,
    normalizeNpcInput,
    normalizeNpcAnimations,
    normalizeDialogueInput,
    validateDialogueGraph,
    resolveTemplateText,
    normalizeShopOfferInput,
    normalizeShopInput,
};

