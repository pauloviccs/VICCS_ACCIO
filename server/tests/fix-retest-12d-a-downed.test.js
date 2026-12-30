// ═══════════════════════════════════════════════════════════════
// Fase 1 — Reteste 12d — Frente A:
// Desmaio que resolve (giveUpLoseAll, selectDestination, timeout
// online/offline, teleport opts, revive 0 args -> endKneel),
// purgeUnsafeItems (contrato estrito hmp-inventory), Wiggenweld
// reanimando desmaiado e WoundCleaning@HealthPotionStorage.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const coreDefaultConfig = require('../resources/viccs-core/config/default.json');
const {
    createDownedService,
    createMemoryDownedRepository,
} = require('../resources/viccs-core/server/downedService');
const {
    createNativeAdoptionBridge,
    DEFAULT_ENTRIES,
} = require('../resources/viccs-core/server/nativeAdoptionBridge');
const {
    createInventoryGridService,
    WIGGENWELD_ITEM_ID,
    WIGGENWELD_HOLDER,
} = require('../resources/viccs-ui/server/inventory-grid-service');

const LOCATIONS_PATH = path.resolve(__dirname, '../data/viccs-locations.json');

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

function createRealisticPlayer({
    id = 1,
    characterId = 1001,
    nickname = 'Harry',
    role = 'student',
    dead = false,
    hp = 100,
    maxHealth = 200,
    inventoryRows = [],
} = {}) {
    const seq = [];
    const calls = {
        revive: [],
        endKneel: 0,
        setHealthRecovery: [],
        setHealth: [],
        restoreVitals: 0,
        teleports: [],
        patchOps: [],
        giveBackOps: [],
    };
    const uiEvents = [];
    let isDeadState = dead;
    let currentHp = hp;
    let rev = 1;
    const rows = inventoryRows.map((r) => ({ ...r }));

    const player = {
        id,
        characterId,
        nickname,
        role,
        house: 'gryffindor',
        connected: true,
        maxHealth,
        pos: { x: 100, y: 200, z: 300 },
        calls,
        seq,
        uiEvents,
        getPosition: () => ({ ...player.pos }),
        isDead: () => isDeadState,
        setAutoRespawn: () => {},
        revive: (...args) => {
            seq.push('revive');
            calls.revive.push(args);
            if (args.length > 0) {
                throw new Error('ArcaneMP player.revive() accepts 0 arguments');
            }
            isDeadState = false;
        },
        endKneel: () => {
            seq.push('endKneel');
            calls.endKneel += 1;
        },
        setHealthRecovery: (flag) => {
            seq.push('setHealthRecovery');
            calls.setHealthRecovery.push(flag);
        },
        setHealth: (val) => {
            seq.push('setHealth');
            calls.setHealth.push(val);
            currentHp = val;
        },
        getHealth: () => currentHp,
        getMaxHealth: () => maxHealth,
        restoreVitals: () => {
            seq.push('restoreVitals');
            calls.restoreVitals += 1;
        },
        teleport: (x, y, z, opts) => {
            seq.push('teleport');
            calls.teleports.push({ x, y, z, opts });
            return 1;
        },
        emit: (ev, raw) => {
            uiEvents.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw });
        },
        inventory: {
            get revision() { return rev; },
            list: () => rows.map((r) => ({ ...r })),
            waitForRevision: async () => ({ applyErrors: [] }),
            patch: (ops, _opts, cb) => {
                for (const op of ops) {
                    if (op.op === 'remove') {
                        calls.patchOps.push(op);
                        const idx = rows.findIndex((r) => r.itemId === op.itemId);
                        if (idx >= 0) {
                            rows[idx].count -= op.count;
                            if (rows[idx].count <= 0) rows.splice(idx, 1);
                        }
                    } else if (op.op === 'give') {
                        calls.giveBackOps.push(op);
                        const idx = rows.findIndex((r) => r.itemId === op.itemId);
                        if (idx >= 0) rows[idx].count += op.count;
                        else rows.push({ itemId: op.itemId, holder: WIGGENWELD_HOLDER, count: op.count });
                    }
                }
                rev += 1;
                cb?.(null, { revision: rev });
            },
        },
    };
    return player;
}

// ── 1. Desistir + await selectDestination + giveUpLoseAll + teleport opts + revive(0 args) ──

test('downedService: selectDestination é async, grava selectedDestination, valida Enfermaria e giveUp respeita estado + assinaturas reais', async () => {
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const repo = createMemoryDownedRepository();
    const logger = createMockLogger();
    const purgeCalls = [];

    const service = createDownedService({
        locations,
        repository: repo,
        logger,
        inventoryService: {
            purgeUnsafeItems: async (charId, _p, opts) => {
                purgeCalls.push({ charId, opts });
                return { ok: true, keptCount: 0, removedCount: 3 };
            },
        },
        getCharacterId: (p) => p.characterId,
        getRoleInfo: async (p) => ({ roleKey: p.role }),
        giveUpLoseAll: true,
    });

    // 1) Aluno seleciona Hogsmeade e desiste SEM passar options.destination
    const student = createRealisticPlayer({ id: 10, characterId: 7001, role: 'student', dead: true });
    await service.enterDowned(student);
    const selRes = await service.selectDestination(student, 'hogsmeade-central');
    assert.equal(selRes.ok, true);
    assert.equal(selRes.destination, 'hogsmeade-central');
    assert.equal(selRes.destinationId, 'hogsmeade-central');
    assert.equal(selRes.label, 'Hogsmeade · Praça Central');
    assert.equal(service.getState(student).selectedDestination, 'hogsmeade-central');

    const gStudent = await service.giveUp(student);
    assert.equal(gStudent.ok, true);
    assert.equal(gStudent.destinationId, 'hogsmeade-central');
    assert.equal(gStudent.loseAll, true);
    assert.equal(purgeCalls[0].opts.keepSafeSlots, true);

    // Verifica assinatura ArcaneMP v1.20.3 de teleport(x, y, z, { yaw, snapToGround, groundSnapDistance })
    assert.equal(student.calls.teleports.length, 1);
    assert.deepEqual(student.calls.teleports[0], {
        x: 385297,
        y: -521734,
        z: -81896.8,
        opts: { yaw: 0, snapToGround: true, groundSnapDistance: 2000 },
    });

    // Verifica revive() com 0 args ANTES de teleport/endKneel e sequência completa
    assert.deepEqual(student.calls.revive, [[]]);
    assert.equal(student.isDead(), false);
    assert.equal(student.calls.endKneel, 1);
    assert.deepEqual(student.calls.setHealthRecovery, [true]);
    assert.ok(student.calls.setHealth.length >= 1);
    assert.equal(student.calls.restoreVitals, 1);
    assert.ok(student.seq.indexOf('revive') < student.seq.indexOf('endKneel'));
    assert.ok(student.seq.indexOf('endKneel') < student.seq.indexOf('setHealthRecovery'));
    assert.ok(student.seq.indexOf('setHealthRecovery') < student.seq.indexOf('setHealth'));
    assert.equal(await repo.get(7001), null);

    // 2) Civil tenta selecionar Enfermaria -> servidor força Hogsmeade
    const civil = createRealisticPlayer({ id: 11, characterId: 7002, role: 'civilian', dead: true });
    await service.enterDowned(civil);
    const selCivil = await service.selectDestination(civil, { destination: 'hogwarts-hospital' });
    assert.equal(selCivil.ok, true);
    assert.equal(selCivil.destination, 'hogsmeade-central');
    assert.equal(selCivil.canUseHospital, false);
    const gCivil = await service.giveUp(civil);
    assert.equal(gCivil.destinationId, 'hogsmeade-central');
    assert.equal(purgeCalls[1].opts.keepSafeSlots, true);

    // 3) Aluno seleciona Enfermaria e confirma teleport com snapToGround: true
    const studentHosp = createRealisticPlayer({ id: 12, characterId: 7003, role: 'student', dead: false });
    await service.enterDowned(studentHosp);
    const selHosp = await service.selectDestination(studentHosp, 'hogwarts-hospital');
    assert.equal(selHosp.destination, 'hogwarts-hospital');
    const gHosp = await service.giveUp(studentHosp);
    assert.equal(gHosp.destinationId, 'hogwarts-hospital');
    assert.deepEqual(studentHosp.calls.teleports[0].opts, {
        yaw: -2.65,
        snapToGround: true,
        groundSnapDistance: 2000,
    });
});

// ── 2. Timeout online e offline (sem apagar do DB quando offline!) ──

test('downedService: timeout online resolve com selectedDestination; offline marca disconnectedWhileDowned sem apagar do DB', async () => {
    let clock = 2_000_000;
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const repo = createMemoryDownedRepository();
    const logger = createMockLogger();
    const online = new Map();
    const purgeCalls = [];

    const service = createDownedService({
        locations,
        repository: repo,
        logger,
        now: () => clock,
        inventoryService: {
            purgeUnsafeItems: async (charId, _p, opts) => {
                purgeCalls.push({ charId, opts });
                return { ok: true, keptCount: 4, removedCount: 2 };
            },
        },
        getCharacterId: (p) => p.characterId,
        getPlayerByCharId: (cid) => online.get(cid) || null,
        getRoleInfo: async (p) => ({ roleKey: p.role }),
    });

    assert.equal(typeof service.getPlayerByCharId, 'function');
    assert.equal(typeof service.resolvePlayer, 'function');

    const sOnline = createRealisticPlayer({ id: 20, characterId: 8001, role: 'student', dead: true });
    const sOffline = createRealisticPlayer({ id: 21, characterId: 8002, role: 'student', dead: true });
    online.set(8001, sOnline);
    online.set(8002, sOffline);

    await service.enterDowned(sOnline);
    await service.selectDestination(sOnline, 'hogsmeade-central');
    await service.enterDowned(sOffline);

    // Simula jogador 8002 ficando offline sem disparar handleDisconnect antes do tick
    online.delete(8002);

    clock += 90_000;
    const results = await service.tick();
    assert.equal(results.length, 2);

    const rOnline = results.find((r) => r.characterId === 8001);
    assert.equal(rOnline.ok, true);
    assert.equal(rOnline.destinationId, 'hogsmeade-central');
    assert.equal(await repo.get(8001), null);
    assert.equal(sOnline.isDead(), false);
    assert.deepEqual(sOnline.calls.revive, [[]]);

    // Offline NÃO pode ser apagado do DB! Deve ficar disconnectedWhileDowned=true
    const rOffline = results.find((r) => r.characterId === 8002);
    assert.equal(rOffline.ok, false);
    assert.equal(rOffline.deferred, true);
    assert.equal(rOffline.reason, 'player_offline');
    const persistedOffline = await repo.get(8002);
    assert.ok(persistedOffline, 'registro offline deve permanecer no DB');
    assert.equal(persistedOffline.disconnectedWhileDowned, true);
    assert.equal(persistedOffline.pendingLoss, true);

    // Ao reconectar depois, perde fora dos 4 safePins e acorda em Hogsmeade
    const loginRes = await service.handleLogin(sOffline);
    assert.equal(loginRes.ok, true);
    assert.equal(loginRes.appliedPenalty, true);
    assert.equal(loginRes.destinationId, 'hogsmeade-central');
    assert.equal(purgeCalls.length, 2);
    assert.equal(purgeCalls[0].charId, 8001);
    assert.equal(purgeCalls[0].opts.reason, 'timeout');
    assert.equal(purgeCalls[0].opts.keepSafeSlots, true);
    assert.equal(purgeCalls[0].opts.maxSafeSlots, 4);
    assert.equal(purgeCalls[1].charId, 8002);
    assert.equal(purgeCalls[1].opts.reason, 'disconnect_while_downed');
    assert.equal(purgeCalls[1].opts.keepSafeSlots, true);
    assert.equal(purgeCalls[1].opts.maxSafeSlots, 4);
    assert.equal(await repo.get(8002), null);
    assert.equal(sOffline.isDead(), false);
    assert.deepEqual(sOffline.calls.revive, [[]]);
    assert.deepEqual(sOffline.calls.teleports[0].opts, {
        yaw: 0,
        snapToGround: true,
        groundSnapDistance: 2000,
    });
});

// ── 3. Disconnect mantém 4 safePins e acorda em Hogsmeade ──

test('downedService: disconnect explícito preserva 4 safePins e acorda em Hogsmeade com revive(0 args)', async () => {
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const repo = createMemoryDownedRepository();
    const purgeCalls = [];

    const service = createDownedService({
        locations,
        repository: repo,
        inventoryService: {
            purgeUnsafeItems: async (charId, _p, opts) => {
                purgeCalls.push({ charId, opts });
                return { ok: true, keptCount: 4, removedCount: 5 };
            },
        },
        getCharacterId: (p) => p.characterId,
        getRoleInfo: async (p) => ({ roleKey: p.role }),
        disconnectKeepSafeSlots: 4,
    });

    const p = createRealisticPlayer({ id: 30, characterId: 8500, role: 'student', dead: true });
    await service.enterDowned(p);
    await service.handleDisconnect(p);
    assert.equal((await repo.get(8500)).disconnectedWhileDowned, true);

    const login = await service.handleLogin(p);
    assert.equal(login.ok, true);
    assert.equal(login.appliedPenalty, true);
    assert.equal(login.destinationId, 'hogsmeade-central');
    assert.equal(purgeCalls[0].opts.keepSafeSlots, true);
    assert.equal(purgeCalls[0].opts.maxSafeSlots, 4);
    assert.equal(p.isDead(), false);
    assert.equal(p.calls.endKneel, 1);
    assert.equal(await repo.get(8500), null);
});

// ── 4. purgeUnsafeItems com mock estrito de hmp-inventory.inventory.remove(target, name, amount, opts) ──

test('inventory-grid-service purgeUnsafeItems usa contrato estrito invApi.inventory.remove(target, name, amount, opts)', async () => {
    const savedLayouts = new Map();
    savedLayouts.set(9001, {
        characterId: 9001,
        bonusRows: 0,
        bonusWeightKg: 0,
        safePins: ['c:pinned_potion:1'],
        placements: {},
    });

    const removeCalls = [];
    const items = [
        { source: 'custom', name: 'pinned_potion', slot: 1, amount: 1 },
        { source: 'custom', name: 'butterbeer', slot: 2, amount: 3, metadata: { quality: 'aged' } },
        { source: 'native', itemId: 'UnsafeItem', count: 2 },
    ];

    const gridService = createInventoryGridService({
        getDatabase: () => ({
            getInventoryLayout: async (cid) => savedLayouts.get(cid),
            saveInventoryLayout: async (cid, patch) => {
                const cur = savedLayouts.get(cid) || {};
                savedLayouts.set(cid, { ...cur, ...patch });
                return savedLayouts.get(cid);
            },
        }),
        getInventoryApi: () => ({
            inventory: {
                get: async () => ({ items }),
                // Contrato estrito hmp-inventory/dist/server.js:831
                remove: async (target, name, amount = 1, itemOptions = {}) => {
                    if (typeof name !== 'string' || !name.trim()) {
                        throw new TypeError(`hmp-inventory.remove expected string name, got ${typeof name}`);
                    }
                    if (!Number.isSafeInteger(amount) || amount <= 0) {
                        throw new TypeError(`hmp-inventory.remove expected positive integer amount, got ${amount}`);
                    }
                    removeCalls.push({ targetId: target.id, name, amount, itemOptions });
                    return amount;
                },
            },
            native: { save: async () => {} },
        }),
        getCoreApi: () => ({
            characters: { active: () => ({ id: 9001, name: 'Strict' }) },
        }),
    });

    const p = createRealisticPlayer({ id: 90, characterId: 9001, inventoryRows: [{ itemId: 'UnsafeItem', count: 2 }] });
    const res = await gridService.purgeUnsafeItems(9001, p, {
        keepSafeSlots: true,
        maxSafeSlots: 4,
        reason: 'disconnect_while_downed',
    });

    assert.equal(res.ok, true);
    assert.equal(res.errors.length, 0);
    assert.equal(res.keptCount, 1);
    assert.equal(res.removedCount, 2);
    assert.deepEqual(removeCalls, [
        { targetId: 90, name: 'butterbeer', amount: 3, itemOptions: { metadata: { quality: 'aged' } } },
    ]);
});

// ── 5. Wiggenweld reanima jogador desmaiado via reviveByHelper e mantém recusa PLAYER_DEAD se morto sem sessão ──

test('Wiggenweld reanima jogador desmaiado (self e aliado) e mantém recusa PLAYER_DEAD quando morto sem sessão downed', async () => {
    const locations = JSON.parse(fs.readFileSync(LOCATIONS_PATH, 'utf8'));
    const downedService = createDownedService({
        locations,
        getCharacterId: (p) => p.characterId,
        getRoleInfo: async (p) => ({ roleKey: p.role }),
    });

    const createGrid = (activePlayer) => createInventoryGridService({
        getDatabase: () => ({
            getInventoryLayout: async () => ({ bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] }),
            saveInventoryLayout: async () => {},
            getRadialBindings: async () => [],
        }),
        getInventoryApi: () => ({
            inventory: {
                get: async (pl) => ({
                    items: pl.inventory.list().map((r) => ({
                        source: 'native',
                        itemId: r.itemId,
                        holder: r.holder,
                        count: r.count,
                        amount: r.count,
                        usable: true,
                    })),
                }),
            },
            native: { save: async () => {} },
        }),
        getCoreApi: () => ({
            characters: { active: (pl) => ({ id: pl.characterId, name: pl.nickname }) },
        }),
        getDownedService: () => downedService,
    });

    // Self-revive: jogador desmaiado (isDead()=true com sessão downed ativa)
    const selfDowned = createRealisticPlayer({
        id: 50,
        characterId: 9101,
        dead: true,
        hp: 0,
        maxHealth: 200,
        inventoryRows: [{ itemId: WIGGENWELD_ITEM_ID, holder: WIGGENWELD_HOLDER, count: 2 }],
    });
    await downedService.enterDowned(selfDowned);
    assert.equal(downedService.isDowned(selfDowned), true);

    const gridSelf = createGrid(selfDowned);
    const reviveSelfRes = await gridSelf.handleGridAction(selfDowned, { action: 'potion:use' });
    assert.equal(reviveSelfRes.ok, true);
    assert.equal(reviveSelfRes.code, 'WIGGENWELD_REVIVED');
    assert.equal(reviveSelfRes.revived, true);
    assert.equal(downedService.isDowned(selfDowned), false);
    assert.equal(selfDowned.isDead(), false);
    assert.deepEqual(selfDowned.calls.revive, [[]]);
    assert.equal(selfDowned.calls.endKneel, 1);
    assert.equal(selfDowned.calls.patchOps.length, 1);

    // Aliado desmaiado
    const helper = createRealisticPlayer({
        id: 51,
        characterId: 9102,
        dead: false,
        hp: 200,
        maxHealth: 200,
        inventoryRows: [{ itemId: WIGGENWELD_ITEM_ID, holder: WIGGENWELD_HOLDER, count: 1 }],
    });
    const ally = createRealisticPlayer({ id: 52, characterId: 9103, nickname: 'Rony', dead: true, hp: 0, maxHealth: 180 });
    await downedService.enterDowned(ally);
    const reviveAllyRes = await gridSelf.handleGridAction(helper, { action: 'potion:use', targetPlayer: ally });
    assert.equal(reviveAllyRes.ok, true);
    assert.equal(reviveAllyRes.code, 'WIGGENWELD_REVIVED');
    assert.equal(reviveAllyRes.targetPlayerId, 52);
    assert.equal(downedService.isDowned(ally), false);
    assert.equal(ally.isDead(), false);

    // Morto SEM sessão downed -> continua recusando com PLAYER_DEAD sem consumir!
    const deadNoSession = createRealisticPlayer({
        id: 53,
        characterId: 9104,
        dead: true,
        hp: 0,
        maxHealth: 200,
        inventoryRows: [{ itemId: WIGGENWELD_ITEM_ID, holder: WIGGENWELD_HOLDER, count: 1 }],
    });
    const refusedRes = await gridSelf.handleGridAction(deadNoSession, { action: 'potion:use' });
    assert.equal(refusedRes.ok, false);
    assert.equal(refusedRes.code, 'PLAYER_DEAD');
    assert.equal(deadNoSession.calls.patchOps.length, 0);
});

// ── 6. native-adoption: WoundCleaning@HealthPotionStorage permitido e BroomDarkWizard1 ainda bloqueado ──

test('native-adoption: WoundCleaning@HealthPotionStorage aceito na allowlist e BroomDarkWizard1 permanece bloqueado', () => {
    const logger = createMockLogger();
    const bridge = createNativeAdoptionBridge({
        config: coreDefaultConfig.nativeAdoption,
        logger,
    });

    // Também verifica DEFAULT_ENTRIES (fallback sem config)
    const defaultWound = DEFAULT_ENTRIES.find((e) => e.itemId === 'WoundCleaning' && e.holder === 'HealthPotionStorage');
    assert.ok(defaultWound);
    assert.equal(defaultWound.enabled, true);
    assert.equal(defaultWound.maxCount, 5);
    assert.equal(defaultWound.maxPerWindow, 10);

    const calls = [];
    const player = {
        id: 60,
        connected: true,
        inventory: {
            revision: 1,
            list: () => [],
            has: () => false,
            adoptNative(adoptionId, opts, cb) {
                calls.push({ adoptionId, opts });
                cb(null, { revision: 2 });
            },
        },
    };

    const okRes = bridge.handleDelta(player, {
        adoptionId: 'wiggen-adopt-1',
        sequence: 1,
        change: 2,
        item: { itemId: 'WoundCleaning', holder: 'HealthPotionStorage', count: 2 },
    });
    assert.equal(okRes.accepted, true);
    assert.equal(calls.length, 1);

    const blockedBroomStorage = bridge.handleDelta(player, {
        adoptionId: 'broom-blocked-1',
        sequence: 2,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
    });
    assert.equal(blockedBroomStorage.accepted, false);
    assert.equal(blockedBroomStorage.reason, 'not_allowlisted');

    const blockedBroomActive = bridge.handleDelta(player, {
        adoptionId: 'broom-blocked-2',
        sequence: 3,
        change: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'ActiveBroom', count: 1 },
    });
    assert.equal(blockedBroomActive.accepted, false);
    assert.equal(blockedBroomActive.reason, 'not_allowlisted');
    assert.equal(calls.length, 1);
});
