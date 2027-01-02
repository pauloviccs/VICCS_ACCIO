// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Persistence & Lifecycle Tests
// Arquivo: test/sanctuary-persistence.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const {
    SANCTUARY_LOCK_IDS,
    ALL_SANCTUARY_TABLE_SQL,
    normalizeAllLocks,
    validateLockPatch,
    getSanctuaryRoomId,
    parseSanctuaryRoomId,
    createMemorySanctuaryDb,
    createSanctuaryDb,
} = require('../server/sanctuaryDb');

const { createSanctuaryService } = require('../server/sanctuaryService');

const EXPECTED_LOCKS = [
    'Nurture_SancExpansion01',
    'Nurture_SancExpansion02',
    'Nurture_SancExpansion03',
    'DEV_Nurture_SancExpansion03Available',
    'Nurture_BiomeUnlock_Forest',
    'Nurture_BiomeUnlock_Grasslands',
    'Nurture_BiomeUnlock_Coastal',
    'Nurture_BiomeUnlock_Swamp',
    'Nurture_SancInitialDressing01',
    'Nurture_SancInitialDressing02',
    'Nurture_SancInitialDressing03',
    'Nurture_SancInitialDressing04',
    'SanctuaryLightingAvailable',
];

function createFakeTimers() {
    let nextId = 1;
    const timers = new Map();
    return {
        timers,
        setTimeoutFn(fn, delay) {
            const id = nextId++;
            timers.set(id, { id, fn, delay });
            return id;
        },
        clearTimeoutFn(id) {
            timers.delete(id);
        },
        async runAll() {
            const pending = [...timers.values()];
            timers.clear();
            for (const item of pending) {
                await item.fn();
            }
        },
        getDelays() {
            return [...timers.values()].map((t) => t.delay);
        },
    };
}

function createFakeSanctuaryApi() {
    const loads = [];
    const gets = [];
    const rooms = new Map();
    let getOverride = null;

    return {
        loads,
        gets,
        rooms,
        setGetOverride(fn) {
            getOverride = fn;
        },
        async load(roomId, layout) {
            const snapshot = JSON.parse(JSON.stringify(layout));
            loads.push({ roomId, layout: snapshot });
            rooms.set(roomId, snapshot);
            return true;
        },
        async get(roomId) {
            gets.push(roomId);
            if (typeof getOverride === 'function') {
                return getOverride(roomId);
            }
            const cur = rooms.get(roomId);
            return cur ? JSON.parse(JSON.stringify(cur)) : null;
        },
    };
}

test('todos os 13 locks nativos do ArcaneMP estão sempre explicitamente listados', () => {
    assert.equal(SANCTUARY_LOCK_IDS.length, 13);
    assert.deepEqual([...SANCTUARY_LOCK_IDS], EXPECTED_LOCKS);

    const normalized = normalizeAllLocks({
        Nurture_SancExpansion01: true,
        Unknown_Bogus_Lock: true,
    });
    assert.deepEqual(Object.keys(normalized), EXPECTED_LOCKS);
    assert.equal(normalized.Nurture_SancExpansion01, true);
    assert.equal(normalized.Nurture_SancExpansion02, false);
    assert.equal(normalized.SanctuaryLightingAvailable, false);
    assert.equal('Unknown_Bogus_Lock' in normalized, false);

    const badPatch = validateLockPatch({ InvalidKey: true });
    assert.equal(badPatch.ok, false);
    assert.deepEqual(badPatch.invalidKeys, ['InvalidKey']);

    const okPatch = validateLockPatch({ SanctuaryLightingAvailable: 1 });
    assert.equal(okPatch.ok, true);
    assert.deepEqual(okPatch.normalizedPatch, { SanctuaryLightingAvailable: true });
});

test('getSanctuaryRoomId e parseSanctuaryRoomId validam formato estável house:<id>', () => {
    assert.equal(getSanctuaryRoomId(42), 'house:42');
    assert.equal(parseSanctuaryRoomId('house:42'), 42);
    assert.equal(parseSanctuaryRoomId('other:42'), 0);
    assert.equal(parseSanctuaryRoomId('house:0'), 0);
    assert.throws(() => getSanctuaryRoomId(0), (err) => err.code === 'invalid_house_id');
    assert.throws(() => getSanctuaryRoomId(-5), (err) => err.code === 'invalid_house_id');
    assert.throws(() => getSanctuaryRoomId('abc'), (err) => err.code === 'invalid_house_id');
});

test('ensureLoaded cria layout v2 vazio com 13 locks e chama Sanctuary.load uma única vez', async () => {
    const db = createMemorySanctuaryDb();
    const api = createFakeSanctuaryApi();
    const svc = createSanctuaryService({ db, sanctuaryApi: api });

    const [r1, r2] = await Promise.all([svc.ensureLoaded(7), svc.ensureLoaded(7)]);
    const r3 = await svc.ensureLoaded(7);

    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(r3.ok, true);
    assert.equal(r3.cached, true);
    assert.equal(api.loads.length, 1);
    assert.equal(api.loads[0].roomId, 'house:7');
    assert.equal(api.loads[0].layout.schemaVersion, 2);
    assert.equal(api.loads[0].layout.lighting, 'default');
    assert.deepEqual(api.loads[0].layout.objects, []);
    assert.deepEqual(api.loads[0].layout.beasts, []);
    assert.deepEqual(Object.keys(api.loads[0].layout.locks), EXPECTED_LOCKS);
});

test('sanctuaryChanged aplica debounce de 2000ms e coalesça múltiplas edições em um único save', async () => {
    const timers = createFakeTimers();
    const db = createMemorySanctuaryDb();
    const api = createFakeSanctuaryApi();
    const events = new EventEmitter();
    const svc = createSanctuaryService({
        db,
        sanctuaryApi: api,
        events,
        setTimeoutFn: timers.setTimeoutFn,
        clearTimeoutFn: timers.clearTimeoutFn,
    });

    svc.attachEvents();
    svc.attachEvents(); // idempotente
    await svc.ensureLoaded(10);

    api.rooms.set('house:10', {
        schemaVersion: 2,
        objects: [{ id: 'desk_1' }],
        beasts: [],
        locks: { Nurture_SancInitialDressing01: true },
        lighting: 'warm',
    });

    events.emit('sanctuaryChanged', 'house:10');
    events.emit('sanctuaryChanged', { roomId: 'house:10' });
    events.emit('sanctuaryChanged', { houseId: 10 });
    events.emit('sanctuaryChanged', 'unrelated:99'); // ignorado

    assert.equal(timers.timers.size, 1);
    assert.deepEqual(timers.getDelays(), [2000]);
    assert.equal(api.gets.length, 0);

    await timers.runAll();
    // Flush assíncrono dentro do timer callback
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(api.gets.length, 1);
    const saved = await db.getLayout(10);
    assert.equal(saved.version, 2);
    assert.equal(saved.objectCount, 1);
    assert.equal(saved.lighting, 'warm');
    assert.deepEqual(Object.keys(saved.locks), EXPECTED_LOCKS);
    assert.equal(saved.locks.Nurture_SancInitialDressing01, true);
    assert.equal(saved.locks.Nurture_SancExpansion03, false);
});

test('histórico versionado e backup_json preservam versão anterior antes de sobrescrever', async () => {
    const db = createMemorySanctuaryDb();

    const v1 = await db.saveLayout({
        houseId: 3,
        layout: { objects: [{ id: 'chair_1' }], beasts: [] },
        locks: { Nurture_SancExpansion01: false },
        lighting: 'default',
        reason: 'initial',
    });
    assert.equal(v1.version, 1);
    assert.equal(v1.backup, null);

    const v2 = await db.saveLayout({
        houseId: 3,
        layout: { objects: [{ id: 'chair_1' }, { id: 'table_1' }], beasts: [] },
        locks: { Nurture_SancExpansion01: true },
        lighting: 'moody',
        reason: 'edit_1',
    });
    assert.equal(v2.version, 2);
    assert.ok(v2.backup);
    assert.equal(v2.backup.version, 1);
    assert.equal(v2.backup.objectCount, 1);
    assert.deepEqual(Object.keys(v2.backup.locks), EXPECTED_LOCKS);

    const history = await db.listHistory(3, 10);
    assert.equal(history.length, 2);
    assert.equal(history[0].version, 2);
    assert.equal(history[0].reason, 'edit_1');
    assert.equal(history[1].version, 1);
    assert.equal(history[1].reason, 'initial');
    assert.deepEqual(Object.keys(history[1].locks), EXPECTED_LOCKS);

    const rb = await db.rollbackToPrevious(3);
    assert.equal(rb.ok, true);
    assert.equal(rb.restoredFromVersion, 1);
    assert.equal(rb.layout.objectCount, 1);
    assert.equal(rb.layout.lighting, 'default');
    assert.equal(rb.layout.locks.Nurture_SancExpansion01, false);
    assert.deepEqual(Object.keys(rb.layout.locks), EXPECTED_LOCKS);
});

test('Sanctuary.get corrompido mantém última versão boa e DB corrompido faz rollback no ensureLoaded', async () => {
    const db = createMemorySanctuaryDb();
    const api = createFakeSanctuaryApi();
    const svc = createSanctuaryService({ db, sanctuaryApi: api });

    await svc.ensureLoaded(15);
    api.rooms.set('house:15', {
        objects: [{ id: 'good_chair' }],
        beasts: [],
        locks: { Nurture_BiomeUnlock_Forest: true },
        lighting: 'forest',
    });
    const okSave = await svc.flushSave(15, 'good_save');
    assert.equal(okSave.ok, true);
    assert.equal(okSave.version, 2);

    // Simula JSON corrompido retornado pelo runtime
    api.setGetOverride(() => '{corrupted-json');
    const badSave = await svc.flushSave(15, 'bad_save');
    assert.equal(badSave.ok, false);
    assert.equal(badSave.code, 'corrupted_layout');
    assert.equal(badSave.keptVersion, 2);

    const stillGood = await db.getLayout(15);
    assert.equal(stillGood.version, 2);
    assert.equal(stillGood.objectCount, 1);
    assert.equal(stillGood.locks.Nurture_BiomeUnlock_Forest, true);

    // Simula exceção em Sanctuary.get
    api.setGetOverride(() => {
        throw new Error('native crash');
    });
    const errSave = await svc.flushSave(15, 'throw_save');
    assert.equal(errSave.ok, false);
    assert.equal(errSave.code, 'sanctuary_get_failed');
    assert.equal(errSave.keptVersion, 2);

    // Simula corrupção gravada no DB e verifica rollback automático no ensureLoaded
    api.setGetOverride(null);
    await svc.unloadIfEmpty(15, 0);
    // Força versão 2 como corrompida (backup aponta para v1)
    db._corruptRawLayoutForTest(15, '{broken');
    const recovered = await svc.ensureLoaded(15);
    assert.equal(recovered.ok, true);
    assert.equal(recovered.rolledBack, true);
    assert.equal(recovered.record.corrupted, false);
    assert.deepEqual(Object.keys(recovered.record.locks), EXPECTED_LOCKS);
});

test('applyLocksAndReload valida chaves, grava antes de recarregar e emite evento de reload', async () => {
    const db = createMemorySanctuaryDb();
    const api = createFakeSanctuaryApi();
    const events = new EventEmitter();
    const reloadedEvents = [];
    events.on('viccs:housing:sanctuary:reloaded', (p) => reloadedEvents.push(p));

    const svc = createSanctuaryService({ db, sanctuaryApi: api, events });
    await svc.ensureLoaded(21);

    const rejected = await svc.applyLocksAndReload(21, { FakeLock: true });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.code, 'invalid_lock_key');

    const callOrder = [];
    const origSave = db.saveLayout.bind(db);
    db.saveLayout = async (...args) => {
        callOrder.push('db.saveLayout');
        return origSave(...args);
    };
    const origLoad = api.load.bind(api);
    api.load = async (...args) => {
        callOrder.push('api.load');
        return origLoad(...args);
    };

    const res = await svc.applyLocksAndReload(
        21,
        { Nurture_SancExpansion01: true, SanctuaryLightingAvailable: true },
        'golden',
        'expansion_purchase',
    );
    assert.equal(res.ok, true);
    assert.equal(res.reloaded, true);
    assert.equal(res.lighting, 'golden');
    assert.deepEqual(callOrder, ['db.saveLayout', 'api.load']);
    assert.deepEqual(Object.keys(res.locks), EXPECTED_LOCKS);
    assert.equal(res.locks.Nurture_SancExpansion01, true);
    assert.equal(res.locks.SanctuaryLightingAvailable, true);
    assert.equal(res.locks.Nurture_SancExpansion02, false);
    assert.equal(reloadedEvents.length, 1);
    assert.equal(reloadedEvents[0].roomId, 'house:21');
    assert.equal(reloadedEvents[0].reason, 'expansion_purchase');
});

test('backupLegacyLayout grava snapshot somente leitura em histórico sem alterar layouts v2', async () => {
    const db = createMemorySanctuaryDb();
    const svc = createSanctuaryService({ db, sanctuaryApi: null });

    const legacyRows = [
        { instance_uid: 'u1', prop_id: 'bed_oak', pos_x: 1, pos_y: 2, pos_z: 3 },
        { instance_uid: 'u2', prop_id: 'chair_wood', pos_x: 4, pos_y: 5, pos_z: 6 },
    ];

    const res = await svc.backupLegacyLayout(33, legacyRows);
    assert.equal(res.ok, true);
    assert.equal(res.rowCount, 2);
    assert.equal(res.historyEntry.reason, 'legacy_backup');
    assert.equal(res.historyEntry.layout.readOnly, true);
    assert.equal(res.historyEntry.layout.rowCount, 2);

    // Não cria nem sobrescreve viccs_house_sanctuary_layouts
    assert.equal(await db.getLayout(33), null);

    const history = await db.listHistory(33, 10);
    assert.equal(history.length, 1);
    assert.equal(history[0].reason, 'legacy_backup');
    assert.deepEqual(Object.keys(history[0].locks), EXPECTED_LOCKS);
});

test('unloadIfEmpty respeita ocupantes, faz flush ao esvaziar e stop limpa timers', async () => {
    const timers = createFakeTimers();
    const db = createMemorySanctuaryDb();
    const api = createFakeSanctuaryApi();
    const svc = createSanctuaryService({
        db,
        sanctuaryApi: api,
        setTimeoutFn: timers.setTimeoutFn,
        clearTimeoutFn: timers.clearTimeoutFn,
    });

    await svc.ensureLoaded(50);
    api.rooms.set('house:50', { objects: [{ id: 'sofa_1' }], beasts: [] });
    svc.scheduleSave(50);

    const busy = await svc.unloadIfEmpty(50, 2);
    assert.equal(busy.unloaded, false);
    assert.equal(busy.reason, 'occupied');
    assert.equal(timers.timers.size, 1);

    const unloaded = await svc.unloadIfEmpty(50, 0);
    assert.equal(unloaded.unloaded, true);
    assert.equal(unloaded.flushResult.saved, true);
    assert.equal(timers.timers.size, 0);
    assert.deepEqual(svc.getStatus().loadedHouseIds, []);
    assert.equal((await db.getLayout(50)).objectCount, 1);

    // stop() faz flush de salas ativas e pendentes
    await svc.ensureLoaded(51);
    api.rooms.set('house:51', { objects: [{ id: 'lamp_1' }, { id: 'lamp_2' }], beasts: [] });
    svc.scheduleSave(51);
    const stopRes = await svc.stop();
    assert.equal(stopRes.ok, true);
    assert.equal(stopRes.flushedCount, 1);
    assert.equal(timers.timers.size, 0);
    assert.deepEqual(svc.getStatus().loadedHouseIds, []);
    assert.equal((await db.getLayout(51)).objectCount, 2);
});

test('degradação limpa quando globalThis.Sanctuary não existe', async () => {
    const prev = globalThis.Sanctuary;
    delete globalThis.Sanctuary;
    try {
        const svc = createSanctuaryService({ db: createMemorySanctuaryDb() });
        assert.equal(svc.isAvailable(), false);
        assert.equal(svc.getStatus().available, false);

        const loadRes = await svc.ensureLoaded(9);
        assert.equal(loadRes.ok, false);
        assert.equal(loadRes.available, false);
        assert.equal(loadRes.code, 'sanctuary_unavailable');

        const flushRes = await svc.flushSave(9);
        assert.equal(flushRes.ok, false);
        assert.equal(flushRes.available, false);
    } finally {
        if (prev !== undefined) globalThis.Sanctuary = prev;
    }
});

test('recordExpansionOp e getExpansionOp suportam idempotência', async () => {
    const db = createMemorySanctuaryDb();
    const first = await db.recordExpansionOp({
        opId: 'exp_op_001',
        houseId: 12,
        characterId: 88,
        expansionId: 'sanc_exp_01',
        itemId: 'scroll_exp_01',
        lockKeys: ['Nurture_SancExpansion01'],
        status: 'pending',
    });
    assert.equal(first.existed, false);
    assert.equal(first.status, 'pending');

    const second = await db.recordExpansionOp({
        opId: 'exp_op_001',
        houseId: 12,
        characterId: 88,
        expansionId: 'sanc_exp_01',
        status: 'applied',
    });
    assert.equal(second.existed, true);
    assert.equal(second.status, 'applied');

    const fetched = await db.getExpansionOp('exp_op_001');
    assert.equal(fetched.houseId, 12);
    assert.equal(fetched.characterId, 88);
    assert.equal(fetched.status, 'applied');
    assert.deepEqual(fetched.lockKeys, ['Nurture_SancExpansion01']);
});

test('adaptador MariaDB cria as 3 tabelas novas e nunca toca viccs_house_layouts', async () => {
    const executed = [];
    const layoutTable = new Map();
    const historyTable = [];
    const expansionTable = new Map();
    let histId = 1;

    const fakeMysql = {
        async query(sql, params = []) {
            const norm = sql.replace(/\s+/g, ' ').trim();
            executed.push(norm);
            assert.equal(
                /\bviccs_house_layouts\b/i.test(norm),
                false,
                `Query proibida tocou viccs_house_layouts: ${norm}`,
            );

            if (norm.startsWith('CREATE TABLE')) return { affectedRows: 0 };
            if (norm.includes('FROM viccs_house_sanctuary_layouts WHERE house_id = ?')) {
                const row = layoutTable.get(params[0]);
                return row ? [row] : [];
            }
            if (norm.startsWith('INSERT INTO viccs_house_sanctuary_layouts')) {
                const [
                    house_id, room_id, schema_version, version,
                    layout_json, locks_json, lighting, object_count, backup_json, updated_at,
                ] = params;
                layoutTable.set(house_id, {
                    house_id, room_id, schema_version, version,
                    layout_json, locks_json, lighting, object_count, backup_json, updated_at,
                });
                return { affectedRows: 1 };
            }
            if (norm.startsWith('UPDATE viccs_house_sanctuary_layouts')) {
                const [
                    room_id, schema_version, version, layout_json,
                    locks_json, lighting, object_count, backup_json, updated_at, house_id,
                ] = params;
                layoutTable.set(house_id, {
                    house_id, room_id, schema_version, version,
                    layout_json, locks_json, lighting, object_count, backup_json, updated_at,
                });
                return { affectedRows: 1 };
            }
            if (norm.includes('SELECT id FROM viccs_house_sanctuary_history')) {
                const [hid, ver] = params;
                return historyTable.filter((h) => h.house_id === hid && h.version === ver).map((h) => ({ id: h.id }));
            }
            if (norm.startsWith('INSERT INTO viccs_house_sanctuary_history')) {
                const [house_id, version, reason, layout_json, locks_json, lighting, created_at] = params;
                const row = { id: histId++, house_id, version, reason, layout_json, locks_json, lighting, created_at };
                historyTable.push(row);
                return { insertId: row.id };
            }
            if (norm.includes('FROM viccs_house_sanctuary_history WHERE house_id = ?')) {
                const [hid, limit] = params;
                return historyTable.filter((h) => h.house_id === hid).sort((a, b) => b.id - a.id).slice(0, limit);
            }
            if (norm.includes('FROM viccs_house_expansion_ops WHERE op_id = ?')) {
                const row = expansionTable.get(params[0]);
                return row ? [row] : [];
            }
            if (norm.startsWith('INSERT INTO viccs_house_expansion_ops')) {
                const [op_id, house_id, character_id, expansion_id, item_id, lock_keys_json, status, created_at] = params;
                expansionTable.set(op_id, { op_id, house_id, character_id, expansion_id, item_id, lock_keys_json, status, created_at });
                return { affectedRows: 1 };
            }
            return [];
        },
    };

    const db = createSanctuaryDb({ mysql: fakeMysql });
    assert.equal(db.mode, 'mysql');
    const initRes = await db.initSchema();
    assert.deepEqual(initRes, { ok: true, mode: 'mysql' });
    assert.equal(ALL_SANCTUARY_TABLE_SQL.length, 3);

    await db.saveLayout({ houseId: 5, layout: { objects: [{ id: 'a' }] }, reason: 'init' });
    await db.saveLayout({ houseId: 5, layout: { objects: [{ id: 'a' }, { id: 'b' }] }, reason: 'update' });
    const row = await db.getLayout(5);
    assert.equal(row.version, 2);
    assert.equal(row.objectCount, 2);
    assert.equal(row.backup.version, 1);
    assert.deepEqual(Object.keys(row.locks), EXPECTED_LOCKS);

    await db.recordExpansionOp({ opId: 'sql_op_1', houseId: 5, characterId: 9, expansionId: 'exp1', lockKeys: ['Nurture_SancExpansion01'] });
    const op = await db.getExpansionOp('sql_op_1');
    assert.equal(op.expansionId, 'exp1');

    const hist = await db.listHistory(5, 10);
    assert.equal(hist.length, 2);
});
