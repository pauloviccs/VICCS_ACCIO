// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Cadeia Mineração -> Forja (Life Skill v1 / Frente C)
// Arquivo: server/resources/viccs-lifeskills/server/chains/mining-blacksmithing.js
// Descrição: Provedor declarativo da cadeia Mineração -> Forja,
//            expondo estações, nós de coleta, receitas, itens e
//            regra de elegibilidade para reparo em estação.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DATA_PATH = path.resolve(__dirname, '../../config/chains/mining-blacksmithing.json');
const NON_DESTRUCTIBLE_RARITIES = new Set(['rare', 'arcane', 'legendary']);

const rawData = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

function deepClone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function deepFreeze(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    Object.freeze(obj);
    for (const val of Object.values(obj)) {
        if (val && typeof val === 'object' && !Object.isFrozen(val)) {
            deepFreeze(val);
        }
    }
    return obj;
}

const MINING_FORGE_DATA = deepFreeze(deepClone(rawData));

const ITEMS_BY_ID = new Map();
for (const item of MINING_FORGE_DATA.items) {
    ITEMS_BY_ID.set(item.id, item);
}
for (const tool of MINING_FORGE_DATA.tools) {
    if (!ITEMS_BY_ID.has(tool.id)) {
        ITEMS_BY_ID.set(tool.id, tool);
    }
}

const STATIONS_BY_ID = new Map(MINING_FORGE_DATA.stations.map((s) => [s.id, s]));

function getStations(filter = {}) {
    const opts = filter && typeof filter === 'object' ? filter : {};
    const list = MINING_FORGE_DATA.stations.filter((station) => {
        if (opts.location && station.location !== opts.location) return false;
        if (opts.skillId && station.skillId !== opts.skillId) return false;
        if (opts.action && station.action !== opts.action) return false;
        if (opts.supportsRepair !== undefined && Boolean(station.supportsRepair) !== Boolean(opts.supportsRepair)) {
            return false;
        }
        if (Number.isInteger(opts.tier)) {
            if (opts.tier < station.tierMin || opts.tier > station.tierMax) return false;
        }
        return true;
    });
    return deepClone(list);
}

function getNodes(filter = {}) {
    const opts = filter && typeof filter === 'object' ? filter : {};
    const list = MINING_FORGE_DATA.nodes.filter((node) => {
        if (opts.skillId && node.skillId !== opts.skillId) return false;
        if (opts.location && node.location !== opts.location) return false;
        if (opts.requiredTool && node.requiredTool !== opts.requiredTool) return false;
        if (Number.isInteger(opts.tier) && node.tier !== opts.tier) return false;
        return true;
    });
    return deepClone(list);
}

function getRecipes(filter = {}) {
    const opts = filter && typeof filter === 'object' ? filter : {};
    const list = MINING_FORGE_DATA.recipes.filter((recipe) => {
        if (opts.skillId && recipe.skillId !== opts.skillId) return false;
        if (opts.action && recipe.action !== opts.action) return false;
        if (Number.isInteger(opts.tier) && recipe.tier !== opts.tier) return false;
        if (opts.stationId) {
            const ids = Array.isArray(recipe.stationIds) ? recipe.stationIds : [recipe.stationId];
            if (!ids.includes(opts.stationId)) return false;
        }
        if (opts.outputItemId) {
            const outputs = Array.isArray(recipe.outputs) ? recipe.outputs : [];
            if (!outputs.some((o) => o.itemId === opts.outputItemId)) return false;
        }
        return true;
    });
    return deepClone(list);
}

function getItems(filter = {}) {
    const opts = filter && typeof filter === 'object' ? filter : {};
    const includeTools = opts.includeTools !== false;

    const merged = [];
    const seen = new Set();

    for (const item of MINING_FORGE_DATA.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
    }
    if (includeTools) {
        for (const tool of MINING_FORGE_DATA.tools) {
            if (seen.has(tool.id)) continue;
            seen.add(tool.id);
            merged.push(tool);
        }
    }

    const list = merged.filter((item) => {
        if (opts.stage && item.stage !== opts.stage) return false;
        if (opts.kind && item.kind !== opts.kind) return false;
        if (opts.rarity && item.rarity !== opts.rarity) return false;
        if (opts.category && item.category !== opts.category) return false;
        if (Number.isInteger(opts.tier) && item.tier !== opts.tier) return false;
        return true;
    });
    return deepClone(list);
}

function canRepairAtStation(stationId, itemOrTool = null) {
    const id = typeof stationId === 'string' ? stationId.trim() : '';
    const station = STATIONS_BY_ID.get(id);
    if (!station) {
        return { ok: false, reason: 'station_not_found', crystalAllowed: false };
    }

    const allowsRepair = station.supportsRepair === true || station.action === 'repair';
    if (!allowsRepair) {
        return {
            ok: false,
            reason: 'station_does_not_support_repair',
            stationId: station.id,
            crystalAllowed: false,
        };
    }

    if (itemOrTool === null || itemOrTool === undefined) {
        return {
            ok: true,
            reason: 'ok',
            stationId: station.id,
            location: station.location,
            feeGalleons: station.feeGalleons,
            tierMin: station.tierMin,
            tierMax: station.tierMax,
            requiresMaterial: station.repairRequiresMaterial !== false,
            interactionKey: station.interactionKey,
            crystalAllowed: false,
        };
    }

    let itemDef = null;
    if (typeof itemOrTool === 'string') {
        itemDef = ITEMS_BY_ID.get(itemOrTool.trim()) || null;
        if (!itemDef) {
            return {
                ok: false,
                reason: 'item_not_found',
                stationId: station.id,
                crystalAllowed: false,
            };
        }
    } else if (itemOrTool && typeof itemOrTool === 'object') {
        const refId = String(itemOrTool.id || itemOrTool.itemId || '').trim();
        const catalogDef = refId ? ITEMS_BY_ID.get(refId) : null;
        itemDef = catalogDef ? { ...catalogDef, ...itemOrTool } : itemOrTool;
    } else {
        return {
            ok: false,
            reason: 'invalid_item',
            stationId: station.id,
            crystalAllowed: false,
        };
    }

    if (itemDef.crystalAllowed === true) {
        return {
            ok: false,
            reason: 'crystal_forbidden',
            stationId: station.id,
            crystalAllowed: false,
        };
    }

    const kind = String(itemDef.kind || '').trim().toLowerCase();
    const equipSlot = String(itemDef.equipSlot || '').trim().toLowerCase();
    const hasDurability = Number.isInteger(itemDef.durabilityMax) && itemDef.durabilityMax > 0;
    const isRepairable = kind === 'tool' || equipSlot === 'tool' || hasDurability;

    if (!isRepairable) {
        return {
            ok: false,
            reason: 'item_not_repairable',
            stationId: station.id,
            itemId: itemDef.id || itemDef.itemId || null,
            crystalAllowed: false,
        };
    }

    const tier = Number.isInteger(itemDef.tier) ? itemDef.tier : 1;
    if (tier < station.tierMin || tier > station.tierMax) {
        return {
            ok: false,
            reason: 'tier_out_of_range',
            stationId: station.id,
            itemId: itemDef.id || itemDef.itemId || null,
            tier,
            tierMin: station.tierMin,
            tierMax: station.tierMax,
            crystalAllowed: false,
        };
    }

    const repairMaterial = typeof itemDef.repairMaterial === 'string' && itemDef.repairMaterial.trim()
        ? itemDef.repairMaterial.trim()
        : null;
    if (station.repairRequiresMaterial !== false && !repairMaterial) {
        return {
            ok: false,
            reason: 'missing_repair_material',
            stationId: station.id,
            itemId: itemDef.id || itemDef.itemId || null,
            crystalAllowed: false,
        };
    }

    const rarity = String(itemDef.rarity || 'common').trim().toLowerCase();
    const neverBreak = Boolean(itemDef.neverBreak === true || NON_DESTRUCTIBLE_RARITIES.has(rarity));

    return {
        ok: true,
        reason: 'ok',
        stationId: station.id,
        itemId: itemDef.id || itemDef.itemId || null,
        tier,
        rarity,
        neverBreak,
        feeGalleons: station.feeGalleons,
        repairMaterial,
        requiresMaterial: station.repairRequiresMaterial !== false,
        interactionKey: station.interactionKey,
        crystalAllowed: false,
    };
}

module.exports = {
    MINING_FORGE_DATA,
    getStations,
    getNodes,
    getRecipes,
    getItems,
    canRepairAtStation,
};
