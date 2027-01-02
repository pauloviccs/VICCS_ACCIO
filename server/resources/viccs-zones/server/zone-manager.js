// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Zone Manager)
// Arquivo: server/zone-manager.js
// Descrição: Gerência autoritativa de zonas, rastreamento de entrada/saída,
//            cooldown anti-spam do banner e emissões de eventos VICCS.
// ═══════════════════════════════════════════════════════════════

'use strict';

const { DANGER_PRESETS } = require('../shared/constants');
const {
    normalizeZoneDefinition,
    isPointInZone,
    sanitizeZoneId,
} = require('../shared/geometry');
const { SpatialHashGrid } = require('./spatial-grid');

function createZoneManager({ config, events, database, logger, coreApi = null }) {
    const engineCfg = config?.engine || {};
    const grid = new SpatialHashGrid(Number(engineCfg.spatialCellSizeUnits) || 5000);
    const zones = new Map();
    const playerZones = new Map(); // Map<playerId, Map<zoneId, { enteredAt, rules }>>
    const zonePlayers = new Map(); // Map<zoneId, Set<playerId>>
    const bannerCooldowns = new Map(); // Map<`${playerId}:${zoneId}`, number>
    const playerFloorHints = new Map(); // Map<playerId, number|null>

    function getActiveCharacterId(player) {
        try {
            return Number(coreApi?.characters?.active?.(player)?.id || 0) || null;
        } catch (_) {
            return null;
        }
    }

    function loadInitialZones(configZones = {}, dbZones = []) {
        zones.clear();
        grid.clear();

        if (configZones && typeof configZones === 'object') {
            for (const [zoneId, raw] of Object.entries(configZones)) {
                try {
                    const normalized = normalizeZoneDefinition(zoneId, raw);
                    zones.set(normalized.zoneId, normalized);
                } catch (error) {
                    logger?.warn?.(`Zona ignorada na config (${zoneId}): ${error instanceof Error ? error.message : String(error)}`);
                }
            }
        }

        if (Array.isArray(dbZones)) {
            for (const z of dbZones) {
                if (z?.zoneId) {
                    zones.set(z.zoneId, z);
                }
            }
        }

        grid.rebuild(zones);
        logger?.info?.(`Carregadas ${zones.size} zona(s) no SpatialHashGrid (célula: ${grid.cellSize} cm)`);
    }

    function syncDataFileIfEnabled() {
        if (config?.featureToggles?.syncToDataFile === false) return false;
        if (typeof database?.exportZonesToDataFile !== 'function') return false;
        return database.exportZonesToDataFile(zones, config);
    }

    async function createZone(zoneIdInput, definition, actorName = 'Sistema') {
        const cleanId = sanitizeZoneId(zoneIdInput || definition?.zoneId);
        if (!cleanId) return { ok: false, reason: 'ID de zona inválido.' };
        if (zones.has(cleanId)) {
            return { ok: false, reason: `Já existe uma zona com o ID '${cleanId}'.` };
        }
        const normalized = normalizeZoneDefinition(cleanId, definition);
        zones.set(normalized.zoneId, normalized);
        grid.upsertZone(normalized);

        if (database?.upsertZone) {
            await database.upsertZone(normalized, actorName);
        }
        syncDataFileIfEnabled();

        events?.emit?.('viccs:zones:zoneSaved', { zoneId: normalized.zoneId, action: 'create', actorName });
        return { ok: true, zone: normalized };
    }

    async function updateZone(zoneIdInput, patch, actorName = 'Sistema', { allowCreate = true } = {}) {
        const cleanId = sanitizeZoneId(zoneIdInput || patch?.zoneId);
        if (!cleanId) return { ok: false, reason: 'ID de zona inválido.' };

        const existing = zones.get(cleanId);
        if (!existing && !allowCreate) {
            return { ok: false, reason: `Zona '${cleanId}' não encontrada.` };
        }

        // Trava autoritativa: zona com locked=true não aceita edições até ser destrancada explicitamente.
        if (existing && existing.locked === true) {
            const patchKeys = patch && typeof patch === 'object' ? Object.keys(patch) : [];
            const isUnlockOnly = patchKeys.length === 1 && patchKeys[0] === 'locked' && patch.locked === false;
            if (!isUnlockOnly) {
                return { ok: false, code: 'ZONE_LOCKED', reason: `A zona '${existing.label || cleanId}' está trancada (Lock). Destranque antes de editar.` };
            }
        }

        const merged = existing
            ? {
                ...existing,
                ...(patch || {}),
                banner: { ...(existing.banner || {}), ...(patch?.banner || {}) },
                rules: { ...(existing.rules || {}), ...(patch?.rules || {}) },
            }
            : (patch || {});

        const normalized = normalizeZoneDefinition(cleanId, merged);
        zones.set(normalized.zoneId, normalized);
        grid.upsertZone(normalized);

        if (database?.upsertZone) {
            await database.upsertZone(normalized, actorName);
        }
        syncDataFileIfEnabled();

        events?.emit?.('viccs:zones:zoneSaved', {
            zoneId: normalized.zoneId,
            action: existing ? 'update' : 'create',
            actorName,
        });
        return { ok: true, zone: normalized };
    }

    async function removeZone(zoneIdInput, actorName = 'Sistema') {
        const cleanId = sanitizeZoneId(zoneIdInput);
        const existing = zones.get(cleanId);
        if (!existing) return { ok: false, reason: `Zona '${cleanId}' não encontrada.` };
        if (existing.locked === true) {
            return { ok: false, code: 'ZONE_LOCKED', reason: `A zona '${existing.label || cleanId}' está trancada (Lock). Destranque antes de excluir.` };
        }

        zones.delete(cleanId);
        grid.removeZone(cleanId);

        const activeSet = zonePlayers.get(cleanId);
        if (activeSet) {
            for (const pid of activeSet) {
                const pMap = playerZones.get(pid);
                if (pMap) pMap.delete(cleanId);
            }
            zonePlayers.delete(cleanId);
        }

        if (database?.deleteZone) {
            await database.deleteZone(cleanId);
        }
        syncDataFileIfEnabled();

        events?.emit?.('viccs:zones:zoneDeleted', { zoneId: cleanId, actorName });
        return { ok: true, zoneId: cleanId };
    }

    function getZone(zoneId) {
        return zones.get(sanitizeZoneId(zoneId)) || null;
    }

    function listZones() {
        return Array.from(zones.values());
    }

    function isPointInside(zoneId, point, virtualWorld = 0, floorId = null) {
        const zone = getZone(zoneId);
        if (!zone) return false;
        return isPointInZone(point, zone, virtualWorld, floorId);
    }

    function isPlayerInside(playerOrId, zoneId) {
        const pid = typeof playerOrId === 'object' ? Number(playerOrId?.id) : Number(playerOrId);
        if (!pid) return false;
        const pMap = playerZones.get(pid);
        return Boolean(pMap && pMap.has(sanitizeZoneId(zoneId)));
    }

    function getPlayerZones(playerOrId) {
        const pid = typeof playerOrId === 'object' ? Number(playerOrId?.id) : Number(playerOrId);
        if (!pid) return [];
        const pMap = playerZones.get(pid);
        if (!pMap || pMap.size === 0) return [];
        const list = [];
        for (const [zoneId, entry] of pMap.entries()) {
            const zone = zones.get(zoneId);
            if (zone) {
                list.push({
                    zoneId,
                    label: zone.label,
                    dangerLevel: zone.banner?.dangerLevel || 'safe',
                    rules: zone.rules || {},
                    enteredAt: entry.enteredAt,
                });
            }
        }
        return list;
    }

    function getPlayersInZone(zoneId) {
        const set = zonePlayers.get(sanitizeZoneId(zoneId));
        return set ? Array.from(set) : [];
    }

    function getZonePlayerCount(zoneId) {
        return zonePlayers.get(sanitizeZoneId(zoneId))?.size || 0;
    }

    function setPlayerFloorHint(playerId, floorId) {
        const pid = Number(playerId);
        if (!pid) return;
        if (floorId === null || floorId === undefined || floorId === '') {
            playerFloorHints.delete(pid);
        } else {
            playerFloorHints.set(pid, Math.trunc(Number(floorId)));
        }
    }

    function buildBannerPayload(zone, preview = false) {
        const banner = zone?.banner || {};
        const dangerLevel = DANGER_PRESETS[banner.dangerLevel] ? banner.dangerLevel : 'safe';
        const preset = DANGER_PRESETS[dangerLevel] || DANGER_PRESETS.safe;

        return {
            zoneId: zone.zoneId,
            title: banner.title || zone.label || zone.zoneId,
            subtitle: banner.subtitle || '',
            dangerLevel,
            badge: preset.badge,
            accentColor: preset.accentColor,
            borderColor: preset.borderColor,
            glowColor: preset.glowColor,
            theme: banner.theme || 'dark-arcane',
            durationMs: Number(banner.durationMs) || 4500,
            soundEvent: banner.soundEvent || preset.defaultSound || '',
            screenVfx: banner.screenVfx || preset.defaultVfx || '',
            preview: Boolean(preview),
        };
    }

    function triggerZoneBanner(player, zoneIdOrDef, { bypassCooldown = false, preview = false } = {}) {
        if (!player || player.connected === false) return false;
        if (config?.featureToggles?.enableEntryBanner === false && !preview) return false;

        const zone = typeof zoneIdOrDef === 'object' && zoneIdOrDef?.zoneId
            ? zoneIdOrDef
            : getZone(zoneIdOrDef);
        if (!zone) return false;

        if (!preview && zone.banner?.enabled === false) return false;

        const now = Date.now();
        const cooldownMs = Math.max(0, Number(config?.engine?.bannerCooldownMs) || 45000);
        const cdKey = `${player.id}:${zone.zoneId}`;
        if (!bypassCooldown && cooldownMs > 0) {
            const prev = bannerCooldowns.get(cdKey) || 0;
            if ((now - prev) < cooldownMs) return false;
        }
        if (!preview) {
            bannerCooldowns.set(cdKey, now);
        }

        const payload = buildBannerPayload(zone, preview);
        try {
            player.emit('viccs:zones:showBanner', JSON.stringify(payload));
            return true;
        } catch (_) {
            return false;
        }
    }

    function buildEffectivePlayerRules(playerId) {
        const active = getPlayerZones(playerId);
        let pvpAllowed = true;
        let allowBroomFlight = true;
        let manaRegenMultiplier = 1.0;
        const blockedSet = new Set();
        const restrictedZones = [];

        for (const item of active) {
            const r = item.rules || {};
            if (r.pvpAllowed === false) pvpAllowed = false;
            if (r.allowBroomFlight === false) allowBroomFlight = false;
            if (Number.isFinite(Number(r.manaRegenMultiplier)) && Number(r.manaRegenMultiplier) !== 1.0) {
                manaRegenMultiplier *= Number(r.manaRegenMultiplier);
            }
            if (Array.isArray(r.blockedSpellCategories)) {
                for (const cat of r.blockedSpellCategories) blockedSet.add(String(cat).toLowerCase());
            }
            restrictedZones.push(item.zoneId);
        }

        return {
            zones: restrictedZones,
            pvpAllowed,
            allowBroomFlight,
            manaRegenMultiplier: Math.round(manaRegenMultiplier * 100) / 100,
            blockedSpellCategories: Array.from(blockedSet),
        };
    }

    function emitPlayerState(player) {
        if (!player || player.connected === false) return;
        const rules = buildEffectivePlayerRules(player.id);
        try {
            player.emit('viccs:zones:playerState', JSON.stringify(rules));
        } catch (_) {}
        events?.emit?.('viccs:zones:rulesChanged', {
            playerId: player.id,
            characterId: getActiveCharacterId(player),
            rules,
        });
    }

    function tickPlayers(onlinePlayers = []) {
        if (config?.featureToggles?.enabled === false) return;
        const now = Date.now();
        const activePlayerIds = new Set();

        for (const player of onlinePlayers) {
            if (!player || player.connected === false) continue;
            const pid = Number(player.id);
            if (!pid) continue;
            activePlayerIds.add(pid);

            const pos = player.position;
            if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) continue;
            const vw = Number.isSafeInteger(Number(player.virtualWorld)) ? Number(player.virtualWorld) : 0;
            const floorHint = playerFloorHints.has(pid) ? playerFloorHints.get(pid) : null;

            const candidates = grid.queryPoint(pos.x, pos.y, vw);
            const matchedIds = new Set();
            for (const candidate of candidates) {
                if (isPointInZone(pos, candidate, vw, floorHint)) {
                    matchedIds.add(candidate.zoneId);
                }
            }

            let currentMap = playerZones.get(pid);
            if (!currentMap) {
                currentMap = new Map();
                playerZones.set(pid, currentMap);
            }

            let changed = false;

            // Saídas primeiro
            for (const [oldZoneId, info] of Array.from(currentMap.entries())) {
                if (!matchedIds.has(oldZoneId)) {
                    currentMap.delete(oldZoneId);
                    const zSet = zonePlayers.get(oldZoneId);
                    if (zSet) {
                        zSet.delete(pid);
                        if (zSet.size === 0) zonePlayers.delete(oldZoneId);
                    }
                    const oldZone = zones.get(oldZoneId);
                    changed = true;
                    events?.emit?.('viccs:zones:exit', {
                        playerId: pid,
                        characterId: getActiveCharacterId(player),
                        zoneId: oldZoneId,
                        label: oldZone?.label || oldZoneId,
                        durationMs: Math.max(0, now - (info.enteredAt || now)),
                    });
                }
            }

            // Entradas depois
            for (const zoneId of matchedIds) {
                if (!currentMap.has(zoneId)) {
                    const zone = zones.get(zoneId);
                    if (!zone) continue;
                    currentMap.set(zoneId, { enteredAt: now });
                    let zSet = zonePlayers.get(zoneId);
                    if (!zSet) {
                        zSet = new Set();
                        zonePlayers.set(zoneId, zSet);
                    }
                    zSet.add(pid);
                    changed = true;

                    events?.emit?.('viccs:zones:enter', {
                        playerId: pid,
                        characterId: getActiveCharacterId(player),
                        zoneId: zone.zoneId,
                        label: zone.label,
                        dangerLevel: zone.banner?.dangerLevel || 'safe',
                        rules: zone.rules || {},
                        position: {
                            x: Number(pos.x),
                            y: Number(pos.y),
                            z: Number(pos.z) || 0,
                        },
                    });

                    triggerZoneBanner(player, zone, { bypassCooldown: false, preview: false });
                }
            }

            if (changed) {
                emitPlayerState(player);
            }
        }

        // Limpa jogadores desconectados que não estão mais em onlinePlayers
        for (const pid of Array.from(playerZones.keys())) {
            if (!activePlayerIds.has(pid)) {
                clearPlayer(pid);
            }
        }
    }

    function clearPlayer(playerId) {
        const pid = Number(playerId);
        if (!pid) return;
        const pMap = playerZones.get(pid);
        if (pMap) {
            for (const zoneId of pMap.keys()) {
                const zSet = zonePlayers.get(zoneId);
                if (zSet) {
                    zSet.delete(pid);
                    if (zSet.size === 0) zonePlayers.delete(zoneId);
                }
            }
        }
        playerZones.delete(pid);
        playerFloorHints.delete(pid);
        for (const key of Array.from(bannerCooldowns.keys())) {
            if (key.startsWith(`${pid}:`)) bannerCooldowns.delete(key);
        }
    }

    return {
        grid,
        loadInitialZones,
        createZone,
        updateZone,
        removeZone,
        getZone,
        listZones,
        isPointInside,
        isPlayerInside,
        getPlayerZones,
        getPlayersInZone,
        getZonePlayerCount,
        setPlayerFloorHint,
        buildBannerPayload,
        triggerZoneBanner,
        buildEffectivePlayerRules,
        tickPlayers,
        clearPlayer,
    };
}

module.exports = { createZoneManager };

