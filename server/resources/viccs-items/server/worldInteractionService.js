// ═══════════════════════════════════════════════════════════════
// VICCS Accio — World Interaction Service (Frente C)
// Arquivo: server/resources/viccs-items/server/worldInteractionService.js
// Descricao: Camada declarativa unica para nos de coleta (`node`)
//            e estacoes (`station`), integrada ao `hmp-interact`
//            e sinalizacao diegetica (`viccs:worldDrops:*`).
//            Regra aprovada: mantem SEMPRE `Alt+F` consistente
//            com o Olho Magico (`standalonePrompt: false`).
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');

const DEFAULT_RESOURCE_NAME = 'viccs-items';
const VALID_KINDS = new Set(['node', 'station']);
const VALID_HARVEST_METHODS = new Set(['interact', 'spell', 'spell_or_interact']);
const ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/;
const MAX_LABEL_LEN = 64;
const DEFAULT_INTERACTION_KEY = 'alt+f';

const BASE_DEFAULTS = Object.freeze({
    radius: 1050,
    promptDistance: 1050,
    promptOffsetZ: 35,
    cooldownMs: 1500,
    respawnSec: 60,
    harvestMethod: 'interact',
    requiredTool: null,
    progressMs: 1500,
    interactionKey: DEFAULT_INTERACTION_KEY,
    standalonePrompt: false,
    diegetic: Object.freeze({
        enabled: true,
        distanceM: 12,
        intensity: 0.7,
    }),
});

function toFiniteNumber(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function clamp(value, min, max, fallback) {
    const n = toFiniteNumber(value);
    if (n === null) return fallback;
    return Math.max(min, Math.min(max, n));
}

function sanitizeText(raw, maxLen = MAX_LABEL_LEN, fallback = '') {
    const clean = String(raw ?? '')
        .replace(/<[^>]*>/g, '')
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, maxLen);
    return clean || fallback;
}

function normalizePosition(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = toFiniteNumber(raw.x);
    const y = toFiniteNumber(raw.y);
    const z = toFiniteNumber(raw.z);
    if (x === null || y === null || z === null) return null;
    return { x, y, z };
}

function normalizeDefaults(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const dieg = src.diegetic && typeof src.diegetic === 'object' ? src.diegetic : {};
    const radius = Math.round(clamp(src.radius, 50, 2000, BASE_DEFAULTS.radius));
    const promptDistance = Math.round(clamp(src.promptDistance, 25, radius, Math.min(BASE_DEFAULTS.promptDistance, radius)));
    const harvestMethodRaw = String(src.harvestMethod || BASE_DEFAULTS.harvestMethod).trim().toLowerCase();
    const harvestMethod = VALID_HARVEST_METHODS.has(harvestMethodRaw) ? harvestMethodRaw : BASE_DEFAULTS.harvestMethod;
    const requiredTool = src.requiredTool ? sanitizeText(src.requiredTool, 64, null) : null;
    return {
        radius,
        promptDistance,
        promptOffsetZ: Math.round(clamp(src.promptOffsetZ, -1000, 5000, BASE_DEFAULTS.promptOffsetZ)),
        cooldownMs: Math.round(clamp(src.cooldownMs, 0, 3_600_000, BASE_DEFAULTS.cooldownMs)),
        respawnSec: Math.round(clamp(src.respawnSec, 0, 86_400, BASE_DEFAULTS.respawnSec)),
        harvestMethod,
        requiredTool,
        progressMs: Math.round(clamp(src.progressMs, 0, 60_000, BASE_DEFAULTS.progressMs)),
        // Regra aprovada: sempre Alt+F com standalonePrompt: false
        interactionKey: DEFAULT_INTERACTION_KEY,
        standalonePrompt: false,
        diegetic: {
            enabled: dieg.enabled !== undefined ? Boolean(dieg.enabled) : BASE_DEFAULTS.diegetic.enabled,
            distanceM: Math.round(clamp(dieg.distanceM, 3, 30, BASE_DEFAULTS.diegetic.distanceM)),
            intensity: Math.round(clamp(dieg.intensity, 0.1, 1.0, BASE_DEFAULTS.diegetic.intensity) * 100) / 100,
        },
    };
}

function normalizeWorldNode(raw, defaults = BASE_DEFAULTS) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ok: false, reason: 'invalid_definition', forcedAltF: false };
    }
    const id = String(raw.id ?? '').trim();
    if (!ID_REGEX.test(id)) {
        return { ok: false, reason: 'invalid_id', forcedAltF: false };
    }
    const kind = String(raw.kind ?? '').trim().toLowerCase();
    if (!VALID_KINDS.has(kind)) {
        return { ok: false, reason: 'invalid_kind', forcedAltF: false };
    }
    const position = normalizePosition(raw.position || raw.pos);
    if (!position) {
        return { ok: false, reason: 'invalid_position', forcedAltF: false };
    }
    const subtype = sanitizeText(raw.subtype || (kind === 'station' ? 'workbench' : 'ingredient'), 32, 'ingredient')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '');
    if (!subtype) {
        return { ok: false, reason: 'invalid_subtype', forcedAltF: false };
    }
    const label = sanitizeText(raw.label, MAX_LABEL_LEN, id);

    const base = normalizeDefaults(defaults);
    const radius = Math.round(clamp(raw.radius, 50, 2000, base.radius));
    const promptDistance = Math.round(clamp(raw.promptDistance, 25, radius, Math.min(base.promptDistance, radius)));
    const defaultPromptOffsetZ = kind === 'node' ? 35 : base.promptOffsetZ;
    const promptOffsetZ = Math.round(clamp(raw.promptOffsetZ, -1000, 5000, defaultPromptOffsetZ));
    const cooldownMs = Math.round(clamp(raw.cooldownMs, 0, 3_600_000, base.cooldownMs));
    const defaultRespawn = kind === 'station' ? 0 : base.respawnSec;
    const respawnSec = Math.round(clamp(raw.respawnSec, 0, 86_400, defaultRespawn));
    const progressMs = Math.round(clamp(raw.progressMs, 0, 60_000, base.progressMs));

    const harvestRaw = String(raw.harvestMethod ?? base.harvestMethod).trim().toLowerCase();
    const harvestMethod = VALID_HARVEST_METHODS.has(harvestRaw) ? harvestRaw : base.harvestMethod;

    const requiredToolRaw = raw.requiredTool !== undefined ? raw.requiredTool : base.requiredTool;
    const requiredTool = requiredToolRaw ? sanitizeText(requiredToolRaw, 64, null) : null;

    // Detecção de tentativa de habilitar F direto (bloqueada por política).
    const requestedKey = raw.interactionKey !== undefined ? String(raw.interactionKey).trim().toLowerCase() : DEFAULT_INTERACTION_KEY;
    const forcedAltF = raw.standalonePrompt === true || requestedKey !== DEFAULT_INTERACTION_KEY;

    const rawDieg = raw.diegetic && typeof raw.diegetic === 'object' ? raw.diegetic : {};
    const diegetic = {
        enabled: rawDieg.enabled !== undefined ? Boolean(rawDieg.enabled) : base.diegetic.enabled,
        distanceM: Math.round(clamp(rawDieg.distanceM, 3, 30, base.diegetic.distanceM)),
        intensity: Math.round(clamp(rawDieg.intensity, 0.1, 1.0, base.diegetic.intensity) * 100) / 100,
    };

    const node = {
        id,
        kind,
        subtype,
        label,
        position,
        radius,
        promptDistance,
        promptOffsetZ,
        cooldownMs,
        respawnSec,
        harvestMethod,
        requiredTool,
        progressMs,
        // Regra aprovada e imutável: manter Alt+F consistente com o Olho Mágico
        interactionKey: DEFAULT_INTERACTION_KEY,
        standalonePrompt: false,
        diegetic,
    };

    if (raw.model !== undefined && raw.model !== null && String(raw.model).trim() !== '') {
        node.model = sanitizeText(raw.model, 256, '');
    }
    if (raw.areaId) node.areaId = sanitizeText(raw.areaId, 128, '');
    if (raw.regionId) node.regionId = sanitizeText(raw.regionId, 128, '');
    if (raw.virtualWorld !== undefined && raw.virtualWorld !== null) {
        const vw = toFiniteNumber(raw.virtualWorld);
        if (vw !== null && vw >= 0) node.virtualWorld = Math.trunc(vw);
    }
    if (raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)) {
        node.metadata = { ...raw.metadata };
    }

    return { ok: true, node, forcedAltF };
}

function cloneNode(node) {
    if (!node) return null;
    const out = {
        ...node,
        position: { ...node.position },
        diegetic: { ...node.diegetic },
    };
    if (node.metadata) out.metadata = { ...node.metadata };
    return out;
}

function readConfigFile(filePath, logger) {
    if (!filePath || typeof filePath !== 'string') return null;
    try {
        if (!fs.existsSync(filePath)) return null;
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            logger?.warn?.(`[world-interaction] Override invalido (nao e objeto): ${filePath}`);
            return null;
        }
        return parsed;
    } catch (err) {
        logger?.warn?.(`[world-interaction] Falha ao ler override ${filePath}: ${err?.message || String(err)}`);
        return null;
    }
}

function resolveInteractAdapter(api) {
    if (!api || typeof api !== 'object') return null;
    if (api.points && typeof api.points.register === 'function') {
        return {
            register: (def) => api.points.register(def),
            unregister: typeof api.points.unregister === 'function'
                ? (id, resource) => api.points.unregister(id, resource)
                : () => false,
        };
    }
    if (typeof api.register === 'function') {
        return {
            register: (def) => api.register(def),
            unregister: typeof api.unregister === 'function'
                ? (id, resource) => api.unregister(id, resource)
                : () => false,
        };
    }
    return null;
}

function defaultToolCheck(requiredTool, ctx = {}) {
    if (!requiredTool) return { ok: true };
    const needle = String(requiredTool).trim().toLowerCase();

    const candidateEntries = [];
    if (ctx.equippedTool && typeof ctx.equippedTool === 'object') candidateEntries.push(ctx.equippedTool);
    if (ctx.equippedTools && typeof ctx.equippedTools === 'object') {
        for (const val of Object.values(ctx.equippedTools)) {
            if (val && typeof val === 'object') candidateEntries.push(val);
        }
    }
    if (ctx.player && typeof ctx.player === 'object') {
        if (ctx.player.equippedTool && typeof ctx.player.equippedTool === 'object') {
            candidateEntries.push(ctx.player.equippedTool);
        }
        if (ctx.player.equippedTools && typeof ctx.player.equippedTools === 'object') {
            for (const val of Object.values(ctx.player.equippedTools)) {
                if (val && typeof val === 'object') candidateEntries.push(val);
            }
        }
    }

    for (const entry of candidateEntries) {
        const id = String(entry.itemId || entry.name || entry.id || '').trim().toLowerCase();
        if (id && id === needle) {
            if (entry.broken === true || (entry.durability !== undefined && Number(entry.durability) <= 0)) {
                return { ok: false, reason: 'tool_broken', requiredTool };
            }
            return { ok: true, tool: entry };
        }
    }

    if (typeof ctx.toolId === 'string' && ctx.toolId.trim().toLowerCase() === needle) {
        if (ctx.toolBroken === true) return { ok: false, reason: 'tool_broken', requiredTool };
        return { ok: true };
    }

    return { ok: false, reason: 'missing_tool', requiredTool };
}

function createWorldInteractionService({
    defaultNodesConfig = null,
    overridePath = null,
    resource = DEFAULT_RESOURCE_NAME,
    getInteractApi = null,
    events = null,
    logger = null,
    now = () => Date.now(),
    setTimeoutFn = (fn, ms) => setTimeout(fn, ms),
    clearTimeoutFn = (id) => clearTimeout(id),
    checkRequiredTool = null,
    checkWandReady = null,
    resolveToolLabel = null,
    keepDiegeticOnCooldown = false,
    onNodeInteract = null,
    onStationInteract = null,
} = {}) {
    const nodes = new Map();
    const disposers = new Map();
    const diegeticActive = new Set();
    const cooldowns = new Map(); // `${nodeId}|${playerKey}` -> lastTriggerTs
    const harvestedUntil = new Map(); // nodeId -> respawnAtMs
    const respawnTimers = new Map(); // nodeId -> timerHandle

    let nodeHandler = typeof onNodeInteract === 'function' ? onNodeInteract : null;
    let stationHandler = typeof onStationInteract === 'function' ? onStationInteract : null;
    let wandCheckHandler = typeof checkWandReady === 'function' ? checkWandReady : null;
    let currentDefaults = normalizeDefaults(defaultNodesConfig?.defaults);
    let stopped = false;
    let forcedAltFCount = 0;
    let rejectedCount = 0;
    let triggeredCount = 0;
    let deniedCount = 0;
    let registeredInInteractCount = 0;

    function logWarn(msg) {
        if (logger && typeof logger.warn === 'function') {
            try { logger.warn(`[world-interaction] ${msg}`); } catch (_) {}
        }
    }

    function diegeticIdFor(nodeId) {
        return `world:${nodeId}`;
    }

    function emitEvent(name, payload) {
        if (!events || typeof events.emit !== 'function') return;
        try {
            events.emit(name, payload);
        } catch (err) {
            logWarn(`Falha ao emitir '${name}': ${err?.message || String(err)}`);
        }
    }

    function registerDiegetic(node, stateOpts = {}) {
        if (!node || !node.diegetic || node.diegetic.enabled === false) return false;
        const dropId = diegeticIdFor(node.id);
        const promptDistance = Math.round(clamp(node.promptDistance, 25, 2000, BASE_DEFAULTS.promptDistance));
        const rawDistM = Math.round(clamp(node.diegetic.distanceM, 3, 30, BASE_DEFAULTS.diegetic.distanceM));
        const distanceM = Math.round(clamp(Math.max(rawDistM, Math.ceil(promptDistance / 100)), 3, 30, BASE_DEFAULTS.diegetic.distanceM));
        const rawTier = toFiniteNumber(node.metadata?.tier);
        const tier = rawTier !== null && rawTier >= 1 ? Math.trunc(rawTier) : 1;
        const skillId = node.metadata?.skillId ? sanitizeText(node.metadata.skillId, 48, node.subtype) : node.subtype;
        const icon = (typeof node.metadata?.icon === 'string' && node.metadata.icon.trim())
            ? node.metadata.icon.trim()
            : null;
        const requiredTool = node.requiredTool || null;
        const requiredToolLabel = formatToolLabel(requiredTool, node);

        const opts = stateOpts && typeof stateOpts === 'object' ? stateOpts : {};
        const cooldown = Boolean(opts.cooldown);
        const rawRespawnAt = toFiniteNumber(opts.respawnAt);
        const respawnAt = cooldown && rawRespawnAt !== null && rawRespawnAt > 0 ? rawRespawnAt : null;
        const rawTotalMs = toFiniteNumber(opts.cooldownTotalMs);
        const cooldownTotalMs = cooldown && rawTotalMs !== null && rawTotalMs > 0 ? Math.round(rawTotalMs) : 0;

        emitEvent('viccs:worldDrops:register', {
            id: dropId,
            label: node.label,
            kind: node.kind === 'station' ? 'station' : 'node',
            pos: { ...node.position },
            distanceM,
            promptDistance,
            interactionKey: DEFAULT_INTERACTION_KEY,
            beacon: true,
            intensity: node.diegetic.intensity,
            skillId,
            tier,
            icon,
            requiredTool,
            requiredToolLabel,
            cooldown,
            depleted: cooldown,
            respawnAt,
            cooldownTotalMs,
        });
        diegeticActive.add(node.id);
        return true;
    }

    function removeDiegetic(nodeId) {
        if (!diegeticActive.has(nodeId)) return false;
        emitEvent('viccs:worldDrops:remove', { id: diegeticIdFor(nodeId) });
        diegeticActive.delete(nodeId);
        return true;
    }

    function clearRespawnTimer(nodeId) {
        const timer = respawnTimers.get(nodeId);
        if (timer !== undefined) {
            try { clearTimeoutFn(timer); } catch (_) {}
            respawnTimers.delete(nodeId);
        }
    }

    function clearAllRespawnTimers() {
        for (const nodeId of [...respawnTimers.keys()]) {
            clearRespawnTimer(nodeId);
        }
    }

    function getInteractAdapter() {
        if (typeof getInteractApi !== 'function') return null;
        try {
            return resolveInteractAdapter(getInteractApi());
        } catch (err) {
            logWarn(`Falha ao obter hmp-interact: ${err?.message || String(err)}`);
            return null;
        }
    }

    function unregisterFromInteract(nodeId, adapter = null) {
        const dispose = disposers.get(nodeId);
        disposers.delete(nodeId);
        let removed = false;
        if (typeof dispose === 'function') {
            try {
                dispose();
                removed = true;
            } catch (_) {}
        }
        const target = adapter || getInteractAdapter();
        if (!removed && target && typeof target.unregister === 'function') {
            try {
                removed = Boolean(target.unregister(nodeId, resource));
            } catch (_) {}
        }
        registeredInInteractCount = disposers.size;
        return removed;
    }

    function playerKeyOf(player) {
        if (!player || typeof player !== 'object') return '__global__';
        if (player.id !== undefined && player.id !== null) return String(player.id);
        if (player.nickname) return String(player.nickname);
        return '__global__';
    }

    function formatToolLabel(requiredTool, node) {
        if (!requiredTool) return null;
        if (typeof resolveToolLabel === 'function') {
            try {
                const resolved = resolveToolLabel(requiredTool, node);
                if (typeof resolved === 'string' && resolved.trim()) return resolved.trim();
            } catch (_) {}
        }
        if (node?.metadata?.requiredToolLabel) {
            return String(node.metadata.requiredToolLabel).trim();
        }
        return requiredTool;
    }

    async function verifyWand(node, ctx) {
        if (typeof wandCheckHandler !== 'function') return { ok: true };
        if (node.kind !== 'node' && node.metadata?.requireWand !== true) return { ok: true };
        try {
            const res = await Promise.resolve(wandCheckHandler({
                player: ctx?.player || null,
                node: cloneNode(node),
                ctx,
            }));
            if (res === true || (res && typeof res === 'object' && res.ok === true)) return { ok: true };
            if (typeof res === 'string') return { ok: false, reason: res || 'missing_wand' };
            if (res && typeof res === 'object' && res.ok === false) {
                return { ok: false, reason: res.reason || 'missing_wand' };
            }
            return { ok: false, reason: 'missing_wand' };
        } catch (_) {
            return { ok: false, reason: 'missing_wand' };
        }
    }

    async function verifyTool(node, ctx) {
        if (!node.requiredTool) return { ok: true };
        if (typeof checkRequiredTool === 'function') {
            const res = await Promise.resolve(checkRequiredTool({
                player: ctx?.player || null,
                node: cloneNode(node),
                requiredTool: node.requiredTool,
                ctx,
            }));
            if (res === true) return { ok: true };
            if (res && typeof res === 'object' && res.ok === true) return res;
            if (typeof res === 'string') return { ok: false, reason: res, requiredTool: node.requiredTool };
            if (res && typeof res === 'object' && res.ok === false) {
                return { ok: false, reason: res.reason || 'missing_tool', requiredTool: node.requiredTool };
            }
            return { ok: false, reason: 'missing_tool', requiredTool: node.requiredTool };
        }
        return defaultToolCheck(node.requiredTool, ctx);
    }

    async function handleInteract(nodeId, rawCtx = {}) {
        const node = nodes.get(nodeId);
        if (!node) {
            deniedCount += 1;
            return { ok: false, reason: 'not_found', nodeId };
        }
        const ctx = rawCtx && typeof rawCtx === 'object' ? rawCtx : {};
        const ts = now();

        const respawnAt = harvestedUntil.get(nodeId);
        if (respawnAt !== undefined && ts < respawnAt) {
            deniedCount += 1;
            emitEvent('viccs:worldInteraction:denied', {
                player: ctx.player || null,
                nodeId,
                label: node.label,
                reason: 'respawning',
                respawnAt,
            });
            return { ok: false, reason: 'respawning', nodeId, respawnAt, retryAfterMs: respawnAt - ts };
        }
        if (respawnAt !== undefined && ts >= respawnAt) {
            harvestedUntil.delete(nodeId);
            clearRespawnTimer(nodeId);
            registerDiegetic(node, { cooldown: false, respawnAt: null, cooldownTotalMs: 0 });
        }

        const pKey = playerKeyOf(ctx.player);
        const cdKey = `${nodeId}|${pKey}`;
        if (node.cooldownMs > 0) {
            const lastTs = cooldowns.get(cdKey);
            if (lastTs !== undefined && (ts - lastTs) < node.cooldownMs) {
                const retryAfterMs = node.cooldownMs - (ts - lastTs);
                deniedCount += 1;
                emitEvent('viccs:worldInteraction:denied', {
                    player: ctx.player || null,
                    nodeId,
                    label: node.label,
                    reason: 'cooldown',
                    retryAfterMs,
                });
                return { ok: false, reason: 'cooldown', nodeId, retryAfterMs };
            }
        }

        const wandVerdict = await verifyWand(node, ctx);
        if (!wandVerdict.ok) {
            deniedCount += 1;
            const reqLabel = formatToolLabel(node.requiredTool, node);
            emitEvent('viccs:worldInteraction:denied', {
                player: ctx.player || null,
                nodeId,
                label: node.label,
                reason: wandVerdict.reason || 'missing_wand',
                requiredTool: node.requiredTool,
                requiredToolLabel: reqLabel,
            });
            return {
                ok: false,
                reason: wandVerdict.reason || 'missing_wand',
                nodeId,
                label: node.label,
                requiredTool: node.requiredTool,
                requiredToolLabel: reqLabel,
            };
        }

        const toolVerdict = await verifyTool(node, ctx);
        if (!toolVerdict.ok) {
            deniedCount += 1;
            const reqLabel = formatToolLabel(node.requiredTool, node);
            emitEvent('viccs:worldInteraction:denied', {
                player: ctx.player || null,
                nodeId,
                label: node.label,
                reason: toolVerdict.reason || 'missing_tool',
                requiredTool: node.requiredTool,
                requiredToolLabel: reqLabel,
            });
            return {
                ok: false,
                reason: toolVerdict.reason || 'missing_tool',
                nodeId,
                label: node.label,
                requiredTool: node.requiredTool,
                requiredToolLabel: reqLabel,
            };
        }

        if (node.cooldownMs > 0) {
            cooldowns.set(cdKey, ts);
        }

        triggeredCount += 1;
        const payload = {
            nodeId: node.id,
            kind: node.kind,
            subtype: node.subtype,
            label: node.label,
            node: cloneNode(node),
            player: ctx.player || null,
            character: ctx.character || null,
            distance: ctx.distance ?? null,
            interactionKey: DEFAULT_INTERACTION_KEY,
            standalonePrompt: false,
            triggeredAt: ts,
        };

        emitEvent('viccs:worldInteraction:triggered', payload);

        let callbackResult;
        if (node.kind === 'node' && nodeHandler) {
            callbackResult = await Promise.resolve(nodeHandler(payload));
        } else if (node.kind === 'station' && stationHandler) {
            callbackResult = await Promise.resolve(stationHandler(payload));
        }

        return { ok: true, ...payload, result: callbackResult };
    }

    function registerInInteract(node, adapter = null) {
        const target = adapter || getInteractAdapter();
        if (!target) return false;
        unregisterFromInteract(node.id, target);

        const def = {
            id: node.id,
            resource,
            label: node.label,
            position: { ...node.position },
            radius: node.radius,
            promptDistance: node.promptDistance,
            promptOffsetZ: node.promptOffsetZ,
            cooldownMs: node.cooldownMs,
            interactionKey: DEFAULT_INTERACTION_KEY,
            standalonePrompt: false,
            ...(node.areaId ? { areaId: node.areaId } : {}),
            ...(node.regionId ? { regionId: node.regionId } : {}),
            ...(node.virtualWorld !== undefined ? { virtualWorld: node.virtualWorld } : {}),
            ...(node.kind === 'station' && node.progressMs > 0 ? { progress: { label: node.label, duration: node.progressMs, canCancel: true } } : {}),
            ...(node.requiredTool
                ? {
                    requirements: {
                        character: true,
                        allow: async (ctx) => {
                            const w = await verifyWand(node, ctx);
                            if (!w.ok) {
                                deniedCount += 1;
                                const reqLabel = formatToolLabel(node.requiredTool, node);
                                emitEvent('viccs:worldInteraction:denied', {
                                    player: ctx?.player || null,
                                    nodeId: node.id,
                                    label: node.label,
                                    reason: w.reason || 'missing_wand',
                                    requiredTool: node.requiredTool,
                                    requiredToolLabel: reqLabel,
                                });
                                return 'Equipe sua varinha para interagir.';
                            }
                            const v = await verifyTool(node, ctx);
                            if (v.ok) return true;
                            const reason = v.reason || 'missing_tool';
                            const reqLabel = formatToolLabel(node.requiredTool, node);
                            deniedCount += 1;
                            emitEvent('viccs:worldInteraction:denied', {
                                player: ctx?.player || null,
                                nodeId: node.id,
                                label: node.label,
                                reason,
                                requiredTool: node.requiredTool,
                                requiredToolLabel: reqLabel,
                            });
                            return reason === 'tool_broken'
                                ? `Ferramenta quebrada (${reqLabel}).`
                                : `Requer ferramenta: ${reqLabel}.`;
                        },
                    },
                }
                : {}),
            handler: (ctx) => handleInteract(node.id, ctx),
            onInteract: (ctx) => handleInteract(node.id, ctx),
        };

        try {
            const dispose = target.register(def);
            disposers.set(node.id, typeof dispose === 'function' ? dispose : null);
            registeredInInteractCount = disposers.size;
            return true;
        } catch (err) {
            logWarn(`Falha ao registrar '${node.id}' no hmp-interact: ${err?.message || String(err)}`);
            return false;
        }
    }

    function loadDefinitionsIntoMap() {
        const baseCfg = defaultNodesConfig && typeof defaultNodesConfig === 'object' ? defaultNodesConfig : {};
        const overrideCfg = readConfigFile(overridePath, logger);

        const mergedDefaults = normalizeDefaults({
            ...(baseCfg.defaults || {}),
            ...(overrideCfg?.defaults || {}),
        });
        currentDefaults = mergedDefaults;

        const defaultList = Array.isArray(baseCfg.nodes) ? baseCfg.nodes : [];
        const overrideList = Array.isArray(overrideCfg?.nodes) ? overrideCfg.nodes : null;
        const sourceList = overrideList !== null ? overrideList : defaultList;

        const loaded = new Map();
        for (const raw of sourceList) {
            const res = normalizeWorldNode(raw, mergedDefaults);
            if (!res.ok) {
                rejectedCount += 1;
                logWarn(`No ignorado (${res.reason}): ${JSON.stringify(raw?.id ?? raw)}`);
                continue;
            }
            if (res.forcedAltF) {
                forcedAltFCount += 1;
                logWarn(`No '${res.node.id}' tentou ativar standalonePrompt/tecla diferente; forcado para Alt+F.`);
            }
            loaded.set(res.node.id, res.node);
        }
        return loaded;
    }

    function registerAll() {
        stopped = false;
        if (nodes.size === 0) {
            const loaded = loadDefinitionsIntoMap();
            for (const [id, node] of loaded.entries()) {
                nodes.set(id, node);
            }
        }
        const adapter = getInteractAdapter();
        let registered = 0;
        let beacons = 0;
        const ts = now();
        for (const node of nodes.values()) {
            if (registerInInteract(node, adapter)) registered += 1;
            const respawnAt = harvestedUntil.get(node.id);
            const isRespawning = respawnAt !== undefined && ts < respawnAt;
            if (respawnAt !== undefined && !isRespawning) {
                harvestedUntil.delete(node.id);
            }
            const stateOpts = isRespawning
                ? { cooldown: true, respawnAt, cooldownTotalMs: node.respawnSec * 1000 }
                : { cooldown: false, respawnAt: null, cooldownTotalMs: 0 };
            if (registerDiegetic(node, stateOpts)) beacons += 1;
        }
        return { total: nodes.size, registered, beacons };
    }

    function unregisterAll() {
        const adapter = getInteractAdapter();
        for (const nodeId of [...new Set([...disposers.keys(), ...nodes.keys()])]) {
            unregisterFromInteract(nodeId, adapter);
            removeDiegetic(nodeId);
        }
        registeredInInteractCount = disposers.size;
    }

    function registerNode(def) {
        const res = normalizeWorldNode(def, currentDefaults);
        if (!res.ok) {
            rejectedCount += 1;
            return { ok: false, reason: res.reason };
        }
        if (res.forcedAltF) {
            forcedAltFCount += 1;
            logWarn(`No '${res.node.id}' tentou ativar standalonePrompt/tecla diferente; forcado para Alt+F.`);
        }
        const node = res.node;
        nodes.set(node.id, node);
        const interactRegistered = registerInInteract(node);
        const respawnAt = harvestedUntil.get(node.id);
        const ts = now();
        const isRespawning = respawnAt !== undefined && ts < respawnAt;
        if (respawnAt !== undefined && !isRespawning) {
            harvestedUntil.delete(node.id);
        }
        const stateOpts = isRespawning
            ? { cooldown: true, respawnAt, cooldownTotalMs: node.respawnSec * 1000 }
            : { cooldown: false, respawnAt: null, cooldownTotalMs: 0 };
        const diegeticRegistered = registerDiegetic(node, stateOpts);
        return {
            ok: true,
            node: cloneNode(node),
            forcedAltF: res.forcedAltF,
            interactRegistered,
            diegeticRegistered,
        };
    }

    function removeNode(id) {
        const key = String(id ?? '').trim();
        if (!key) return false;
        clearRespawnTimer(key);
        harvestedUntil.delete(key);
        for (const cdKey of [...cooldowns.keys()]) {
            if (cdKey.startsWith(`${key}|`)) cooldowns.delete(cdKey);
        }
        unregisterFromInteract(key);
        removeDiegetic(key);
        return nodes.delete(key);
    }

    function markHarvested(id, opts = {}) {
        const key = String(id ?? '').trim();
        const node = nodes.get(key);
        if (!node) return { ok: false, reason: 'not_found' };

        const ts = now();
        clearRespawnTimer(key);

        if (node.respawnSec <= 0) {
            emitEvent('viccs:worldInteraction:harvested', {
                nodeId: node.id,
                kind: node.kind,
                subtype: node.subtype,
                respawnAt: null,
            });
            return { ok: true, nodeId: node.id, respawnAt: null, diegeticRemoved: false };
        }

        const delayMs = node.respawnSec * 1000;
        const respawnAt = ts + delayMs;
        harvestedUntil.set(key, respawnAt);

        // Mantem o brilho em estado de cooldown nos nos procedurais (ou quando solicitado
        // via keepDiegetic/keepDiegeticOnCooldown), preservando compatibilidade com testes
        // legados de nos estaticos que verificam diegeticRemoved === true (fix-3012c).
        const keepDiegetic = opts && typeof opts === 'object' && opts.keepDiegetic !== undefined
            ? Boolean(opts.keepDiegetic)
            : (node.kind === 'node' && (keepDiegeticOnCooldown === true || node.metadata?.procedural === true));

        let diegeticRemoved = false;
        let diegeticUpdated = false;
        if (node.kind === 'node' && keepDiegetic) {
            diegeticUpdated = registerDiegetic(node, {
                cooldown: true,
                respawnAt,
                cooldownTotalMs: delayMs,
            });
        } else {
            diegeticRemoved = removeDiegetic(key);
        }

        emitEvent('viccs:worldInteraction:harvested', {
            nodeId: node.id,
            kind: node.kind,
            subtype: node.subtype,
            respawnAt,
            respawnSec: node.respawnSec,
            cooldownTotalMs: delayMs,
        });

        if (!stopped) {
            const handle = setTimeoutFn(() => {
                respawnTimers.delete(key);
                if (stopped) return;
                harvestedUntil.delete(key);
                const current = nodes.get(key);
                if (!current) return;
                registerDiegetic(current, { cooldown: false, respawnAt: null, cooldownTotalMs: 0 });
                emitEvent('viccs:worldInteraction:respawned', {
                    nodeId: current.id,
                    kind: current.kind,
                    subtype: current.subtype,
                    respawnedAt: now(),
                });
            }, delayMs);
            if (handle && typeof handle.unref === 'function') handle.unref();
            respawnTimers.set(key, handle);
        }

        return {
            ok: true,
            nodeId: node.id,
            respawnAt,
            respawnSec: node.respawnSec,
            cooldownTotalMs: delayMs,
            diegeticRemoved,
            diegeticUpdated,
        };
    }

    function reload() {
        clearAllRespawnTimers();
        unregisterAll();
        harvestedUntil.clear();
        cooldowns.clear();
        nodes.clear();
        const loaded = loadDefinitionsIntoMap();
        for (const [id, node] of loaded.entries()) {
            nodes.set(id, node);
        }
        return registerAll();
    }

    function stop() {
        stopped = true;
        clearAllRespawnTimers();
        unregisterAll();
        harvestedUntil.clear();
        cooldowns.clear();
    }

    function list() {
        return [...nodes.values()].map(cloneNode);
    }

    function get(id) {
        const key = String(id ?? '').trim();
        return nodes.has(key) ? cloneNode(nodes.get(key)) : null;
    }

    function getStats() {
        let nodeCount = 0;
        let stationCount = 0;
        for (const n of nodes.values()) {
            if (n.kind === 'station') stationCount += 1;
            else nodeCount += 1;
        }
        return {
            total: nodes.size,
            nodes: nodeCount,
            stations: stationCount,
            registeredInInteract: registeredInInteractCount,
            diegeticActive: diegeticActive.size,
            harvested: harvestedUntil.size,
            pendingRespawns: respawnTimers.size,
            interactionKey: DEFAULT_INTERACTION_KEY,
            standalonePrompt: false,
            forcedAltFCount,
            rejectedCount,
            triggeredCount,
            deniedCount,
            stopped,
        };
    }

    // Carrega declarativamente na criacao para que list()/get() ja funcionem antes de registerAll()
    const initial = loadDefinitionsIntoMap();
    for (const [id, node] of initial.entries()) {
        nodes.set(id, node);
    }

    return Object.freeze({
        DEFAULT_INTERACTION_KEY,
        registerAll,
        unregisterAll,
        reload,
        stop,
        list,
        get,
        registerNode,
        removeNode,
        markHarvested,
        setNodeInteractHandler(fn) { nodeHandler = typeof fn === 'function' ? fn : null; },
        setStationInteractHandler(fn) { stationHandler = typeof fn === 'function' ? fn : null; },
        setWandCheckHandler(fn) { wandCheckHandler = typeof fn === 'function' ? fn : null; },
        getStats,
    });
}

module.exports = {
    DEFAULT_INTERACTION_KEY,
    VALID_KINDS,
    VALID_HARVEST_METHODS,
    BASE_DEFAULTS,
    normalizeDefaults,
    normalizeWorldNode,
    createWorldInteractionService,
};
