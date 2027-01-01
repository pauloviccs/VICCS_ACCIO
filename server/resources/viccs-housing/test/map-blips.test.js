'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    HOUSING_BLIP_PREFIX,
    hasVerifiedCoords,
    createHousingMapBlips,
} = require('../server/map-blips.js');

function makeSampleCatalog() {
    return {
        hubNpcs: [
            {
                id: 'housing_shop',
                label: 'Mercado de Mobílias · Hogsmeade',
                description: 'Compra de móveis e decoração.',
                areaId: 'Overland',
                coordsStatus: 'verified',
                position: { x: 385297.123, y: -521734.456, z: -81896.8 },
            },
            {
                id: 'housing_broker',
                label: 'Corretor de Moradias · Hogsmeade',
                description: 'Aluguel e compra de casas.',
                areaId: 'Overland',
                coordsStatus: 'verified',
                position: { x: 385400, y: -521600, z: -81890 },
            },
            {
                id: 'housing_shop_unverified',
                role: 'shop',
                label: 'Loja Sem Coords',
                coordsStatus: 'pending',
                position: { x: 1, y: 2, z: 3 },
            },
        ],
        villages: [
            {
                id: 'hogsmeade_west',
                label: 'Vila Oeste de Hogsmeade',
                regionId: 'FT_CentralHogsmeade',
                areaId: 'Overland',
                coordsStatus: 'verified',
                position: { x: 382000, y: -520000, z: -81500 },
            },
            {
                id: 'unverified_village',
                label: 'Vila Pendente',
                coordsStatus: 'estimated',
                position: { x: 100, y: 200, z: 300 },
            },
            {
                id: 'nan_village',
                label: 'Vila NaN',
                coordsStatus: 'verified',
                position: { x: 100, y: Number.NaN, z: 300 },
            },
            {
                id: 'string_coord_village',
                label: 'Vila String',
                coordsStatus: 'verified',
                position: { x: '100', y: 200, z: 300 },
            },
        ],
        lots: [
            {
                id: 'lot_01',
                label: 'Lote 01 · Hogsmeade',
                tierId: 'cottage_entry',
                areaId: 'Overland',
                coordsStatus: 'verified',
                available: true,
                position: { x: 382150, y: -520120, z: -81500 },
            },
            {
                id: 'lot_sold',
                label: 'Lote Vendido',
                coordsStatus: 'verified',
                status: 'sold',
                position: { x: 382200, y: -520150, z: -81500 },
            },
            {
                id: 'lot_unverified',
                label: 'Lote Pendente',
                coordsStatus: 'unverified',
                position: { x: 382300, y: -520200, z: -81500 },
            },
        ],
    };
}

test('hasVerifiedCoords strictly rejects non-verified and non-numeric positions', () => {
    assert.equal(hasVerifiedCoords({ coordsStatus: 'verified', position: { x: 0, y: 0, z: 0 } }), true);
    assert.equal(hasVerifiedCoords({ coordsStatus: 'pending', position: { x: 1, y: 2, z: 3 } }), false);
    assert.equal(hasVerifiedCoords({ coordsStatus: 'verified', position: { x: 1, y: 2 } }), false);
    assert.equal(hasVerifiedCoords({ coordsStatus: 'verified', position: { x: 1, y: '2', z: 3 } }), false);
    assert.equal(hasVerifiedCoords({ coordsStatus: 'verified', position: { x: Number.POSITIVE_INFINITY, y: 0, z: 0 } }), false);
    assert.equal(hasVerifiedCoords(null), false);
});

test('buildBlipsList emits normalized verified blips only with exact schema', () => {
    const publisher = createHousingMapBlips({
        getConfig: () => ({
            featureToggles: { enabled: true },
            map: {
                enabled: true,
                showVillages: true,
                showAvailableLots: true,
                showShopNpc: true,
                showBrokerNpc: true,
                blipRadiusCm: 1200,
                houseIcon: 'house',
                shopIcon: 'shop',
            },
        }),
        villagesCatalog: makeSampleCatalog(),
    });

    const blips = publisher.buildBlipsList();
    assert.equal(blips.length, 4);

    const byId = new Map(blips.map((b) => [b.id, b]));
    assert.ok(byId.has('viccs_housing_npc_housing_shop'));
    assert.ok(byId.has('viccs_housing_npc_housing_broker'));
    assert.ok(byId.has('viccs_housing_village_hogsmeade_west'));
    assert.ok(byId.has('viccs_housing_lot_lot_01'));

    const shop = byId.get('viccs_housing_npc_housing_shop');
    assert.equal(shop.category, 'shop');
    assert.equal(shop.icon, 'shop');
    assert.equal(shop.color, '#5eead4');
    assert.equal(shop.x, 385297.12);
    assert.equal(shop.y, -521734.46);
    assert.equal(shop.z, -81896.8);
    assert.equal(shop.radiusCm, 1200);
    assert.equal(shop.audience, 'all');
    assert.equal(shop.enabled, true);
    assert.equal(shop.sourceType, 'housing');
    assert.equal(shop.areaId, 'Overland');

    const broker = byId.get('viccs_housing_npc_housing_broker');
    assert.equal(broker.category, 'house');
    assert.equal(broker.icon, 'house');
    assert.equal(broker.color, '#60a5fa');

    for (const blip of blips) {
        assert.ok(blip.id.startsWith(HOUSING_BLIP_PREFIX));
        for (const key of [
            'id', 'label', 'description', 'category', 'icon', 'color',
            'areaId', 'x', 'y', 'z', 'radiusCm', 'audience', 'enabled', 'sourceType',
        ]) {
            assert.ok(key in blip, `missing key ${key} on ${blip.id}`);
        }
    }
});

test('config toggles control each blip group independently and custom icons work', () => {
    const config = {
        map: {
            enabled: true,
            showVillages: false,
            showAvailableLots: false,
            showShopNpc: true,
            showBrokerNpc: false,
            blipRadiusCm: 99999, // clamped to 5000
            houseIcon: 'landmark',
            shopIcon: 'bank',
        },
    };
    const publisher = createHousingMapBlips({
        getConfig: () => config,
        villagesCatalog: makeSampleCatalog(),
    });

    const shopOnly = publisher.buildBlipsList();
    assert.equal(shopOnly.length, 1);
    assert.equal(shopOnly[0].id, 'viccs_housing_npc_housing_shop');
    assert.equal(shopOnly[0].icon, 'bank');
    assert.equal(shopOnly[0].radiusCm, 5000);

    config.map.enabled = false;
    assert.deepEqual(publisher.buildBlipsList(), []);
});

test('syncAll removes stale viccs_housing_* IDs, upserts active ones and emits viccs:map:housingBlipsUpdated', async () => {
    const config = {
        map: {
            enabled: true,
            showVillages: true,
            showAvailableLots: true,
            showShopNpc: true,
            showBrokerNpc: true,
            blipRadiusCm: 800,
        },
    };

    const upserted = [];
    const removed = [];
    const emitted = [];
    const store = new Map([
        ['viccs_housing_old_ghost', { id: 'viccs_housing_old_ghost' }],
        ['admin_blip_keep_me', { id: 'admin_blip_keep_me' }],
    ]);

    const blipsApi = {
        markers: {
            async list() {
                return Array.from(store.values());
            },
            async upsert(marker) {
                upserted.push(marker);
                store.set(marker.id, marker);
            },
            async remove(id) {
                removed.push(id);
                store.delete(id);
            },
        },
    };

    const events = {
        emit(name, payload) {
            emitted.push({ name, payload });
        },
    };

    const publisher = createHousingMapBlips({
        getConfig: () => config,
        villagesCatalog: makeSampleCatalog(),
        getBlipsApi: () => blipsApi,
        events,
    });

    const first = await publisher.syncAll();
    assert.equal(first.ok, true);
    assert.equal(first.count, 4);
    assert.equal(first.nativeSynced, true);
    assert.deepEqual(removed, ['viccs_housing_old_ghost']);
    assert.equal(upserted.length, 4);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].name, 'viccs:map:housingBlipsUpdated');
    assert.equal(emitted[0].payload.blips.length, 4);
    assert.equal(publisher.getBlips().length, 4);

    // Disable lots and broker and re-sync: stale IDs must be removed
    removed.length = 0;
    upserted.length = 0;
    config.map.showAvailableLots = false;
    config.map.showBrokerNpc = false;

    const second = await publisher.syncAll();
    assert.equal(second.count, 2);
    assert.equal(second.removed, 2);
    assert.ok(removed.includes('viccs_housing_lot_lot_01'));
    assert.ok(removed.includes('viccs_housing_npc_housing_broker'));
    assert.ok(!removed.includes('admin_blip_keep_me'));
    assert.equal(upserted.length, 2);
    assert.equal(emitted.length, 2);
    assert.equal(publisher.getBlips().length, 2);
});

test('syncAll safely falls back when blipsApi is missing and supports method-based catalog', async () => {
    const emitted = [];
    const methodCatalog = {
        getHubNpcs: () => [
            {
                id: 'housing_shop',
                label: 'Loja',
                coordsStatus: 'verified',
                position: { x: 10, y: 20, z: 30 },
            },
        ],
        listVillages: () => [
            {
                id: 'v1',
                label: 'Vila 1',
                coordsStatus: 'verified',
                position: { x: 40, y: 50, z: 60 },
                lots: [
                    {
                        id: 'nested_lot',
                        label: 'Lote Interno',
                        coordsStatus: 'verified',
                        position: { x: 45, y: 55, z: 60 },
                    },
                ],
            },
        ],
    };

    const publisher = createHousingMapBlips({
        getConfig: () => ({
            map: {
                enabled: true,
                showVillages: true,
                showAvailableLots: true,
                showShopNpc: true,
                showBrokerNpc: true,
            },
        }),
        villagesCatalog: methodCatalog,
        getBlipsApi: () => null,
        events: { emit: (name, payload) => emitted.push({ name, payload }) },
    });

    const result = await publisher.syncAll();
    assert.equal(result.ok, true);
    assert.equal(result.nativeSynced, false);
    assert.equal(result.count, 3);
    assert.equal(emitted[0].name, 'viccs:map:housingBlipsUpdated');
});

test('balance.manifest.json preserves all original fields and adds Mapa & Minimapa category', () => {
    const manifestPath = path.resolve(__dirname, '../config/balance.manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.hotReload, true);

    const byPath = new Map(manifest.fields.map((f) => [f.path, f]));
    // Original fields preserved
    assert.ok(byPath.has('featureToggles.enabled'));
    assert.ok(byPath.has('tiers.cottage_entry.maxProps'));
    assert.ok(byPath.has('score.harmonyTargetCategories'));

    // Required Mapa & Minimapa fields (defaults disabled to avoid pre-created NPC blips)
    const expected = [
        ['map.enabled', 'boolean', false],
        ['map.showVillages', 'boolean', true],
        ['map.showAvailableLots', 'boolean', true],
        ['map.showShopNpc', 'boolean', false],
        ['map.showBrokerNpc', 'boolean', false],
        ['map.blipRadiusCm', 'number', 800],
        ['map.houseIcon', 'string', 'house'],
        ['map.shopIcon', 'string', 'shop'],
    ];

    for (const [fieldPath, type, defVal] of expected) {
        const f = byPath.get(fieldPath);
        assert.ok(f, `missing manifest field ${fieldPath}`);
        assert.equal(f.category, 'Mapa & Minimapa');
        assert.equal(f.type, type);
        assert.equal(f.default, defVal);
    }

    const radius = byPath.get('map.blipRadiusCm');
    assert.equal(radius.min, 100);
    assert.equal(radius.max, 5000);
    assert.equal(radius.step, 100);
    assert.equal(radius.unit, 'cm');
});

test('integration: real createVillagesCatalog emits 0 blips and does not publish pre-created NPCs', async () => {
    const { createVillagesCatalog } = require('../server/villages.js');
    const os = require('node:os');
    const tmpOverride = path.join(os.tmpdir(), `viccs-housing-villages-test-${Date.now()}.json`);
    const villagesCatalog = createVillagesCatalog({
        defaultPath: path.resolve(__dirname, '../config/villages.default.json'),
        overridePath: tmpOverride,
        logger: { log() {}, warn() {}, error() {} },
    });
    villagesCatalog.load();

    const emitted = [];
    const upserted = [];
    const publisher = createHousingMapBlips({
        getConfig: () => ({
            featureToggles: { enabled: true },
        }),
        villagesCatalog,
        getBlipsApi: () => ({
            markers: {
                async list() { return []; },
                async upsert(m) { upserted.push(m); },
                async remove() {},
            },
        }),
        events: { emit: (name, payload) => emitted.push({ name, payload }) },
        logger: { log() {}, warn() {}, error() {} },
    });

    assert.deepEqual(publisher.buildBlipsList(), []);
    const res = await publisher.syncAll();
    assert.equal(res.count, 0);
    assert.equal(upserted.length, 0);
    assert.equal(emitted.length, 0);

    // Even if map flags are turned on, empty hub.npcs yields 0 NPC blips
    const enabledPublisher = createHousingMapBlips({
        getConfig: () => ({
            featureToggles: { enabled: true },
            map: {
                enabled: true,
                showVillages: true,
                showAvailableLots: true,
                showShopNpc: true,
                showBrokerNpc: true,
                blipRadiusCm: 800,
                houseIcon: 'house',
                shopIcon: 'shop',
            },
        }),
        villagesCatalog,
        getBlipsApi: () => null,
        events: null,
        logger: { log() {}, warn() {}, error() {} },
    });
    assert.deepEqual(enabledPublisher.buildBlipsList(), []);
});

test('integration: registerHousingCommands uses command.createRouter + chatCommand + async getPlayerRoleInfo', async () => {
    const { registerHousingCommands } = require('../server/commands.js');
    const handlers = new Map();
    const listeners = new Map();
    let syncCount = 0;
    let pinCall = null;

    const fakeHmpLib = {
        command: {
            createRouter() {
                return {
                    register(name, spec, fn) {
                        handlers.set(name, { spec, fn });
                    },
                    async handle(player, message, cmd, args) {
                        const entry = handlers.get(cmd);
                        if (!entry) return false;
                        const replies = [];
                        const res = await entry.fn({
                            player,
                            args,
                            reply: (m) => replies.push(m),
                        });
                        player._replies = replies;
                        player._lastCmdRes = res;
                        return true;
                    },
                };
            },
        },
    };
    const fakeEvents = {
        on(ev, fn) {
            listeners.set(ev, fn);
        },
    };
    const fakeCore = {
        roles: {
            async getPlayerRoleInfo(player) {
                return player.id === 99 ? { role: 'admin', isStaff: true } : { role: 'player', isStaff: false };
            },
        },
    };
    const fakeCatalog = {
        pinPosition(payload) {
            pinCall = payload;
            return { villageId: payload.villageId, position: payload.position };
        },
    };
    const fakeBlips = {
        async syncAll() {
            syncCount += 1;
        },
    };

    registerHousingCommands({
        config: { commands: { hub: 'moradia', decorate: 'decorar', shop: 'lojamoveis' } },
        openHub: async () => {},
        openShop: async () => {},
        openDecorate: async () => {},
        villagesCatalog: fakeCatalog,
        mapBlips: fakeBlips,
        viccsCore: fakeCore,
        hmpLib: fakeHmpLib,
        events: fakeEvents,
        getOptApi: () => null,
        logger: { log() {}, warn() {}, error() {} },
    });

    assert.equal(listeners.has('chatCommand'), true);
    assert.equal(handlers.has('housingpin'), true);
    assert.equal(handlers.has('moradia'), true);
    const chatCommand = listeners.get('chatCommand');

    const regularPlayer = { id: 1, name: 'Aluno', position: { x: 385000, y: -520000, z: -81000 } };
    await chatCommand(regularPlayer, '/housingpin vila_ribeirinha', 'housingpin', ['vila_ribeirinha']);
    assert.equal(regularPlayer._lastCmdRes?.code, 'forbidden');
    assert.equal(pinCall, null);

    const adminPlayer = { id: 99, name: 'Staff', position: { x: 385000, y: -520000, z: -81000 } };
    await chatCommand(adminPlayer, '/housingpin vila_ribeirinha', 'housingpin', ['vila_ribeirinha']);
    assert.equal(adminPlayer._lastCmdRes?.ok, true);
    assert.equal(pinCall?.villageId, 'vila_ribeirinha');
    assert.equal(syncCount, 1);
});
