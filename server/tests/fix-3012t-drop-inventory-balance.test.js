'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const REPO_ROOT = path.resolve(__dirname, '../..');
const VICCS_UI_DIR = path.join(REPO_ROOT, 'server/resources/viccs-ui');
const defaultGridConfig = require(path.join(VICCS_UI_DIR, 'config/inventory-grid.default.json'));
const { createWorldDropService } = require(path.join(VICCS_UI_DIR, 'server/world-drop-service.js'));
const { createInventoryGridService } = require(path.join(VICCS_UI_DIR, 'server/inventory-grid-service.js'));
const GridEngine = require(path.join(VICCS_UI_DIR, 'ui/inventory/grid-engine.js'));

function createMemoryEnv({ initialItemsByPlayer = {}, positions = {}, yaws = {}, bonusByChar = {} } = {}) {
    const itemsMap = new Map();
    const layoutsMap = new Map();
    const notifications = [];
    const emitted = [];

    for (const [pid, items] of Object.entries(initialItemsByPlayer)) {
        itemsMap.set(Number(pid), items.map((it) => ({ ...it, metadata: { ...(it.metadata || {}) } })));
    }
    for (const [cid, extra] of Object.entries(bonusByChar)) {
        layoutsMap.set(Number(cid), {
            characterId: Number(cid),
            bonusRows: extra.bonusRows || 0,
            bonusWeightKg: extra.bonusWeightKg || 0,
            placements: { ...(extra.placements || {}) },
            safePins: [...(extra.safePins || [])],
        });
    }

    const players = new Map();
    function makePlayer(id, nickname, charId) {
        const p = {
            id,
            nickname,
            connected: true,
            getPosition: () => ({ ...(positions[id] || { x: 100, y: 200, z: 50 }) }),
            getRotation: () => ({ pitch: 0, yaw: yaws[id] ?? 0, roll: 0 }),
            emit: (event, raw) => emitted.push({ playerId: id, event, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
            inventory: {
                revision: 1,
                list: () => (itemsMap.get(id) || []).filter((it) => it.source === 'native'),
                patch: async (ops) => {
                    const list = itemsMap.get(id) || [];
                    for (const op of ops) {
                        if (op.op === 'remove') {
                            const idx = list.findIndex((it) => it.source === 'native' && it.itemId === op.itemId && (it.variation || '') === (op.variation || ''));
                            if (idx < 0 || Number(list[idx].count ?? list[idx].amount) < op.count) {
                                throw new Error('INSUFFICIENT_ITEM');
                            }
                            const next = Number(list[idx].count ?? list[idx].amount) - op.count;
                            if (next <= 0) list.splice(idx, 1);
                            else {
                                list[idx].count = next;
                                list[idx].amount = next;
                            }
                        } else if (op.op === 'give') {
                            const idx = list.findIndex((it) => it.source === 'native' && it.itemId === op.itemId && (it.variation || '') === (op.variation || ''));
                            if (idx >= 0) {
                                list[idx].count = Number(list[idx].count ?? list[idx].amount) + op.count;
                                list[idx].amount = list[idx].count;
                            } else {
                                list.push({
                                    source: 'native',
                                    slot: null,
                                    itemId: op.itemId,
                                    name: op.itemId,
                                    label: op.itemId,
                                    variation: op.variation || '',
                                    count: op.count,
                                    amount: op.count,
                                    holder: 'ResourceInventory',
                                    metadata: {},
                                });
                            }
                        }
                    }
                    itemsMap.set(id, list);
                    p.inventory.revision += 1;
                    return { revision: p.inventory.revision, rows: list.length };
                },
                waitForRevision: async () => ({ applyErrors: [] }),
            },
            __charId: charId,
        };
        players.set(id, p);
        return p;
    }

    const db = {
        getInventoryLayout: async (cid) => {
            if (!layoutsMap.has(Number(cid))) {
                layoutsMap.set(Number(cid), { characterId: Number(cid), bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] });
            }
            const cur = layoutsMap.get(Number(cid));
            return {
                ...cur,
                placements: { ...(cur.placements || {}) },
                safePins: [...(cur.safePins || [])],
            };
        },
        saveInventoryLayout: async (cid, patch) => {
            const cur = await db.getInventoryLayout(cid);
            const next = {
                ...cur,
                ...(patch.bonusRows !== undefined ? { bonusRows: patch.bonusRows } : {}),
                ...(patch.bonusWeightKg !== undefined ? { bonusWeightKg: patch.bonusWeightKg } : {}),
                ...(patch.placements !== undefined ? { placements: { ...patch.placements } } : {}),
                ...(patch.safePins !== undefined ? { safePins: [...patch.safePins] } : {}),
            };
            layoutsMap.set(Number(cid), next);
            return next;
        },
        getRadialBindings: async () => [],
    };

    const invApi = {
        inventory: {
            get: async (player) => {
                const list = itemsMap.get(player.id) || [];
                return {
                    characterId: player.__charId,
                    container: { key: `char:${player.__charId}`, label: 'Mochila', slots: 50, maxWeight: 35 },
                    usedSlots: list.length,
                    weight: 0,
                    custom: list.filter((it) => it.source !== 'native'),
                    native: list.filter((it) => it.source === 'native'),
                    items: list.map((it) => ({ ...it, metadata: { ...(it.metadata || {}) } })),
                };
            },
            remove: async (player, name, qty) => {
                const list = itemsMap.get(player.id) || [];
                const idx = list.findIndex((it) => it.source !== 'native' && it.name === name);
                if (idx < 0) return 0;
                const avail = Number(list[idx].amount ?? list[idx].count ?? 0);
                if (avail < qty) return 0;
                const next = avail - qty;
                if (next <= 0) list.splice(idx, 1);
                else {
                    list[idx].amount = next;
                    list[idx].count = next;
                }
                itemsMap.set(player.id, list);
                return qty;
            },
            add: async (player, name, qty, opts = {}) => {
                const list = itemsMap.get(player.id) || [];
                const idx = list.findIndex((it) => it.source !== 'native' && it.name === name);
                if (idx >= 0) {
                    const next = Number(list[idx].amount ?? list[idx].count ?? 0) + qty;
                    list[idx].amount = next;
                    list[idx].count = next;
                } else {
                    const nextSlot = list.filter((it) => it.source !== 'native').length;
                    list.push({
                        source: 'custom',
                        slot: nextSlot,
                        name,
                        itemId: null,
                        label: name,
                        amount: qty,
                        count: qty,
                        weight: opts.weight ?? 0.25,
                        metadata: { ...(opts.metadata || {}) },
                    });
                }
                itemsMap.set(player.id, list);
                return qty;
            },
        },
        native: {
            save: async () => true,
        },
    };

    const coreApi = {
        characters: {
            active: (player) => ({ id: player.__charId, name: player.nickname }),
        },
    };

    const worldDropService = createWorldDropService({
        listPlayers: () => [...players.values()],
        emitToPlayer: (player, event, raw) => player.emit(event, raw),
    });

    const gridService = createInventoryGridService({
        resourceName: 'viccs-ui',
        defaultConfig: defaultGridConfig,
        getDatabase: () => db,
        getInventoryApi: () => invApi,
        getCoreApi: () => coreApi,
        getWorldDropService: () => worldDropService,
        dropCooldownMs: 0,
        notify: (player, msg) => notifications.push({ playerId: player.id, msg }),
        audioCue: () => true,
        logger: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
    });

    return {
        itemsMap,
        layoutsMap,
        notifications,
        emitted,
        players,
        makePlayer,
        db,
        invApi,
        worldDropService,
        gridService,
    };
}

test('Frente C: drop remove item, libera peso/células e posiciona 75cm à frente', async () => {
    const env = createMemoryEnv({
        initialItemsByPlayer: {
            1: [{
                source: 'custom',
                slot: 0,
                name: 'cauldron_cake',
                label: 'Bolo de Caldeirão',
                category: 'Consumíveis',
                amount: 4,
                weight: 0.25,
                metadata: {},
            }],
        },
        positions: { 1: { x: 1000, y: 2000, z: 100 } },
        yaws: { 1: 0 }, // +X
    });
    const p1 = env.makePlayer(1, 'Harry', 101);
    const before = await env.gridService.buildPlayerGridState(p1);
    assert.equal(before.weight.usedKg, 1);
    assert.equal(before.grid.occupiedCells, 1);

    const dropKey = GridEngine.itemInstanceKey(before.items[0]);
    const res = await env.gridService.dropItem(p1, { key: dropKey, quantity: 4 });
    assert.equal(res.ok, true);
    assert.equal(res.code, 'ITEM_DROPPED');
    assert.equal(res.position.x, 1075);
    assert.equal(res.position.y, 2000);
    assert.equal(res.position.z, 100);
    assert.equal(env.itemsMap.get(1).length, 0);
    assert.equal(res.state.weight.usedKg, 0);
    assert.equal(res.state.grid.occupiedCells, 0);

    const drop = env.worldDropService.getDrop(res.dropId);
    assert.ok(drop);
    assert.equal(drop.kind, 'drop');
    assert.equal(drop.interactionKey, 'f');
    assert.equal(drop.items[0].quantity, 4);
    assert.equal(env.emitted.some((e) => e.playerId === 1 && e.event === 'viccs:ui:hud:worldDrops'), true);
});

test('Frente C: item fixado no Compartimento Seguro é recusado em PT-BR', async () => {
    const env = createMemoryEnv({
        initialItemsByPlayer: {
            1: [{
                source: 'custom',
                slot: 0,
                name: 'cauldron_cake',
                label: 'Bolo de Caldeirão',
                amount: 1,
                weight: 0.25,
                metadata: {},
            }],
        },
        bonusByChar: {
            101: { safePins: ['c:cauldron_cake:0'] },
        },
    });
    const p1 = env.makePlayer(1, 'Hermione', 101);
    const res = await env.gridService.handleGridAction(p1, {
        action: 'drop',
        key: 'c:cauldron_cake:0',
        quantity: 1,
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'ITEM_PINNED_SAFE');
    assert.match(res.error, /Seguro/i);
    assert.equal(env.itemsMap.get(1).length, 1);
    assert.equal(env.worldDropService.listDrops().length, 0);
});

test('Frente C: refund automático ao inventário se registro no chão falhar', async () => {
    const env = createMemoryEnv({
        initialItemsByPlayer: {
            1: [{
                source: 'custom',
                slot: 0,
                name: 'butterbeer',
                label: 'Cerveja Amanteigada',
                amount: 3,
                weight: 0.4,
                metadata: {},
            }],
        },
    });
    const p1 = env.makePlayer(1, 'Ron', 101);
    const failingWds = {
        registerDrop: () => ({ ok: false, reason: 'forced_failure' }),
        broadcast: () => {},
    };
    const svc = createInventoryGridService({
        resourceName: 'viccs-ui',
        defaultConfig: defaultGridConfig,
        getDatabase: () => env.db,
        getInventoryApi: () => env.invApi,
        getCoreApi: () => ({ characters: { active: (p) => ({ id: p.__charId, name: p.nickname }) } }),
        getWorldDropService: () => failingWds,
        dropCooldownMs: 0,
        notify: () => {},
        audioCue: () => true,
        logger: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
    });

    const res = await svc.dropItem(p1, { key: 'c:butterbeer:0', quantity: 2 });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'DROP_REGISTER_FAILED');
    assert.equal(res.refunded, true);
    assert.match(res.error, /devolvido/i);
    assert.equal(env.itemsMap.get(1)[0].amount, 3, 'quantidade deve ser estornada integralmente');
});

test('Frente C: outro jogador coleta drop do chão e remove para todos', async () => {
    const env = createMemoryEnv({
        initialItemsByPlayer: {
            1: [{
                source: 'custom',
                slot: 0,
                name: 'chocolate_frog',
                label: 'Sapo de Chocolate',
                amount: 2,
                weight: 0.15,
                metadata: {},
            }],
            2: [],
        },
        positions: {
            1: { x: 0, y: 0, z: 0 },
            2: { x: 150, y: 0, z: 0 },
        },
        yaws: { 1: 0, 2: 180 },
    });
    const p1 = env.makePlayer(1, 'Harry', 101);
    const p2 = env.makePlayer(2, 'Draco', 202);

    const dropRes = await env.gridService.dropItem(p1, { key: 'c:chocolate_frog:0', quantity: 2 });
    assert.equal(dropRes.ok, true);
    assert.equal(env.itemsMap.get(1).length, 0);

    const pickRes = await env.gridService.pickupWorldDrop(p2, dropRes.dropId);
    assert.equal(pickRes.ok, true);
    assert.equal(pickRes.code, 'DROP_PICKED_UP');
    assert.equal(env.worldDropService.getDrop(dropRes.dropId), null);
    assert.equal(env.itemsMap.get(2).length, 1);
    assert.equal(env.itemsMap.get(2)[0].name, 'chocolate_frog');
    assert.equal(env.itemsMap.get(2)[0].amount, 2);

    const broadcastsP1 = env.emitted.filter((e) => e.playerId === 1 && e.event === 'viccs:ui:hud:worldDrops');
    const lastP1 = broadcastsP1[broadcastsP1.length - 1];
    assert.equal(lastP1.payload.items.length, 0, 'broadcast de remoção deve limpar o drop para todos');
});

test('Frente C: duplo pickup concorrente no mesmo ms não duplica o item', async () => {
    const env = createMemoryEnv({
        initialItemsByPlayer: {
            1: [{
                source: 'custom',
                slot: 0,
                name: 'phoenix_feather',
                label: 'Pena de Fênix',
                amount: 1,
                weight: 0.1,
                metadata: {},
            }],
            2: [],
            3: [],
        },
        positions: {
            1: { x: 0, y: 0, z: 0 },
            2: { x: 100, y: 0, z: 0 },
            3: { x: 120, y: 0, z: 0 },
        },
    });
    const p1 = env.makePlayer(1, 'Dono', 101);
    const p2 = env.makePlayer(2, 'ColetorA', 202);
    const p3 = env.makePlayer(3, 'ColetorB', 303);

    const dropRes = await env.gridService.dropItem(p1, { key: 'c:phoenix_feather:0', quantity: 1 });
    assert.equal(dropRes.ok, true);

    const [r2, r3] = await Promise.all([
        env.gridService.pickupWorldDrop(p2, dropRes.dropId),
        env.gridService.pickupWorldDrop(p3, dropRes.dropId),
    ]);
    const successes = [r2, r3].filter((r) => r.ok);
    const failures = [r2, r3].filter((r) => !r.ok);
    assert.equal(successes.length, 1, 'exatamente um jogador deve coletar');
    assert.equal(failures.length, 1, 'segundo jogador concorrente deve falhar');
    const totalOwned = (env.itemsMap.get(2) || []).length + (env.itemsMap.get(3) || []).length;
    assert.equal(totalOwned, 1, 'zero duplicação');
});

test('Frente C: pickup com inventário cheio mantém drop no chão e retorna erro PT-BR', async () => {
    const env = createMemoryEnv({
        initialItemsByPlayer: {
            1: [{
                source: 'custom',
                slot: 0,
                name: 'diagon_pewter_cauldron',
                label: 'Caldeirão de Estanho',
                amount: 1,
                weight: 2.4,
                metadata: {},
            }],
            2: [{
                source: 'custom',
                slot: 0,
                name: 'diagon_pewter_cauldron',
                label: 'Caldeirão Pesado',
                amount: 14, // 14 * 2.4 = 33.6 kg -> apenas 1.4 kg livres
                weight: 2.4,
                metadata: {},
            }],
        },
        positions: {
            1: { x: 0, y: 0, z: 0 },
            2: { x: 80, y: 0, z: 0 },
        },
    });
    const p1 = env.makePlayer(1, 'Harry', 101);
    const p2 = env.makePlayer(2, 'Neville', 202);

    const dropRes = await env.gridService.dropItem(p1, { key: 'c:diagon_pewter_cauldron:0', quantity: 1 });
    assert.equal(dropRes.ok, true);

    const pickRes = await env.gridService.pickupWorldDrop(p2, dropRes.dropId);
    assert.equal(pickRes.ok, false);
    assert.equal(pickRes.code, 'INVENTORY_FULL_WEIGHT');
    assert.match(pickRes.error, /Mochila cheia/i);
    assert.ok(env.worldDropService.getDrop(dropRes.dropId), 'drop deve permanecer no chão');
});

test('Frente D: balance.manifest.json é descoberto pelo manifestEngine e reloadConfig altera peso máximo ao vivo', async () => {
    const manifestModUrl = pathToFileURL(path.join(REPO_ROOT, 'web_accio_adminDashboard/server/manifestEngine.mjs')).href;
    const { createManifestEngine } = await import(manifestModUrl);
    const tmpOverrides = fs.mkdtempSync(path.join(REPO_ROOT, 'server/tests/.tmp-inv-ov-'));
    try {
        const engine = createManifestEngine({
            serverRoot: path.join(REPO_ROOT, 'server'),
            overridesDir: tmpOverrides,
        });
        const list = engine.listResourcesSummary();
        const uiRes = list.find((r) => r.resource === 'viccs-ui');
        assert.ok(uiRes, 'manifestEngine deve descobrir viccs-ui');
        assert.equal(uiRes.stats.totalFields, 10);

        const rawManifest = JSON.parse(fs.readFileSync(path.join(VICCS_UI_DIR, 'config/balance.manifest.json'), 'utf8'));
        assert.equal(rawManifest.overrideFile, 'viccs-inventory.json');

        const detail = engine.getResource('viccs-ui');
        assert.equal(detail.defaultFile, 'config/inventory-grid.default.json');
        const paths = detail.fields.map((f) => f.path);
        for (const reqPath of [
            'grid.cols',
            'grid.baseRows',
            'grid.maxRows',
            'grid.expanderRowStep',
            'grid.safeCols',
            'grid.safeRows',
            'weight.baseMaxKg',
            'weight.expanderBonusKg',
            'weight.maxCapKg',
            'weight.nativeDefaultWeightKg',
        ]) {
            assert.ok(paths.includes(reqPath), `campo ausente no manifesto: ${reqPath}`);
        }
    } finally {
        fs.rmSync(tmpOverrides, { recursive: true, force: true });
    }

    const env = createMemoryEnv({
        initialItemsByPlayer: { 1: [] },
    });
    const p1 = env.makePlayer(1, 'Luna', 101);
    const before = await env.gridService.buildPlayerGridState(p1);
    assert.equal(before.weight.maxKg, 35);

    const reloaded = env.gridService.reloadConfig({
        grid: { cols: 11, baseRows: 6 },
        weight: { baseMaxKg: 60, maxCapKg: 120 },
    });
    assert.equal(reloaded.ok, true);
    assert.equal(reloaded.bounds.cols, 11);
    assert.equal(reloaded.bounds.baseRows, 6);

    const after = await env.gridService.buildPlayerGridState(p1);
    assert.equal(after.weight.maxKg, 60);
    assert.equal(after.grid.cols, 11);
    assert.equal(after.grid.baseRows, 6);
});

test('Frente C UI: botão Largar com seletor de stack, bloqueio Seguro e zero backdrop-filter/emojis', () => {
    const html = fs.readFileSync(path.join(VICCS_UI_DIR, 'ui/inventory/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(VICCS_UI_DIR, 'ui/inventory/styles.css'), 'utf8');
    const appJs = fs.readFileSync(path.join(VICCS_UI_DIR, 'ui/inventory/app.js'), 'utf8');
    const clientJs = fs.readFileSync(path.join(VICCS_UI_DIR, 'client/main.js'), 'utf8');

    assert.match(html, /id="ins-btn-drop"/);
    assert.match(html, /id="ins-drop-qty"/);
    assert.match(html, /id="ins-drop-qty-all"/);
    assert.doesNotMatch(appJs, /window\.prompt\s*\(/);
    assert.doesNotMatch(css, /backdrop-filter/i);
    assert.match(clientJs, /world-drop-pickup-f/);
    assert.match(clientJs, /!eyeOpen\s*&&\s*!eyeHoldPressed\s*&&\s*!isEyeHoldKeyPhysicallyDown\(\)/);

    // Verifica que o bloco novo no app.js emite { action: 'drop', key, quantity }
    assert.match(appJs, /action:\s*'drop',\s*key:\s*k,\s*quantity:\s*chosenQty/);

    // Testa em VM mínima a lógica de botão Largar com stack > 1, Tudo, e bloqueio no Seguro
    const elements = new Map();
    const sentEvents = [];
    const windowListeners = new Map();
    const makeEl = (id = '') => {
        const classes = new Set();
        const attrs = new Map();
        const listeners = new Map();
        const styleProps = new Map();
        const el = {
            id,
            tagName: 'DIV',
            textContent: '',
            value: '1',
            min: '1',
            max: '1',
            disabled: false,
            dataset: {},
            children: [],
            style: { setProperty: (k, v) => styleProps.set(k, String(v)), getPropertyValue: (k) => styleProps.get(k) || '' },
            classList: {
                add: (...cs) => cs.forEach((c) => c && classes.add(c)),
                remove: (...cs) => cs.forEach((c) => classes.delete(c)),
                toggle: (c, force) => {
                    const add = force === undefined ? !classes.has(c) : Boolean(force);
                    if (add) classes.add(c);
                    else classes.delete(c);
                    return add;
                },
                contains: (c) => classes.has(c),
            },
            setAttribute: (k, v) => attrs.set(k, String(v)),
            getAttribute: (k) => attrs.get(k),
            appendChild: (c) => { el.children.push(c); return c; },
            append: (...cs) => { el.children.push(...cs); },
            replaceChildren: (...cs) => { el.children = [...cs]; },
            addEventListener: (ev, fn) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev).push(fn);
            },
            click: () => {
                if (el.disabled) return;
                const ev = { stopPropagation: () => {}, preventDefault: () => {} };
                if (typeof el.onclick === 'function') el.onclick(ev);
                for (const fn of listeners.get('click') || []) fn(ev);
            },
            querySelector: () => null,
            querySelectorAll: () => [],
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 520, height: 280 }),
            remove: () => {},
        };
        return el;
    };
    const getEl = (id) => {
        if (!elements.has(id)) elements.set(id, makeEl(id));
        return elements.get(id);
    };
    const sandbox = {
        console, Math, JSON, Date, CSS: { escape: (s) => String(s) }, setTimeout, clearTimeout,
        document: {
            documentElement: makeEl('html'),
            head: makeEl('head'),
            body: makeEl('body'),
            getElementById: (id) => getEl(id),
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: (tag) => { const e = makeEl(''); e.tagName = String(tag).toUpperCase(); return e; },
        },
        callEvent: (ev, raw) => sentEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    sandbox.window = {
        ...sandbox,
        innerWidth: 1360,
        localStorage: { getItem: () => null, setItem: () => {} },
        addEventListener: (ev, fn) => {
            if (!windowListeners.has(ev)) windowListeners.set(ev, []);
            windowListeners.get(ev).push(fn);
        },
        removeEventListener: () => {},
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(VICCS_UI_DIR, 'ui/inventory/grid-engine.js'), 'utf8'), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(VICCS_UI_DIR, 'ui/inventory/app.js'), 'utf8'), sandbox);

    const emit = (ev, detail) => {
        for (const fn of windowListeners.get(ev) || []) fn({ detail });
    };

    const cake = { source: 'custom', slot: 0, name: 'cauldron_cake', label: 'Bolo', amount: 5, weight: 0.25, metadata: {} };
    emit('viccs:inventory:grid:state', {
        characterName: 'Teste',
        items: [cake],
        safePins: [],
        grid: { cols: 10, baseRows: 5, maxRows: 10, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 1 },
        weight: { usedKg: 1.25, maxKg: 35, freeKg: 33.75, ratio: 0.03 },
    });

    const itemsLayer = getEl('inv-tarkov-items');
    assert.equal(itemsLayer.children.length, 1);
    itemsLayer.children[0].click();

    // Stack > 1 mostra seletor compacto e permite "Tudo"
    assert.equal(getEl('ins-drop-qty-wrap').classList.contains('hidden'), false);
    assert.equal(getEl('ins-btn-drop').disabled, false);
    getEl('ins-drop-qty-all').click();
    assert.equal(getEl('ins-drop-qty').value, '5');
    getEl('ins-btn-drop').click();

    const dropEvt = sentEvents.find((e) => e.ev === 'invgrid:action' && e.payload.action === 'drop');
    assert.ok(dropEvt, 'deve emitir invgrid:action drop');
    assert.equal(dropEvt.payload.key, 'c:cauldron_cake:0');
    assert.equal(dropEvt.payload.quantity, 5);

    // Fixado no Seguro desabilita botão Largar com dica PT-BR
    emit('viccs:inventory:grid:state', {
        characterName: 'Teste',
        items: [cake],
        safePins: ['c:cauldron_cake:0'],
        grid: { cols: 10, baseRows: 5, maxRows: 10, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 1 },
        weight: { usedKg: 1.25, maxKg: 35, freeKg: 33.75, ratio: 0.03 },
    });
    assert.equal(getEl('ins-btn-drop').disabled, true);
    assert.match(getEl('ins-drop-hint').textContent, /Seguro/i);
});
