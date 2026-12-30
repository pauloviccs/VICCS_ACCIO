// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Frente B: Feedback de Coleta de Loot (Anti-Dupe)
// Arquivo: server/tests/fix-3012b-b-loot-feedback.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const coreDefaultConfig = require('../resources/viccs-core/config/default.json');
const {
    createNativeAdoptionBridge,
    DEFAULT_ENTRIES,
} = require('../resources/viccs-core/server/nativeAdoptionBridge');
const {
    createLootFeedbackService,
    formatLootItemLabel,
    formatLootSummary,
} = require('../resources/viccs-ui/server/loot-feedback-service');
const { HL_COLLECTIBLES } = require('../resources/viccs-ui/server/hl-collectibles');
const { createZoneManager } = require('../resources/viccs-zones/server/zone-manager');
const { createProceduralEngine } = require('../resources/viccs-zones/server/procedural-engine');
const zonesDefaultConfig = require('../resources/viccs-zones/config/default.json');

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/u;

function createMockLogger() {
    const logs = { debug: [], info: [], warn: [], error: [] };
    return {
        logs,
        debug: (m) => logs.debug.push(String(m)),
        info: (m) => logs.info.push(String(m)),
        warn: (m) => logs.warn.push(String(m)),
        error: (m) => logs.error.push(String(m)),
    };
}

function createMockEvents() {
    const listeners = new Map();
    return {
        listeners,
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
            return () => listeners.get(name)?.delete(fn);
        },
        off(name, fn) {
            listeners.get(name)?.delete(fn);
        },
        emit(name, ...args) {
            for (const fn of Array.from(listeners.get(name) || [])) fn(...args);
        },
    };
}

function createMockPlayer(id = 7, options = {}) {
    const items = Array.isArray(options.items) ? options.items.map((r) => ({ ...r })) : [];
    const state = { revision: Number.isSafeInteger(options.revision) ? options.revision : 1 };
    const adoptImpl = options.adoptImpl || ((_id, _opts, cb) => {
        state.revision += 1;
        cb(null, { revision: state.revision, rows: items.length + 1 });
    });
    return {
        player: {
            id,
            connected: options.connected !== false,
            virtualWorld: 0,
            position: options.position || { x: -41000, y: 20500, z: -85296 },
            emit: () => {},
            inventory: {
                get revision() { return state.revision; },
                set revision(v) { state.revision = v; },
                list: () => items.map((r) => ({ ...r })),
                has: (itemId, amount = 1) => items
                    .filter((r) => String(r.itemId).toLowerCase() === String(itemId).toLowerCase())
                    .reduce((acc, r) => acc + Number(r.count || 0), 0) >= amount,
                adoptNative: (adoptionId, opts, cb) => adoptImpl(adoptionId, opts, cb),
                patch: (ops, _opts, cb) => cb?.(null, { revision: ++state.revision, rows: ops.length }),
            },
        },
        items,
        state,
    };
}

test('allowlist: LeapingToadstool_Byproduct liberado, Spider_Fang fora e BroomDarkWizard1 desabilitado', () => {
    const find = (entries, itemId, holder) => entries.find(
        (e) => e.itemId.toLowerCase() === itemId.toLowerCase()
            && e.holder.toLowerCase() === holder.toLowerCase(),
    );

    for (const [label, entries] of [
        ['DEFAULT_ENTRIES', DEFAULT_ENTRIES],
        ['config/default.json', coreDefaultConfig.nativeAdoption.entries],
    ]) {
        const toad = find(entries, 'LeapingToadstool_Byproduct', 'ResourceInventory');
        assert.ok(toad, `${label} deve conter LeapingToadstool_Byproduct@ResourceInventory`);
        assert.equal(toad.enabled, true, `${label}: LeapingToadstool_Byproduct deve estar habilitado`);
        assert.equal(toad.uniqueOnly, false);
        assert.equal(toad.maxCount, 3);
        assert.equal(toad.maxPerWindow, 10);
        assert.equal(toad.windowMs, 60000);

        const fang = find(entries, 'Spider_Fang', 'ResourceInventory');
        assert.equal(fang, undefined, `${label}: Spider_Fang@ResourceInventory NAO pode estar na allowlist (anti-dupe)`);

        const broomStorage = find(entries, 'BroomDarkWizard1', 'BroomStorage');
        const broomActive = find(entries, 'BroomDarkWizard1', 'ActiveBroom');
        assert.ok(broomStorage && broomStorage.enabled === false, `${label}: BroomDarkWizard1@BroomStorage deve permanecer desabilitado`);
        assert.ok(broomActive && broomActive.enabled === false, `${label}: BroomDarkWizard1@ActiveBroom deve permanecer desabilitado`);
    }
});

test('nativeAdoptionBridge: onOutcome em adopted e rejected com cooldown, sem ruído interno nem BroomDarkWizard1', () => {
    let clock = 100000;
    const logger = createMockLogger();
    const outcomes = [];
    const bridge = createNativeAdoptionBridge({
        config: coreDefaultConfig.nativeAdoption,
        logger,
        now: () => clock,
        onOutcome: (payload) => outcomes.push(payload),
    });

    const { player } = createMockPlayer(10, {
        items: [{ itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 1 }],
    });

    // 1) Adoção legítima de LeapingToadstool_Byproduct
    const ok = bridge.handleDelta(player, {
        adoptionId: 'toad-1',
        sequence: 7,
        change: 2,
        reason: 'pickup',
        item: { itemId: 'LeapingToadstool_Byproduct', holder: 'ResourceInventory', count: 2 },
    });
    assert.equal(ok.accepted, true);
    assert.equal(outcomes.length, 1);
    assert.equal(outcomes[0].outcome, 'adopted');
    assert.equal(outcomes[0].itemId, 'LeapingToadstool_Byproduct');
    assert.equal(outcomes[0].holder, 'ResourceInventory');
    assert.equal(outcomes[0].count, 2);
    assert.equal(outcomes[0].reason, 'pickup');
    assert.equal(outcomes[0].sequence, 7);
    assert.equal(outcomes[0].adoptionId, 'toad-1');
    assert.equal(typeof outcomes[0].revision, 'number');

    // 2) Recusa not_allowlisted para Spider_Fang (fora da allowlist) -> emite 1x e respeita cooldown 10s
    bridge.handleDelta(player, {
        adoptionId: 'fang-1',
        change: 1,
        item: { itemId: 'Spider_Fang', holder: 'ResourceInventory', count: 1 },
    });
    bridge.handleDelta(player, {
        adoptionId: 'fang-2',
        change: 1,
        item: { itemId: 'Spider_Fang', holder: 'ResourceInventory', count: 1 },
    });
    assert.equal(outcomes.length, 2, 'segunda recusa dentro de 10s não deve disparar onOutcome');
    assert.equal(outcomes[1].outcome, 'rejected');
    assert.equal(outcomes[1].reason, 'not_allowlisted');
    assert.equal(outcomes[1].itemId, 'Spider_Fang');

    clock += 10001;
    bridge.handleDelta(player, {
        adoptionId: 'fang-3',
        change: 1,
        item: { itemId: 'Spider_Fang', holder: 'ResourceInventory', count: 1 },
    });
    assert.equal(outcomes.length, 3, 'apos 10s deve voltar a notificar');

    // 3) BroomDarkWizard1 desabilitado na política -> NÃO dispara onOutcome
    bridge.handleDelta(player, {
        adoptionId: 'broom-load',
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
    });
    assert.equal(outcomes.length, 3);

    // 4) Ruído interno -> NÃO dispara onOutcome
    bridge.handleDelta(player, {
        adoptionId: 'toad-1', // duplicate_adoption_id
        change: 1,
        item: { itemId: 'LeapingToadstool_Byproduct', holder: 'ResourceInventory', count: 1 },
    });
    bridge.handleDelta(player, {
        adoptionId: 'bad-neg',
        change: -1, // not_addition
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 },
    });
    bridge.handleDelta(player, null); // invalid_delta
    bridge.handleDelta(player, { adoptionId: '', item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 } }); // invalid_adoption_id
    bridge.handleDelta(player, { adoptionId: 'bad-item', item: { itemId: '', holder: 'ResourceInventory', count: 1 } }); // invalid_item
    bridge.handleDelta(player, { adoptionId: 'bad-cnt', item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 0 } }); // invalid_count
    assert.equal(outcomes.length, 3);

    // 5) Exceção em onOutcome nunca quebra o fluxo principal
    const boomBridge = createNativeAdoptionBridge({
        config: coreDefaultConfig.nativeAdoption,
        logger,
        onOutcome: () => { throw new Error('callback crash'); },
    });
    const safeRes = boomBridge.handleDelta(player, {
        adoptionId: 'safe-toad',
        change: 1,
        item: { itemId: 'LeapingToadstool_Byproduct', holder: 'ResourceInventory', count: 1 },
    });
    assert.equal(safeRes.accepted, true);
    assert.equal(boomBridge.getStats().adopted, 1);
    assert.ok(logger.logs.warn.some((l) => l.includes('callback crash')));
});

test('loot-feedback-service: labels PT-BR, reward para Galeões e itens, warning throttled e dedupe', () => {
    let clock = 50000;
    const events = createMockEvents();
    const logger = createMockLogger();
    const notifications = [];
    const onTakenListeners = new Set();

    const svc = createLootFeedbackService({
        events,
        getLootApi: () => ({
            lootables: {
                onTaken: (fn) => {
                    onTakenListeners.add(fn);
                    return () => onTakenListeners.delete(fn);
                },
            },
        }),
        getCatalogEntries: () => HL_COLLECTIBLES,
        notify: (_player, payload) => {
            notifications.push(payload);
            return true;
        },
        logger,
        now: () => clock,
        autoSuppressMs: 15000,
        failCooldownMs: 10000,
        dedupeTakeMs: 3000,
    });

    assert.equal(formatLootItemLabel('galleons'), 'Galeões');
    assert.equal(formatLootItemLabel('native:galleons'), 'Galeões');
    assert.equal(formatLootItemLabel('LeapingToadstool_Byproduct'), 'Cogumelo Saltador');
    assert.equal(formatLootItemLabel('Wolf_Byproduct'), 'Subproduto de Lobo');
    assert.equal(formatLootItemLabel('WoundCleaning'), 'Poção Wiggenweld');
    assert.equal(formatLootItemLabel('Spider_Fang'), 'Presa de Aranha');
    assert.equal(formatLootItemLabel('Moonstone'), 'Pedra da Lua');
    assert.equal(svc.formatLootItemLabel('demiguise_moon'), 'Lua de Demiguise');
    assert.equal(formatLootItemLabel('ancient_relic_fragment'), 'Ancient Relic Fragment');
    assert.equal(formatLootSummary([
        { itemId: 'galleons', amount: 12 },
        { itemId: 'spider_fang', qty: 2 },
    ]), '+12 Galeões, +2x Presa de Aranha');

    // start idempotente
    assert.equal(svc.start(), true);
    assert.equal(svc.start(), false);
    assert.equal(onTakenListeners.size, 1);

    const { player } = createMockPlayer(21);

    // 1) Coleta de Galeões + item via onTaken -> tone: 'reward', sem emojis
    for (const fn of onTakenListeners) {
        fn({
            key: 'bau-floresta-1',
            characterId: 77,
            takenAt: clock,
            player,
            items: [
                { itemId: 'galleons', quantity: 12 },
                { itemId: 'LeapingToadstool_Byproduct', count: 1 },
            ],
        });
    }
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].tone, 'reward');
    assert.equal(notifications[0].description, '+12 Galeões, +1x Cogumelo Saltador');
    assert.equal(EMOJI_REGEX.test(notifications[0].title + notifications[0].description), false);
    assert.ok(logger.logs.info.some((l) => l.includes('[loot-feedback] collected')));

    // 2) spotTaken equivalente dentro de dedupeTakeMs (3s) -> suprimido!
    clock += 1000;
    events.emit('hmp:loot:spotTaken', {
        spotId: 'bau-floresta-1',
        characterId: 77,
        takenAt: clock,
        player,
        items: [
            { itemId: 'galleons', amount: 12 },
            { itemId: 'LeapingToadstool_Byproduct', count: 1 },
        ],
    });
    assert.equal(notifications.length, 1, 'onTaken + spotTaken iguais em <3s não devem duplicar');

    // 3) autoGranted suprime coleta duplicada de Spider_Fang por 15s
    events.emit('viccs:loot:autoGranted', {
        playerId: 21,
        drops: [{ itemId: 'spider_fang', count: 2 }],
        displayName: 'Aranha Venenosa',
        ts: clock,
    });
    events.emit('viccs:loot:collected', {
        player,
        source: 'native',
        items: [{ itemId: 'Spider_Fang', count: 1 }],
        ts: clock + 2000,
    });
    assert.equal(notifications.length, 1, 'autoGranted deve suprimir toast duplicado de Spider_Fang');

    // 4) Falha not_allowlisted de Spider_Fang enquanto autoGranted está ativo -> mensagem clara + warning throttled (10s)
    events.emit('viccs:loot:collectFailed', {
        player,
        itemId: 'Spider_Fang',
        count: 1,
        reason: 'not_allowlisted',
        source: 'native',
        ts: clock + 2000,
    });
    events.emit('viccs:loot:collectFailed', {
        player,
        itemId: 'Spider_Fang',
        count: 1,
        reason: 'not_allowlisted',
        source: 'native',
        ts: clock + 5000, // dentro do cooldown de 10s
    });
    assert.equal(notifications.length, 2);
    assert.equal(notifications[1].tone, 'warning');
    assert.equal(notifications[1].title, 'Coleta Indisponível');
    assert.equal(notifications[1].description, 'O espólio deste item já foi entregue automaticamente.');
    assert.ok(logger.logs.warn.some((l) => l.includes('[loot-feedback] rejected')));

    // 5) Após 15s, supressão expira e coleta volta a notificar
    clock += 16000;
    events.emit('viccs:loot:collected', {
        player,
        source: 'native',
        items: [{ itemId: 'Spider_Fang', count: 1 }],
        ts: clock,
    });
    assert.equal(notifications.length, 3);
    assert.equal(notifications[2].tone, 'reward');
    assert.equal(notifications[2].description, '+1x Presa de Aranha');

    // stop idempotente remove listeners
    assert.equal(svc.stop(), true);
    assert.equal(svc.stop(), false);
    assert.equal(onTakenListeners.size, 0);
    assert.equal(events.listeners.get('hmp:loot:spotTaken').size, 0);
    assert.equal(events.listeners.get('viccs:loot:collected').size, 0);
    assert.equal(events.listeners.get('viccs:loot:collectFailed').size, 0);
    assert.equal(events.listeners.get('viccs:loot:autoGranted').size, 0);
});

test('procedural-engine: onNpcDied usa tone reward, labels PT-BR e emite viccs:loot:autoGranted (e error PT-BR)', async () => {
    const events = createMockEvents();
    const emitted = [];
    const notifications = [];
    const spawnedNpcs = [];
    const origEmit = events.emit.bind(events);
    events.emit = (name, payload) => {
        emitted.push({ name, payload });
        origEmit(name, payload);
    };

    const zm = createZoneManager({
        config: zonesDefaultConfig,
        events,
        database: null,
        logger: null,
    });
    const zones = {
        spider_clear: {
            label: 'Clareira Aranha',
            type: 'sphere',
            virtualWorld: 0,
            center: { x: -41000, y: 20500, z: -85296 },
            radius: 2000,
            minZ: -86000,
            maxZ: -84000,
            proceduralMobs: [{
                spawnerId: 'sp1',
                displayName: 'Aranha Venenosa',
                archetypeId: 'Spider_Venomous',
                maxAlive: 1,
                lootTable: [
                    { itemId: 'spider_fang', chance: 1.0, min: 2, max: 2 },
                    { itemId: 'galleons', chance: 1.0, min: 9, max: 9 },
                    { itemId: 'acromantula_venom', chance: 1.0, min: 1, max: 1 },
                ],
            }],
        },
    };
    zm.loadInitialZones(zones);

    const { player } = createMockPlayer(50);
    zm.tickPlayers([player]);

    const defs = new Map([
        ['spider_fang', { name: 'spider_fang', native: false }],
        ['native:galleons', { name: 'native:galleons', nativeId: 'Knuts', native: true, holder: 'ResourceInventory' }],
    ]);

    const engine = createProceduralEngine({
        resourceName: 'viccs-zones',
        config: {
            ...zonesDefaultConfig,
            engine: { ...zonesDefaultConfig.engine, groundTraceTimeoutMs: 30 },
        },
        zoneManager: zm,
        events,
        getOptApi: (name) => {
            if (name === 'hmp-inventory') {
                return {
                    items: {
                        get: (k) => defs.get(String(k).toLowerCase()) || (String(k).toLowerCase() === 'galleons' ? defs.get('native:galleons') : null),
                        fromNative: () => null,
                    },
                    inventory: {
                        add: async (_p, _item, count) => count,
                    },
                };
            }
            if (name === 'hmp-npcs') {
                return {
                    catalog: { has: () => true },
                    spawn: (input) => {
                        const npc = { id: 901 + spawnedNpcs.length, ...input };
                        spawnedNpcs.push(npc);
                        return npc;
                    },
                    destroy: () => true,
                    setVirtualWorld: () => true,
                    movement: { along: () => true, setIdle: () => true },
                };
            }
            if (name === 'hmp-world') return { environment: { state: () => ({ hour: 22 }) } };
            if (name === 'viccs-ui') {
                return {
                    notify: (_p, payload) => {
                        notifications.push(payload);
                        return true;
                    },
                };
            }
            return null;
        },
        resolveOnlinePlayer: (id) => (Number(id) === player.id ? player : null),
        logger: createMockLogger(),
        rng: () => 0.1,
    });

    await engine.tickProcedural([player]);
    assert.equal(spawnedNpcs.length, 1);
    assert.equal(engine.onNpcDied(spawnedNpcs[0].id, player), true);
    await new Promise((r) => setTimeout(r, 40));

    const autoIdx = emitted.findIndex((e) => e.name === 'viccs:loot:autoGranted');
    assert.ok(autoIdx >= 0, 'deve emitir viccs:loot:autoGranted');
    assert.equal(emitted[autoIdx].payload.playerId, 50);
    assert.deepEqual(emitted[autoIdx].payload.drops, [
        { itemId: 'spider_fang', count: 2 },
        { itemId: 'Knuts', count: 9 },
    ]);

    const rewardNotif = notifications.find((n) => n.tone === 'reward');
    assert.ok(rewardNotif, 'deve notificar com tone reward');
    assert.equal(rewardNotif.description, 'Espólios obtidos: +2x Presa de Aranha, +9 Galeões');

    const errorNotif = notifications.find((n) => n.tone === 'error');
    assert.ok(errorNotif, 'deve manter tone error para failedDrops');
    assert.ok(errorNotif.description.includes('1x Veneno de Acromântula'));
});

test('integração em memória: auto-loot Spider_Fang + recusa nativa gera warning único sem duplicar reward', () => {
    let clock = 80000;
    const events = createMockEvents();
    const notifications = [];
    const logger = createMockLogger();

    const feedback = createLootFeedbackService({
        events,
        getCatalogEntries: () => HL_COLLECTIBLES,
        notify: (_p, payload) => {
            notifications.push(payload);
            return true;
        },
        logger,
        now: () => clock,
    });
    feedback.start();

    const bridge = createNativeAdoptionBridge({
        events,
        config: coreDefaultConfig.nativeAdoption,
        logger,
        now: () => clock,
        onOutcome: (out) => {
            if (out.outcome === 'adopted') {
                events.emit('viccs:loot:collected', {
                    player: out.player,
                    source: 'native',
                    adoptionId: out.adoptionId,
                    items: [{ itemId: out.itemId, count: out.count }],
                    ts: out.ts,
                });
            } else if (out.outcome === 'rejected' || out.outcome === 'error') {
                events.emit('viccs:loot:collectFailed', {
                    player: out.player,
                    source: 'native',
                    itemId: out.itemId,
                    count: out.count,
                    reason: out.reason,
                    detail: out.detail,
                    ts: out.ts,
                });
            }
        },
    });
    bridge.registerListeners();

    const { player } = createMockPlayer(77);

    // Kill concedeu auto-loot de Spider_Fang + Galeões (Knuts)
    events.emit('viccs:loot:autoGranted', {
        playerId: 77,
        drops: [
            { itemId: 'spider_fang', count: 1 },
            { itemId: 'Knuts', count: 9 },
        ],
        displayName: 'Aranha Venenosa',
        ts: clock,
    });

    // Jogador passa em cima da bag nativa de Spider_Fang 2x seguidas
    events.emit('playerInventoryNativeDelta', player, {
        adoptionId: 'native-fang-1',
        change: 1,
        item: { itemId: 'Spider_Fang', holder: 'ResourceInventory', count: 1 },
    });
    events.emit('playerInventoryNativeDelta', player, {
        adoptionId: 'native-fang-2',
        change: 1,
        item: { itemId: 'Spider_Fang', holder: 'ResourceInventory', count: 1 },
    });

    assert.equal(notifications.length, 1, 'deve emitir apenas 1 warning throttled');
    assert.equal(notifications[0].tone, 'warning');
    assert.equal(notifications[0].description, 'O espólio deste item já foi entregue automaticamente.');

    // Jogador coleta LeapingToadstool_Byproduct nativo -> adotado + reward PT-BR
    events.emit('playerInventoryNativeDelta', player, {
        adoptionId: 'native-toad-1',
        change: 2,
        item: { itemId: 'LeapingToadstool_Byproduct', holder: 'ResourceInventory', count: 2 },
    });

    assert.equal(notifications.length, 2);
    assert.equal(notifications[1].tone, 'reward');
    assert.equal(notifications[1].description, '+2x Cogumelo Saltador');

    bridge.cleanupAll();
    feedback.stop();
});
