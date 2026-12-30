'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { HL_COLLECTIBLES } = require('../../viccs-ui/server/hl-collectibles');
const { createInventoryGridService } = require('../../viccs-ui/server/inventory-grid-service');
const defaultGridConfig = require('../../viccs-ui/config/inventory-grid.default.json');
const GridEngine = require('../../viccs-ui/ui/inventory/grid-engine');

const defaultZonesConfig = require('../config/default.json');
const dataZonesConfig = require('../../../data/viccs-zones.json');
const hmpInventoryData = require('../../../data/hmp-inventory.json');
const { ARCHETYPE_PRESETS, RESOURCE_PROP_PRESETS } = require('../shared/constants');
const { createZoneManager } = require('../server/zone-manager');
const { createProceduralEngine } = require('../server/procedural-engine');
const { registerServerEvents } = require('../server/events');
const ItemCatalog = require('../ui/item-catalog');

const RESOURCES_ROOT = path.resolve(__dirname, '../..');

function resolveResourceUrlToDisk(fwUrl) {
    assert.equal(typeof fwUrl, 'string');
    assert.ok(fwUrl.startsWith('fw://resources/'), `URL inválida: ${fwUrl}`);
    const rel = fwUrl.replace(/^fw:\/\/resources\//, '');
    return path.join(RESOURCES_ROOT, rel);
}

function loadHmpCuratedDefsFromDist() {
    const src = fs.readFileSync(path.join(RESOURCES_ROOT, 'hmp-inventory/dist/server.js'), 'utf8');
    const blockMatch = src.match(/var curated = \[([\s\S]*?)\]\.map\(/);
    assert.ok(blockMatch, 'Não foi possível localizar lista curated em hmp-inventory/dist/server.js');
    const rowRx = /\["([^"]+)",\s*"([^"]+)",\s*"([^"]+)",\s*"([^"]+)",\s*"([^"]+)",\s*(\d+),\s*"([^"]+)"(?:\s*,\s*(\[[^\]]*\]))?\]/g;
    const defs = [];
    let m;
    while ((m = rowRx.exec(blockMatch[1])) !== null) {
        const aliases = m[8] ? JSON.parse(m[8]) : [];
        defs.push({
            name: `native:${m[1]}`,
            label: m[2],
            nativeId: m[3],
            category: m[4],
            holder: m[5],
            maxStack: Number(m[6]),
            aliases,
            native: true,
            resource: 'hmp-inventory',
        });
    }
    assert.ok(defs.length >= 17, `Esperado >= 17 itens curados em hmp-inventory, encontrado ${defs.length}`);
    return defs;
}

function buildRealItemRegistry() {
    const byName = new Map();
    const byNative = new Map();
    const byAlias = new Map();
    const addedLog = [];

    const register = (raw) => {
        const name = String(raw.name || '').toLowerCase();
        if (!name) throw new Error('Nome de item vazio no registro');
        const existing = byName.get(name);
        if (existing && existing.resource !== raw.resource) {
            throw new Error(`Colisão de ownership para '${name}': ${existing.resource} vs ${raw.resource}`);
        }
        const def = Object.freeze({
            ...raw,
            name,
            native: raw.native === true || Boolean(raw.nativeId),
        });
        byName.set(name, def);
        if (def.nativeId) byNative.set(String(def.nativeId).toLowerCase(), name);
        for (const alias of (def.aliases || [])) {
            byAlias.set(String(alias).toLowerCase(), name);
        }
        return def;
    };

    const get = (raw) => {
        const key = String(raw || '').toLowerCase();
        return byName.get(key)
            || byName.get(byAlias.get(key) || '')
            || byName.get(byNative.get(key) || '')
            || null;
    };

    const api = {
        items: {
            register,
            get,
            fromNative: (id) => {
                const mapped = byNative.get(String(id || '').toLowerCase());
                return mapped ? byName.get(mapped) || null : null;
            },
            list: () => Array.from(byName.values()),
        },
        inventory: {
            add: async (_player, itemName, count) => {
                const def = get(itemName);
                if (!def) return 0;
                addedLog.push({ name: def.name, count });
                return count;
            },
        },
    };

    // 1. Itens nativos curados do hmp-inventory/dist/server.js
    for (const def of loadHmpCuratedDefsFromDist()) {
        register(def);
    }

    // 2. Itens custom configurados em server/data/hmp-inventory.json
    for (const item of (hmpInventoryData.items || [])) {
        register({
            ...item,
            native: false,
            resource: 'hmp-inventory',
        });
    }

    // 3. Coletáveis + expansor registrados por viccs-ui/server/inventory-grid-service.js
    const gridSvc = createInventoryGridService({
        resourceName: 'viccs-ui',
        defaultConfig: defaultGridConfig,
        getDatabase: () => ({}),
        getInventoryApi: () => api,
    });
    const expanderOk = gridSvc.registerExpanderItem();
    assert.equal(expanderOk, true);
    const registeredCollectibles = gridSvc.registerCollectibleItems();

    return { api, byName, addedLog, gridSvc, registeredCollectibles };
}

function collectLootItemIdsFromZonesConfig(cfg) {
    const refs = [];
    for (const [zoneId, zone] of Object.entries(cfg?.zones || {})) {
        for (const spawner of [...(zone.proceduralMobs || []), ...(zone.mobSpawners || [])]) {
            for (const entry of (spawner.lootTable || [])) {
                refs.push({ zoneId, source: `mob:${spawner.spawnerId}`, itemId: entry.itemId });
            }
        }
        for (const pool of [...(zone.proceduralResources || []), ...(zone.resourcePools || [])]) {
            for (const variant of (pool.variants || [])) {
                refs.push({ zoneId, source: `resource:${pool.nodePoolId}`, itemId: variant.itemId });
            }
        }
    }
    return refs;
}

function createFakeHmp() {
    return {
        rateLimit: {
            create: () => ({ allow: () => true }),
        },
    };
}

function createFakeEvents() {
    const handlers = new Map();
    const emitted = [];
    return {
        emitted,
        on: (name, fn) => {
            if (!handlers.has(name)) handlers.set(name, []);
            handlers.get(name).push(fn);
        },
        onClient: (name, fn) => {
            if (!handlers.has(`client:${name}`)) handlers.set(`client:${name}`, []);
            handlers.get(`client:${name}`).push(fn);
        },
        emit: (name, payload) => {
            emitted.push({ name, payload });
        },
    };
}

test('acromantula_venom registrado em hl-collectibles, inventory-grid-service e item-catalog com ícone real no disco', () => {
    const entry = HL_COLLECTIBLES.find((item) => item.name === 'acromantula_venom');
    assert.ok(entry, 'acromantula_venom precisa existir em HL_COLLECTIBLES');
    assert.equal(entry.label, 'Veneno de Acromântula');
    assert.equal(entry.category, 'Ingredientes & Outros');
    assert.equal(entry.rarity, 'arcane');
    assert.equal(entry.w, 1);
    assert.equal(entry.h, 2);
    assert.equal(entry.rotatable, true);
    assert.ok(entry.referenceValue > 0);
    assert.ok(Array.isArray(entry.nativePatterns) && entry.nativePatterns.length > 0);

    // Ícone deve existir de fato no disco e ser distinto de spider_fang (information scent)
    const venomIconPath = resolveResourceUrlToDisk(entry.icon);
    assert.equal(fs.existsSync(venomIconPath), true, `Ícone ausente no disco: ${venomIconPath}`);
    const fangEntry = HL_COLLECTIBLES.find((item) => item.name === 'spider_fang');
    assert.notEqual(entry.icon, fangEntry.icon, 'Veneno e presa de aranha devem ter ícones distintos');

    const { api, gridSvc, registeredCollectibles } = buildRealItemRegistry();
    // moonstone já resolve para native:moonstone (nativeId 'Moonstone') no hmp-inventory real;
    // os demais 45 coletáveis (incluindo acromantula_venom) são registrados por viccs-ui.
    assert.equal(registeredCollectibles, HL_COLLECTIBLES.length - 1);
    assert.equal(api.items.get('moonstone')?.name, 'native:moonstone');
    for (const collectible of HL_COLLECTIBLES) {
        assert.ok(api.items.get(collectible.name), `Coletável '${collectible.name}' deve resolver em hmp-inventory`);
    }
    const regDef = api.items.get('acromantula_venom');
    assert.ok(regDef, 'inventory-grid-service deve registrar acromantula_venom em hmp-inventory');
    assert.equal(regDef.resource, 'viccs-ui');
    assert.equal(regDef.label, 'Veneno de Acromântula');
    assert.equal(regDef.icon, entry.icon);

    const spec = GridEngine.resolveItemSpec({ source: 'custom', name: 'acromantula_venom', category: entry.category }, gridSvc.getConfig());
    assert.equal(spec.w, 1);
    assert.equal(spec.h, 2);
    assert.equal(spec.weightKg, entry.weightKg);
    assert.equal(spec.rarity, 'arcane');
    assert.equal(spec.category, 'Ingredientes & Outros');

    const uiMeta = ItemCatalog.resolveItemMeta('acromantula_venom', ItemCatalog.getCatalog());
    assert.equal(uiMeta.unknown, false);
    assert.equal(uiMeta.label, entry.label);
    assert.equal(uiMeta.category, entry.category);
    assert.equal(uiMeta.rarity, entry.rarity);
    assert.equal(uiMeta.icon, entry.icon);
});

test('varredura completa de TODAS as loot tables (config/default.json, server/data/viccs-zones.json e shared/constants.js)', () => {
    const { api } = buildRealItemRegistry();
    const uiCatalog = ItemCatalog.getCatalog();
    const uiIds = new Set(uiCatalog.map((item) => item.id));

    const checks = [
        ...collectLootItemIdsFromZonesConfig(defaultZonesConfig).map((r) => ({ file: 'config/default.json', ...r })),
        ...collectLootItemIdsFromZonesConfig(dataZonesConfig).map((r) => ({ file: 'server/data/viccs-zones.json', ...r })),
        ...ARCHETYPE_PRESETS.flatMap((a) => (a.lootTable || []).map((l) => ({
            file: 'shared/constants.js',
            zoneId: 'preset',
            source: `ARCHETYPE_PRESETS:${a.id}`,
            itemId: l.itemId,
        }))),
        ...RESOURCE_PROP_PRESETS.map((r) => ({
            file: 'shared/constants.js',
            zoneId: 'preset',
            source: `RESOURCE_PROP_PRESETS:${r.id}`,
            itemId: r.itemId,
        })),
    ];

    assert.ok(checks.length > 0, 'Varredura não pode ser vazia');

    const missingInRegistry = [];
    const missingInUiCatalog = [];
    const uniqueIds = new Set();

    for (const ref of checks) {
        uniqueIds.add(ref.itemId);
        const found = api.items.get(ref.itemId) || api.items.get(`native:${ref.itemId}`);
        if (!found) missingInRegistry.push(`${ref.file} [${ref.zoneId}/${ref.source}] -> ${ref.itemId}`);
        if (!uiIds.has(ref.itemId)) missingInUiCatalog.push(`${ref.file} [${ref.zoneId}/${ref.source}] -> ${ref.itemId}`);
    }

    assert.deepEqual(missingInRegistry, [], `itemIds sem registro real:\n${missingInRegistry.join('\n')}`);
    assert.deepEqual(missingInUiCatalog, [], `itemIds ausentes em ui/item-catalog.js:\n${missingInUiCatalog.join('\n')}`);
    assert.ok(uniqueIds.has('acromantula_venom'));
    assert.ok(uniqueIds.has('spider_fang'));
    assert.ok(uniqueIds.has('moonstone'));

    // Todos os ícones em HL_COLLECTIBLES e STATIC_ITEM_CATALOG existem no disco
    for (const item of HL_COLLECTIBLES) {
        assert.equal(fs.existsSync(resolveResourceUrlToDisk(item.icon)), true, `Ícone ausente em HL_COLLECTIBLES: ${item.name} -> ${item.icon}`);
    }
    for (const item of ItemCatalog.STATIC_ITEM_CATALOG) {
        assert.equal(fs.existsSync(resolveResourceUrlToDisk(item.icon)), true, `Ícone ausente em STATIC_ITEM_CATALOG: ${item.id} -> ${item.icon}`);
    }
});

for (const [label, cfg] of [
    ['config/default.json', defaultZonesConfig],
    ['server/data/viccs-zones.json', dataZonesConfig],
]) {
    test(`forbidden_forest_spider_hollow (${label}) entrega acromantula_venom via procedural-engine.js sem erro unknown_item`, async () => {
        const { api, addedLog } = buildRealItemRegistry();
        const loggerErrors = [];
        const notifications = [];
        const emitted = [];
        const spawnedNpcs = [];

        const zm = createZoneManager({
            config: cfg,
            events: { emit: (name, payload) => emitted.push({ name, payload }) },
            database: null,
            logger: null,
        });
        zm.loadInitialZones(cfg.zones);

        const player = {
            id: 77,
            connected: true,
            virtualWorld: 0,
            position: { x: -41000, y: 20500, z: -85296 },
            emit: () => {},
            inventory: {
                patch: (_ops, _opts, cb) => cb?.(null, { revision: 1, rows: 1 }),
            },
        };
        zm.tickPlayers([player]);

        const engine = createProceduralEngine({
            resourceName: 'viccs-zones',
            config: {
                ...cfg,
                engine: { ...cfg.engine, groundTraceTimeoutMs: 25 },
            },
            zoneManager: zm,
            events: { emit: (name, payload) => emitted.push({ name, payload }) },
            getOptApi: (name) => {
                if (name === 'hmp-inventory') return api;
                if (name === 'hmp-world') return { environment: { state: () => ({ hour: 23 }) } }; // ativa Matriarca (night)
                if (name === 'hmp-npcs') {
                    return {
                        catalog: { has: () => true },
                        spawn: (opts) => {
                            const npc = { id: 500 + spawnedNpcs.length, ...opts };
                            spawnedNpcs.push(npc);
                            return npc;
                        },
                        destroy: () => true,
                    };
                }
                if (name === 'viccs-ui') {
                    return {
                        notify: (_p, note) => notifications.push(note),
                        audioCue: () => {},
                    };
                }
                return null;
            },
            resolveOnlinePlayer: (id) => (Number(id) === player.id ? player : null),
            logger: {
                debug: () => {},
                info: () => {},
                warn: () => {},
                error: (msg) => loggerErrors.push(String(msg)),
            },
            rng: () => 0.05, // garante roll <= 0.20 (drop de acromantula_venom nas operárias e 100% na matriarca)
        });

        await engine.tickProcedural([player]);
        assert.ok(spawnedNpcs.length >= 2, 'Deve spawnar operárias e a Matriarca noturna');

        for (const npc of spawnedNpcs) {
            assert.equal(engine.onNpcDied(npc.id, player), true);
        }
        await new Promise((r) => setTimeout(r, 40));

        assert.deepEqual(loggerErrors, [], `Não deveria haver erros (ex.: unknown_item), recebeu: ${loggerErrors.join('; ')}`);

        const venomAdds = addedLog.filter((a) => a.name === 'acromantula_venom');
        const fangAdds = addedLog.filter((a) => a.name === 'spider_fang');
        assert.ok(venomAdds.length >= 2, `Esperava entregas de acromantula_venom para operárias e matriarca, recebeu ${JSON.stringify(addedLog)}`);
        assert.ok(fangAdds.length >= 1, `Esperava entregas de spider_fang, recebeu ${JSON.stringify(addedLog)}`);

        const killEvents = emitted.filter((e) => e.name === 'viccs:zones:proceduralMobKilled');
        assert.equal(killEvents.length, spawnedNpcs.length);
        for (const ev of killEvents) {
            assert.equal(ev.payload.failedDrops, undefined, `Kill não deve ter failedDrops: ${JSON.stringify(ev.payload)}`);
        }
        assert.ok(notifications.some((n) => n.tone === 'reward' && n.description.includes('Veneno de Acromântula')));
    });
}

test('events.js buildDashboardSnapshot expõe presets.items agregando hl-collectibles + hmp-inventory curados e degradando com segurança', () => {
    const { api } = buildRealItemRegistry();
    // Adiciona item nativo NÃO curado (ex.: gear bruto do Framework) para garantir que não polua o seletor
    api.items.register({
        name: 'native:outfit_random_framework_01',
        nativeId: 'Outfit_Random_Framework_01',
        label: 'Random Gear',
        category: 'Gear',
        maxStack: 1,
        native: true,
        resource: 'hmp-inventory',
    });

    const zm = createZoneManager({
        config: defaultZonesConfig,
        events: createFakeEvents(),
        database: null,
        logger: null,
    });
    zm.loadInitialZones(defaultZonesConfig.zones);

    const makeEventsApi = ({ getOptApi, loadHlCollectibles } = {}) => registerServerEvents({
        resourceName: 'viccs-zones',
        events: createFakeEvents(),
        hmp: createFakeHmp(),
        zoneManager: zm,
        proceduralEngine: {
            getZoneRuntimeStats: () => ({ active: false, mobsAlive: 0, nodesAlive: 0 }),
            handleGroundTraceResult: () => {},
            hibernateZone: () => {},
            onNpcDied: () => false,
            handleSpellCastOnNodes: () => false,
        },
        hasDashboardAccess: async () => ({ allowed: true, roleLabel: 'Admin' }),
        resolveOnlinePlayer: () => null,
        getOptApi,
        logger: null,
        ...(loadHlCollectibles ? { loadHlCollectibles } : {}),
    });

    // Regra #4: events.js não pode fazer require cross-resource para outro resource
    const eventsSrc = fs.readFileSync(path.join(__dirname, '../server/events.js'), 'utf8');
    assert.equal(/require\(['"]\.\.\/\.\.\/viccs-ui/.test(eventsSrc), false, 'events.js não deve usar require cross-resource');

    // Cenário 1: runtime real via hmp-inventory.items.list() (já contém os 45 coletáveis registrados por viccs-ui + curados hmp-inventory + custom)
    const fullApi = makeEventsApi({
        getOptApi: (name) => (name === 'hmp-inventory' ? api : null),
    });
    const fullSnap = fullApi.buildDashboardSnapshot();
    assert.ok(Array.isArray(fullSnap.presets.items));
    const byId = new Map(fullSnap.presets.items.map((item) => [item.id, item]));

    assert.equal(byId.get('acromantula_venom')?.label, 'Veneno de Acromântula');
    assert.equal(byId.get('acromantula_venom')?.source, 'viccs-ui');
    assert.equal(byId.get('spider_fang')?.source, 'viccs-ui');
    assert.equal(byId.get('focus_potion')?.source, 'hmp-inventory');
    assert.equal(byId.get('galleons')?.source, 'hmp-inventory');
    assert.equal(byId.has('native:focus_potion'), false, 'Não deve duplicar itens com prefixo native:');
    assert.equal(byId.has('native:moonstone'), false, 'Não deve duplicar moonstone com prefixo native:');
    assert.equal(byId.has('moonstone'), true, 'moonstone curado deve aparecer sem prefixo native:');
    assert.equal(byId.has('sealed_letter'), true, 'Itens custom de server/data/hmp-inventory.json devem aparecer');
    assert.equal(byId.has('evidence_bag'), true);
    assert.equal(byId.has('magic_bag_expander'), true);
    assert.equal(byId.has('outfit_random_framework_01'), false, 'Gear nativo não curado não deve poluir presets.items');

    // Compatibilidade direta com viccs-zones/ui/item-catalog.js:getCatalog(state.presets.items)
    const mergedUiCatalog = ItemCatalog.getCatalog(fullSnap.presets.items);
    const mergedVenom = ItemCatalog.resolveItemMeta('acromantula_venom', mergedUiCatalog);
    assert.equal(mergedVenom.unknown, false);
    assert.equal(mergedVenom.label, 'Veneno de Acromântula');
    assert.equal(mergedVenom.rarity, 'arcane', 'Deve preservar raridade estática quando hmp-inventory omite rarity');
    assert.equal(ItemCatalog.resolveItemMeta('felix_felicis', mergedUiCatalog).rarity, 'arcane', 'Deve preservar raridade estática quando hmp-inventory omite rarity');
    assert.equal(ItemCatalog.resolveItemMeta('sealed_letter', mergedUiCatalog).unknown, false);

    // Cenário 2: API opcional viccs-ui.collectibles disponível mesmo com hmp-inventory indisponível (sem require cross-resource)
    const uiOnlyApi = makeEventsApi({
        getOptApi: (name) => {
            if (name === 'viccs-ui') return { collectibles: HL_COLLECTIBLES };
            throw new Error('hmp-inventory offline');
        },
    });
    const uiOnlySnap = uiOnlyApi.buildDashboardSnapshot();
    assert.equal(uiOnlySnap.presets.items.length, HL_COLLECTIBLES.length);
    const uiOnlyVenom = uiOnlySnap.presets.items.find((item) => item.id === 'acromantula_venom');
    assert.equal(uiOnlyVenom?.source, 'hl-collectibles');
    assert.equal(uiOnlyVenom?.rarity, 'arcane');
    const fallbackWithUiOnly = ItemCatalog.getCatalog(uiOnlySnap.presets.items);
    assert.equal(ItemCatalog.resolveItemMeta('galleons', fallbackWithUiOnly).unknown, false, 'Fallback offline mantém curados hmp-inventory');

    // Cenário 3: hmp-inventory e viccs-ui indisponíveis -> presets.items = [] e fallback offline intacto
    const offlineApi = makeEventsApi({
        getOptApi: () => null,
    });
    const offlineSnap = offlineApi.buildDashboardSnapshot();
    assert.deepEqual(offlineSnap.presets.items, []);
    const offlineCatalog = ItemCatalog.getCatalog(offlineSnap.presets.items);
    assert.equal(offlineCatalog.length, ItemCatalog.STATIC_ITEM_CATALOG.length);
    assert.equal(ItemCatalog.resolveItemMeta('acromantula_venom', offlineCatalog).unknown, false);

    // Cenário 4: loadHlCollectibles injetável lança erro -> degradação segura sem exceção
    const throwApi = makeEventsApi({
        getOptApi: () => null,
        loadHlCollectibles: () => { throw new Error('falha injetada'); },
    });
    assert.deepEqual(throwApi.buildDashboardSnapshot().presets.items, []);
});
