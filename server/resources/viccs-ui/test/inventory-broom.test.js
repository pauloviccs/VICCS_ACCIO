'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
    createInventoryGridService,
    isBroomItem,
    buildBroomSummary,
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
            for (const fn of listeners.get('click') || []) fn({ stopPropagation: () => {}, preventDefault: () => {} });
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

test('buildBroomSummary detecta vassouras únicas, preserva diagnóstico de duplicatas/conflito e documenta fronteira nativa', async () => {
    assert.equal(isBroomItem({ itemId: 'BroomMoonTrimmer', holder: 'BroomStorage', kind: 'mount' }), true);
    assert.equal(isBroomItem({ itemId: 'BroomSilverArrow', holder: 'BroomStorage', kind: 'item' }), true);
    assert.equal(isBroomItem({ itemId: 'Outfit_001', holder: 'Gear', kind: 'gear' }), false);
    assert.equal(isBroomItem({ name: 'sm_hm_3broom_chair', category: 'Diversos' }), false);

    const items = [
        { source: 'native', itemId: 'BroomMoonTrimmer', label: 'Aparadora da Lua', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: true },
        { source: 'native', itemId: 'BroomSilverArrow', label: 'Flecha de Prata', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: false },
        { source: 'native', itemId: 'BroomSilverArrow', label: 'Flecha de Prata', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: true },
        { source: 'native', itemId: 'Outfit_001', label: 'Vestes', holder: 'Gear', kind: 'gear', amount: 1, equipped: true },
    ];

    const summary = buildBroomSummary(items);
    assert.equal(summary.count, 2);
    assert.equal(summary.equippedItem.itemId, 'BroomMoonTrimmer');
    assert.equal(summary.hasConflict, true);
    assert.deepEqual(summary.duplicateKeys, ['n:broomsilverarrow:']);
    assert.equal(summary.capability.canEquipServerSide, false);
    assert.match(summary.capability.missingContract, /hmp-inventory\.native\.move/);
    assert.equal(summary.capability.knownStorageHolder, 'BroomStorage');
    assert.equal(summary.capability.unknownEquippedHolder, true);

    const gridSvc = createInventoryGridService({
        defaultConfig: require('../config/inventory-grid.default.json'),
        getDatabase: () => null,
        getInventoryApi: () => ({ inventory: { get: async () => ({ items }) } }),
        getCoreApi: () => ({ characters: { active: () => ({ id: 42, name: 'Bruxo' }) } }),
    });
    const state = await gridSvc.buildPlayerGridState({ id: 1, nickname: 'Bruxo', house: 'gryffindor' });
    assert.equal(state.brooms.count, 2);
    assert.equal(state.brooms.capability.canEquipServerSide, false);
});

test('aba Vassoura em Equipamento 3D lista duas vassouras com ícones reais, modo somente leitura e nunca envia equipment:apply falso', () => {
    const ui = loadInventoryUi({ innerWidth: 1360, gridScrollWidth: 740 });
    const items = [
        { source: 'native', itemId: 'BroomMoonTrimmer', name: 'native:broommoontrimmer', label: 'Aparadora da Lua', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: true },
        { source: 'native', itemId: 'BroomSilverArrow', name: 'native:broomsilverarrow', label: 'Flecha de Prata', holder: 'BroomStorage', kind: 'mount', amount: 1, equipped: false },
    ];

    ui.emitWindow('viccs:inventory:grid:state', {
        characterName: 'Teste',
        grid: { cols: 10, baseRows: 5, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 8 },
        items,
        brooms: buildBroomSummary(items),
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
    const broomBox = rightSlots.find((el) => /is-readonly/.test(el.className));
    assert.ok(broomBox, 'slot de vassoura à direita deve marcar somente leitura');
    assert.equal(broomBox.children[1].textContent, 'Aparadora da Lua');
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
