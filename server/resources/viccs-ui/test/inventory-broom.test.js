'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
    createInventoryGridService,
    isBroomItem,
    isActiveBroomHolder,
    buildBroomSummary,
    BROOM_STORAGE_HOLDER,
    BROOM_ACTIVE_HOLDER,
} = require('../server/inventory-grid-service');

const UI_DIR = path.join(__dirname, '../ui/inventory');

function makeMockEl(id = '') {
    const classes = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const styleProps = new Map();
    const el = {
        id,
        tagName: 'DIV',
        textContent: '',
        innerHTML: '',
        value: '',
        src: '',
        alt: '',
        title: '',
        disabled: false,
        dataset: {},
        children: [],
        clientWidth: 0,
        style: {
            setProperty: (k, v) => styleProps.set(k, String(v)),
            getPropertyValue: (k) => styleProps.get(k) || '',
        },
        classList: {
            add: (...cs) => cs.forEach((c) => c && classes.add(c)),
            remove: (...cs) => cs.forEach((c) => classes.delete(c)),
            toggle: (c, force) => {
                if (force === undefined) {
                    if (classes.has(c)) classes.delete(c);
                    else classes.add(c);
                    return classes.has(c);
                }
                if (force) classes.add(c);
                else classes.delete(c);
                return Boolean(force);
            },
            contains: (c) => classes.has(c),
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k),
        appendChild: (child) => { el.children.push(child); return child; },
        append: (...nodes) => { el.children.push(...nodes); },
        replaceChildren: (...nodes) => { el.children = [...nodes]; },
        addEventListener: (ev, fn) => {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push(fn);
        },
        removeEventListener: () => {},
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
}

function loadInventoryUi({ innerWidth = 1360, gridScrollWidth = 680 } = {}) {
    const elements = new Map();
    const sentEvents = [];
    const windowListeners = new Map();
    const getEl = (id) => {
        if (!elements.has(id)) {
            const el = makeMockEl(id);
            if (id === 'inv-grid-scroll') el.clientWidth = gridScrollWidth;
            elements.set(id, el);
        }
        return elements.get(id);
    };
    const gridScrollEl = makeMockEl('inv-grid-scroll');
    gridScrollEl.clientWidth = gridScrollWidth;

    const docEl = makeMockEl('html');
    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        CSS: { escape: (s) => String(s) },
        setTimeout,
        clearTimeout,
        document: {
            documentElement: docEl,
            head: makeMockEl('head'),
            body: makeMockEl('body'),
            getElementById: (id) => getEl(id),
            querySelector: (sel) => (sel === '.inv-grid-scroll' ? gridScrollEl : null),
            querySelectorAll: () => [],
            createElement: (tag) => {
                const el = makeMockEl('');
                el.tagName = String(tag || 'div').toUpperCase();
                return el;
            },
            createElementNS: (_ns, tag) => {
                const el = makeMockEl('');
                el.tagName = String(tag || 'svg').toUpperCase();
                return el;
            },
        },
        callEvent: (ev, raw) => sentEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    sandbox.window = {
        ...sandbox,
        innerWidth,
        localStorage: { getItem: () => null, setItem: () => {} },
        addEventListener: (ev, fn) => {
            if (!windowListeners.has(ev)) windowListeners.set(ev, []);
            windowListeners.get(ev).push(fn);
        },
        removeEventListener: () => {},
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/ornaments.js'), 'utf8'), sandbox, { filename: 'ornaments.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8'), sandbox, { filename: 'avatar-hole.js' });
    vm.runInNewContext(fs.readFileSync(path.join(UI_DIR, 'grid-engine.js'), 'utf8'), sandbox, { filename: 'inventory/grid-engine.js' });
    vm.runInNewContext(fs.readFileSync(path.join(UI_DIR, 'app.js'), 'utf8'), sandbox, { filename: 'inventory/app.js' });

    const emitWindow = (ev, detail) => {
        for (const fn of windowListeners.get(ev) || []) fn({ detail });
    };

    return { elements, getEl, gridScrollEl, docEl, sentEvents, windowListeners, emitWindow, sandbox };
}

test('CSS responsivo do inventário define breakpoints para 1024x768, 1360x768, 1920x1080 e menores sem cortar grade', () => {
    const css = fs.readFileSync(path.join(UI_DIR, 'styles.css'), 'utf8');
    const html = fs.readFileSync(path.join(UI_DIR, 'index.html'), 'utf8');

    assert.match(css, /@media\s*\(\s*max-width:\s*1400px\s*\)/);
    assert.match(css, /@media\s*\(\s*max-width:\s*1180px\s*\)/);
    assert.match(css, /@media\s*\(\s*max-width:\s*900px\s*\)/);
    assert.match(css, /@media\s*\(\s*max-width:\s*640px\s*\)/);
    assert.match(css, /@media\s*\(\s*max-height:\s*720px\s*\)/);

    const gridScrollBlock = css.match(/\.inv-grid-scroll\s*\{[^}]*\}/)?.[0] || '';
    assert.match(gridScrollBlock, /overflow-x:\s*auto/);
    assert.doesNotMatch(gridScrollBlock, /overflow-x:\s*hidden/);

    assert.match(html, /id="inv-mobile-bar"/);
    assert.match(html, /id="inv-toggle-filters"/);
    assert.match(html, /id="inv-toggle-inspect"/);
    assert.match(html, /<details\s+class="inspect-tips-disclosure"/);

    // Em 1024x768 (breakpoint <= 1180px): 164 + 224 + gaps/padding deixam >= 560px para a grade 10x5 e Mode II cabe < 1024px
    const bp1180 = css.slice(css.indexOf('@media (max-width: 1180px)'));
    const invCols = bp1180.match(/\.inv-workspace\s*\{[^}]*grid-template-columns:\s*(\d+)px\s+minmax\(0,\s*1fr\)\s+(\d+)px/);
    assert.ok(invCols, 'breakpoint <=1180px deve compactar colunas de .inv-workspace');
    const centerAvailAt1024 = 1024 - 24 - 16 - Number(invCols[1]) - Number(invCols[2]);
    assert.ok(centerAvailAt1024 >= 550, `largura central em 1024px muito estreita: ${centerAvailAt1024}px`);

    const eqWardrobe = bp1180.match(/\.eq-workspace\s*\{[^}]*grid-template-columns:\s*(\d+)px\s+minmax\(0,\s*1fr\)/);
    const eqStage = bp1180.match(/\.eq-center-stage\s*\{[^}]*grid-template-columns:\s*(\d+)px\s+minmax\((\d+)px,\s*1fr\)\s+(\d+)px/);
    assert.ok(eqWardrobe && eqStage, 'breakpoint <=1180px deve compactar Mode II');
    const eqMinWidth = 24 + 24 + Number(eqWardrobe[1]) + Number(eqStage[1]) + Number(eqStage[2]) + Number(eqStage[3]);
    assert.ok(eqMinWidth <= 1024, `Mode II excede 1024px: ${eqMinWidth}px`);
});

test('app.js sincroniza --inv-cell dinamicamente em 1920x1080, 1360x768, 1024x768 e tela estreita sem desync', () => {
    const cases = [
        { innerWidth: 1920, gridScrollWidth: 960, expectMin: 48, expectMax: 54 },
        { innerWidth: 1360, gridScrollWidth: 740, expectMin: 44, expectMax: 54 },
        { innerWidth: 1024, gridScrollWidth: 560, expectMin: 40, expectMax: 54 },
        { innerWidth: 640, gridScrollWidth: 320, expectMin: 28, expectMax: 32 },
    ];

    for (const c of cases) {
        const ui = loadInventoryUi({ innerWidth: c.innerWidth, gridScrollWidth: c.gridScrollWidth });
        ui.emitWindow('model', {
            title: 'Teste',
            items: [
                { source: 'native', itemId: 'BroomMoonTrimmer', holder: 'BroomStorage', kind: 'mount', amount: 1 },
            ],
        });
        const cellVal = parseFloat(ui.docEl.style.getPropertyValue('--inv-cell'));
        const gapVal = parseFloat(ui.docEl.style.getPropertyValue('--inv-gap'));
        assert.ok(cellVal >= c.expectMin && cellVal <= c.expectMax, `width=${c.innerWidth}: cell=${cellVal} fora de [${c.expectMin}, ${c.expectMax}]`);
        assert.ok(gapVal === 3 || gapVal === 4);

        const tile = ui.getEl('inv-tarkov-items').children[0];
        assert.ok(tile, 'tile deve ser renderizado');
        // Vassoura é 4x1 -> largura = 4*cell + 3*gap
        assert.equal(tile.style.width, `${4 * cellVal + 3 * gapVal}px`);
        assert.equal(tile.style.height, `${cellVal}px`);
    }
});

test('buildBroomSummary reconhece ActiveBroom + BroomStorage, preserva diagnóstico de duplicatas/conflito e reflete canEquipServerSide', async () => {
    assert.equal(isBroomItem({ itemId: 'BroomMoonTrimmer', holder: 'BroomStorage', kind: 'mount' }), true);
    assert.equal(isBroomItem({ itemId: 'BroomSilverArrow', holder: 'ActiveBroom', kind: 'item' }), true);
    assert.equal(isActiveBroomHolder('ActiveBroom'), true);
    assert.equal(isActiveBroomHolder('BroomStorage'), false);
    assert.equal(isBroomItem({ itemId: 'Outfit_001', holder: 'Gear', kind: 'gear' }), false);
    assert.equal(isBroomItem({ name: 'sm_hm_3broom_chair', category: 'Diversos' }), false);

    const items = [
        { source: 'native', itemId: 'BroomMoonTrimmer', label: 'Aparadora da Lua', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: false },
        { source: 'native', itemId: 'BroomSilverArrow', label: 'Flecha de Prata', holder: 'ActiveBroom', kind: 'mount', amount: 1, equipped: false },
        { source: 'native', itemId: 'BroomSilverArrow', label: 'Flecha de Prata', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: true },
        { source: 'native', itemId: 'Outfit_001', label: 'Vestes', holder: 'Gear', kind: 'gear', amount: 1, equipped: true },
    ];

    const summaryNoMove = buildBroomSummary(items);
    assert.equal(summaryNoMove.count, 2);
    assert.equal(summaryNoMove.equippedItem.itemId, 'BroomSilverArrow');
    assert.equal(summaryNoMove.equippedItem.isActiveHolder, true);
    assert.equal(summaryNoMove.hasConflict, false);
    assert.deepEqual(summaryNoMove.duplicateKeys, ['n:broomsilverarrow:']);
    assert.equal(summaryNoMove.capability.canEquipServerSide, false);
    assert.equal(summaryNoMove.capability.knownStorageHolder, BROOM_STORAGE_HOLDER);
    assert.equal(summaryNoMove.capability.knownEquippedHolder, BROOM_ACTIVE_HOLDER);
    assert.equal(summaryNoMove.capability.unknownEquippedHolder, false);
    assert.match(summaryNoMove.capability.missingContract, /player\.inventory\.move/);

    const gridSvcNoMove = createInventoryGridService({
        defaultConfig: require('../config/inventory-grid.default.json'),
        getDatabase: () => null,
        getInventoryApi: () => ({ inventory: { get: async () => ({ items }) } }),
        getCoreApi: () => ({ characters: { active: () => ({ id: 42, name: 'Bruxo' }) } }),
    });
    const stateNoMove = await gridSvcNoMove.buildPlayerGridState({ id: 1, nickname: 'Bruxo', house: 'gryffindor' });
    assert.equal(stateNoMove.brooms.count, 2);
    assert.equal(stateNoMove.brooms.capability.canEquipServerSide, false);

    const gridSvcWithMove = createInventoryGridService({
        defaultConfig: require('../config/inventory-grid.default.json'),
        getDatabase: () => null,
        getInventoryApi: () => ({ inventory: { get: async () => ({ items }) } }),
        getCoreApi: () => ({ characters: { active: () => ({ id: 42, name: 'Bruxo' }) } }),
    });
    const stateWithMove = await gridSvcWithMove.buildPlayerGridState({
        id: 1,
        nickname: 'Bruxo',
        house: 'gryffindor',
        inventory: { move: () => {} },
    });
    assert.equal(stateWithMove.brooms.capability.canEquipServerSide, true);
    assert.equal(stateWithMove.brooms.capability.missingContract, null);
});

test('handleGridAction broom:equip/unequip usa player.inventory.move() autoritativo com swap atômico e sem give/remove falso', async () => {
    let rows = [
        { itemId: 'BroomMoonTrimmer', holder: 'ActiveBroom', count: 1, kind: 'mount', unique: true },
        { itemId: 'BroomSilverArrow', holder: 'BroomStorage', count: 1, kind: 'mount', unique: true },
    ];
    let revision = 10;
    const moveCalls = [];
    const waitedRevs = [];
    let saveCalls = 0;
    const emitted = [];
    let giveCalled = false;
    let removeCalled = false;

    const player = {
        id: 7,
        nickname: 'Bruxo',
        house: 'ravenclaw',
        connected: true,
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
        inventory: {
            list: () => rows.map((r) => ({ ...r })),
            give: () => { giveCalled = true; },
            remove: () => { removeCalled = true; },
            move: (itemId, opts, cb) => {
                moveCalls.push({ itemId, opts });
                const src = rows.find((r) => r.itemId === itemId && r.holder === opts.fromHolder);
                if (!src) return cb({ code: 'INVALID_HOLDER', message: 'no source row' }, null);
                if (opts.toHolder === 'ActiveBroom') {
                    const prev = rows.find((r) => r.holder === 'ActiveBroom');
                    if (prev) prev.holder = 'BroomStorage';
                }
                src.holder = opts.toHolder;
                revision += 1;
                cb(null, { revision, rows: rows.length, item: { ...src } });
            },
            waitForRevision: async (rev) => {
                waitedRevs.push(rev);
                return { appliedRevision: rev, items: rows.map((r) => ({ ...r })), applyErrors: [] };
            },
        },
    };

    const gridSvc = createInventoryGridService({
        defaultConfig: require('../config/inventory-grid.default.json'),
        getDatabase: () => null,
        getCoreApi: () => ({ characters: { active: () => ({ id: 42, name: 'Bruxo' }) } }),
        getInventoryApi: () => ({
            inventory: {
                get: async () => ({
                    items: rows.map((r) => ({
                        source: 'native',
                        itemId: r.itemId,
                        name: `native:${r.itemId.toLowerCase()}`,
                        label: r.itemId,
                        holder: r.holder,
                        kind: r.kind,
                        amount: r.count,
                        unique: r.unique,
                        equipped: r.holder === 'ActiveBroom',
                    })),
                }),
            },
            native: {
                save: async () => { saveCalls += 1; return true; },
            },
        }),
    });

    // Equipar Flecha de Prata -> deve mover BroomStorage -> ActiveBroom e o host troca MoonTrimmer para BroomStorage
    const resEquip = await gridSvc.handleGridAction(player, {
        action: 'broom:equip',
        key: 'n:broomsilverarrow:',
        itemId: 'BroomSilverArrow',
    });
    assert.equal(resEquip.ok, true);
    assert.equal(giveCalled, false);
    assert.equal(removeCalled, false);
    assert.equal(moveCalls.length, 1);
    assert.deepEqual(moveCalls[0], {
        itemId: 'BroomSilverArrow',
        opts: { fromHolder: 'BroomStorage', toHolder: 'ActiveBroom', count: 1, unique: true },
    });
    assert.deepEqual(waitedRevs, [11]);
    assert.equal(saveCalls, 1);
    assert.equal(resEquip.state.brooms.equippedItem.itemId, 'BroomSilverArrow');
    assert.equal(resEquip.state.lastAction.ok, true);
    assert.equal(resEquip.state.lastAction.code, 'BROOM_EQUIPPED');

    // Idempotência: equipar a mesma vassoura já em ActiveBroom não chama move()
    const resAgain = await gridSvc.handleGridAction(player, {
        action: 'broom:equip',
        key: 'n:broomsilverarrow:',
        itemId: 'BroomSilverArrow',
    });
    assert.equal(resAgain.ok, true);
    assert.equal(resAgain.alreadyEquipped, true);
    assert.equal(moveCalls.length, 1);

    // Guardar vassoura equipada -> ActiveBroom -> BroomStorage
    const resUnequip = await gridSvc.handleGridAction(player, {
        action: 'broom:unequip',
        key: 'n:broomsilverarrow:',
        itemId: 'BroomSilverArrow',
    });
    assert.equal(resUnequip.ok, true);
    assert.equal(moveCalls.length, 2);
    assert.deepEqual(moveCalls[1], {
        itemId: 'BroomSilverArrow',
        opts: { fromHolder: 'ActiveBroom', toHolder: 'BroomStorage', count: 1, unique: true },
    });
    assert.equal(resUnequip.state.brooms.equippedItem, null);
    assert.equal(resUnequip.state.lastAction.code, 'BROOM_STORED');

    // Erro do host deve retornar honestamente sem fingir sucesso
    player.inventory.move = (_id, _opts, cb) => cb({ code: 'NATIVE_APPLY_FAILED', message: 'mounted' }, null);
    const resFail = await gridSvc.handleGridAction(player, {
        action: 'broom:equip',
        key: 'n:broommoontrimmer:',
        itemId: 'BroomMoonTrimmer',
    });
    assert.equal(resFail.ok, false);
    assert.equal(resFail.code, 'NATIVE_APPLY_FAILED');
    assert.match(resFail.error, /desmonte/i);
    assert.equal(resFail.state.brooms.equippedItem, null);
    assert.equal(resFail.state.lastAction.ok, false);

    // Host sem player.inventory.move -> BROOM_MOVE_UNAVAILABLE
    delete player.inventory.move;
    const resMissing = await gridSvc.handleGridAction(player, {
        action: 'broom:equip',
        key: 'n:broommoontrimmer:',
        itemId: 'BroomMoonTrimmer',
    });
    assert.equal(resMissing.ok, false);
    assert.equal(resMissing.code, 'BROOM_MOVE_UNAVAILABLE');
    assert.ok(emitted.length >= 4);
});

test('tile e inspeção na grade do inventário expõem Equipar/Guardar Vassoura quando suportado e aviso honesto quando indisponível', () => {
    const ui = loadInventoryUi({ innerWidth: 1360, gridScrollWidth: 740 });
    const items = [
        { source: 'native', itemId: 'BroomMoonTrimmer', name: 'native:broommoontrimmer', label: 'Aparadora da Lua', holder: 'ActiveBroom', kind: 'mount', amount: 1, equipped: true },
        { source: 'native', itemId: 'BroomSilverArrow', name: 'native:broomsilverarrow', label: 'Flecha de Prata', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: false },
        { source: 'custom', slot: 1, name: 'butterbeer', label: 'Cerveja Amanteigada', category: 'Consumíveis', amount: 1, usable: true },
    ];

    // Caso 1: servidor suporta player.inventory.move
    ui.emitWindow('viccs:inventory:grid:state', {
        characterName: 'Teste',
        grid: { cols: 10, baseRows: 5, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 10 },
        items,
        brooms: buildBroomSummary(items, { canEquipServerSide: true }),
    });

    const tiles = ui.getEl('inv-tarkov-items').children;
    const activeTile = tiles.find((t) => t.dataset.itemKey === 'n:BroomMoonTrimmer:');
    const storedTile = tiles.find((t) => t.dataset.itemKey === 'n:BroomSilverArrow:');
    const beerTile = tiles.find((t) => t.dataset.itemKey === 'c:butterbeer:1');
    assert.ok(activeTile.className.includes('is-equipped-broom'), 'vassoura ativa deve destacar na grade');
    const findChild = (node, pred) => {
        if (!node) return null;
        if (pred(node)) return node;
        for (const ch of node.children || []) {
            const hit = findChild(ch, pred);
            if (hit) return hit;
        }
        return null;
    };
    assert.ok(findChild(activeTile, (c) => c.className === 'tile-equipped-badge' && c.textContent === 'EM USO'));
    assert.equal(storedTile.className.includes('is-equipped-broom'), false);

    // Seleciona vassoura guardada -> botão Equipar Vassoura envia invgrid:action broom:equip
    storedTile.click();
    assert.equal(ui.getEl('ins-btn-use').classList.contains('hidden'), false);
    assert.equal(ui.getEl('ins-btn-use').textContent, 'Equipar Vassoura');
    assert.equal(ui.getEl('ins-broom-note').classList.contains('hidden'), true);
    ui.getEl('ins-btn-use').click();
    const equipEvt = ui.sentEvents.find((e) => e.ev === 'invgrid:action' && e.payload.action === 'broom:equip');
    assert.ok(equipEvt, 'deve enviar invgrid:action broom:equip');
    assert.equal(equipEvt.payload.itemId, 'BroomSilverArrow');
    assert.equal(ui.sentEvents.filter((e) => e.ev === 'equipment:apply').length, 0);

    // Resposta do servidor limpa pendingBroomKey e troca seleção para modo Guardar Vassoura
    const swappedItems = [
        { source: 'native', itemId: 'BroomMoonTrimmer', name: 'native:broommoontrimmer', label: 'Aparadora da Lua', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: false },
        { source: 'native', itemId: 'BroomSilverArrow', name: 'native:broomsilverarrow', label: 'Flecha de Prata', holder: 'ActiveBroom', kind: 'mount', amount: 1, equipped: true },
        { source: 'custom', slot: 1, name: 'butterbeer', label: 'Cerveja Amanteigada', category: 'Consumíveis', amount: 1, usable: true },
    ];
    ui.emitWindow('viccs:inventory:grid:state', {
        characterName: 'Teste',
        grid: { cols: 10, baseRows: 5, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 10 },
        items: swappedItems,
        brooms: buildBroomSummary(swappedItems, { canEquipServerSide: true }),
        lastAction: { seq: 1, ok: true, action: 'broom:equip', message: 'Vassoura equipada em ActiveBroom!' },
    });
    assert.equal(ui.getEl('ins-btn-use').disabled, false);
    assert.equal(ui.getEl('ins-btn-use').textContent, 'Guardar Vassoura');

    // Trocar seleção para item comum reseta label do botão
    beerTile.click();
    assert.equal(ui.getEl('ins-btn-use').textContent, 'Usar / Consumir');
    assert.equal(ui.getEl('ins-broom-note').classList.contains('hidden'), true);

    // Caso 2: aba Vassoura em Equipamento 3D com suporte ativo remove is-readonly e envia broom:unequip/equip
    ui.getEl('mode-equipment').click();
    const broomTab = ui.getEl('eq-slot-tabs').children.find((t) => /Vassoura/i.test(t.textContent));
    broomTab.click();
    const getSlotCopy = (el) => {
        const main = el?.children?.[0];
        if (main?.className === 'eq-slot-main') {
            return main.children.find((c) => c.className === 'eq-slot-copy')?.children || [];
        }
        return el?.children || [];
    };
    const rightBroomBox = ui.getEl('eq-slots-right').children.find((el) => /Vassoura/i.test(getSlotCopy(el)[0]?.textContent || ''));
    assert.equal(/is-readonly/.test(rightBroomBox.className), false);
    const catalogRows = ui.getEl('eq-catalog-list').children.slice(1);
    assert.deepEqual(catalogRows.map((btn) => btn.children[1].textContent), ['Equipar', 'Em Uso']);
    catalogRows[0].click();
    const equipFromEqTab = ui.sentEvents.filter((e) => e.ev === 'invgrid:action' && e.payload.action === 'broom:equip').pop();
    assert.equal(equipFromEqTab.payload.itemId, 'BroomMoonTrimmer');
    assert.equal(ui.sentEvents.filter((e) => e.ev === 'equipment:apply').length, 0);

    // Caso 3: host sem suporte -> inspeção esconde botão e mostra aviso honesto
    const uiNoMove = loadInventoryUi({ innerWidth: 1360, gridScrollWidth: 740 });
    uiNoMove.emitWindow('viccs:inventory:grid:state', {
        characterName: 'SemMove',
        grid: { cols: 10, baseRows: 5, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 8 },
        items,
        brooms: buildBroomSummary(items, { canEquipServerSide: false }),
    });
    const storedNoMove = uiNoMove.getEl('inv-tarkov-items').children.find((t) => t.dataset.itemKey === 'n:BroomSilverArrow:');
    storedNoMove.click();
    assert.equal(uiNoMove.getEl('ins-btn-use').classList.contains('hidden'), true);
    assert.equal(uiNoMove.getEl('ins-broom-note').classList.contains('hidden'), false);
    assert.match(uiNoMove.getEl('ins-broom-note').textContent, /player\.inventory\.move/);
});

test('aba Vassoura em Equipamento 3D mantém modo somente leitura honesto quando host não expõe player.inventory.move', () => {
    const ui = loadInventoryUi({ innerWidth: 1360, gridScrollWidth: 740 });
    const items = [
        { source: 'native', itemId: 'BroomMoonTrimmer', name: 'native:broommoontrimmer', label: 'Aparadora da Lua', holder: 'ActiveBroom', kind: 'mount', amount: 1, equipped: true },
        { source: 'native', itemId: 'BroomSilverArrow', name: 'native:broomsilverarrow', label: 'Flecha de Prata', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: false },
    ];

    ui.emitWindow('viccs:inventory:grid:state', {
        characterName: 'Teste',
        grid: { cols: 10, baseRows: 5, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 8 },
        items,
        brooms: buildBroomSummary(items, { canEquipServerSide: false }),
    });

    ui.getEl('mode-equipment').click();
    const tabs = ui.getEl('eq-slot-tabs').children;
    const broomTab = tabs.find((t) => /Vassoura/i.test(t.textContent));
    assert.ok(broomTab, 'aba Vassoura deve existir em Equipamento 3D');

    broomTab.click();
    const catalogChildren = ui.getEl('eq-catalog-list').children;
    assert.equal(catalogChildren[0].className, 'eq-broom-note');
    const rowButtons = catalogChildren.slice(1);
    assert.equal(rowButtons.length, 2);

    const icons = rowButtons.map((btn) => btn.children[0].children[0].src);
    assert.match(icons[0], /hl\/brooms\/moontrimmer\.jpg$/);
    assert.match(icons[1], /hl\/brooms\/silverarrow\.jpg$/);

    const badges = rowButtons.map((btn) => btn.children[1].textContent);
    assert.deepEqual(badges, ['Em Uso', 'Guardada']);

    const applyCountBefore = ui.sentEvents.filter((e) => e.ev === 'equipment:apply').length;
    rowButtons[1].click();
    const applyCountAfter = ui.sentEvents.filter((e) => e.ev === 'equipment:apply').length;
    assert.equal(applyCountAfter, applyCountBefore, 'não deve enviar equipment:apply falso sem API nativa de montaria');
    assert.match(ui.getEl('inv-status-msg').textContent, /indisponível/i);

    const rightSlots = ui.getEl('eq-slots-right').children;
    const getSlotCopy = (el) => {
        const main = el?.children?.[0];
        if (main?.className === 'eq-slot-main') {
            return main.children.find((c) => c.className === 'eq-slot-copy')?.children || [];
        }
        return el?.children || [];
    };
    const broomBox = rightSlots.find((el) => /Vassoura/i.test(getSlotCopy(el)[0]?.textContent || '') && /is-readonly/.test(el.className));
    assert.ok(broomBox, 'slot de vassoura à direita deve marcar somente leitura');
    assert.equal(getSlotCopy(broomBox)[1].textContent, 'Aparadora da Lua');
});

test('aba Varinha em Equipamento 3D é somente leitura (Olivaras) e nunca envia equipment:apply { kind: wand }', () => {
    const ui = loadInventoryUi({ innerWidth: 1360, gridScrollWidth: 740 });
    ui.emitWindow('viccs:equipment:snapshot', {
        equipped: {},
        availableBySlot: {},
        wandStyle: 'WandStyle_Elder',
        wandStyles: ['WandStyle_Elder', 'WandStyle_Holly', 'WandStyle_Oak'],
        wandEquipped: true,
    });

    ui.getEl('mode-equipment').click();
    const wandTab = ui.getEl('eq-slot-tabs').children.find((t) => /Estilo|Varinha/i.test(t.textContent));
    assert.ok(wandTab, 'aba de varinha deve existir em Equipamento 3D');
    wandTab.click();

    const catalogChildren = ui.getEl('eq-catalog-list').children;
    assert.equal(catalogChildren[0].className, 'eq-broom-note');
    assert.match(catalogChildren[0].children[1].textContent, /Olivaras/i);

    // Exibe apenas a varinha atual (não lista catálogo de troca)
    const rowButtons = catalogChildren.slice(1);
    assert.equal(rowButtons.length, 1);
    assert.equal(rowButtons[0].children[1].textContent, 'Definida');

    rowButtons[0].click();
    assert.equal(
        ui.sentEvents.filter((e) => e.ev === 'equipment:apply' && e.payload.kind === 'wand').length,
        0,
        'não deve enviar equipment:apply para trocar skin de varinha',
    );
    assert.match(ui.getEl('inv-status-msg').textContent, /Olivaras/i);

    const rightSlots = ui.getEl('eq-slots-right').children;
    const getSlotCopy = (el) => {
        const main = el?.children?.[0];
        if (main?.className === 'eq-slot-main') {
            return main.children.find((c) => c.className === 'eq-slot-copy')?.children || [];
        }
        return el?.children || [];
    };
    const wandBox = rightSlots.find((el) => /Varinha/i.test(getSlotCopy(el)[0]?.textContent || ''));
    assert.ok(/is-readonly/.test(wandBox.className), 'slot de varinha deve ser somente leitura');
});

test('progressive disclosure em tela estreita (<=900px) abre inspeção automaticamente ao selecionar item', () => {
    const ui = loadInventoryUi({ innerWidth: 800, gridScrollWidth: 700 });
    ui.emitWindow('model', {
        title: 'Compacto',
        items: [{ source: 'custom', slot: 1, name: 'butterbeer', label: 'Cerveja Amanteigada', category: 'Consumíveis', amount: 1 }],
    });
    assert.equal(ui.getEl('inv-inspect-pane').classList.contains('is-mobile-open'), false);
    ui.getEl('inv-tarkov-items').children[0].click();
    assert.equal(ui.getEl('inv-inspect-pane').classList.contains('is-mobile-open'), true);
    ui.getEl('inv-toggle-inspect').click();
    assert.equal(ui.getEl('inv-inspect-pane').classList.contains('is-mobile-open'), false);
});
