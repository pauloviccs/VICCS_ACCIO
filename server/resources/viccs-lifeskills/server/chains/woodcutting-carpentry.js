// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Life Skills: Cadeia Woodcutting → Marcenaria
// Arquivo: server/resources/viccs-lifeskills/server/chains/woodcutting-carpentry.js
// Descrição: Exporta dados declarativos da cadeia de madeira/marcenaria
//            e o contrato seguro de colocação de mobiliário Housing
//            via viccs-builder / WorldObject com sidecar MySQL
//            (`viccs_lifeskill_furniture`) e rollback garantido.
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('node:crypto');
const rawData = require('../../config/chains/woodcutting-carpentry.json');

const WOOD_CARPENTRY_DATA = Object.freeze(rawData);

function clone(value) {
    return structuredClone(value);
}

function toFiniteNumber(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function normalizePosition(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = toFiniteNumber(raw.x);
    const y = toFiniteNumber(raw.y);
    const z = toFiniteNumber(raw.z);
    if (x === null || y === null || z === null) return null;
    return { x, y, z };
}

function normalizeRotation(raw) {
    if (!raw || typeof raw !== 'object') return { pitch: 0, yaw: 0, roll: 0 };
    return {
        pitch: toFiniteNumber(raw.pitch) ?? 0,
        yaw: toFiniteNumber(raw.yaw) ?? 0,
        roll: toFiniteNumber(raw.roll) ?? 0,
    };
}

function getStations(filter = {}) {
    const f = filter && typeof filter === 'object' ? filter : {};
    return WOOD_CARPENTRY_DATA.stations
        .filter((s) => {
            if (f.skill && s.skill !== f.skill) return false;
            if (f.area && s.area !== f.area) return false;
            if (f.subtype && s.subtype !== f.subtype) return false;
            if (f.tier !== undefined && (Number(f.tier) < s.minTier || Number(f.tier) > s.maxTier)) return false;
            return true;
        })
        .map(clone);
}

function getNodes(filter = {}) {
    const f = filter && typeof filter === 'object' ? filter : {};
    return WOOD_CARPENTRY_DATA.nodes
        .map((n) => {
            const copy = clone(n);
            copy.skillId = copy.skillId || copy.skill || 'woodcutting';
            return copy;
        })
        .filter((n) => {
            if (f.skill && n.skill !== f.skill && n.skillId !== f.skill) return false;
            if (f.skillId && n.skillId !== f.skillId && n.skill !== f.skillId) return false;
            if (f.area && n.area !== f.area) return false;
            if (f.tier !== undefined && n.tier !== Number(f.tier)) return false;
            return true;
        });
}

function getRecipes(filter = {}) {
    const f = filter && typeof filter === 'object' ? filter : {};
    return WOOD_CARPENTRY_DATA.recipes
        .filter((r) => {
            if (f.skill && r.skill !== f.skill) return false;
            if (f.action && r.action !== f.action) return false;
            if (f.stationId && r.stationId !== f.stationId) return false;
            if (f.tier !== undefined && r.tier !== Number(f.tier)) return false;
            return true;
        })
        .map(clone);
}

function getItems(options = {}) {
    const opt = options && typeof options === 'object' ? options : {};
    const includeTools = opt.includeTools !== false;
    const pool = includeTools
        ? [...WOOD_CARPENTRY_DATA.tools, ...WOOD_CARPENTRY_DATA.items]
        : [...WOOD_CARPENTRY_DATA.items];

    return pool
        .filter((it) => {
            if (opt.stage && it.stage !== opt.stage) return false;
            if (opt.kind && it.kind !== opt.kind) return false;
            if (opt.tier !== undefined && it.tier !== Number(opt.tier)) return false;
            if (opt.furnitureOnly && !it.housingPropModel) return false;
            return true;
        })
        .map(clone);
}

function findItemById(itemId) {
    const id = String(itemId || '').trim();
    if (!id) return null;
    return WOOD_CARPENTRY_DATA.items.find((it) => it.id === id)
        || WOOD_CARPENTRY_DATA.tools.find((it) => it.id === id)
        || null;
}

async function countInventoryItem(invApi, player, itemId) {
    if (!invApi) return null;
    try {
        if (invApi.inventory && typeof invApi.inventory.count === 'function') {
            return Number(await invApi.inventory.count(player, itemId)) || 0;
        }
        if (typeof invApi.count === 'function') {
            return Number(await invApi.count(player, itemId)) || 0;
        }
        if (invApi.inventory && typeof invApi.inventory.get === 'function') {
            const view = await invApi.inventory.get(player);
            const list = Array.isArray(view) ? view : (Array.isArray(view?.items) ? view.items : []);
            let total = 0;
            for (const row of list) {
                const rowId = row?.itemId || row?.item || row?.name || row?.id;
                if (rowId === itemId) total += Number(row?.amount ?? row?.qty ?? row?.count ?? 1) || 0;
            }
            return total;
        }
        if (typeof invApi.hasItem === 'function') {
            return (await invApi.hasItem(player, itemId, 1)) ? 1 : 0;
        }
    } catch (_) {
        return null;
    }
    return null;
}

async function removeInventoryItem(invApi, player, itemId, amount = 1) {
    if (!invApi) return false;
    if (invApi.inventory && typeof invApi.inventory.remove === 'function') {
        const res = await invApi.inventory.remove(player, itemId, amount);
        return res === true || Number(res) >= amount || (res && res.ok === true);
    }
    if (typeof invApi.removeItem === 'function') {
        const res = await invApi.removeItem(player, itemId, amount);
        return res === true || Number(res) >= amount || (res && res.ok === true);
    }
    if (typeof invApi.remove === 'function') {
        const res = await invApi.remove(player, itemId, amount);
        return res === true || Number(res) >= amount || (res && res.ok === true);
    }
    return false;
}

async function restoreInventoryItem(invApi, player, itemId, amount = 1, logger = null) {
    if (!invApi) return false;
    try {
        if (invApi.inventory && typeof invApi.inventory.add === 'function') {
            const res = await invApi.inventory.add(player, itemId, amount);
            return res !== false && res !== 0 && (!res || res.ok !== false);
        }
        if (typeof invApi.addItem === 'function') {
            const res = await invApi.addItem(player, itemId, amount);
            return res !== false && res !== 0 && (!res || res.ok !== false);
        }
        if (typeof invApi.add === 'function') {
            const res = await invApi.add(player, itemId, amount);
            return res !== false && res !== 0 && (!res || res.ok !== false);
        }
    } catch (err) {
        logger?.error?.(`[viccs-lifeskills] Falha ao devolver ${amount}x ${itemId} no rollback: ${err?.message || String(err)}`);
    }
    return false;
}

function makePropId(characterId, itemId) {
    const cleanChar = String(characterId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'c';
    const cleanItem = String(itemId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'item';
    const nonce = crypto.randomBytes(3).toString('hex');
    return `ls_furn_${cleanChar}_${cleanItem}_${Date.now().toString(36)}_${nonce}`;
}

async function cleanupSpawnedProp({ builderApi, worldHandle, propId, actorName, player, logger }) {
    try {
        if (builderApi && typeof builderApi.removeProp === 'function' && propId) {
            await builderApi.removeProp(player, propId, actorName);
            return true;
        }
        if (builderApi && typeof builderApi.deleteProp === 'function' && propId) {
            await builderApi.deleteProp(propId, actorName);
            return true;
        }
        if (worldHandle && typeof worldHandle.destroy === 'function') {
            worldHandle.destroy();
            return true;
        }
    } catch (err) {
        logger?.warn?.(`[viccs-lifeskills] Falha ao limpar prop '${propId}' no rollback: ${err?.message || String(err)}`);
    }
    return false;
}

/**
 * Coloca um item de mobiliário fabricado na Marcenaria no mundo do jogo
 * (via `builderApi` ou `worldObjectApi`) e grava o vínculo
 * `character_id -> prop_id` na tabela sidecar `viccs_lifeskill_furniture`
 * (`database.recordFurniture(...)`), sem alterar `viccs-builder`.
 * Executa rollback completo (remove prop + devolve item ao inventário)
 * em qualquer falha de spawn ou persistência.
 */
async function placeCraftedFurniture({
    player = null,
    characterId = null,
    itemId = '',
    position = null,
    rotation = null,
    mapId = 'Overland',
    virtualWorld = 0,
    scale = 1,
    invApi = null,
    builderApi = null,
    worldObjectApi = null,
    database = null,
    events = null,
    furniturePlaceXp = 12,
    logger = null,
} = {}) {
    const itemDef = findItemById(itemId);
    if (!itemDef || !itemDef.housingPropModel) {
        return {
            ok: false,
            error: 'not_furniture_item',
            message: `O item '${itemId}' não é um mobiliário posicionável da Marcenaria.`,
        };
    }

    const resolvedCharId = characterId ?? player?.characterId ?? player?.charId ?? null;
    if (resolvedCharId === null || resolvedCharId === undefined || String(resolvedCharId).trim() === '') {
        return {
            ok: false,
            error: 'missing_character_id',
            message: 'Identificador de personagem obrigatório para posicionar mobiliário.',
        };
    }

    const normPos = normalizePosition(position);
    if (!normPos) {
        return {
            ok: false,
            error: 'invalid_position',
            message: 'Posição inválida para posicionar mobiliário.',
        };
    }
    const normRot = normalizeRotation(rotation);
    const normMap = String(mapId || 'Overland').trim() || 'Overland';
    const normVw = Math.max(0, Math.trunc(toFiniteNumber(virtualWorld) ?? 0));
    const normScale = Math.max(0.1, Math.min(5, toFiniteNumber(scale) ?? 1));

    if (!invApi) {
        return {
            ok: false,
            error: 'inventory_api_unavailable',
            message: 'API de inventário indisponível.',
        };
    }

    const canUseBuilder = Boolean(
        builderApi
        && (typeof builderApi.placeProp === 'function' || typeof builderApi.createProp === 'function'),
    );
    const canUseWorldObj = Boolean(worldObjectApi && typeof worldObjectApi.create === 'function');
    if (!canUseBuilder && !canUseWorldObj) {
        return {
            ok: false,
            error: 'spawn_api_unavailable',
            message: 'Nem builderApi nem worldObjectApi estão disponíveis para spawnar mobiliário.',
        };
    }

    const saveFurniture = database && (typeof database.insertFurniture === 'function'
        ? database.insertFurniture.bind(database)
        : (typeof database.recordFurniture === 'function' ? database.recordFurniture.bind(database) : null));
    if (!saveFurniture) {
        return {
            ok: false,
            error: 'database_unavailable',
            message: 'database.insertFurniture indisponível para registrar o mobiliário.',
        };
    }

    const available = await countInventoryItem(invApi, player, itemDef.id);
    if (available === null || available < 1) {
        return {
            ok: false,
            error: 'item_not_in_inventory',
            message: `Você não possui '${itemDef.label}' no inventário.`,
        };
    }

    const removed = await removeInventoryItem(invApi, player, itemDef.id, 1);
    if (!removed) {
        return {
            ok: false,
            error: 'inventory_remove_failed',
            message: `Não foi possível consumir '${itemDef.label}' do inventário.`,
        };
    }

    const actorName = String(player?.name || player?.actorName || `char:${resolvedCharId}`);
    let spawnedPropId = makePropId(resolvedCharId, itemDef.id);
    let spawnedProp = null;
    let worldHandle = null;

    const propInput = {
        propId: spawnedPropId,
        catalogId: itemDef.housingCatalogId || null,
        label: itemDef.label,
        model: itemDef.housingPropModel,
        map: normMap,
        virtualWorld: normVw,
        position: normPos,
        rotation: normRot,
        scale: { x: normScale, y: normScale, z: normScale },
        collision: true,
        metadata: {
            source: 'viccs-lifeskills',
            chainId: WOOD_CARPENTRY_DATA.chainId,
            ownerCharacterId: resolvedCharId,
            itemId: itemDef.id,
        },
    };

    try {
        if (canUseBuilder) {
            const placeFn = typeof builderApi.placeProp === 'function'
                ? builderApi.placeProp.bind(builderApi)
                : builderApi.createProp.bind(builderApi);
            const res = await placeFn(player, propInput, actorName);
            if (!res || res.ok === false || res.spawned === false) {
                throw new Error(res?.error || 'Falha ao spawnar prop via viccs-builder.');
            }
            spawnedProp = res.prop || res;
            spawnedPropId = String(spawnedProp?.propId || res?.propId || spawnedPropId);
        } else {
            const opts = {
                x: normPos.x,
                y: normPos.y,
                z: normPos.z,
                pitch: normRot.pitch,
                yaw: normRot.yaw,
                roll: normRot.roll,
                scale: normScale,
                collision: true,
                streamRange: 45000,
            };
            if (normVw > 0 || normMap.toLowerCase() !== 'overland') {
                opts.virtualWorld = normVw;
                opts.map = normMap;
            }
            worldHandle = worldObjectApi.create(spawnedPropId, itemDef.housingPropModel, opts);
            if (!worldHandle) {
                throw new Error('worldObjectApi.create retornou handle vazio.');
            }
            spawnedProp = {
                propId: spawnedPropId,
                model: itemDef.housingPropModel,
                map: normMap,
                virtualWorld: normVw,
                position: normPos,
                rotation: normRot,
                scale: { x: normScale, y: normScale, z: normScale },
                entityId: worldHandle.id ?? null,
            };
        }
    } catch (err) {
        const inventoryRestored = await restoreInventoryItem(invApi, player, itemDef.id, 1, logger);
        logger?.warn?.(`[viccs-lifeskills] Spawn falhou para '${itemDef.id}' (char ${resolvedCharId}), rollback=${inventoryRestored}: ${err?.message || String(err)}`);
        return {
            ok: false,
            error: 'spawn_failed',
            rolledBack: true,
            inventoryRestored,
            cause: err?.message || String(err),
        };
    }

    let furnitureRecord = null;
    try {
        const dbRes = await saveFurniture({
            character_id: resolvedCharId,
            characterId: resolvedCharId,
            item_id: itemDef.id,
            itemId: itemDef.id,
            prop_id: spawnedPropId,
            propId: spawnedPropId,
            map_id: normMap,
            mapId: normMap,
            position: normPos,
            rotation: normRot,
            model: itemDef.housingPropModel,
            catalogId: itemDef.housingCatalogId || null,
        });
        if (dbRes && typeof dbRes === 'object' && dbRes.ok === false) {
            throw new Error(dbRes.error || 'recordFurniture retornou ok: false.');
        }
        furnitureRecord = dbRes || {
            characterId: resolvedCharId,
            itemId: itemDef.id,
            propId: spawnedPropId,
            mapId: normMap,
            position: normPos,
        };
    } catch (err) {
        const propCleaned = await cleanupSpawnedProp({
            builderApi: canUseBuilder ? builderApi : null,
            worldHandle,
            propId: spawnedPropId,
            actorName,
            player,
            logger,
        });
        const inventoryRestored = await restoreInventoryItem(invApi, player, itemDef.id, 1, logger);
        logger?.warn?.(`[viccs-lifeskills] recordFurniture falhou para prop '${spawnedPropId}' (char ${resolvedCharId}), propCleaned=${propCleaned}, inventoryRestored=${inventoryRestored}: ${err?.message || String(err)}`);
        return {
            ok: false,
            error: 'db_record_failed',
            rolledBack: true,
            propCleaned,
            inventoryRestored,
            cause: err?.message || String(err),
        };
    }

    const placedXp = Math.max(0, Math.trunc(Number(furniturePlaceXp) || 0));
    const eventRef = `ls:furn:${resolvedCharId}:${spawnedPropId}`;
    if (events && typeof events.emit === 'function') {
        try {
            events.emit('viccs:lifeskill:furniturePlaced', {
                ref: eventRef,
                characterId: resolvedCharId,
                itemId: itemDef.id,
                propId: spawnedPropId,
                mapId: normMap,
                position: normPos,
                xp: placedXp,
                player,
            });
        } catch (err) {
            logger?.warn?.(`[viccs-lifeskills] Falha ao emitir viccs:lifeskill:furniturePlaced: ${err?.message || String(err)}`);
        }
    }

    return {
        ok: true,
        ref: eventRef,
        characterId: resolvedCharId,
        itemId: itemDef.id,
        propId: spawnedPropId,
        catalogId: itemDef.housingCatalogId || null,
        model: itemDef.housingPropModel,
        mapId: normMap,
        position: normPos,
        rotation: normRot,
        xp: placedXp,
        prop: spawnedProp,
        furnitureRecord,
    };
}

module.exports = {
    WOOD_CARPENTRY_DATA,
    getStations,
    getNodes,
    getRecipes,
    getItems,
    placeCraftedFurniture,
};
