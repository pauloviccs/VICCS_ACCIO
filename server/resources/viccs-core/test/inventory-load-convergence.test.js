// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Regression Test for hmp-inventory Local Patch (0.12.0)
// Arquivo: server/resources/viccs-core/test/hmp-inventory-patch.test.js
//
// Prova:
// 1. Handler de `hmp:character:loading` em hmp-inventory/dist/server.js
//    retorna a Promise real que só resolve após attach() terminar.
// 2. Quando waitForRevision(rev) rejeita com NATIVE_APPLY_FAILED
//    (ROW_MISMATCH/UNEXPECTED_ROW de item já esperado), attach() aguarda
//    a revisão seguinte (rev+1) e converge se todas as linhas estiverem intactas.
// 3. Se rev+1 perder um item esperado, não avançar, ou o erro não for
//    recuperável, attach() propaga o erro original sem engolir nada.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HMP_INV_PATH = path.resolve(__dirname, '../../hmp-inventory/dist/server.js');

function loadHmpInventoryHarness({ loadNativeRows, attachBehavior }) {
    const src = fs.readFileSync(HMP_INV_PATH, 'utf8');
    const events = new Map();
    const logs = { info: [], warn: [], error: [] };

    const hmpLib = {
        logger: {
            create: () => ({
                info: (m) => logs.info.push(String(m)),
                warn: (m) => logs.warn.push(String(m)),
                error: (m) => logs.error.push(String(m)),
                debug: () => {},
            }),
        },
        rateLimit: { create: () => ({ allow: () => true }) },
        config: {
            load: (_p, opts) => ({ ...(opts?.defaults || {}) }),
            env: { number: () => null, boolean: () => null },
        },
    };

    const hmpMysql = {
        migrate: async () => {},
        query: async () => [],
        single: async () => null,
        execute: async () => ({ affectedRows: 1 }),
        transaction: async (fn) => fn({ query: async () => [], single: async () => null, execute: async () => ({ affectedRows: 1 }) }),
    };

    const origRequire = require;
    const sb = {
        module: { exports: {} },
        exports: {},
        require: (id) => {
            if (id === 'node:path' || id === 'path') return origRequire('node:path');
            return origRequire(id);
        },
        process: { cwd: () => path.resolve(__dirname, '../../../../'), env: {} },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, TypeError, RangeError, Date, Map, Set, Array, Object, RegExp, Symbol,
        console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
        InventoryCatalog: null,
        PlayerManager: { getAll: () => [], getById: () => null },
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') return hmpLib;
                if (name === 'hmp-mysql') return hmpMysql;
                if (name === 'hmp-core') {
                    return {
                        characters: { active: () => null },
                    };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            onClient: () => {},
            emit: () => {},
        },
    };
    sb.globalThis = sb;
    vm.runInNewContext(src, sb, { filename: HMP_INV_PATH });

    // Substitui repositório carregado? Usamos loadNativeRows diretamente via db rows!
    void loadNativeRows;
    void attachBehavior;
    return { events, logs, src };
}

function extractNativeBridgeFromSource() {
    const src = fs.readFileSync(HMP_INV_PATH, 'utf8');
    const start = src.indexOf('    function callbackCall(player, method, ...args) {');
    const end = src.indexOf('module2.exports = { createNativeBridge: createNativeBridge2, sanitizeRows };');
    assert.ok(start > 0 && end > start, 'Bloco do patch local em hmp-inventory/dist/server.js deve existir');

    const snippet = `
        const messageOf2 = (e) => (e instanceof Error ? e.message : String(e));
        const sanitizeRows = (rows) => (Array.isArray(rows) ? rows.map((r) => ({ ...r })) : []);
        const normalizeGearCapacity = (v) => v;
        ${src.slice(start, end)}
        module.exports = { createNativeBridge2 };
    `;
    const mod = { exports: {} };
    vm.runInNewContext(snippet, {
        module: mod,
        exports: mod.exports,
        Promise, Math, Number, String, Boolean, Error, TypeError, RangeError, Date, Map, Set, Array, Object, RegExp,
        setTimeout, clearTimeout,
    }, { filename: 'hmp-inventory-native-bridge-slice.js' });
    return mod.exports.createNativeBridge2;
}

test('hmp:character:loading retorna Promise explícita que aguarda onCharacterLoading', () => {
    const { events, src } = loadHmpInventoryHarness({});
    const handler = events.get('hmp:character:loading');
    assert.equal(typeof handler, 'function');
    assert.match(src, /Events\.on\("hmp:character:loading",\s*\(payload\)\s*=>\s*\{\s*return resource\.onCharacterLoading\(payload\)\.catch\(/);

    const ret = handler({ session: { player: { id: 1, emit: () => {}, inventory: null } }, character: { id: 10 } });
    assert.ok(ret && typeof ret.then === 'function', 'handler de hmp:character:loading deve retornar uma Promise');
});

test('attach converge quando NATIVE_APPLY_FAILED (UNEXPECTED_ROW/ROW_MISMATCH) se resolve na revisão seguinte com todas as linhas intactas', async () => {
    const createNativeBridge2 = extractNativeBridgeFromSource();
    const expectedRows = [
        { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
        { itemId: 'Moonstone', holder: 'ResourceInventory', count: 3 },
    ];

    for (const errCode of ['UNEXPECTED_ROW', 'ROW_MISMATCH']) {
        const logs = { info: [], warn: [], error: [] };
        let liveRevision = 3;
        let currentRows = expectedRows.map((r) => ({ ...r }));
        const waitCalls = [];

        const player = {
            id: 4,
            inventory: {
                get revision() { return liveRevision; },
                list: () => currentRows,
                replace: (_rows, cb) => {
                    cb(null, { revision: 3 });
                    // Simula o host publicando rev 4 (drop da duplicata nativa) 20ms depois
                    setTimeout(() => { liveRevision = 4; }, 20);
                },
                waitForRevision: async (rev) => {
                    waitCalls.push(rev);
                    if (rev === 3) {
                        const err = new Error(`The client settled the inventory revision with native apply errors (BroomDarkWizard1@BroomStorage ${errCode})`);
                        err.code = 'NATIVE_APPLY_FAILED';
                        throw err;
                    }
                    return { revision: 4, applyErrors: [], rows: currentRows };
                },
            },
        };

        const bridge = createNativeBridge2({
            repository: { loadNative: async () => expectedRows, saveNative: async () => {} },
            core: { characters: { active: () => ({ id: 40 }) } },
            logger: {
                info: (m) => logs.info.push(String(m)),
                warn: (m) => logs.warn.push(String(m)),
                error: (m) => logs.error.push(String(m)),
                debug: () => {},
            },
        });

        const ok = await bridge.attach(player, { id: 40 });
        assert.equal(ok, true);
        assert.deepEqual(waitCalls, [3, 4], `Deve checar rev 3 e convergir em rev 4 (${errCode})`);
        assert.equal(logs.error.length, 0);
        assert.ok(logs.info.some((l) => l.includes('converged') && l.includes('rev 3 -> 4') && l.includes(errCode)));
    }
});

test('attach propaga erro original quando rev+1 perde item esperado, não avança ou o erro não é recuperável', async () => {
    const createNativeBridge2 = extractNativeBridgeFromSource();
    const expectedRows = [
        { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
        { itemId: 'Moonstone', holder: 'ResourceInventory', count: 3 },
    ];
    const logger = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };

    // Caso 1: rev+1 perde a vassoura esperada -> DEVE lançar
    {
        let liveRevision = 3;
        const player = {
            id: 5,
            inventory: {
                get revision() { return liveRevision; },
                list: () => [{ itemId: 'Moonstone', holder: 'ResourceInventory', count: 3 }],
                replace: (_rows, cb) => { cb(null, { revision: 3 }); liveRevision = 4; },
                waitForRevision: async (rev) => {
                    if (rev === 3) {
                        const err = new Error('The client settled the inventory revision with native apply errors (BroomDarkWizard1@BroomStorage UNEXPECTED_ROW)');
                        err.code = 'NATIVE_APPLY_FAILED';
                        throw err;
                    }
                    return { revision: 4, applyErrors: [] };
                },
            },
        };
        const bridge = createNativeBridge2({
            repository: { loadNative: async () => expectedRows, saveNative: async () => {} },
            core: { characters: { active: () => ({ id: 50 }) } },
            logger,
        });
        await assert.rejects(() => bridge.attach(player, { id: 50 }), /UNEXPECTED_ROW/);
    }

    // Caso 2: erro não é ROW_MISMATCH/UNEXPECTED_ROW (ex.: item não esperado) -> DEVE lançar
    {
        let liveRevision = 4;
        const player = {
            id: 6,
            inventory: {
                get revision() { return liveRevision; },
                list: () => expectedRows,
                replace: (_rows, cb) => { cb(null, { revision: 3 }); },
                waitForRevision: async () => {
                    const err = new Error('The client settled the inventory revision with native apply errors (UnknownItem@Inventory APPLY_DENIED)');
                    err.code = 'NATIVE_APPLY_FAILED';
                    throw err;
                },
            },
        };
        const bridge = createNativeBridge2({
            repository: { loadNative: async () => expectedRows, saveNative: async () => {} },
            core: { characters: { active: () => ({ id: 60 }) } },
            logger,
        });
        await assert.rejects(() => bridge.attach(player, { id: 60 }), /APPLY_DENIED/);
    }

    // Caso 3: revisão nunca avança -> DEVE lançar
    {
        const player = {
            id: 7,
            inventory: {
                get revision() { return 3; },
                list: () => expectedRows,
                replace: (_rows, cb) => { cb(null, { revision: 3 }); },
                waitForRevision: async () => {
                    const err = new Error('The client settled the inventory revision with native apply errors (BroomDarkWizard1@BroomStorage ROW_MISMATCH)');
                    err.code = 'NATIVE_APPLY_FAILED';
                    throw err;
                },
            },
        };
        const bridge = createNativeBridge2({
            repository: { loadNative: async () => expectedRows, saveNative: async () => {} },
            core: { characters: { active: () => ({ id: 70 }) } },
            logger,
        });
        await assert.rejects(() => bridge.attach(player, { id: 70 }), /ROW_MISMATCH/);
    }
});

