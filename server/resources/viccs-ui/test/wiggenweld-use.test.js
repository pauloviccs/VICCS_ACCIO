'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const defaultGridConfig = require('../config/inventory-grid.default.json');
const GridEngine = require('../ui/inventory/grid-engine');
const {
    createInventoryGridService,
    deepMergeConfig,
    isWiggenweldItem,
    readPlayerHealthForPotion,
    mapWiggenweldError,
    WIGGENWELD_ITEM_ID,
    WIGGENWELD_HOLDER,
    WIGGENWELD_NAME,
} = require('../server/inventory-grid-service');

function createMockHarness({
    hp = 120,
    maxHp = 400,
    isDead = false,
    omitSetHealth = false,
    initialNative = [{ itemId: WIGGENWELD_ITEM_ID, holder: WIGGENWELD_HOLDER, count: 3 }],
    revision = 10,
    patchBehavior = 'ok',
    useRemoveFallback = false,
    applyErrorsOnWait = [],
    setHealthThrows = false,
    saveThrows = false,
    configOverride = null,
} = {}) {
    let nativeRows = initialNative.map((r) => ({ ...r }));
    let currentRev = revision;
    let currentHp = hp;
    const emitted = [];
    const notices = [];
    const audioCues = [];
    const logs = [];
    const saves = [];
    const patchCalls = [];
    const removeCalls = [];
    const giveCalls = [];
    const setHealthCalls = [];
    const waitCalls = [];

    const player = {
        id: 77,
        connected: true,
        nickname: 'BruxoTeste',
        house: 'gryffindor',
        get health() { return currentHp; },
        get maxHealth() { return maxHp; },
        isDead,
        emit(ev, raw) {
            let data = raw;
            if (typeof raw === 'string') {
                try { data = JSON.parse(raw); } catch (_) { }
            }
            emitted.push({ ev, data });
        },
        inventory: {
            get revision() { return currentRev; },
            list() { return nativeRows.map((r) => ({ ...r })); },
            async waitForRevision(rev) {
                waitCalls.push(rev);
                if (patchBehavior === 'wait_reject_failed') {
                    const err = new Error('The client settled the inventory revision with native apply errors');
                    err.code = 'NATIVE_APPLY_FAILED';
                    throw err;
                }
                if (patchBehavior === 'wait_timeout') {
                    const err = new Error('timeout');
                    err.code = 'NATIVE_APPLY_TIMEOUT';
                    throw err;
                }
                return {
                    items: nativeRows.map((r) => ({ ...r })),
                    sequence: rev,
                    appliedRevision: rev,
                    applyErrors: applyErrorsOnWait,
                };
            },
        },
    };

    if (!omitSetHealth) {
        player.setHealth = (val) => {
            setHealthCalls.push(val);
            if (setHealthThrows) {
                throw new Error('native setHealth rejected');
            }
            currentHp = Math.max(0, Math.min(maxHp > 0 ? maxHp : val, val));
        };
    }

    const applyRemoveOp = (itemId, count, variation) => {
        const idx = nativeRows.findIndex((r) => r.itemId === itemId && (!variation || (r.variation || '') === variation));
        if (idx < 0 || nativeRows[idx].count < count) {
            const err = new Error('Authoritative inventory has no matching item');
            err.code = 'ITEM_NOT_FOUND';
            throw err;
        }
        nativeRows[idx].count -= count;
        if (nativeRows[idx].count <= 0) nativeRows.splice(idx, 1);
    };

    const applyGiveOp = (itemId, count, variation) => {
        const idx = nativeRows.findIndex((r) => r.itemId === itemId && (!variation || (r.variation || '') === variation));
        if (idx >= 0) nativeRows[idx].count += count;
        else nativeRows.push({ itemId, holder: WIGGENWELD_HOLDER, count, ...(variation ? { variation } : {}) });
    };

    if (!useRemoveFallback) {
        player.inventory.patch = (ops, opts, cb) => {
            patchCalls.push({ ops, opts });
            const op = ops[0];
            if (op.op === 'give') {
                giveCalls.push({ op, opts });
                applyGiveOp(op.itemId, op.count || 1, op.variation || '');
                currentRev += 1;
                setImmediate(() => cb(null, { revision: currentRev, rows: nativeRows.length }));
                return;
            }
            if (patchBehavior === 'stale') {
                const err = new Error('stale revision');
                err.code = 'STALE_REVISION';
                setImmediate(() => cb(err, null));
                return;
            }
            if (patchBehavior === 'sync_throw') {
                const err = new Error('patch boom');
                err.code = 'NATIVE_APPLY_FAILED';
                throw err;
            }
            if (patchBehavior === 'delay_ok') {
                setTimeout(() => {
                    applyRemoveOp(op.itemId, op.count || 1, op.variation || '');
                    currentRev += 1;
                    cb(null, { revision: currentRev, rows: nativeRows.length });
                }, 40);
                return;
            }
            if (patchBehavior === 'ok' || patchBehavior === 'wait_reject_failed' || patchBehavior === 'wait_timeout') {
                if (patchBehavior === 'ok') {
                    applyRemoveOp(op.itemId, op.count || 1, op.variation || '');
                }
                currentRev += 1;
                setImmediate(() => cb(null, { revision: currentRev, rows: nativeRows.length }));
                return;
            }
            const err = new Error('unexpected patchBehavior');
            setImmediate(() => cb(err, null));
        };
    } else {
        player.inventory.remove = (itemId, count, opts, cb) => {
            removeCalls.push({ itemId, count, opts });
            applyRemoveOp(itemId, count, opts?.variation || '');
            currentRev += 1;
            setImmediate(() => cb(null, { revision: currentRev, rows: nativeRows.length }));
        };
    }

    const dbState = { characterId: 501, bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] };
    const db = {
        getInventoryLayout: async () => ({ ...dbState, placements: { ...dbState.placements }, safePins: [...dbState.safePins] }),
        saveInventoryLayout: async (_cid, patch) => { Object.assign(dbState, patch); },
    };

    const invApi = {
        inventory: {
            get: async () => ({
                items: nativeRows.map((r) => ({
                    source: 'native',
                    slot: null,
                    name: WIGGENWELD_NAME,
                    itemId: r.itemId,
                    label: 'Wiggenweld Potion',
                    holder: r.holder,
                    amount: r.count,
                    variation: r.variation || '',
                    category: 'Potion Usable',
                    kind: 'item',
                    usable: false, // simula host/fallback antigo sem usableFromInventory
                })),
                custom: [],
                native: [],
                usedSlots: nativeRows.length,
                weight: 0,
                container: { slots: 50, maxWeight: 35 },
            }),
        },
        native: {
            save: async (p, ch) => {
                if (saveThrows) throw new Error('mysql down');
                saves.push({ playerId: p.id, charId: ch?.id, rows: nativeRows.map((r) => ({ ...r })) });
                return true;
            },
        },
    };

    const svc = createInventoryGridService({
        defaultConfig: defaultGridConfig,
        loadConfigOverride: () => configOverride,
        getDatabase: () => db,
        getInventoryApi: () => invApi,
        getCoreApi: () => ({ characters: { active: () => ({ id: 501, name: 'Hermione Teste' }) } }),
        notify: (_p, payload) => notices.push(payload),
        audioCue: (_p, cue) => audioCues.push(cue),
        logger: {
            warn: (m) => logs.push({ level: 'warn', m }),
            error: (m) => logs.push({ level: 'error', m }),
            info: (m) => logs.push({ level: 'info', m }),
        },
    });

    return {
        svc,
        player,
        emitted,
        notices,
        audioCues,
        logs,
        saves,
        patchCalls,
        removeCalls,
        giveCalls,
        setHealthCalls,
        waitCalls,
        getHp: () => currentHp,
        getRows: () => nativeRows.map((r) => ({ ...r })),
    };
}

test('Wiggenweld: identificador nativo real (WoundCleaning / HealthPotionStorage) e regra de grid em Poções', async () => {
    assert.equal(WIGGENWELD_ITEM_ID, 'WoundCleaning');
    assert.equal(WIGGENWELD_HOLDER, 'HealthPotionStorage');
    assert.equal(WIGGENWELD_NAME, 'native:wiggenweld_potion');

    assert.equal(isWiggenweldItem({ source: 'native', itemId: 'WoundCleaning', holder: 'HealthPotionStorage', name: 'native:wiggenweld_potion' }), true);
    assert.equal(isWiggenweldItem({ source: 'native', itemId: 'woundcleaning', holder: 'HealthPotionStorage', name: 'native:woundcleaning' }), true);
    assert.equal(isWiggenweldItem({ source: 'custom', slot: 1, name: 'wiggenweld', itemId: null }), false);
    assert.equal(isWiggenweldItem({ source: 'native', itemId: 'AMFillPotion', holder: 'SanctuaryWheel', name: 'native:focus_potion' }), false);

    const merged = deepMergeConfig(defaultGridConfig, {});
    const spec = GridEngine.resolveItemSpec(
        { source: 'native', name: WIGGENWELD_NAME, itemId: WIGGENWELD_ITEM_ID, holder: WIGGENWELD_HOLDER, category: 'Potion Usable' },
        merged,
    );
    assert.equal(spec.category, 'Poções');
    assert.equal(spec.w, 1);
    assert.equal(spec.h, 1);
    assert.equal(spec.weightKg, 0.25);

    const h = createMockHarness();
    const gridState = await h.svc.buildPlayerGridState(h.player);
    assert.equal(gridState.items[0].usable, true, 'Wiggenweld nativo deve ser exposto como usable: true mesmo em catálogo fallback');
});

test('Wiggenweld sucesso: consome 1 unidade via patch+expectedRevision, cura 1x, persiste para relog e emite feedback PT-BR', async () => {
    const h = createMockHarness({ hp: 120, maxHp: 400, initialNative: [{ itemId: 'WoundCleaning', holder: 'HealthPotionStorage', count: 3 }], revision: 10 });
    const res = await h.svc.handleGridAction(h.player, {
        action: 'potion:use',
        key: 'n:WoundCleaning:',
        itemId: 'WoundCleaning',
    });

    assert.equal(res.ok, true);
    assert.equal(res.code, 'WIGGENWELD_USED');
    assert.equal(res.healed, 200);
    assert.equal(res.healthBefore, 120);
    assert.equal(res.healthAfter, 320);
    assert.equal(res.remainingAmount, 2);

    assert.equal(h.patchCalls.length, 1);
    assert.deepEqual(h.patchCalls[0].ops, [{ op: 'remove', itemId: 'WoundCleaning', count: 1 }]);
    assert.deepEqual(h.patchCalls[0].opts, { expectedRevision: 10 });
    assert.deepEqual(h.waitCalls, [11]);

    assert.deepEqual(h.setHealthCalls, [320]);
    assert.equal(h.getHp(), 320);
    assert.equal(h.getRows()[0].count, 2);

    assert.equal(h.saves.length, 1, 'deve persistir imediatamente em MySQL para sobreviver a relog');
    assert.equal(h.saves[0].charId, 501);
    assert.equal(h.saves[0].rows[0].count, 2);

    const consumedEv = h.emitted.find((e) => e.ev === 'viccs:inventory:consumed');
    assert.ok(consumedEv);
    assert.equal(consumedEv.data.consumed, true);
    assert.equal(consumedEv.data.deltaAmount, 1);
    assert.equal(consumedEv.data.remainingAmount, 2);
    assert.equal(consumedEv.data.floatingText, '+200 Vida');

    assert.ok(h.notices.some((n) => n.tone === 'success' && /200/.test(n.description)));
    assert.equal(h.audioCues.includes('uiConfirm'), false, 'não deve empilhar uiConfirm sobre consumeFx');
    const fxEv = h.emitted.find((e) => e.ev === 'viccs:inventory:consumeFx');
    assert.ok(fxEv, 'deve emitir consumeFx único para Wiggenweld');
    assert.equal(fxEv.data.sfxCategory, 'pocao');
    assert.notEqual(fxEv.data.sfx, 'UI_Location_Discover_Safe');
    assert.notEqual(fxEv.data.sfx, 'COM_38_Chest_Appearing_Stinger');

    const stateEv = h.emitted.filter((e) => e.ev === 'viccs:inventory:grid:state').pop();
    assert.equal(stateEv.data.lastAction.ok, true);
    assert.match(stateEv.data.lastAction.message, /Poção Wiggenweld usada: \+200 de vida \(120 → 320\/400\)/);
});

test('Wiggenweld clamp: não ultrapassa maxHealth e consome exatamente 1 unidade', async () => {
    const h = createMockHarness({ hp: 350, maxHp: 400, initialNative: [{ itemId: 'WoundCleaning', holder: 'HealthPotionStorage', count: 2 }] });
    const res = await h.svc.handleGridAction(h.player, { action: 'potion:use', key: 'n:WoundCleaning:' });

    assert.equal(res.ok, true);
    assert.equal(res.healed, 50);
    assert.equal(res.healthAfter, 400);
    assert.deepEqual(h.setHealthCalls, [400]);
    assert.equal(h.getRows()[0].count, 1);
});

test('Wiggenweld vida cheia: recusa sem consumir e sem chamar setHealth, com motivo PT-BR', async () => {
    const h = createMockHarness({ hp: 400, maxHp: 400, initialNative: [{ itemId: 'WoundCleaning', holder: 'HealthPotionStorage', count: 3 }] });
    const res = await h.svc.handleGridAction(h.player, { action: 'potion:use', key: 'n:WoundCleaning:' });

    assert.equal(res.ok, false);
    assert.equal(res.code, 'HEALTH_FULL');
    assert.match(res.error, /vida já está cheia/i);
    assert.equal(h.patchCalls.length, 0);
    assert.equal(h.removeCalls.length, 0);
    assert.equal(h.setHealthCalls.length, 0);
    assert.equal(h.saves.length, 0);
    assert.equal(h.getRows()[0].count, 3);
    assert.equal(h.emitted.some((e) => e.ev === 'viccs:inventory:consumed'), false);
    assert.ok(h.audioCues.includes('denied'));
});

test('Wiggenweld sem item: recusa sem patch e sem curar, com mensagem PT-BR', async () => {
    const h = createMockHarness({ hp: 100, maxHp: 400, initialNative: [] });
    const res = await h.svc.handleGridAction(h.player, { action: 'potion:use', key: 'n:WoundCleaning:' });

    assert.equal(res.ok, false);
    assert.equal(res.code, 'ITEM_NOT_FOUND');
    assert.match(res.error, /não possui Poção Wiggenweld/i);
    assert.equal(h.patchCalls.length, 0);
    assert.equal(h.setHealthCalls.length, 0);
    assert.equal(h.getHp(), 100);
});

test('Wiggenweld bloqueia jogador incapacitado ou com vida indisponível sem consumir', async () => {
    const dead = createMockHarness({ hp: 0, maxHp: 400, isDead: true });
    const resDead = await dead.svc.handleGridAction(dead.player, { action: 'potion:use' });
    assert.equal(resDead.ok, false);
    assert.equal(resDead.code, 'PLAYER_DEAD');
    assert.equal(dead.patchCalls.length, 0);
    assert.equal(dead.setHealthCalls.length, 0);

    const noMax = createMockHarness({ hp: 100, maxHp: 0 });
    const resNoMax = await noMax.svc.handleGridAction(noMax.player, { action: 'potion:use' });
    assert.equal(resNoMax.ok, false);
    assert.equal(resNoMax.code, 'HEALTH_UNAVAILABLE');
    assert.equal(noMax.patchCalls.length, 0);
    assert.equal(noMax.setHealthCalls.length, 0);

    const noSetter = createMockHarness({ hp: 100, maxHp: 400, omitSetHealth: true });
    const resNoSetter = await noSetter.svc.handleGridAction(noSetter.player, { action: 'potion:use' });
    assert.equal(resNoSetter.ok, false);
    assert.equal(resNoSetter.code, 'HEAL_UNAVAILABLE');
    assert.equal(noSetter.patchCalls.length, 0);

    assert.equal(readPlayerHealthForPotion(null).ok, false);
    assert.match(mapWiggenweldError({ code: 'USE_DECLINED' }).message, /recusou usar/i);
    assert.match(mapWiggenweldError({ code: 'NATIVE_USE_COUNT_MISMATCH' }).message, /1 unidade/i);
});

test('Wiggenweld erro de patch/waitForRevision/applyErrors: nunca cura sem confirmação do consumo', async () => {
    for (const [behavior, expectedCode, msgRegex] of [
        ['stale', 'STALE_REVISION', /inventário mudou/i],
        ['sync_throw', 'NATIVE_APPLY_FAILED', /recusou consumir/i],
        ['wait_reject_failed', 'NATIVE_APPLY_FAILED', /recusou consumir/i],
        ['wait_timeout', 'NATIVE_APPLY_TIMEOUT', /Tempo esgotado/i],
    ]) {
        const h = createMockHarness({ hp: 100, maxHp: 400, patchBehavior: behavior });
        const res = await h.svc.handleGridAction(h.player, { action: 'potion:use' });
        assert.equal(res.ok, false, behavior);
        assert.equal(res.code, expectedCode, behavior);
        assert.match(res.error, msgRegex, behavior);
        assert.equal(h.setHealthCalls.length, 0, `${behavior} não deve curar`);
        assert.equal(h.getHp(), 100, `${behavior} deve preservar vida`);
        assert.equal(h.emitted.some((e) => e.ev === 'viccs:inventory:consumed'), false, `${behavior} não deve emitir consumed`);
    }

    const withApplyErrors = createMockHarness({
        hp: 100,
        maxHp: 400,
        applyErrorsOnWait: [{ itemId: 'WoundCleaning', holder: 'HealthPotionStorage', code: 'ROW_MISMATCH' }],
    });
    const resErr = await withApplyErrors.svc.handleGridAction(withApplyErrors.player, { action: 'potion:use' });
    assert.equal(resErr.ok, false);
    assert.equal(resErr.code, 'NATIVE_APPLY_FAILED');
    assert.equal(withApplyErrors.setHealthCalls.length, 0);
});

test('Wiggenweld fallback remove(), proteção de clique duplo, rollback se setHealth falhar e handleItemUsed nativo', async () => {
    const fb = createMockHarness({ hp: 150, maxHp: 300, useRemoveFallback: true });
    const fbRes = await fb.svc.handleGridAction(fb.player, { action: 'potion:use' });
    assert.equal(fbRes.ok, true);
    assert.equal(fb.removeCalls.length, 1);
    assert.equal(fb.removeCalls[0].itemId, 'WoundCleaning');
    assert.equal(fb.removeCalls[0].count, 1);
    assert.deepEqual(fb.setHealthCalls, [300]);

    const race = createMockHarness({ hp: 100, maxHp: 400, patchBehavior: 'delay_ok' });
    const [r1, r2] = await Promise.all([
        race.svc.handleGridAction(race.player, { action: 'potion:use' }),
        race.svc.handleGridAction(race.player, { action: 'potion:use' }),
    ]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, false);
    assert.equal(r2.code, 'POTION_USE_IN_FLIGHT');
    assert.equal(race.patchCalls.length, 1);
    assert.equal(race.setHealthCalls.length, 1);
    assert.equal(race.getRows()[0].count, 2);

    const boom = createMockHarness({ hp: 100, maxHp: 400, setHealthThrows: true });
    const boomRes = await boom.svc.handleGridAction(boom.player, { action: 'potion:use' });
    assert.equal(boomRes.ok, false);
    assert.equal(boomRes.code, 'HEAL_APPLY_FAILED');
    assert.match(boomRes.error, /devolvida ao inventário/i);
    assert.equal(boom.giveCalls.length, 1);
    assert.equal(boom.getRows()[0].count, 3, 'poção deve ser devolvida se setHealth lançar erro');

    const nat = createMockHarness({ hp: 200, maxHp: 400 });
    await nat.svc.handleItemUsed({
        player: nat.player,
        source: 'native',
        itemId: 'WoundCleaning',
        variation: '',
        item: { name: WIGGENWELD_NAME, nativeId: 'WoundCleaning', label: 'Wiggenweld Potion', category: 'Potion Usable', consumable: true },
    });
    const natConsumed = nat.emitted.find((e) => e.ev === 'viccs:inventory:consumed');
    assert.ok(natConsumed);
    assert.equal(natConsumed.data.consumed, true);
    assert.equal(natConsumed.data.deltaAmount, 1);
});

test('UI inventory/app.js: Wiggenweld usa invgrid:action potion:use sem -1 falso, bloqueia duplo clique e traduz actionError para PT-BR', () => {
    const sentEvents = [];
    const windowListeners = new Map();
    const elements = new Map();

    const makeEl = (id = '') => {
        const classes = new Set();
        const attrs = new Map();
        const listeners = new Map();
        const el = {
            id,
            textContent: '',
            value: '',
            src: '',
            alt: '',
            title: '',
            disabled: false,
            dataset: {},
            style: { setProperty() {} },
            children: [],
            onclick: null,
            classList: {
                add: (...ns) => ns.forEach((n) => classes.add(n)),
                remove: (...ns) => ns.forEach((n) => classes.delete(n)),
                toggle: (n, force) => {
                    const next = force === undefined ? !classes.has(n) : Boolean(force);
                    if (next) classes.add(n);
                    else classes.delete(n);
                    return next;
                },
                contains: (n) => classes.has(n),
            },
            setAttribute: (k, v) => attrs.set(k, String(v)),
            getAttribute: (k) => attrs.get(k),
            append: (...ns) => el.children.push(...ns),
            appendChild: (n) => el.children.push(n),
            replaceChildren: (...ns) => { el.children = [...ns]; },
            remove: () => {},
            addEventListener: (ev, fn) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev).push(fn);
            },
            dispatch: (ev, arg = {}) => {
                if (ev === 'click' && typeof el.onclick === 'function') el.onclick(arg);
                for (const fn of listeners.get(ev) || []) fn(arg);
            },
            querySelector: () => null,
            querySelectorAll: () => [],
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 500, height: 300 }),
        };
        return el;
    };

    const getEl = (id) => {
        if (!elements.has(id)) elements.set(id, makeEl(id));
        return elements.get(id);
    };

    const timers = [];
    const sandbox = {
        console,
        CSS: { escape: (s) => String(s) },
        setTimeout: (fn) => { const id = timers.push(fn); return id; },
        clearTimeout: () => {},
        document: {
            documentElement: { setAttribute() {}, style: { setProperty() {} } },
            body: makeEl('body'),
            getElementById: getEl,
            createElement: (tag) => makeEl(tag),
            querySelector: () => null,
            querySelectorAll: () => [],
        },
        callEvent: (ev, raw) => sentEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    sandbox.window = {
        ...sandbox,
        innerWidth: 1360,
        localStorage: { getItem: () => null, setItem: () => {} },
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/inventory/grid-engine.js'), 'utf8'), sandbox, { filename: 'grid-engine.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8'), sandbox, { filename: 'app.js' });

    const wiggenItem = {
        source: 'native',
        slot: null,
        name: 'native:wiggenweld_potion',
        itemId: 'WoundCleaning',
        holder: 'HealthPotionStorage',
        label: 'Wiggenweld Potion',
        category: 'Potion Usable',
        amount: 3,
        usable: false,
    };
    const customItem = {
        source: 'custom',
        slot: 1,
        name: 'wiggenweld',
        label: 'Poção Wiggenweld Custom',
        category: 'Poções',
        amount: 2,
        usable: true,
    };

    windowListeners.get('model')({ detail: { title: 'Teste', items: [wiggenItem, customItem], container: { slots: 50, maxWeight: 35 } } });

    // Seleciona Wiggenweld nativo
    const tiles = getEl('inv-tarkov-items').children;
    assert.equal(tiles.length, 2);
    tiles[0].dispatch('click');

    const useBtn = getEl('ins-btn-use');
    assert.equal(useBtn.classList.contains('hidden'), false, 'botão Usar Poção deve aparecer mesmo se usable vier false do fallback');
    assert.equal(useBtn.textContent, 'Usar Poção');
    assert.equal(useBtn.disabled, false);

    // 1º clique dispara potion:use (não 'use' legado) e NÃO aplica is-consuming otimista
    useBtn.dispatch('click');
    const potionCalls = () => sentEvents.filter((e) => e.ev === 'invgrid:action' && e.payload.action === 'potion:use');
    assert.equal(potionCalls().length, 1);
    assert.equal(potionCalls()[0].payload.itemId, 'WoundCleaning');
    assert.equal(sentEvents.some((e) => e.ev === 'use'), false);
    assert.equal(useBtn.disabled, true);
    assert.equal(useBtn.textContent, 'Usando poção...');
    assert.equal(tiles[0].classList.contains('is-consuming'), false);

    // 2º clique enquanto pendente é bloqueado
    useBtn.dispatch('click');
    assert.equal(potionCalls().length, 1);

    // Resposta de vida cheia libera botão e mostra PT-BR
    windowListeners.get('viccs:inventory:grid:state')({
        detail: {
            items: [wiggenItem, customItem],
            lastAction: { seq: 1, ok: false, action: 'potion:use', code: 'HEALTH_FULL', message: 'Sua vida já está cheia; nenhuma Poção Wiggenweld foi consumida.' },
        },
    });
    assert.equal(getEl('inv-status-msg').textContent, 'Sua vida já está cheia; nenhuma Poção Wiggenweld foi consumida.');
    assert.equal(useBtn.disabled, false);
    assert.equal(useBtn.textContent, 'Usar Poção');

    // Item custom legado continua indo pelo evento 'use'
    getEl('inv-tarkov-items').children[1].dispatch('click');
    assert.equal(useBtn.textContent, 'Usar / Consumir');
    useBtn.dispatch('click');
    assert.equal(sentEvents.some((e) => e.ev === 'use' && e.payload.source === 'custom' && e.payload.name === 'wiggenweld'), true);

    // Tradução de actionError em inglês para PT-BR
    windowListeners.get('actionError')({ detail: { message: 'USE_DECLINED: The native game declined the item-use request' } });
    assert.match(getEl('inv-status-msg').textContent, /recusou usar a poção/i);
    windowListeners.get('actionError')({ detail: { message: 'NATIVE_APPLY_FAILED: bad row' } });
    assert.match(getEl('inv-status-msg').textContent, /recusou aplicar a alteração/i);
});

test('Wiggenweld contrato estrito ArcaneMP 1.19.3: sem player.health/getHealth(), usa hmp-pvp.vitals / Pvp.getVitals e isDead()', async () => {
    const createStrict1193Player = ({ hp = 120, maxHp = 400, dead = false, count = 3, revision = 20, useGlobalPvp = false } = {}) => {
        const rows = count > 0 ? [{ itemId: WIGGENWELD_ITEM_ID, holder: WIGGENWELD_HOLDER, count }] : [];
        let curRev = revision;
        let curHp = hp;
        const setHealthCalls = [];
        const patchCalls = [];
        const player = {
            id: 901,
            connected: true,
            nickname: 'Estrito1193',
            house: 'slytherin',
            get maxHealth() { return maxHp; },
            isDead: () => dead,
            setHealth(v) { setHealthCalls.push(v); curHp = Math.min(maxHp, Math.max(0, v)); },
            emit() {},
            inventory: {
                get revision() { return curRev; },
                list: () => rows.map((r) => ({ ...r })),
                patch(ops, opts, cb) {
                    patchCalls.push({ ops, opts });
                    const row = rows.find((r) => r.itemId === ops[0].itemId);
                    if (row) row.count -= ops[0].count;
                    curRev += 1;
                    setImmediate(() => cb(null, { revision: curRev, rows: rows.length }));
                },
                waitForRevision: async (rev) => ({ items: rows.map((r) => ({ ...r })), sequence: rev, appliedRevision: rev, applyErrors: [] }),
            },
        };
        // Garante que NÃO existem .health nem .getHealth() (lança se acessados!)
        Object.defineProperty(player, 'health', { get() { throw new Error('player.health não existe no 1.19.3!'); } });
        Object.defineProperty(player, 'getHealth', { get() { throw new Error('player.getHealth não existe no 1.19.3!'); } });
        const vitalsObj = () => ({ hp: curHp, max: maxHp, level: 10, ageMs: 120 });
        return {
            player,
            setHealthCalls,
            patchCalls,
            getHp: () => curHp,
            getRows: () => rows.map((r) => ({ ...r })),
            pvpApi: useGlobalPvp ? null : { vitals: (id) => (id === 901 ? vitalsObj() : null) },
            pvpGlobal: useGlobalPvp ? { getVitals: (id) => (id === 901 ? vitalsObj() : null) } : null,
        };
    };

    // 1) hmp-pvp.vitals + isDead() === false -> cura e consome 1 unidade sem tocar .health/.getHealth()
    const s1 = createStrict1193Player({ hp: 100, maxHp: 400, count: 3 });
    const dbState = { characterId: 801, bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] };
    const saves = [];
    const svc1 = createInventoryGridService({
        defaultConfig: defaultGridConfig,
        getDatabase: () => ({ getInventoryLayout: async () => ({ ...dbState }), saveInventoryLayout: async () => {} }),
        getInventoryApi: () => ({
            inventory: { get: async () => ({ items: [], custom: [], native: [], usedSlots: 0, weight: 0, container: { slots: 50, maxWeight: 35 } }) },
            native: { save: async (p, ch) => { saves.push({ pid: p.id, cid: ch.id, rows: s1.getRows() }); return true; } },
        }),
        getCoreApi: () => ({ characters: { active: () => ({ id: 801, name: 'Estrito' }) } }),
        getPvpApi: () => s1.pvpApi,
        notify: () => {},
        audioCue: () => {},
        logger: { warn() {}, error() {}, info() {} },
    });

    const res1 = await svc1.handleGridAction(s1.player, { action: 'potion:use', key: 'n:WoundCleaning:' });
    assert.equal(res1.ok, true);
    assert.equal(res1.healed, 200);
    assert.equal(res1.healthAfter, 300);
    assert.deepEqual(s1.setHealthCalls, [300]);
    assert.equal(s1.patchCalls.length, 1);
    assert.equal(s1.getRows()[0].count, 2);
    assert.equal(saves.length, 1);

    // 2) global.Pvp.getVitals fallback quando hmp-pvp não está disponível
    const s2 = createStrict1193Player({ hp: 150, maxHp: 300, count: 2, useGlobalPvp: true });
    const snap2 = readPlayerHealthForPotion(s2.player, { pvpApi: null, pvpGlobal: s2.pvpGlobal });
    assert.equal(snap2.ok, true);
    assert.equal(snap2.hp, 150);
    assert.equal(snap2.max, 300);
    assert.equal(snap2.source, 'Pvp.getVitals');

    // 3) isDead() função retornando true bloqueia sem consumir nem chamar setHealth
    const s3 = createStrict1193Player({ hp: 0, maxHp: 400, dead: true, count: 3 });
    const snap3 = readPlayerHealthForPotion(s3.player, { pvpApi: s3.pvpApi });
    assert.equal(snap3.ok, false);
    assert.equal(snap3.code, 'PLAYER_DEAD');

    // 4) vitals === null (antes do 1º report) e maxHealth === 0 -> HEALTH_UNAVAILABLE sem consumir
    const s4 = createStrict1193Player({ hp: 100, maxHp: 0, count: 3 });
    const snap4 = readPlayerHealthForPotion(s4.player, { pvpApi: { vitals: () => null }, pvpGlobal: null });
    assert.equal(snap4.ok, false);
    assert.equal(snap4.code, 'HEALTH_UNAVAILABLE');

    // 5) Vida cheia lida via hmp-pvp.vitals recusa sem consumir
    const s5 = createStrict1193Player({ hp: 400, maxHp: 400, count: 3 });
    const svc5 = createInventoryGridService({
        defaultConfig: defaultGridConfig,
        getDatabase: () => ({ getInventoryLayout: async () => ({ ...dbState }), saveInventoryLayout: async () => {} }),
        getInventoryApi: () => ({ inventory: { get: async () => ({ items: [] }) }, native: { save: async () => true } }),
        getCoreApi: () => ({ characters: { active: () => ({ id: 801, name: 'Estrito' }) } }),
        getPvpApi: () => s5.pvpApi,
        notify: () => {},
        audioCue: () => {},
        logger: { warn() {}, error() {}, info() {} },
    });
    const res5 = await svc5.handleGridAction(s5.player, { action: 'potion:use', key: 'n:WoundCleaning:' });
    assert.equal(res5.ok, false);
    assert.equal(res5.code, 'HEALTH_FULL');
    assert.equal(s5.patchCalls.length, 0);
    assert.equal(s5.setHealthCalls.length, 0);

    // 6) Fallback para globalThis.Pvp quando nem pvpApi nem pvpGlobal são passados
    const prevPvp = globalThis.Pvp;
    globalThis.Pvp = { getVitals: (id) => (id === 901 ? { hp: 80, max: 200, level: 5, ageMs: 50 } : null) };
    try {
        const s6 = createStrict1193Player({ hp: 80, maxHp: 200, count: 1, useGlobalPvp: true });
        const snap6 = readPlayerHealthForPotion(s6.player);
        assert.equal(snap6.ok, true);
        assert.equal(snap6.hp, 80);
        assert.equal(snap6.max, 200);
        assert.equal(snap6.source, 'Pvp.getVitals');
    } finally {
        if (prevPvp === undefined) delete globalThis.Pvp;
        else globalThis.Pvp = prevPvp;
    }

    // 7) vitals.maxHealth (formato alternativo)
    const s7 = createStrict1193Player({ hp: 50, maxHp: 250, count: 1 });
    const snap7 = readPlayerHealthForPotion(s7.player, { pvpApi: { vitals: () => ({ hp: 50, maxHealth: 250 }) } });
    assert.equal(snap7.ok, true);
    assert.equal(snap7.max, 250);
});
