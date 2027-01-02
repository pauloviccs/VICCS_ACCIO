// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Life Skill v1 (Herbologia/Poções, Mineração/Forja, Woodcutting/Marcenaria)
// Arquivo: server/main.js
// Prioridade: 32 (após viccs-core 20, viccs-items 21, viccs-ui 25)
// Exports: skills, stations, recipes, potions, furniture, status
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const { createLifeSkillsDatabase } = require('./database');
const { createLifeSkillService } = require('./service');
const { createProceduralNodeRegistry } = require('./procedural-nodes');
const { resolveRitualSpec } = require('./gather-ritual');
const {
    formatSkillLabelPt,
    formatToolLabelPt,
    computeGatherManaCost,
} = require('./scale');
const {
    computeWiggenweldBonus,
    resolvePotionEffect,
    getStations: getHerbStations,
    getNodes: getHerbNodes,
    getRecipes: getHerbRecipes,
} = require('./chains/herbology-potions');
const {
    getStations: getMineStations,
    getNodes: getMineNodes,
    getRecipes: getMineRecipes,
    canRepairAtStation,
} = require('./chains/mining-blacksmithing');
const {
    getStations: getWoodStations,
    getNodes: getWoodNodes,
    getRecipes: getWoodRecipes,
    placeCraftedFurniture,
} = require('./chains/woodcutting-carpentry');

const RESOURCE_NAME = 'viccs-lifeskills';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Inventory = Imports.get('hmp-inventory');
const ViccsCore = Imports.get('viccs-core');
const ViccsItems = Imports.get('viccs-items');
const ViccsUi = Imports.get('viccs-ui');
const logger = Hmp.logger.create(RESOURCE_NAME);

let ready = false;
let lastError = '';
let config;

try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (err) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${err instanceof Error ? err.message : String(err)}`);
    config = defaultConfig;
}

function getOptApi(name) {
    try {
        return ViccsCore?.safeImport ? ViccsCore.safeImport(name) : Imports.get(name);
    } catch (_) {
        return null;
    }
}

const allStations = [
    ...getHerbStations(),
    ...getMineStations(),
    ...getWoodStations(),
];
const allNodes = [
    ...getHerbNodes(),
    ...getMineNodes(),
    ...getWoodNodes(),
];
const allRecipes = [
    ...getHerbRecipes(),
    ...getMineRecipes(),
    ...getWoodRecipes(),
];

const database = createLifeSkillsDatabase({ mysql: MySQL, logger });

const service = createLifeSkillService({
    database,
    getCoreApi: () => getOptApi('hmp-core'),
    getCatalogApi: () => ViccsItems?.catalog || getOptApi('viccs-items')?.catalog || null,
    getInventoryApi: () => Inventory || getOptApi('hmp-inventory') || null,
    getEconomyApi: () => getOptApi('viccs-economy'),
    getCharactersApi: () => getOptApi('viccs-characters'),
    getClassesApi: () => getOptApi('viccs-classes'),
    getToolsApi: () => ViccsItems?.tools || getOptApi('viccs-items')?.tools || null,
    getBlipsApi: () => getOptApi('hmp-blips'),
    getTalentsApi: () => getOptApi('viccs-talents'),
    getXpApi: () => ViccsCore?.xp || getOptApi('viccs-core')?.xp || null,
    events: Events,
    logger,
    config,
});

service.registerStations(allStations);

const stationsById = new Map(allStations.map((s) => [s.id, s]));
const nodesById = new Map(allNodes.map((n) => [n.id, n]));
const recipesById = new Map(allRecipes.map((r) => [r.id, r]));

function getPlayerPosition(player) {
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

const proceduralNodes = createProceduralNodeRegistry({
    getWorldNodes: () => ViccsItems?.worldNodes || getOptApi('viccs-items')?.worldNodes || null,
    getPlayerPosition,
    events: Events,
    logger,
    ...(config.gather?.respawnSec !== undefined ? { respawnSec: config.gather.respawnSec } : {}),
    ...(config.gather?.interactRadiusCm !== undefined ? { radiusCm: config.gather.interactRadiusCm, promptDistanceCm: config.gather.interactRadiusCm } : {}),
    ...(config.gather?.progressMsBase !== undefined ? { progressMs: config.gather.progressMsBase } : {}),
});

function getPotionBonus(player, itemId, metadata = {}) {
    return computeWiggenweldBonus({ itemId, ...(metadata && typeof metadata === 'object' ? metadata : {}) });
}

function registerBookPage() {
    if (typeof ViccsUi?.book?.registerPageProvider !== 'function') return false;
    ViccsUi.book.registerPageProvider({
        id: 'lifeskills',
        resource: RESOURCE_NAME,
        title: 'Ofícios & Artesanato',
        eyebrow: 'OFÍCIOS & ARTESANATO • ACCIO',
        order: 32,
        hubDestination: {
            id: 'lifeskills',
            label: 'Ofícios & Artesanato',
            description: 'Cadeias de coleta, produção e especialização',
            icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_HerbologyStationClassroom.png',
            group: 'progression',
            order: 52,
            action: { type: 'page', target: 'lifeskills' },
        },
        resolve: async (player) => {
            const payload = await service.buildBookPayload(player);
            return {
                id: 'lifeskills',
                providerId: `${RESOURCE_NAME}:lifeskills`,
                title: 'Ofícios & Artesanato',
                eyebrow: 'OFÍCIOS & ARTESANATO • ACCIO',
                status: 'Fonte única de nível · 3 cadeias completas · Cristais proibidos',
                lifeskillsView: payload,
            };
        },
        onAction: async (player, actionPayload) => {
            const actionId = String(actionPayload?.actionId || actionPayload?.action || '').trim();
            const data = actionPayload?.payload || actionPayload || {};
            if (actionId === 'specialize' && data.skillId) {
                return service.activateSpecialization(player, data.skillId);
            }
            if (actionId === 'toggle-specialization' && data.skillId) {
                if (data.enable === false) {
                    return service.respecSpecialization(player, data.skillId, null);
                }
                return service.activateSpecialization(player, data.skillId);
            }
            if (actionId === 'respec' && data.fromSkillId) {
                return service.respecSpecialization(player, data.fromSkillId, data.toSkillId || null);
            }
            if (actionId === 'swap-specialization' && data.fromSkillId && (data.toSkillId || data.skillId)) {
                return service.respecSpecialization(player, data.fromSkillId, data.toSkillId || data.skillId);
            }
            if ((actionId === 'mark-route' || actionId === 'set-waypoint') && data.position) {
                Events.emit('viccs:ui:worldmap:setWaypoint', player, data.position, data.label || 'Estação');
                return { ok: true, message: `Rota marcada: ${data.label || 'Estação'}` };
            }
            return { ok: false, reason: 'unknown_action' };
        },
    });
    return true;
}

const skillsApi = Object.freeze({
    getSnapshot: (player) => service.getSnapshot(player),
    grantXp: (player, skillId, amount, opts) => service.grantSkillXp(player, skillId, amount, opts),
    activateSpecialization: (player, skillId) => service.activateSpecialization(player, skillId),
    respecSpecialization: (player, fromSkillId, toSkillId) => service.respecSpecialization(player, fromSkillId, toSkillId),
    getDiscoveredNodeIds: async (player) => {
        const snap = await service.getSnapshot(player);
        return Array.isArray(snap?.discoveredNodeIds) ? snap.discoveredNodeIds : [];
    },
    sellToNpc: (player, itemId, qty, opts) => service.sellToNpc(player, itemId, qty, opts),
    buildBookPayload: (player) => service.buildBookPayload(player),
});

const stationsApi = Object.freeze({
    list: () => allStations.map((s) => ({ ...s })),
    get: (id) => stationsById.get(id) || null,
    listNodes: () => allNodes.map((n) => ({ ...n })),
    listProceduralNodes: (player) => proceduralNodes.getNodesForPlayer(player),
    getNode: (id) => nodesById.get(id) || null,
    discoverNode: (player, nodeId) => {
        const node = nodesById.get(nodeId);
        return node ? service.discoverNode(player, node) : Promise.resolve({ ok: false, reason: 'node_not_found' });
    },
    gatherFromNode: (player, nodeId, opts) => {
        const node = nodesById.get(nodeId);
        return node ? service.gatherFromNode(player, node, opts) : Promise.resolve({ ok: false, reason: 'node_not_found' });
    },
    canRepairAtStation: (stationId) => canRepairAtStation(typeof stationId === 'string' ? stationId : String(stationId?.id || '')),
});

const recipesApi = Object.freeze({
    list: () => allRecipes.map((r) => ({ ...r })),
    get: (id) => recipesById.get(id) || null,
    execute: (player, recipeId, stationId, opts) => {
        const recipe = recipesById.get(recipeId);
        const station = stationsById.get(stationId);
        if (!recipe) return Promise.resolve({ ok: false, reason: 'recipe_not_found' });
        if (!station) return Promise.resolve({ ok: false, reason: 'station_not_found' });
        return service.executeRecipe(player, recipe, station, opts);
    },
});

const potionsApi = Object.freeze({
    getPotionBonus,
    resolvePotionEffect,
});

const furnitureApi = Object.freeze({
    place: (opts) => placeCraftedFurniture({
        ...opts,
        invApi: Inventory || getOptApi('hmp-inventory'),
        builderApi: getOptApi('viccs-builder'),
        database,
        events: Events,
        furniturePlaceXp: config?.integration?.furniturePlaceXp ?? 12,
        logger,
    }),
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        ready,
        lastError,
        stations: allStations.length,
        nodes: allNodes.length,
        recipes: allRecipes.length,
        uptimeMs: Date.now() - startedAt,
    };
}

Exports.register('skills', skillsApi);
Exports.register('stations', stationsApi);
Exports.register('recipes', recipesApi);
Exports.register('potions', potionsApi);
Exports.register('furniture', furnitureApi);
Exports.register('getDiscoveredNodeIds', skillsApi.getDiscoveredNodeIds);
Exports.register('status', status);

// Mantém Alt+F consistente via viccs-items.worldNodes
function registerWorldObjects() {
    const wn = ViccsItems?.worldNodes || getOptApi('viccs-items')?.worldNodes;
    if (!wn || typeof wn.registerNode !== 'function') return;
    for (const node of allNodes) {
        const skillId = String(node.skillId || node.skill || '').trim().toLowerCase();
        wn.registerNode({
            ...node,
            skillId,
            tier: node.tier ?? 1,
            requiredTool: node.requiredTool || null,
            icon: node.icon || null,
            radius: Math.max(Number(node.radius) || 0, 1050),
            promptDistance: Math.max(Number(node.promptDistance) || 0, 1050),
            promptOffsetZ: 35,
            interactionKey: 'alt+f',
            standalonePrompt: false,
            kind: 'node',
        });
    }
    for (const station of allStations) {
        wn.registerNode({
            ...station,
            interactionKey: 'alt+f',
            standalonePrompt: false,
            kind: 'station',
        });
    }
}

const overridesDir = ViccsCore.balance?.resolveOverridesDir
    ? ViccsCore.balance.resolveOverridesDir()
    : undefined;
const stationsWatcher = (overridesDir && ViccsCore.balance?.createOverrideWatcher)
    ? ViccsCore.balance.createOverrideWatcher({
        overridesDir,
        overrideFile: 'viccs-lifeskills-stations.json',
        intervalMs: 5000,
        allowlist: ['viccs-lifeskills-stations.json'],
        onReload: ({ data }) => {
            try {
                const overrideMap = (data && typeof data === 'object')
                    ? ((data.stations && typeof data.stations === 'object') ? data.stations : data)
                    : {};
                if (typeof service.applyStationOverrides === 'function') {
                    service.applyStationOverrides(overrideMap);
                }
                const liveStations = service.listStations();
                stationsById.clear();
                for (const st of liveStations) stationsById.set(st.id, st);
                registerWorldObjects();
                const blips = getOptApi('hmp-blips');
                if (blips && typeof service.republishStationBlips === 'function') {
                    void service.republishStationBlips(blips);
                }
                logger.info('Hot-reload viccs-lifeskills-stations.json aplicado (sem restart).');
                Events.emit('viccs:lifeskill:stationsReloaded', { count: liveStations.length, timestamp: Date.now() });
            } catch (err) {
                logger.warn(`Erro no hot-reload viccs-lifeskills-stations.json: ${err instanceof Error ? err.message : String(err)}`);
            }
        },
    })
    : null;

const balanceWatcher = (overridesDir && ViccsCore.balance?.createOverrideWatcher)
    ? ViccsCore.balance.createOverrideWatcher({
        overridesDir,
        overrideFile: 'viccs-lifeskills.json',
        intervalMs: 5000,
        allowlist: ['viccs-lifeskills.json'],
        onReload: () => {
            try {
                config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
                if (typeof service.updateConfig === 'function') service.updateConfig(config);
                if (typeof proceduralNodes?.updateConfig === 'function') {
                    proceduralNodes.updateConfig({
                        respawnSec: config.gather?.respawnSec,
                        radiusCm: config.gather?.interactRadiusCm,
                        promptDistanceCm: config.gather?.interactRadiusCm,
                        progressMs: config.gather?.progressMsBase,
                    });
                }
                logger.info('Hot-reload viccs-lifeskills.json aplicado.');
                Events.emit('viccs:lifeskill:configReloaded', { config, timestamp: Date.now() });
            } catch (err) {
                logger.warn(`Erro no hot-reload viccs-lifeskills.json: ${err instanceof Error ? err.message : String(err)}`);
            }
        },
    })
    : null;

function recipeMatchesStation(recipe, station) {
    if (!recipe || !station) return false;
    if (recipe.stationId && recipe.stationId === station.id) return true;
    if (Array.isArray(recipe.stationIds) && recipe.stationIds.includes(station.id)) return true;
    if (recipe.stationSubtype && station.subtype && recipe.stationSubtype === station.subtype) return true;
    if (recipe.stationType && station.subtype && recipe.stationType === station.subtype) return true;
    const rSkill = String(recipe.skillId || recipe.skill || '').trim().toLowerCase();
    const sSkill = String(station.skillId || station.skill || '').trim().toLowerCase();
    if (rSkill && sSkill && rSkill === sSkill) return true;
    if (rSkill && Array.isArray(station.skills) && station.skills.map((s) => String(s || '').trim().toLowerCase()).includes(rSkill)) return true;
    return false;
}

async function enrichRecipesForStation(player, station, recipes, snap) {
    const inv = Inventory || getOptApi('hmp-inventory');
    const catalog = ViccsItems?.catalog || getOptApi('viccs-items')?.catalog || null;
    const feeGalleons = service.computeStationFee(station);
    const out = [];
    for (const r of recipes) {
        const rawInputs = Array.isArray(r.inputs) ? r.inputs : (Array.isArray(r.ingredients) ? r.ingredients : []);
        const enrichedInputs = [];
        for (const ing of rawInputs) {
            const itemId = String(ing.itemId || ing.item || ing.id || '').trim();
            const need = Math.max(1, Math.trunc(Number(ing.qty ?? ing.amount ?? ing.count ?? ing.required ?? 1)) || 1);
            let have = 0;
            if (itemId && typeof inv?.inventory?.count === 'function') {
                try { have = Math.max(0, Math.trunc(Number(await inv.inventory.count(player, itemId))) || 0); } catch (_) {}
            }
            const itemDef = itemId && catalog?.get ? catalog.get(itemId) : null;
            enrichedInputs.push({
                ...ing,
                itemId,
                name: ing.name || ing.label || itemDef?.label || itemId,
                label: ing.label || ing.name || itemDef?.label || itemId,
                icon: ing.icon || itemDef?.icon || undefined,
                required: need,
                qty: need,
                owned: have,
                have,
            });
        }
        const rSkill = String(r.skillId || r.skill || '').trim().toLowerCase();
        const skillView = snap?.skillsById?.[rSkill] || null;
        out.push({
            ...r,
            name: r.name || r.label || r.id,
            skillId: rSkill,
            minLevel: r.minLevel ?? r.requiredLevel ?? 1,
            feeGalleons,
            playerLevel: skillView?.level ?? 1,
            hasSpecialization: Boolean(skillView?.specialized),
            ingredients: enrichedInputs,
            inputs: enrichedInputs,
        });
    }
    return out;
}

async function buildStationViewPayload(player, station) {
    const snap = await service.getSnapshot(player);
    const rawRecipes = allRecipes.filter((r) => recipeMatchesStation(r, station));
    const stationRecipes = await enrichRecipesForStation(player, station, rawRecipes, snap);
    const feeGalleons = service.computeStationFee(station);
    const sSkill = String(station.skillId || station.skill || '').trim().toLowerCase();
    const skillView = snap?.skillsById?.[sSkill] || null;
    const econ = getOptApi('viccs-economy');
    let playerGalleons;
    if (typeof econ?.wallets?.get === 'function') {
        try {
            const wallet = await econ.wallets.get(player);
            if (Number.isFinite(Number(wallet?.galleons ?? wallet?.balance))) {
                playerGalleons = Number(wallet.galleons ?? wallet.balance);
            }
        } catch (_) {}
    }
    const toolsApi = ViccsItems?.tools || getOptApi('viccs-items')?.tools || null;
    let equippedTool = null;
    if (typeof toolsApi?.getEquippedTool === 'function') {
        try { equippedTool = await toolsApi.getEquippedTool(player, 'main'); } catch (_) {}
    }
    const stationPayload = {
        ...station,
        skillId: sSkill,
        maxTier: station.tierMax ?? station.maxTier ?? station.tier ?? 1,
        region: station.region || station.hub || station.location || station.area || '',
        feeGalleons,
        playerLevel: skillView?.level ?? 1,
        playerGalleons,
        tool: equippedTool,
        awaitServerResult: true,
    };
    return { station: stationPayload, recipes: stationRecipes, snapshot: snap };
}

const GATHER_MOVE_CANCEL_CM = 90;
const GATHER_MOVE_POLL_MS = 150;
const DEFAULT_TOOL_TYPE_BY_SKILL = Object.freeze({
    herbology: 'sickle',
    mining: 'pickaxe',
    woodcutting: 'axe',
});
const activeGatherSessions = new Map();

function resolvePlayerKey(player) {
    if (!player || typeof player !== 'object') return null;
    const charId = Math.trunc(Number(player.characterId ?? player.activeCharacterId ?? player.character?.id));
    if (Number.isFinite(charId) && charId > 0) return `char:${charId}`;
    if (player.id !== undefined && player.id !== null && String(player.id).trim() !== '') {
        return `id:${String(player.id).trim()}`;
    }
    return player;
}

function dist3dNodes(a, b) {
    if (!a || !b) return Infinity;
    const dx = Number(a.x) - Number(b.x);
    const dy = Number(a.y) - Number(b.y);
    const dz = Number(a.z) - Number(b.z);
    return Math.sqrt((dx * dx) + (dy * dy) + (dz * dz));
}

function matchesToolRequirementLocal(tool, requiredSpec, def = null) {
    const req = String(requiredSpec || '').trim().toLowerCase();
    if (!req) return true;
    const eqId = String(tool?.itemId || '').trim().toLowerCase();
    const eqType = String(tool?.toolType || tool?.metadata?.toolType || def?.toolType || '').trim().toLowerCase();
    if (eqId && eqId === req) return true;
    if (eqType && eqType === req) return true;
    if (req.endsWith('*') && eqId && eqId.startsWith(req.slice(0, -1))) return true;
    const reqTierMatch = req.match(/^([a-z0-9_]+?)_t(\d+)$/);
    if (reqTierMatch) {
        const reqPrefix = `${reqTierMatch[1]}_t`;
        const reqTier = Number(reqTierMatch[2]) || 1;
        if (eqId.startsWith(reqPrefix)) {
            const eqTierMatch = eqId.match(/^([a-z0-9_]+?)_t(\d+)$/);
            if (eqTierMatch && (Number(eqTierMatch[2]) || 1) >= reqTier) return true;
        }
        if (eqType && reqTierMatch[1].endsWith(eqType)) {
            const eqTier = Math.max(1, Math.trunc(Number(tool?.tier ?? def?.tier ?? 1)) || 1);
            if (eqTier >= reqTier) return true;
        }
    }
    if (eqType && req.includes(eqType)) {
        const reqTierNum = req.match(/_t(\d+)$/);
        const eqTier = Math.max(1, Math.trunc(Number(tool?.tier ?? def?.tier ?? 1)) || 1);
        if (!reqTierNum || eqTier >= (Number(reqTierNum[1]) || 1)) return true;
    }
    return false;
}

function checkCanGather(player, nodeDef, skillId, { equippedTool, toolsApi, catalogApi, snap } = {}) {
    const skillLevel = snap?.skillsById?.[skillId]?.level ?? 1;
    const minLevel = Math.max(1, Math.trunc(Number(nodeDef.minLevel ?? nodeDef.requiredLevel ?? 1)) || 1);
    if (skillLevel < minLevel) {
        return {
            ok: false,
            code: 'level_too_low',
            reason: `Nível ${minLevel} em ${formatSkillLabelPt(skillId)} necessário (atual: ${skillLevel}).`,
            tone: 'warning',
        };
    }

    if (
        player?.wandReady === false
        || player?.wandEquipped === false
        || player?.hasWand === false
        || (typeof player?.wand?.equipped === 'function' && player.wand.equipped() === false)
    ) {
        return {
            ok: false,
            code: 'missing_wand',
            reason: 'Equipe sua varinha antes de iniciar a coleta.',
            tone: 'warning',
        };
    }

    const requiresTool = Boolean(nodeDef.requiredTool || nodeDef.toolType || nodeDef.requireTool !== false);
    if (requiresTool && (nodeDef.requiredTool || nodeDef.toolType || toolsApi)) {
        const requiredType = String(nodeDef.requiredToolType || nodeDef.toolType || DEFAULT_TOOL_TYPE_BY_SKILL[skillId] || '').trim().toLowerCase();
        const requiredTier = Math.max(1, Math.trunc(Number(nodeDef.minToolTier ?? nodeDef.tier ?? 1)) || 1);
        if (!equippedTool) {
            return {
                ok: false,
                code: 'missing_tool',
                reason: `Equipe uma ferramenta (${formatToolLabelPt(requiredType)}) para realizar esta coleta.`,
                tone: 'warning',
            };
        }
        if (equippedTool.broken === true || Math.trunc(Number(equippedTool.durability ?? 1)) <= 0) {
            return {
                ok: false,
                code: 'tool_broken',
                reason: 'Sua ferramenta equipada está quebrada. Repare-a antes de continuar.',
                tone: 'warning',
            };
        }
        const def = catalogApi?.get?.(equippedTool.itemId) || null;
        const requiredSpec = nodeDef.requiredTool || nodeDef.requiredToolType || nodeDef.toolType || requiredType;
        if (requiredSpec && !matchesToolRequirementLocal(equippedTool, requiredSpec, def)) {
            return {
                ok: false,
                code: 'wrong_tool_type',
                reason: `Ferramenta incompatível. Esperado: ${formatToolLabelPt(requiredSpec)}.`,
                tone: 'warning',
            };
        }
        const equippedTier = Math.max(1, Math.trunc(Number(equippedTool.tier ?? def?.tier ?? 1)) || 1);
        if (equippedTier < requiredTier) {
            return {
                ok: false,
                code: 'tool_tier_too_low',
                reason: `Ferramenta Tier ${equippedTier} insuficiente (mínimo Tier ${requiredTier}).`,
                tone: 'warning',
            };
        }
    }

    return { ok: true };
}

function emitGatherCancelled(player, nodeId, nodeLabel, reason, message = null, tone = 'warning') {
    const pKey = resolvePlayerKey(player);
    logger.info(`[gather] cancelled player=${String(pKey || '?')} node=${nodeId} reason=${reason}`);
    Events.emit('viccs:lifeskill:gatherCancelled', {
        player,
        nodeId,
        reason,
    });
    try {
        player?.emit?.('viccs:lifeskill:gatherCancelled', JSON.stringify({
            nodeId,
            reason,
        }));
    } catch (_) {}
    if (message) {
        Events.emit('viccs:ui:notify', player, {
            title: nodeLabel || 'Coleta',
            description: message,
            tone,
            duration: 3400,
        });
    }
}

function clearGatherSession(playerKey, expectedSession = null) {
    if (playerKey === null || playerKey === undefined) return null;
    const session = activeGatherSessions.get(playerKey);
    if (!session) return null;
    if (expectedSession && session !== expectedSession) return null;
    if (session.timer) {
        clearTimeout(session.timer);
        session.timer = null;
    }
    if (session.movePoll) {
        clearInterval(session.movePoll);
        session.movePoll = null;
    }
    activeGatherSessions.delete(playerKey);
    return session;
}

function resumeGatherSessionManaRegen(session) {
    if (!session || !session.manaRegenPaused) return;
    session.manaRegenPaused = false;
    try {
        session.needsApi?.setManaRegenPaused?.(session.player, false);
    } catch (_) {}
}

async function refundGatherSessionMana(session, reason = 'cancelled') {
    if (!session) return false;
    resumeGatherSessionManaRegen(session);
    const amount = Number(session.manaSpent) || 0;
    if (session.manaRefunded || amount <= 0 || typeof session.needsApi?.refundMana !== 'function') {
        return false;
    }
    session.manaRefunded = true;
    try {
        await Promise.resolve(session.needsApi.refundMana(session.player, amount, reason));
        return true;
    } catch (err) {
        logger.warn(`Falha ao estornar ${amount} mana (${reason}): ${err instanceof Error ? err.message : String(err)}`);
        return false;
    }
}

function cancelGatherSession(player, reason, message = null) {
    const playerKey = resolvePlayerKey(player);
    const session = clearGatherSession(playerKey);
    if (!session) return false;
    void refundGatherSessionMana(session, reason);
    emitGatherCancelled(session.player || player, session.nodeId, session.nodeLabel, reason, message, 'warning');
    return true;
}

function clearAllGatherSessions() {
    for (const [key] of [...activeGatherSessions.entries()]) {
        const session = clearGatherSession(key);
        if (session) void refundGatherSessionMana(session, 'resource_stop');
    }
}

Events.on('playerDamaged', (payload) => {
    try {
        const target = payload?.player || payload;
        if (!target) return;
        cancelGatherSession(target, 'damaged', 'Coleta interrompida por dano sofrido.');
    } catch (_) {}
});

Events.on('playerDisconnect', (payload) => {
    try {
        const target = payload?.player || payload;
        if (!target) return;
        cancelGatherSession(target, 'disconnect', null);
    } catch (_) {}
});

Events.on('viccs:worldInteraction:triggered', async (payload) => {
    try {
        const player = payload?.player;
        const id = String(payload?.id || payload?.nodeId || '').trim();
        if (!player || !id) return;
        const staticNode = nodesById.get(id) || null;
        const procNode = staticNode ? null : proceduralNodes.getNode(id);
        const nodeDef = staticNode || procNode;
        const isProcedural = Boolean(!staticNode && procNode);
        if (nodeDef) {
            const playerKey = resolvePlayerKey(player);
            if (playerKey !== null && activeGatherSessions.has(playerKey)) {
                return;
            }

            const skillId = String(nodeDef.skillId || nodeDef.skill || '').trim().toLowerCase();
            if (isProcedural) {
                const canRes = proceduralNodes.canHarvest(player, id);
                if (!canRes?.ok) {
                    const reasonCode = String(canRes?.reason || 'unavailable').trim().toLowerCase();
                    let msg;
                    if (reasonCode === 'respawning') {
                        const remSec = canRes?.respawnAt ? Math.max(1, Math.ceil((Number(canRes.respawnAt) - Date.now()) / 1000)) : 0;
                        msg = remSec > 0
                            ? `Este recurso ainda está se regenerando (aguarde ${remSec}s).`
                            : 'Este recurso ainda está se regenerando.';
                    } else if (reasonCode === 'cooldown') {
                        const remSec = canRes?.retryAfterMs ? Math.max(1, Math.ceil(Number(canRes.retryAfterMs) / 1000)) : 0;
                        msg = remSec > 0
                            ? `Aguarde ${remSec}s antes de coletar novamente.`
                            : 'Aguarde um instante antes de coletar novamente.';
                    } else if (reasonCode === 'too_far') {
                        msg = 'Você está longe demais deste recurso. Aproxime-se para coletar.';
                    } else if (reasonCode === 'node_not_found') {
                        msg = 'Este recurso não foi encontrado ou já foi removido.';
                    } else if (reasonCode === 'node_not_discovered') {
                        msg = 'Não foi possível confirmar sua posição perto deste recurso.';
                    } else if (reasonCode === 'missing_player') {
                        msg = 'Não foi possível identificar seu personagem para a coleta.';
                    } else {
                        msg = `Não foi possível coletar este recurso (${reasonCode}).`;
                    }
                    emitGatherCancelled(player, nodeDef.id, nodeDef.label, reasonCode, msg, 'warning');
                    return;
                }
            }

            const toolsApi = ViccsItems?.tools || getOptApi('viccs-items')?.tools || null;
            const catalogApi = ViccsItems?.catalog || getOptApi('viccs-items')?.catalog || null;
            let equippedTool = null;
            if (typeof toolsApi?.getEquippedTool === 'function') {
                try { equippedTool = await toolsApi.getEquippedTool(player, 'main'); } catch (_) {}
            }
            let snap = null;
            try { snap = await service.getSnapshot(player); } catch (_) {}

            const precheck = checkCanGather(player, nodeDef, skillId, { equippedTool, toolsApi, catalogApi, snap });
            if (!precheck.ok) {
                emitGatherCancelled(player, nodeDef.id, nodeDef.label, precheck.code, precheck.reason, precheck.tone || 'warning');
                return;
            }

            // Garante que não iniciou outra sessão enquanto aguardava awaits acima
            if (playerKey !== null && activeGatherSessions.has(playerKey)) {
                return;
            }

            let talentModifiers = null;
            if (config.integration?.applyTalentModifiers !== false) {
                try {
                    const talentsMod = getOptApi('viccs-talents');
                    const talentsSvc = talentsMod?.talents || talentsMod;
                    const charIdForTalent = snap?.characterId ?? player?.characterId ?? player?.id ?? 0;
                    if (typeof talentsSvc?.getPlayerModifiers === 'function' && charIdForTalent) {
                        talentModifiers = await Promise.resolve(talentsSvc.getPlayerModifiers(charIdForTalent));
                    } else if (typeof talentsSvc?.getModifiers === 'function') {
                        talentModifiers = await Promise.resolve(talentsSvc.getModifiers(player));
                    }
                } catch (_) {}
            }

            const manaCost = computeGatherManaCost({
                skillId,
                tier: nodeDef.tier ?? 1,
                config,
                talentModifiers,
            });
            let manaSpent = 0;
            let needsSvc = null;
            let manaRegenPaused = false;
            if (manaCost > 0) {
                const rawNeeds = getOptApi('viccs-needs');
                needsSvc = rawNeeds?.needs || rawNeeds || null;
                if (typeof needsSvc?.consumeMana === 'function') {
                    const manaRes = await Promise.resolve(needsSvc.consumeMana(player, manaCost));
                    if (!manaRes?.ok) {
                        const curMana = Math.floor(Number(manaRes?.remaining ?? manaRes?.mana ?? 0));
                        emitGatherCancelled(
                            player,
                            nodeDef.id,
                            nodeDef.label,
                            'insufficient_mana',
                            `Mana insuficiente (${curMana} / ${manaCost} necessários). Aguarde recuperar mana.`,
                            'warning',
                        );
                        return;
                    }
                    manaSpent = Number.isFinite(Number(manaRes?.spent)) ? Math.max(0, Number(manaRes.spent)) : manaCost;
                    if (config.mana?.pauseRegenWhileGathering !== false && typeof needsSvc.setManaRegenPaused === 'function') {
                        try {
                            needsSvc.setManaRegenPaused(player, true);
                            manaRegenPaused = true;
                        } catch (_) {}
                    }
                }
            }

            // Revalida após await de consumeMana para evitar corrida e duplo consumo
            if (playerKey !== null && activeGatherSessions.has(playerKey)) {
                await refundGatherSessionMana({ player, manaSpent, needsApi: needsSvc, manaRegenPaused, manaRefunded: false }, 'concurrent_session');
                return;
            }

            const skillLevel = snap?.skillsById?.[skillId]?.level ?? 1;
            const toolTier = equippedTool?.tier ?? equippedTool?.metadata?.tier ?? nodeDef.minToolTier ?? nodeDef.tier ?? 1;
            const ritual = resolveRitualSpec({ skillId, tool: equippedTool, skillLevel, toolTier });
            const toolSummary = equippedTool
                ? {
                    itemId: equippedTool.itemId,
                    label: equippedTool.label || catalogApi?.label?.(equippedTool.itemId, equippedTool.itemId) || equippedTool.itemId,
                    toolType: equippedTool.toolType || equippedTool.metadata?.toolType || null,
                    tier: Number(toolTier) || 1,
                }
                : null;
            const durationMs = Math.max(400, Math.round((Number(nodeDef.progressMs) || Number(config.gather?.progressMsBase) || 1500) * (ritual.progressMult || 1)));
            const startPos = getPlayerPosition(player);

            const session = {
                player,
                playerKey,
                nodeId: nodeDef.id,
                nodeLabel: nodeDef.label || nodeDef.id,
                skillId,
                startPos,
                durationMs,
                startedAt: Date.now(),
                manaSpent,
                manaRefunded: false,
                manaRegenPaused,
                needsApi: needsSvc,
                timer: null,
                movePoll: null,
            };
            if (playerKey !== null) {
                activeGatherSessions.set(playerKey, session);
            }

            const startEventPayload = {
                player,
                characterId: snap?.characterId ?? player?.characterId ?? player?.id ?? 0,
                nodeId: nodeDef.id,
                nodeLabel: nodeDef.label || nodeDef.id,
                skillId,
                position: nodeDef.position || null,
                durationMs,
                manaCost,
                tool: toolSummary,
                ritual,
            };
            logger.info(`[gather] started player=${String(playerKey || '?')} node=${nodeDef.id} skill=${skillId} durationMs=${durationMs} manaCost=${manaCost}`);
            Events.emit('viccs:lifeskill:gatherStarted', startEventPayload);
            try {
                player.emit?.('viccs:lifeskill:gatherStarted', JSON.stringify({
                    nodeId: startEventPayload.nodeId,
                    nodeLabel: startEventPayload.nodeLabel,
                    skillId: startEventPayload.skillId,
                    position: startEventPayload.position,
                    durationMs: startEventPayload.durationMs,
                    manaCost: startEventPayload.manaCost,
                    tool: startEventPayload.tool,
                    ritual: startEventPayload.ritual,
                }));
            } catch (_) {}

            if (startPos) {
                session.movePoll = setInterval(() => {
                    if (playerKey !== null && activeGatherSessions.get(playerKey) !== session) {
                        if (session.movePoll) {
                            clearInterval(session.movePoll);
                            session.movePoll = null;
                        }
                        return;
                    }
                    const curPos = getPlayerPosition(player);
                    if (curPos && dist3dNodes(startPos, curPos) > GATHER_MOVE_CANCEL_CM) {
                        cancelGatherSession(player, 'moved', 'Coleta cancelada porque você se moveu.');
                    }
                }, GATHER_MOVE_POLL_MS);
                if (session.movePoll && typeof session.movePoll.unref === 'function') {
                    session.movePoll.unref();
                }
            }

            session.timer = setTimeout(async () => {
                if (playerKey !== null && activeGatherSessions.get(playerKey) !== session) return;
                if (startPos) {
                    const finalPos = getPlayerPosition(player);
                    if (finalPos && dist3dNodes(startPos, finalPos) > GATHER_MOVE_CANCEL_CM) {
                        cancelGatherSession(player, 'moved', 'Coleta cancelada porque você se moveu.');
                        return;
                    }
                }
                clearGatherSession(playerKey, session);

                try {
                    const extraNodes = [];
                    const extraProcIds = new Set();
                    if (ritual.maxAreaNodes > 1 && ritual.areaRadiusCm > 0 && nodeDef.position) {
                        const maxExtras = ritual.maxAreaNodes - 1;
                        const candidates = [
                            ...allNodes.map((n) => ({ node: n, proc: false })),
                            ...proceduralNodes.getNodesForPlayer(player).map((n) => ({ node: n, proc: true })),
                        ];
                        for (const entry of candidates) {
                            if (extraNodes.length >= maxExtras) break;
                            const cand = entry.node;
                            const candId = String(cand?.id || '').trim();
                            const candSkill = String(cand?.skillId || cand?.skill || '').trim().toLowerCase();
                            if (!candId || candId === id || candSkill !== skillId) continue;
                            if (!cand.position || dist3dNodes(nodeDef.position, cand.position) > ritual.areaRadiusCm) continue;
                            if (entry.proc) {
                                const chk = proceduralNodes.canHarvest(player, candId);
                                if (!chk?.ok) continue;
                                extraProcIds.add(candId);
                            }
                            extraNodes.push(cand);
                        }
                    }

                    const calendarModifiers = (config.integration?.applySeasonModifiers !== false)
                        ? (() => {
                            try { return getOptApi('viccs-core')?.calendar?.getModifiers?.() || null; } catch (_) { return null; }
                        })()
                        : null;
                    const res = await service.gatherFromNode(player, nodeDef, {
                        extraNodes,
                        calendarModifiers,
                        talentModifiers,
                        manaSpent: session.manaSpent || 0,
                    });
                    if (res?.ok) {
                        resumeGatherSessionManaRegen(session);
                        if (isProcedural) {
                            proceduralNodes.markHarvested(player, id);
                        }
                        if (Array.isArray(res.areaTargets)) {
                            for (const t of res.areaTargets) {
                                if (t?.nodeId && extraProcIds.has(t.nodeId)) {
                                    proceduralNodes.markHarvested(player, t.nodeId);
                                }
                            }
                        }
                        const itemsArr = Array.isArray(res.items) ? res.items : [];
                        logger.info(`[gather] completed player=${String(playerKey || '?')} node=${nodeDef.id} skill=${skillId} items=${itemsArr.length} manaSpent=${session.manaSpent || 0}`);
                        try {
                            player.emit?.('viccs:lifeskill:gathered', JSON.stringify({
                                nodeId: nodeDef.id,
                                nodeLabel: nodeDef.label || nodeDef.id,
                                skillId,
                                position: nodeDef.position || null,
                                tool: res.tool || toolSummary,
                                ritual: res.ritual || ritual,
                                items: itemsArr,
                                xpResult: res.xpResult || null,
                                manaSpent: session.manaSpent || 0,
                                bonusProc: Boolean(res.bonusProc),
                                areaTargets: Array.isArray(res.areaTargets) ? res.areaTargets : [],
                            }));
                        } catch (_) {}
                        return;
                    }
                    await refundGatherSessionMana(session, String(res?.code || 'gather_failed').toLowerCase());
                    const reason = String(res?.reason || 'Não foi possível coletar deste nó agora.').trim();
                    const tone = (res?.code === 'DELIVERY_FAILED' || res?.code === 'INVENTORY_UNAVAILABLE' || res?.code === 'INVALID_NODE')
                        ? 'error'
                        : 'warning';
                    emitGatherCancelled(player, nodeDef.id, nodeDef.label, String(res?.code || 'failed').toLowerCase(), reason, tone);
                } catch (err) {
                    await refundGatherSessionMana(session, 'gather_error');
                    logger.warn(`Erro ao finalizar coleta '${nodeDef.id}': ${err instanceof Error ? err.message : String(err)}`);
                    emitGatherCancelled(player, nodeDef.id, nodeDef.label, 'error', 'Não foi possível concluir a coleta agora.', 'error');
                }
            }, durationMs);
            return;
        }
        const station = stationsById.get(id);
        if (station) {
            const viewData = await buildStationViewPayload(player, station);
            Events.emit('viccs:lifeskill:stationOpened', { player, stationId: station.id, station: viewData.station });
            player.emit?.('lifeskill:station', JSON.stringify(viewData));
        }
    } catch (err) {
        logger.warn(`Erro em viccs:worldInteraction:triggered: ${err instanceof Error ? err.message : String(err)}`);
    }
});

if (typeof Events.onClient === 'function') {
    Events.onClient('lifeskill:station:craft', async (player, raw) => {
        let data = raw;
        if (typeof raw === 'string') {
            try { data = JSON.parse(raw); } catch (_) { data = {}; }
        }
        const stationId = String(data?.stationId || '').trim();
        const recipeId = String(data?.recipeId || '').trim();
        const quantity = Math.max(1, Math.min(10, Math.trunc(Number(data?.quantity ?? 1)) || 1));
        const station = stationsById.get(stationId);
        const recipe = recipesById.get(recipeId);
        if (!station || !recipe) {
            player?.emit?.('lifeskill:station:result', JSON.stringify({
                ok: false,
                code: !station ? 'STATION_NOT_FOUND' : 'RECIPE_NOT_FOUND',
                message: !station ? 'Estação não encontrada.' : 'Receita não encontrada.',
            }));
            return;
        }
        let xpTotal = 0;
        let lastRes = null;
        let completed = 0;
        for (let i = 0; i < quantity; i++) {
            const res = await service.executeRecipe(player, recipe, station);
            if (!res?.ok) {
                lastRes = res;
                break;
            }
            completed += 1;
            xpTotal += Number(res.xpResult?.amount || 0);
            lastRes = res;
        }
        if (completed <= 0) {
            player?.emit?.('lifeskill:station:result', JSON.stringify({
                ok: false,
                code: lastRes?.code || 'CRAFT_FAILED',
                message: lastRes?.reason || 'Não foi possível concluir a produção.',
            }));
            return;
        }
        const qKey = String(lastRes?.quality?.quality || 'common');
        const qLabels = { common: 'Comum', fine: 'Fina', superior: 'Superior', masterwork: 'Obra-Prima' };
        try {
            const refreshed = await buildStationViewPayload(player, station);
            player?.emit?.('lifeskill:station', JSON.stringify(refreshed));
        } catch (err) {
            logger.warn(`Falha ao atualizar estação '${stationId}' após craft: ${err instanceof Error ? err.message : String(err)}`);
        }
        player?.emit?.('lifeskill:station:result', JSON.stringify({
            ok: true,
            completed,
            requested: quantity,
            recipeId,
            stationId,
            icon: recipe.icon || null,
            itemName: recipe.label || recipe.name || recipeId,
            qualityKey: qKey,
            qualityLabel: qLabels[qKey] || qKey,
            xpGained: xpTotal,
            message: `Concluído: ${completed}× ${recipe.label || recipe.name || recipeId} (${qLabels[qKey] || qKey}) • +${xpTotal} XP`,
        }));
    });
}

Events.on('viccs:classes:professionChanged', (payload) => {
    logger.debug?.(`Profissão alterada (bônus recalculado sob demanda): char=#${payload?.characterId || '?'}`);
});

ViccsCore.registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 32,
    enabled: true,
    ready: false,
    statusProvider: status,
});

Events.on('resourceStop', (name) => {
    if (!name || name === RESOURCE_NAME) {
        clearAllGatherSessions();
        balanceWatcher?.stop?.();
        stationsWatcher?.stop?.();
        proceduralNodes?.stop?.();
        ready = false;
        ViccsCore.registry.setReady(RESOURCE_NAME, false);
        logger.info('viccs-lifeskills encerrado');
    }
});

Events.on('resourceStart', async (name) => {
    if (name === 'hmp-blips') {
        const blips = getOptApi('hmp-blips');
        if (blips) service.publishStationBlips(blips);
        return;
    }
    if (name === 'viccs-ui') {
        registerBookPage();
        return;
    }
    if (name === 'viccs-items') {
        registerWorldObjects();
        return;
    }
    if (name && name !== RESOURCE_NAME) return;

    try {
        await database.ensureSchema();
        try {
            const fsMod = require('node:fs');
            const pathMod = require('node:path');
            if (overridesDir) {
                const stFile = pathMod.join(overridesDir, 'viccs-lifeskills-stations.json');
                if (fsMod.existsSync(stFile)) {
                    const parsed = JSON.parse(fsMod.readFileSync(stFile, 'utf8'));
                    const ovMap = (parsed?.stations && typeof parsed.stations === 'object') ? parsed.stations : parsed;
                    if (ovMap && typeof ovMap === 'object' && typeof service.applyStationOverrides === 'function') {
                        service.applyStationOverrides(ovMap);
                        stationsById.clear();
                        for (const st of service.listStations()) stationsById.set(st.id, st);
                    }
                }
            }
        } catch (ovErr) {
            logger.warn(`Fallback sem override de estações: ${ovErr instanceof Error ? ovErr.message : String(ovErr)}`);
        }
        registerWorldObjects();
        const blips = getOptApi('hmp-blips');
        if (blips) service.publishStationBlips(blips);
        registerBookPage();
        proceduralNodes?.attachEvents?.();
        balanceWatcher?.start?.();
        stationsWatcher?.start?.();
        ready = true;
        ViccsCore.registry.setReady(RESOURCE_NAME, true);
        logger.info(`viccs-lifeskills pronto (${allStations.length} estações, ${allNodes.length} nós, ${allRecipes.length} receitas, Alt+F, nós procedurais, Cristais proibidos).`);
    } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        ready = false;
        logger.error(`Falha na inicialização: ${lastError}`);
        throw error;
    }
});
