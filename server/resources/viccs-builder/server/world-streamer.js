// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder World Streamer (Proximity Activation)
// Arquivo: server/world-streamer.js
// Descrição: Ativa células ao redor de jogadores online, hidrata
//            em lotes limitados por tick e hiberna células vazias.
// ═══════════════════════════════════════════════════════════════

'use strict';

function createWorldStreamer({
    spatialIndex,
    config,
    listPlayers,
    onActivateItem,
    onHibernateItem,
    logger,
}) {
    const activeCells = new Map(); // cellKey -> { lastSeenAt }
    const activeEntities = new Set(); // "prop:id" | "npc:id"
    const hydrateQueue = [];
    const queuedKeys = new Set();

    function enqueueActivation(item) {
        const fullKey = `${item.kind}:${item.id}`;
        if (activeEntities.has(fullKey) || queuedKeys.has(fullKey)) return;
        queuedKeys.add(fullKey);
        hydrateQueue.push(item);
    }

    function getPlayerScope(player) {
        const pos = player?.position;
        if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) return null;
        let mapId = 'Overland';
        try {
            const loc = typeof player.location === 'function' ? player.location() : null;
            if (loc?.areaId) mapId = String(loc.areaId);
        } catch (_) { }
        return {
            position: { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z || 0) },
            mapId,
            virtualWorld: Math.max(0, Math.trunc(Number(player.virtualWorld) || 0)),
        };
    }

    function drainHydrateQueue(now) {
        const batchSize = Math.max(5, Number(config?.streaming?.hydrateBatchPerTick) || 25);
        const maxActive = Math.max(50, Number(config?.limits?.maxActiveEntities) || 800);

        let spawned = 0;
        while (hydrateQueue.length > 0 && spawned < batchSize && activeEntities.size < maxActive) {
            const item = hydrateQueue.shift();
            const fullKey = `${item.kind}:${item.id}`;
            queuedKeys.delete(fullKey);

            // Reconfirmar se a célula ainda está ativa antes de criar entidade 3D
            if (!activeCells.has(item.cellKey)) continue;
            if (activeEntities.has(fullKey)) continue;

            try {
                const ok = onActivateItem(item);
                if (ok) {
                    activeEntities.add(fullKey);
                    spawned++;
                }
            } catch (error) {
                logger?.warn?.(`[viccs-builder] Erro ao hidratar ${fullKey}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return now;
    }

    function tick(now = Date.now()) {
        const streamCfg = config?.streaming || {};
        const activateRadius = Math.max(5000, Number(streamCfg.activateRadiusCm) || 45000);
        const hibernateAfterMs = Math.max(5000, Number(streamCfg.hibernateAfterMs) || 30000);

        const touchedCells = new Set();
        const players = Array.isArray(listPlayers?.()) ? listPlayers() : [];

        for (const player of players) {
            if (!player || player.connected === false) continue;
            const scope = getPlayerScope(player);
            if (!scope) continue;

            // Suportar mapa específico do jogador OU mapa 'Overland' global quando player está nele
            const candidateMaps = new Set([scope.mapId]);
            if (scope.mapId.toLowerCase() === 'overland') candidateMaps.add('Overland');

            for (const m of candidateMaps) {
                const keys = spatialIndex.queryCellKeysNear(
                    scope.position,
                    m,
                    scope.virtualWorld,
                    activateRadius,
                );
                for (const cellKey of keys) {
                    touchedCells.add(cellKey);
                }
            }
        }

        for (const cellKey of touchedCells) {
            if (!activeCells.has(cellKey)) {
                activeCells.set(cellKey, { lastSeenAt: now });
                const items = spatialIndex.getItemsInCell(cellKey);
                for (const item of items) {
                    enqueueActivation({ ...item, cellKey });
                }
            } else {
                activeCells.get(cellKey).lastSeenAt = now;
            }
        }

        for (const [cellKey, info] of [...activeCells.entries()]) {
            if (touchedCells.has(cellKey)) continue;
            if (now - info.lastSeenAt < hibernateAfterMs) continue;

            activeCells.delete(cellKey);
            const items = spatialIndex.getItemsInCell(cellKey);
            for (const item of items) {
                const fullKey = `${item.kind}:${item.id}`;
                if (activeEntities.delete(fullKey)) {
                    try {
                        onHibernateItem(item);
                    } catch (error) {
                        logger?.warn?.(`[viccs-builder] Erro ao hibernar ${fullKey}: ${error instanceof Error ? error.message : String(error)}`);
                    }
                }
            }
        }

        drainHydrateQueue(now);
    }

    function notifyItemUpdated(kind, id, cellKey, isActive = true) {
        const fullKey = `${kind}:${id}`;
        queuedKeys.delete(fullKey);
        if (!isActive || !cellKey) return;
        const existing = activeCells.get(cellKey);
        if (existing) {
            existing.lastSeenAt = Date.now();
        } else {
            activeCells.set(cellKey, { lastSeenAt: Date.now() });
        }
        activeEntities.add(fullKey);
    }

    function notifyItemRemoved(kind, id) {
        const fullKey = `${kind}:${id}`;
        activeEntities.delete(fullKey);
        queuedKeys.delete(fullKey);
    }

    function stats() {
        return {
            activeCells: activeCells.size,
            activeEntities: activeEntities.size,
            queuedHydrations: hydrateQueue.length,
        };
    }

    function clearAll() {
        activeCells.clear();
        activeEntities.clear();
        hydrateQueue.length = 0;
        queuedKeys.clear();
    }

    return {
        tick,
        notifyItemUpdated,
        notifyItemRemoved,
        stats,
        clearAll,
    };
}

module.exports = {
    createWorldStreamer,
};

