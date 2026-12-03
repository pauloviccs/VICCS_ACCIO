// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shared UI Tests
// Arquivo: test/service.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    resolveHouseTheme,
    normalizeParchmentPayload,
    resolveAudioCue,
    collectNearbyInteractions,
    buildWizardEyeActions,
    evaluateEyeTarget,
    selectMagicEyeTarget,
    buildPlayerBookPayload,
    buildHudPayload,
    normalizeEquipmentRequest,
} = require('../server/service');

test('resolveHouseTheme normalizes valid houses and falls back safely', () => {
    assert.equal(resolveHouseTheme('  SLYTHERIN '), 'slytherin');
    assert.equal(resolveHouseTheme('invalid', 'ravenclaw'), 'ravenclaw');
    assert.equal(resolveHouseTheme('', 'unknown'), 'gryffindor');
});

test('normalizeParchmentPayload splits body lines and preserves house metadata', () => {
    const payload = normalizeParchmentPayload({
        title: 'Carta de Boas-Vindas',
        body: 'Primeiro paragrafo.\n\nSegundo paragrafo.',
        house: 'Hufflepuff',
    }, {
        defaultSignature: 'Diretor Diggory',
        defaultHouse: 'gryffindor',
    });

    assert.equal(payload.house, 'hufflepuff');
    assert.deepEqual(payload.paragraphs, ['Primeiro paragrafo.', 'Segundo paragrafo.']);
    assert.equal(payload.signature, 'Diretor Diggory');
});

test('resolveAudioCue blocks sustain loop events and resolves one-shot cues', () => {
    const map = { uiOpen: 'open', sortingComplete: 'stinger', accioLoop: 'accio_cast' };
    assert.equal(resolveAudioCue('uiOpen', map), 'open');
    assert.equal(resolveAudioCue('sortingComplete', map), 'stinger');
    assert.equal(resolveAudioCue('accioLoop', map), 'stinger');
    assert.equal(resolveAudioCue('accio_cast', map), 'stinger');
});

test('collectNearbyInteractions filters by areaId and radius in cm', () => {
    const interactions = [
        { id: 'shop.ollivanders', label: 'Ollivanders', areaId: 'Overland', position: { x: 100, y: 100, z: 0 }, radius: 250 },
        { id: 'far.shop', label: 'Longe', areaId: 'Overland', position: { x: 10000, y: 0, z: 0 }, radius: 250 },
        { id: 'other.map', label: 'Outro Mapa', areaId: 'Hogwarts', position: { x: 120, y: 100, z: 0 }, radius: 250 },
    ];

    const nearby = collectNearbyInteractions({
        interactions,
        playerPos: { x: 0, y: 0, z: 0 },
        playerAreaId: 'Overland',
        radiusCm: 1800,
    });

    assert.equal(nearby.length, 1);
    assert.equal(nearby[0].id, 'shop.ollivanders');
    assert.equal(nearby[0].distanceLabel, '1 m');
});

test('buildWizardEyeActions hides sorting when player already has a house', () => {
    const withHouse = buildWizardEyeActions({ hasHouse: true, hasInventory: true, hasEmotes: true, hasCharacters: true, hasSorting: true, hasBanking: true, hasBeasts: true });
    const withoutHouse = buildWizardEyeActions({ hasHouse: false, hasInventory: true, hasEmotes: true, hasCharacters: true, hasSorting: true, needsLink: true });

    assert.equal(withHouse.some((a) => a.id === 'sorting'), false);
    assert.equal(withHouse.some((a) => a.id === 'banking'), true);
    assert.equal(withHouse.some((a) => a.id === 'beasts'), true);
    assert.equal(withoutHouse.some((a) => a.id === 'sorting'), true);
    assert.equal(withoutHouse.some((a) => a.id === 'link'), true);
});

test('evaluateEyeTarget classifies available, unavailable and blocked states clearly', () => {
    const near = evaluateEyeTarget({
        id: 'door.great_hall',
        label: 'Portas do Salão Principal',
        actionLabel: 'Entrar no Salão',
        position: { x: 100, y: 0, z: 0 },
        promptDistance: 350,
    }, {
        playerPos: { x: 0, y: 0, z: 0 },
        hasCharacter: true,
    });
    assert.equal(near.state, 'available');
    assert.equal(near.stateLabel, 'Disponível');
    assert.equal(near.controlHint, 'F');

    const far = evaluateEyeTarget({
        id: 'door.great_hall',
        label: 'Portas do Salão Principal',
        position: { x: 900, y: 0, z: 0 },
        promptDistance: 300,
    }, {
        playerPos: { x: 0, y: 0, z: 0 },
        hasCharacter: true,
    });
    assert.equal(far.state, 'unavailable');
    assert.equal(far.stateLabel, 'Indisponível');

    const blocked = evaluateEyeTarget({
        id: 'vault.gringotts',
        label: 'Cofre Lacrado',
        requiresCharacter: true,
        position: { x: 100, y: 0, z: 0 },
    }, {
        playerPos: { x: 0, y: 0, z: 0 },
        hasCharacter: false,
    });
    assert.equal(blocked.state, 'blocked');
    assert.equal(blocked.stateLabel, 'Bloqueado');
});

test('selectMagicEyeTarget ignores personal system menus and selects aimed world target', () => {
    const result = selectMagicEyeTarget({
        camera: {
            position: { x: 0, y: 0, z: 100 },
            rotation: { pitch: 0, yaw: 0, roll: 0 },
        },
        playerPos: { x: 0, y: 0, z: 100 },
        maxRadiusCm: 1800,
        hasCharacter: true,
        candidates: [
            { id: 'sheet', label: 'Ficha do Jogador', position: { x: 200, y: 0, z: 100 } },
            { id: 'banking', label: 'Gringotes', position: { x: 200, y: 0, z: 100 } },
            { id: 'world.behind', label: 'Caldeirão Atrás', position: { x: -200, y: 0, z: 100 } },
            { id: 'world.front', label: 'Estante de Poções', actionLabel: 'Examinar Estante', position: { x: 400, y: 0, z: 100 } },
        ],
    });

    assert.ok(result.target);
    assert.equal(result.target.id, 'world.front');
    assert.equal(result.target.state, 'available');
    assert.equal(result.nearbyCount, 2);
});

test('buildPlayerBookPayload omits unavailable systems and supports dynamic Phase 3-6 pages', () => {
    const book = buildPlayerBookPayload({
        snapshot: {
            house: 'hufflepuff',
            character: { id: 9, name: 'Ana Abbott', house: 'hufflepuff', houseLabel: 'Lufa-Lufa', academicYearLabel: '2º Ano' },
            onboarding: { hasCharacter: true, hasCompletedSorting: true, needsLink: false },
            robes: { canReapply: true, needsReapply: true, statusText: 'Uniforme pendente de aplicação' },
            wand: null,
            progression: { available: false },
            spells: { available: false, unlockedCount: 0, lessonsCount: 0 },
            resources: { inventoryAvailable: true, inventoryUsedSlots: 3, inventoryTotalSlots: 20, inventoryNativeCount: 4 },
        },
        customPages: [
            { id: 'classes-rp', title: 'Horário de Aulas (Fase 4)', order: 35, available: true, statusText: 'Poções às 19h' },
            { id: 'hidden-stub', title: 'Oculto', available: false },
        ],
    });

    const pageIds = book.pages.map((p) => p.id);
    assert.equal(book.house, 'hufflepuff');
    assert.equal(pageIds.includes('character'), true);
    assert.equal(pageIds.includes('classes'), false);
    assert.equal(pageIds.includes('spells'), false);
    assert.equal(pageIds.includes('grimoire'), true);
    assert.equal(pageIds.includes('classes-rp'), true);
    assert.equal(pageIds.includes('hidden-stub'), false);
    assert.equal(pageIds.includes('system'), true);

    const charPage = book.pages.find((p) => p.id === 'character');
    assert.equal(charPage.actions.some((a) => a.serviceTarget === 'reapply-robes'), true);
});

test('viccs-ui client shortcut handlers accept (physicalKey, state) strings for Alt and Esc without double-toggling', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const registeredShortcuts = [];
    const emittedServer = [];
    const clientEvents = new Map();
    const viewHandlers = new Map();
    let nextViewId = 1;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
                input: {
                    shortcuts: {
                        register: (spec) => {
                            registeredShortcuts.push(spec);
                            return () => {};
                        },
                    },
                    controls: {
                        held: () => false,
                        acquire: () => ({ release: () => {} }),
                    },
                },
                ui: { notify: () => {} },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
            emitServer: (ev, raw) => emittedServer.push({ ev, raw }),
        },
        Web: {
            createView: () => nextViewId++,
            on: (viewId, ev, fn) => {
                viewHandlers.set(`${viewId}:${ev}`, fn);
            },
            emit: () => {},
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Game: { setPauseMenuEnabled: () => {}, areControlsLocked: () => false },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 100 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 100 }) },
        World: { lineTrace: () => null },
    };

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });

    const altBinding = registeredShortcuts.find((s) => s.id === 'magic-eye');
    const laltBinding = registeredShortcuts.find((s) => s.id === 'magic-eye-lalt');
    const escBinding = registeredShortcuts.find((s) => s.id === 'player-book-open');
    assert.ok(altBinding);
    assert.ok(laltBinding);
    assert.ok(escBinding);

    // Simula disparo real do hmp-lib: handler(physicalKey, state) em strings
    laltBinding.handler('lalt', 'down');
    altBinding.handler('alt', 'down'); // duplicata dentro da janela de debounce
    assert.equal(emittedServer.filter((e) => e.ev === 'viccs:ui:eye:query').length, 1);

    escBinding.handler('escape', 'down');
    assert.equal(emittedServer.filter((e) => e.ev === 'viccs:ui:book:toggle').length, 1);
});

test('viccs-ui book/app.js initializes with ornaments.js cleanly without TypeError and emits ready', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const calledEvents = [];
    const elements = new Map();
    function makeEl(id = '') {
        const classes = new Set();
        const attrs = {};
        const el = {
            id,
            textContent: '',
            value: '',
            src: '',
            alt: '',
            title: '',
            role: '',
            dataset: {},
            children: [],
            style: {},
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
                contains: (c) => classes.has(c),
            },
            setAttribute: (k, v) => { attrs[k] = String(v); },
            getAttribute: (k) => attrs[k] ?? null,
            appendChild: (c) => { el.children.push(c); return c; },
            append: (...c) => { el.children.push(...c); },
            prepend: (...c) => { el.children.unshift(...c); },
            replaceChildren: () => { el.children.length = 0; },
            addEventListener: () => {},
            querySelector: () => null,
            querySelectorAll: () => [],
            closest: () => null,
            focus: () => {},
        };
        if (id) elements.set(id, el);
        return el;
    }

    const windowListeners = new Map();
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        document: {
            documentElement: makeEl('html'),
            getElementById: (id) => elements.get(id) || makeEl(id),
            createElement: (tag) => makeEl(tag),
            createElementNS: (_ns, tag) => makeEl(tag),
        },
        callEvent: (ev, raw) => calledEvents.push({ ev, raw }),
    };
    sandbox.window = {
        ...sandbox,
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/ornaments.js'), 'utf8'), sandbox, { filename: 'ornaments.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8'), sandbox, { filename: 'avatar-hole.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/book/app.js'), 'utf8'), sandbox, { filename: 'book/app.js' });

    assert.equal(calledEvents.some((e) => e.ev === 'ready'), true);
    assert.ok(sandbox.window.ViccsOrnaments.injectFrameCorners);
    assert.ok(sandbox.window.ViccsOrnaments.attachCorners);
    assert.ok(sandbox.window.ViccsAvatarHole.attach);

    const openFn = windowListeners.get('viccs:ui:book:open');
    assert.ok(openFn);
    openFn({
        detail: {
            house: 'ravenclaw',
            character: { name: 'Luna Lovegood', houseLabel: 'Corvinal', academicYearLabel: '4º Ano' },
            onboarding: { hasCharacter: true, hasCompletedSorting: true },
            pages: [{ id: 'character', title: 'Personagem', stats: [{ label: 'Nome', value: 'Luna' }] }],
        },
    });
    assert.equal(calledEvents.some((e) => e.ev === 'avatar:claim'), true);
    windowListeners.get('viccs:ui:book:close')?.();
    assert.equal(calledEvents.some((e) => e.ev === 'avatar:release'), true);
});

test('buildHudPayload and normalizeEquipmentRequest validate real Phase 2 equipment payloads', () => {
    const hud = buildHudPayload({
        hasCharacter: true,
        house: 'SLYTHERIN',
        houseLabel: 'Sonserina',
        yearLabel: '3º Ano',
        name: 'Draco Malfoy',
        galleons: '150',
    });
    assert.equal(hud.house, 'slytherin');
    assert.equal(hud.galleons, 150);

    assert.deepEqual(normalizeEquipmentRequest({ kind: 'gear', slot: 'Outfit', itemId: 'Outfit_001', variation: 'Slytherin' }), {
        kind: 'gear',
        slot: 'Outfit',
        itemId: 'Outfit_001',
        variation: 'Slytherin',
    });
    assert.equal(normalizeEquipmentRequest({ kind: 'gear', slot: 'InvalidSlot', itemId: 'X' }), null);
    assert.deepEqual(normalizeEquipmentRequest({ kind: 'wand', style: 'Wand_Elder_01' }), {
        kind: 'wand',
        style: 'Wand_Elder_01',
    });
    assert.equal(normalizeEquipmentRequest({ kind: 'wand', style: '' }), null);
});

test('viccs-ui/ui/inventory/app.js renders Tarkov grid, Safe pocket, 2.5D inspect and 3D Equipment AvatarPreview bridge', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const sentEvents = [];
    const windowListeners = new Map();
    const elements = new Map();

    function makeEl(id = '') {
        const classes = new Set();
        const attrs = {};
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
            children: [],
            style: { setProperty: () => {} },
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
                contains: (c) => classes.has(c),
            },
            setAttribute: (k, v) => { attrs[k] = String(v); },
            getAttribute: (k) => attrs[k] ?? null,
            appendChild: (c) => { el.children.push(c); return c; },
            append: (...c) => { el.children.push(...c); },
            prepend: (...c) => { el.children.unshift(...c); },
            replaceChildren: (...c) => { el.children.splice(0, el.children.length, ...c); },
            addEventListener: (ev, fn) => listeners.set(ev, fn),
            click: () => listeners.get('click')?.({ stopPropagation: () => {} }),
            querySelector: () => null,
            querySelectorAll: () => [],
            focus: () => {},
        };
        if (id) elements.set(id, el);
        return el;
    }

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout,
        clearTimeout,
        document: {
            documentElement: makeEl('html'),
            getElementById: (id) => elements.get(id) || makeEl(id),
            createElement: (tag) => makeEl(tag),
            createElementNS: (_ns, tag) => makeEl(tag),
            querySelectorAll: () => [],
        },
        callEvent: (ev, raw) => sentEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
    };
    sandbox.window = {
        ...sandbox,
        localStorage: { getItem: () => null, setItem: () => {} },
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/ornaments.js'), 'utf8'), sandbox, { filename: 'ornaments.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8'), sandbox, { filename: 'avatar-hole.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8'), sandbox, { filename: 'inventory/app.js' });

    assert.equal(sentEvents.some((e) => e.ev === 'ready'), true);

    windowListeners.get('model')?.({
        detail: {
            title: 'Mochila Escolar',
            usedSlots: 2,
            weight: 1.5,
            container: { slots: 12, maxWeight: 30 },
            items: [
                { source: 'custom', slot: 1, name: 'wiggenweld', label: 'Poção Wiggenweld', category: 'Poções', amount: 2, usable: true },
                { source: 'native', itemId: 'Outfit_001', variation: 'Ravenclaw', label: 'Vestes Corvinal', category: 'Vestes', amount: 1, usable: false },
            ],
        },
    });
    assert.equal(elements.get('inv-slots-badge').textContent, '2 / 12 espaços');
    assert.equal(elements.get('inv-tarkov-grid').children.length, 12);

    // Alterna para Equipamento 3D -> deve emitir equipment:query e avatar:claim
    elements.get('mode-equipment').click();
    assert.equal(sentEvents.some((e) => e.ev === 'equipment:query'), true);
    assert.equal(sentEvents.some((e) => e.ev === 'avatar:claim'), true);

    // Recebe equipamento e estilos de varinha -> alternar de volta ou fechar libera AvatarPreview
    windowListeners.get('viccs:equipment:snapshot')?.({
        detail: {
            slots: ['Head', 'Outfit'],
            equipped: { Outfit: { itemId: 'Outfit_001', variation: 'Ravenclaw' } },
            availableBySlot: { Outfit: [{ itemId: 'Outfit_001', variation: 'Ravenclaw' }] },
            wandStyle: 'Wand_Elder_01',
            wandStyles: ['Wand_Elder_01', 'Wand_Oak_02'],
        },
    });
    elements.get('inv-close').click();
    assert.equal(sentEvents.some((e) => e.ev === 'avatar:release'), true);
    assert.equal(sentEvents.some((e) => e.ev === 'close'), true);
});

test('viccs-ui F10 native menu toggle works even with controls held, frees escape, and stays active until toggled back', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const activeShortcuts = new Map();
    const clientEmitted = [];
    const clientListeners = new Map();
    let pauseEnabled = true;
    let fakeNow = 10000;
    let controlsHeld = true;

    const RealDate = Date;
    class FakeDate extends RealDate {
        static now() { return fakeNow; }
    }

    const sandbox = {
        console,
        Date: FakeDate,
        Math,
        JSON,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
                input: {
                    shortcuts: {
                        register: (spec) => {
                            activeShortcuts.set(spec.id, spec);
                            return () => activeShortcuts.delete(spec.id);
                        },
                    },
                    controls: {
                        held: () => controlsHeld,
                        acquire: () => ({ release: () => {} }),
                    },
                },
                ui: { notify: () => {} },
            }),
        },
        Events: {
            on: (ev, fn) => clientListeners.set(ev, fn),
            emit: (ev, raw) => clientEmitted.push({ ev, raw }),
            emitServer: () => {},
        },
        Web: {
            createView: () => 1,
            on: () => {},
            emit: () => {},
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Game: {
            setPauseMenuEnabled: (enabled) => { pauseEnabled = Boolean(enabled); },
            areControlsLocked: () => false,
        },
    };

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });

    // Inicia suprimindo o pause nativo com escape registrado
    assert.equal(pauseEnabled, false);
    assert.ok(activeShortcuts.has('player-book-open'));
    const f10 = activeShortcuts.get('native-settings-bypass');
    assert.ok(f10);
    // Mesmo com outro modal segurando Hmp.input.controls (ex: Inventário/Ficha/Admin), F10 precisa estar elegível
    assert.equal(f10.when(), true);

    // Ativa Modo Menu Nativo via F10
    f10.handler('f10', 'down');
    assert.equal(pauseEnabled, true);
    assert.equal(clientEmitted.some((e) => e.ev === 'viccs:ui:nativeMenu:closeCustom'), true);
    assert.equal(activeShortcuts.has('player-book-open'), false);
    assert.equal(activeShortcuts.has('native-settings-bypass'), true);

    // Avança tempo além dos antigos 3.5s -> modo nativo deve continuar ativo sem fechar sozinho
    fakeNow += 15000;
    assert.equal(pauseEnabled, true);

    // Pressionar F10 novamente restaura UIs do servidor e Book ESC
    activeShortcuts.get('native-settings-bypass').handler('f10', 'down');
    assert.equal(pauseEnabled, false);
    assert.equal(activeShortcuts.has('player-book-open'), true);
});

test('viccs-ui avatar-hole marks stage ready even when ArcaneMP state omits ok flag', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const attrs = {};
    const windowListeners = new Map();
    const createEl = () => ({
        id: '',
        className: '',
        textContent: '',
        alt: '',
        src: '',
        children: [],
        style: { setProperty: () => {} },
        classList: { add: () => {}, remove: () => {} },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => attrs[k] ?? null,
        appendChild: () => {},
        append: () => {},
        replaceChildren: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        getBoundingClientRect: () => ({ left: 20, top: 80, width: 280, height: 340 }),
    });

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout,
        clearTimeout,
        document: {
            head: { appendChild: () => {} },
            getElementById: () => null,
            createElement: () => createEl(),
        },
    };
    sandbox.window = {
        callEvent: () => {},
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
        removeEventListener: () => {},
        ViccsOrnaments: { getHouseEmblemUrl: (h) => `emblemas/${h}.png` },
    };
    sandbox.globalThis = sandbox.window;

    const code = fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/ui/avatar-hole.js' });

    const ctrl = sandbox.window.ViccsAvatarHole.attach(createEl(), { owner: 'book', settleMs: 10 });
    ctrl.open({ house: 'hufflepuff' });
    ctrl.applyState({ ready: true, visible: true, hold: false });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'true');
});

test('viccs-ui inventory maps _Basic native gear items and sealed_letter to local PNG item icons', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const sentEvents = [];
    const windowListeners = new Map();
    const elements = new Map();

    function makeEl(id = '') {
        const classes = new Set();
        const attrs = {};
        const listeners = new Map();
        const el = {
            id,
            className: '',
            textContent: '',
            src: '',
            disabled: false,
            children: [],
            style: {},
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: () => {},
                contains: (c) => classes.has(c),
            },
            setAttribute: (k, v) => { attrs[k] = String(v); },
            append: (...c) => el.children.push(...c),
            appendChild: (c) => { el.children.push(c); return c; },
            replaceChildren: (...c) => { el.children = [...c]; },
            addEventListener: (ev, fn) => listeners.set(ev, fn),
        };
        if (id) elements.set(id, el);
        return el;
    }

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout,
        clearTimeout,
        document: {
            getElementById: (id) => elements.get(id) || makeEl(id),
            createElement: (tag) => makeEl(tag),
            querySelectorAll: () => [],
        },
        window: {
            localStorage: { getItem: () => '[]', setItem: () => {} },
            ViccsOrnaments: { injectFrameCorners: () => {}, applyHouseTheme: () => {}, houseEmblemUrl: () => 'x.png' },
            ViccsAvatarHole: { attach: () => ({ open: () => {}, hide: () => {}, rotateBy: () => {}, setYaw: () => {}, syncBounds: () => {}, updateFallbackHouse: () => {} }) },
            callEvent: (ev, raw) => sentEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
            addEventListener: (ev, fn) => windowListeners.set(ev, fn),
        },
    };

    const code = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/ui/inventory/app.js' });

    windowListeners.get('model')?.({
        detail: {
            title: 'Teste',
            usedSlots: 2,
            weight: 0.1,
            container: { slots: 36, maxWeight: 60 },
            items: [
                { source: 'custom', name: 'sealed_letter', label: 'Carta Selada', icon: 'fw://resources/hmp-inventory/icons/item.svg', amount: 1 },
                { source: 'native', itemId: 'Head_034_Basic', label: 'Head 034 Basic', icon: 'fw://resources/hmp-inventory/dist/icons/gear.svg', amount: 1 },
            ],
        },
    });

    const bagChildren = elements.get('inv-tarkov-grid').children;
    const letterImg = bagChildren[0].children.find((c) => c.className === 'cell-icon');
    const hatImg = bagChildren[1].children.find((c) => c.className === 'cell-icon');

    assert.ok(letterImg.src.endsWith('/items/carta-selada.png'));
    assert.ok(hatImg.src.endsWith('/items/gear-head.png'));
});

test('ViccsAvatarHole honors string hold="none" from ArcaneMP AvatarPreviewState and sends valid #rrggbb surround', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const sent = [];
    const windowListeners = new Map();
    const makeEl = (tag) => {
        const el = {
            tagName: tag.toUpperCase(),
            children: [],
            style: { setProperty: () => {} },
            attrs: {},
            setAttribute(k, v) { this.attrs[k] = String(v); },
            getAttribute(k) { return this.attrs[k]; },
            addEventListener: () => {},
            removeEventListener: () => {},
            append(...args) { this.children.push(...args); },
            appendChild(a) { this.children.push(a); },
            replaceChildren(...args) { this.children = [...args]; },
            getBoundingClientRect: () => ({ left: 40, top: 80, width: 280, height: 340 }),
        };
        return el;
    };

    const windowObj = {
        callEvent: (ev, raw) => sent.push({ ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false }),
    };

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout,
        clearTimeout,
        document: {
            head: makeEl('head'),
            getElementById: () => null,
            createElement: makeEl,
        },
        window: windowObj,
    };
    windowObj.window = windowObj;

    const code = fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/ui/avatar-hole.js' });

    const host = makeEl('div');
    const ctrl = windowObj.ViccsAvatarHole.attach(host, { owner: 'book', surround: 'var(--invalid-var)' });
    ctrl.open({ house: 'hufflepuff', settleMs: 40 });

    const claim = sent.find((item) => item.ev === 'avatar:claim');
    assert.ok(claim);
    assert.equal(claim.payload.surround, '#090e17');

    // Estado oficial ArcaneMP retorna hold: "none" quando pronto (nao isolado)
    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'none', match: { status: 'converged' } });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'true');

    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'isolate' });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');
    ctrl.hide();
});

test('Book header CSS stacks nav cleanly across full width so no tab clips', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '../ui/book/styles.css'), 'utf8');
    assert.match(css, /\.book-header\s*\{[^}]*grid-template-areas:\s*"brand actions"\s*"nav nav"/s);
    assert.match(css, /\.book-nav\s*\{[^}]*flex-wrap:\s*wrap/s);
    assert.match(css, /\.book-main\s*\{[^}]*overflow:\s*hidden/s);
    assert.match(css, /\.book-main-scroll\s*\{[^}]*overflow-y:\s*auto/s);
});

test('ViccsAvatarHole hides framing pills in portrait-only mode and does not capture clicks on toolbar buttons', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const sent = [];
    const makeEl = (tag) => ({
        tagName: tag.toUpperCase(),
        children: [],
        listeners: {},
        style: { setProperty: () => {} },
        attrs: {},
        classList: { add: () => {}, remove: () => {} },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k]; },
        addEventListener(ev, fn) { this.listeners[ev] = fn; },
        removeEventListener: () => {},
        setPointerCapture() { throw new Error('must not capture toolbar button click'); },
        append(...args) { this.children.push(...args); },
        appendChild(a) { this.children.push(a); },
        replaceChildren(...args) { this.children = [...args]; },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 280, height: 240 }),
    });

    const windowObj = {
        callEvent: (ev, raw) => sent.push({ ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: () => {},
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false }),
    };

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout,
        clearTimeout,
        document: {
            head: makeEl('head'),
            getElementById: () => null,
            createElement: makeEl,
        },
        window: windowObj,
    };
    windowObj.window = windowObj;

    const code = fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/ui/avatar-hole.js' });

    const host = makeEl('div');
    const ctrl = windowObj.ViccsAvatarHole.attach(host, { owner: 'book', framing: 'head', allowFramingToggle: false });
    const toolbar = ctrl.stage.children.find((c) => c.className === 'viccs-avatar-toolbar');
    assert.equal(toolbar.children.length, 1);

    ctrl.stage.listeners.pointerdown({
        button: 0,
        clientX: 10,
        pointerId: 1,
        target: { closest: (sel) => (sel.includes('.viccs-avatar-toolbar') ? toolbar : null) },
    });
});

test('ViccsAvatarHole supports allowStageOverflow pane mask and anchorZoom portrait scaling', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const sent = [];
    const props = new Map();
    const makeEl = (tag) => ({
        tagName: tag.toUpperCase(),
        children: [],
        style: { setProperty: (k, v) => props.set(k, v) },
        attrs: {},
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k]; },
        addEventListener: () => {},
        removeEventListener: () => {},
        append(...args) { this.children.push(...args); },
        appendChild(a) { this.children.push(a); },
        replaceChildren(...args) { this.children = [...args]; },
        getBoundingClientRect: () => ({ left: 100, top: 180, width: 280, height: 220 }),
    });

    const windowObj = {
        callEvent: (ev, raw) => sent.push({ ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: () => {},
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false }),
    };

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout,
        clearTimeout,
        document: {
            head: makeEl('head'),
            getElementById: () => null,
            createElement: makeEl,
        },
        window: windowObj,
    };
    windowObj.window = windowObj;

    const code = fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/ui/avatar-hole.js' });

    const host = makeEl('div');
    const ctrl = windowObj.ViccsAvatarHole.attach(host, {
        owner: 'book',
        framing: 'head',
        allowStageOverflow: true,
        holeInset: { top: 32, right: 14, bottom: 38, left: 14 },
        anchorZoom: { topRatio: 0.22, bottomRatio: 0.08 },
    });

    assert.equal(ctrl.stage.className, 'viccs-avatar-stage is-pane-masked');
    assert.equal(props.get('--hole-top'), '32px');
    ctrl.open({ house: 'ravenclaw', settleMs: 10 });
    ctrl.syncBounds();

    const bounds = sent.find((item) => item.ev === 'avatar:bounds');
    assert.ok(bounds);
    assert.equal(bounds.payload.y, 132);
    assert.equal(bounds.payload.h, 286);
    ctrl.hide();
});

test('Book Index layout dedicates full-height avatar column and keeps AvatarPreview near camera without dual gradient fog drift', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const html = fs.readFileSync(path.join(__dirname, '../ui/book/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, '../ui/book/styles.css'), 'utf8');
    const clientJs = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    assert.match(html, /class="book-avatar-col"/);
    assert.match(html, /class="book-right-col"/);
    assert.match(css, /\.book-avatar-col\s*\{[^}]*height:\s*100%/s);
    assert.match(css, /\.identity-summary\s*\{[^}]*display:\s*flex/s);
    assert.match(clientJs, /world:\s*\{\s*scale:\s*0\.22/);
    assert.doesNotMatch(clientJs, /gradient:\s*safeAvatarHexColor/);
});

test('HUD config policy, compass bearing, 5-slot spells HUD and reduceMotion accessibility options work correctly', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { buildHudConfigPayload, computeCompassBearingDeg } = require('../server/service');

    const hudCfg = buildHudConfigPayload({
        featureToggles: { enabled: true, hudEnabled: true, hideNativeHudGroups: true, reduceMotion: true },
        hud: { pollIntervalMs: 600, minimapPollMs: 2500, nativeGroupsToHide: ['minimap', 'SpellHud', 'minimap'] },
    });
    assert.equal(hudCfg.hideNativeHudGroups, true);
    assert.equal(hudCfg.reduceMotion, true);
    assert.deepEqual(hudCfg.nativeGroupsToHide, ['minimap', 'SpellHud']);

    assert.equal(computeCompassBearingDeg({ x: 0, y: 0 }, { x: 100, y: 0 }), 0);
    assert.equal(computeCompassBearingDeg({ x: 0, y: 0 }, { x: 0, y: 100 }), 90);

    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const invApp = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');

    assert.match(hudHtml, /id="hud-compass-wrap"/);
    assert.match(hudHtml, /id="hud-minimap"/);
    assert.match(hudHtml, /id="hud-mana-fill"/);
    assert.match(hudHtml, /id="hud-hunger-fill"/);
    assert.match(hudHtml, /id="hud-thirst-fill"/);
    assert.match(hudHtml, /id="hud-spells-bar"/);
    assert.match(hudHtml, /id="hud-quest-card"/);
    assert.match(hudCss, /\.reduce-motion/);
    assert.match(hudCss, /prefers-reduced-motion:\s*reduce/);
    assert.match(hudApp, /reduce-motion/);
    assert.match(invApp, /portkey_hogsmeade/);

    const defaultCfg = require('../config/default.json');
    const uiClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.deepEqual(defaultCfg.hud.nativeGroupsToHide, ['*']);
    assert.match(uiClient, /Hud\.groups\(\)/);
    assert.match(uiClient, /Camera\.capture\(\)/);
    assert.match(uiClient, /rotation\?\.yaw/);
    assert.match(uiClient, /LocalPlayer\.getPosition/);
    assert.match(uiClient, /Events\.on\('mapCaptured'/);

    assert.match(hudHtml, /id="hud-compass-ribbon"/);
    assert.match(hudHtml, /id="hud-minimap-radar"/);
    assert.match(hudCss, /\.hud-quest-card[\s\S]*?right:\s*24px/);
    assert.match(hudApp, /PX_PER_DEG/);
    assert.doesNotMatch(hudApp, /\/termos/i);

    for (const sealFile of ['hogwarts-crest.png', 'ministry-of-magic-seal.png', 'accio-roleplay-identidade.svg']) {
        assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/seals', sealFile)), `Missing seal ${sealFile}`);
    }
});

test('Native Map (M) stays enabled while ESC Book hides native HUD and handles afterClose actions', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const uiClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const uiServer = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const bookHtml = fs.readFileSync(path.join(__dirname, '../ui/book/index.html'), 'utf8');
    const bookJs = fs.readFileSync(path.join(__dirname, '../ui/book/app.js'), 'utf8');
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');

    assert.match(uiClient, /setMenuPageEnabled\('map',\s*true\)/);
    assert.match(uiClient, /DISABLED_NATIVE_MENU_PAGES/);
    assert.match(uiClient, /isNativeMapOpen/);
    assert.match(uiClient, /setKeySwallowed\('escape'/);
    assert.match(uiClient, /syncNativeHudPolicy\(keepNativeHidden\)/);
    assert.match(uiServer, /typeof outcome\.afterClose === 'function'/);
    assert.match(bookHtml, /id="page-clauses"/);
    assert.match(bookJs, /page\.statusText \?\? page\.body/);
    assert.match(hudHtml, />M<\/kbd>\s*Mapa/);

    const hmpInvClient = fs.readFileSync(path.join(__dirname, '../../hmp-inventory/dist/client.js'), 'utf8');
    const hmpInvServer = fs.readFileSync(path.join(__dirname, '../../hmp-inventory/dist/server.js'), 'utf8');
    const hmpInvHtml = fs.readFileSync(path.join(__dirname, '../../hmp-inventory/dist/index.html'), 'utf8');
    const viccsInvApp = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');
    assert.match(hmpInvClient, /key:\s*"i"/);
    assert.match(hmpInvClient, /hmp-inventory:openRequest/);
    assert.match(hmpInvServer, /onClient\("hmp-inventory:openRequest"/);
    assert.match(hmpInvServer, /raw && typeof raw === "object"/);
    assert.match(hmpInvHtml, /button:not\(\.use\):hover/);
    assert.match(viccsInvApp, /k === 'i'/);
});

test('1.62.1.0.0.5f Magic Eye uses hold-ALT, subtle eye glyph HUD, nearby points and keeps player HUD visible', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const uiConfig = require('../config/default.json');
    const uiOverrideExample = require('../../../data/viccs-ui.example.json');
    const uiOverrideLive = require('../../../data/viccs-ui.json');
    assert.equal(uiConfig.eye.mode, 'hold');
    assert.equal(uiOverrideExample.eye.mode, 'hold');
    assert.equal(uiOverrideLive.eye.mode, 'hold');

    const eyeHtml = fs.readFileSync(path.join(__dirname, '../ui/eye/index.html'), 'utf8');
    const eyeCss = fs.readFileSync(path.join(__dirname, '../ui/eye/styles.css'), 'utf8');
    const eyeJs = fs.readFileSync(path.join(__dirname, '../ui/eye/app.js'), 'utf8');
    assert.match(eyeHtml, /class="eye-focal-glyph"/);
    assert.match(eyeHtml, /id="eye-nearby"/);
    assert.doesNotMatch(eyeHtml, /Mire em um alvo do mundo/);
    assert.match(eyeCss, /\.nearby-glint/);
    assert.match(eyeJs, /renderNearbyPoints/);

    const projection = selectMagicEyeTarget({
        camera: { position: { x: 0, y: 0, z: 100 }, rotation: { pitch: 0, yaw: 0, roll: 0 } },
        playerPos: { x: 0, y: 0, z: 100 },
        maxRadiusCm: 1800,
        hasCharacter: true,
        candidates: [
            { id: 'front.center', label: 'Alvo Centro', position: { x: 400, y: 0, z: 100 } },
            { id: 'front.side', label: 'Loja Lateral', position: { x: 450, y: 180, z: 100 } },
        ],
    });
    assert.equal(projection.target.id, 'front.center');
    assert.equal(projection.nearbyPoints.length, 1);
    assert.equal(projection.nearbyPoints[0].id, 'front.side');
    assert.ok(projection.nearbyPoints[0].xPct > 50);

    const registeredShortcuts = [];
    const emittedWeb = [];
    const shownViews = [];
    const hiddenViews = [];
    const viewHandlers = new Map();
    const viewIdsByUrl = new Map();
    const clientEvents = new Map();
    let nextViewId = 1;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
                input: {
                    shortcuts: {
                        register: (spec) => {
                            registeredShortcuts.push(spec);
                            return () => {};
                        },
                    },
                    controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                },
                ui: { notify: () => {} },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: {
            createView: (url) => {
                const id = nextViewId++;
                viewIdsByUrl.set(url, id);
                return id;
            },
            on: (viewId, ev, fn) => viewHandlers.set(`${viewId}:${ev}`, fn),
            emit: (viewId, ev, payload) => emittedWeb.push({ viewId, ev, payload }),
            showView: (viewId) => shownViews.push(viewId),
            hideView: (viewId) => hiddenViews.push(viewId),
            focusView: () => {},
            destroyView: () => {},
        },
        Game: { setPauseMenuEnabled: () => {}, areControlsLocked: () => false },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => {}, showGroup: () => {} },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 100 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 100 }) },
        World: { lineTrace: () => null },
    };

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });

    clientEvents.get('worldReady')?.();
    const eyeViewId = viewIdsByUrl.get('fw://resources/viccs-ui/ui/eye/index.html');
    assert.ok(eyeViewId);
    viewHandlers.get(`${eyeViewId}:ready`)?.();

    clientEvents.get('viccs:ui:hud:meta')(JSON.stringify({ hasCharacter: true, name: 'Teste', house: 'gryffindor' }));
    const hudViewId = viewIdsByUrl.get('fw://resources/viccs-ui/ui/hud/index.html');
    assert.ok(hudViewId);
    viewHandlers.get(`${hudViewId}:ready`)?.();

    const altBinding = registeredShortcuts.find((s) => s.id === 'magic-eye');
    altBinding.handler('alt', 'down');
    assert.ok(shownViews.includes(eyeViewId));
    assert.ok(emittedWeb.some((e) => e.viewId === eyeViewId && e.ev === 'viccs:ui:eye:open'));
    assert.ok(emittedWeb.some((e) => e.viewId === hudViewId && e.ev === 'viccs:ui:hud:update'));
    assert.equal(emittedWeb.some((e) => e.ev === 'viccs:ui:hud:hide'), false);

    altBinding.handler('alt', 'up');
    assert.ok(hiddenViews.includes(eyeViewId));
    assert.ok(emittedWeb.some((e) => e.viewId === eyeViewId && e.ev === 'viccs:ui:eye:close'));
    assert.equal(emittedWeb.some((e) => e.ev === 'viccs:ui:hud:hide'), false);
});

test('1.62.1.0.0.5g HUD uses SVG icons (no VID/MAN/FOM/SED text), HL assets, accurate minimap diamond, M map unlock, no duplicate prompt, and ALT+F trigger', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');

    for (const badText of ['>VID<', '>MAN<', '>FOM<', '>SED<']) {
        assert.equal(hudHtml.includes(badText), false, `HUD still contains legacy label ${badText}`);
    }
    for (const iconName of ['vital-health.svg', 'vital-mana.svg', 'vital-hunger.svg', 'vital-thirst.svg']) {
        assert.match(hudHtml, new RegExp(iconName));
        assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/hud', iconName)), `Missing ${iconName}`);
    }
    assert.match(hudHtml, /hl\/icons\/main-quest\.png/);
    assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/hl/icons/main-quest.png')));
    assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/hl/spells/lumos.png')));
    assert.match(hudCss, /\.hud-minimap-target[\s\S]*?transform:\s*rotate\(45deg\)/);
    assert.match(hudApp, /dy \/ halfSpan/);
    assert.match(hudApp, /-dx \/ halfSpan/);

    // Verificar hmp-interact sem prompt duplicado quando standalonePrompt = false
    const interactCfg = require('../../../data/hmp-interact.json');
    assert.equal(interactCfg.standalonePrompt, false);
    const interactClientSrc = fs.readFileSync(path.join(__dirname, '../../hmp-interact/dist/client.js'), 'utf8');
    let promptShown = 0;
    const interactEvents = new Map();
    const interactSandbox = {
        console,
        Map,
        Date,
        Math,
        JSON,
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
                input: { shortcuts: { register: () => () => {} } },
            }),
        },
        Exports: { register: () => {} },
        Events: {
            on: (ev, fn) => interactEvents.set(ev, fn),
            emitServer: () => {},
        },
        Hud: { showPrompt: () => { promptShown += 1; }, hidePrompt: () => {} },
        LocalPlayer: { getPosition: () => ({ x: 4180, y: 3875, z: 217 }) },
        Game: { areControlsLocked: () => false },
    };
    vm.runInNewContext(interactClientSrc, interactSandbox, { filename: 'hmp-interact/dist/client.js' });
    interactEvents.get('hmp-interact:snapshot')?.(JSON.stringify({
        revision: 1,
        standalonePrompt: false,
        interactions: [
            { id: 'shop:potages_diagon', label: 'Caldeirões', position: { x: 4181, y: 3876, z: 217 }, radius: 240, promptDistance: 240 },
        ],
    }));
    assert.equal(promptShown, 0);

    // Simular ALT+F (via Key.isDown polling) e desbloqueio/abertura do Mapa M em viccs-ui/client/main.js
    const registeredShortcuts = [];
    const clientEvents = new Map();
    const serverEmits = [];
    const localEmits = [];
    const swallowed = [];
    const tabToggles = [];
    const hotkeys = [];
    const intervals = [];
    const pressedKeys = new Set();
    let nextTimerId = 1;

    const uiSandbox = {
        console,
        Date,
        Math,
        JSON,
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => {},
        setInterval: (fn, ms) => {
            const id = nextTimerId++;
            intervals.push({ id, fn, ms });
            return id;
        },
        clearInterval: (id) => {
            const idx = intervals.findIndex((i) => i.id === id);
            if (idx >= 0) intervals.splice(idx, 1);
        },
        Imports: {
            get: (name) => {
                if (name === 'hmp-interact') return { setStandalonePrompt: () => {} };
                return {
                    input: {
                        shortcuts: {
                            register: (spec) => {
                                registeredShortcuts.push(spec);
                                return () => {};
                            },
                        },
                        controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                    },
                    ui: { notify: () => {} },
                };
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: (ev, payload) => localEmits.push({ ev, payload }),
            emitServer: (ev, payload) => serverEmits.push({ ev, payload }),
        },
        Web: {
            createView: (url) => (url.includes('eye') ? 10 : 11),
            on: (id, ev, fn) => { if (ev === 'ready') fn(); },
            emit: () => {},
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Key: {
            isDown: (k) => pressedKeys.has(String(k).toLowerCase()),
        },
        Game: {
            setPauseMenuEnabled: () => {},
            setMenuPageEnabled: () => {},
            setKeySwallowed: (k, s) => swallowed.push({ k, s }),
            menuPageState: () => ({ open: false, hidden: ['map'] }),
            _menuTabToggle: (page, show) => tabToggles.push({ page, show }),
            _menuPageHotkey: (page) => hotkeys.push(page),
            areControlsLocked: () => false,
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => {}, showGroup: () => {} },
        Camera: { capture: () => ({ position: { x: 4100, y: 3876, z: 260 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 4100, y: 3876, z: 217 }) },
        World: { lineTrace: () => null },
    };

    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, uiSandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('worldReady')?.();

    // Testar M -> desbloqueia hidden 'map' e dispara hotkey nativo
    const mapBinding = registeredShortcuts.find((s) => s.id === 'native-world-map-open');
    assert.ok(mapBinding);
    mapBinding.handler('m', 'down');
    assert.ok(tabToggles.some((t) => t.page === 'map' && t.show === true));
    assert.ok(hotkeys.includes('map'));

    // Testar ALT+F -> Key.isDown('f') detectado durante hold de ALT
    pressedKeys.add('alt');
    const altBinding = registeredShortcuts.find((s) => s.id === 'magic-eye');
    altBinding.handler('alt', 'down');
    clientEvents.get('viccs:ui:eye:update')?.(JSON.stringify({
        target: { id: 'shop:potages_diagon', kind: 'world', providerId: null, state: 'available', label: 'Caldeirões' },
    }));
    pressedKeys.add('f');
    for (const timer of [...intervals]) {
        if (timer.ms <= 50) timer.fn();
    }
    const triggerEmit = serverEmits.find((e) => e.ev === 'viccs:ui:eye:trigger');
    assert.ok(triggerEmit, 'ALT+F should emit viccs:ui:eye:trigger via physical Key.isDown poll');
    assert.equal(JSON.parse(triggerEmit.payload).id, 'shop:potages_diagon');
    assert.ok(swallowed.some((entry) => entry.k === 'f' && entry.s === true));
});

test('1.62.1.0.0.5h Native Map (M) checks _menuPagesState/_mapState, frees ESC, blocks Book during transition, and ships generated HL item icons', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const questCfg = require('../../viccs-quests/config/default.json');
    const needsCfg = require('../../viccs-needs/config/default.json');
    const expectedIcons = [
        'spellbook-y1.png',
        'portkey-hogsmeade.png',
        'pumpkin-juice.png',
        'cornish-pasty.png',
        'cauldron-cake.png',
        'spring-water-flask.png',
    ];
    for (const fn of expectedIcons) {
        assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/hl/items', fn)), `Missing HL item icon ${fn}`);
    }
    assert.match(questCfg.items.portkeyHogsmeade.icon, /hl\/items\/portkey-hogsmeade\.png$/);
    assert.match(questCfg.items.materials.find((m) => m.item === 'diagon_spellbook_y1').icon, /hl\/items\/spellbook-y1\.png$/);
    for (const item of needsCfg.consumables) {
        assert.match(item.icon, /\/ui\/assets\/hl\/items\/.+\.png$/, `Expected HL PNG icon for ${item.name}`);
    }

    const registeredShortcuts = [];
    const clientEvents = new Map();
    const swallowed = [];
    const hiddenViews = [];
    const shownViews = [];
    const openMapCalls = [];
    const closeMapCalls = [];
    const intervals = [];
    let nextTimerId = 1;
    let mapStateObj = { mapActive: false, uiShown: false, inMenuTransition: false, fieldGuideTransition: false, possessedIsMapPawn: false };
    let pagesStateObj = { open: false, uiShown: false, inMenuTransition: false, fieldGuideTransition: false, activeMenu: '', tabIndex: null, hidden: ['map'] };

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => {},
        setInterval: (fn, ms) => {
            const id = nextTimerId++;
            intervals.push({ id, fn, ms });
            return id;
        },
        clearInterval: (id) => {
            const idx = intervals.findIndex((i) => i.id === id);
            if (idx >= 0) intervals.splice(idx, 1);
        },
        Imports: {
            get: (name) => {
                if (name === 'hmp-interact') return { setStandalonePrompt: () => {} };
                return {
                    input: {
                        shortcuts: {
                            register: (spec) => {
                                registeredShortcuts.push(spec);
                                return () => {};
                            },
                        },
                        controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                    },
                    ui: { notify: () => {} },
                };
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: {
            createView: () => 21,
            on: (_id, ev, fn) => { if (ev === 'ready') fn(); },
            emit: () => {},
            showView: (id) => shownViews.push(id),
            hideView: (id) => hiddenViews.push(id),
            focusView: () => {},
            destroyView: () => {},
        },
        Game: {
            setPauseMenuEnabled: () => {},
            setMenuPageEnabled: () => {},
            setKeySwallowed: (k, s) => swallowed.push({ k, s }),
            _menuPagesState: () => pagesStateObj,
            _mapState: () => mapStateObj,
            _menuTabToggle: () => {},
            _openMap: () => {
                openMapCalls.push(true);
                pagesStateObj = { ...pagesStateObj, open: true, uiShown: true, activeMenu: 'FieldGuide' };
                mapStateObj = { ...mapStateObj, mapActive: true, possessedIsMapPawn: true };
            },
            _closeMap: () => {
                closeMapCalls.push(true);
                pagesStateObj = { ...pagesStateObj, open: false, uiShown: false, activeMenu: '' };
                mapStateObj = { ...mapStateObj, mapActive: false, possessedIsMapPawn: false };
            },
            areControlsLocked: () => false,
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => {}, showGroup: () => {} },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
        World: { lineTrace: () => null },
    };

    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, sandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('worldReady')?.();
    clientEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({ hasCharacter: true, name: 'Teste', house: 'gryffindor' }));

    const escBookBinding = registeredShortcuts.find((s) => s.id === 'player-book-open');
    const mapBinding = registeredShortcuts.find((s) => s.id === 'native-world-map-open');
    assert.ok(escBookBinding);
    assert.ok(mapBinding);

    // Pressionar M abre via _openMap, libera ESC para o jogo e impede Book durante transicao/mapa
    mapBinding.handler('m', 'down');
    assert.equal(openMapCalls.length, 1);
    assert.equal(swallowed[swallowed.length - 1].s, false);
    assert.equal(escBookBinding.when(), false);

    // Enquanto o Field Guide estiver em transicao, ESC continua bloqueado para Book
    pagesStateObj = { ...pagesStateObj, open: false, uiShown: true, inMenuTransition: true };
    mapStateObj = { ...mapStateObj, mapActive: false };
    assert.equal(escBookBinding.when(), false);
    for (const timer of [...intervals]) {
        if (timer.ms <= 60) timer.fn();
    }
    assert.equal(swallowed[swallowed.length - 1].s, false);
});

test('1.62.1.0.0.5i Item HL icons, HUD action icons, brighter minimap, Map M HUD hiding, HUD layout DB slots and hmp-spawn last logout auto-spawn work', async () => {
    const vm = require('vm');
    const fs = require('fs');
    const path = require('path');
    const {
        buildPlayerBookPayload,
        normalizeHudLayout,
        normalizeHudSlotName,
    } = require('../server/service');
    const { createDatabase } = require('../server/database');

    // 1. Verificar os 5 novos icones PNG no estilo HL e 0 .svg restantes em inventory/app.js + hmp-inventory
    const hlItemsDir = path.join(__dirname, '../ui/assets/hl/items');
    for (const file of ['pewter-cauldron.png', 'apprentice-wand.png', 'school-robe.png', 'galleons.png', 'item-generic.png']) {
        assert.ok(fs.existsSync(path.join(hlItemsDir, file)), `Icone HL esperado em falta: ${file}`);
    }
    const invAppSrc = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');
    assert.equal(invAppSrc.includes('.svg'), false);
    const hmpInvSrc = fs.readFileSync(path.join(__dirname, '../../hmp-inventory/dist/server.js'), 'utf8');
    assert.ok(hmpInvSrc.includes('galleons.png'));
    assert.ok(hmpInvSrc.includes('item-generic.png'));

    // 2. Verificar icones de acao/status na HUD e filtro mais claro no minimapa
    const hudAssetsDir = path.join(__dirname, '../ui/assets/hud');
    for (const svg of ['action-wand.svg', 'action-galleons.svg', 'action-map.svg', 'action-spells.svg', 'action-eye.svg', 'action-book.svg', 'action-bag.svg', 'action-native.svg']) {
        assert.ok(fs.existsSync(path.join(hudAssetsDir, svg)), `Icone HUD esperado em falta: ${svg}`);
    }
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    assert.ok(hudHtml.includes('action-map.svg'));
    assert.ok(hudHtml.includes('action-spells.svg'));
    assert.ok(hudHtml.includes('hud-editor-bar'));

    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    assert.match(hudCss, /brightness\(1\.4[0-9]\)/);

    // 3. Verificar persistencia em DB (e fallback) de slots de HUD personalizada e aba Sistema no Livro
    const db = createDatabase({ mysql: null });
    await db.init();
    const saved = await db.saveLayoutSlot(42, {
        slotIndex: 2,
        slotName: 'Combate RP',
        layout: normalizeHudLayout({ compass: { leftPct: 31.5, topPct: 2.25 }, vitals: { leftPct: 4, topPct: 72 } }),
        activate: true,
    });
    assert.equal(saved.slotIndex, 2);
    assert.equal(saved.slotName, 'Combate RP');
    assert.equal(saved.isActive, true);
    assert.equal(saved.layout.compass.leftPct, 31.5);

    await db.renameLayoutSlot(42, 2, normalizeHudSlotName('Modo Streamer', 2));
    const activeAfterRename = await db.getActiveLayout(42);
    assert.equal(activeAfterRename.slotName, 'Modo Streamer');

    const bookPayload = buildPlayerBookPayload({
        snapshot: { character: { id: 42, name: 'Alder', house: 'ravenclaw' }, onboarding: { hasCharacter: true } },
        hudLayouts: await db.listLayouts(42),
        activeHudSlotIndex: 2,
    });
    const sysPage = bookPayload.pages.find((p) => p.id === 'system');
    assert.ok(sysPage);
    assert.equal(sysPage.hudLayouts.activeSlotIndex, 2);
    assert.ok(sysPage.actions.some((a) => a.action === 'open-hud-editor'));

    await db.activateLayoutSlot(42, 0);
    assert.equal(await db.getActiveLayout(42), null);

    // 4. Map M oculta HUD inclusive durante standInHeld / possessedIsBody: false e volta ao fechar
    const clientEvents = new Map();
    const intervals = [];
    const shownViews = [];
    const hiddenViews = [];
    let nextTimerId = 1;
    let mapStateObj = { uiManager: true, mapActive: false, uiShown: false, inMenuTransition: false, fieldGuideTransition: false, possessedIsMapPawn: false, possessedIsBody: true, standInHeld: false, activeMenu: 'none' };
    let pagesStateObj = { uiManager: true, open: false, uiShown: false, inMenuTransition: false, fieldGuideTransition: false, pauseLock: false, tabIndex: null, activeMenu: 'none', hidden: [] };

    const uiSandbox = {
        console, Date, Math, JSON,
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => {},
        setInterval: (fn, ms) => { const id = nextTimerId++; intervals.push({ id, fn, ms }); return id; },
        clearInterval: (id) => { const idx = intervals.findIndex((i) => i.id === id); if (idx >= 0) intervals.splice(idx, 1); },
        Imports: {
            get: (name) => name === 'hmp-interact'
                ? { setStandalonePrompt: () => {} }
                : { input: { shortcuts: { register: () => () => {} }, controls: { held: () => false, acquire: () => ({ release: () => {} }) } }, ui: { notify: () => {} } },
        },
        Events: { on: (ev, fn) => clientEvents.set(ev, fn), emit: () => {}, emitServer: () => {} },
        Web: {
            createView: (url) => (url.includes('hud') ? 40 : 21),
            on: (_id, ev, fn) => { if (ev === 'ready') fn(); },
            emit: () => {},
            showView: (id) => shownViews.push(id),
            hideView: (id) => hiddenViews.push(id),
            focusView: () => {},
            destroyView: () => {},
        },
        Input: { showCursor: () => {} },
        Game: {
            setPauseMenuEnabled: () => {},
            setMenuPageEnabled: () => {},
            setKeySwallowed: () => {},
            _menuPagesState: () => pagesStateObj,
            _mapState: () => mapStateObj,
            _menuTabToggle: () => {},
            _openMap: () => {},
            _closeMap: () => {},
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => {}, showGroup: () => {} },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
        World: { lineTrace: () => null },
    };
    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, uiSandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('worldReady')?.();
    clientEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({ hasCharacter: true, name: 'Teste', house: 'gryffindor' }));
    assert.ok(shownViews.includes(40));

    // Simular MapPawn segurando o corpo (Mapa aberto): HUD deve ocultar
    mapStateObj = { ...mapStateObj, possessedIsBody: false, standInHeld: true };
    const hudPoll = intervals.find((t) => t.ms >= 120);
    hudPoll?.fn();
    assert.ok(hiddenViews.includes(40));

    // Ao fechar mapa, HUD volta a exibir
    const shownBeforeClose = shownViews.filter((id) => id === 40).length;
    mapStateObj = { ...mapStateObj, possessedIsBody: true, standInHeld: false };
    hudPoll?.fn();
    const shownAfterClose = shownViews.filter((id) => id === 40).length;
    assert.ok(shownAfterClose > shownBeforeClose);

    // 5. hmp-spawn deve viajar para ultima localizacao cross-map no reingresso sem abrir seletor
    const spawnCode = fs.readFileSync(path.join(__dirname, '../../hmp-spawn/dist/server.js'), 'utf8');
    const spawnEvents = new Map();
    const emittedClient = [];
    const travels = [];
    const metadataStore = new Map();
    metadataStore.set('7:hmp-spawn:last-location', {
        x: 389400, y: -512600, z: -83230, yaw: -159.4, areaId: 'Overland', map: '/Game/Levels/Overland/Overland',
    });

    const spawnSandbox = {
        console,
        Date,
        Math,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Symbol,
        Error,
        TypeError,
        Map,
        Set,
        Promise,
        require: (mod) => (mod === 'fs' ? fs : mod === 'path' ? path : {}),
        process: { env: {}, cwd: () => path.join(__dirname, '../../..') },
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        config: { load: () => ({ showSelector: false, allowLastLocation: true, saveLastLocation: true, defaultLocation: 'london_diagon', teleportTimeoutMs: 120000, autoSaveMs: 10000, respawnAtSpawn: false, locations: [{ key: 'london_diagon', label: 'Londres', areaId: 'Sil_LondonDungeon_DungeonMap', x: 305.65, y: -1162.27, z: 308.65, snapToGround: true }] }) },
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-core') {
                    return {
                        sessions: { get: (p) => ({ player: p }) },
                        characters: { active: () => ({ id: 7, name: 'Pioneiro' }) },
                        metadata: {
                            getCharacter: async (cid, k) => metadataStore.get(`${cid}:${k}`) || null,
                            setCharacter: async (cid, k, v) => metadataStore.set(`${cid}:${k}`, v),
                        },
                    };
                }
                return {};
            },
        },
        Exports: { register: () => {} },
        Events: {
            on: (ev, fn) => spawnEvents.set(ev, fn),
            onClient: () => {},
            emit: async () => {},
        },
        PlayerManager: { getAll: () => [] },
        World: undefined,
    };
    vm.runInNewContext(spawnCode, spawnSandbox, { filename: 'hmp-spawn/dist/server.js' });

    const playerObj = {
        id: 1,
        location: () => ({ areaId: 'Sil_LondonDungeon_DungeonMap', regionId: 'Hogwarts', x: 305, y: -1162, z: 308 }),
        position: { x: 305, y: -1162, z: 308 },
        emit: (ev, raw) => emittedClient.push({ ev, raw }),
        travelToMap: (mapPath, opts) => travels.push({ mapPath, opts }),
        teleport: () => 1,
    };
    await spawnEvents.get('loadingFinished')?.(playerObj);
    await spawnEvents.get('hmp:character:selected')?.({ session: { player: playerObj }, character: { id: 7, name: 'Pioneiro' } });
    assert.equal(travels.length, 1);
    assert.equal(travels[0].mapPath, '/Game/Levels/Overland/Overland');
    assert.equal(travels[0].opts.position.x, 389400);
    assert.equal(emittedClient.some((e) => e.ev === 'hmp-spawn:open'), false);
    assert.ok(emittedClient.some((e) => e.ev === 'hmp-spawn:transition'));

    // Desconexao salva a posicao exata imediatamente
    playerObj.location = () => ({ areaId: 'Overland', regionId: 'Hogsmeade', x: 391111, y: -514222, z: -83100, yaw: 45 });
    await spawnEvents.get('playerMapTravelComplete')?.(playerObj, 0);
    await spawnEvents.get('playerDisconnect')?.(playerObj);
    const savedDisconnectLoc = metadataStore.get('7:hmp-spawn:last-location');
    assert.equal(savedDisconnectLoc.x, 391111);
    assert.equal(savedDisconnectLoc.y, -514222);
    assert.equal(savedDisconnectLoc.areaId, 'Overland');
});

test('1.62.1.0.0.5j notificacoes sutis fora da HUD, SFX por tipo e config central', () => {
    const vm = require('vm');
    const fs = require('fs');
    const path = require('path');

    const rootDir = path.resolve(__dirname, '../../..');
    const cfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/viccs-notifications.json'), 'utf8'));
    const exampleCfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/viccs-notifications.example.json'), 'utf8'));
    assert.deepEqual(cfg.notifications, exampleCfg.notifications);
    assert.deepEqual(cfg.questsAudio, exampleCfg.questsAudio);
    assert.deepEqual(cfg.questsVfx, exampleCfg.questsVfx);
    assert.equal(cfg.notifications.position, 'top-left');
    assert.equal(cfg.notifications.compact, true);
    assert.equal(cfg.notifications.sounds.enabled, true);
    assert.equal(cfg.notifications.sounds.success.wwise, 'Nurturing_Brewing_CompleteBrewing_Play');
    assert.equal(cfg.notifications.sounds.warning.wwise, 'UI_Vendor_Not_Enough_Money');

    // Servidor envia viccs-notifications.json ao conectar/carregar personagem
    const serverEvents = new Map();
    const clientHandlers = new Map();
    const srvSandbox = {
        console,
        Date,
        Math,
        JSON,
        process: { cwd: () => rootDir },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => {}, warn: () => {}, debug: () => {} }) },
                config: { load: (rel) => JSON.parse(fs.readFileSync(path.join(rootDir, rel), 'utf8')) },
            }),
        },
        Exports: { register: () => {} },
        Events: {
            on: (ev, fn) => serverEvents.set(ev, fn),
            onClient: (ev, fn) => clientHandlers.set(ev, fn),
        },
    };
    const hmpUiServerSrc = fs.readFileSync(path.join(rootDir, 'resources/hmp-ui/dist/server.js'), 'utf8');
    vm.runInNewContext(hmpUiServerSrc, srvSandbox, { filename: 'hmp-ui/dist/server.js' });

    const pushedConfigs = [];
    const mockPlayer = { emit: (ev, payload) => pushedConfigs.push({ ev, payload: JSON.parse(payload) }) };
    serverEvents.get('playerConnect')?.(mockPlayer);
    clientHandlers.get('hmp-ui:config:request')?.(mockPlayer);
    assert.equal(pushedConfigs.length, 2);
    assert.equal(pushedConfigs[0].ev, 'hmp-ui:config');
    assert.equal(pushedConfigs[0].payload.position, 'top-left');

    // Cliente aplica config, toca SFX nativo por tom e suprime duplicatas imediatas
    const cliEvents = new Map();
    const webHandlers = new Map();
    const webEmits = [];
    const sfxPlayed = [];
    let nowMs = 10000;
    class FakeDate extends Date {
        static now() { return nowMs; }
    }
    const cliSandbox = {
        console,
        Date: FakeDate,
        Math,
        JSON,
        Number,
        Map,
        Set,
        setTimeout,
        clearTimeout,
        Imports: {
            get: () => ({
                input: {
                    controls: { acquire: () => ({ release: () => {} }) },
                },
            }),
        },
        Exports: { register: () => {} },
        Events: {
            on: (ev, fn) => cliEvents.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: {
            createView: () => 55,
            on: (id, ev, fn) => webHandlers.set(`${id}:${ev}`, fn),
            emit: (id, ev, data) => webEmits.push({ id, ev, data }),
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Audio: {
            playSound: (ev) => {
                sfxPlayed.push(ev);
                return sfxPlayed.length;
            },
        },
        Game: { notify: () => {} },
    };
    const hmpUiClientSrc = fs.readFileSync(path.join(rootDir, 'resources/hmp-ui/dist/client.js'), 'utf8');
    vm.runInNewContext(hmpUiClientSrc, cliSandbox, { filename: 'hmp-ui/dist/client.js' });

    cliEvents.get('hmp-ui:config')?.(JSON.stringify(cfg.notifications));
    cliEvents.get('hmp-ui:notify')?.(JSON.stringify({ title: 'Bolsa recebida', description: '+35 Galeoes', tone: 'success' }));
    // Dispara pronto depois ou antes: ao chamar ready ele drena fila
    webHandlers.get('55:ready')?.();
    // Mensagem duplicada imediata deve ser suprimida pela janela suppressDuplicateMs
    cliEvents.get('hmp-ui:notify')?.(JSON.stringify({ title: 'Bolsa recebida', description: '+35 Galeoes', tone: 'success' }));

    const notifyEmits = webEmits.filter((e) => e.ev === 'notify');
    assert.equal(notifyEmits.length, 1);
    assert.equal(notifyEmits[0].data.playWebFallback, false);
    assert.ok(sfxPlayed.includes('Nurturing_Brewing_CompleteBrewing_Play'));

    nowMs += 3000;
    cliEvents.get('hmp-ui:notify')?.(JSON.stringify({ title: 'Saldo insuficiente', description: 'Você precisa de mais Galeões.', tone: 'warning' }));
    assert.ok(sfxPlayed.includes('UI_Vendor_Not_Enough_Money'));

    const indexHtml = fs.readFileSync(path.join(rootDir, 'resources/hmp-ui/dist/index.html'), 'utf8');
    assert.ok(indexHtml.includes('left:24px'));
    assert.ok(indexHtml.includes('applyToastConfig'));
    assert.ok(indexHtml.includes('playToastChime'));
});

test('1.62.1.0.0.5k salvar editor de HUD remove focusView(false), solta controles e restaura movimentacao', () => {
    const vm = require('vm');
    const fs = require('fs');
    const path = require('path');

    const rootDir = path.resolve(__dirname, '../../..');
    const clientSrc = fs.readFileSync(path.join(rootDir, 'resources/viccs-ui/client/main.js'), 'utf8');
    const clientEvents = new Map();
    const webHandlers = new Map();
    const focusCalls = [];
    const serverEmits = [];
    let controlsHeld = false;
    let restoredInput = 0;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        Number,
        Map,
        Set,
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => {}, warn: () => {}, debug: () => {} }) },
                input: {
                    shortcuts: { register: () => () => {} },
                    controls: {
                        held: () => controlsHeld,
                        acquire: () => {
                            controlsHeld = true;
                            return { release: () => { controlsHeld = false; } };
                        },
                    },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
            emitServer: (ev, payload) => serverEmits.push({ ev, payload }),
        },
        Web: {
            createView: (url) => (String(url).includes('/ui/hud/') ? 12 : (String(url).includes('/ui/book/') ? 10 : 11)),
            on: (id, ev, fn) => {
                webHandlers.set(`${id}:${ev}`, fn);
                if (ev === 'ready') fn();
            },
            emit: () => {},
            showView: () => {},
            hideView: () => {},
            focusView: (id, focus) => focusCalls.push({ id, focus: focus !== false }),
            destroyView: () => {},
        },
        Hud: { hideGroup: () => {}, showGroup: () => {} },
        Game: {
            _menuPagesState: () => ({}),
            _mapState: () => ({}),
        },
        Camera: { capture: () => ({ rotation: { yaw: 0 } }) },
        LocalPlayer: {
            restorePlayerInput: () => { restoredInput += 1; },
        },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('viccs:ui:hud:editor:open')?.(JSON.stringify({ maxSlots: 5, slots: [] }));
    assert.equal(controlsHeld, true);
    assert.ok(focusCalls.some((c) => c.id === 12 && c.focus === true));

    webHandlers.get('12:hud:layout:save')?.(JSON.stringify({ slotIndex: 1, slotName: 'Slot 1', layout: {} }));
    assert.ok(serverEmits.some((e) => e.ev === 'viccs:ui:hud:layout:save'));
    assert.equal(controlsHeld, false, 'hudEditorLease deve ser liberado imediatamente ao salvar');
    assert.ok(focusCalls.some((c) => c.id === 12 && c.focus === false), 'Web.focusView(hudView, false) deve ser chamado ao fechar/salvar');
    assert.ok(restoredInput >= 1);
});







