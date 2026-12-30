'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createZoneManager } = require('../server/zone-manager');
const { createProceduralEngine } = require('../server/procedural-engine');
const defaultConfig = require('../config/default.json');

function createLoggerSpy() {
    const entries = { debug: [], info: [], warn: [], error: [] };
    return {
        entries,
        debug: (msg) => entries.debug.push(String(msg)),
        info: (msg) => entries.info.push(String(msg)),
        warn: (msg) => entries.warn.push(String(msg)),
        error: (msg) => entries.error.push(String(msg)),
    };
}

function createFakeRegistry(defs = []) {
    const byName = new Map();
    const byNative = new Map();
    const byAlias = new Map();
    for (const def of defs) {
        const name = String(def.name).toLowerCase();
        byName.set(name, def);
        if (def.nativeId) byNative.set(String(def.nativeId).toLowerCase(), name);
        for (const alias of (def.aliases || [])) byAlias.set(String(alias).toLowerCase(), name);
    }
    return {
        get(raw) {
            const key = String(raw || '').toLowerCase();
            return byName.get(key)
                || byName.get(byAlias.get(key) || '')
                || byName.get(byNative.get(key) || '')
                || null;
        },
        fromNative(id) {
            const mapped = byNative.get(String(id || '').toLowerCase());
            return mapped ? byName.get(mapped) || null : null;
        },
    };
}

const SAMPLE_CATALOG = [
    { name: 'native:moonstone', nativeId: 'Moonstone', native: true, holder: 'ResourceInventory' },
    { name: 'native:galleons', nativeId: 'Knuts', aliases: ['native:knuts'], native: true, holder: 'ResourceInventory' },
    { name: 'native:wiggenweld_potion', nativeId: 'WoundCleaning', native: true, holder: 'HealthPotionStorage' },
    { name: 'spider_fang', nativeId: null, native: false, holder: null },
];

function makeTestHarness({
    zones = defaultConfig.zones,
    patchFn,
    hmpInventory,
    rng = () => 0.1,
    patchTimeoutMs = 4000,
    extraConfig = {},
} = {}) {
    const emitted = [];
    const notifications = [];
    const audioCues = [];
    const interactNodes = new Map();
    const spawnedNpcs = [];
    const logger = createLoggerSpy();

    const zm = createZoneManager({
        config: defaultConfig,
        events: { emit: (n, p) => emitted.push({ n, p }) },
        database: null,
        logger: null,
    });
    zm.loadInitialZones(zones);

    const player = {
        id: 42,
        connected: true,
        virtualWorld: 0,
        position: { x: -41000, y: 20500, z: -85296 },
        emit: () => {},
        inventory: patchFn === null ? undefined : {
            patch: patchFn || ((ops, _opts, cb) => cb?.(null, { revision: 1, rows: ops.length })),
        },
    };
    zm.tickPlayers([player]);

    const engine = createProceduralEngine({
        resourceName: 'viccs-zones',
        config: {
            ...defaultConfig,
            engine: {
                ...defaultConfig.engine,
                groundTraceTimeoutMs: 40,
                inventoryPatchTimeoutMs: patchTimeoutMs,
            },
            ...extraConfig,
        },
        zoneManager: zm,
        events: { emit: (n, p) => emitted.push({ n, p }) },
        getOptApi: (name) => {
            if (name === 'hmp-inventory') return hmpInventory ?? null;
            if (name === 'hmp-npcs') {
                return {
                    catalog: { has: () => true },
                    spawn: (input) => {
                        const npc = { id: 900 + spawnedNpcs.length, ...input };
                        spawnedNpcs.push(npc);
                        return npc;
                    },
                    destroy: () => true,
                    setVirtualWorld: () => true,
                    movement: { along: () => true, setIdle: () => true },
                };
            }
            if (name === 'hmp-interact') {
                return {
                    register: (def) => {
                        interactNodes.set(def.id, def);
                        return () => interactNodes.delete(def.id);
                    },
                    unregister: (id) => interactNodes.delete(id),
                };
            }
            if (name === 'hmp-world') return { environment: { state: () => ({ hour: 22 }) } };
            if (name === 'viccs-ui') {
                return {
                    notify: (_p, payload) => notifications.push(payload),
                    audioCue: (_p, cue) => audioCues.push(cue),
                };
            }
            return null;
        },
        resolveOnlinePlayer: (id) => (Number(id) === player.id ? player : null),
        logger,
        rng,
    });

    return { engine, player, logger, emitted, notifications, audioCues, interactNodes, spawnedNpcs };
}

test('player.inventory.patch receives itemId (not name) for native items and friendly aliases', async () => {
    const patchCalls = [];
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: { add: async () => { throw new Error('should not fall back'); } },
    };
    const { engine, player } = makeTestHarness({
        hmpInventory: hmpInv,
        patchFn: (ops, _opts, cb) => {
            patchCalls.push(...ops);
            cb(null, { revision: 1, rows: ops.length });
        },
    });

    assert.equal(await engine.giveInventoryItems(player, 'moonstone', 3, 'Veio'), true);
    assert.equal(await engine.giveInventoryItems(player, 'galleons', 15, 'Bau'), true);
    assert.equal(await engine.giveInventoryItems(player, 'wiggenweld_potion', 1, 'Chefe'), true);

    assert.deepEqual(patchCalls, [
        { op: 'give', itemId: 'Moonstone', count: 3 },
        { op: 'give', itemId: 'Knuts', count: 15 },
        { op: 'give', itemId: 'WoundCleaning', count: 1 },
    ]);
    for (const op of patchCalls) {
        assert.equal('name' in op, false, 'patch op must use itemId, never name');
    }
});

test('patch callback error is logged and falls back to hmp-inventory.inventory.add', async () => {
    const fallbackCalls = [];
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: {
            add: async (_p, itemName, count) => {
                fallbackCalls.push({ itemName, count });
                return count;
            },
        },
    };
    const { engine, player, logger } = makeTestHarness({
        hmpInventory: hmpInv,
        patchFn: (_ops, _opts, cb) => {
            setImmediate(() => cb(new Error('NATIVE_APPLY_FAILED')));
        },
    });

    const res = await engine.grantInventoryItems(player, 'moonstone', 4, 'Veio de Pedra da Lua');
    assert.equal(res.ok, true);
    assert.equal(res.via, 'hmp-inventory:add');
    assert.deepEqual(fallbackCalls, [{ itemName: 'native:moonstone', count: 4 }]);
    assert.ok(logger.entries.warn.some((line) => line.includes('NATIVE_APPLY_FAILED')));
});

test('patch callback error falls back to hmp-inventory.native.give when inventory.add is unavailable', async () => {
    const nativeGiveCalls = [];
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        native: {
            give: async (_p, itemName, count) => {
                nativeGiveCalls.push({ itemName, count });
                return count;
            },
        },
    };
    const { engine, player, logger } = makeTestHarness({
        hmpInventory: hmpInv,
        patchFn: (_ops, _opts, cb) => cb({ message: 'catalog_rejected' }),
    });

    const res = await engine.grantInventoryItems(player, 'galleons', 12);
    assert.equal(res.ok, true);
    assert.equal(res.via, 'hmp-inventory:native.give');
    assert.deepEqual(nativeGiveCalls, [{ itemName: 'native:galleons', count: 12 }]);
    assert.ok(logger.entries.warn.some((line) => line.includes('catalog_rejected')));
});

test('unknown itemId fails loudly without calling patch or fallback and keeps node in world', async () => {
    let patchCalled = false;
    let addCalled = false;
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: {
            add: async () => { addCalled = true; return 1; },
        },
    };
    const zones = {
        test_unknown_zone: {
            label: 'Zona Teste',
            type: 'sphere',
            virtualWorld: 0,
            center: { x: -41000, y: 20500, z: -85296 },
            radius: 2000,
            minZ: -86000,
            maxZ: -84000,
            proceduralResources: [{
                nodePoolId: 'bad_pool',
                label: 'Veio Quebrado',
                maxNodes: 1,
                hitsRequired: 1,
                harvestMethod: 'interact',
                variants: [{
                    weight: 100,
                    propAsset: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C',
                    itemId: 'acromantula_venom',
                    minYield: 1,
                    maxYield: 2,
                }],
            }],
        },
    };

    const { engine, player, logger, emitted, notifications, audioCues, interactNodes } = makeTestHarness({
        zones,
        hmpInventory: hmpInv,
        patchFn: () => { patchCalled = true; },
    });

    await engine.tickProcedural([player]);
    assert.equal(interactNodes.size, 1);
    const nodeDef = Array.from(interactNodes.values())[0];

    nodeDef.handler({ player });
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(patchCalled, false, 'must not call native patch for unknown itemId');
    assert.equal(addCalled, false, 'must not call inventory.add for unknown itemId');
    assert.equal(interactNodes.size, 1, 'node must stay in world when grant fails');
    assert.equal(emitted.some((e) => e.n === 'viccs:zones:resourceHarvested'), false);
    assert.equal(audioCues.includes('uiConfirm'), false);
    assert.ok(logger.entries.error.some((line) => line.includes('acromantula_venom')));
    assert.ok(notifications.some((n) => n.tone === 'error' && n.description.includes('permaneceu no mundo')));
});

test('custom non-native item bypasses player.inventory.patch and delivers via hmp-inventory.inventory.add', async () => {
    let patchCalled = false;
    const addCalls = [];
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: {
            add: async (_p, itemName, count) => {
                addCalls.push({ itemName, count });
                return count;
            },
        },
    };
    const { engine, player } = makeTestHarness({
        hmpInventory: hmpInv,
        patchFn: () => { patchCalled = true; },
    });

    const res = await engine.grantInventoryItems(player, 'spider_fang', 2, 'Acromântula');
    assert.equal(res.ok, true);
    assert.equal(res.via, 'hmp-inventory:add');
    assert.equal(patchCalled, false);
    assert.deepEqual(addCalls, [{ itemName: 'spider_fang', count: 2 }]);
});

test('failed patch AND failed fallback return false and keep node intact for retry', async () => {
    let failMode = true;
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: {
            add: async () => {
                if (failMode) throw new Error('DB_UNAVAILABLE');
                return 2;
            },
        },
    };
    const zones = {
        test_retry_zone: {
            label: 'Zona Retry',
            type: 'sphere',
            virtualWorld: 0,
            center: { x: -41000, y: 20500, z: -85296 },
            radius: 2000,
            minZ: -86000,
            maxZ: -84000,
            proceduralResources: [{
                nodePoolId: 'moon_pool',
                label: 'Veio Lunar',
                maxNodes: 1,
                hitsRequired: 1,
                harvestMethod: 'interact',
                variants: [{
                    weight: 100,
                    propAsset: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C',
                    itemId: 'moonstone',
                    minYield: 2,
                    maxYield: 2,
                }],
            }],
        },
    };

    const { engine, player, logger, emitted, interactNodes } = makeTestHarness({
        zones,
        hmpInventory: hmpInv,
        patchFn: (_ops, _opts, cb) => cb(new Error('PATCH_REJECTED')),
    });

    await engine.tickProcedural([player]);
    const nodeDef = Array.from(interactNodes.values())[0];

    // 1a tentativa falha: nó permanece no mundo
    nodeDef.handler({ player });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(interactNodes.size, 1);
    assert.equal(emitted.some((e) => e.n === 'viccs:zones:resourceHarvested'), false);
    assert.ok(logger.entries.warn.some((l) => l.includes('PATCH_REJECTED')));
    assert.ok(logger.entries.error.some((l) => l.includes('DB_UNAVAILABLE')));

    // 2a tentativa (fallback recuperado): paga uma vez e remove nó
    failMode = false;
    nodeDef.handler({ player });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(interactNodes.size, 0);
    assert.equal(emitted.filter((e) => e.n === 'viccs:zones:resourceHarvested').length, 1);
});

test('patch timeout does NOT fall back (prevents dupe faucet) and keeps node intact', async () => {
    let fallbackCalled = false;
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: {
            add: async () => {
                fallbackCalled = true;
                return 1;
            },
        },
    };
    const { engine, player, logger } = makeTestHarness({
        hmpInventory: hmpInv,
        patchTimeoutMs: 250,
        patchFn: () => {
            // Simula host que não responde callback a tempo
        },
    });

    const res = await engine.grantInventoryItems(player, 'moonstone', 1);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'patch_timeout');
    assert.equal(fallbackCalled, false, 'must never double-grant after ambiguous timeout');
    assert.ok(logger.entries.error.some((l) => l.includes('Timeout em player.inventory.patch')));
});

test('concurrent harvests on the same node pay at most once (harvestInFlight invariant)', async () => {
    let pendingCb = null;
    let grantCalls = 0;
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: { add: async () => 1 },
    };
    const zones = {
        test_dupe_zone: {
            label: 'Zona Dupe',
            type: 'sphere',
            virtualWorld: 0,
            center: { x: -41000, y: 20500, z: -85296 },
            radius: 2000,
            minZ: -86000,
            maxZ: -84000,
            proceduralResources: [{
                nodePoolId: 'single_node',
                label: 'Veio Único',
                maxNodes: 1,
                hitsRequired: 1,
                harvestMethod: 'spell_or_interact',
                requiredSpells: ['diffindo'],
                variants: [{
                    weight: 100,
                    propAsset: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C',
                    itemId: 'moonstone',
                    minYield: 2,
                    maxYield: 2,
                }],
            }],
        },
    };

    const { engine, player, emitted, interactNodes } = makeTestHarness({
        zones,
        hmpInventory: hmpInv,
        patchFn: (_ops, _opts, cb) => {
            grantCalls += 1;
            pendingCb = cb;
        },
    });

    await engine.tickProcedural([player]);
    const nodeDef = Array.from(interactNodes.values())[0];
    player.position = { ...nodeDef.position };

    // Dispara 3 tentativas concorrentes (interação + feitiços) enquanto o callback ainda não voltou
    nodeDef.handler({ player });
    nodeDef.handler({ player });
    assert.equal(engine.handleSpellCastOnNodes({ player, spell: 'Diffindo' }), false);

    assert.equal(grantCalls, 1, 'must issue exactly one grant while harvest is in flight');
    assert.equal(interactNodes.size, 1);

    pendingCb(null, { revision: 9 });
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(interactNodes.size, 0);
    assert.equal(emitted.filter((e) => e.n === 'viccs:zones:resourceHarvested').length, 1);
});

test('onNpcDied reports only granted drops, surfaces failed drops, and ignores duplicate death', async () => {
    const addCalls = [];
    const hmpInv = {
        items: createFakeRegistry(SAMPLE_CATALOG),
        inventory: {
            add: async (_p, itemName, count) => {
                addCalls.push({ itemName, count });
                return count;
            },
        },
    };
    const zones = {
        test_mob_zone: {
            label: 'Clareira Teste',
            type: 'sphere',
            virtualWorld: 0,
            center: { x: -41000, y: 20500, z: -85296 },
            radius: 2000,
            minZ: -86000,
            maxZ: -84000,
            proceduralMobs: [{
                spawnerId: 'spider_mix',
                displayName: 'Aranha Mista',
                archetypeId: 'Spider_Venomous',
                maxAlive: 1,
                lootTable: [
                    { itemId: 'spider_fang', chance: 1.0, min: 2, max: 2 },
                    { itemId: 'acromantula_venom', chance: 1.0, min: 1, max: 1 },
                ],
            }],
        },
    };

    const { engine, player, emitted, notifications, spawnedNpcs, logger } = makeTestHarness({
        zones,
        hmpInventory: hmpInv,
    });

    await engine.tickProcedural([player]);
    assert.equal(spawnedNpcs.length, 1);
    const mobId = spawnedNpcs[0].id;

    assert.equal(engine.onNpcDied(mobId, player), true);
    assert.equal(engine.onNpcDied(mobId, player), false, 'duplicate death must be rejected');

    await new Promise((r) => setTimeout(r, 40));

    assert.deepEqual(addCalls, [{ itemName: 'spider_fang', count: 2 }]);
    const killEvents = emitted.filter((e) => e.n === 'viccs:zones:proceduralMobKilled');
    assert.equal(killEvents.length, 1);
    assert.deepEqual(killEvents[0].p.drops, [{ itemId: 'spider_fang', amount: 2, via: 'hmp-inventory:add' }]);
    assert.equal(killEvents[0].p.failedDrops.length, 1);
    assert.equal(killEvents[0].p.failedDrops[0].itemId, 'acromantula_venom');
    assert.ok(logger.entries.error.some((l) => l.includes('acromantula_venom')));
    assert.ok(notifications.some((n) => n.tone === 'reward' && n.description.includes('+2x Presa de Aranha')));
    assert.ok(notifications.some((n) => n.tone === 'error' && n.description.includes('Veneno de Acromântula')));
});
