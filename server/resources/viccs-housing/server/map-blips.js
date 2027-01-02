// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Map & Minimap Blips Publisher
// Arquivo: server/map-blips.js
// Publica blips verificados (NPCs de Hogsmeade, vilas e lotes)
// no schema compatível com viccs-ui/ui/worldmap/app.js e hmp-blips.
// NUNCA cria blips sem coordsStatus === 'verified' + { x, y, z } numéricos.
// ═══════════════════════════════════════════════════════════════

'use strict';

const HOUSING_BLIP_PREFIX = 'viccs_housing_';
const DEFAULT_BLIP_RADIUS_CM = 800;
const MIN_BLIP_RADIUS_CM = 100;
const MAX_BLIP_RADIUS_CM = 5000;

const BLIP_META_BY_CATEGORY = Object.freeze({
    house: Object.freeze({ category: 'house', icon: 'house', image: 'blip_house.png', color: '#60a5fa' }),
    ownerHouse: Object.freeze({ category: 'house', icon: 'house', image: 'blip_house.png', color: '#f0c05a' }),
    shop: Object.freeze({ category: 'shop', icon: 'shop', image: 'blip_shop.png', color: '#5eead4' }),
});

const DEFAULT_MAP_SETTINGS = Object.freeze({
    enabled: false,
    showVillages: true,
    showAvailableLots: true,
    showShopNpc: false,
    showBrokerNpc: false,
    blipRadiusCm: DEFAULT_BLIP_RADIUS_CM,
    houseIcon: BLIP_META_BY_CATEGORY.house.icon,
    shopIcon: BLIP_META_BY_CATEGORY.shop.icon,
});

function cleanString(value, maxLen = 120) {
    return String(value ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function slugify(value, maxLen = 40) {
    return cleanString(value, 80)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, maxLen);
}

function roundCoord(value) {
    return Math.round(value * 100) / 100;
}

function isNumericPosition(pos) {
    if (!pos || typeof pos !== 'object') return false;
    return (
        typeof pos.x === 'number' && Number.isFinite(pos.x) &&
        typeof pos.y === 'number' && Number.isFinite(pos.y) &&
        typeof pos.z === 'number' && Number.isFinite(pos.z)
    );
}

function hasVerifiedCoords(entry) {
    if (!entry || typeof entry !== 'object') return false;
    const status = entry.coordsStatus;
    if (status !== 'verified' && status !== 'captured') return false;
    return isNumericPosition(entry.position);
}

function buildPlayerHouseBlips(houses, { radiusCm = DEFAULT_BLIP_RADIUS_CM } = {}) {
    if (!Array.isArray(houses) || houses.length === 0) return [];
    const safeRadius = Number.isFinite(Number(radiusCm))
        ? Math.max(MIN_BLIP_RADIUS_CM, Math.min(MAX_BLIP_RADIUS_CM, Math.round(Number(radiusCm))))
        : DEFAULT_BLIP_RADIUS_CM;
    const out = [];
    const seen = new Set();

    for (const house of houses) {
        if (!house || typeof house !== 'object') continue;
        const hid = Math.trunc(Number(house.id ?? house.houseId ?? 0));
        if (!Number.isSafeInteger(hid) || hid <= 0) continue;

        const rawX = house.doorX ?? house.door_x ?? house.doorPos?.x;
        const rawY = house.doorY ?? house.door_y ?? house.doorPos?.y;
        const rawZ = house.doorZ ?? house.door_z ?? house.doorPos?.z;
        if (rawX === null || rawX === undefined || rawX === '') continue;
        if (rawY === null || rawY === undefined || rawY === '') continue;
        if (rawZ === null || rawZ === undefined || rawZ === '') continue;
        const x = Number(rawX);
        const y = Number(rawY);
        const z = Number(rawZ);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        if (Math.hypot(x, y, z) < 10) continue;

        const blipId = `${HOUSING_BLIP_PREFIX}player_house_${hid}`;
        if (seen.has(blipId)) continue;
        seen.add(blipId);

        const modeLabel = String(house.mode || '').toLowerCase() === 'buy' ? 'Proprietário' : 'Alugada';
        out.push({
            id: blipId,
            houseId: hid,
            ownerCharacterId: Math.trunc(Number(house.ownerCharacterId ?? house.owner_character_id ?? 0)) || null,
            label: cleanString(house.title || house.name || 'Minha Moradia', 64) || 'Minha Moradia',
            description: cleanString(`Sua moradia · ${modeLabel}`, 220),
            category: BLIP_META_BY_CATEGORY.ownerHouse.category,
            icon: BLIP_META_BY_CATEGORY.ownerHouse.icon,
            color: BLIP_META_BY_CATEGORY.ownerHouse.color,
            areaId: cleanString(house.doorAreaId ?? house.door_area_id ?? house.areaId ?? 'Overland', 80) || 'Overland',
            regionId: cleanString(house.doorRegionId ?? house.door_region_id ?? house.regionId ?? '', 128),
            villageId: cleanString(house.villageId ?? house.village_id ?? '', 64) || null,
            lotId: cleanString(house.lotId ?? house.lot_id ?? '', 64) || null,
            x: roundCoord(x),
            y: roundCoord(y),
            z: roundCoord(z),
            radiusCm: safeRadius,
            audience: 'owner',
            enabled: true,
            sourceType: 'housing',
        });
    }

    return out;
}

function toArray(value) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') return Object.values(value);
    return [];
}

function resolveMapSettings(rawConfig) {
    const cfg = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
    const mapCfg = cfg.map && typeof cfg.map === 'object' ? cfg.map : {};
    const rawRadius = Number(mapCfg.blipRadiusCm);
    const blipRadiusCm = Number.isFinite(rawRadius)
        ? Math.max(MIN_BLIP_RADIUS_CM, Math.min(MAX_BLIP_RADIUS_CM, Math.round(rawRadius)))
        : DEFAULT_BLIP_RADIUS_CM;

    const houseIcon = cleanString(mapCfg.houseIcon || '', 32) || BLIP_META_BY_CATEGORY.house.icon;
    const shopIcon = cleanString(mapCfg.shopIcon || '', 32) || BLIP_META_BY_CATEGORY.shop.icon;

    return {
        featureEnabled: cfg.featureToggles?.enabled !== false,
        enabled: mapCfg.enabled === true,
        showVillages: mapCfg.showVillages !== undefined ? mapCfg.showVillages !== false : DEFAULT_MAP_SETTINGS.showVillages,
        showAvailableLots: mapCfg.showAvailableLots !== undefined ? mapCfg.showAvailableLots !== false : DEFAULT_MAP_SETTINGS.showAvailableLots,
        showShopNpc: mapCfg.showShopNpc === true,
        showBrokerNpc: mapCfg.showBrokerNpc === true,
        blipRadiusCm,
        houseIcon,
        shopIcon,
    };
}

function readHubNpcs(villagesCatalog) {
    if (!villagesCatalog || typeof villagesCatalog !== 'object') return [];
    if (typeof villagesCatalog.getHub === 'function') {
        const hub = villagesCatalog.getHub();
        if (hub && Array.isArray(hub.npcs)) {
            return hub.npcs.map((npc) => ({
                areaId: hub.areaId || 'Overland',
                regionId: hub.regionId || '',
                ...npc,
            }));
        }
    }
    if (typeof villagesCatalog.getHubNpcs === 'function') return toArray(villagesCatalog.getHubNpcs());
    if (typeof villagesCatalog.listHubNpcs === 'function') return toArray(villagesCatalog.listHubNpcs());
    if (typeof villagesCatalog.getNpcs === 'function') return toArray(villagesCatalog.getNpcs());
    if (typeof villagesCatalog.listNpcs === 'function') return toArray(villagesCatalog.listNpcs());
    if (villagesCatalog.hubNpcs) return toArray(villagesCatalog.hubNpcs);
    if (villagesCatalog.hub?.npcs) return toArray(villagesCatalog.hub.npcs);
    if (villagesCatalog.npcs) return toArray(villagesCatalog.npcs);
    return [];
}

function readVillages(villagesCatalog) {
    if (!villagesCatalog || typeof villagesCatalog !== 'object') return [];
    if (typeof villagesCatalog.listVillages === 'function') return toArray(villagesCatalog.listVillages());
    if (typeof villagesCatalog.getVillages === 'function') return toArray(villagesCatalog.getVillages());
    if (villagesCatalog.villages) return toArray(villagesCatalog.villages);
    return [];
}

function readLots(villagesCatalog, villages) {
    if (villagesCatalog && typeof villagesCatalog === 'object') {
        if (typeof villagesCatalog.listLots === 'function') return toArray(villagesCatalog.listLots());
        if (typeof villagesCatalog.getLots === 'function') return toArray(villagesCatalog.getLots());
        if (villagesCatalog.lots) return toArray(villagesCatalog.lots);
    }
    const nested = [];
    for (const v of villages) {
        if (Array.isArray(v?.lots)) {
            for (const lot of v.lots) {
                if (lot && typeof lot === 'object') {
                    nested.push({ areaId: v.areaId, ...lot });
                }
            }
        }
    }
    return nested;
}

function isShopNpcEntry(npc) {
    const id = cleanString(npc?.id || '', 64).toLowerCase();
    const behavior = cleanString(npc?.behaviorId || '', 64).toLowerCase();
    const role = cleanString(npc?.role || npc?.type || '', 32).toLowerCase();
    return behavior === 'housing_shop' || id === 'housing_shop' || id.startsWith('housing_shop_') || role === 'shop';
}

function isBrokerNpcEntry(npc) {
    const id = cleanString(npc?.id || '', 64).toLowerCase();
    const behavior = cleanString(npc?.behaviorId || '', 64).toLowerCase();
    const role = cleanString(npc?.role || npc?.type || '', 32).toLowerCase();
    return behavior === 'housing_broker' || id === 'housing_broker' || id.startsWith('housing_broker_') || role === 'broker';
}

function createNormalizedBlip({ id, label, description, category, icon, color, areaId, position, radiusCm }) {
    const safeId = cleanString(id, 64);
    const fullId = safeId.startsWith(HOUSING_BLIP_PREFIX)
        ? safeId
        : `${HOUSING_BLIP_PREFIX}${slugify(safeId, 48)}`;

    return {
        id: fullId,
        label: cleanString(label || fullId, 64) || 'Moradia',
        description: cleanString(description || '', 220),
        category,
        icon,
        color,
        areaId: cleanString(areaId || 'Overland', 80) || 'Overland',
        x: roundCoord(position.x),
        y: roundCoord(position.y),
        z: roundCoord(position.z),
        radiusCm,
        audience: 'all',
        enabled: true,
        sourceType: 'housing',
    };
}

function createHousingMapBlips({ getConfig, villagesCatalog, getBlipsApi, events, logger } = {}) {
    let publishedIds = new Set();
    let lastBlips = [];
    let hasSynced = false;

    function buildBlipsList() {
        const rawConfig = typeof getConfig === 'function' ? getConfig() : null;
        const settings = resolveMapSettings(rawConfig);
        if (!settings.featureEnabled || !settings.enabled) {
            return [];
        }

        const out = [];
        const seenIds = new Set();
        const pushUnique = (blip) => {
            if (!blip || !blip.id || seenIds.has(blip.id)) return;
            seenIds.add(blip.id);
            out.push(blip);
        };

        // 1) Hub Hogsmeade NPCs
        const npcs = readHubNpcs(villagesCatalog);
        for (const npc of npcs) {
            if (!npc || npc.enabled === false) continue;
            if (!hasVerifiedCoords(npc)) continue;

            if (isShopNpcEntry(npc)) {
                if (!settings.showShopNpc) continue;
                const npcSlug = slugify(npc.id || 'housing_shop', 40) || 'housing_shop';
                pushUnique(createNormalizedBlip({
                    id: `${HOUSING_BLIP_PREFIX}npc_${npcSlug}`,
                    label: npc.label || 'Mercado de Mobílias · Hogsmeade',
                    description: npc.description || 'Loja oficial de mobílias e decoração em Hogsmeade.',
                    category: BLIP_META_BY_CATEGORY.shop.category,
                    icon: settings.shopIcon,
                    color: BLIP_META_BY_CATEGORY.shop.color,
                    areaId: npc.areaId || 'Overland',
                    position: npc.position,
                    radiusCm: settings.blipRadiusCm,
                }));
            } else if (isBrokerNpcEntry(npc)) {
                if (!settings.showBrokerNpc) continue;
                const npcSlug = slugify(npc.id || 'housing_broker', 40) || 'housing_broker';
                pushUnique(createNormalizedBlip({
                    id: `${HOUSING_BLIP_PREFIX}npc_${npcSlug}`,
                    label: npc.label || 'Corretor de Moradias · Hogsmeade',
                    description: npc.description || 'Compra, aluguel e gestão de moradias.',
                    category: BLIP_META_BY_CATEGORY.house.category,
                    icon: settings.houseIcon,
                    color: BLIP_META_BY_CATEGORY.house.color,
                    areaId: npc.areaId || 'Overland',
                    position: npc.position,
                    radiusCm: settings.blipRadiusCm,
                }));
            }
        }

        // 2) Vilas confirmadas
        const villages = readVillages(villagesCatalog);
        if (settings.showVillages) {
            for (const village of villages) {
                if (!village || village.enabled === false) continue;
                if (!hasVerifiedCoords(village)) continue;
                const vSlug = slugify(village.id || village.label || village.name, 40);
                if (!vSlug) continue;
                pushUnique(createNormalizedBlip({
                    id: `${HOUSING_BLIP_PREFIX}village_${vSlug}`,
                    label: village.label || village.name || village.id,
                    description: village.description || (village.regionId ? `Vila residencial · ${village.regionId}` : 'Vila residencial confirmada.'),
                    category: BLIP_META_BY_CATEGORY.house.category,
                    icon: settings.houseIcon,
                    color: BLIP_META_BY_CATEGORY.house.color,
                    areaId: village.areaId || 'Overland',
                    position: village.position,
                    radiusCm: settings.blipRadiusCm,
                }));
            }
        }

        // 3) Lotes confirmados
        if (settings.showAvailableLots) {
            const lots = readLots(villagesCatalog, villages);
            for (const lot of lots) {
                if (!lot || lot.enabled === false || lot.available === false) continue;
                const status = cleanString(lot.status || '', 32).toLowerCase();
                if (status === 'sold' || status === 'unavailable' || status === 'disabled') continue;
                if (!hasVerifiedCoords(lot)) continue;
                const lSlug = slugify(lot.id || lot.label || lot.name, 40);
                if (!lSlug) continue;
                pushUnique(createNormalizedBlip({
                    id: `${HOUSING_BLIP_PREFIX}lot_${lSlug}`,
                    label: lot.label || lot.name || lot.id,
                    description: lot.description || (lot.tierId ? `Lote disponível · ${lot.tierId}` : 'Lote residencial disponível.'),
                    category: BLIP_META_BY_CATEGORY.house.category,
                    icon: settings.houseIcon,
                    color: BLIP_META_BY_CATEGORY.house.color,
                    areaId: lot.areaId || 'Overland',
                    position: lot.position,
                    radiusCm: settings.blipRadiusCm,
                }));
            }
        }

        return out;
    }

    function getBlips() {
        const list = hasSynced ? lastBlips : buildBlipsList();
        return list.map((b) => ({ ...b }));
    }

    async function syncAll() {
        const nextBlips = buildBlipsList();
        const nextIds = new Set(nextBlips.map((b) => b.id));
        const blipsApi = typeof getBlipsApi === 'function' ? getBlipsApi() : null;
        const staleSet = new Set();

        for (const oldId of publishedIds) {
            if (oldId.startsWith(HOUSING_BLIP_PREFIX) && !nextIds.has(oldId)) {
                staleSet.add(oldId);
            }
        }

        if (typeof blipsApi?.markers?.list === 'function') {
            try {
                const existing = await blipsApi.markers.list();
                if (Array.isArray(existing)) {
                    for (const m of existing) {
                        const mid = typeof m === 'string' ? m : cleanString(m?.id || '', 64);
                        if (mid.startsWith(HOUSING_BLIP_PREFIX) && !nextIds.has(mid)) {
                            staleSet.add(mid);
                        }
                    }
                }
            } catch (err) {
                logger?.warn?.(`[viccs-housing] Falha ao listar blips existentes: ${err?.message || String(err)}`);
            }
        }

        const staleIds = Array.from(staleSet);
        const canRemove = typeof blipsApi?.markers?.remove === 'function';
        const canUpsert = typeof blipsApi?.markers?.upsert === 'function';

        if (canRemove) {
            for (const oldId of staleIds) {
                try {
                    await blipsApi.markers.remove(oldId);
                } catch (err) {
                    logger?.warn?.(`[viccs-housing] Falha ao remover blip ${oldId}: ${err?.message || String(err)}`);
                }
            }
        }

        if (canUpsert) {
            for (const blip of nextBlips) {
                try {
                    await blipsApi.markers.upsert({
                        resource: 'viccs-housing',
                        id: blip.id,
                        kind: 'marker',
                        position: { x: blip.x, y: blip.y, z: blip.z },
                        areaId: blip.areaId || 'Overland',
                        virtualWorld: 0,
                        label: blip.label,
                        icon: 'UI_T_MiniMap_Waypoint',
                        showOnHud: true,
                        showDistance: true,
                        ttl: 0,
                        audience: 'all',
                    });
                } catch (err) {
                    logger?.warn?.(`[viccs-housing] Falha ao sincronizar blip ${blip.id}: ${err?.message || String(err)}`);
                }
            }
        }

        publishedIds = nextIds;
        lastBlips = nextBlips.map((b) => ({ ...b }));
        hasSynced = true;

        if ((nextBlips.length > 0 || staleIds.length > 0) && typeof events?.emit === 'function') {
            try {
                events.emit('viccs:map:housingBlipsUpdated', {
                    blips: nextBlips.map((b) => ({ ...b })),
                });
            } catch (err) {
                logger?.warn?.(`[viccs-housing] Falha ao emitir viccs:map:housingBlipsUpdated: ${err?.message || String(err)}`);
            }
        }

        return {
            ok: true,
            count: nextBlips.length,
            removed: staleIds.length,
            nativeSynced: canUpsert,
            blips: nextBlips.map((b) => ({ ...b })),
        };
    }

    return {
        buildBlipsList,
        buildPlayerHouseBlips,
        getBlips,
        syncAll,
        HOUSING_BLIP_PREFIX,
        BLIP_META_BY_CATEGORY,
    };
}

module.exports = {
    HOUSING_BLIP_PREFIX,
    BLIP_META_BY_CATEGORY,
    DEFAULT_MAP_SETTINGS,
    hasVerifiedCoords,
    buildPlayerHouseBlips,
    createHousingMapBlips,
};
