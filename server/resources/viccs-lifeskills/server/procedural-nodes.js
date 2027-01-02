// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Registro Autoritativo de Nós Procedurais (Servidor)
// Arquivo: server/resources/viccs-lifeskills/server/procedural-nodes.js
// Regras:
//  - Zero radar global: só registrado/visível quando descoberto perto do jogador.
//  - Teto rígido de nós ativos simultâneos (maxActiveNodes: 24) com eviction LRU.
//  - Integração Alt+F via worldNodes.registerNode (standalonePrompt: false).
//  - Respawn configurável (padrão 120s), cooldown e limpeza em disconnect/stop.
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_SERVER_CONFIG = Object.freeze({
    maxActiveNodes: 24,
    maxCandidatesPerBatch: 8,
    maxDiscoveryDistanceCm: 2200,
    minReportIntervalMs: 1200,
    respawnSec: 120,
    cooldownMs: 1500,
    dedupCellCm: 200,
    radiusCm: 1050,
    promptDistanceCm: 1050,
    maxInteractDistCm: 0,
    promptOffsetZ: 35,
    progressMs: 2200,
    openWorldMap: 'Overland',
    pruneOrphansOnDisconnect: true,
    interactionKey: 'alt+f',
    standalonePrompt: false,
    eventName: 'lifeskill:procedural:candidates',
});

const SKILL_META = Object.freeze({
    woodcutting: Object.freeze({
        subtype: 'tree',
        label: 'Árvore Silvestre',
        requiredTool: 'ls_axe_t1',
        requiredToolType: 'axe',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_WoodResource.png',
        defaultItemId: 'ls_ash_log',
        allowedItems: new Set(['ls_ash_log', 'ls_oak_log']),
        xpByItem: Object.freeze({ ls_ash_log: 18, ls_oak_log: 28 }),
        dropRangeByItem: Object.freeze({
            ls_ash_log: Object.freeze({ min: 2, max: 3 }),
            ls_oak_log: Object.freeze({ min: 1, max: 3 }),
        }),
        labelByItem: Object.freeze({
            ls_ash_log: 'Freixo Silvestre',
            ls_oak_log: 'Carvalho Silvestre',
        }),
    }),
    mining: Object.freeze({
        subtype: 'rock',
        label: 'Afloramento Mineral',
        requiredTool: 'ls_pickaxe_t1',
        requiredToolType: 'pickaxe',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Category_Resources.png',
        defaultItemId: 'ls_rough_stone',
        allowedItems: new Set(['ls_rough_stone', 'ls_iron_ore']),
        xpByItem: Object.freeze({ ls_rough_stone: 18, ls_iron_ore: 26 }),
        dropRangeByItem: Object.freeze({
            ls_rough_stone: Object.freeze({ min: 2, max: 4 }),
            ls_iron_ore: Object.freeze({ min: 1, max: 3 }),
        }),
        labelByItem: Object.freeze({
            ls_rough_stone: 'Rocha de Pedra Bruta',
            ls_iron_ore: 'Veio de Minério de Ferro',
        }),
    }),
    herbology: Object.freeze({
        subtype: 'herb',
        label: 'Erva Silvestre',
        requiredTool: 'ls_sickle_t1',
        requiredToolType: 'sickle',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Dittany.png',
        defaultItemId: 'ls_dittany_raw',
        allowedItems: new Set(['ls_dittany_raw', 'ls_mallowsweet_raw']),
        xpByItem: Object.freeze({ ls_dittany_raw: 16, ls_mallowsweet_raw: 24 }),
        dropRangeByItem: Object.freeze({
            ls_dittany_raw: Object.freeze({ min: 2, max: 3 }),
            ls_mallowsweet_raw: Object.freeze({ min: 1, max: 2 }),
        }),
        labelByItem: Object.freeze({
            ls_dittany_raw: 'Ditamno Silvestre',
            ls_mallowsweet_raw: 'Malva-Doce Silvestre',
        }),
    }),
});

const ALLOWED_SKILLS = Object.freeze(Object.keys(SKILL_META));

const ALLOWED_ITEMS_BY_SKILL = Object.freeze({
    woodcutting: Object.freeze(['ls_ash_log', 'ls_oak_log']),
    mining: Object.freeze(['ls_rough_stone', 'ls_iron_ore']),
    herbology: Object.freeze(['ls_dittany_raw', 'ls_mallowsweet_raw']),
});

function spatialDedupKey(pos, skillId, cellCm = DEFAULT_SERVER_CONFIG.dedupCellCm) {
    const cell = Number(cellCm) > 0 ? Number(cellCm) : DEFAULT_SERVER_CONFIG.dedupCellCm;
    const gx = Math.round(Number(pos.x) / cell);
    const gy = Math.round(Number(pos.y) / cell);
    return `${gx},${gy},${String(skillId || '').trim().toLowerCase()}`;
}

function nodeIdFromCoords(pos, skillId, cellCm = DEFAULT_SERVER_CONFIG.dedupCellCm) {
    const cell = Number(cellCm) > 0 ? Number(cellCm) : DEFAULT_SERVER_CONFIG.dedupCellCm;
    const gx = Math.round(Number(pos.x) / cell);
    const gy = Math.round(Number(pos.y) / cell);
    const sk = String(skillId || '').trim().toLowerCase();
    return `proc_${sk}_${gx}_${gy}`;
}

function resolvePlayerKey(player) {
    if (!player) return '';
    if (typeof player === 'string' || typeof player === 'number') return String(player);
    const raw = player.characterId ?? player.charId ?? player.id ?? player.playerId ?? player.name;
    return raw !== undefined && raw !== null ? String(raw) : '';
}

function resolvePlayerPosition(player, getPlayerPositionFn) {
    if (typeof getPlayerPositionFn === 'function') {
        try {
            const p = getPlayerPositionFn(player);
            if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) && Number.isFinite(Number(p.z))) {
                return { x: Number(p.x), y: Number(p.y), z: Number(p.z) };
            }
        } catch (_) {}
    }
    if (!player || typeof player !== 'object') return null;
    try {
        if (typeof player.getPosition === 'function') {
            const p = player.getPosition();
            if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) && Number.isFinite(Number(p.z))) {
                return { x: Number(p.x), y: Number(p.y), z: Number(p.z) };
            }
        }
    } catch (_) {}
    const pos = player.position || player.pos || null;
    if (pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)) && Number.isFinite(Number(pos.z))) {
        return { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) };
    }
    return null;
}

function dist3d(a, b) {
    if (!a || !b) return Infinity;
    const dx = Number(a.x) - Number(b.x);
    const dy = Number(a.y) - Number(b.y);
    const dz = Number(a.z) - Number(b.z);
    return Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
}

function parseJsonSafe(raw) {
    if (typeof raw === 'string') {
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (_) {
            return null;
        }
    }
    return raw && typeof raw === 'object' ? raw : null;
}

function createProceduralNodeRegistry(options = {}) {
    const cfg = {
        ...DEFAULT_SERVER_CONFIG,
        ...(options && typeof options === 'object' ? options : {}),
    };
    const maxActiveNodes = Math.max(1, Math.trunc(Number(cfg.maxActiveNodes)) || 24);
    const maxCandidatesPerBatch = Math.max(1, Math.min(24, Math.trunc(Number(cfg.maxCandidatesPerBatch)) || 8));
    const maxDiscoveryDistanceCm = Math.max(100, Number(cfg.maxDiscoveryDistanceCm) || 2200);
    const minReportIntervalMs = Math.max(0, Math.trunc(Number(cfg.minReportIntervalMs)) || 0);
    let respawnSec = Math.max(1, Math.trunc(Number(cfg.respawnSec)) || 120);
    const cooldownMs = Math.max(0, Math.trunc(Number(cfg.cooldownMs)) || 1500);
    const dedupCellCm = Math.max(50, Number(cfg.dedupCellCm) || 200);

    const getWorldNodes = typeof options.getWorldNodes === 'function'
        ? options.getWorldNodes
        : () => options.worldNodes || null;
    const getPlayerPosition = typeof options.getPlayerPosition === 'function'
        ? options.getPlayerPosition
        : null;
    const events = options.events || null;
    const logger = options.logger || null;
    const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
    const setTimeoutFn = typeof options.setTimeoutFn === 'function' ? options.setTimeoutFn : (fn, ms) => setTimeout(fn, ms);
    const clearTimeoutFn = typeof options.clearTimeoutFn === 'function' ? options.clearTimeoutFn : (id) => clearTimeout(id);

    const nodes = new Map(); // nodeId -> record
    const playerNodes = new Map(); // playerKey -> Set<nodeId>
    const lastReportByPlayer = new Map(); // playerKey -> tsMs
    const respawnTimers = new Map(); // nodeId -> timerHandle
    let eventCleanup = null;
    let stopped = false;

    let totalRegistered = 0;
    let totalEvicted = 0;
    let totalRejected = 0;
    let totalHarvested = 0;
    let totalRespawned = 0;
    let lastScanMs = 0;
    let touchSeq = 0;

    function clonePublicNode(rec) {
        if (!rec) return null;
        const ts = nowFn();
        const isDepleted = rec.depletedUntil > ts;
        return {
            ...rec.def,
            position: { ...rec.def.position },
            drops: rec.def.drops.map((d) => ({ ...d })),
            metadata: { ...rec.def.metadata },
            depleted: isDepleted,
            cooldown: isDepleted,
            depletedUntil: isDepleted ? rec.depletedUntil : 0,
            respawnAt: isDepleted ? rec.depletedUntil : null,
            cooldownTotalMs: isDepleted ? (rec.def.respawnSec * 1000) : 0,
            lastTouchedAt: rec.lastTouchedAt,
        };
    }

    function clearRespawnTimer(nodeId) {
        const handle = respawnTimers.get(nodeId);
        if (handle) {
            try { clearTimeoutFn(handle); } catch (_) {}
            respawnTimers.delete(nodeId);
        }
    }

    function removeNodeInternal(nodeId) {
        const rec = nodes.get(nodeId);
        if (!rec) return false;
        clearRespawnTimer(nodeId);
        nodes.delete(nodeId);

        for (const pKey of rec.discoveredBy) {
            const pSet = playerNodes.get(pKey);
            if (pSet) {
                pSet.delete(nodeId);
                if (pSet.size === 0) playerNodes.delete(pKey);
            }
        }
        rec.discoveredBy.clear();

        const wn = getWorldNodes();
        if (wn && typeof wn.removeNode === 'function') {
            try { wn.removeNode(nodeId); } catch (_) {}
        }
        return true;
    }

    function pickEvictionVictim(referencePos) {
        const nowTs = nowFn();
        let victimId = null;
        let victimScore = null;

        for (const [id, rec] of nodes.entries()) {
            const isDepleted = rec.depletedUntil > nowTs ? 1 : 0;
            const dist = referencePos ? dist3d(rec.def.position, referencePos) : 0;
            // Prioridade de eviction:
            // 1) nós esgotados (depleted = 1) saem primeiro
            // 2) LRU (menor touchSeq / lastTouchedAt mais antigo)
            // 3) mais distante como desempate (ou se muito distante)
            if (victimScore === null) {
                victimId = id;
                victimScore = { isDepleted, seq: rec.touchSeq, ts: rec.lastTouchedAt, dist };
                continue;
            }
            let replace = false;
            if (isDepleted !== victimScore.isDepleted) {
                replace = isDepleted > victimScore.isDepleted;
            } else if (rec.touchSeq !== victimScore.seq) {
                replace = rec.touchSeq < victimScore.seq;
            } else if (rec.lastTouchedAt !== victimScore.ts) {
                replace = rec.lastTouchedAt < victimScore.ts;
            } else if (dist > victimScore.dist) {
                replace = true;
            }
            if (replace) {
                victimId = id;
                victimScore = { isDepleted, seq: rec.touchSeq, ts: rec.lastTouchedAt, dist };
            }
        }
        return victimId;
    }

    function evictIfAtCapacity(referencePos) {
        while (nodes.size >= maxActiveNodes) {
            const victimId = pickEvictionVictim(referencePos);
            if (!victimId) break;
            if (removeNodeInternal(victimId)) {
                totalEvicted += 1;
            } else {
                break;
            }
        }
    }

    function registerInWorldNodes(def) {
        const wn = getWorldNodes();
        if (!wn || typeof wn.registerNode !== 'function') return { ok: false, reason: 'world_nodes_unavailable' };
        try {
            return wn.registerNode({
                ...def,
                promptOffsetZ: Number.isFinite(Number(def.promptOffsetZ)) ? Number(def.promptOffsetZ) : cfg.promptOffsetZ,
                interactionKey: 'alt+f',
                standalonePrompt: false,
                kind: 'node',
            });
        } catch (err) {
            logger?.warn?.(`[procedural-nodes] Falha ao registrar '${def.id}' em worldNodes: ${err?.message || String(err)}`);
            return { ok: false, reason: 'world_nodes_error' };
        }
    }

    function normalizeMapId(rawMap) {
        const clean = String(rawMap || cfg.openWorldMap || 'Overland').trim();
        if (!clean) return String(cfg.openWorldMap || 'Overland');
        const sanitized = clean.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 64);
        if (!sanitized || sanitized.includes('..')) return String(cfg.openWorldMap || 'Overland');
        return sanitized;
    }

    function buildAuthoritativeDef(candidate, mapId) {
        if (!candidate || typeof candidate !== 'object') return null;
        const skillId = String(candidate.skillId || '').trim().toLowerCase();
        const meta = SKILL_META[skillId];
        if (!meta) return null;

        const x = Number(candidate.x ?? candidate.position?.x);
        const y = Number(candidate.y ?? candidate.position?.y);
        const z = Number(candidate.z ?? candidate.position?.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;

        const cleanMap = normalizeMapId(mapId || candidate.mapId);

        const rawItem = String(candidate.itemId || '').trim().toLowerCase();
        const itemId = meta.allowedItems.has(rawItem) ? rawItem : meta.defaultItemId;
        const pos = { x: Math.round(x), y: Math.round(y), z: Math.round(z) };
        const dedupKey = spatialDedupKey(pos, skillId, dedupCellCm);
        const id = nodeIdFromCoords(pos, skillId, dedupCellCm);
        const dropRange = meta.dropRangeByItem[itemId] || { min: 1, max: 2 };
        const xp = meta.xpByItem[itemId] || 18;
        const label = meta.labelByItem[itemId] || meta.label;

        return {
            id,
            kind: 'node',
            subtype: meta.subtype,
            skillId,
            skill: skillId,
            label,
            mapId: cleanMap,
            tier: 1,
            requiredLevel: 1,
            requiredTool: meta.requiredTool,
            requiredToolType: meta.requiredToolType,
            minToolTier: 1,
            position: pos,
            radius: cfg.radiusCm,
            promptDistance: cfg.promptDistanceCm,
            promptOffsetZ: cfg.promptOffsetZ,
            harvestMethod: 'interact',
            progressMs: cfg.progressMs,
            cooldownMs,
            respawnSec,
            xp,
            icon: meta.icon,
            drops: [{ itemId, min: dropRange.min, max: dropRange.max, chance: 1 }],
            // Regras imutáveis do projeto
            interactionKey: 'alt+f',
            standalonePrompt: false,
            crystalAllowed: false,
            metadata: {
                procedural: true,
                dedupKey,
                sourceKey: String(candidate.sourceKey || '').slice(0, 96),
            },
        };
    }

    function registerCandidate(player, candidate, opts = {}) {
        if (stopped) return { ok: false, reason: 'stopped' };
        const pKey = resolvePlayerKey(player);
        if (!pKey) {
            totalRejected += 1;
            return { ok: false, reason: 'missing_player' };
        }

        const def = buildAuthoritativeDef(candidate, opts.mapId);
        if (!def) {
            totalRejected += 1;
            return { ok: false, reason: 'invalid_candidate' };
        }

        const playerPos = opts.playerPosition || resolvePlayerPosition(player, getPlayerPosition);
        if (playerPos) {
            const d = dist3d(def.position, playerPos);
            if (d > maxDiscoveryDistanceCm) {
                totalRejected += 1;
                return { ok: false, reason: 'too_far', distanceCm: Math.round(d) };
            }
        }

        const nowTs = nowFn();
        const existing = nodes.get(def.id);
        if (existing) {
            touchSeq += 1;
            existing.touchSeq = touchSeq;
            existing.lastTouchedAt = nowTs;
            existing.discoveredBy.add(pKey);
            let pSet = playerNodes.get(pKey);
            if (!pSet) {
                pSet = new Set();
                playerNodes.set(pKey, pSet);
            }
            pSet.add(def.id);
            return { ok: true, id: def.id, deduped: true, node: clonePublicNode(existing) };
        }

        // Respeita teto rígido maxActiveNodes com eviction LRU
        evictIfAtCapacity(playerPos || def.position);

        touchSeq += 1;
        const rec = {
            def,
            discoveredBy: new Set([pKey]),
            lastTouchedAt: nowTs,
            touchSeq,
            depletedUntil: 0,
            lastHarvestByPlayer: new Map(), // playerKey -> tsMs
        };
        nodes.set(def.id, rec);

        let pSet = playerNodes.get(pKey);
        if (!pSet) {
            pSet = new Set();
            playerNodes.set(pKey, pSet);
        }
        pSet.add(def.id);

        totalRegistered += 1;
        const wnRes = registerInWorldNodes(def);

        return {
            ok: true,
            id: def.id,
            deduped: false,
            worldNodesRegistered: Boolean(wnRes && wnRes.ok !== false),
            node: clonePublicNode(rec),
        };
    }

    function registerCandidates(player, rawPayload) {
        if (stopped) return { ok: false, reason: 'stopped', registered: 0, deduped: 0, rejected: 0 };
        const pKey = resolvePlayerKey(player);
        if (!pKey) return { ok: false, reason: 'missing_player', registered: 0, deduped: 0, rejected: 0 };

        const nowTs = nowFn();
        const lastTs = lastReportByPlayer.get(pKey) || 0;
        if (minReportIntervalMs > 0 && lastTs > 0 && (nowTs - lastTs) < minReportIntervalMs) {
            return { ok: false, reason: 'rate_limited', registered: 0, deduped: 0, rejected: 0 };
        }
        lastReportByPlayer.set(pKey, nowTs);

        const payload = parseJsonSafe(rawPayload);
        const list = Array.isArray(payload) ? payload : (Array.isArray(payload?.candidates) ? payload.candidates : []);
        const mapId = String(payload?.mapId || cfg.openWorldMap).trim() || cfg.openWorldMap;

        if (payload && !Array.isArray(payload) && Number.isFinite(Number(payload.scanMs)) && Number(payload.scanMs) >= 0) {
            lastScanMs = Number(payload.scanMs);
        }

        const playerPos = resolvePlayerPosition(player, getPlayerPosition);
        const sliceLen = Math.min(list.length, maxCandidatesPerBatch);
        let registered = 0;
        let deduped = 0;
        let rejected = 0;
        const ids = [];

        for (let i = 0; i < sliceLen; i += 1) {
            const res = registerCandidate(player, list[i], { mapId, playerPosition: playerPos });
            if (!res.ok) {
                rejected += 1;
            } else if (res.deduped) {
                deduped += 1;
                ids.push(res.id);
            } else {
                registered += 1;
                ids.push(res.id);
            }
        }
        if (list.length > maxCandidatesPerBatch) {
            const dropped = list.length - maxCandidatesPerBatch;
            rejected += dropped;
            totalRejected += dropped;
        }

        return { ok: true, registered, deduped, rejected, ids, activeNodes: nodes.size };
    }

    function getMaxInteractDistCm() {
        if (Number(cfg.maxInteractDistCm) > 0) return Number(cfg.maxInteractDistCm);
        if (Number(cfg.maxDistanceCm) > 0) return Number(cfg.maxDistanceCm);
        const promptDist = Number(cfg.promptDistanceCm) || 0;
        if (promptDist > 0) return promptDist + 450;
        return 1200;
    }

    function canHarvest(player, nodeId) {
        const key = String(nodeId || '').trim();
        const rec = nodes.get(key);
        if (!rec) return { ok: false, reason: 'node_not_found' };
        const pKey = resolvePlayerKey(player);
        if (!pKey) {
            return { ok: false, reason: 'missing_player' };
        }
        const nowTs = nowFn();
        if (rec.depletedUntil > nowTs) {
            return { ok: false, reason: 'respawning', respawnAt: rec.depletedUntil };
        }
        if (rec.depletedUntil > 0 && rec.depletedUntil <= nowTs) {
            rec.depletedUntil = 0;
        }
        const lastH = rec.lastHarvestByPlayer.get(pKey) || 0;
        if (cooldownMs > 0 && lastH > 0 && (nowTs - lastH) < cooldownMs) {
            return { ok: false, reason: 'cooldown', retryAfterMs: cooldownMs - (nowTs - lastH) };
        }
        if (!rec.discoveredBy.has(pKey)) {
            const playerPos = resolvePlayerPosition(player, getPlayerPosition);
            if (!playerPos) {
                return { ok: false, reason: 'node_not_discovered' };
            }
            const maxDist = getMaxInteractDistCm();
            const d = dist3d(rec.def.position, playerPos);
            if (d > maxDist) {
                return {
                    ok: false,
                    reason: 'too_far',
                    distanceCm: Math.round(d),
                    maxDistanceCm: Math.round(maxDist),
                };
            }
            // Registra o jogador on-demand para que o nó global (ALT) possa ser coletado por outros jogadores próximos.
            rec.discoveredBy.add(pKey);
            let pSet = playerNodes.get(pKey);
            if (!pSet) {
                pSet = new Set();
                playerNodes.set(pKey, pSet);
            }
            pSet.add(key);
        }
        return { ok: true, node: clonePublicNode(rec) };
    }

    function markHarvested(player, nodeId) {
        const check = canHarvest(player, nodeId);
        if (!check.ok) return check;
        const key = String(nodeId || '').trim();
        const rec = nodes.get(key);
        const pKey = resolvePlayerKey(player);
        const nowTs = nowFn();
        const cooldownTotalMs = rec.def.respawnSec * 1000;
        const respawnAt = nowTs + cooldownTotalMs;

        touchSeq += 1;
        rec.touchSeq = touchSeq;
        rec.lastTouchedAt = nowTs;
        rec.lastHarvestByPlayer.set(pKey, nowTs);
        rec.depletedUntil = respawnAt;
        totalHarvested += 1;

        const wn = getWorldNodes();
        if (wn && typeof wn.markHarvested === 'function') {
            try { wn.markHarvested(key, { keepDiegetic: true }); } catch (_) {}
        }

        clearRespawnTimer(key);
        if (!stopped) {
            const handle = setTimeoutFn(() => {
                respawnTimers.delete(key);
                if (stopped) return;
                const current = nodes.get(key);
                if (!current) return;
                current.depletedUntil = 0;
                totalRespawned += 1;
            }, cooldownTotalMs);
            if (handle && typeof handle.unref === 'function') handle.unref();
            respawnTimers.set(key, handle);
        }

        return {
            ok: true,
            nodeId: key,
            depleted: true,
            cooldown: true,
            depletedUntil: respawnAt,
            respawnAt,
            respawnSec: rec.def.respawnSec,
            cooldownTotalMs,
        };
    }

    function getNode(nodeId) {
        const rec = nodes.get(String(nodeId || '').trim());
        return rec ? clonePublicNode(rec) : null;
    }

    function getNodesForPlayer(player) {
        const pKey = resolvePlayerKey(player);
        if (!pKey) return [];
        const pSet = playerNodes.get(pKey);
        if (!pSet || pSet.size === 0) return [];
        const out = [];
        for (const id of pSet) {
            const rec = nodes.get(id);
            if (rec) out.push(clonePublicNode(rec));
        }
        return out;
    }

    function handlePlayerDisconnect(player) {
        const pKey = resolvePlayerKey(player);
        if (!pKey) return 0;
        lastReportByPlayer.delete(pKey);
        const pSet = playerNodes.get(pKey);
        if (!pSet) return 0;

        let pruned = 0;
        const ownedIds = [...pSet];
        playerNodes.delete(pKey);
        for (let i = 0; i < ownedIds.length; i += 1) {
            const id = ownedIds[i];
            const rec = nodes.get(id);
            if (!rec) continue;
            rec.discoveredBy.delete(pKey);
            rec.lastHarvestByPlayer.delete(pKey);
            if (cfg.pruneOrphansOnDisconnect && rec.discoveredBy.size === 0) {
                if (removeNodeInternal(id)) pruned += 1;
            }
        }
        return pruned;
    }

    function attachEvents() {
        if (!events || eventCleanup) return false;
        const onClientCandidates = (player, raw) => {
            registerCandidates(player, raw);
        };
        const onPlayerDisconnect = (player) => {
            handlePlayerDisconnect(player);
        };
        const onStop = (name) => {
            if (!name || name === 'viccs-lifeskills') stop();
        };

        if (typeof events.onClient === 'function') {
            events.onClient(cfg.eventName, onClientCandidates);
        }
        if (typeof events.on === 'function') {
            events.on('playerDisconnect', onPlayerDisconnect);
            events.on('resourceStop', onStop);
        }

        eventCleanup = () => {
            if (typeof events.offClient === 'function') {
                try { events.offClient(cfg.eventName, onClientCandidates); } catch (_) {}
            }
            if (typeof events.off === 'function') {
                try { events.off('playerDisconnect', onPlayerDisconnect); } catch (_) {}
                try { events.off('resourceStop', onStop); } catch (_) {}
            }
        };
        return true;
    }

    function stop() {
        stopped = true;
        if (eventCleanup) {
            eventCleanup();
            eventCleanup = null;
        }
        for (const id of [...respawnTimers.keys()]) {
            clearRespawnTimer(id);
        }
        for (const id of [...nodes.keys()]) {
            removeNodeInternal(id);
        }
        playerNodes.clear();
        lastReportByPlayer.clear();
    }

    function updateConfig(next = {}) {
        if (!next || typeof next !== 'object') {
            return {
                ok: false,
                respawnSec,
                radiusCm: cfg.radiusCm,
                promptDistanceCm: cfg.promptDistanceCm,
                progressMs: cfg.progressMs,
                updatedNodes: 0,
            };
        }
        if (next.respawnSec !== undefined && Number.isFinite(Number(next.respawnSec))) {
            respawnSec = Math.max(1, Math.trunc(Number(next.respawnSec)));
            cfg.respawnSec = respawnSec;
        }
        if (next.radiusCm !== undefined && Number.isFinite(Number(next.radiusCm))) {
            cfg.radiusCm = Math.max(100, Number(next.radiusCm));
        }
        if (next.promptDistanceCm !== undefined && Number.isFinite(Number(next.promptDistanceCm))) {
            cfg.promptDistanceCm = Math.max(100, Number(next.promptDistanceCm));
        }
        if (next.maxInteractDistCm !== undefined && Number.isFinite(Number(next.maxInteractDistCm))) {
            cfg.maxInteractDistCm = Math.max(0, Number(next.maxInteractDistCm));
        }
        if (next.progressMs !== undefined && Number.isFinite(Number(next.progressMs))) {
            cfg.progressMs = Math.max(400, Math.trunc(Number(next.progressMs)));
        }

        let updatedNodes = 0;
        for (const rec of nodes.values()) {
            rec.def.respawnSec = respawnSec;
            rec.def.radius = cfg.radiusCm;
            rec.def.promptDistance = cfg.promptDistanceCm;
            rec.def.progressMs = cfg.progressMs;
            updatedNodes += 1;
        }

        return {
            ok: true,
            respawnSec,
            radiusCm: cfg.radiusCm,
            promptDistanceCm: cfg.promptDistanceCm,
            progressMs: cfg.progressMs,
            updatedNodes,
        };
    }

    function getStats() {
        return {
            activeNodes: nodes.size,
            maxActiveNodes,
            totalRegistered,
            totalEvicted,
            lastScanMs,
            totalRejected,
            totalHarvested,
            totalRespawned,
            trackedPlayers: playerNodes.size,
            respawnSec,
            radiusCm: cfg.radiusCm,
            promptDistanceCm: cfg.promptDistanceCm,
            progressMs: cfg.progressMs,
        };
    }

    return Object.freeze({
        registerCandidate,
        registerCandidates,
        canHarvest,
        markHarvested,
        getNode,
        getNodesForPlayer,
        handlePlayerDisconnect,
        updateConfig,
        attachEvents,
        stop,
        getStats,
    });
}

module.exports = {
    DEFAULT_SERVER_CONFIG,
    SKILL_META,
    ALLOWED_SKILLS,
    ALLOWED_ITEMS_BY_SKILL,
    spatialDedupKey,
    nodeIdFromCoords,
    createProceduralNodeRegistry,
};
