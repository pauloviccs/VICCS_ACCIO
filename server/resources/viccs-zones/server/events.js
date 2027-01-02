// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Server Events & Dashboard IPC)
// Arquivo: server/events.js
// Descrição: Handlers do dashboard /poly, teleporte seguro com
//            World.lineTrace + pausa MapCapture e telemetria.
// ═══════════════════════════════════════════════════════════════

'use strict';

const {
    ARCHETYPE_PRESETS,
    RESOURCE_PROP_PRESETS,
    WWISE_BANNER_PRESETS,
    DANGER_PRESETS,
    SPELL_CATEGORIES,
    HOUSE_SLUGS,
} = require('../shared/constants');
const { computeZoneCentroid, serializeZoneDefinition } = require('../shared/geometry');

function parsePayload(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return {};
    try {
        return JSON.parse(raw || '{}');
    } catch (_) {
        return {};
    }
}

const HMP_CURATED_ITEM_IDS = Object.freeze(new Set([
    'focus_potion',
    'thunderbrew',
    'edurus_potion',
    'felix_felicis',
    'invisibility_potion',
    'maxima_potion',
    'wiggenweld_potion',
    'chomping_cabbage',
    'mandrake',
    'venomous_tentacula',
    'ashwinder_eggs',
    'horklump_juice',
    'lacewing_flies',
    'leech_juice',
    'moonstone',
    'fertiliser',
    'galleons',
]));

function normalizeNpcIdArg(rawNpcId) {
    if (rawNpcId && typeof rawNpcId === 'object' && 'id' in rawNpcId) {
        return rawNpcId.id;
    }
    return rawNpcId;
}

function isUsableOnlinePlayer(candidate) {
    if (!candidate || typeof candidate !== 'object') return false;
    const pid = Number(candidate.id);
    if (!Number.isSafeInteger(pid) || pid <= 0) return false;
    if (candidate.connected === false) return false;
    return true;
}

function lookupPlayerByIdOrNetId(rawId, resolveOnlinePlayer) {
    const targetId = Number(rawId);
    if (!Number.isSafeInteger(targetId) || targetId <= 0) return null;

    try {
        const direct = resolveOnlinePlayer?.(targetId);
        if (isUsableOnlinePlayer(direct)) return direct;
    } catch (_) {}

    if (typeof PlayerManager !== 'undefined') {
        try {
            if (typeof PlayerManager.getById === 'function') {
                const byId = PlayerManager.getById(targetId);
                if (isUsableOnlinePlayer(byId)) return byId;
            }
        } catch (_) {}
        try {
            if (typeof PlayerManager.getAll === 'function') {
                const all = PlayerManager.getAll();
                if (Array.isArray(all)) {
                    const match = all.find((p) => isUsableOnlinePlayer(p) && (
                        Number(p.id) === targetId
                        || Number(p.netId) === targetId
                        || Number(p.entityId) === targetId
                    ));
                    if (match) return match;
                }
            }
        } catch (_) {}
    }

    return null;
}

function resolveKillerPlayer(rawKiller, resolveOnlinePlayer) {
    if (rawKiller === null || rawKiller === undefined) return null;

    if (typeof rawKiller === 'object') {
        if (isUsableOnlinePlayer(rawKiller)) {
            if (typeof rawKiller.emit === 'function' || rawKiller.inventory || typeof rawKiller.nickname === 'string' || rawKiller.position) {
                return rawKiller;
            }
            const resolvedById = lookupPlayerByIdOrNetId(rawKiller.id, resolveOnlinePlayer);
            if (resolvedById) return resolvedById;
        }
        const altId = rawKiller.playerId ?? rawKiller.netId ?? rawKiller.entityId;
        if (altId !== undefined && altId !== null) {
            return lookupPlayerByIdOrNetId(altId, resolveOnlinePlayer);
        }
        return null;
    }

    return lookupPlayerByIdOrNetId(rawKiller, resolveOnlinePlayer);
}

function registerServerEvents({
    resourceName,
    events,
    hmp,
    zoneManager,
    proceduralEngine,
    hasDashboardAccess,
    resolveOnlinePlayer,
    getOptApi,
    logger,
    loadHlCollectibles = null,
}) {
    const dashboardLimiter = hmp.rateLimit.create({ limit: 20, windowMs: 1000 });
    const traceLimiter = hmp.rateLimit.create({ limit: 30, windowMs: 1000 });
    const pendingTeleports = new Map();
    const nodeWatchers = new Map(); // Map<playerId, { zoneId: string | null }>
    const flyingAdmins = new Set();
    let nodesBroadcastTimer = null;

    function pushNodesSnapshotToPlayer(player, zoneIdFilter = null) {
        if (!player || player.connected === false || typeof proceduralEngine.getActiveNodesSnapshot !== 'function') return;
        const snap = proceduralEngine.getActiveNodesSnapshot(zoneIdFilter);
        try {
            player.emit('viccs:zones:nodesSnapshot', JSON.stringify(snap));
        } catch (_) {}
    }

    function ensureNodesBroadcastTimer() {
        if (nodeWatchers.size === 0) {
            if (nodesBroadcastTimer) {
                clearInterval(nodesBroadcastTimer);
                nodesBroadcastTimer = null;
            }
            return;
        }
        if (nodesBroadcastTimer) return;
        nodesBroadcastTimer = setInterval(() => {
            if (nodeWatchers.size === 0) {
                ensureNodesBroadcastTimer();
                return;
            }
            for (const [pid, meta] of Array.from(nodeWatchers.entries())) {
                const p = resolveOnlinePlayer?.(pid);
                if (!p || p.connected === false) {
                    nodeWatchers.delete(pid);
                    continue;
                }
                pushNodesSnapshotToPlayer(p, meta?.zoneId || null);
            }
            if (nodeWatchers.size === 0) ensureNodesBroadcastTimer();
        }, 450);
    }

    async function setNodesInspectorForPlayer(player, enabled, zoneIdFilter = null) {
        if (!player || player.connected === false) return { ok: false, enabled: false };
        const access = await hasDashboardAccess(player);
        if (!access.allowed) {
            nodeWatchers.delete(player.id);
            ensureNodesBroadcastTimer();
            return { ok: false, enabled: false };
        }
        const next = Boolean(enabled);
        if (next) {
            nodeWatchers.set(player.id, { zoneId: zoneIdFilter ? String(zoneIdFilter) : null });
            pushNodesSnapshotToPlayer(player, zoneIdFilter || null);
        } else {
            nodeWatchers.delete(player.id);
            try { player.emit('viccs:zones:nodesSnapshot', JSON.stringify({ ts: Date.now(), nodes: [], enabled: false })); } catch (_) {}
        }
        ensureNodesBroadcastTimer();
        return { ok: true, enabled: next };
    }

    async function toggleNodesInspectorForPlayer(player, zoneIdFilter = null) {
        const next = !nodeWatchers.has(player.id);
        const res = await setNodesInspectorForPlayer(player, next, zoneIdFilter);
        if (res.ok) {
            try {
                player.emit('viccs:zones:nodesInspectorState', JSON.stringify({
                    enabled: res.enabled,
                    zoneId: zoneIdFilter || null,
                }));
            } catch (_) {}
        }
        return res;
    }

    function resolveArchetypeCatalog() {
        const merged = [...ARCHETYPE_PRESETS];
        const seen = new Set(merged.map((item) => item.id));
        try {
            const hmpNpcs = getOptApi?.('hmp-npcs');
            const liveList = typeof hmpNpcs?.catalog?.list === 'function' ? hmpNpcs.catalog.list() : [];
            for (const entry of (Array.isArray(liveList) ? liveList : [])) {
                const id = String(entry?.id || '').trim();
                if (!id || seen.has(id)) continue;
                seen.add(id);
                merged.push({
                    id,
                    category: 'Catálogo hmp-npcs (Runtime)',
                    label: `${entry.label || id} (${id})`,
                    defaultName: entry.label || id,
                    spawnerSlug: id.toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
                    level: 15,
                    maxHealth: 650,
                    maxAlive: 3,
                    respawnSec: 45,
                    scale: 1.0,
                    lootTable: [],
                });
            }
        } catch (_) {}
        return merged;
    }

    function resolveItemCatalog() {
        const byId = new Map();
        let collectibles = [];
        try {
            if (typeof loadHlCollectibles === 'function') {
                const loaded = loadHlCollectibles();
                collectibles = Array.isArray(loaded) ? loaded : [];
            } else {
                const uiCollectibles = getOptApi?.('viccs-ui')?.collectibles;
                if (typeof uiCollectibles === 'function') {
                    const loaded = uiCollectibles();
                    collectibles = Array.isArray(loaded) ? loaded : [];
                } else if (Array.isArray(uiCollectibles)) {
                    collectibles = uiCollectibles;
                }
            }
        } catch (_) {
            collectibles = [];
        }

        for (const entry of collectibles) {
            const id = String(entry?.name || '').trim();
            if (!id) continue;
            byId.set(id, {
                id,
                label: String(entry.label || id).trim(),
                category: String(entry.category || 'Ingredientes & Outros').trim(),
                rarity: String(entry.rarity || 'common').trim().toLowerCase(),
                maxStack: Math.max(1, Math.trunc(Number(entry.maxStack) || 999)),
                icon: String(entry.icon || '').trim(),
                source: 'hl-collectibles',
            });
        }

        try {
            const hmpInv = getOptApi?.('hmp-inventory');
            const liveList = typeof hmpInv?.items?.list === 'function' ? hmpInv.items.list() : [];
            for (const entry of (Array.isArray(liveList) ? liveList : [])) {
                const rawName = String(entry?.name || '').trim();
                if (!rawName) continue;
                const isNative = entry?.native === true || Boolean(entry?.nativeId) || rawName.toLowerCase().startsWith('native:');
                const id = rawName.replace(/^native:/i, '').trim();
                if (!id) continue;
                const lowerId = id.toLowerCase();
                const owner = String(entry?.resource || '').trim();

                if (isNative && !byId.has(id) && !HMP_CURATED_ITEM_IDS.has(lowerId) && (!owner || owner === 'hmp-inventory')) {
                    continue;
                }

                const existing = byId.get(id);
                if (existing) {
                    if (!existing.icon && entry?.icon) existing.icon = String(entry.icon).trim();
                    if (!(existing.maxStack > 0) && Number(entry?.maxStack) > 0) {
                        existing.maxStack = Math.max(1, Math.trunc(Number(entry.maxStack)));
                    }
                    continue;
                }

                byId.set(id, {
                    id,
                    ...(entry?.label ? { label: String(entry.label).trim() } : {}),
                    ...(entry?.category ? { category: String(entry.category).trim() } : {}),
                    ...(entry?.rarity ? { rarity: String(entry.rarity).trim().toLowerCase() } : {}),
                    ...(Number(entry?.maxStack) > 0 ? { maxStack: Math.max(1, Math.trunc(Number(entry.maxStack))) } : {}),
                    ...(entry?.icon ? { icon: String(entry.icon).trim() } : {}),
                    source: !owner || owner === 'hmp-inventory' ? 'hmp-inventory' : owner,
                });
            }
        } catch (_) {}

        return Array.from(byId.values());
    }

    function buildDashboardSnapshot() {
        const zonesList = zoneManager.listZones().map((zone) => {
            const stats = proceduralEngine.getZoneRuntimeStats(zone.zoneId);
            return {
                zoneId: zone.zoneId,
                ...serializeZoneDefinition(zone),
                centroid: zone._centroid || computeZoneCentroid(zone),
                areaM2: zone._areaM2 || 0,
                stats,
            };
        });

        return {
            zones: zonesList,
            presets: {
                archetypes: resolveArchetypeCatalog(),
                resourceProps: RESOURCE_PROP_PRESETS,
                soundEvents: WWISE_BANNER_PRESETS,
                dangerLevels: DANGER_PRESETS,
                spellCategories: SPELL_CATEGORIES,
                houses: HOUSE_SLUGS,
                items: resolveItemCatalog(),
            },
        };
    }

    async function openDashboardForPlayer(player, initialZoneId = null) {
        const access = await hasDashboardAccess(player);
        if (!access.allowed) {
            getOptApi?.('viccs-ui')?.notify?.(player, {
                title: 'PolyZone (/poly)',
                description: 'Acesso restrito à equipe administrativa.',
                tone: 'error',
            });
            return false;
        }

        const snapshot = buildDashboardSnapshot();
        player.emit('viccs:zones:openDashboard', JSON.stringify({
            ...snapshot,
            selectedZoneId: initialZoneId || snapshot.zones[0]?.zoneId || null,
            roleLabel: access.roleLabel || 'Staff',
        }));
        return true;
    }

    async function teleportAdminToZone(player, zoneId) {
        const access = await hasDashboardAccess(player);
        if (!access.allowed) return { ok: false, reason: 'Sem permissão administrativa.' };

        const zone = zoneManager.getZone(zoneId);
        if (!zone) return { ok: false, reason: `Zona '${zoneId}' não encontrada.` };

        const centroid = zone._centroid || computeZoneCentroid(zone);
        const startZ = Number.isFinite(Number(zone.maxZ)) ? Number(zone.maxZ) + 400 : centroid.z + 1200;

        // Solicita trace no cliente para encontrar a altura exata do solo no centroide
        const groundedZ = await new Promise((resolve) => {
            const reqId = `tp_${player.id}_${Date.now()}`;
            const timer = setTimeout(() => {
                pendingTeleports.delete(reqId);
                resolve(centroid.z);
            }, 1200);
            pendingTeleports.set(reqId, {
                resolve: (z) => {
                    clearTimeout(timer);
                    pendingTeleports.delete(reqId);
                    resolve(z);
                },
                timer,
                fallback: centroid.z,
            });
            try {
                player.emit('viccs:zones:groundTraceRequest', JSON.stringify({
                    requestId: reqId,
                    points: [{ x: centroid.x, y: centroid.y, z: startZ }],
                }));
            } catch (_) {
                clearTimeout(timer);
                pendingTeleports.delete(reqId);
                resolve(centroid.z);
            }
        });

        const safeZ = Number.isFinite(Number(groundedZ)) && Number(groundedZ) !== startZ
            ? Number(groundedZ) + 95
            : centroid.z;

        const dest = { x: centroid.x, y: centroid.y, z: Math.round(safeZ * 100) / 100 };

        try {
            player.emit('hmp-spawn:transition', JSON.stringify({
                reason: 'viccs-zones:teleport',
                destination: dest,
            }));
        } catch (_) {}

        try {
            const targetVw = Number(zone.virtualWorld) || 0;
            if (typeof player.setVirtualWorld === 'function' && Number(player.virtualWorld || 0) !== targetVw) {
                player.setVirtualWorld(targetVw);
            }
            if (typeof player.teleport === 'function') {
                player.teleport(dest.x, dest.y, dest.z);
            } else {
                return { ok: false, reason: 'API player.teleport indisponível neste host.' };
            }
        } catch (error) {
            try { player.emit('hmp-spawn:failed', JSON.stringify({ reason: 'zone-teleport-failed' })); } catch (_) {}
            return { ok: false, reason: error instanceof Error ? error.message : 'Falha no teleporte.' };
        }

        setTimeout(() => {
            try {
                player.emit('hmp-spawn:complete', JSON.stringify({ destination: dest }));
            } catch (_) {}
        }, 450);

        const viccsCore = getOptApi?.('viccs-core');
        await viccsCore?.audit?.record?.({
            resource: resourceName,
            action: 'zones.teleport',
            actorName: player.nickname || `Staff #${player.id}`,
            reason: `Teleporte /poly -> ${zone.zoneId}`,
            after: dest,
        }).catch(() => {});

        return { ok: true, destination: dest, message: `Teleportado para '${zone.label}' (${dest.x}, ${dest.y}, ${dest.z}).` };
    }

    events.onClient('viccs:zones:groundTraceResult', (player, raw) => {
        if (!player || !traceLimiter.allow(player.id)) return;
        const payload = parsePayload(raw);
        const reqId = String(payload.requestId || '');
        if (pendingTeleports.has(reqId)) {
            const pending = pendingTeleports.get(reqId);
            const z = Array.isArray(payload.zValues) ? payload.zValues[0] : pending.fallback;
            pending.resolve(z);
            return;
        }
        proceduralEngine.handleGroundTraceResult(player, payload);
    });

    events.onClient('viccs:zones:floorHint', (player, raw) => {
        if (!player || !traceLimiter.allow(player.id)) return;
        const payload = parsePayload(raw);
        zoneManager.setPlayerFloorHint(player.id, payload.floorId);
    });

    events.onClient('viccs:zones:setNodesInspector', (player, raw) => {
        if (!player || player.connected === false || !dashboardLimiter.allow(player.id)) return;
        const payload = parsePayload(raw);
        void setNodesInspectorForPlayer(player, payload.enabled === true, payload.zoneId || null);
    });

    events.onClient('viccs:zones:flyMode', (player, raw) => {
        if (!player || player.connected === false || !dashboardLimiter.allow(player.id)) return;
        const payload = parsePayload(raw);
        void (async () => {
            const access = await hasDashboardAccess(player);
            if (!access.allowed) {
                try { player.emit('viccs:zones:flyModeAck', JSON.stringify({ allowed: false, enabled: false })); } catch (_) {}
                return;
            }
            const next = payload.enabled === true;
            const viccsCore = getOptApi?.('viccs-core');
            if (next) {
                flyingAdmins.add(player.id);
                if (viccsCore?.noclip?.enter) {
                    viccsCore.noclip.enter(player, resourceName, { hideFromPlayers: true, hideLocal: true });
                } else {
                    try { player.setInvulnerable?.(true); } catch (_) {}
                    try { player.setVisible?.(false); } catch (_) {}
                }
            } else {
                flyingAdmins.delete(player.id);
                if (viccsCore?.noclip?.exit) {
                    viccsCore.noclip.exit(player, resourceName, { immediate: payload.immediate === true });
                } else {
                    try { player.setVisible?.(null); } catch (_) { try { player.setVisible?.(true); } catch (_e) {} }
                    try { player.setInvulnerable?.(false); } catch (_) {}
                }
            }
            try { player.emit('viccs:zones:flyModeAck', JSON.stringify({ allowed: true, enabled: next })); } catch (_) {}
        })();
    });

    events.onClient('viccs:zones:dashboard:action', (player, raw) => {
        if (!player || player.connected === false || !dashboardLimiter.allow(player.id)) return;
        const payload = parsePayload(raw);
        const action = String(payload.action || '').trim();

        void (async () => {
            const access = await hasDashboardAccess(player);
            if (!access.allowed) {
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: false,
                    message: 'Permissão administrativa revogada.',
                }));
                return;
            }

            const actorName = access.actorName || player.nickname || `Staff #${player.id}`;

            if (action === 'refresh') {
                player.emit('viccs:zones:dashboard:sync', JSON.stringify(buildDashboardSnapshot()));
                return;
            }

            if (action === 'save-zone') {
                const res = await zoneManager.updateZone(payload.zoneId, payload.definition, actorName, { allowCreate: true });
                proceduralEngine.hibernateZone(res.zone?.zoneId || payload.zoneId);
                const viccsCore = getOptApi?.('viccs-core');
                await viccsCore?.audit?.record?.({
                    resource: resourceName,
                    action: 'zones.save',
                    actorName,
                    reason: `Zona ${res.zone?.zoneId} salva via /poly`,
                    after: { zoneId: res.zone?.zoneId, type: res.zone?.type },
                }).catch(() => {});

                player.emit('viccs:zones:dashboard:sync', JSON.stringify({
                    ...buildDashboardSnapshot(),
                    selectedZoneId: res.zone?.zoneId || null,
                }));
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: res.ok,
                    message: res.ok ? `Zona '${res.zone.label}' salva e sincronizada.` : (res.reason || 'Falha ao salvar zona.'),
                }));
                return;
            }

            if (action === 'delete-zone') {
                const zoneId = String(payload.zoneId || '');
                proceduralEngine.hibernateZone(zoneId);
                const res = await zoneManager.removeZone(zoneId, actorName);
                const viccsCore = getOptApi?.('viccs-core');
                await viccsCore?.audit?.record?.({
                    resource: resourceName,
                    action: 'zones.delete',
                    actorName,
                    reason: `Zona ${zoneId} removida via /poly`,
                }).catch(() => {});

                player.emit('viccs:zones:dashboard:sync', JSON.stringify(buildDashboardSnapshot()));
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: res.ok,
                    message: res.ok ? `Zona '${zoneId}' removida.` : res.reason,
                }));
                return;
            }

            if (action === 'lock-zone') {
                const existing = zoneManager.getZone(payload.zoneId);
                if (!existing) {
                    player.emit('viccs:zones:dashboard:feedback', JSON.stringify({ ok: false, message: 'Zona não encontrada.' }));
                    return;
                }
                const nextLocked = payload.locked !== undefined ? Boolean(payload.locked) : !existing.locked;
                const res = await zoneManager.updateZone(existing.zoneId, { locked: nextLocked }, actorName);
                player.emit('viccs:zones:dashboard:sync', JSON.stringify({
                    ...buildDashboardSnapshot(),
                    selectedZoneId: existing.zoneId,
                }));
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: res.ok,
                    message: res.ok
                        ? `Zona '${existing.label}' ${nextLocked ? 'trancada (Lock ativo)' : 'destrancada'}.`
                        : res.reason,
                }));
                return;
            }

            if (action === 'toggle-zone') {
                const existing = zoneManager.getZone(payload.zoneId);
                if (!existing) {
                    player.emit('viccs:zones:dashboard:feedback', JSON.stringify({ ok: false, message: 'Zona não encontrada.' }));
                    return;
                }
                const nextEnabled = payload.enabled !== undefined ? Boolean(payload.enabled) : !existing.enabled;
                const res = await zoneManager.updateZone(existing.zoneId, { enabled: nextEnabled }, actorName);
                if (!nextEnabled && res.ok) proceduralEngine.hibernateZone(existing.zoneId);
                player.emit('viccs:zones:dashboard:sync', JSON.stringify({
                    ...buildDashboardSnapshot(),
                    selectedZoneId: existing.zoneId,
                }));
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: res.ok,
                    message: res.ok ? `Zona '${existing.label}' ${nextEnabled ? 'ativada' : 'desativada'}.` : res.reason,
                }));
                return;
            }

            if (action === 'duplicate-zone') {
                const existing = zoneManager.getZone(payload.zoneId);
                if (!existing) {
                    player.emit('viccs:zones:dashboard:feedback', JSON.stringify({ ok: false, message: 'Zona não encontrada.' }));
                    return;
                }
                const copyId = `${existing.zoneId}_copia_${String(Date.now()).slice(-4)}`;
                const copyDef = serializeZoneDefinition(existing);
                copyDef.label = `${existing.label} (Cópia)`;
                const res = await zoneManager.createZone(copyId, copyDef, actorName);
                player.emit('viccs:zones:dashboard:sync', JSON.stringify({
                    ...buildDashboardSnapshot(),
                    selectedZoneId: res.zone?.zoneId || null,
                }));
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: res.ok,
                    message: res.ok ? `Zona duplicada como '${copyId}'.` : res.reason,
                }));
                return;
            }

            if (action === 'teleport-zone') {
                const res = await teleportAdminToZone(player, payload.zoneId);
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: res.ok,
                    message: res.ok ? res.message : res.reason,
                }));
                return;
            }

            if (action === 'test-banner') {
                const def = payload.definition || zoneManager.getZone(payload.zoneId);
                if (!def) return;
                const previewZone = {
                    zoneId: String(payload.zoneId || def.zoneId || 'preview'),
                    label: def.label || 'Pré-visualização',
                    banner: def.banner || {},
                };
                zoneManager.triggerZoneBanner(player, previewZone, { bypassCooldown: true, preview: true });
                player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                    ok: true,
                    message: 'Banner de entrada disparado para pré-visualização.',
                }));
            }
        })().catch((error) => {
            logger?.warn?.(`Erro em ação dashboard /poly (${action}): ${error instanceof Error ? error.message : String(error)}`);
            player.emit('viccs:zones:dashboard:feedback', JSON.stringify({
                ok: false,
                message: error instanceof Error ? error.message : 'Erro interno ao processar ação.',
            }));
        });
    });

    events.on('npcDamaged', (npcId, attackerId) => {
        if (typeof proceduralEngine.onNpcDamaged === 'function') {
            const resolvedAttacker = resolveKillerPlayer(attackerId, resolveOnlinePlayer);
            proceduralEngine.onNpcDamaged(normalizeNpcIdArg(npcId), resolvedAttacker || null);
        }
    });

    events.on('npcDied', (npcId, killer) => {
        const resolvedKiller = resolveKillerPlayer(killer, resolveOnlinePlayer);
        proceduralEngine.onNpcDied(normalizeNpcIdArg(npcId), resolvedKiller);
    });

    events.on('hmp:spells:cast', (payload) => {
        proceduralEngine.handleSpellCastOnNodes(payload);
    });

    events.on('playerDisconnect', (player) => {
        if (!player) return;
        nodeWatchers.delete(player.id);
        if (flyingAdmins.delete(player.id)) {
            try { getOptApi?.('viccs-core')?.noclip?.exit?.(player, resourceName, { immediate: true }); } catch (_) {}
        }
        ensureNodesBroadcastTimer();
        zoneManager.clearPlayer(player.id);
    });

    function cleanup() {
        if (nodesBroadcastTimer) {
            clearInterval(nodesBroadcastTimer);
            nodesBroadcastTimer = null;
        }
        const viccsCore = getOptApi?.('viccs-core');
        for (const pid of [...flyingAdmins]) {
            const p = resolveOnlinePlayer?.(pid);
            if (p) {
                try { viccsCore?.noclip?.exit?.(p, resourceName, { immediate: true }); } catch (_) {}
            }
        }
        nodeWatchers.clear();
        flyingAdmins.clear();
    }

    return {
        openDashboardForPlayer,
        teleportAdminToZone,
        buildDashboardSnapshot,
        setNodesInspectorForPlayer,
        toggleNodesInspectorForPlayer,
        cleanup,
    };
}

module.exports = { registerServerEvents };

