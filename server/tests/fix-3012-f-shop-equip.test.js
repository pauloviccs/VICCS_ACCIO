'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const gearLink = require('../resources/viccs-ui/server/gear-link-service');
const questsConfig = require('../resources/viccs-quests/config/default.json');

const APP_JS_PATH = path.resolve(__dirname, '../resources/viccs-ui/ui/inventory/app.js');
const EQUIP_ASSETS_PATH = path.resolve(__dirname, '../resources/viccs-ui/ui/inventory/equipment-assets.js');
const QUESTS_MAIN_PATH = path.resolve(__dirname, '../resources/viccs-quests/server/main.js');

function createMockElement(tag = 'div', id = '') {
    const classes = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const el = {
        tagName: tag.toUpperCase(),
        id,
        className: '',
        textContent: '',
        src: '',
        alt: '',
        title: '',
        disabled: false,
        dataset: {},
        style: {
            setProperty(k, v) { this[k] = v; },
            getPropertyValue(k) { return this[k] || ''; },
        },
        children: [],
        parentElement: null,
        clientWidth: 740,
        classList: {
            add(...names) {
                for (const n of names) if (n) classes.add(n);
                el.className = [...classes].join(' ');
            },
            remove(...names) {
                for (const n of names) classes.delete(n);
                el.className = [...classes].join(' ');
            },
            toggle(name, force) {
                const on = force === undefined ? !classes.has(name) : Boolean(force);
                if (on) classes.add(name);
                else classes.delete(name);
                el.className = [...classes].join(' ');
                return on;
            },
            contains(name) { return classes.has(name); },
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.get(k); },
        append(...nodes) {
            for (const n of nodes) {
                if (n && typeof n === 'object') {
                    n.parentElement = el;
                    el.children.push(n);
                }
            }
        },
        appendChild(node) {
            el.append(node);
            return node;
        },
        replaceChildren(...nodes) {
            el.children = [];
            el.append(...nodes);
        },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        getBoundingClientRect() { return { left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 }; },
        addEventListener(ev, fn) {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push(fn);
        },
        click() {
            const ev = { button: 0, preventDefault() {}, stopPropagation() {} };
            for (const fn of listeners.get('click') || []) fn(ev);
        },
    };
    Object.defineProperty(el, 'className', {
        get() { return [...classes].join(' '); },
        set(val) {
            classes.clear();
            for (const token of String(val || '').split(/\s+/).filter(Boolean)) classes.add(token);
        },
    });
    return el;
}

function loadInventoryUi() {
    const elements = new Map();
    const getEl = (id) => {
        if (!elements.has(id)) elements.set(id, createMockElement('div', id));
        return elements.get(id);
    };
    const sentEvents = [];
    const windowListeners = new Map();
    const docEl = createMockElement('html');
    const body = createMockElement('body');

    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        JSON,
        Date,
        CSS: { escape: (s) => String(s) },
        callEvent: (ev, raw) => {
            sentEvents.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw || '{}') : raw });
        },
        document: {
            documentElement: docEl,
            body,
            getElementById: (id) => getEl(id),
            createElement: (tag) => createMockElement(tag),
            querySelector: () => null,
            querySelectorAll: () => [],
        },
        window: null,
    };
    sandbox.window = {
        innerWidth: 1360,
        innerHeight: 800,
        localStorage: { getItem: () => null, setItem: () => {} },
        getComputedStyle: () => ({ getPropertyValue: () => '50px' }),
        addEventListener: (ev, fn) => {
            if (!windowListeners.has(ev)) windowListeners.set(ev, []);
            windowListeners.get(ev).push(fn);
        },
        requestAnimationFrame: (fn) => fn(),
        ViccsOrnaments: { injectFrameCorners: () => {} },
        ViccsAvatarHole: null,
        ViccsInventoryGrid: null,
        ViccsEquipmentAssets: null,
    };
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(EQUIP_ASSETS_PATH, 'utf8'), sandbox, { filename: EQUIP_ASSETS_PATH });
    vm.runInContext(fs.readFileSync(APP_JS_PATH, 'utf8'), sandbox, { filename: APP_JS_PATH });

    return {
        getEl,
        sentEvents,
        emitWindow(ev, detail) {
            for (const fn of windowListeners.get(ev) || []) fn({ detail });
        },
    };
}

test('diagon_school_robes resolve para gear/Back com nativeGearId verificado e config preserva loja', () => {
    const spec = gearLink.resolveWearableSpec('diagon_school_robes');
    assert.ok(spec);
    assert.equal(spec.sourceKey, 'diagon_school_robes');
    assert.equal(spec.slot, 'Back');
    assert.equal(spec.altSlot, 'Outfit');
    assert.equal(spec.nativeGearId, 'Back_001_Basic');
    assert.equal(spec.label, 'Túnica Escolar Simples');
    assert.equal(spec.category, 'Equipamentos');
    assert.match(spec.icon, /school-robe\.png$/);

    const mat = questsConfig.items.materials.find((m) => m.item === 'diagon_school_robes');
    assert.ok(mat, 'diagon_school_robes deve existir em viccs-quests/config/default.json');
    assert.equal(mat.kind, 'gear');
    assert.equal(mat.category, 'Equipamentos');
    assert.equal(mat.equipSlot, 'Back');
    assert.equal(mat.nativeGearId, 'Back_001_Basic');
    assert.equal(mat.metadata?.equipSlot, 'Back');
    assert.equal(mat.metadata?.nativeGearId, 'Back_001_Basic');
    assert.equal(mat.metadata?.wearable, true);

    const malkin = questsConfig.diagonShops.find((s) => s.id === 'malkin_diagon');
    const offer = malkin?.offers?.find((o) => o.item === 'diagon_school_robes');
    assert.ok(offer, 'oferta diagon_school_robes em malkin_diagon deve permanecer intacta');
    assert.equal(offer.buyPrice, 9);
    assert.equal(offer.sellPrice, 3);
});

test('resolveWearableSpec suporta qualquer item genérico com kind gear e metadata.equipSlot', () => {
    const spec = gearLink.resolveWearableSpec({
        name: 'custom_winter_scarf',
        label: 'Cachecol de Inverno',
        kind: 'gear',
        amount: 1,
        metadata: {
            equipSlot: 'neck',
            nativeGearId: 'Neck_012_Basic',
            wearable: true,
        },
    });
    assert.ok(spec);
    assert.equal(spec.slot, 'Neck');
    assert.equal(spec.sourceKey, 'custom_winter_scarf');
    assert.equal(spec.nativeGearId, 'Neck_012_Basic');
    assert.equal(spec.label, 'Cachecol de Inverno');

    // Itens comuns não-equipáveis retornam null
    assert.equal(gearLink.resolveWearableSpec({ name: 'pumpkin_juice', kind: 'consumable', amount: 2 }), null);
});

test('buildMergedEquipmentSnapshot inclui equipável comprado em availableBySlot.Back sem duplicatas', () => {
    const baseSnapshot = {
        slots: ['Head', 'Face', 'Neck', 'Hand', 'Back', 'Outfit'],
        equipped: {},
        availableBySlot: {
            Back: [
                { itemId: 'Back_003_Basic', variation: null },
                { itemId: 'Back_001_Basic', variation: null },
            ],
        },
    };
    const invItems = [
        { source: 'custom', name: 'diagon_school_robes', label: 'Túnica Escolar Simples', kind: 'gear', amount: 1, metadata: { equipSlot: 'Back', nativeGearId: 'Back_001_Basic' } },
        // Duplicata intencional para validar deduplicação
        { source: 'custom', name: 'diagon_school_robes', label: 'Túnica Escolar Simples', kind: 'gear', amount: 1 },
        // Outro item genérico
        { source: 'custom', name: 'custom_hat', label: 'Chapéu Arcano', kind: 'gear', amount: 1, metadata: { equipSlot: 'Head', nativeGearId: 'Head_008_Basic' } },
    ];

    const merged = gearLink.buildMergedEquipmentSnapshot(baseSnapshot, invItems, {
        Back: { itemId: 'Back_001_Basic', sourceKey: 'diagon_school_robes', label: 'Túnica Escolar Simples' },
    });

    assert.equal(merged.availableBySlot.Back.length, 2, 'não deve duplicar Back_001_Basic');
    const robe = merged.availableBySlot.Back.find((g) => g.itemId === 'Back_001_Basic');
    assert.ok(robe);
    assert.equal(robe.sourceKey, 'diagon_school_robes');
    assert.equal(robe.label, 'Túnica Escolar Simples');
    assert.equal(robe.isCustomWearable, true);
    assert.match(robe.icon, /school-robe\.png$/);

    assert.equal(merged.availableBySlot.Head.length, 1);
    assert.equal(merged.availableBySlot.Head[0].itemId, 'Head_008_Basic');
    assert.equal(merged.equipped.Back.itemId, 'Back_001_Basic');
    assert.equal(merged.equipped.Back.sourceKey, 'diagon_school_robes');
    assert.equal(merged.ownedGearBySlot.Back.length, 1);
});

test('applyWearableItem recusa item não possuído (zero ghost equip)', async () => {
    let applyCalls = 0;
    let syncCalls = 0;
    const player = {
        id: 10,
        connected: true,
        gear: {
            apply: () => { applyCalls++; return Promise.resolve(); },
        },
    };

    const res = await gearLink.applyWearableItem(
        player,
        { kind: 'gear', slot: 'Back', itemId: 'Back_001_Basic', sourceKey: 'diagon_school_robes' },
        {
            activeChar: { id: 101 },
            invApi: {
                inventory: { get: async () => ({ custom: [], native: [] }) },
                native: { save: async () => {} },
            },
            charsApi: {
                wardrobe: { syncGearSnapshot: async () => { syncCalls++; } },
            },
        },
    );

    assert.equal(res.ok, false);
    assert.equal(res.code, 'GEAR_NOT_OWNED');
    assert.equal(applyCalls, 0, 'nunca pode aplicar gear que o jogador não possui');
    assert.equal(syncCalls, 0);
});

test('applyWearableItem aplica item possuído com syncGearSnapshot e desequipa com itemId null', async () => {
    const patches = [];
    let saveCalls = 0;
    let syncCalls = 0;

    const player = {
        id: 11,
        connected: true,
        gear: {
            apply: (patch, cb) => {
                patches.push(patch);
                if (typeof cb === 'function') cb(null);
            },
        },
    };

    const deps = {
        activeChar: { id: 202, name: 'Aluno Teste' },
        invApi: {
            inventory: {
                get: async () => ({
                    custom: [
                        { name: 'diagon_school_robes', label: 'Túnica Escolar Simples', kind: 'gear', amount: 1, metadata: { equipSlot: 'Back', nativeGearId: 'Back_001_Basic' } },
                    ],
                    native: [],
                }),
            },
            native: { save: async () => { saveCalls++; } },
        },
        charsApi: {
            sync: { getHouseRobeItems: () => ['Outfit_001_Basic', 'Outfit_003_Basic', 'Back_001_Basic'] },
            wardrobe: { syncGearSnapshot: async () => { syncCalls++; } },
        },
    };

    const eqRes = await gearLink.applyWearableItem(
        player,
        { kind: 'gear', slot: 'Back', itemId: 'diagon_school_robes', sourceKey: 'diagon_school_robes' },
        deps,
    );
    assert.equal(eqRes.ok, true);
    assert.equal(eqRes.slot, 'Back');
    assert.equal(eqRes.itemId, 'Back_001_Basic');
    assert.equal(eqRes.sourceKey, 'diagon_school_robes');
    assert.deepEqual(patches[0], { Back: 'Back_001_Basic' });
    assert.equal(saveCalls, 1);
    assert.equal(syncCalls, 1);

    const uneqRes = await gearLink.applyWearableItem(
        player,
        { kind: 'gear', slot: 'Back', itemId: null },
        deps,
    );
    assert.equal(uneqRes.ok, true);
    assert.equal(uneqRes.unequipped, true);
    assert.equal(uneqRes.itemId, null);
    assert.deepEqual(patches[1], { Back: null });
    assert.equal(saveCalls, 2);
    assert.equal(syncCalls, 2);
});

test('viccs-quests registra kind/metadata de gear e emite viccs:ui:equipment:refresh na compra', () => {
    const src = fs.readFileSync(QUESTS_MAIN_PATH, 'utf8');
    assert.match(src, /kind:\s*'gear'/);
    assert.match(src, /equipSlot:\s*matMetadata\.equipSlot/);
    assert.match(src, /metadata:\s*matMetadata/);
    assert.match(src, /Events\.emit\('viccs:ui:equipment:refresh'/);
});

test('UI Equipamento 3D mescla diagon_school_robes de state.data.items na aba Capa sem duplicar e envia sourceKey', () => {
    const ui = loadInventoryUi();

    ui.emitWindow('model', {
        title: 'Aluno',
        items: [
            {
                source: 'custom',
                name: 'diagon_school_robes',
                label: 'Túnica Escolar Simples',
                kind: 'gear',
                amount: 1,
                icon: 'fw://resources/viccs-ui/ui/assets/hl/items/school-robe.png',
                metadata: { equipSlot: 'Back', nativeGearId: 'Back_001_Basic', wearable: true },
            },
        ],
    });
    ui.emitWindow('viccs:equipment:snapshot', {
        slots: ['Head', 'Face', 'Neck', 'Hand', 'Outfit', 'Back'],
        equipped: {},
        availableBySlot: {
            Back: [{ itemId: 'Back_003_Basic' }],
        },
    });

    ui.getEl('mode-equipment').click();
    const backTab = ui.getEl('eq-slot-tabs').children.find((t) => /Capa/i.test(t.textContent));
    assert.ok(backTab, 'aba Capa deve existir em Equipamento 3D');
    backTab.click();

    const rows = ui.getEl('eq-catalog-list').children;
    assert.equal(rows.length, 2);
    const robeRow = rows.find((r) => /Túnica Escolar Simples/.test(r.children[0].children[1].children[0].textContent));
    assert.ok(robeRow, 'Túnica Escolar Simples deve aparecer na aba Capa / Túnica');
    assert.match(robeRow.children[0].children[0].src, /school-robe\.png$/);
    assert.equal(robeRow.children[1].textContent, 'Equipar');

    robeRow.click();
    const applyEvt = ui.sentEvents.find((e) => e.ev === 'equipment:apply');
    assert.ok(applyEvt);
    assert.deepEqual(applyEvt.payload, {
        kind: 'gear',
        slot: 'Back',
        itemId: 'Back_001_Basic',
        sourceKey: 'diagon_school_robes',
        variation: null,
    });

    // Quando equipado, deve exibir 'Em Uso' sem duplicar ao repetir no snapshot
    ui.emitWindow('viccs:equipment:snapshot', {
        slots: ['Head', 'Face', 'Neck', 'Hand', 'Outfit', 'Back'],
        equipped: { Back: { itemId: 'Back_001_Basic', sourceKey: 'diagon_school_robes', label: 'Túnica Escolar Simples', icon: 'fw://resources/viccs-ui/ui/assets/hl/items/school-robe.png' } },
        availableBySlot: {
            Back: [{ itemId: 'Back_003_Basic' }, { itemId: 'Back_001_Basic' }],
        },
    });
    const rowsAfter = ui.getEl('eq-catalog-list').children;
    assert.equal(rowsAfter.length, 2, 'não deve duplicar Back_001_Basic no catálogo');
    const robeAfter = rowsAfter.find((r) => /Túnica Escolar Simples/.test(r.children[0].children[1].children[0].textContent));
    assert.ok(robeAfter);
    assert.equal(robeAfter.children[1].textContent, 'Em Uso');
});
