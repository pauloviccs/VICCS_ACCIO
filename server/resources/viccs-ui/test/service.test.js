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




