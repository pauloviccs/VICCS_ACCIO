// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Native Inventory Adoption Bridge Tests
// Arquivo: test/native-adoption.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const defaultConfig = require('../config/default.json');
const { createNativeAdoptionBridge } = require('../server/nativeAdoptionBridge');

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
        emit(name, ...args) {
            for (const fn of listeners.get(name) || []) fn(...args);
        },
    };
}

function createMockPlayer(id, options = {}) {
    const calls = [];
    const items = Array.isArray(options.items) ? options.items.map((r) => ({ ...r })) : [];
    const state = { revision: Number.isSafeInteger(options.revision) ? options.revision : 0 };
    const adoptImpl = options.adoptImpl || ((adoptionId, opts, cb) => {
        state.revision += 1;
        cb(null, { revision: state.revision, rows: items.length + 1 });
    });
    const player = {
        id,
        connected: options.connected !== false,
        inventory: options.noInventory
            ? null
            : {
                get revision() {
                    return state.revision;
                },
                set revision(v) {
                    state.revision = v;
                },
                list: () => items.map((r) => ({ ...r })),
                has: (itemId, amount = 1) => {
                    const sum = items
                        .filter((r) => String(r.itemId).toLowerCase() === String(itemId).toLowerCase())
                        .reduce((acc, r) => acc + Number(r.count || 0), 0);
                    return sum >= amount;
                },
                ...(options.missingAdoptNative
                    ? {}
                    : {
                        adoptNative(adoptionId, opts, cb) {
                            calls.push({ adoptionId, opts });
                            return adoptImpl(adoptionId, opts, cb);
                        },
                    }),
            },
    };
    return { player, calls, items, state };
}

function createBroomTestConfig() {
    return {
        ...defaultConfig.nativeAdoption,
        entries: (defaultConfig.nativeAdoption.entries || []).map((entry) => (
            entry.itemId === 'BroomDarkWizard1' ? { ...entry, enabled: true } : { ...entry }
        )),
    };
}

test('adota BroomDarkWizard1@BroomStorage com additionsOnly=true e bloqueia duplicata (uniqueOnly)', () => {
    let clock = 1000;
    const logger = createMockLogger();
    const events = createMockEvents();
    const bridge = createNativeAdoptionBridge({
        events,
        config: createBroomTestConfig(),
        logger,
        now: () => clock,
    });
    bridge.registerListeners();

    const { player, calls, items } = createMockPlayer(42, {
        adoptImpl: (adoptionId, opts, cb) => {
            items.push({ itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 });
            cb(null, { revision: 5, rows: 1 });
        },
    });

    // Primeiro delta legítimo
    events.emit('playerInventoryNativeDelta', player, {
        adoptionId: 'adopt-broom-1',
        sequence: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
        change: 'added',
        reason: 'client_report',
    });

    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], {
        adoptionId: 'adopt-broom-1',
        opts: {
            additionsOnly: true,
            holders: ['BroomStorage'],
            itemIds: ['BroomDarkWizard1'],
        },
    });
    assert.equal(bridge.getStats().adopted, 1);

    // Segunda tentativa com outro adoptionId: bloqueada pois já possui a vassoura
    clock += 5000;
    const res2 = bridge.handleDelta(player, {
        adoptionId: 'adopt-broom-2',
        sequence: 2,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
    });
    assert.equal(res2.accepted, false);
    assert.equal(res2.reason, 'already_owned');
    assert.equal(calls.length, 1);

    // Mesmo adoptionId: bloqueado como duplicado
    const resDup = bridge.handleDelta(player, {
        adoptionId: 'adopt-broom-1',
        sequence: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
    });
    assert.equal(resDup.accepted, false);
    assert.equal(resDup.reason, 'duplicate_adoption_id');
    assert.equal(calls.length, 1);

    // Quantidade > 1 em item único: bloqueada mesmo sem possuir
    const p2 = createMockPlayer(99);
    const resQty = bridge.handleDelta(p2.player, {
        adoptionId: 'adopt-broom-big',
        sequence: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 2 },
    });
    assert.equal(resQty.accepted, false);
    assert.equal(resQty.reason, 'max_count_exceeded');
    assert.equal(p2.calls.length, 0);

    // BroomDarkWizard1@ActiveBroom no primeiro load: adotada se jogador ainda não possui
    const p3 = createMockPlayer(105, {
        adoptImpl: (_adoptionId, _opts, cb) => {
            p3.items.push({ itemId: 'BroomDarkWizard1', holder: 'ActiveBroom', count: 1 });
            cb(null, { revision: 6, rows: 1 });
        },
    });
    const resActive = bridge.handleDelta(p3.player, {
        adoptionId: 'adopt-broom-active-1',
        sequence: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'ActiveBroom', count: 1, kind: 'mount' },
        change: 1,
        reason: 'client_report',
    });
    assert.equal(resActive.accepted, true);
    assert.deepEqual(p3.calls[0], {
        adoptionId: 'adopt-broom-active-1',
        opts: {
            additionsOnly: true,
            holders: ['ActiveBroom'],
            itemIds: ['BroomDarkWizard1'],
        },
    });

    // Já possuindo em ActiveBroom, delta em BroomStorage é recusado (sem duplicar)
    const resCrossDup = bridge.handleDelta(p3.player, {
        adoptionId: 'adopt-broom-storage-dup',
        sequence: 2,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
        change: 1,
    });
    assert.equal(resCrossDup.accepted, false);
    assert.equal(resCrossDup.reason, 'already_owned');
    assert.equal(p3.calls.length, 1);
});

test('adota Wolf_Byproduct e Moonstone com teto por delta e rate-limit por janela anti-faucet', () => {
    let clock = 10000;
    const logger = createMockLogger();
    const bridge = createNativeAdoptionBridge({
        config: defaultConfig.nativeAdoption,
        logger,
        now: () => clock,
    });

    const { player, calls } = createMockPlayer(7);

    // Wolf_Byproduct: maxCount=3, maxPerWindow=6 / 60s
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'wolf-1',
        sequence: 1,
        item: { itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 3 },
    }).accepted, true);
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'wolf-2',
        sequence: 2,
        item: { itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 4 },
    }).reason, 'max_count_exceeded');
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'wolf-3',
        sequence: 3,
        item: { itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 3 },
    }).accepted, true);
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'wolf-4',
        sequence: 4,
        item: { itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 1 },
    }).reason, 'rate_limited');
    assert.equal(calls.length, 2);

    // Moonstone: maxCount=5, maxPerWindow=15 / 60s
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-1',
        sequence: 5,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 5 },
    }).accepted, true);
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-2',
        sequence: 6,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 5 },
    }).accepted, true);
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-3',
        sequence: 7,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 5 },
    }).accepted, true);
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-4',
        sequence: 8,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 },
    }).reason, 'rate_limited');
    assert.equal(calls.length, 5);

    // Após janela de 60s, cota libera novamente
    clock += 60001;
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'wolf-5',
        sequence: 9,
        item: { itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 1 },
    }).accepted, true);
    assert.equal(calls.length, 6);
    assert.ok(logger.logs.warn.some((l) => l.includes('rate_limited')));
    assert.ok(logger.logs.warn.some((l) => l.includes('max_count_exceeded')));
});

test('rejeita item fora da allowlist, holder trocado, remoção e payloads inválidos', () => {
    const logger = createMockLogger();
    const bridge = createNativeAdoptionBridge({
        config: defaultConfig.nativeAdoption,
        logger,
    });
    const { player, calls } = createMockPlayer(11);

    // Item fora da allowlist (ex.: Galeões arbitrários)
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'knuts-cheat',
        item: { itemId: 'Knuts', holder: 'ResourceInventory', count: 50 },
    }).reason, 'not_allowlisted');

    // Holder errado para item permitido
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'broom-wrong-holder',
        item: { itemId: 'BroomDarkWizard1', holder: 'ResourceInventory', count: 1 },
    }).reason, 'not_allowlisted');

    // Mudança de remoção explícita (string legada e int32 real do ArcaneMPServer.exe)
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-remove',
        change: 'removed',
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 },
    }).reason, 'not_addition');
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-neg-change',
        change: -2,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 10 },
    }).reason, 'not_addition');
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-zero-change',
        change: 0,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 10 },
    }).reason, 'not_addition');

    // Delta numérico real (+2) quando a stack total no cliente já é 42 -> DEVE aceitar usando delta.change=2!
    const okNumeric = bridge.handleDelta(player, {
        adoptionId: 'moon-stack-42-plus-2',
        sequence: 7,
        change: 2,
        reason: 'pickup',
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 42 },
    });
    assert.equal(okNumeric.accepted, true);
    assert.equal(okNumeric.count, 2);
    assert.equal(calls.length, 1);

    // Delta numérico excessivo (+6 > maxCount=5) -> DEVE bloquear
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'moon-big-delta',
        change: 6,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 48 },
    }).reason, 'max_count_exceeded');

    // Quantidade inválida / ausente / negativa (sem change numérico)
    for (const badCount of [undefined, 0, -1, 1.5, NaN]) {
        assert.equal(bridge.handleDelta(player, {
            adoptionId: `bad-${String(badCount)}`,
            item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: badCount },
        }).reason, 'invalid_count');
    }

    assert.equal(calls.length, 1);
    assert.equal(bridge.getStats().adopted, 1);
});

test('liveness: erros do host sem retry loop, reembolso apenas em STALE_NATIVE_DELTA e limpeza em disconnect/stop', () => {
    let clock = 50000;
    const logger = createMockLogger();
    const events = createMockEvents();
    const bridge = createNativeAdoptionBridge({
        events,
        config: defaultConfig.nativeAdoption,
        logger,
        now: () => clock,
    });
    bridge.registerListeners();

    const outcomes = [
        { code: 'STALE_NATIVE_DELTA', message: 'older report' },
        { code: 'NATIVE_DELTA_NOT_FOUND', message: 'unknown' },
        { code: 'NATIVE_DELTA_NOT_ALLOWED', message: 'policy' },
        { code: 'PLAYER_DISCONNECTED', message: 'gone' },
    ];
    let i = 0;
    const { player, calls } = createMockPlayer(55, {
        adoptImpl: (_id, _opts, cb) => {
            const err = outcomes[i++];
            cb(err || null, err ? null : { revision: 99, rows: 1 });
        },
    });

    // STALE_NATIVE_DELTA consome 1 chamada, NÃO faz retry e devolve a cota de 3 de Wolf_Byproduct
    bridge.handleDelta(player, {
        adoptionId: 'e1',
        item: { itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 3 },
    });
    // Outros 3 erros terminais também sem retry e sem crash
    for (const id of ['e2', 'e3', 'e4']) {
        bridge.handleDelta(player, {
            adoptionId: id,
            item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 },
        });
    }
    assert.equal(calls.length, 4);
    assert.equal(bridge.getStats().errors, 4);
    assert.equal(bridge.getStats().activeInFlight, 0);

    // Como STALE_NATIVE_DELTA devolveu a cota de Wolf_Byproduct, ainda temos 6/6 disponíveis
    const okWolf = bridge.handleDelta(player, {
        adoptionId: 'w-ok-1',
        item: { itemId: 'Wolf_Byproduct', holder: 'ResourceInventory', count: 3 },
    });
    assert.equal(okWolf.accepted, true);
    assert.equal(bridge.getStats().adopted, 1);

    // clearPlayer zera rastreamento daquele jogador
    bridge.clearPlayer(player);
    assert.equal(bridge.getStats().trackedPlayers, 0);

    // cleanupAll remove listener de playerInventoryNativeDelta
    assert.equal(events.listeners.get('playerInventoryNativeDelta').size, 1);
    bridge.cleanupAll();
    assert.equal(events.listeners.get('playerInventoryNativeDelta').size, 0);
    assert.equal(bridge.getStats().listenerRegistered, false);
});

test('degradação limpa quando host não expõe adoptNative e suporte a callback assíncrono em voo', () => {
    const logger = createMockLogger();
    const bridge = createNativeAdoptionBridge({
        config: defaultConfig.nativeAdoption,
        logger,
    });

    const noApi = createMockPlayer(1, { missingAdoptNative: true });
    assert.equal(bridge.handleDelta(noApi.player, {
        adoptionId: 'x1',
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
    }).reason, 'api_unavailable');

    // Callback pendente (in-flight): segunda chamada com mesmo adoptionId não duplica
    let pendingCb = null;
    const asyncPlayer = createMockPlayer(2, {
        adoptImpl: (_id, _opts, cb) => {
            pendingCb = cb;
        },
    });
    assert.equal(bridge.handleDelta(asyncPlayer.player, {
        adoptionId: 'async-1',
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 2 },
    }).accepted, true);
    assert.equal(bridge.getStats().activeInFlight, 1);
    // Mesmo adoptionId enquanto pendente -> bloqueado (duplicate_adoption_id/in_flight)
    const dup = bridge.handleDelta(asyncPlayer.player, {
        adoptionId: 'async-1',
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 2 },
    });
    assert.equal(dup.accepted, false);
    assert.equal(asyncPlayer.calls.length, 1);

    pendingCb(null, { revision: 20, rows: 3 });
    assert.equal(bridge.getStats().activeInFlight, 0);
    assert.equal(bridge.getStats().adopted, 1);

    // Exceção síncrona em adoptNative é contida sem vazar
    const throwingPlayer = createMockPlayer(3, {
        adoptImpl: () => {
            throw new Error('host boom');
        },
    });
    const resErr = bridge.handleDelta(throwingPlayer.player, {
        adoptionId: 'throw-1',
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 },
    });
    assert.equal(resErr.accepted, false);
    assert.equal(resErr.reason, 'sync_error');
    assert.equal(bridge.getStats().activeInFlight, 0);
});

test('relog repetido com vassoura já persistida em BroomStorage ou ActiveBroom nunca adota duplicata e loga em INFO', () => {
    let clock = 100000;
    const logger = createMockLogger();
    const events = createMockEvents();
    const bridge = createNativeAdoptionBridge({
        events,
        config: createBroomTestConfig(),
        logger,
        now: () => clock,
    });
    bridge.registerListeners();

    // Relog 1: vassoura persistida em BroomStorage (cenário S11055/S11056)
    const pStorage = createMockPlayer(4, {
        revision: 6,
        items: [
            { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
            { itemId: 'Moonstone', holder: 'ResourceInventory', count: 2 },
        ],
    });
    const res1 = bridge.handleDelta(pStorage.player, {
        adoptionId: 'relog-storage-1',
        sequence: 4,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 2, kind: 'mount' },
    });
    assert.equal(res1.accepted, false);
    assert.equal(res1.reason, 'already_owned');
    assert.deepEqual(res1.existingHolders, ['BroomStorage']);
    assert.equal(res1.crossHolder, false);
    assert.equal(res1.existingCount, 1);
    assert.equal(pStorage.calls.length, 0);
    assert.equal(pStorage.items.length, 2);
    assert.ok(logger.logs.info.some((l) => l.includes('existing=[BroomStorage]') && l.includes('crossHolder=false')));

    // Relog 2: ROW_MISMATCH com count já divergente (2) em BroomStorage -> também não adota
    clock += 15000;
    pStorage.items[0].count = 2;
    const resMismatch = bridge.handleDelta(pStorage.player, {
        adoptionId: 'relog-storage-mismatch',
        sequence: 5,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 2, kind: 'mount' },
    });
    assert.equal(resMismatch.accepted, false);
    assert.equal(resMismatch.reason, 'already_owned');
    assert.equal(resMismatch.existingCount, 2);
    assert.equal(pStorage.calls.length, 0);

    // Relog 3: vassoura persistida em ActiveBroom, delta chega em BroomStorage (cenário S11826/S11837 cross-holder)
    const pActive = createMockPlayer(5, {
        revision: 3,
        items: [{ itemId: 'BroomDarkWizard1', holder: 'ActiveBroom', count: 1, kind: 'mount' }],
    });
    const resCross = bridge.handleDelta(pActive.player, {
        adoptionId: 'relog-active-cross',
        sequence: 3,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
    });
    assert.equal(resCross.accepted, false);
    assert.equal(resCross.reason, 'already_owned');
    assert.deepEqual(resCross.existingHolders, ['ActiveBroom']);
    assert.equal(resCross.crossHolder, true);
    assert.equal(pActive.calls.length, 0);
    assert.equal(bridge.getStats().alreadyOwnedCrossHolder, 1);
    assert.ok(logger.logs.info.some((l) => l.includes('existing=[ActiveBroom]') && l.includes('crossHolder=true')));

    // Relog após disconnect + novo personagem sem vassoura: deve voltar a adotar normalmente
    bridge.clearPlayer(pStorage.player);
    const pFresh = createMockPlayer(4, {
        revision: 6,
        items: [],
        adoptImpl: (_id, _opts, cb) => {
            pFresh.items.push({ itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' });
            pFresh.state.revision = 7;
            cb(null, { revision: 7, rows: 1 });
        },
    });
    const resFresh = bridge.handleDelta(pFresh.player, {
        adoptionId: 'fresh-login-broom',
        sequence: 4,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
    });
    assert.equal(resFresh.accepted, true);
    assert.equal(pFresh.calls.length, 1);
    assert.equal(pFresh.items.length, 1);
});

test('evento fora de ordem durante load do personagem não adota antes do replace() nem queima cota', () => {
    let clock = 200000;
    const logger = createMockLogger();
    const events = createMockEvents();
    const bridge = createNativeAdoptionBridge({
        events,
        config: createBroomTestConfig(),
        logger,
        now: () => clock,
    });
    bridge.registerListeners();

    const { player, calls, items, state } = createMockPlayer(4, { revision: 2, items: [] });

    // 1) hmp:character:loading dispara antes de hmp-inventory aplicar replace()
    events.emit('hmp:character:loading', { session: { player }, character: { id: 26 } });

    // Delta chega fora de ordem enquanto revision ainda é 2 (inventário persistido não carregou!)
    const resEarly = bridge.handleDelta(player, {
        adoptionId: 'early-during-load',
        sequence: 3,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
    });
    assert.equal(resEarly.accepted, false);
    assert.equal(resEarly.reason, 'character_loading');
    assert.equal(calls.length, 0);
    assert.equal(bridge.getStats().deferredDuringLoad, 1);
    assert.ok(logger.logs.info.some((l) => l.includes('character_loading')));

    // 2) hmp:character:loaded chega (simulando hmp-inventory:1435 fire-and-forget ainda em voo)
    clock += 50;
    events.emit('hmp:character:loaded', { session: { player }, character: { id: 26 } });
    const resPostLoaded = bridge.handleDelta(player, {
        adoptionId: 'post-loaded-before-replace',
        sequence: 3,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
    });
    assert.equal(resPostLoaded.accepted, false);
    assert.equal(resPostLoaded.reason, 'character_loading');
    assert.equal(calls.length, 0);

    // 3) hmp-inventory conclui replace(): revision sobe para 3 com a vassoura persistida
    items.push({ itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' });
    state.revision = 3;
    const resAfterPersist = bridge.handleDelta(player, {
        adoptionId: 'after-replace-already-owned',
        sequence: 4,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
    });
    assert.equal(resAfterPersist.accepted, false);
    assert.equal(resAfterPersist.reason, 'already_owned');
    assert.equal(calls.length, 0);

    // 4) Em personagem NOVO (sem vassoura no DB), após replace() avançar revision, mesmo adoptionId bloqueado antes agora é adotado!
    const pNew = createMockPlayer(8, { revision: 2, items: [] });
    events.emit('hmp:character:loading', { session: { player: pNew.player }, character: { id: 99 } });
    assert.equal(bridge.handleDelta(pNew.player, {
        adoptionId: 'new-char-broom',
        sequence: 3,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
    }).reason, 'character_loading');
    // replace() conclui com 5 rows (sem vassoura) -> revision sobe para 6
    pNew.state.revision = 6;
    const resNewAfter = bridge.handleDelta(pNew.player, {
        adoptionId: 'new-char-broom',
        sequence: 4,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1, kind: 'mount' },
    });
    assert.equal(resNewAfter.accepted, true);
    assert.equal(pNew.calls.length, 1);

    // 5) Fallback de expiração: se hmp-inventory não mudar revision, postLoadedGuardMs libera automaticamente
    const pNoRev = createMockPlayer(12, { revision: 1, items: [] });
    events.emit('hmp:character:loading', { session: { player: pNoRev.player }, character: { id: 120 } });
    events.emit('hmp:character:loaded', { session: { player: pNoRev.player }, character: { id: 120 } });
    assert.equal(bridge.handleDelta(pNoRev.player, {
        adoptionId: 'no-rev-early',
        change: 1,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 },
    }).reason, 'character_loading');
    clock += defaultConfig.nativeAdoption.postLoadedGuardMs + 1;
    assert.equal(bridge.handleDelta(pNoRev.player, {
        adoptionId: 'no-rev-after-timeout',
        change: 1,
        item: { itemId: 'Moonstone', holder: 'ResourceInventory', count: 1 },
    }).accepted, true);
});

test('troca de personagem sem disconnect limpa cota e isola callbacks atrasados', () => {
    let clock = 300000;
    const logger = createMockLogger();
    const events = createMockEvents();
    const bridge = createNativeAdoptionBridge({
        events,
        config: createBroomTestConfig(),
        logger,
        now: () => clock,
    });
    bridge.registerListeners();

    let staleCb = null;
    const { player, calls, items, state } = createMockPlayer(4, {
        revision: 6,
        items: [],
        adoptImpl: (adoptionId, _opts, cb) => {
            if (adoptionId === 'char-a-broom') {
                staleCb = cb;
                return;
            }
            items.push({ itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 });
            cb(null, { revision: state.revision + 1, rows: items.length });
        },
    });

    // Personagem A inicia adoção da vassoura (callback ainda pendente)
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'char-a-broom',
        sequence: 4,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
    }).accepted, true);
    assert.equal(bridge.getStats().activeInFlight, 1);

    // Troca para personagem B sem disconnect
    events.emit('hmp:character:unloading', { session: { player }, character: { id: 26 } });
    events.emit('hmp:character:loading', { session: { player }, character: { id: 27 } });
    state.revision = 7;

    // Personagem B consegue adotar sua própria vassoura (não é bloqueado pela cota de 5min do A)
    assert.equal(bridge.handleDelta(player, {
        adoptionId: 'char-b-broom',
        sequence: 5,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
    }).accepted, true);
    assert.equal(calls.length, 2);

    // Callback atrasado do personagem A com STALE_NATIVE_DELTA não corrompe estado do B
    staleCb({ code: 'STALE_NATIVE_DELTA', message: 'late' }, null);
    assert.equal(bridge.getStats().activeInFlight, 0);

    // cleanupAll remove todos os 4 listeners registrados
    assert.equal(events.listeners.get('playerInventoryNativeDelta').size, 1);
    assert.equal(events.listeners.get('hmp:character:loading').size, 1);
    assert.equal(events.listeners.get('hmp:character:loaded').size, 1);
    assert.equal(events.listeners.get('hmp:character:unloading').size, 1);
    bridge.cleanupAll();
    assert.equal(events.listeners.get('playerInventoryNativeDelta').size, 0);
    assert.equal(events.listeners.get('hmp:character:loading').size, 0);
    assert.equal(events.listeners.get('hmp:character:loaded').size, 0);
    assert.equal(events.listeners.get('hmp:character:unloading').size, 0);
});
