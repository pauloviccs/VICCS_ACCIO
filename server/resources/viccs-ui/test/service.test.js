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
    buildHudConfigPayload,
    buildLogoutConfigPayload,
    normalizeHudLayout,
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
    assert.equal(resolveAudioCue('accioLoop', map), '');
    assert.equal(resolveAudioCue('accio_cast', map), '');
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
        clearInterval: () => { },
        Imports: {
            get: () => ({
                input: {
                    shortcuts: {
                        register: (spec) => {
                            registeredShortcuts.push(spec);
                            return () => { };
                        },
                    },
                    controls: {
                        held: () => false,
                        acquire: () => ({ release: () => { } }),
                    },
                },
                ui: { notify: () => { } },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: (ev, raw) => emittedServer.push({ ev, raw }),
        },
        Web: {
            createView: () => nextViewId++,
            on: (viewId, ev, fn) => {
                viewHandlers.set(`${viewId}:${ev}`, fn);
            },
            emit: () => { },
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Game: { setPauseMenuEnabled: () => { }, areControlsLocked: () => false },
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
            addEventListener: () => { },
            querySelector: () => null,
            querySelectorAll: () => [],
            closest: () => null,
            focus: () => { },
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
    assert.equal(calledEvents.some((e) => e.ev === 'avatar:claim'), false, 'avatar 3D não abre na página inicial do hub');
    windowListeners.get('viccs:ui:book:navigate')?.({ detail: { pageId: 'character' } });
    assert.equal(calledEvents.some((e) => e.ev === 'avatar:claim'), true, 'avatar 3D abre em página profunda');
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
            style: { setProperty: () => { } },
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
            click: () => listeners.get('click')?.({ stopPropagation: () => { } }),
            querySelector: () => null,
            querySelectorAll: () => [],
            focus: () => { },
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
        localStorage: { getItem: () => null, setItem: () => { } },
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/ornaments.js'), 'utf8'), sandbox, { filename: 'ornaments.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8'), sandbox, { filename: 'avatar-hole.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/inventory/grid-engine.js'), 'utf8'), sandbox, { filename: 'inventory/grid-engine.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8'), sandbox, { filename: 'inventory/app.js' });

    assert.equal(sentEvents.some((e) => e.ev === 'ready'), true);

    windowListeners.get('model')?.({
        detail: {
            title: 'Hermione Teste',
            usedSlots: 2,
            weight: 1.5,
            container: { slots: 50, maxWeight: 35 },
            items: [
                { source: 'custom', slot: 1, name: 'wiggenweld', label: 'Poção Wiggenweld', category: 'Poções', amount: 2, usable: true },
                { source: 'native', itemId: 'Outfit_001', variation: 'Ravenclaw', label: 'Vestes Corvinal', category: 'Vestes', amount: 1, usable: false },
            ],
        },
    });
    assert.match(elements.get('inv-slots-badge').textContent, /\d+ \/ 50 cél\./);
    assert.equal(elements.get('inv-tarkov-cells').children.length, 50);
    assert.equal(elements.get('inv-tarkov-items').children.length, 2);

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
        clearInterval: () => { },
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
                        acquire: () => ({ release: () => { } }),
                    },
                },
                ui: { notify: () => { } },
            }),
        },
        Events: {
            on: (ev, fn) => clientListeners.set(ev, fn),
            emit: (ev, raw) => clientEmitted.push({ ev, raw }),
            emitServer: () => { },
        },
        Web: {
            createView: () => 1,
            on: () => { },
            emit: () => { },
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Game: {
            setPauseMenuEnabled: (enabled) => { pauseEnabled = Boolean(enabled); },
            areControlsLocked: () => false,
        },
    };

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });

    // Inicia suprimindo o pause nativo com escape registrado e F10 bloqueado para jogadores comuns
    assert.equal(pauseEnabled, false);
    assert.ok(activeShortcuts.has('player-book-open'));
    const f10Blocked = activeShortcuts.get('native-settings-bypass');
    assert.ok(f10Blocked);
    assert.equal(f10Blocked.when(), false, 'jogador comum nao pode usar F10 para abrir menu nativo');
    clientListeners.get('viccs:ui:nativeMenu:toggle')?.('{}');
    assert.equal(pauseEnabled, false, 'viccs:ui:nativeMenu:toggle deve ser ignorado sem permissao Staff');

    // Autoriza Staff via permissao do viccs-admin -> agora F10 funciona mesmo com controlsHeld
    clientListeners.get('viccs:admin:permissions')?.(JSON.stringify({ allowed: true }));
    const f10 = activeShortcuts.get('native-settings-bypass');
    assert.ok(f10);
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
        style: { setProperty: () => { } },
        classList: { add: () => { }, remove: () => { } },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => attrs[k] ?? null,
        appendChild: () => { },
        append: () => { },
        replaceChildren: () => { },
        addEventListener: () => { },
        removeEventListener: () => { },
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
            head: { appendChild: () => { } },
            getElementById: () => null,
            createElement: () => createEl(),
        },
    };
    sandbox.window = {
        callEvent: () => { },
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
        removeEventListener: () => { },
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
                toggle: () => { },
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
            localStorage: { getItem: () => '[]', setItem: () => { } },
            ViccsOrnaments: { injectFrameCorners: () => { }, applyHouseTheme: () => { }, houseEmblemUrl: () => 'x.png' },
            ViccsAvatarHole: { attach: () => ({ open: () => { }, hide: () => { }, rotateBy: () => { }, setYaw: () => { }, syncBounds: () => { }, updateFallbackHouse: () => { } }) },
            callEvent: (ev, raw) => sentEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
            addEventListener: (ev, fn) => windowListeners.set(ev, fn),
        },
    };

    const code = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/inventory/grid-engine.js'), 'utf8'), sandbox, { filename: 'viccs-ui/ui/inventory/grid-engine.js' });
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/ui/inventory/app.js' });

    windowListeners.get('model')?.({
        detail: {
            title: 'Teste',
            usedSlots: 2,
            weight: 0.1,
            container: { slots: 50, maxWeight: 35 },
            items: [
                { source: 'custom', name: 'sealed_letter', label: 'Carta Selada', icon: 'fw://resources/hmp-inventory/icons/item.svg', amount: 1 },
                { source: 'native', itemId: 'Head_034_Basic', label: 'Head 034 Basic', icon: 'fw://resources/hmp-inventory/dist/icons/gear.svg', amount: 1 },
            ],
        },
    });

    const bagChildren = elements.get('inv-tarkov-items').children;
    const findDesc = (node, cls) => {
        if (!node) return null;
        if (node.className === cls) return node;
        for (const ch of node.children || []) {
            const hit = findDesc(ch, cls);
            if (hit) return hit;
        }
        return null;
    };
    const letterImg = findDesc(bagChildren[0], 'tile-icon');
    const hatImg = findDesc(bagChildren[1], 'tile-icon');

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
            style: { setProperty: () => { } },
            attrs: {},
            setAttribute(k, v) { this.attrs[k] = String(v); },
            getAttribute(k) { return this.attrs[k]; },
            addEventListener: () => { },
            removeEventListener: () => { },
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
        removeEventListener: () => { },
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
    assert.equal(claim.payload.surround, '#0A0808');

    // Estado oficial ArcaneMP retorna hold: "none" quando pronto (nao isolado)
    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'none', match: { status: 'converged' } });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'true');

    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'isolate' });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');
    ctrl.hide();
});

test('Book header CSS uses compact expandable menu trigger & adaptive drawer grid without asymmetric bottom tab rows', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '../ui/book/styles.css'), 'utf8');
    const html = fs.readFileSync(path.join(__dirname, '../ui/book/index.html'), 'utf8');
    assert.match(html, /id="btn-book-menu-toggle"/);
    assert.match(html, /id="book-menu-drawer"/);
    assert.match(css, /\.book-header\s*\{[^}]*grid-template-areas:\s*"brand menu actions"/s);
    assert.match(css, /\.book-menu-drawer\s*\{/s);
    assert.match(css, /\.book-nav\s*\{[^}]*display:\s*grid/s);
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
        style: { setProperty: () => { } },
        attrs: {},
        classList: { add: () => { }, remove: () => { } },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k]; },
        addEventListener(ev, fn) { this.listeners[ev] = fn; },
        removeEventListener: () => { },
        setPointerCapture() { throw new Error('must not capture toolbar button click'); },
        append(...args) { this.children.push(...args); },
        appendChild(a) { this.children.push(a); },
        replaceChildren(...args) { this.children = [...args]; },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 280, height: 240 }),
    });

    const windowObj = {
        callEvent: (ev, raw) => sent.push({ ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: () => { },
        removeEventListener: () => { },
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
        addEventListener: () => { },
        removeEventListener: () => { },
        append(...args) { this.children.push(...args); },
        appendChild(a) { this.children.push(a); },
        replaceChildren(...args) { this.children = [...args]; },
        getBoundingClientRect: () => ({ left: 100, top: 180, width: 280, height: 220 }),
    });

    const windowObj = {
        callEvent: (ev, raw) => sent.push({ ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: () => { },
        removeEventListener: () => { },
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

    assert.match(html, /class="book-avatar-col(?:\s+hidden)?"/);
    assert.match(html, /class="book-right-col"/);
    assert.match(css, /\.book-avatar-col\s*\{[^}]*height:\s*100%/s);
    assert.match(css, /\.identity-summary\s*\{[^}]*display:\s*flex/s);
    assert.match(clientJs, /world:\s*\{\s*scale:\s*1\.0,\s*depth:\s*120/);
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
        clearInterval: () => { },
        Imports: {
            get: () => ({
                input: {
                    shortcuts: {
                        register: (spec) => {
                            registeredShortcuts.push(spec);
                            return () => { };
                        },
                    },
                    controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                },
                ui: { notify: () => { } },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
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
            focusView: () => { },
            destroyView: () => { },
        },
        Game: { setPauseMenuEnabled: () => { }, areControlsLocked: () => false },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => { }, showGroup: () => { } },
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
        clearInterval: () => { },
        Imports: {
            get: () => ({
                input: { shortcuts: { register: () => () => { } } },
            }),
        },
        Exports: { register: () => { } },
        Events: {
            on: (ev, fn) => interactEvents.set(ev, fn),
            emitServer: () => { },
        },
        Hud: { showPrompt: () => { promptShown += 1; }, hidePrompt: () => { } },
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
        clearTimeout: () => { },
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
                if (name === 'hmp-interact') return { setStandalonePrompt: () => { } };
                return {
                    input: {
                        shortcuts: {
                            register: (spec) => {
                                registeredShortcuts.push(spec);
                                return () => { };
                            },
                        },
                        controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                    },
                    ui: { notify: () => { } },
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
            emit: () => { },
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Key: {
            isDown: (k) => pressedKeys.has(String(k).toLowerCase()),
        },
        Game: {
            setPauseMenuEnabled: () => { },
            setMenuPageEnabled: () => { },
            setKeySwallowed: (k, s) => swallowed.push({ k, s }),
            menuPageState: () => ({ open: false, hidden: ['map'] }),
            _menuTabToggle: (page, show) => tabToggles.push({ page, show }),
            _menuPageHotkey: (page) => hotkeys.push(page),
            areControlsLocked: () => false,
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => { }, showGroup: () => { } },
        Camera: { capture: () => ({ position: { x: 4100, y: 3876, z: 260 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 4100, y: 3876, z: 217 }) },
        World: { lineTrace: () => null },
    };

    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, uiSandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('worldReady')?.();

    // Testar modo fallback nativo quando worldMap 2D esta explicitamente desativado
    clientEvents.get('viccs:ui:worldmap:data')?.(JSON.stringify({ config: { enabled: false } }));
    const mapBinding = [...registeredShortcuts].reverse().find((s) => s.id === 'native-world-map-open');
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
        clearTimeout: () => { },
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
                if (name === 'hmp-interact') return { setStandalonePrompt: () => { } };
                return {
                    input: {
                        shortcuts: {
                            register: (spec) => {
                                registeredShortcuts.push(spec);
                                return () => { };
                            },
                        },
                        controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                    },
                    ui: { notify: () => { } },
                };
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: () => 21,
            on: (_id, ev, fn) => { if (ev === 'ready') fn(); },
            emit: () => { },
            showView: (id) => shownViews.push(id),
            hideView: (id) => hiddenViews.push(id),
            focusView: () => { },
            destroyView: () => { },
        },
        Game: {
            setPauseMenuEnabled: () => { },
            setMenuPageEnabled: () => { },
            setKeySwallowed: (k, s) => swallowed.push({ k, s }),
            _menuPagesState: () => pagesStateObj,
            _mapState: () => mapStateObj,
            _menuTabToggle: () => { },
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
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => { }, showGroup: () => { } },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
        World: { lineTrace: () => null },
    };

    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, sandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('worldReady')?.();
    clientEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({ hasCharacter: true, name: 'Teste', house: 'gryffindor' }));
    clientEvents.get('viccs:ui:worldmap:data')?.(JSON.stringify({ config: { enabled: false } }));

    const escBookBinding = [...registeredShortcuts].reverse().find((s) => s.id === 'player-book-open');
    const mapBinding = [...registeredShortcuts].reverse().find((s) => s.id === 'native-world-map-open');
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
    assert.ok(hudCss.includes('.hud-minimap-art'), 'HUD CSS deve conter camada ilustrada .hud-minimap-art');
    assert.equal(hudCss.includes('saturate(1.08)'), false, 'Minimapa nao deve usar filtro super saturado antigo');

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
        clearTimeout: () => { },
        setInterval: (fn, ms) => { const id = nextTimerId++; intervals.push({ id, fn, ms }); return id; },
        clearInterval: (id) => { const idx = intervals.findIndex((i) => i.id === id); if (idx >= 0) intervals.splice(idx, 1); },
        Imports: {
            get: (name) => name === 'hmp-interact'
                ? { setStandalonePrompt: () => { } }
                : { input: { shortcuts: { register: () => () => { } }, controls: { held: () => false, acquire: () => ({ release: () => { } }) } }, ui: { notify: () => { } } },
        },
        Events: { on: (ev, fn) => clientEvents.set(ev, fn), emit: () => { }, emitServer: () => { } },
        Web: {
            createView: (url) => (url.includes('hud') ? 40 : 21),
            on: (_id, ev, fn) => { if (ev === 'ready') fn(); },
            emit: () => { },
            showView: (id) => shownViews.push(id),
            hideView: (id) => hiddenViews.push(id),
            focusView: () => { },
            destroyView: () => { },
        },
        Input: { showCursor: () => { } },
        Game: {
            setPauseMenuEnabled: () => { },
            setMenuPageEnabled: () => { },
            setKeySwallowed: () => { },
            _menuPagesState: () => pagesStateObj,
            _mapState: () => mapStateObj,
            _menuTabToggle: () => { },
            _openMap: () => { },
            _closeMap: () => { },
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => { }, showGroup: () => { } },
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
        clearTimeout: () => { },
        setInterval: () => 1,
        clearInterval: () => { },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        config: { load: () => ({ showSelector: false, allowLastLocation: true, saveLastLocation: true, defaultLocation: 'london_diagon', teleportTimeoutMs: 120000, autoSaveMs: 10000, respawnAtSpawn: false, locations: [{ key: 'london_diagon', label: 'Londres', areaId: 'Sil_LondonDungeon_DungeonMap', x: 305.65, y: -1162.27, z: 308.65, snapToGround: true }] }) },
                        logger: { create: () => ({ info: () => { }, warn: () => { }, error: () => { } }) },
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
        Exports: { register: () => { } },
        Events: {
            on: (ev, fn) => spawnEvents.set(ev, fn),
            onClient: () => { },
            emit: async () => { },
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
    assert.equal(cfg.notifications.sounds.success.wwise, '');
    assert.equal(cfg.notifications.sounds.reward.wwise, '');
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
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                config: { load: (rel) => JSON.parse(fs.readFileSync(path.join(rootDir, rel), 'utf8')) },
            }),
        },
        Exports: { register: () => { } },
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
                    controls: { acquire: () => ({ release: () => { } }) },
                },
            }),
        },
        Exports: { register: () => { } },
        Events: {
            on: (ev, fn) => cliEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: () => 55,
            on: (id, ev, fn) => webHandlers.set(`${id}:${ev}`, fn),
            emit: (id, ev, data) => webEmits.push({ id, ev, data }),
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Audio: {
            playSound: (ev) => {
                sfxPlayed.push(ev);
                return sfxPlayed.length;
            },
        },
        Game: { notify: () => { } },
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
    assert.equal(notifyEmits[0].data.playWebFallback, true);
    assert.equal(sfxPlayed.includes('COM_38_Chest_Appearing_Stinger'), false);

    nowMs += 3000;
    cliEvents.get('hmp-ui:notify')?.(JSON.stringify({ title: 'Saldo insuficiente', description: 'Você precisa de mais Galeões.', tone: 'warning' }));
    assert.ok(sfxPlayed.includes('UI_Vendor_Not_Enough_Money'));

    const indexHtml = fs.readFileSync(path.join(rootDir, 'resources/hmp-ui/dist/index.html'), 'utf8');
    assert.ok(indexHtml.includes('top:var(--toast-top, 24px)'));
    assert.ok(indexHtml.includes('left:var(--toast-left, 24px)'));
    assert.ok(indexHtml.includes('transform:translate3d(0, 0, 0) scale(var(--toast-scale, 1))'));
    assert.ok(indexHtml.includes('transform-origin:top left'));
    assert.ok(indexHtml.includes('translate3d(-32px,0,0)'));
    assert.ok(indexHtml.includes('applyToastConfig'));
    assert.ok(indexHtml.includes('applyNotifyPrefs'));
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
        clearTimeout: () => { },
        setInterval: () => 1,
        clearInterval: () => { },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    shortcuts: { register: () => () => { } },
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
            emit: () => { },
            emitServer: (ev, payload) => serverEmits.push({ ev, payload }),
        },
        Web: {
            createView: (url) => (String(url).includes('/ui/hud/') ? 12 : (String(url).includes('/ui/book/') ? 10 : 11)),
            on: (id, ev, fn) => {
                webHandlers.set(`${id}:${ev}`, fn);
                if (ev === 'ready') fn();
            },
            emit: () => { },
            showView: () => { },
            hideView: () => { },
            focusView: (id, focus) => focusCalls.push({ id, focus: focus !== false }),
            destroyView: () => { },
        },
        Hud: { hideGroup: () => { }, showGroup: () => { } },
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

test('buildHudConfigPayload propaga minimapSpellSuppressMs e useNativeMinimap com seguranca', () => {
    const defaults = buildHudConfigPayload({});
    assert.equal(defaults.minimapSpellSuppressMs, 2800);
    assert.equal(defaults.useNativeMinimap, false);

    const custom = buildHudConfigPayload({
        featureToggles: { enabled: true, hudEnabled: true },
        hud: {
            minimapSpellSuppressMs: 4200,
            useNativeMinimap: true,
            minimapCaptureHeightCm: 1800,
        },
    });
    assert.equal(custom.minimapSpellSuppressMs, 4200);
    assert.equal(custom.useNativeMinimap, true);
    assert.equal(custom.minimapCaptureHeightCm, 1800);
});

test('viccs-ui client suprime capturas de minimapa durante feiticos e preserva lastCleanMinimapUri no HUD', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const clientEvents = new Map();
    const mapCaptureCalls = [];
    const hudEmits = [];
    const showGroupCalls = [];

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        Promise,
        setTimeout: () => 0,
        clearTimeout: () => { },
        setInterval: () => 1,
        clearInterval: () => { },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    controls: {
                        acquire: () => ({ release: () => { } }),
                        held: () => false,
                    },
                    shortcuts: {
                        register: () => () => { },
                    },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: () => 12,
            on: (id, ev, fn) => {
                if (ev === 'ready') fn();
            },
            emit: (id, ev, payload) => hudEmits.push({ id, ev, payload }),
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Hud: {
            hideGroup: () => { },
            showGroup: (g) => showGroupCalls.push(g),
        },
        Game: { _menuPagesState: () => ({}), _mapState: () => ({}) },
        Camera: { capture: () => ({ rotation: { yaw: 0 } }) },
        MapCapture: {
            capture: (opts) => mapCaptureCalls.push(opts),
        },
        LocalPlayer: { restorePlayerInput: () => { } },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });

    // Verifica guarda anti-clarão de feitiço durante localSpellCast
    clientEvents.get('viccs:ui:hud:config')?.(JSON.stringify({
        enabled: true,
        hideNativeHudGroups: true,
        minimapSpellSuppressMs: 3000,
        useNativeMinimap: false,
    }));
    clientEvents.get('localSpellCast')?.('Lumos');
    clientEvents.get('mapCaptured')?.('data:image/jpeg;base64,SPELL_GLOW_FRAME');
    assert.equal(mapCaptureCalls.length, 0, 'MapCapture.capture nao deve rodar durante janela de supressao');
    assert.equal(
        hudEmits.some((e) => e.ev === 'hud:minimap' && String(e.payload).includes('SPELL_GLOW_FRAME')),
        false,
        'mapCaptured disparado durante feitico deve ser descartado',
    );

    // Verifica modo opcional useNativeMinimap
    clientEvents.get('viccs:ui:hud:config')?.(JSON.stringify({
        enabled: true,
        hideNativeHudGroups: true,
        useNativeMinimap: true,
        nativeGroupsToHide: ['*'],
        nativeGroupsKeepVisible: [],
    }));
    assert.ok(showGroupCalls.includes('minimap'), 'useNativeMinimap=true deve manter grupo nativo minimap visivel');

    const hudAppSrc = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    assert.ok(hudAppSrc.includes('lastCleanMinimapUri'));
    assert.ok(hudAppSrc.includes('validateAndApplyMinimapImage'));
    assert.ok(hudAppSrc.includes('useNativeMinimap'));
});

test('normalizeHudLayout preserves hidden widgets with or without coords and HUD editor exposes visibility controls', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    const normalized = normalizeHudLayout({
        compass: { hidden: true },
        quests: { leftPct: 72, topPct: 18, hidden: true },
        vitals: { leftPct: 4, topPct: 80 },
        spells: {},
    });

    assert.deepEqual(normalized.compass, { hidden: true });
    assert.deepEqual(normalized.quests, { leftPct: 72, topPct: 18, hidden: true });
    assert.deepEqual(normalized.vitals, { leftPct: 4, topPct: 80 });
    assert.equal(normalized.spells, null);

    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    assert.ok(hudHtml.includes('id="hud-ed-vis-list"'));
    assert.ok(hudCss.includes('.hud-widget-hidden'));
    assert.ok(hudCss.includes('.hud-fade-reveal'));
    assert.ok(hudApp.includes('hud-widget-vis-btn'));
    assert.ok(hudApp.includes('viccs:ui:hud:fadeIn'));

    const invHtml = fs.readFileSync(path.join(__dirname, '../../hmp-inventory/dist/index.html'), 'utf8');
    assert.equal(/\bender\s*\(\s*\)/.test(invHtml), false, 'typo ender() deve estar corrigido em hmp-inventory');
    assert.ok(/\brender\s*\(\s*\)/.test(invHtml));
});

test('buildLogoutConfigPayload, Sistema quit-game-ritual button, and client sit/cancel/wake-up lifecycle behave cohesively', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const defaultCfg = require('../config/default.json');
    const logoutCfg = buildLogoutConfigPayload(defaultCfg);
    assert.equal(logoutCfg.enabled, true);
    assert.equal(logoutCfg.countdownSeconds, 10);
    assert.equal(logoutCfg.closeGameOnComplete, true);
    assert.equal(logoutCfg.moveCancelDistanceCm, 35);

    const clamped = buildLogoutConfigPayload({ logout: { countdownSeconds: 999, moveCancelDistanceCm: 1 } });
    assert.equal(clamped.countdownSeconds, 60);
    assert.equal(clamped.moveCancelDistanceCm, 10);

    const bookPayload = buildPlayerBookPayload({
        character: { id: 1, name: 'Teste', house: 'ravenclaw', year: 1, spells: [] },
        logoutConfig: logoutCfg,
    });
    const sysPage = bookPayload.pages.find((p) => p.id === 'system');
    assert.ok(sysPage, 'pagina system deve existir');
    assert.ok(sysPage.actions.some((n) => n.id === 'quit-game-ritual' && n.action === 'start-logout-ritual'));

    const disabledBook = buildPlayerBookPayload({
        character: { id: 1, name: 'Teste', house: 'ravenclaw', year: 1, spells: [] },
        logoutConfig: { enabled: false },
    });
    const disabledSys = disabledBook.pages.find((p) => p.id === 'system');
    assert.equal(disabledSys.actions.some((n) => n.id === 'quit-game-ritual'), false);

    // Teste VM do ciclo de sentar -> cancelar ao mover -> despertar e fadeIn
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const clientEvents = new Map();
    const serverEmits = [];
    const webEmits = [];
    const playClips = [];
    const playSounds = [];
    const spawnedFx = [];
    const hideViews = [];
    const showViews = [];
    const hideGroups = [];
    let currentPos = { x: 100, y: 200, z: 300 };
    const timers = [];

    const sandbox = {
        Object,
        Array,
        Map,
        Set,
        Promise,
        Math,
        Number,
        String,
        Boolean,
        Date,
        setTimeout: (fn, ms) => {
            const id = timers.length + 1;
            timers.push({ id, fn, ms, cleared: false });
            return id;
        },
        clearTimeout: (id) => {
            const t = timers.find((x) => x.id === id);
            if (t) t.cleared = true;
        },
        setInterval: (fn, ms) => {
            const id = timers.length + 1;
            timers.push({ id, fn, ms, cleared: false, interval: true });
            return id;
        },
        clearInterval: (id) => {
            const t = timers.find((x) => x.id === id);
            if (t) t.cleared = true;
        },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    controls: {
                        acquire: () => ({ release: () => { } }),
                        held: () => false,
                    },
                    shortcuts: {
                        register: () => () => { },
                    },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: (ev, payload) => serverEmits.push({ ev, payload }),
        },
        Web: {
            createView: (_url) => 10 + showViews.length,
            on: (id, ev, fn) => {
                if (ev === 'ready') fn();
            },
            emit: (id, ev, payload) => webEmits.push({ id, ev, payload }),
            showView: (id) => showViews.push(id),
            hideView: (id) => hideViews.push(id),
            focusView: () => { },
            destroyView: () => { },
        },
        Hud: {
            hideGroup: (g) => hideGroups.push(g),
            showGroup: () => { },
            groups: () => ['minimap', 'status'],
        },
        Game: { _menuPagesState: () => ({}), _mapState: () => ({}), _settingsMenuSend: () => { } },
        Camera: { capture: () => ({ rotation: { yaw: 0 } }) },
        MapCapture: { capture: () => false },
        Audio: { playSound: (name) => playSounds.push(name), stopSound: () => { } },
        Fx: { spawn: (asset, pos, opts) => { spawnedFx.push({ asset, pos, opts }); return 71; }, destroy: () => { } },
        LocalPlayer: {
            getPosition: () => ({ ...currentPos }),
            playClip: (clip, opts) => { playClips.push({ clip, opts }); return true; },
            stopEmote: () => { },
            restorePlayerInput: () => { },
        },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });

    // Inicia configuracao da HUD + estado do personagem + inicia ritual de saida
    clientEvents.get('viccs:ui:hud:config')?.(JSON.stringify({
        enabled: true,
        hideNativeHudGroups: true,
    }));
    clientEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({
        hasCharacter: true,
        house: 'ravenclaw',
        name: 'Teste',
    }));
    clientEvents.get('viccs:ui:logout:start')?.(JSON.stringify({
        ...logoutCfg,
        house: 'ravenclaw',
        gender: 'male',
    }));

    assert.ok(playClips.some((c) => c.clip.includes('HUM_STN_SIT_RelaxOnFloor_Enter_ANM')), 'deve tocar animacao de sentar no chao');
    assert.ok(playSounds.includes(logoutCfg.sfxStart), 'deve tocar SFX inicial ao abrir o timer');
    assert.ok(spawnedFx.some((f) => f.asset === logoutCfg.vfxSpawnAsset), 'deve spawnar VFX magico de inicio');
    assert.ok(webEmits.some((e) => e.ev === 'viccs:ui:logout:state' && e.payload?.visible === true), 'deve abrir overlay CEF do countdown');

    // Simula jogador andando além de moveCancelDistanceCm e dispara timer de checagem (65ms)
    currentPos = { x: 250, y: 200, z: 300 };
    const activeIntervals = timers.filter((t) => !t.cleared && t.interval && t.ms === 65);
    for (const t of activeIntervals) t.fn();

    assert.ok(playSounds.includes(logoutCfg.sfxCancel), 'mover durante o timer deve cancelar e tocar SFX de cancelamento');
    assert.ok(webEmits.some((e) => e.ev === 'viccs:ui:logout:state' && e.payload?.status === 'cancelling'), 'mover deve sinalizar cancelamento no overlay');

    // Simula relog despertando sentado com HUD oculta -> levantar -> HUD fadeIn
    clientEvents.get('viccs:ui:logout:wake')?.(JSON.stringify({
        ...logoutCfg,
        house: 'ravenclaw',
        gender: 'female',
    }));
    // Executa timers do wake (1500ms + 700ms + 2900ms)
    for (let pass = 0; pass < 3; pass++) {
        for (const t of [...timers]) {
            if (!t.cleared && !t.interval && (t.ms === 1500 || t.ms === 700 || t.ms === 2900)) {
                t.cleared = true;
                t.fn();
            }
        }
    }

    assert.ok(playClips.some((c) => c.clip.includes('HUF_STN_SIT_RelaxOnFloor_Loop_ANM')), 'ao relogar deve iniciar sentado no chao');
    assert.ok(playClips.some((c) => c.clip.includes('HUF_STN_SIT_RelaxOnFloor_Exit_ANM')), 'deve tocar animacao de levantar');
    assert.ok(playSounds.includes(logoutCfg.sfxWake), 'deve tocar SFX ao despertar');
    assert.ok(webEmits.some((e) => e.ev === 'viccs:ui:hud:fadeIn'), 'deve emitir fadeIn da HUD apos levantar');
});

test('1.62.1.0.0.5q HUD renderiza animacoes de dreno de mana, aura ativa, cooldown radial e burst pronto', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');

    // Verifica presença das classes e keyframes mágicos no CSS
    assert.ok(hudCss.includes('.hud-stat-row.draining'));
    assert.ok(hudCss.includes('.hud-spell-slot.active'));
    assert.ok(hudCss.includes('.hud-spell-active-aura'));
    assert.ok(hudCss.includes('.hud-spell-cd-sweep') && hudCss.includes('conic-gradient'));
    assert.ok(hudCss.includes('.hud-spell-cd-bar'));
    assert.ok(hudCss.includes('.hud-spell-slot.no-mana'));
    assert.ok(hudCss.includes('.hud-spell-slot.cd-ready-burst'));

    function makeEl(tag = 'div') {
        const classes = new Set();
        const children = [];
        const listeners = new Map();
        const styleObj = {
            width: '', left: '', top: '', right: '', bottom: '', transform: '', filter: '',
            setProperty(k, v) { this[k] = v; },
        };
        return {
            tagName: tag.toUpperCase(),
            dataset: {},
            style: styleObj,
            textContent: '',
            value: '',
            src: '',
            alt: '',
            children,
            get childElementCount() { return children.length; },
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
                contains: (c) => classes.has(c),
            },
            set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => classes.add(x)); },
            get className() { return [...classes].join(' '); },
            set innerHTML(_v) { children.length = 0; },
            append: (...els) => children.push(...els),
            appendChild: (el) => { children.push(el); return el; },
            replaceChildren: (...els) => { children.length = 0; children.push(...els); },
            addEventListener: (ev, fn) => listeners.set(ev, fn),
            getContext: () => ({
                clearRect: () => { }, beginPath: () => { }, arc: () => { }, stroke: () => { },
                fill: () => { }, moveTo: () => { }, lineTo: () => { }, closePath: () => { },
                save: () => { }, restore: () => { }, translate: () => { }, rotate: () => { },
            }),
            querySelector: (sel) => {
                const cls = sel.replace(/^\./, '').split('[')[0];
                return children.find((ch) => ch.classList?.contains(cls)) || null;
            },
            querySelectorAll: (sel) => {
                const cls = sel.replace(/^\./, '').split('[')[0];
                return children.filter((ch) => ch.classList?.contains(cls));
            },
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 60 }),
        };
    }

    const elementsById = new Map();
    const getOrCreateEl = (id) => {
        if (!elementsById.has(id)) elementsById.set(id, makeEl(id.includes('canvas') ? 'canvas' : 'div'));
        return elementsById.get(id);
    };
    const manaRowEl = getOrCreateEl('hud-mana-row');
    getOrCreateEl('hud-mana-fill').closest = () => manaRowEl;
    getOrCreateEl('hud-hunger-fill').closest = () => getOrCreateEl('__hunger_row');
    getOrCreateEl('hud-thirst-fill').closest = () => getOrCreateEl('__thirst_row');

    const winListeners = new Map();
    let lastRaf = null;
    const hudSandbox = {
        JSON, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
        console,
        setTimeout: () => 1,
        clearTimeout: () => { },
        requestAnimationFrame: (fn) => { lastRaf = fn; return 1; },
        window: {
            innerWidth: 1920,
            innerHeight: 1080,
            addEventListener: (ev, fn) => winListeners.set(ev, fn),
        },
        document: {
            body: makeEl('body'),
            documentElement: makeEl('html'),
            getElementById: (id) => getOrCreateEl(id),
            createElement: (tag) => makeEl(tag),
        },
        AccioUI: {
            on: (ev, fn) => winListeners.set(ev, fn),
            send: () => { },
        },
    };

    vm.runInNewContext(hudApp, hudSandbox, { filename: 'viccs-ui/ui/hud/app.js' });

    const onUpdate = winListeners.get('viccs:ui:hud:update');
    assert.equal(typeof onUpdate, 'function');

    // Estado 1: Lumos ativo + drenando mana + Accio em recarga
    onUpdate({
        detail: {
            needs: { health: 100, maxHealth: 100, mana: 42, manaExact: 42.5, manaMax: 100, hunger: 90, thirst: 90 },
            spells: {
                draining: true,
                slots: [
                    { slot: 1, spellId: 'Lumos', name: 'Lumos', manaCost: 3, manaDrainPerSecond: 2.5, cooldownSeconds: 4, isToggle: true, active: true, draining: true, icon: 'fw://resources/viccs-ui/ui/assets/hl/spells/lumos.png' },
                    { slot: 2, spellId: 'Accio', name: 'Accio', manaCost: 8, manaDrainPerSecond: 0, cooldownSeconds: 5, cooldownRemainingMs: 2500, cooldownTotalMs: 5000, icon: 'fw://resources/viccs-ui/ui/assets/hl/spells/accio.png' },
                    { slot: 3, empty: true },
                    { slot: 4, empty: true },
                    { slot: 5, empty: true },
                ],
            },
        },
    });

    assert.equal(manaRowEl.classList.contains('draining'), true, 'barra de mana deve animar classe .draining quando Lumos estiver dreno ativo');
    assert.equal(getOrCreateEl('hud-mana-fill').style.width, '42.5%', 'barra de mana usa manaExact com precisao fluida');

    const spellSlots = getOrCreateEl('hud-spells-bar').children;
    assert.equal(spellSlots[0].classList.contains('active'), true);
    assert.equal(spellSlots[0].classList.contains('draining'), true);
    assert.ok(spellSlots[0].querySelector('.hud-spell-active-aura'), 'slot ativo exibe aura arcana giratoria');
    assert.equal(spellSlots[0].querySelector('.hud-spell-drain')?.textContent, '-2.5/s');

    assert.equal(spellSlots[1].classList.contains('cooldown'), true, 'slot 2 em cooldown exibe classe .cooldown');
    assert.ok(Number.parseFloat(spellSlots[1].querySelector('.hud-spell-cd-sweep').style['--cd-deg']) > 0);
    assert.ok(spellSlots[1].querySelector('.hud-spell-cd-timer').textContent.endsWith('s'));
    assert.equal(typeof lastRaf, 'function', 'cooldown agenda rAF a 60fps');

    // Estado 2: mana baixa (< manaCost de Accio) marca .no-mana
    onUpdate({
        detail: {
            needs: { health: 100, maxHealth: 100, mana: 2, manaExact: 2, manaMax: 100, hunger: 90, thirst: 90 },
            spells: {
                draining: false,
                slots: [
                    { slot: 1, spellId: 'Lumos', name: 'Lumos', manaCost: 3, manaDrainPerSecond: 2.5, cooldownSeconds: 4, isToggle: true, active: false, draining: false },
                    { slot: 2, spellId: 'Accio', name: 'Accio', manaCost: 8, manaDrainPerSecond: 0, cooldownSeconds: 5 },
                    { slot: 3, empty: true },
                    { slot: 4, empty: true },
                    { slot: 5, empty: true },
                ],
            },
        },
    });
    const updatedSlots = getOrCreateEl('hud-spells-bar').children;
    assert.equal(manaRowEl.classList.contains('draining'), false);
    assert.equal(updatedSlots[1].classList.contains('no-mana'), true, 'slot sem mana suficiente marca .no-mana');
});

test('1.64.1.0.0.6b remove F10/Nativo do Book ESC e HUD de jogadores, e protege quebra de linha dos toasts em hmp-ui', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    const bookHtml = fs.readFileSync(path.join(__dirname, '../ui/book/index.html'), 'utf8');
    const bookApp = fs.readFileSync(path.join(__dirname, '../ui/book/app.js'), 'utf8');
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const hmpUiHtml = fs.readFileSync(path.resolve(__dirname, '../../hmp-ui/dist/index.html'), 'utf8');

    assert.equal(bookHtml.includes('btn-native-settings'), false, 'Livro ESC nao pode mais ter botao F10 Menu Nativo');
    assert.equal(bookHtml.includes('<strong>F10</strong>'), false, 'rodape do Livro ESC nao pode exibir F10 Nativo');
    assert.equal(bookApp.includes('open-native-settings'), false, 'Book UI nao deve enviar acao open-native-settings');

    assert.ok(hudHtml.includes('id="hud-native-hint"') && /class="hud-key-item hidden"[^>]*id="hud-native-hint"/.test(hudHtml), 'dica F10 na HUD inicia oculta para jogadores');
    assert.ok(hudApp.includes('allowNativeMenuToggle'), 'HUD controla visibilidade de F10 somente via allowNativeMenuToggle (Staff)');

    const bookPayload = buildPlayerBookPayload({
        character: { id: 23, name: 'Teste E' },
        profile: { full_name: 'Teste E', academic_year: 1 },
        bookConfig: { pages: { system: 'Sistema & Controles' } },
        logoutConfig: { enabled: true, countdownSeconds: 10 },
    });
    const sysPage = bookPayload.pages.find((p) => p.id === 'system');
    assert.ok(sysPage);
    assert.equal(sysPage.actions.some((a) => a.id === 'open-native-settings'), false, 'aba Sistema do Livro ESC nao deve mais listar Ativar Menu Nativo (F10)');
    assert.equal(sysPage.stats.some((s) => String(s.value || '').includes('[F10]')), false);

    assert.ok(hmpUiHtml.includes('overflow-wrap:anywhere') || hmpUiHtml.includes('overflow-wrap: anywhere'), 'toasts em hmp-ui devem quebrar palavras longas sem cortar texto');
});

test('1.64.1.0.0.6c Lumos cooldown terminates cleanly without infinite restart loop across stale 180ms polls', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const winListeners = new Map();
    const elements = new Map();
    let fakeNow = 100000;
    const rafQueue = [];

    class FakeDate extends Date {
        constructor(...args) {
            super(...(args.length ? args : [fakeNow]));
        }
        static now() {
            return fakeNow;
        }
    }

    function createMockEl(tag = 'div', id = '') {
        const classes = new Set();
        const style = {
            setProperty(k, v) { this[k] = String(v); },
        };
        const el = {
            tagName: tag.toUpperCase(),
            id,
            className: '',
            textContent: '',
            innerHTML: '',
            src: '',
            width: 144,
            height: 144,
            style,
            dataset: {},
            children: [],
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
                contains: (c) => classes.has(c),
            },
            setAttribute: () => { },
            getAttribute: () => null,
            append: (...nodes) => { el.children.push(...nodes); },
            appendChild: (node) => { el.children.push(node); return node; },
            addEventListener: () => { },
            querySelector: (sel) => {
                const cls = sel.replace(/^\./, '').split('[')[0];
                for (const c of el.children) {
                    if (String(c.className || '').split(/\s+/).includes(cls)) return c;
                    const deep = c.querySelector?.(sel);
                    if (deep) return deep;
                }
                return null;
            },
            querySelectorAll: (sel) => {
                const cls = sel.replace(/^\./, '').split('[')[0];
                const found = [];
                for (const c of el.children) {
                    if (String(c.className || '').split(/\s+/).includes(cls)) found.push(c);
                    if (c.querySelectorAll) found.push(...c.querySelectorAll(sel));
                }
                return found;
            },
            getContext: () => ({
                clearRect: () => { },
                fillRect: () => { },
                beginPath: () => { },
                moveTo: () => { },
                lineTo: () => { },
                arc: () => { },
                stroke: () => { },
                fill: () => { },
                closePath: () => { },
                drawImage: () => { },
            }),
        };
        if (id) elements.set(id, el);
        return el;
    }

    const getOrCreate = (id) => elements.get(id) || createMockEl('div', id);
    const hudSandbox = {
        console,
        Math,
        JSON,
        Date: FakeDate,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        Float32Array,
        setTimeout: () => 1,
        clearTimeout: () => { },
        requestAnimationFrame: (fn) => {
            rafQueue.push(fn);
            return rafQueue.length;
        },
        callEvent: () => { },
        document: {
            documentElement: createMockEl('html'),
            getElementById: (id) => getOrCreate(id),
            createElement: (tag) => createMockEl(tag),
        },
    };
    hudSandbox.window = {
        ...hudSandbox,
        addEventListener: (ev, fn) => winListeners.set(ev, fn),
    };
    hudSandbox.self = hudSandbox.window;

    vm.runInNewContext(hudApp, hudSandbox, { filename: 'viccs-ui/ui/hud/app.js' });
    const onUpdate = winListeners.get('viccs:ui:hud:update');

    const lumosCooldownSlot = {
        slot: 1,
        spellId: 'Lumos',
        name: 'Lumos',
        manaCost: 3,
        manaDrainPerSecond: 2.5,
        cooldownSeconds: 4,
        cooldownRemainingMs: 4000,
        cooldownTotalMs: 4000,
        cooldownEndsAt: 104000,
        isToggle: true,
        active: false,
        draining: false,
        icon: 'fw://resources/viccs-ui/ui/assets/hl/spells/lumos.png',
    };

    // 1. Entra em recarga de 4.0s
    onUpdate({
        detail: {
            visible: true,
            needs: { health: 100, maxHealth: 100, mana: 80, manaExact: 80, manaMax: 100, hunger: 100, thirst: 100 },
            spells: { slots: [lumosCooldownSlot, { slot: 2, empty: true }, { slot: 3, empty: true }, { slot: 4, empty: true }, { slot: 5, empty: true }] },
        },
    });
    const getSlot1 = () => getOrCreate('hud-spells-bar').children[0];
    assert.equal(getSlot1().classList.contains('cooldown'), true);
    assert.equal(getSlot1().querySelector('.hud-spell-cd-timer').textContent, '4.0s');
    assert.equal(rafQueue.length > 0, true);

    // 2. Clock passa dos 4.0s e rAF conclui a animacao
    fakeNow = 104100;
    const rafCb = rafQueue.shift();
    rafCb();
    assert.equal(getSlot1().classList.contains('cooldown'), false, 'cooldown deve encerrar apos 4.0s');
    assert.equal(getSlot1().classList.contains('cd-ready-burst'), true, 'burst de conclusao dispara uma vez');
    assert.equal(getSlot1().querySelector('.hud-spell-cd-timer').textContent, '');
    assert.equal(rafQueue.length, 0, 'loop rAF deve parar ao concluir o cooldown');

    // 3. Mesmo que client poller reenvie slot stale com cooldownRemainingMs=4000 & cooldownEndsAt=104000, NAO pode reiniciar loop
    for (const stepNow of [104280, 104460, 104820]) {
        fakeNow = stepNow;
        onUpdate({
            detail: {
                visible: true,
                needs: { health: 100, maxHealth: 100, mana: 82, manaExact: 82, manaMax: 100, hunger: 100, thirst: 100 },
                spells: { slots: [lumosCooldownSlot, { slot: 2, empty: true }, { slot: 3, empty: true }, { slot: 4, empty: true }, { slot: 5, empty: true }] },
            },
        });
        assert.equal(getSlot1().classList.contains('cooldown'), false, `poll stale em t=${stepNow} nao pode reiniciar cooldown`);
        assert.equal(getSlot1().querySelector('.hud-spell-cd-timer').textContent, '');
        assert.equal(rafQueue.length, 0, `nenhum rAF extra em t=${stepNow}`);
    }

    // 4. Novo uso futuro de Lumos com novo cooldownEndsAt funciona normalmente
    fakeNow = 106000;
    onUpdate({
        detail: {
            visible: true,
            needs: { health: 100, maxHealth: 100, mana: 79, manaExact: 79, manaMax: 100, hunger: 100, thirst: 100 },
            spells: {
                slots: [
                    { ...lumosCooldownSlot, cooldownEndsAt: 110000, cooldownRemainingMs: 4000 },
                    { slot: 2, empty: true }, { slot: 3, empty: true }, { slot: 4, empty: true }, { slot: 5, empty: true },
                ],
            },
        },
    });
    assert.equal(getSlot1().classList.contains('cooldown'), true, 'novo cooldown apos reuso deve iniciar normalmente');
    assert.equal(getSlot1().querySelector('.hud-spell-cd-timer').textContent, '4.0s');
});

test('1.64.1.0.0.6c hides entire server HUD on M map key across slow Field Guide transitions and prunes expired cooldowns', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    let fakeNow = 50000;
    let nextTimerId = 1;
    const timers = new Map();
    const shortcuts = [];
    const clientEvents = new Map();
    const viewHandlers = new Map();
    const emittedWeb = [];
    let hudShown = false;
    let mapActive = false;
    let minimapRegion = 'hogsmeade';

    class FakeDate extends Date {
        static now() { return fakeNow; }
    }
    function fakeSetTimeout(fn, ms = 0) {
        const id = nextTimerId++;
        timers.set(id, { fn, runAt: fakeNow + Number(ms || 0), interval: null });
        return id;
    }
    function fakeSetInterval(fn, ms = 16) {
        const id = nextTimerId++;
        timers.set(id, { fn, runAt: fakeNow + Number(ms || 16), interval: Math.max(1, Number(ms || 16)) });
        return id;
    }
    function fakeClearTimer(id) {
        timers.delete(id);
    }
    function advanceClock(ms) {
        const target = fakeNow + ms;
        while (true) {
            let earliest = null;
            for (const [id, entry] of timers.entries()) {
                if (entry.runAt <= target && (!earliest || entry.runAt < earliest.entry.runAt)) {
                    earliest = { id, entry };
                }
            }
            if (!earliest) break;
            fakeNow = earliest.entry.runAt;
            if (earliest.entry.interval) {
                earliest.entry.runAt += earliest.entry.interval;
            } else {
                timers.delete(earliest.id);
            }
            earliest.entry.fn();
        }
        fakeNow = target;
    }

    const sandbox = {
        console,
        Date: FakeDate,
        Math,
        JSON,
        Set,
        Map,
        Array,
        Object,
        Number,
        String,
        Boolean,
        setTimeout: fakeSetTimeout,
        clearTimeout: fakeClearTimer,
        setInterval: fakeSetInterval,
        clearInterval: fakeClearTimer,
        Imports: {
            get: () => ({
                input: {
                    shortcuts: { register: (s) => { shortcuts.push(s); return () => { }; } },
                    controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                },
                ui: { notify: () => { } },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            onServer: () => { },
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: (url) => (String(url).includes('/hud/') ? 1 : 2),
            on: (id, ev, fn) => viewHandlers.set(`${id}:${ev}`, fn),
            emit: (id, ev, data) => emittedWeb.push({ id, ev, data }),
            showView: (id) => { if (id === 1) hudShown = true; },
            hideView: (id) => { if (id === 1) hudShown = false; },
            isViewVisible: (id) => (id === 1 ? hudShown : false),
            focusView: () => { },
            destroyView: () => { },
        },
        Game: {
            setPauseMenuEnabled: () => { },
            setMenuPageEnabled: () => { },
            setKeySwallowed: () => { },
            _menuTabToggle: () => { },
            _openMap: () => {
                // Simula transicao demorada (~1200ms) no Field Guide antes de marcar mapActive
                fakeSetTimeout(() => {
                    mapActive = true;
                    minimapRegion = 'none';
                }, 1200);
                return { requested: true };
            },
            _closeMap: () => {
                mapActive = false;
                minimapRegion = 'hogsmeade';
            },
            _mapState: () => ({
                uiManager: true,
                mapActive,
                uiShown: mapActive,
                inMenuTransition: false,
                fieldGuideTransition: false,
                activeMenu: mapActive ? 'Map' : 'none',
                possessedClass: 'BP_Student_PlayerPawn_C',
                possessedIsBody: true,
                possessedIsMapPawn: false,
                standInHeld: false,
            }),
            _menuPagesState: () => ({
                uiManager: true,
                open: mapActive,
                uiShown: mapActive,
                inMenuTransition: false,
                fieldGuideTransition: false,
                pauseLock: false,
                tabIndex: mapActive ? 5 : null,
                activeMenu: mapActive ? 'Map' : 'none',
            }),
        },
        Hud: { groups: () => ['minimap', 'status', 'spellbar'], hideGroup: () => { }, showGroup: () => { } },
        Minimap: { state: () => ({ map: minimapRegion, floor: 0 }) },
        Camera: { capture: () => ({ rotation: { yaw: 270 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }), gameplayStat: () => 100, wand: { isEquipped: () => false } },
        World: { lineTrace: () => null },
    };

    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({ hasCharacter: true, house: 'gryffindor', name: 'Teste E' }));
    viewHandlers.get('1:ready')?.();
    clientEvents.get('viccs:ui:hud:spells')?.(JSON.stringify({
        slots: [{ slot: 1, spellId: 'Lumos', name: 'Lumos', cooldownRemainingMs: 4000, cooldownTotalMs: 4000, cooldownEndsAt: fakeNow + 1000 }],
    }));
    assert.equal(hudShown, true, 'HUD deve iniciar visivel apos personagem entrar no mundo');

    // Pressiona M no modo fallback nativo (worldMap 2D desativado): inicia fade-out imediatamente e oculta a view apos ~290ms
    clientEvents.get('viccs:ui:worldmap:data')?.(JSON.stringify({ config: { enabled: false } }));
    const mapBinding = [...shortcuts].reverse().find((s) => s.id === 'native-world-map-open' || s.id === 'native-world-map');
    assert.ok(mapBinding);
    mapBinding.handler('m', 'down');
    assert.ok(emittedWeb.some((e) => e.ev === 'viccs:ui:hud:hide'), 'HUD deve iniciar fade-out imediatamente ao apertar M');

    // Avanca 400ms (apos o fade de 290ms, View ja oculta completamente mesmo antes de mapActive terminar)
    advanceClock(400);
    assert.equal(hudShown, false, 'HUD deve estar totalmente oculta apos concluir o fade enquanto Field Guide/Mapa carrega (400ms)');

    // Avanca para mapa aberto (1600ms) e garante que nenhum poll reexibe a HUD
    advanceClock(1200);
    assert.equal(mapActive, true);
    assert.equal(hudShown, false, 'HUD nao pode aparecer por cima do mapa aberto');

    // Fecha mapa -> HUD volta com cooldown ja expirado limpo
    sandbox.Game._closeMap();
    advanceClock(300);
    assert.equal(hudShown, true, 'HUD deve reaparecer quando o mapa for fechado');
    const lastHudPayload = [...emittedWeb].reverse().find((e) => e.ev === 'viccs:ui:hud:update')?.data;
    assert.equal(lastHudPayload.spells.slots[0].cooldownRemainingMs, 0, 'cooldown expirado durante mapa aberto deve ser zerado');
    assert.equal(lastHudPayload.spells.slots[0].cooldownEndsAt, 0);
});

test('1.64.1.0.0.6c renders illustrated HL parchment/ink minimap without neon oversaturation', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    assert.ok(hudHtml.includes('id="hud-minimap-art"'), 'HUD HTML deve conter canvas dedicado para minimapa ilustrado');

    const cfg = buildHudConfigPayload({ hud: {} });
    assert.equal(cfg.minimapStyle, 'illustrated', 'padrao de minimapStyle deve ser illustrated');
    assert.equal(buildHudConfigPayload({ hud: { minimapStyle: 'RAW' } }).minimapStyle, 'raw');
    assert.equal(buildHudConfigPayload({ hud: { minimapStyle: 'unknown' } }).minimapStyle, 'illustrated');

    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const elements = new Map();
    const winListeners = new Map();
    const w = 32;
    const h = 32;
    const artBuffer = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const insideWall = x >= 10 && x <= 20 && y >= 10 && y <= 20;
            const isTorchPatch = x >= 2 && x <= 5 && y >= 2 && y <= 5;
            // Terreno natural + bloco arquitetonico + ponto quente de tocha (<8% para nao acionar filtro anti-flash)
            artBuffer[idx] = isTorchPatch ? 255 : (insideWall ? 40 : 76);
            artBuffer[idx + 1] = isTorchPatch ? 108 : (insideWall ? 45 : 88);
            artBuffer[idx + 2] = isTorchPatch ? 14 : (insideWall ? 52 : 64);
            artBuffer[idx + 3] = 255;
        }
    }

    function mkEl(tag = 'div', id = '') {
        const classes = new Set();
        const el = {
            id,
            width: w,
            height: h,
            style: { setProperty() { } },
            dataset: {},
            children: [],
            textContent: '',
            src: '',
            className: '',
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
                contains: (c) => classes.has(c),
            },
            setAttribute: () => { },
            getAttribute: () => null,
            append: (...n) => el.children.push(...n),
            appendChild: (n) => { el.children.push(n); return n; },
            addEventListener: () => { },
            querySelector: () => null,
            querySelectorAll: () => [],
            getContext: () => ({
                clearRect: () => { },
                fillRect: () => { },
                beginPath: () => { },
                moveTo: () => { },
                lineTo: () => { },
                arc: () => { },
                stroke: () => { },
                fill: () => { },
                closePath: () => { },
                drawImage: () => { },
                getImageData: () => ({ data: artBuffer }),
                putImageData: (frame) => {
                    artBuffer.set(frame.data);
                },
            }),
        };
        if (id) elements.set(id, el);
        return el;
    }

    class FakeImage {
        set src(val) {
            this._src = val;
            if (typeof this.onload === 'function') this.onload();
        }
    }

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        Float32Array,
        Image: FakeImage,
        setTimeout: () => 1,
        clearTimeout: () => { },
        callEvent: () => { },
        document: {
            documentElement: mkEl('html'),
            getElementById: (id) => elements.get(id) || mkEl('div', id),
            createElement: (tag) => mkEl(tag),
        },
    };
    sandbox.window = { ...sandbox, addEventListener: (ev, fn) => winListeners.set(ev, fn) };
    sandbox.self = sandbox.window;

    vm.runInNewContext(hudApp, sandbox, { filename: 'viccs-ui/ui/hud/app.js' });
    winListeners.get('viccs:ui:hud:update')?.({
        detail: {
            visible: true,
            minimapStyle: 'illustrated',
            minimapImage: 'data:image/png;base64,FAKE_NEON_CAPTURE',
            cameraYaw: 90,
            needs: { health: 100, maxHealth: 100, mana: 100, manaMax: 100, hunger: 100, thirst: 100 },
        },
    });

    assert.equal(elements.get('hud-minimap-art').classList.contains('hidden'), false, 'canvas ilustrado deve estar visivel');
    assert.equal(elements.get('hud-minimap-img').classList.contains('hidden'), true, 'imagem crua de camera deve permanecer oculta no modo ilustrado');

    // Ponto de tocha laranja neon (offset 2,2 -> (255,108,14), chroma 241) deve ser suavizado para pergaminho sem saturacao estourada
    const torchIdx = (2 * w + 2) * 4;
    const r = artBuffer[torchIdx];
    const g = artBuffer[torchIdx + 1];
    const b = artBuffer[torchIdx + 2];
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    assert.ok(chroma < 85, `chroma ilustrado deve ser contido (<85), recebido ${chroma} (${r},${g},${b})`);
});

test('seating catalog (viccs-seating.json) validates all HL animations against hmp-emotes, resolves directions, and tracks occupancy', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const {
        normalizeYawDeg,
        rotateLocalOffset,
        resolveSeatProfile,
        buildSeatingEyeCandidates,
        SeatingOccupancyTracker,
    } = require('../server/seating');

    const defaultSeating = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/seating.default.json'), 'utf8'));
    const dataSeating = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-seating.json'), 'utf8'));
    assert.deepEqual(dataSeating, defaultSeating, 'server/data/viccs-seating.json deve acompanhar seating.default.json');

    const emoteAssets = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../hmp-emotes/dist/emote_assets.json'), 'utf8'));
    const validClips = new Set();
    for (const [folder, rows] of Object.entries(emoteAssets.poses || {})) {
        for (const row of rows) {
            const name = String(row).split('|')[0];
            validClips.add(`/Game/${folder}/${name}.${name}`);
        }
    }

    for (const [catName, cat] of Object.entries(defaultSeating.categories)) {
        for (const phase of ['enter', 'loop', 'exit']) {
            if (!cat[phase]) continue;
            for (const [genderKey, clipPath] of Object.entries(cat[phase])) {
                assert.equal(validClips.has(clipPath), true, `Clip inexistente em ${catName}.${phase}.${genderKey}: ${clipPath}`);
            }
        }
    }

    // Vetor rotacionado: yaw 90 (+Y forward, -X right)
    const rot90 = rotateLocalOffset({ forward: 100, right: 50, z: 0 }, 90);
    assert.equal(Math.round(rot90.x), -50);
    assert.equal(Math.round(rot90.y), 100);
    assert.equal(normalizeYawDeg(270), -90);

    // 1. Cama default -> Deitar com animacoes femininas e exitPosition ao lado
    const bedProfile = resolveSeatProfile({
        key: 'HW_Gryffindor:Bed_01.Station#0',
        position: { x: 1000, y: 2000, z: 300 },
        yaw: 90,
        bed: true,
        propType: 'bed',
        mesh: '/Game/Gameplay/Stations/Bed/Props/SM_Bed_HM_Twin_B.SM_Bed_HM_Twin_B',
    }, defaultSeating, { gender: 'female' });
    assert.equal(bedProfile.action, 'lie');
    assert.equal(bedProfile.verb, 'Deitar');
    assert.equal(bedProfile.yaw, 90);
    assert.ok(bedProfile.enterClip.includes('STUF_STN_SIT_Bed_Enter_R_anm'));
    assert.ok(bedProfile.loopClip.includes('Sleeping'));
    assert.equal(Math.round(bedProfile.exitPosition.x), 905);

    // 2. Carteira escolar -> Sentar na Carteira
    const deskProfile = resolveSeatProfile({
        key: 'HW_Potions:Desk_04.Station#0',
        position: { x: 1200, y: 2100, z: 300 },
        yaw: 180,
        bed: false,
        propType: 'studydesk',
        mesh: '/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_TableChair_C.SM_HW_TableChair_C',
    }, defaultSeating, { gender: 'male' });
    assert.equal(deskProfile.action, 'sit');
    assert.equal(deskProfile.verb, 'Sentar na Carteira');
    assert.equal(deskProfile.yaw, 180);
    assert.ok(deskProfile.loopClip.includes('Desk_Idle_Standard'));

    // 3. Station de standing nao vira assento
    const standIgnored = resolveSeatProfile({
        key: 'HW:Guard_01.Station#0',
        position: { x: 1000, y: 2000, z: 300 },
        yaw: 0,
        propType: 'stand1p',
    }, defaultSeating);
    assert.equal(standIgnored, null);

    // 4. Ocupacao por outro jogador bloqueia assento ate liberar
    const tracker = new SeatingOccupancyTracker();
    const rawSeats = [{
        key: 'HW_Potions:Desk_04.Station#0',
        position: { x: 1200, y: 2100, z: 300 },
        yaw: 180,
        propType: 'studydesk',
        mesh: '/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_TableChair_C.SM_HW_TableChair_C',
    }];
    const c1 = buildSeatingEyeCandidates({
        seats: rawSeats,
        config: defaultSeating,
        playerId: 1,
        playerPos: { x: 1180, y: 2100, z: 300 },
        tracker,
    });
    assert.equal(c1.length, 1);
    assert.equal(c1[0].blocked, false);
    assert.equal(c1[0].position.z, 342, 'reticula aponta altura do assento sem alterar floor z do anchor');
    assert.equal(c1[0].seatAction.position.z, 300);

    assert.equal(tracker.claim(1, c1[0].seatAction), true);
    const c2 = buildSeatingEyeCandidates({
        seats: rawSeats,
        config: defaultSeating,
        playerId: 2,
        playerPos: { x: 1180, y: 2100, z: 300 },
        tracker,
    });
    assert.equal(c2[0].blocked, true);

    tracker.releasePlayer(1);
    const c2After = buildSeatingEyeCandidates({
        seats: rawSeats,
        config: defaultSeating,
        playerId: 2,
        playerPos: { x: 1180, y: 2100, z: 300 },
        tracker,
    });
    assert.equal(c2After[0].blocked, false);
});

test('viccs-ui client collects LevelObjects.seats on Alt Eye scan, anchors with facing yaw, plays clips, and stands up cleanly', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    let fakeNow = 20000;
    let nextTimer = 1;
    const timers = new Map();
    const shortcuts = [];
    const clientEvents = new Map();
    const emittedServer = [];
    const playedClips = [];
    const anchors = [];
    const releasedAnchors = [];
    let stopEmoteCount = 0;
    const keysDown = new Set();

    class FakeDate extends Date {
        static now() { return fakeNow; }
    }
    function advance(ms) {
        const end = fakeNow + ms;
        while (true) {
            let next = null;
            for (const [id, item] of timers.entries()) {
                if (item.at <= end && (!next || item.at < next.item.at)) next = { id, item };
            }
            if (!next) break;
            fakeNow = next.item.at;
            if (next.item.interval) next.item.at += next.item.interval;
            else timers.delete(next.id);
            next.item.fn();
        }
        fakeNow = end;
    }

    const sandbox = {
        console,
        Date: FakeDate,
        Math,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        setTimeout: (fn, ms = 0) => {
            const id = nextTimer++;
            timers.set(id, { fn, at: fakeNow + Number(ms || 0), interval: null });
            return id;
        },
        clearTimeout: (id) => timers.delete(id),
        setInterval: (fn, ms = 16) => {
            const id = nextTimer++;
            timers.set(id, { fn, at: fakeNow + Number(ms || 16), interval: Math.max(1, Number(ms || 16)) });
            return id;
        },
        clearInterval: (id) => timers.delete(id),
        Imports: {
            get: () => ({
                input: {
                    shortcuts: { register: (s) => { shortcuts.push(s); return () => { }; } },
                    controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                },
                ui: { notify: () => { } },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: (ev, raw) => emittedServer.push({ ev, data: raw ? JSON.parse(raw) : {} }),
        },
        Web: { createView: () => 1, on: () => { }, emit: () => { }, showView: () => { }, hideView: () => { }, isViewVisible: () => false, focusView: () => { }, destroyView: () => { } },
        Game: { setPauseMenuEnabled: () => { }, setMenuPageEnabled: () => { }, setKeySwallowed: () => { }, areControlsLocked: () => false },
        Chat: { isUIVisible: () => false },
        Hud: { groups: () => [], hideGroup: () => { }, showGroup: () => { } },
        Key: { isDown: (k) => keysDown.has(String(k).toLowerCase()) },
        Camera: { capture: () => ({ position: { x: 100, y: 100, z: 220 }, rotation: { pitch: -10, yaw: 90 } }) },
        World: { lineTrace: () => ({ levelObjectKey: 'HW:Chair_01', position: { x: 100, y: 240, z: 140 } }) },
        LevelObjects: {
            seats: () => ([{
                key: 'HW:Chair_01.Station#0',
                station: 'Station',
                index: 0,
                position: { x: 100, y: 240, z: 100 },
                yaw: 180,
                bed: false,
                propType: 'studydesk',
                mesh: '/Game/Gameplay/Stations/Desk/StudyDesk/Props/SM_HW_TableChair_C.SM_HW_TableChair_C',
                distance: 140,
            }]),
            objects: () => [],
            describe: () => null,
        },
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 100, z: 100 }),
            anchor: (opts) => { anchors.push(opts); return true; },
            releaseAnchor: (exitPos) => { releasedAnchors.push(exitPos); return true; },
            playClip: (clip, opts) => { playedClips.push({ clip, opts }); return true; },
            stopEmote: () => { stopEmoteCount++; },
            gameplayStat: () => 100,
            wand: { isEquipped: () => false },
        },
    };

    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });
    const altShortcut = shortcuts.find((s) => s.id === 'magic-eye');
    assert.ok(altShortcut);
    altShortcut.handler('alt', 'down');

    const eyeQuery = emittedServer.find((e) => e.ev === 'viccs:ui:eye:query');
    assert.ok(eyeQuery);
    assert.equal(eyeQuery.data.localSeats.length, 1);
    assert.equal(eyeQuery.data.localSeats[0].key, 'HW:Chair_01.Station#0');
    assert.equal(eyeQuery.data.localSeats[0].yaw, 180);

    // Servidor aprova e envia viccs:ui:seating:start
    clientEvents.get('viccs:ui:seating:start')?.(JSON.stringify({
        seatKey: 'HW:Chair_01.Station#0',
        action: 'sit',
        label: 'Carteira Escolar',
        position: { x: 100, y: 240, z: 100 },
        exitPosition: { x: 155, y: 290, z: 100 },
        yaw: 180,
        enterClip: '/Game/Animation/Human/Stations/Sitting/STU_STN_SIT_Desk_MMI_Study_Enter_Short_ANM.STU_STN_SIT_Desk_MMI_Study_Enter_Short_ANM',
        enterDurationMs: 800,
        loopClip: '/Game/Animation/Human/Stations/Sitting/STU_STN_SIT_Desk_Idle_Standard_v2_LOOP_ANM.STU_STN_SIT_Desk_Idle_Standard_v2_LOOP_ANM',
        exitClip: '/Game/Animation/Human/Stations/Sitting/STU_STN_SIT_Desk_SOC_Convo_Exit2P_A1_Short_ANM.STU_STN_SIT_Desk_SOC_Convo_Exit2P_A1_Short_ANM',
        exitDurationMs: 700,
        lockSpells: true,
        alignCamera: false,
    }));

    assert.equal(anchors.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(anchors[0])), { x: 100, y: 240, z: 100, yaw: 180, camera: false, seated: true });
    assert.ok(playedClips[0].clip.includes('Study_Enter_Short_ANM'));

    advance(900);
    assert.ok(playedClips.some((p) => p.clip.includes('Desk_Idle_Standard') && p.opts?.loop === true && p.opts?.hold === true));

    // Pressiona Espaco para levantar apos grace period (cancelamento imediato)
    keysDown.add('space');
    advance(60);
    assert.equal(stopEmoteCount, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(releasedAnchors[0])), { x: 155, y: 290, z: 100 });
    assert.equal(emittedServer.some((e) => e.ev === 'viccs:ui:seating:ended'), true);
});

test('1.64.1.0.0.6e Proximity Voice controller enforces server ranges, dead mute, and tier metadata cleanly', () => {
    const {
        normalizeVoiceConfig,
        getVoiceTierMeta,
        buildVoiceConfigPayload,
        createVoiceController,
    } = require('../server/voice');

    const cfg = normalizeVoiceConfig({
        voice: {
            enabled: true,
            pushToTalkKey: 'v',
            cycleTierKey: 'f3',
            rangesCm: { whisper: 300, normal: 700, shout: 1500 },
        },
    });
    assert.equal(cfg.pushToTalkKey, 'v');
    assert.equal(cfg.cycleTierKey, 'f3');
    assert.equal(getVoiceTierMeta(0, cfg).rangeMeters, 3);
    assert.equal(getVoiceTierMeta(2, cfg).rangeMeters, 15);
    assert.equal(buildVoiceConfigPayload(cfg).tiers[2].label, 'Gritar');

    const serverCalls = [];
    const emittedPlayer = [];
    const emittedAll = [];
    const eventHandlers = new Map();
    const player = {
        id: 21,
        connected: true,
        emit: (ev, raw) => emittedPlayer.push({ ev, data: JSON.parse(raw) }),
    };

    let currentTier = 1;
    let isMuted = false;

    const controller = createVoiceController({
        config: { voice: cfg },
        playerManager: { getById: (id) => (Number(id) === 21 ? player : null) },
        voiceApi: {
            setRange: (r) => serverCalls.push(['setRange', r]),
            setTierRange: (t, r) => serverCalls.push(['setTierRange', t, r]),
            getPlayerTier: () => currentTier,
            isPlayerTalking: () => false,
            isPlayerMuted: () => isMuted,
            isPlayerDeaf: () => false,
            isPlayerVoiceEnabled: () => true,
            setPlayerTier: (_p, t) => { currentTier = t; },
            setPlayerMuted: (_p, m) => {
                isMuted = Boolean(m);
                serverCalls.push(['setPlayerMuted', isMuted]);
            },
        },
        events: {
            on: (name, fn) => eventHandlers.set(name, fn),
            onClient: () => { },
            emitAllClients: (ev, raw) => emittedAll.push({ ev, data: JSON.parse(raw) }),
        },
        logger: { info: () => { }, warn: () => { } },
    });

    controller.start();
    assert.deepEqual(serverCalls.slice(0, 4), [
        ['setRange', 700],
        ['setTierRange', 0, 300],
        ['setTierRange', 1, 0],
        ['setTierRange', 2, 1500],
    ]);

    eventHandlers.get('playerVoiceTierChange')(player, 2);
    assert.equal(emittedPlayer.at(-1).ev, 'viccs:ui:voice:state');
    assert.equal(emittedPlayer.at(-1).data.tier, 2);
    assert.equal(emittedPlayer.at(-1).data.rangeMeters, 15);

    eventHandlers.get('playerVoiceStart')(player);
    assert.equal(emittedAll.at(-1).ev, 'viccs:ui:voice:peerTalking');
    assert.equal(emittedAll.at(-1).data.talking, true);

    eventHandlers.get('playerDied')(player);
    assert.equal(isMuted, true);

    eventHandlers.get('viccs:admin:playerRevived')({ playerId: 21 });
    assert.equal(isMuted, false);
});

test('1.64.1.0.0.6e client Voice shortcut cycles proximity, syncs HUD pill animations, and renders voice UI cleanly', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const shortcuts = [];
    const clientEvents = new Map();
    const emittedServer = [];
    const webEmitted = [];
    const voiceCalls = [];
    const nametagCalls = [];
    let currentTier = 1;

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        Map,
        Set,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        input: {
                            controls: { held: () => false, acquire: () => ({ release() { } }) },
                            shortcuts: {
                                register: (def) => {
                                    shortcuts.push(def);
                                    return () => { };
                                },
                            },
                        },
                    };
                }
                if (name === 'hmp-audio') {
                    return { sounds: { play: () => true } };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: (ev, raw) => emittedServer.push({ ev, data: JSON.parse(raw || '{}') }),
        },
        Web: {
            createView: () => 5,
            on: (id, ev, fn) => {
                if (ev === 'ready' && id === 5) fn();
            },
            emit: (_id, ev, data) => webEmitted.push({ ev, data }),
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Game: { notify: () => { } },
        Voice: {
            setEnabled: (v) => voiceCalls.push(['setEnabled', v]),
            setTransmitMode: (m) => voiceCalls.push(['setTransmitMode', m]),
            setPushToTalkKey: (k) => voiceCalls.push(['setPushToTalkKey', k]),
            setPushToTalkReleaseDelay: (ms) => voiceCalls.push(['setPushToTalkReleaseDelay', ms]),
            setNoiseSuppression: (b) => voiceCalls.push(['setNoiseSuppression', b]),
            setVolume: (v) => voiceCalls.push(['setVolume', v]),
            hasMicrophone: () => true,
            isEnabled: () => true,
            getTier: () => currentTier,
            setTier: (t) => {
                currentTier = t;
                voiceCalls.push(['setTier', t]);
            },
            isTalking: () => true,
            getInputLevel: () => 0.72,
        },
        Nametags: {
            setLabel: (id, label) => nametagCalls.push(['set', id, label]),
            clearLabel: (id) => nametagCalls.push(['clear', id]),
        },
        LocalPlayer: { gameplayStat: () => 100, wand: { isEquipped: () => false } },
    };

    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({ hasCharacter: true, name: 'Coelho', house: 'slytherin' }));
    clientEvents.get('viccs:ui:voice:config')?.(JSON.stringify({
        enabled: true,
        pushToTalkKey: 'v',
        cycleTierKey: 'f3',
        muteToggleKey: 'f8',
        transmitMode: 'pushToTalk',
        releaseDelayMs: 180,
        noiseSuppression: true,
        defaultVolume: 1,
        defaultTier: 1,
        showNametagIndicator: true,
        tiers: {
            0: { id: 'whisper', label: 'Sussurro', shortLabel: 'Sussurro', rangeCm: 300, rangeMeters: 3 },
            1: { id: 'normal', label: 'Voz Normal', shortLabel: 'Normal', rangeCm: 700, rangeMeters: 7 },
            2: { id: 'shout', label: 'Gritar', shortLabel: 'Grito', rangeCm: 1500, rangeMeters: 15 },
        },
    }));

    const cycleShortcut = shortcuts.find((s) => s.id === 'voice-tier-cycle');
    assert.ok(cycleShortcut);
    cycleShortcut.handler('f3', 'down');
    assert.equal(currentTier, 2);
    assert.ok(voiceCalls.some((c) => c[0] === 'setTier' && c[1] === 2));
    assert.ok(emittedServer.some((e) => e.ev === 'viccs:ui:voice:tierRequest' && e.data.tier === 2));

    clientEvents.get('voiceStart')?.();
    const lastHud = webEmitted.filter((e) => e.ev === 'viccs:ui:hud:update').at(-1);
    assert.ok(lastHud?.data?.voice);
    assert.equal(lastHud.data.voice.tier, 2);
    assert.equal(lastHud.data.voice.talking, true);
    assert.equal(lastHud.data.voice.rangeMeters, 15);
    assert.equal(lastHud.data.voice.switching, true);
    assert.ok(lastHud.data.voice.inputLevel >= 0.7);

    clientEvents.get('viccs:ui:voice:peerTalking')?.(JSON.stringify({ playerId: 99, talking: true, tier: 0 }));
    clientEvents.get('viccs:ui:voice:peerTalking')?.(JSON.stringify({ playerId: 99, talking: false }));
    assert.deepEqual(nametagCalls, [
        ['set', 99, '(( sussurrando ))'],
        ['clear', 99],
    ]);

    clientEvents.get('resourceStop')?.('viccs-ui');

    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    const hudApp = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    assert.match(hudHtml, /id="hud-voice-pill"/);
    assert.match(hudHtml, /id="hud-voice-tier-key"/);
    assert.match(hudCss, /\.hud-voice-pill\.is-talking/);
    assert.match(hudCss, /@keyframes voicePulseRing/);
    assert.match(hudCss, /@keyframes voiceTierSwitch/);
    assert.match(hudApp, /function renderVoiceHud/);
    assert.match(hudApp, /--voice-level/);
});

test('1.64.1.0.0.6f Logout ritual renders centered magical countdown overlay and uses callEvent(ready) without mp.trigger', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const logoutHtml = fs.readFileSync(path.join(__dirname, '../ui/logout/index.html'), 'utf8');
    const logoutCss = fs.readFileSync(path.join(__dirname, '../ui/logout/styles.css'), 'utf8');
    const logoutApp = fs.readFileSync(path.join(__dirname, '../ui/logout/app.js'), 'utf8');
    const uiClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    assert.match(logoutHtml, /id="logout-seconds"/);
    assert.match(logoutHtml, /id="logout-title"/);
    assert.match(logoutCss, /\.logout-stage\s*\{[^}]*align-items:\s*center;[^}]*justify-content:\s*center;/s);
    assert.match(logoutCss, /@keyframes logoutSecondTick/);
    assert.doesNotMatch(logoutApp, /mp\.trigger/);
    assert.match(logoutApp, /callEvent\s*\(/);
    assert.match(uiClient, /pendingLogoutState/);

    const calls = [];
    const listeners = new Map();
    const els = {};
    const makeEl = (id) => {
        const el = {
            id,
            textContent: '',
            style: {},
            attrs: {},
            classList: {
                _set: new Set(),
                add(...c) { c.forEach((x) => this._set.add(x)); },
                remove(...c) { c.forEach((x) => this._set.delete(x)); },
                contains(x) { return this._set.has(x); },
            },
            setAttribute(k, v) { this.attrs[k] = String(v); },
            replaceWith() { },
            offsetWidth: 10,
        };
        els[id] = el;
        return el;
    };
    const sandbox = {
        callEvent: (ev, raw) => calls.push({ ev, raw }),
        document: {
            documentElement: { setAttribute() { } },
            getElementById: (id) => els[id] || makeEl(id),
        },
        window: {
            addEventListener: (ev, fn) => listeners.set(ev, fn),
            ViccsOrnaments: null,
        },
        Math,
        Number,
        String,
        JSON,
    };
    vm.runInNewContext(logoutApp, sandbox, { filename: 'viccs-ui/ui/logout/app.js' });
    assert.equal(calls[0]?.ev, 'ready');

    listeners.get('viccs:ui:logout:state')?.({
        detail: {
            visible: true,
            status: 'counting',
            totalSeconds: 10,
            remainingSeconds: 7,
            title: 'Desconectando com Segurança',
            subtitle: 'Seu bruxo repousa em meditação.',
            house: 'ravenclaw',
        },
    });
    assert.equal(els['logout-seconds'].textContent, '7');
    assert.equal(els['logout-stage'].classList.contains('hidden'), false);
    assert.equal(els['logout-seconds'].classList.contains('is-ticking'), true);
});

test('1.64.1.0.0.6g Seating covers expanded HL furniture catalog, LevelObjects.near + direction probing, and immediate Space stand-up', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const { normalizeRawSeat, resolveSeatProfile, computeFallbackYaw } = require('../server/seating');
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/seating.default.json'), 'utf8'));
    const dataCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../data/viccs-seating.json'), 'utf8'));
    assert.deepEqual(dataCfg, cfg);
    assert.ok(cfg.settings.standGraceMs <= 250);
    assert.ok(Object.keys(cfg.propTypes).length >= 60);
    assert.ok(Object.keys(cfg.models).length >= 50);

    // 1) Native LevelSeat schema uses kind/prop/dist (ArcaneMP 1.64.1)
    const nativeBed = normalizeRawSeat({
        key: 'dorm_bed#0',
        kind: 'bed',
        prop: 'SM_HW_Dorm_FourPoster_Bed',
        dist: 95,
        position: { x: 1000, y: 2000, z: 500 },
        yaw: 180,
    });
    assert.equal(nativeBed.bed, true);
    assert.equal(nativeBed.propType, 'bed');
    const bedProfile = resolveSeatProfile(nativeBed, cfg);
    assert.equal(bedProfile.action, 'lie');

    // 2) Fallback orientation prefers open probeYaw over player vector, and computes bed long axis vs bench short axis
    assert.equal(computeFallbackYaw(
        normalizeRawSeat({ key: 'p1', position: { x: 500, y: 500, z: 100 }, probeYaw: 90 }),
        { x: 300, y: 500, z: 100 },
        'chair'
    ), 90);
    assert.equal(computeFallbackYaw(
        normalizeRawSeat({
            key: 'b1',
            position: { x: 500, y: 500, z: 100 },
            bounds: { boxExtent: { x: 110, y: 45, z: 60 } },
        }),
        { x: 250, y: 520, z: 100 },
        'bed'
    ), 0);
    assert.equal(computeFallbackYaw(
        normalizeRawSeat({
            key: 'bench1',
            position: { x: 500, y: 500, z: 100 },
            bounds: { boxExtent: { x: 120, y: 38, z: 45 } },
        }),
        { x: 510, y: 690, z: 100 },
        'bench'
    ), 90);

    // 3) Client uses LevelObjects.near + Hmp.input.shortcuts & Key.bind for immediate Space stand-up
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.match(clientSrc, /LevelObjects\.near/);
    assert.match(clientSrc, /seating-stand-/);

    const serverEvents = new Map();
    const shortcuts = new Map();
    const keyBinds = new Map();
    const emittedServer = [];
    let stopEmoteCount = 0;
    const releasedAnchors = [];
    let fakeNow = 50000;
    const hmpLib = {
        logger: { create: () => ({ info: () => { }, warn: () => { }, error: () => { }, debug: () => { } }) },
        input: {
            controls: { hold: () => { }, release: () => { }, held: () => true },
            shortcuts: {
                register: (def) => {
                    shortcuts.set(def.id, def);
                    return () => shortcuts.delete(def.id);
                },
            },
        },
    };
    const sandbox = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Set,
        Map,
        JSON,
        Date: { now: () => fakeNow },
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        Imports: { get: (name) => (name === 'hmp-lib' ? hmpLib : null), hmpLib },
        Events: {
            onServer: (ev, fn) => serverEvents.set(ev, fn),
            on: (ev, fn) => serverEvents.set(ev, fn),
            emitServer: (ev, raw) => emittedServer.push({ ev, raw }),
            emit: () => { },
        },
        Web: { createView: () => 1, showView: () => { }, hideView: () => { }, focusView: () => { }, emit: () => { } },
        Game: { isHUDReady: () => true, areControlsLocked: () => true },
        Key: {
            isDown: () => false,
            bind: (k, st, fn) => {
                keyBinds.set(`${k}:${st}`, typeof st === 'function' ? st : fn);
                return () => keyBinds.delete(`${k}:${st}`);
            },
        },
        Hmp: hmpLib,
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 50 }),
            anchor: () => true,
            releaseAnchor: (p) => releasedAnchors.push(p),
            playClip: () => true,
            stopEmote: () => { stopEmoteCount += 1; },
        },
        UI: { playSound: () => { } },
        Voice: { getState: () => ({}), setTier: () => { } },
        LevelObjects: { near: () => [], seats: () => [] },
    };
    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });
    serverEvents.get('viccs:ui:seating:config')?.(JSON.stringify(cfg.settings));
    serverEvents.get('viccs:ui:seating:start')?.(JSON.stringify({
        seatKey: 'chair_1',
        action: 'sit',
        label: 'Cadeira',
        position: { x: 200, y: 200, z: 50 },
        exitPosition: { x: 170, y: 200, z: 50 },
        yaw: 0,
        loopClip: 'SIT_CHAIR_LOOP',
        exitClip: 'EXIT_CHAIR',
        enterDurationMs: 0,
        exitDurationMs: 0,
    }));

    fakeNow += 300;
    const spaceShortcut = shortcuts.get('seating-stand-space');
    assert.ok(spaceShortcut && spaceShortcut.when() === true);
    spaceShortcut.handler();
    assert.equal(stopEmoteCount, 1);
    assert.equal(releasedAnchors.length, 1);
    assert.ok(emittedServer.some((e) => e.ev === 'viccs:ui:seating:ended'));
});

test('1.64.1.0.0.7b Seating Spacebar stands up even when Chat.isUIVisible() is always true (ArcaneMP FW), and hmp-emotes detaches on Spacebar', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/seating.default.json'), 'utf8'));
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const emotesSrc = fs.readFileSync(path.resolve(__dirname, '../../hmp-emotes/dist/client.js'), 'utf8');

    const serverEvents = new Map();
    const emittedServer = [];
    const emittedLocal = [];
    const shortcuts = new Map();
    const activeIntervals = new Set();
    const activeTimeouts = new Set();
    let fakeNow = 2000;
    let stopEmoteCount = 0;
    let finishActivityCount = 0;
    const releasedAnchors = [];
    let chatTyping = false;

    const hmpLib = {
        input: {
            controls: { held: () => false, acquire: () => ({ release: () => { } }) },
            shortcuts: {
                register: (def) => { shortcuts.set(def.id, def); return () => shortcuts.delete(def.id); },
                isDown: () => false,
            },
        },
    };
    const sandbox = {
        console,
        Date: { now: () => fakeNow },
        setTimeout: (fn, ms) => {
            const id = setTimeout(() => { activeTimeouts.delete(id); fn(); }, ms);
            activeTimeouts.add(id);
            return id;
        },
        clearTimeout: (id) => { activeTimeouts.delete(id); clearTimeout(id); },
        setInterval: (fn, ms) => {
            const id = setInterval(fn, ms);
            activeIntervals.add(id);
            return id;
        },
        clearInterval: (id) => { activeIntervals.delete(id); clearInterval(id); },
        Imports: { get: (name) => (name === 'hmp-lib' ? hmpLib : null), hmpLib },
        Events: {
            onServer: (ev, fn) => serverEvents.set(ev, fn),
            on: (ev, fn) => serverEvents.set(ev, fn),
            emitServer: (ev, raw) => emittedServer.push({ ev, raw }),
            emit: (ev, raw) => emittedLocal.push({ ev, raw }),
        },
        Web: { createView: () => 1, showView: () => { }, hideView: () => { }, focusView: () => { }, emit: () => { } },
        Game: { isHUDReady: () => true, areControlsLocked: () => true },
        Chat: {
            isUIVisible: () => true,
            isInputActive: () => chatTyping,
        },
        Key: { isDown: () => false, bind: () => () => { } },
        Hmp: hmpLib,
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 50 }),
            anchor: () => true,
            releaseAnchor: (p) => releasedAnchors.push(p),
            playClip: () => true,
            playAbility: () => true,
            startActivity: () => true,
            finishActivity: () => { finishActivityCount += 1; },
            stopEmote: () => { stopEmoteCount += 1; },
            emotePreview: () => ({ ok: true }),
            restorePlayerInput: () => { },
            stopPlayerInput: () => { },
        },
        UI: { playSound: () => { } },
        Voice: { getState: () => ({}), setTier: () => { } },
        LevelObjects: { near: () => [], seats: () => [] },
        Exports: { register: () => { } },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });
    serverEvents.get('viccs:ui:seating:config')?.(JSON.stringify(cfg.settings));
    serverEvents.get('viccs:ui:seating:start')?.(JSON.stringify({
        seatKey: 'bed_1',
        action: 'lie',
        label: 'Cama',
        position: { x: 200, y: 200, z: 50 },
        exitPosition: { x: 170, y: 200, z: 50 },
        yaw: 0,
        loopClip: 'BED_LOOP',
        exitClip: 'BED_EXIT',
        enterDurationMs: 0,
        exitDurationMs: 0,
    }));

    fakeNow += 300;
    const spaceShortcut = shortcuts.get('seating-stand-space');
    assert.ok(spaceShortcut, 'atalho seating-stand-space deve estar registrado');
    assert.equal(spaceShortcut.when(), true, 'Chat.isUIVisible() = true NÃO deve bloquear Espaço');

    chatTyping = true;
    assert.equal(spaceShortcut.when(), false, 'Chat.isInputActive() = true deve bloquear Espaço');
    chatTyping = false;
    assert.equal(spaceShortcut.when(), true);

    spaceShortcut.handler();
    assert.equal(stopEmoteCount, 1);
    assert.equal(finishActivityCount, 1);
    assert.equal(releasedAnchors.length, 1);
    assert.ok(emittedServer.some((e) => e.ev === 'viccs:ui:seating:ended'));
    assert.ok(emittedLocal.some((e) => e.ev === 'hmp-emotes:stop'));

    // Também valida o desprendimento de emote ativo no hmp-emotes via Espaço
    const emoteEvents = new Map();
    const emoteShortcuts = new Map();
    const emoteSandbox = {
        ...sandbox,
        Events: {
            onServer: (ev, fn) => emoteEvents.set(ev, fn),
            on: (ev, fn) => emoteEvents.set(ev, fn),
            emitServer: (ev, raw) => emittedServer.push({ ev, raw }),
            emit: (ev, raw) => emittedLocal.push({ ev, raw }),
        },
        Imports: {
            get: () => ({
                input: {
                    controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                    shortcuts: {
                        register: (def) => { emoteShortcuts.set(def.id, def); return () => emoteShortcuts.delete(def.id); },
                        isDown: () => false,
                    },
                },
            }),
        },
    };
    vm.runInNewContext(emotesSrc, emoteSandbox, { filename: 'hmp-emotes/dist/client.js' });
    emoteEvents.get('hmp-emotes:play')?.(JSON.stringify({ path: '/Game/Test/Pose.Pose', kind: 'pose' }));
    fakeNow += 250;
    const detachShortcut = emoteShortcuts.get('emote-detach-space');
    assert.ok(detachShortcut && detachShortcut.when() === true);
    detachShortcut.handler();
    assert.equal(stopEmoteCount, 2);
    assert.equal(finishActivityCount, 2);
    assert.equal(releasedAnchors.length, 2);
    for (const id of activeIntervals) clearInterval(id);
    for (const id of activeTimeouts) clearTimeout(id);
});

test('1.64.1.0.0.6h Seating places beds on top of mattress, fallback chairs at floor AnimStart, ignores walls/stairs fallback, and pauses MapCapture during teleport', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const { normalizeRawSeat, resolveSeatProfile } = require('../server/seating');
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/seating.default.json'), 'utf8'));

    // 1) chair uses pure Station clip (not 0,0-centered AnimForge) and walls/stairs excluded
    assert.ok(cfg.categories.chair.loop.male.includes('/Stations/Sitting/'));
    assert.ok(cfg.settings.excludePropTypes.includes('wall'));
    assert.ok(cfg.settings.excludePropTypes.includes('stairs'));

    // 2) Fallback wall/stairs candidate rejected by solver; fallback chair uses floorZ + front AnimStart offset
    const ignoredWall = resolveSeatProfile({
        key: 'wall_fallback',
        position: { x: 100, y: 100, z: 200 },
        propType: 'wall',
        fromObjectFallback: true,
    }, cfg);
    assert.equal(ignoredWall, null);

    const fbChair = resolveSeatProfile(normalizeRawSeat({
        key: 'fb_chair',
        position: { x: 500, y: 500, z: 540 },
        bounds: { origin: { x: 500, y: 500, z: 540 }, boxExtent: { x: 30, y: 30, z: 45 } },
        mesh: 'SM_HW_L_Chair_C',
        fromObjectFallback: true,
        probeYaw: 0,
        surfaceZ: 548,
        roomFloorZ: 500,
    }), cfg);
    assert.ok(fbChair);
    assert.equal(fbChair.position.z, 500, 'fallback chair anchor Z must be roomFloorZ, never cushion surfaceZ');
    assert.equal(fbChair.position.x, 544, 'fallback chair anchor XY must sit in front along AnimStart (+44cm)');

    // 3) Bed (even native LevelSeat with mattressZ & bounds) centers on bed at mattress height with Laying loop
    const nativeBedWithBounds = resolveSeatProfile(normalizeRawSeat({
        key: 'native_dorm_bed#0',
        kind: 'bed',
        prop: 'SM_HW_Dorm_Bed_A',
        position: { x: 1120, y: 2000, z: 500 },
        yaw: 180,
        bounds: { origin: { x: 1000, y: 2000, z: 590 }, boxExtent: { x: 110, y: 55, z: 90 } },
        roomFloorZ: 500,
        mattressZ: 552,
        probeYaw: 0,
        fromObjectFallback: false,
    }), cfg);
    assert.equal(nativeBedWithBounds.action, 'lie');
    assert.equal(nativeBedWithBounds.position.x, 1000);
    assert.equal(nativeBedWithBounds.position.z, 552);
    assert.ok(nativeBedWithBounds.loopClip.includes('Laying'));

    // 4) Client rejects oversized architectural wall/stair objects in LevelObjects.near and suppresses MapCapture during hmp-spawn:transition
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const serverEvents = new Map();
    const addServerEv = (ev, fn) => {
        const list = serverEvents.get(ev) || [];
        list.push(fn);
        serverEvents.set(ev, list);
    };
    const fireServerEv = (ev, raw) => {
        for (const fn of (serverEvents.get(ev) || [])) fn(raw);
    };
    let captureCount = 0;
    const emittedEye = [];
    let fakeNow = 90000;
    const hmpLib = {
        logger: { create: () => ({ info: () => { }, warn: () => { }, error: () => { }, debug: () => { } }) },
        input: { controls: { hold: () => { }, release: () => { }, held: () => false }, shortcuts: { register: () => () => { } } },
    };
    const activeIntervals = new Set();
    const activeTimeouts = new Set();
    const uiCallbacks = new Map();
    const sandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON,
        Date: { now: () => fakeNow },
        setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (typeof t?.unref === 'function') t.unref(); activeTimeouts.add(t); return t; },
        clearTimeout: (t) => { activeTimeouts.delete(t); return clearTimeout(t); },
        setInterval: (fn, ms) => { const i = setInterval(fn, ms); if (typeof i?.unref === 'function') i.unref(); activeIntervals.add(i); return i; },
        clearInterval: (i) => { activeIntervals.delete(i); return clearInterval(i); },
        Imports: { get: (n) => (n === 'hmp-lib' ? hmpLib : null), hmpLib },
        Events: {
            on: addServerEv,
            onServer: addServerEv,
            emitServer: (ev, raw) => emittedEye.push({ ev, raw }),
            emit: () => { },
        },
        Web: { createView: () => 1, destroyView: () => { }, showView: () => { }, hideView: () => { }, focusView: () => { }, emit: () => { }, on: (_vid, ev, fn) => uiCallbacks.set(ev, fn) },
        Game: { isHUDReady: () => true },
        Key: { isDown: () => false },
        Hmp: hmpLib,
        LocalPlayer: { getPosition: () => ({ x: 1000, y: 2000, z: 588 }), gameplayStat: () => 100, wand: { isEquipped: () => false }, restorePlayerInput: () => { } },
        MapCapture: { capture: () => { captureCount += 1; return true; }, lastImage: () => null },
        Minimap: { state: () => ({ visible: true }) },
        LevelObjects: {
            seats: () => [],
            near: () => [
                { key: 'huge_wall_1', label: 'Wall', category: 'wall', position: { x: 1020, y: 2000, z: 500 }, bounds: { origin: { x: 1020, y: 2000, z: 650 }, boxExtent: { x: 600, y: 40, z: 300 } }, mesh: 'SM_HW_Wall_Parapet_A' },
                { key: 'good_bed_1', label: 'DormBed', category: 'furniture', position: { x: 1000, y: 2080, z: 500 }, bounds: { origin: { x: 1000, y: 2080, z: 590 }, boxExtent: { x: 110, y: 55, z: 90 } }, mesh: 'SM_HW_Dorm_Bed_A' },
            ],
        },
        World: {
            lineTrace: (a, b) => {
                if (a.z === b.z) return null;
                if (Math.abs(a.x - 1000) < 20 && Math.abs(a.y - 2080) < 20 && a.z > 550 && b.z < 560) {
                    return { hit: true, position: { x: 1000, y: 2080, z: 554 } };
                }
                return { hit: true, position: { x: a.x, y: a.y, z: 500 } };
            },
        },
    };
    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-ui/client/main.js' });
    fireServerEv('hmp-spawn:transition', '{}');
    fireServerEv('viccs:ui:hud:config', JSON.stringify({ enabled: true, useMapCapture: true }));
    fireServerEv('viccs:ui:hud:meta', JSON.stringify({ hasCharacter: true, name: 'Teste E', house: 'gryffindor' }));
    uiCallbacks.get('ready')?.('{}');
    assert.equal(captureCount, 0, 'MapCapture must stay paused while DestinationTeleport is active');

    fireServerEv('hmp-spawn:complete', '{}');
    assert.equal(captureCount, 1, 'MapCapture resumes once hmp-spawn:complete arrives (when useMapCapture opted in)');
    fireServerEv('resourceStop', 'viccs-ui');
    for (const i of activeIntervals) clearInterval(i);
    for (const t of activeTimeouts) clearTimeout(t);
});

test('1.17.4.0.0.7d Pressing ESC while native World Map (M) is open closes the map without opening Book', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const registeredShortcuts = [];
    const clientEvents = new Map();
    const emittedServerEvents = [];
    const openMapCalls = [];
    const closeMapCalls = [];
    const intervals = [];
    let nextTimerId = 1;
    let fakeNow = 100000;
    let mapStateObj = { mapActive: false, uiShown: false, inMenuTransition: false, fieldGuideTransition: false, possessedIsMapPawn: false };
    let pagesStateObj = { open: false, uiShown: false, inMenuTransition: false, fieldGuideTransition: false, activeMenu: '', tabIndex: null, hidden: ['map'] };

    class FakeDate {
        static now() { return fakeNow; }
    }

    const sandbox = {
        console,
        Date: FakeDate,
        Math,
        JSON,
        setTimeout: (fn) => { fn(); return 1; },
        clearTimeout: () => { },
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
                if (name === 'hmp-interact') return { setStandalonePrompt: () => { } };
                return {
                    input: {
                        shortcuts: {
                            register: (spec) => {
                                registeredShortcuts.push(spec);
                                return () => { };
                            },
                        },
                        controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                    },
                    ui: { notify: () => { } },
                };
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: (ev, raw) => emittedServerEvents.push({ ev, raw }),
        },
        Web: {
            createView: () => 22,
            on: (_id, ev, fn) => { if (ev === 'ready') fn(); },
            emit: () => { },
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Game: {
            setPauseMenuEnabled: () => { },
            setMenuPageEnabled: () => { },
            setKeySwallowed: () => { },
            _menuPagesState: () => pagesStateObj,
            _mapState: () => mapStateObj,
            _menuTabToggle: () => { },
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
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => { }, showGroup: () => { } },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
        World: { lineTrace: () => null },
    };

    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, sandbox, { filename: 'viccs-ui/client/main.js' });
    clientEvents.get('worldReady')?.();
    clientEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({ hasCharacter: true, name: 'Teste', house: 'gryffindor' }));
    clientEvents.get('viccs:ui:worldmap:data')?.(JSON.stringify({ config: { enabled: false } }));

    const escCloseMap = [...registeredShortcuts].reverse().find((s) => s.id === 'native-world-map-close-esc');
    const escOpenBook = [...registeredShortcuts].reverse().find((s) => s.id === 'player-book-open');
    const mapBinding = [...registeredShortcuts].reverse().find((s) => s.id === 'native-world-map-open');
    assert.ok(escCloseMap, 'native-world-map-close-esc shortcut must be registered');
    assert.ok(escCloseMap.priority > escOpenBook.priority, 'ESC close map must have higher priority than ESC open book');

    // Open native map with M
    mapBinding.handler('m', 'down');
    assert.equal(openMapCalls.length, 1);
    assert.equal(escCloseMap.when(), true);
    assert.equal(escOpenBook.when(), false);

    // Press ESC -> closes map instead of toggling Book
    escCloseMap.handler('escape', 'down');
    assert.equal(closeMapCalls.length, 1);
    assert.equal(emittedServerEvents.some((e) => e.ev === 'viccs:ui:book:toggle'), false);
    assert.equal(escOpenBook.when(), false, 'Book remains blocked during close grace window');

    // After grace window passes, ESC resumes opening the Book
    fakeNow += 1200;
    assert.equal(escOpenBook.when(), true);
    escOpenBook.handler('escape', 'down');
    assert.equal(emittedServerEvents.some((e) => e.ev === 'viccs:ui:book:toggle'), true);
});

test('1.17.4.0.0.7d Book expandable menu drawer toggles, switches pages cleanly, and closes on selection or Escape', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const elements = new Map();
    const makeClassList = () => {
        const set = new Set();
        return {
            add: (...cls) => cls.forEach((c) => set.add(c)),
            remove: (...cls) => cls.forEach((c) => set.delete(c)),
            toggle: (c, force) => {
                if (force === undefined) {
                    if (set.has(c)) set.delete(c); else set.add(c);
                } else if (force) set.add(c); else set.delete(c);
            },
            contains: (c) => set.has(c),
        };
    };
    const makeEl = (tag, id = '') => {
        const el = {
            id,
            tagName: tag.toUpperCase(),
            children: [],
            listeners: {},
            attrs: {},
            style: { setProperty: () => { } },
            classList: makeClassList(),
            textContent: '',
            setAttribute(k, v) { this.attrs[k] = String(v); },
            getAttribute(k) { return this.attrs[k]; },
            addEventListener(ev, fn) { this.listeners[ev] = fn; },
            removeEventListener: () => { },
            append(...args) { this.children.push(...args); },
            appendChild(a) { this.children.push(a); },
            replaceChildren(...args) { this.children = [...args]; },
            querySelector: () => null,
            closest: () => null,
        };
        if (id) elements.set(id, el);
        return el;
    };
    const bookIds = [
        'book-overlay', 'house-crest', 'char-name', 'char-subtitle', 'book-nav',
        'btn-book-menu-toggle', 'btn-book-prev', 'btn-book-next', 'book-menu-current-label',
        'book-menu-current-badge', 'book-menu-count', 'book-menu-drawer', 'book-menu-backdrop',
        'page-eyebrow', 'page-title', 'page-badge', 'page-status', 'page-missing',
        'hub-grid-view', 'diamond-grid', 'detail-page-view', 'page-clauses',
        'page-stats', 'page-hud-layouts', 'page-standings', 'page-tags',
        'page-actions', 'book-feedback', 'summary-house-badge', 'summary-status-pill',
        'summary-kv-grid', 'book-avatar-host', 'btn-book-close', 'btn-quick-inventory',
        'btn-quick-sheet', 'btn-quick-emotes',
    ];
    for (const id of bookIds) makeEl('div', id);
    elements.get('book-menu-drawer').classList.add('hidden');
    elements.get('book-menu-backdrop').classList.add('hidden');

    const windowListeners = new Map();
    const called = [];
    const sandbox = {
        console,
        Math,
        JSON,
        setTimeout,
        clearTimeout,
        document: {
            documentElement: makeEl('html'),
            activeElement: null,
            getElementById: (id) => elements.get(id) || makeEl('div', id),
            querySelectorAll: () => [],
            createElement: (tag) => makeEl(tag),
            createElementNS: (_ns, tag) => makeEl(tag),
        },
        callEvent: (ev, raw) => called.push({ ev, raw }),
    };
    sandbox.window = {
        ...sandbox,
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;

    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/ornaments.js'), 'utf8'), sandbox, { filename: 'ornaments.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8'), sandbox, { filename: 'avatar-hole.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/book/app.js'), 'utf8'), sandbox, { filename: 'book/app.js' });

    windowListeners.get('viccs:ui:book:open')({
        detail: {
            house: 'slytherin',
            character: { name: 'Teste E', houseLabel: 'Sonserina', academicYearLabel: '1º Ano' },
            onboarding: { hasCharacter: true, hasCompletedSorting: true },
            pages: [
                { id: 'character', title: 'Personagem', statusText: 'Resumo', stats: [] },
                { id: 'admin', title: 'Painel da Equipe', badge: 'Super Admin', statusText: 'Ferramentas Staff', stats: [] },
                { id: 'system', title: 'Sistema', statusText: 'Diagnóstico', stats: [] },
            ],
        },
    });

    assert.equal(elements.get('book-menu-count').textContent, '4 páginas');
    assert.equal(elements.get('book-menu-current-label').textContent, 'Índice');
    assert.equal(elements.get('book-menu-drawer').classList.contains('hidden'), true);

    // Clicking toggle button expands the drawer
    elements.get('btn-book-menu-toggle').listeners.click();
    assert.equal(elements.get('book-menu-drawer').classList.contains('hidden'), false);
    assert.equal(elements.get('btn-book-menu-toggle').getAttribute('aria-expanded'), 'true');

    // Escape closes the drawer first instead of closing the whole Book
    windowListeners.get('keydown')({ key: 'Escape', preventDefault: () => { } });
    assert.equal(elements.get('book-menu-drawer').classList.contains('hidden'), true);
    assert.equal(elements.get('book-overlay').classList.contains('hidden'), false);

    // Selecting a page inside the drawer updates label and collapses drawer
    elements.get('btn-book-menu-toggle').listeners.click();
    const adminBtn = elements.get('book-nav').children.find((b) => b.getAttribute('data-page-id') === 'admin');
    assert.ok(adminBtn);
    adminBtn.listeners.click();
    assert.equal(elements.get('book-menu-drawer').classList.contains('hidden'), true);
    assert.equal(elements.get('book-menu-current-label').textContent, 'Equipe');
});













test('1.17.4.0.0.7e viccs-ui: Mapa M esconde HUD com fade suave, mantem sessao durante MapPawn e fecha com ESC sem abrir o Livro', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const hudHtml = fs.readFileSync(path.resolve(__dirname, '../ui/hud/index.html'), 'utf8');
    const hudCss = fs.readFileSync(path.resolve(__dirname, '../ui/hud/styles.css'), 'utf8');
    const hudApp = fs.readFileSync(path.resolve(__dirname, '../ui/hud/app.js'), 'utf8');
    const clientMain = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');

    // HUD Escudo Mágico (sobrevida azulada) & Mana lenta presentes na NUI
    assert.match(hudHtml, /id="hud-shield-fill"/);
    assert.match(hudHtml, /id="hud-shield-pill"/);
    assert.match(hudCss, /shieldArcaneFlow/);
    assert.match(hudCss, /\.hud-stat-row\.shield-active/);
    assert.match(hudCss, /\.hud-root[\s\S]*transition:\s*opacity 0\.28s/);

    // Client mantem MapPawn enquanto ativo e espera fade antes de hideView
    assert.match(clientMain, /activeExternalOverlays/);
    assert.match(clientMain, /viccs:ui:overlayClosed/);
    assert.match(clientMain, /hudHideFadeTimer/);
    assert.match(clientMain, /mapOpeningTransitionCleared/);

    // Testa renderHud ativando escudo magico azulado e mana lenta
    const mkHudEl = (id = '') => {
        const cls = new Set();
        const el = {
            id,
            dataset: {},
            style: {},
            textContent: '',
            children: [],
            listeners: {},
            classList: {
                add: (...xs) => xs.forEach((x) => cls.add(x)),
                remove: (...xs) => xs.forEach((x) => cls.delete(x)),
                toggle: (x, force) => (force === undefined ? (cls.has(x) ? cls.delete(x) : cls.add(x)) : (force ? cls.add(x) : cls.delete(x))),
                contains: (x) => cls.has(x),
            },
            setAttribute: () => { },
            getAttribute: () => null,
            addEventListener: (ev, fn) => { el.listeners[ev] = fn; },
            appendChild: (c) => { el.children.push(c); return c; },
            append: (...cs) => { cs.forEach((c) => el.children.push(c)); },
            replaceChildren: (...cs) => { el.children = cs; },
            querySelector: () => null,
            querySelectorAll: () => [],
            getContext: () => ({
                clearRect: () => { }, beginPath: () => { }, arc: () => { }, stroke: () => { }, fill: () => { },
                moveTo: () => { }, lineTo: () => { }, fillRect: () => { }, save: () => { }, restore: () => { },
                translate: () => { }, rotate: () => { }, closePath: () => { },
            }),
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
        };
        return el;
    };
    const hudEls = new Map();
    for (const id of [
        'hud-root', 'hud-crest', 'hud-name', 'hud-house-year', 'hud-health-row', 'hud-health-fill',
        'hud-shield-fill', 'hud-shield-pill', 'hud-shield-val', 'hud-mana-row', 'hud-mana-fill',
        'hud-mana-debuff-pill', 'hud-hunger-fill', 'hud-thirst-fill', 'hud-hunger-row', 'hud-thirst-row',
        'hud-galleons', 'hud-spells-bar', 'hud-quest-card', 'hud-minimap', 'hud-minimap-player', 'hud-voice-pill',
    ]) hudEls.set(id, mkHudEl(id));

    const winListeners = new Map();
    const hudScope = {
        console, Math, Number, String, Boolean, Array, JSON, Set, Map, Date,
        document: {
            documentElement: mkHudEl('html'),
            getElementById: (id) => hudEls.get(id) || mkHudEl(id),
            querySelectorAll: () => [],
            createElement: () => mkHudEl(),
            createDocumentFragment: () => ({ children: [], appendChild(c) { this.children.push(c); } }),
        },
        callEvent: () => { },
    };
    hudScope.window = { ...hudScope, innerWidth: 1920, innerHeight: 1080, addEventListener: (ev, fn) => winListeners.set(ev, fn) };
    hudScope.self = hudScope.window;
    vm.runInNewContext(hudApp, hudScope);

    winListeners.get('viccs:ui:hud:update')({
        detail: {
            visible: true,
            name: 'Teste',
            health: 180,
            maxHealth: 200,
            needs: {
                hunger: 100,
                thirst: 100,
                manaExact: 80,
                manaMax: 100,
                manaRegenMultiplier: 0.45,
                shield: 36,
                shieldMax: 40,
                shieldActive: true,
                warnings: { manaRegenDebuff: true, starving: false },
            },
        },
    });
    assert.equal(hudEls.get('hud-health-row').classList.contains('shield-active'), true);
    assert.equal(hudEls.get('hud-shield-pill').classList.contains('hidden'), false);
    assert.equal(hudEls.get('hud-shield-val').textContent, '+36');
    assert.equal(hudEls.get('hud-mana-row').classList.contains('debuffed'), true);
    assert.equal(hudEls.get('hud-mana-debuff-pill').textContent, 'Regen 45%');
});

test('1.17.4.0.0.7f Inventario Grid Tarkov/DayZ: dimensoes, rotacao, colisao, auto-pack, peso, consumo em tempo real e Expansor de Mochila Magica', async () => {
    const fs = require('fs');
    const path = require('path');
    const rootDir = path.resolve(__dirname, '../../../');
    const GridEngine = require('../ui/inventory/grid-engine');
    const defaultGridCfg = require('../config/inventory-grid.default.json');
    const { createInventoryGridService } = require('../server/inventory-grid-service');
    const { createDatabase } = require('../server/database');

    // 1. Motor espacial 2D: dimensoes por item, colisao AABB, rotacao 90° e auto-pack largest-first
    const items = [
        { source: 'custom', slot: 1, name: 'moontrimmer', label: 'Moontrimmer', category: 'Equipamentos', amount: 1 },
        { source: 'custom', slot: 2, name: 'diagon_school_robes', label: 'Vestes Escolares', category: 'Equipamentos', amount: 1 },
        { source: 'custom', slot: 3, name: 'diagon_pewter_cauldron', label: 'Caldeirao', category: 'Equipamentos', amount: 1 },
        { source: 'custom', slot: 4, name: 'pumpkin_juice', label: 'Suco de Abobora', category: 'Bebidas', amount: 3 },
        { source: 'custom', slot: 5, name: 'magic_bag_expander', label: 'Expansor de Mochila Magica', category: 'Equipamentos', amount: 1 },
    ];

    const broomSpec = GridEngine.resolveItemSpec(items[0], defaultGridCfg);
    const potionSpec = GridEngine.resolveItemSpec(items[3], defaultGridCfg);
    assert.equal(broomSpec.w, 4);
    assert.equal(broomSpec.h, 1);
    assert.equal(broomSpec.rotatable, true);
    assert.equal(potionSpec.w, 1);
    assert.equal(potionSpec.h, 1);
    assert.equal(potionSpec.category, 'Consumíveis');

    const packed = GridEngine.autoPackItems(items, 10, 5, defaultGridCfg);
    const packedEntries = Object.values(packed.placements);
    assert.equal(packedEntries.length, 5);
    // Verifica zero sobreposicao AABB entre todos os itens empacotados
    for (let i = 0; i < packedEntries.length; i++) {
        for (let j = i + 1; j < packedEntries.length; j++) {
            const a = packedEntries[i];
            const b = packedEntries[j];
            const ad = GridEngine.getEffectiveDimensions(a, a.rotated);
            const bd = GridEngine.getEffectiveDimensions(b, b.rotated);
            assert.equal(
                GridEngine.rectsOverlap(
                    { x: a.x, y: a.y, width: ad.width, height: ad.height },
                    { x: b.x, y: b.y, width: bd.width, height: bd.height },
                ),
                false,
            );
        }
    }

    // Rotacao 4x1 -> 1x4
    const broomKey = GridEngine.itemInstanceKey(items[0]);
    const rotated = GridEngine.rotatePlacement(packed.placements, broomKey, 10, 5, broomSpec);
    assert.equal(rotated.ok, true);
    assert.equal(rotated.placement.rotated, true);

    // Peso usado e livre
    const weightSummary = GridEngine.computeWeightSummary(items, defaultGridCfg, 0);
    assert.ok(weightSummary.usedKg > 6);
    assert.equal(weightSummary.maxKg, 35);
    assert.ok(weightSummary.freeKg < 35);

    // 2. Servico autoritativo, registro de magic_bag_expander, consumo real-time e expansao SQL/Memoria
    const registeredItems = new Map();
    let activeItems = [...items];
    const emitted = [];
    const notices = [];
    const audioCues = [];

    const mockPlayer = {
        id: 77,
        connected: true,
        nickname: 'AlvoTeste',
        house: 'ravenclaw',
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    const db = createDatabase({ mysql: null, logger: null });
    await db.init();

    const mockInvApi = {
        items: {
            register: (def) => {
                registeredItems.set(def.name, def);
                return def;
            },
            get: (name) => registeredItems.get(name) || null,
        },
        inventory: {
            get: async () => ({
                characterId: 501,
                items: activeItems.map((it) => ({ ...it })),
            }),
        },
    };

    const gridSvc = createInventoryGridService({
        resourceName: 'viccs-ui',
        defaultConfig: defaultGridCfg,
        getDatabase: () => db,
        getInventoryApi: () => mockInvApi,
        getCoreApi: () => ({ characters: { active: () => ({ id: 501, name: 'Hermione Teste' }) } }),
        notify: (_p, payload) => notices.push(payload),
        audioCue: (_p, cue) => audioCues.push(cue),
    });

    assert.equal(gridSvc.registerExpanderItem(), true);
    const expanderDef = registeredItems.get('magic_bag_expander');
    assert.ok(expanderDef);
    assert.equal(expanderDef.usable, true);
    assert.equal(expanderDef.consumable, true);
    assert.match(expanderDef.icon, /magic-bag-expander\.png$/);

    // Estado inicial retorna nome do personagem, peso usado/livre e 50 celulas (10x5)
    const initState = await gridSvc.buildPlayerGridState(mockPlayer);
    assert.equal(initState.characterName, 'Hermione Teste');
    assert.equal(initState.grid.rows, 5);
    assert.equal(initState.grid.totalCells, 50);

    // Colisao invalida rejeitada pelo backend ao tentar colocar encima de outro item
    await gridSvc.handleGridAction(mockPlayer, { action: 'organize' });
    const juiceKey = GridEngine.itemInstanceKey(activeItems[3]);
    const organizedState = await gridSvc.buildPlayerGridState(mockPlayer);
    const broomPos = organizedState.placements[broomKey];
    const invalidPlace = await gridSvc.handleGridAction(mockPlayer, {
        action: 'place',
        key: juiceKey,
        x: broomPos.x,
        y: broomPos.y,
        rotated: false,
    });
    assert.equal(invalidPlace.ok, false);

    // Usar Expansor de Mochila Magica aumenta 10x5 -> 10x6 (60 celulas) e +10 kg (45 kg)
    const expCtx = {
        player: mockPlayer,
        character: { id: 501, name: 'Hermione Teste' },
        item: expanderDef,
        slot: 5,
        consume: true,
        cancelled: false,
    };
    await expanderDef.use(expCtx);
    assert.equal(expCtx.consume, true);
    assert.equal(expCtx.cancelled, false);
    activeItems = activeItems.filter((it) => it.name !== 'magic_bag_expander');
    await gridSvc.handleItemUsed({ ...expCtx, source: 'custom' });

    const afterExpand = await gridSvc.buildPlayerGridState(mockPlayer);
    assert.equal(afterExpand.grid.rows, 6);
    assert.equal(afterExpand.grid.totalCells, 60);
    assert.equal(afterExpand.weight.maxKg, 45);
    assert.ok(emitted.some((e) => e.ev === 'viccs:inventory:expanded'));
    assert.ok(emitted.some((e) => e.ev === 'viccs:inventory:consumed' && e.data.consumed === true));
    assert.ok(emitted.some((e) => e.ev === 'viccs:inventory:consumeFx' && e.data.sfxCategory === 'expansor' && e.data.sfx === 'UI_OwlMail_Envelope_Open'));
    assert.equal(emitted.some((e) => e.ev === 'viccs:inventory:consumeFx' && /COM_38_Chest_Appearing_Stinger|UI_Location_Discover_Safe|fgb_magic_item_pickup_Play/.test(String(e.data.sfx || ''))), false);
    assert.ok(notices.some((n) => /Mochila Expandida/i.test(n.title)));

    // Consome suco de abobora em tempo real: decrementa e emite eventos de animacao + SFX/VFX seguro
    activeItems[3].amount = 2;
    await gridSvc.handleItemUsed({
        player: mockPlayer,
        character: { id: 501, name: 'Hermione Teste' },
        item: { name: 'pumpkin_juice', label: 'Suco de Abobora', category: 'Bebidas' },
        slot: 4,
        source: 'custom',
        consume: true,
    });
    const juiceConsumed = emitted.filter((e) => e.ev === 'viccs:inventory:consumed' && e.data.itemName === 'pumpkin_juice').pop();
    assert.ok(juiceConsumed);
    assert.equal(juiceConsumed.data.remainingAmount, 2);

    // 3. Regressao anti-borbulhar em loop e existencia do PNG gerado
    assert.equal(fs.existsSync(path.join(rootDir, 'resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png')), true);
    const notifJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/viccs-notifications.json'), 'utf8'));
    const audioJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/hmp-audio.json'), 'utf8'));
    const hmpUiClient = fs.readFileSync(path.join(rootDir, 'resources/hmp-ui/dist/client.js'), 'utf8');
    const hmpUiServer = fs.readFileSync(path.join(rootDir, 'resources/hmp-ui/dist/server.js'), 'utf8');
    assert.notEqual(notifJson.notifications.sounds.success.wwise, 'Nurturing_Brewing_CompleteBrewing_Play');
    assert.notEqual(audioJson.aliases.brewdone, 'Nurturing_Brewing_CompleteBrewing_Play');
    assert.ok(!/Nurturing_Brewing_CompleteBrewing_Play/.test(hmpUiClient));
    assert.ok(!/Nurturing_Brewing_CompleteBrewing_Play/.test(hmpUiServer));
    assert.equal(resolveAudioCue('Nurturing_Brewing_CompleteBrewing_Play', {}), '');
    assert.equal(resolveAudioCue('Nurturing_Brewing_CauldronSpawn_Play', {}), '');
});

test('viccs-ui client consumeFx uses parseJsonSafe without ReferenceError and swallows key i outside staff mode', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const invAppSrc = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');
    assert.match(invAppSrc, /clearPendingConsumeState/);

    const clientEvents = new Map();
    const playedSounds = [];
    const swallowed = [];
    const registeredShortcuts = [];

    const uiSandbox = {
        console,
        Date,
        Math,
        JSON,
        Set,
        Map,
        Number,
        String,
        Boolean,
        Array,
        Object,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => { },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        input: {
                            controls: { acquire: () => ({ release: () => { } }), held: () => false },
                            shortcuts: { register: (entry) => { registeredShortcuts.push(entry); return () => { }; } },
                        },
                    };
                }
                if (name === 'hmp-interact') return { register: () => () => { } };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: () => 99,
            on: () => { },
            emit: () => { },
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Key: { isDown: () => false },
        Audio: {
            playSound: (name) => { playedSounds.push(name); return playedSounds.length; },
            stopSound: () => { },
        },
        Game: {
            setPauseMenuEnabled: () => { },
            setMenuPageEnabled: () => { },
            setKeySwallowed: (k, s) => swallowed.push({ k, s }),
            menuPageState: () => ({ open: false, hidden: ['map'] }),
            areControlsLocked: () => false,
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => { }, showGroup: () => { } },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
        World: { lineTrace: () => null },
    };

    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, uiSandbox, { filename: 'viccs-ui/client/main.js' });

    // Tecla 'i' deve ser bloqueada contra menu nativo ao iniciar e liberada no resourceStop
    assert.ok(swallowed.some((entry) => entry.k === 'i' && entry.s === true), 'deve engolir tecla i para impedir Gear nativo');

    // consumeFx nao pode lançar safeParse is not defined e deve tocar SFX
    clientEvents.get('viccs:inventory:consumeFx')(JSON.stringify({ sfx: 'fgb_magic_item_pickup_Play' }));
    assert.ok(playedSounds.includes('fgb_magic_item_pickup_Play'));

    clientEvents.get('resourceStop')('viccs-ui');
    assert.ok(swallowed.some((entry) => entry.k === 'i' && entry.s === false), 'resourceStop deve liberar tecla i');
});

test('1.17.4.0.0.7g Catalogo completo de coletaveis Hogwarts Legacy registra itens, tamanhos WxH, wildcards nativos e arquivos de icones existentes', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const GridEngine = require('../ui/inventory/grid-engine');
    const defaultGridCfg = require('../config/inventory-grid.default.json');
    const { HL_COLLECTIBLES } = require('../server/hl-collectibles');
    const { createInventoryGridService } = require('../server/inventory-grid-service');

    assert.ok(HL_COLLECTIBLES.length >= 40, 'Deve conter todos os coletaveis principais, ervas, drops e subprodutos');
    assert.ok(defaultGridCfg.categories.includes('Colecionáveis'), 'Categoria Colecionáveis deve estar no menu');

    const uiRoot = path.resolve(__dirname, '../ui');
    const registered = new Map();
    const gridSvc = createInventoryGridService({
        resourceName: 'viccs-ui',
        defaultConfig: defaultGridCfg,
        getDatabase: () => ({}),
        getInventoryApi: () => ({
            items: {
                register: (def) => { registered.set(def.name, def); return def; },
                get: (name) => registered.get(name) || null,
            },
        }),
    });

    const count = gridSvc.registerCollectibleItems();
    assert.equal(count, HL_COLLECTIBLES.length);

    const cfg = gridSvc.getConfig();
    for (const entry of HL_COLLECTIBLES) {
        assert.ok(registered.has(entry.name), `Coletavel '${entry.name}' deve registrar em hmp-inventory`);
        const rel = entry.icon.replace('fw://resources/viccs-ui/ui/', '');
        const diskPath = path.join(uiRoot, rel);
        assert.equal(fs.existsSync(diskPath), true, `Icone ausente em disco para ${entry.name}: ${diskPath}`);

        const spec = GridEngine.resolveItemSpec({ source: 'custom', name: entry.name, category: entry.category }, cfg);
        assert.equal(spec.w, entry.w);
        assert.equal(spec.h, entry.h);
        assert.equal(spec.category, entry.category);
    }

    // Valida wildcards para pickups nativos (ex: LeapingToadstool_Byproduct, DemiguiseMoon, UnicornHair)
    const toadSpec = GridEngine.resolveItemSpec({ source: 'native', name: 'native:leapingtoadstool_byproduct', itemId: 'LeapingToadstool_Byproduct' }, cfg);
    assert.equal(toadSpec.w, 1);
    assert.equal(toadSpec.h, 1);
    assert.equal(toadSpec.label, 'Cogumelo Saltador');

    const unicornSpec = GridEngine.resolveItemSpec({ source: 'native', name: 'native:unicorn_hair', itemId: 'UnicornHair' }, cfg);
    assert.equal(unicornSpec.w, 2);
    assert.equal(unicornSpec.h, 1);
    assert.equal(unicornSpec.rarity, 'arcane');

    const demiguiseSpec = GridEngine.resolveItemSpec({ source: 'native', name: 'native:demiguise_moon', itemId: 'DemiguiseMoon' }, cfg);
    assert.equal(demiguiseSpec.w, 1);
    assert.equal(demiguiseSpec.h, 2);
    assert.equal(demiguiseSpec.category, 'Colecionáveis');
});

test('1.17.4.0.0.7k viccs-ui bloqueia tecla T de magias nativas e ajusta altura/alcance das nametags de NPCs', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const swallowed = [];
    const actionScreens = [];
    const clientEvents = new Map();
    const webListeners = [];
    const webEmits = [];
    const intervals = [];

    const uiSandbox = {
        console,
        Date,
        Math,
        JSON,
        Set,
        Map,
        Number,
        String,
        Boolean,
        Array,
        Object,
        setTimeout,
        clearTimeout,
        setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
        clearInterval: () => { },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        input: {
                            controls: { acquire: () => ({ release: () => { } }), held: () => false },
                            shortcuts: { register: () => () => { } },
                        },
                    };
                }
                if (name === 'hmp-interact') return { register: () => () => { } };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => { },
            emitServer: () => { },
        },
        Web: {
            createView: () => 101,
            on: (viewId, ev, fn) => webListeners.push({ viewId, ev, fn }),
            emit: (viewId, ev, data) => webEmits.push({ viewId, ev, data: typeof data === 'string' ? JSON.parse(data) : data }),
            showView: () => { },
            hideView: () => { },
            focusView: () => { },
            destroyView: () => { },
        },
        Key: { isDown: () => false },
        Audio: { playSound: () => 1, stopSound: () => { } },
        Game: {
            setPauseMenuEnabled: () => { },
            setMenuPageEnabled: () => { },
            setActionScreenEnabled: (v) => actionScreens.push(v),
            setKeySwallowed: (k, s) => swallowed.push({ k, s }),
            menuPageState: () => ({ open: false, hidden: ['map'] }),
            areControlsLocked: () => false,
        },
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => { }, showGroup: () => { } },
        Camera: {
            capture: () => ({ position: { x: 0, y: 0, z: 90 }, rotation: { pitch: 0, yaw: 0 } }),
            worldToScreen: (pt) => ({ x: 0.5, y: 0.6 - Number(pt.z || 0) / 1000 }),
        },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 90 }) },
        World: { lineTrace: () => ({ hit: false }) },
    };

    const uiCode = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(uiCode, uiSandbox, { filename: 'viccs-ui/client/main.js' });

    // Habilita HUD via viccs:ui:hud:config -> garante hudView e hudVisible=true
    clientEvents.get('viccs:ui:hud:config')(JSON.stringify({ enabled: true }));
    for (const l of webListeners) {
        if (l.ev === 'ready') l.fn();
    }
    clientEvents.get('viccs:ui:hud:meta')(JSON.stringify({ hasCharacter: true, house: 'gryffindor', name: 'Teste F' }));

    // Tecla 't' (painel de feitiços nativo HL) deve ser engolida e ActionScreen desativada enquanto modo nativo F10 estiver suprimido
    assert.ok(swallowed.some((entry) => entry.k === 't' && entry.s === true), 'deve engolir tecla t contra painel nativo de magias');
    assert.ok(actionScreens.includes(false), 'deve desativar ActionScreen nativa quando pausa nativa estiver suprimida');

    // Simula tags de NPC humano, Goblin/Elfo e NPC além do alcance (800cm)
    const tagsCb = clientEvents.get('viccs:npcs:nametags:sync');
    assert.equal(typeof tagsCb, 'function');
    tagsCb(JSON.stringify({
        npcs: [
            { npcId: 'n_human', name: 'Prof. Fig', engine: 'human', modelId: 'EleazarFig', enabled: true, scale: 1, position: { x: 350, y: 0, z: 90 } },
            { npcId: 'n_goblin', name: 'Ragnok', engine: 'human', modelId: 'Lodgok', enabled: true, scale: 1, position: { x: 650, y: 0, z: 90 } },
            { npcId: 'n_far', name: 'Longe', engine: 'human', modelId: 'EleazarFig', enabled: true, scale: 1, position: { x: 1100, y: 0, z: 90 } },
        ],
    }));

    const npcTagEmit = [...webEmits].reverse().find((e) => e.ev === 'viccs:ui:hud:npcTags');
    assert.ok(npcTagEmit, 'deve emitir viccs:ui:hud:npcTags');
    const items = npcTagEmit.data.items || [];
    assert.equal(items.length, 2, 'NPC a 1100cm deve ser ocultado pelo novo alcance maximo de 800cm');
    const humanTag = items.find((t) => t.npcId === 'n_human');
    const goblinTag = items.find((t) => t.npcId === 'n_goblin');
    assert.ok(humanTag && goblinTag);
    // Centro z=90 -> humano (+104 = 194 -> y = 0.6 - 0.194 = 0.406), goblin (+72 = 162 -> y = 0.6 - 0.162 = 0.438)
    assert.equal(Math.round((0.6 - humanTag.y) * 1000), 194);
    assert.equal(Math.round((0.6 - goblinTag.y) * 1000), 162);
    assert.ok(goblinTag.alpha < humanTag.alpha, 'NPC mais distante perto de 800cm deve atenuar opacidade suavemente');

    const hudCss = fs.readFileSync(path.join(__dirname, '../ui/hud/styles.css'), 'utf8');
    assert.match(hudCss, /\.hud-npc-tag[\s\S]*?transition:\s*opacity/);

    clientEvents.get('resourceStop')('viccs-ui');
    assert.ok(swallowed.some((entry) => entry.k === 't' && entry.s === false), 'resourceStop deve liberar tecla t');
});

test('1.17.4.0.0.7l Mapa 2D Medieval (M), Radar GTA V, WorldMap Bridge e remocao de MapCapture/backdrop-filter funcionam em conjunto', async () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');
    const proj = require('../ui/worldmap/projection');
    const { createWorldMapBridge } = require('../server/worldmap-bridge');

    // 1) Verifica topografia real nos mapas gerados + projeção matemática Overland e Diagon Alley
    assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/maps/highlands-medieval.jpg')));
    assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/maps/hogsmeade-medieval.jpg')));
    assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/maps/hogwarts-castle-medieval.jpg')));
    assert.ok(fs.existsSync(path.join(__dirname, '../ui/assets/maps/diagon-medieval.jpg')));

    const hogwartsUv = proj.projectWorldToUV(367955, -452212, 'Overland');
    assert.equal(hogwartsUv.inBounds, true);
    assert.ok(hogwartsUv.u > 0.30 && hogwartsUv.u < 0.45);
    assert.ok(hogwartsUv.v > 0.22 && hogwartsUv.v < 0.36);
    const roundTrip = proj.unprojectUVToWorld(hogwartsUv.u, hogwartsUv.v, 'Overland');
    assert.ok(Math.abs(roundTrip.x - 367955) < 5);
    assert.ok(Math.abs(roundTrip.y - (-452212)) < 5);

    const gringottsUv = proj.projectWorldToUV(7465.54, 11738.5, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(gringottsUv.inBounds, true);
    assert.ok(Math.abs(gringottsUv.u - 0.732) < 0.01);
    assert.ok(Math.abs(gringottsUv.v - 0.276) < 0.01);
    assert.equal(proj.yawToScreenDeg(-90, 'overland'), 0);
    // Beco Diagonal nao-espelhado (det > 0): girar +90° a direita no jogo gira +90° sentido horario no mapa
    const diagYaw0 = proj.yawToScreenDeg(0, 'diagon_alley');
    const diagYaw90 = proj.yawToScreenDeg(90, 'diagon_alley');
    assert.equal(Math.round(((diagYaw90 - diagYaw0 + 360) % 360)), 90);

    // 2) Verifica nenhum CSS de overlay usa backdrop-filter (causador de glitch CEF OSR)
    for (const cssRel of ['../ui/tokens.css', '../ui/eye/styles.css', '../ui/hud/styles.css', '../ui/worldmap/styles.css']) {
        const cssText = fs.readFileSync(path.join(__dirname, cssRel), 'utf8');
        const activePropLines = cssText.split(/\r?\n/).filter((line) => /^\s*(?:-webkit-)?backdrop-filter\s*:/i.test(line));
        assert.equal(activePropLines.length, 0, `${cssRel} nao deve possuir propriedade CSS backdrop-filter ativa`);
    }

    // 3) Verifica bridge server-side de blips, filtro por audiência, waypoint e bloqueio staffTeleport para não-staff
    const emittedClient = [];
    const serverEv = new Map();
    const clientEv = new Map();
    const blipsUpserted = [];
    const blipsRemoved = [];
    const teleportCalls = [];

    const bridge = createWorldMapBridge({
        config: { featureToggles: { enabled: true }, worldMap: { enabled: true, showPlayers: 'nearby' } },
        getOptApi: (name) => (name === 'hmp-blips' ? {
            markers: {
                upsert: async (m) => blipsUpserted.push(m),
                remove: async (id) => blipsRemoved.push(id),
            },
        } : (name === 'hmp-houses' ? { members: { get: async () => ({ house: 'gryffindor' }) } } : null)),
        isPlayerStaff: async (p) => Number(p.id) === 1,
        logger: { warn: () => { } },
        EventsRef: {
            on: (n, fn) => serverEv.set(n, fn),
            onClient: (n, fn) => clientEv.set(n, fn),
        },
        PlayerManagerRef: { getAll: () => [studentPlayer, staffPlayer] },
    });
    bridge.bindEvents();

    const studentPlayer = {
        id: 2,
        nickname: 'Aluno',
        connected: true,
        position: { x: 368000, y: -452000, z: -84000 },
        location: () => ({ areaId: 'Overland', position: { x: 368000, y: -452000, z: -84000 } }),
        emit: (ev, raw) => emittedClient.push({ id: 2, ev, raw: JSON.parse(raw) }),
        teleport: (...args) => teleportCalls.push(args),
    };
    const staffPlayer = {
        id: 1,
        nickname: 'Admin',
        connected: true,
        position: { x: 368100, y: -452100, z: -84000 },
        location: () => ({ areaId: 'Overland', position: { x: 368100, y: -452100, z: -84000 } }),
        emit: (ev, raw) => emittedClient.push({ id: 1, ev, raw: JSON.parse(raw) }),
        teleport: (...args) => teleportCalls.push(args),
    };

    await serverEv.get('viccs:map:customBlipsUpdated')({
        blips: [
            { id: 'all_spot', label: 'Pátio', areaId: 'Overland', position: { x: 368000, y: -452000, z: 0 }, audience: 'all' },
            { id: 'staff_only', label: 'Segredo Staff', areaId: 'Overland', position: { x: 369000, y: -453000, z: 0 }, audience: 'staff' },
            { id: 'sly_only', label: 'Comunal Sonserina', areaId: 'Overland', position: { x: 370000, y: -454000, z: 0 }, audience: 'house:slytherin' },
        ],
    });
    await new Promise((r) => setTimeout(r, 25));

    const stuData = emittedClient.find((e) => e.id === 2 && e.ev === 'viccs:ui:worldmap:data')?.raw;
    const stfData = emittedClient.find((e) => e.id === 1 && e.ev === 'viccs:ui:worldmap:data')?.raw;
    assert.ok(stuData && stfData);
    assert.equal(stuData.custom.length, 1);
    assert.equal(stuData.custom[0].id, 'all_spot');
    assert.equal(stfData.custom.length, 3);

    clientEv.get('viccs:ui:worldmap:waypoint:set')(studentPlayer, JSON.stringify({ mapId: 'overland', areaId: 'Overland', label: 'Ponte', position: { x: 367000, y: -451000, z: 0 } }));
    assert.ok(blipsUpserted.some((b) => b.id === 'player_waypoint_2' && b.icon === 'UI_T_MiniMap_Waypoint'));
    clientEv.get('viccs:ui:worldmap:waypoint:clear')(studentPlayer);
    assert.ok(blipsRemoved.includes('player_waypoint_2'));

    clientEv.get('viccs:ui:worldmap:staffTeleport')(studentPlayer, JSON.stringify({ areaId: 'Overland', position: { x: 370000, y: -450000, z: 100 } }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(teleportCalls.length, 0, 'Nao-staff nao pode teleportar pelo mapa');

    // 4) Client VM: MapCapture desligado por padrão (zero chamadas mesmo com Lumos) + M abre mapa 2D custom e bloqueia mapa nativo
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const cEvents = new Map();
    const shortcuts = [];
    const swallowedKeys = [];
    const disabledPages = [];
    const shownViews = [];
    const webEmits = [];
    const webCbsByView = new Map();
    let viewSeq = 0;
    let captureCount = 0;
    const intervals = new Set();
    const timeouts = new Set();
    const hmp = {
        logger: { create: () => ({ info: () => { }, warn: () => { }, error: () => { }, debug: () => { } }) },
        input: {
            controls: { acquire: () => ({ release: () => { } }), held: () => false },
            shortcuts: { register: (def) => { shortcuts.push(def); return () => { }; } },
        },
    };
    vm.runInNewContext(clientSrc, {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); timeouts.add(t); return t; },
        clearTimeout: (t) => { timeouts.delete(t); clearTimeout(t); },
        setInterval: (fn, ms) => { const i = setInterval(fn, ms); i.unref?.(); intervals.add(i); return i; },
        clearInterval: (i) => { intervals.delete(i); clearInterval(i); },
        Imports: { get: (n) => (n === 'hmp-lib' ? hmp : null), hmpLib: hmp },
        Events: { on: (n, fn) => cEvents.set(n, fn), onServer: (n, fn) => cEvents.set(n, fn), emit: () => { }, emitServer: () => { } },
        Web: {
            createView: (url) => { const id = ++viewSeq; webCbsByView.set(id, { url, handlers: new Map() }); return id; },
            destroyView: () => { },
            showView: (id) => shownViews.push(webCbsByView.get(id)?.url),
            hideView: () => { },
            focusView: () => { },
            emit: (id, ev, data) => webEmits.push({ url: webCbsByView.get(id)?.url, ev, data }),
            on: (id, ev, fn) => webCbsByView.get(id)?.handlers.set(ev, fn),
        },
        Game: {
            isHUDReady: () => true,
            setKeySwallowed: (k, s) => swallowedKeys.push({ k, s }),
            setMenuPageEnabled: (p, e) => disabledPages.push({ p, e }),
        },
        Hmp: hmp,
        LocalPlayer: { getPosition: () => ({ x: 367955, y: -452212, z: -84000 }), gameplayStat: () => 100, wand: { isEquipped: () => true }, restorePlayerInput: () => { } },
        MapCapture: { capture: () => { captureCount++; return true; }, lastImage: () => null },
        Minimap: { state: () => ({ visible: true, areaId: 'Overland' }) },
        MapIcons: { list: () => [{ id: 'floo_1', category: 'FlooFlame', label: 'Chama de Flu · Pátio', position: { x: 368100, y: -452300, z: -84000 }, hidden: false }] },
    }, { filename: 'viccs-ui/client/main.js' });

    cEvents.get('viccs:ui:hud:meta')(JSON.stringify({ hasCharacter: true, name: 'Teste Map', house: 'ravenclaw' }));
    cEvents.get('localSpellCast')(JSON.stringify({ spell: 'lumos', toggle: true }));
    cEvents.get('viccs:spells:hudSync')(JSON.stringify({ activeSpell: 'lumos', slots: [] }));
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(captureCount, 0, 'MapCapture deve ficar desligado por padrao e nao causar glitch visual em Lumos');

    assert.ok(disabledPages.some((d) => d.p === 'map' && d.e === false), 'Pagina map nativa deve ser desabilitada');
    assert.ok(swallowedKeys.some((s) => s.k === 'm' && s.s === true), 'Tecla M nativa deve ser interceptada');

    const mShortcut = [...shortcuts].reverse().find((s) => s.id === 'worldmap-toggle');
    assert.ok(mShortcut && mShortcut.when());
    mShortcut.handler();
    const wmEntry = [...webCbsByView.values()].find((v) => v.url.includes('/worldmap/'));
    assert.ok(wmEntry);
    wmEntry.handlers.get('viccs:ui:worldmap:ready')('{}');

    assert.ok(shownViews.some((u) => u && u.includes('/worldmap/')));
    const wmOpen = [...webEmits].reverse().find((e) => e.ev === 'viccs:ui:worldmap:open');
    assert.ok(wmOpen);
    assert.equal(wmOpen.data.config.showNativeMapIcons, false);
    assert.equal(wmOpen.data.native.length, 0);

    const wmEsc = [...shortcuts].reverse().find((s) => s.id === 'worldmap-close-esc');
    assert.ok(wmEsc && wmEsc.when());
    wmEsc.handler();

    cEvents.get('resourceStop')('viccs-ui');
    for (const i of intervals) clearInterval(i);
    for (const t of timeouts) clearTimeout(t);
});

test('1.17.4.0.0.7m Atlas 1:1 completo (Highlands, Hogwarts Salas/Andares, Hogsmeade+Estacao), tokens.css e handshake CEF real (callEvent/CustomEvent) do botao M', async () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');
    const proj = require('../ui/worldmap/projection');
    const { createWorldMapBridge } = require('../server/worldmap-bridge');

    // 1) Verifica todos os 9 mapas medievais e folhas de andares de Hogwarts
    const mapFiles = [
        'highlands-medieval.jpg',
        'hogsmeade-medieval.jpg',
        'hogwarts-castle-medieval.jpg',
        'hogwarts-floor-subsolo.jpg',
        'hogwarts-floor-terreo.jpg',
        'hogwarts-floor-salas.jpg',
        'hogwarts-floor-torres.jpg',
        'diagon-medieval.jpg',
        'dungeon-parchment.jpg',
    ];
    for (const f of mapFiles) {
        const p = path.join(__dirname, '../ui/assets/maps', f);
        assert.ok(fs.existsSync(p) && fs.statSync(p).size > 20000, `Mapa 1:1 ausente ou vazio: ${f}`);
    }

    // 2) Verifica index.html aponta para ../tokens.css (nunca theme.css ausente)
    const wmHtml = fs.readFileSync(path.join(__dirname, '../ui/worldmap/index.html'), 'utf8');
    assert.ok(wmHtml.includes('href="../tokens.css"'), 'worldmap/index.html deve importar ../tokens.css');
    assert.equal(wmHtml.includes('theme.css'), false, 'worldmap/index.html nao deve referenciar theme.css inexistente');

    // 3) Verifica resolução de geofence 1:1 (Hogwarts, Hogsmeade + Estação, Overland North-South, Diagon)
    const greatHallPos = { x: 367954.81, y: -452212.03, z: -81992 };
    assert.equal(proj.resolveMapId('Overland', greatHallPos), 'hogwarts');
    assert.equal(proj.resolveMapId('Overland', greatHallPos, { detail: false }), 'overland');
    assert.equal(proj.resolveHogwartsFloor(-88652), 'subsolo');
    assert.equal(proj.resolveHogwartsFloor(-81992), 'terreo');
    assert.equal(proj.resolveHogwartsFloor(-78100), 'salas');
    assert.equal(proj.resolveHogwartsFloor(-72097), 'torres');
    assert.equal(proj.resolveRegionLabel('Overland', greatHallPos, null), 'Hogwarts · Térreo & Pátios');

    const hwRoundTrip = proj.unprojectUVToWorld(
        proj.projectWorldToUV(355039.03, -451244.44, 'hogwarts').u,
        proj.projectWorldToUV(355039.03, -451244.44, 'hogwarts').v,
        'hogwarts',
    );
    assert.ok(Math.abs(hwRoundTrip.x - 355039.03) < 5);
    assert.ok(Math.abs(hwRoundTrip.y - (-451244.44)) < 5);

    const stationPos = { x: 399893.84, y: -486100.69, z: -84959.85 };
    assert.equal(proj.resolveMapId('Overland', stationPos), 'hogsmeade');
    assert.equal(proj.resolveRegionLabel('Overland', stationPos, null), 'Estação de Hogsmeade');
    assert.notEqual(proj.resolveRegionLabel('Overland', { x: 526939, y: -49994, z: -82000 }, {}), 'Mundo Bruxo');
    assert.equal(proj.isSameWorldSpace('hogwarts', 'overland'), true);
    assert.equal(proj.isSameWorldSpace('hogsmeade', 'diagon_alley'), false);

    // 4) Bridge server não carrega mais hl-world-atlas da internet (apenas locais/lojas ativos do servidor)
    const bridge = createWorldMapBridge({
        config: { featureToggles: { enabled: true }, worldMap: { enabled: true } },
        logger: { warn: () => { } },
    });
    const catalog = bridge.loadStaticLocations();
    assert.ok(Array.isArray(catalog));
    assert.equal(catalog.some((c) => String(c.id || '').includes('hl_atlas')), false, 'Marcos da internet (hl-world-atlas) devem ser removidos');
    const diags = catalog.filter((c) => c.mapId === 'diagon_alley');
    assert.ok(diags.length >= 1, 'Olivaras e experiências do servidor devem permanecer no mapa');

    // 5) Handshake CEF REAL (sem window.hmp!): callEvent + window.addEventListener integrados ao client/main.js
    const projSrc = fs.readFileSync(path.join(__dirname, '../ui/worldmap/projection.js'), 'utf8');
    const wmAppSrc = fs.readFileSync(path.join(__dirname, '../ui/worldmap/app.js'), 'utf8');
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    const shortcuts = [];
    const intervals = new Set();
    const timeouts = new Set();
    const webViews = new Map();
    const shownViews = [];
    const cEvents = new Map();
    let viewIdSeq = 0;

    const hmp = {
        logger: { create: () => ({ info: () => { }, warn: () => { }, error: () => { }, debug: () => { } }) },
        input: {
            controls: { acquire: () => ({ release: () => { } }), held: () => false },
            shortcuts: { register: (def) => { shortcuts.push(def); return () => { }; } },
        },
    };
    const bodyClasses = new Set(['wm-hidden']);
    const fakeBody = {
        classList: {
            add: (c) => bodyClasses.add(c),
            remove: (c) => bodyClasses.delete(c),
            contains: (c) => bodyClasses.has(c),
        },
    };
    const fakeListeners = new Map();
    const makeEl = (id) => {
        const cls = new Set();
        return {
            id,
            classList: {
                add: (c) => cls.add(c),
                remove: (c) => cls.delete(c),
                toggle: (c, f) => (f ? cls.add(c) : cls.delete(c)),
                contains: (c) => cls.has(c),
            },
            dataset: {},
            textContent: '',
            value: '',
            style: {},
            children: [],
            childElementCount: 0,
            innerHTML: '',
            width: 800,
            height: 600,
            clientWidth: 800,
            clientHeight: 600,
            addEventListener: () => { },
            appendChild: () => { },
            append: () => { },
            querySelectorAll: () => [],
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
            getContext: () => ({
                setTransform: () => { },
                fillRect: () => { },
                strokeRect: () => { },
                rect: () => { },
                clip: () => { },
                clearRect: () => { },
                beginPath: () => { },
                moveTo: () => { },
                lineTo: () => { },
                arc: () => { },
                stroke: () => { },
                fill: () => { },
                closePath: () => { },
                save: () => { },
                restore: () => { },
                translate: () => { },
                rotate: () => { },
                drawImage: () => { },
                setLineDash: () => { },
                measureText: () => ({ width: 50 }),
                strokeText: () => { },
                fillText: () => { },
            }),
        };
    };
    const elCache = new Map();
    const fakeDocument = {
        body: fakeBody,
        activeElement: fakeBody,
        getElementById: (id) => {
            if (!elCache.has(id)) elCache.set(id, makeEl(id));
            return elCache.get(id);
        },
        querySelectorAll: () => [],
        createElement: (tag) => makeEl(tag),
        createDocumentFragment: () => ({ appendChild: () => { } }),
    };

    const webEmitToVm = (id, evName, data) => {
        const v = webViews.get(id);
        if (!v || !v.isWorldMap) return;
        for (const fn of (fakeListeners.get(evName) || [])) {
            fn({ detail: data });
        }
    };

    vm.runInNewContext(clientSrc, {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); timeouts.add(t); return t; },
        clearTimeout: (t) => { timeouts.delete(t); clearTimeout(t); },
        setInterval: (fn, ms) => { const i = setInterval(fn, ms); i.unref?.(); intervals.add(i); return i; },
        clearInterval: (i) => { intervals.delete(i); clearInterval(i); },
        Imports: { get: (n) => (n === 'hmp-lib' ? hmp : null), hmpLib: hmp },
        Events: { on: (n, fn) => cEvents.set(n, fn), onServer: (n, fn) => cEvents.set(n, fn), emit: () => { }, emitServer: () => { } },
        Web: {
            createView: (url) => {
                const id = ++viewIdSeq;
                webViews.set(id, { id, url, isWorldMap: url.includes('/worldmap/'), handlers: new Map() });
                return id;
            },
            destroyView: () => { },
            showView: (id) => shownViews.push(webViews.get(id)?.url),
            hideView: () => { },
            focusView: () => { },
            emit: (id, ev, data) => webEmitToVm(id, ev, data),
            on: (id, ev, fn) => webViews.get(id)?.handlers.set(ev, fn),
        },
        Game: { isHUDReady: () => true, setKeySwallowed: () => { }, setMenuPageEnabled: () => { } },
        Hmp: hmp,
        LocalPlayer: { getPosition: () => greatHallPos, gameplayStat: () => 100, wand: { isEquipped: () => true }, restorePlayerInput: () => { } },
        Minimap: { state: () => ({ visible: true, map: 'Overland', region: 'Hogwarts', floor: 1 }) },
        MapIcons: { list: () => [] },
    }, { filename: 'viccs-ui/client/main.js' });

    const mShortcut = [...shortcuts].reverse().find((s) => s.id === 'worldmap-toggle');
    assert.ok(mShortcut && mShortcut.when());
    mShortcut.handler();

    const wmView = [...webViews.values()].find((v) => v.isWorldMap);
    assert.ok(wmView, 'Pressionar M deve criar WebView do worldmap');

    // Executa projection.js e app.js num contexto CEF real SEM window.hmp!
    const cefSandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; },
        document: fakeDocument,
        devicePixelRatio: 1,
        Image: function FakeImage() { this.complete = true; this.naturalWidth = 1024; this.naturalHeight = 1024; },
        addEventListener: (ev, fn) => {
            if (!fakeListeners.has(ev)) fakeListeners.set(ev, []);
            fakeListeners.get(ev).push(fn);
        },
        callEvent: (ev, raw) => {
            const h = wmView.handlers.get(ev);
            if (h) h(raw);
        },
    };
    cefSandbox.window = cefSandbox;
    cefSandbox.globalThis = cefSandbox;

    vm.runInNewContext(projSrc, cefSandbox, { filename: 'ui/worldmap/projection.js' });
    vm.runInNewContext(wmAppSrc, cefSandbox, { filename: 'ui/worldmap/app.js' });

    assert.ok(shownViews.some((u) => u && u.includes('/worldmap/')), 'callEvent(viccs:ui:worldmap:ready) deve abrir automaticamente o mapa pendente!');
    assert.equal(bodyClasses.has('wm-hidden'), false, 'worldmap/app.js deve receber CustomEvent viccs:ui:worldmap:open e exibir o mapa!');

    cEvents.get('resourceStop')('viccs-ui');
    for (const i of intervals) clearInterval(i);
    for (const t of timeouts) clearTimeout(t);
});

test('1.17.4.0.0.7n Atlas 4K, tiles Radar, ícones Nano Banana HL, bloqueio MapPawn nativo, Beco Diagonal sem dungeon, e AvatarPreview 1:1', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const proj = require('../ui/worldmap/projection');
    const { createWorldMapBridge } = require('../server/worldmap-bridge');
    const defaultCfg = require('../config/default.json');

    // 1) Blips da internet removidos + native MapIcons desligado por padrão
    assert.equal(defaultCfg.worldMap?.showNativeMapIcons, false);
    assert.equal(fs.existsSync(path.join(__dirname, '../server/hl-world-atlas.json')), true); // caso arquivo exista em disco, bridge não deve incluí-lo

    // 2) Todos os 9 tiles de radar otimizados e 8 medalhões Nano Banana HL existem e possuem tamanho real
    const radarFiles = [
        'highlands-medieval.jpg',
        'hogsmeade-medieval.jpg',
        'hogwarts-castle-medieval.jpg',
        'hogwarts-floor-subsolo.jpg',
        'hogwarts-floor-terreo.jpg',
        'hogwarts-floor-salas.jpg',
        'hogwarts-floor-torres.jpg',
        'diagon-medieval.jpg',
        'dungeon-parchment.jpg',
    ];
    for (const f of radarFiles) {
        const p4k = path.join(__dirname, '../ui/assets/maps', f);
        const pRadar = path.join(__dirname, '../ui/assets/maps/radar', f);
        assert.ok(fs.existsSync(p4k) && fs.statSync(p4k).size > 500000, `Mapa 4K deve ser >= 500 KB: ${f}`);
        assert.ok(fs.existsSync(pRadar) && fs.statSync(pRadar).size > 150000, `Tile radar otimizado deve existir: ${f}`);
    }
    for (const cat of ['quest', 'shop', 'travel', 'danger', 'landmark', 'house', 'magic', 'potion']) {
        const bp = path.join(__dirname, '../ui/assets/maps/blips', `blip_${cat}.png`);
        assert.ok(fs.existsSync(bp) && fs.statSync(bp).size > 5000, `Ícone HL faltando: blip_${cat}.png`);
    }

    // 3) Bug Beco Diagonal ('dungeon' minimapState no Overland/Sil_LondonDungeon_DungeonMap) e Estação de Hogsmeade -> Hogsmeade (não Hogwarts)
    const stationPos = { x: 399893.84, y: -486100.69, z: -84959.85 };
    assert.equal(proj.resolveMapId('Hogwarts', stationPos, { detail: true }), 'hogsmeade');
    assert.equal(proj.resolveMapId('Sil_LondonDungeon_DungeonMap', { x: 7465, y: 11738, z: 200 }, { detail: true }), 'diagon_alley');
    assert.equal(proj.resolveRegionLabel('dungeon', null, { map: 'dungeon', region: 'dungeon' }), 'Londres · Beco Diagonal');

    // 4) Blips customizados admin usam categoria semântica (nunca 'custom'), sem filtro 'Blips Admin' na NUI
    const wmHtml = fs.readFileSync(path.join(__dirname, '../ui/worldmap/index.html'), 'utf8');
    const wmCss = fs.readFileSync(path.join(__dirname, '../ui/worldmap/styles.css'), 'utf8');
    assert.equal(wmHtml.includes('data-cat="custom"'), false);
    assert.equal(wmHtml.includes('data-cat="native"'), false);
    assert.match(wmHtml, /\.\.\/ornaments\.js/);
    assert.equal(wmCss.includes('backdrop-filter'), false);

    // 5) AvatarPreview usa escala esquelética 1:1 (anti-explosão de capa/cabelo) e MapPawn fica trancado quando mapa customizado está ativo
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.match(clientSrc, /world:\s*\{\s*scale:\s*1\.0,\s*depth:\s*120,\s*margin:\s*16,\s*isolate:\s*true,?\s*\}/);
    assert.match(clientSrc, /function isCustomWorldMapActive\(\)/);
    assert.match(clientSrc, /function resolveEffectiveAreaId\(/);
    assert.match(clientSrc, /worldMapCloseGraceUntil/);
});

test('1.82.2.0.0.8b Beco Diagonal sem Dungeon/tactical_grid, config viccs-worldmaps.json, projecao real do Radar HUD e blips de NPCs no Mapa/Bussola/Minimapa', async () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');
    const proj = require('../ui/worldmap/projection');
    const { createWorldMapBridge } = require('../server/worldmap-bridge');
    const worldMapsData = require('../../../data/viccs-worldmaps.json');
    const worldMapsExample = require('../../../data/viccs-worldmaps.example.json');
    const worldMapsDefault = require('../config/worldmaps.default.json');

    // 1) Arquivos de configuracao viccs-worldmaps validos e sem tactical_grid visivel
    assert.equal(worldMapsData.hideTacticalGrid, true);
    assert.equal(worldMapsExample.hideTacticalGrid, true);
    assert.equal(worldMapsDefault.hideTacticalGrid, true);
    assert.ok(worldMapsData.maps.diagon_alley.mapPaths.includes('/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap'));

    // Reset com copia limpa apos configuracao para checar todos os assets referenciados
    proj.configure(worldMapsData);
    const uiBaseDir = path.join(__dirname, '../ui');
    const checkAssetUrl = (url, label) => {
        if (!url) return;
        const rel = String(url).replace(/^fw:\/\/resources\/viccs-ui\/ui\//i, '');
        const full = path.join(uiBaseDir, rel);
        assert.ok(fs.existsSync(full) && fs.statSync(full).size > 5000, `Asset ausente ou corrompido (${label}): ${url}`);
    };
    for (const [id, spec] of Object.entries(proj.WORLD_MAPS)) {
        checkAssetUrl(spec.image, `${id}.image`);
        checkAssetUrl(spec.radarImage, `${id}.radarImage`);
        if (spec.floorImages) {
            for (const [fk, fUrl] of Object.entries(spec.floorImages)) checkAssetUrl(fUrl, `${id}.floorImages.${fk}`);
        }
        if (spec.radarFloorImages) {
            for (const [fk, fUrl] of Object.entries(spec.radarFloorImages)) checkAssetUrl(fUrl, `${id}.radarFloorImages.${fk}`);
        }
    }

    // 2) Diagon Alley First Spawn nunca cai em Dungeon/tactical_grid (via mapPath, areaId ou matchBounds)
    const diagonSpawn = { x: 305.65, y: -1162.27, z: 308.65 };
    assert.equal(proj.resolveMapId('Dungeon', diagonSpawn, { mapPath: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap' }), 'diagon_alley');
    assert.equal(proj.resolveMapId('Dungeon', diagonSpawn), 'diagon_alley');
    assert.equal(proj.resolveMapId('dungeon', null, { minimapState: { map: 'dungeon', region: 'dungeon' } }), 'diagon_alley');
    assert.equal(proj.resolveRegionLabel('Dungeon', diagonSpawn, { map: 'dungeon', region: 'dungeon' }), 'Londres · Beco Diagonal');
    assert.equal(proj.resolveMapId('Dungeon', { x: 367954.81, y: -452212.03, z: -85200 }), 'hogwarts');
    assert.equal(proj.getVisibleMaps().some((m) => m.id === 'tactical_grid'), false);

    // Suporte dinamico a novo mapa customizado configurado em viccs-worldmaps
    proj.configure({
        ...worldMapsData,
        maps: {
            ...worldMapsData.maps,
            hogsmeade_test_mod: {
                id: 'hogsmeade_test_mod',
                label: 'Mod Arena Bruxa',
                navLabel: 'Arena Mod',
                mapPaths: ['/CustomMod/Maps/ArenaMod_DungeonMap'],
                areaIds: ['ArenaMod_DungeonMap'],
                image: 'fw://resources/viccs-ui/ui/assets/maps/hogsmeade-medieval.jpg',
                radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogsmeade-medieval.jpg',
                bounds: { minX: -5000, maxX: 5000, minY: -5000, maxY: 5000, invertY: false },
            },
        },
    });
    assert.equal(proj.resolveMapId('Dungeon', null, { mapPath: '/CustomMod/Maps/ArenaMod_DungeonMap' }), 'hogsmeade_test_mod');
    assert.equal(proj.resolveMapPathForArea('hogsmeade_test_mod'), '/CustomMod/Maps/ArenaMod_DungeonMap');
    proj.configure(worldMapsData);

    // 3) worldmap/index.html sem #wm-tactical-btn, sem assets/houses e com filtro NPCs
    const wmHtml = fs.readFileSync(path.join(__dirname, '../ui/worldmap/index.html'), 'utf8');
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const wmAppSrc = fs.readFileSync(path.join(__dirname, '../ui/worldmap/app.js'), 'utf8');
    assert.equal(wmHtml.includes('tactical_grid'), false);
    assert.equal(wmHtml.includes('assets/houses/'), false);
    assert.equal(wmAppSrc.includes('assets/houses/'), false);
    assert.match(wmHtml, /data-cat="npc"/);
    assert.match(hudHtml, /id="hud-compass-markers"/);

    // 4) WorldMap Bridge agrega NPCs do viccs-builder e responde a viccs:map:npcsUpdated
    const builderNpcs = [
        {
            npcId: 'npc_99711',
            name: 'Garnuff',
            title: 'Gringotts',
            engine: 'human',
            modelId: 'SK_Goblin',
            map: 'Sil_LondonDungeon_DungeonMap',
            virtualWorld: 0,
            enabled: true,
            position: { x: 7578, y: 11985, z: 291 },
            links: { dialogueId: 'dlg_gringotts' },
        },
        {
            npcId: 'npc_18249',
            name: 'ClaireBeaumont',
            title: 'Comerciante',
            engine: 'human',
            modelId: 'SK_Human',
            map: 'Sil_LondonDungeon_DungeonMap',
            virtualWorld: 0,
            enabled: true,
            position: { x: 4811, y: 4529, z: 212 },
            links: { shopId: 'shop_diagon_1' },
        },
        {
            npcId: 'npc_49559',
            name: 'TimothyTeasdale',
            title: 'Guia da Estação',
            engine: 'human',
            modelId: 'SK_Human',
            map: 'Overland',
            virtualWorld: 0,
            enabled: true,
            position: { x: 399367, y: -486963, z: -84962 },
            links: { dialogueId: 'dlg_timothy' },
        },
    ];
    const emittedServerEvents = [];
    const serverHooks = new Map();
    const clientHooks = new Map();
    const viewerPlayer = {
        id: 7,
        nickname: 'BruxoTeste',
        connected: true,
        virtualWorld: 0,
        position: diagonSpawn,
        location: () => ({ areaId: 'Dungeon', map: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap', position: diagonSpawn }),
        emit: (ev, raw) => emittedServerEvents.push({ id: 7, ev, data: JSON.parse(raw) }),
    };
    const bridge = createWorldMapBridge({
        config: { featureToggles: { enabled: true }, worldMap: { enabled: true, showNpcs: true } },
        worldMapsConfig: worldMapsData,
        getOptApi: (name) => (name === 'viccs-builder' ? { listNpcs: () => builderNpcs } : null),
        isPlayerStaff: async () => false,
        logger: { warn: () => { } },
        EventsRef: { on: (n, fn) => serverHooks.set(n, fn), onClient: (n, fn) => clientHooks.set(n, fn) },
        PlayerManagerRef: { getAll: () => [viewerPlayer] },
    });
    bridge.bindEvents();
    await bridge.syncPlayer(viewerPlayer);
    const wmSync = emittedServerEvents.find((e) => e.ev === 'viccs:ui:worldmap:data')?.data;
    assert.ok(wmSync && Array.isArray(wmSync.npcs) && wmSync.npcs.length === 3);
    assert.equal(wmSync.npcs.find((n) => n.npcId === 'npc_99711')?.mapId, 'diagon_alley');
    assert.equal(wmSync.npcs.find((n) => n.npcId === 'npc_49559')?.mapId, 'hogsmeade');

    await serverHooks.get('viccs:map:npcsUpdated')();
    assert.ok(emittedServerEvents.some((e) => e.ev === 'viccs:ui:worldmap:npcs'));

    // 5) HUD UI (app.js): Radar desenha diagon-medieval.jpg e Bussola exibe NPCs de Diagon Alley filtrando Hogsmeade
    const projSrc = fs.readFileSync(path.join(__dirname, '../ui/worldmap/projection.js'), 'utf8');
    const hudAppSrc = fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8');
    const radarDrawCalls = [];
    const makeDomNode = (id = '') => {
        const cls = new Set();
        const children = [];
        return {
            id,
            children,
            get childElementCount() { return children.length; },
            className: '',
            textContent: '',
            innerHTML: '',
            dataset: {},
            style: {},
            width: 216,
            height: 216,
            classList: {
                add: (c) => cls.add(c),
                remove: (c) => cls.delete(c),
                toggle: (c, f) => (f ? cls.add(c) : cls.delete(c)),
                contains: (c) => cls.has(c),
            },
            append: (...nodes) => children.push(...nodes),
            appendChild: (n) => { children.push(n); return n; },
            replaceChildren: (...nodes) => { children.length = 0; children.push(...nodes); },
            addEventListener: () => { },
            querySelectorAll: () => [],
            querySelector: () => null,
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }),
            getContext: () => ({
                setTransform: () => { },
                clearRect: () => { },
                fillRect: () => { },
                strokeRect: () => { },
                rect: () => { },
                clip: () => { },
                setLineDash: () => { },
                beginPath: () => { },
                moveTo: () => { },
                lineTo: () => { },
                arc: () => { },
                closePath: () => { },
                stroke: () => { },
                fill: () => { },
                save: () => { },
                restore: () => { },
                translate: () => { },
                rotate: () => { },
                measureText: () => ({ width: 50 }),
                strokeText: () => { },
                fillText: () => { },
                createRadialGradient: () => ({ addColorStop: () => { } }),
                drawImage: (img, dx, dy, dw, dh) => radarDrawCalls.push({ src: img?.src, dx, dy, dw, dh }),
            }),
        };
    };
    const hudDom = new Map();
    const hudListeners = new Map();
    const createdImages = [];
    class FakeImage {
        constructor() { this.complete = false; this.naturalWidth = 0; this._src = ''; createdImages.push(this); }
        set src(v) {
            this._src = String(v);
            this.complete = true;
            this.naturalWidth = 1536;
            if (typeof this.onload === 'function') this.onload();
        }
        get src() { return this._src; }
    }
    const hudSandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        Float32Array,
        Image: FakeImage,
        callEvent: () => { },
        document: {
            documentElement: { setAttribute: () => { } },
            body: makeDomNode('body'),
            getElementById: (id) => {
                if (!hudDom.has(id)) hudDom.set(id, makeDomNode(id));
                return hudDom.get(id);
            },
            createElement: (tag) => makeDomNode(tag),
            createDocumentFragment: () => {
                const kids = [];
                return { children: kids, appendChild: (n) => { kids.push(n); return n; } };
            },
        },
        window: null,
        addEventListener: (ev, fn) => {
            if (!hudListeners.has(ev)) hudListeners.set(ev, []);
            hudListeners.get(ev).push(fn);
        },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: () => { },
    };
    hudSandbox.window = hudSandbox;
    vm.runInNewContext(projSrc, hudSandbox, { filename: 'ui/worldmap/projection.js' });
    vm.runInNewContext(hudAppSrc, hudSandbox, { filename: 'ui/hud/app.js' });

    const renderListeners = hudListeners.get('viccs:ui:hud:update') || [];
    assert.ok(renderListeners.length === 1);
    renderListeners[0]({
        detail: {
            visible: true,
            worldMaps: worldMapsData,
            playerPos: { x: 4500, y: 2000, z: 210 },
            playerAreaId: 'Dungeon',
            playerMapPath: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
            cameraYaw: 90,
            minimapImage: null,
            useNativeMinimap: false,
            radarSpanCm: 9500,
            compassNpcRangeCm: 30000,
            compassMaxMarkers: 12,
            radarBlips: wmSync.npcs,
            quests: null,
        },
    });

    assert.ok(
        radarDrawCalls.some((c) => c.src === 'fw://resources/viccs-ui/ui/assets/maps/radar/diagon-medieval.jpg' && c.dw > 200 && c.dh > 200),
        'Radar da HUD deve projetar a imagem real do Beco Diagonal (diagon-medieval.jpg)',
    );
    assert.equal(hudDom.get('hud-minimap-region').textContent, 'Londres · Beco Diagonal');

    // Camera em yaw 90 (+Y): de (4500, 2000), Garnuff (7578, 11985) e ClaireBeaumont (4811, 4529) entram na bussola; TimothyTeasdale (Hogsmeade) NAO entra!
    const markersContainer = hudDom.get('hud-compass-markers');
    const renderedMarkers = markersContainer.children?.[0]?.children || [];
    assert.equal(renderedMarkers.length, 2, 'Bussola deve renderizar os 2 NPCs no campo de visao do Beco Diagonal sem misturar NPCs de Hogsmeade');
    assert.ok(renderedMarkers.some((el) => el.className.includes('is-shop')));
    assert.ok(renderedMarkers.some((el) => el.className.includes('is-dialogue')));

    // 6) WorldMap UI (worldmap/app.js): abrindo em Diagon Alley ('Dungeon' + mapPath) abre Beco Diagonal com contagem NPCs = 2
    const wmDom = new Map();
    const wmListeners = new Map();
    const wmBodyClasses = new Set(['wm-hidden']);
    const wmSandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        Image: FakeImage,
        callEvent: () => { },
        document: {
            documentElement: { setAttribute: () => { } },
            body: { classList: { add: (c) => wmBodyClasses.add(c), remove: (c) => wmBodyClasses.delete(c), contains: (c) => wmBodyClasses.has(c) } },
            getElementById: (id) => {
                if (!wmDom.has(id)) wmDom.set(id, makeDomNode(id));
                return wmDom.get(id);
            },
            querySelectorAll: () => [],
            createElement: (tag) => makeDomNode(tag),
            createDocumentFragment: () => {
                const kids = [];
                return { children: kids, appendChild: (n) => { kids.push(n); return n; } };
            },
        },
        window: null,
        addEventListener: (ev, fn) => {
            if (!wmListeners.has(ev)) wmListeners.set(ev, []);
            wmListeners.get(ev).push(fn);
        },
    };
    wmSandbox.window = wmSandbox;
    vm.runInNewContext(projSrc, wmSandbox, { filename: 'ui/worldmap/projection.js' });
    vm.runInNewContext(wmAppSrc, wmSandbox, { filename: 'ui/worldmap/app.js' });
    const wmOpenListeners = wmListeners.get('viccs:ui:worldmap:open') || [];
    assert.equal(wmOpenListeners.length, 1);
    wmOpenListeners[0]({
        detail: {
            worldMaps: worldMapsData,
            config: wmSync.config,
            playerAreaId: 'Dungeon',
            playerMapPath: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
            playerPos: diagonSpawn,
            playerYaw: 90,
            npcs: wmSync.npcs,
            locations: wmSync.locations,
            custom: [],
            quests: [],
            players: [],
            native: [],
        },
    });
    assert.equal(wmBodyClasses.has('wm-hidden'), false);
    assert.equal(wmDom.get('wm-map-title').textContent, 'Beco Diagonal (Londres)', 'WorldMap deve abrir no Beco Diagonal mesmo se HL reportar Dungeon');
    assert.equal(wmDom.get('wm-cnt-npc').textContent, '2', 'Filtro NPCs do WorldMap deve contabilizar os 2 NPCs do Beco Diagonal');
});

test('1.82.2.0.0.8c Hogsmeade afinidade 1:1, Beco Diagonal sem espelhamento (det>0), bussola real, modal coeso do WorldMap e atalho F5 de varinha', () => {
    const vm = require('vm');
    const fs = require('fs');
    const path = require('path');

    const rootDir = path.resolve(__dirname, '../../..');
    const proj = require('../ui/worldmap/projection');
    const worldMapsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/viccs-worldmaps.json'), 'utf8'));
    const uiCfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/viccs-ui.json'), 'utf8'));
    const uiDefaultCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
    const uiExampleCfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/viccs-ui.example.json'), 'utf8'));
    const { buildHudConfigPayload } = require('../server/service');

    proj.configure(worldMapsData);

    // 1) Hogsmeade affine det > 0 e projecao correta da Estacao & Timothy na borda oeste da plataforma (sem empurrar para o lado leste do edificio)
    const hmSpec = proj.getMapSpec('hogsmeade');
    assert.ok(hmSpec?.affine, 'Hogsmeade deve possuir matriz afim calibrada 1:1');
    assert.ok((hmSpec.affine.a * hmSpec.affine.d - hmSpec.affine.b * hmSpec.affine.c) > 0, 'Hogsmeade affine det > 0 (nao espelhado)');
    const timUv = proj.projectWorldToUV(399366.84, -486963.25, 'hogsmeade');
    const staUv = proj.projectWorldToUV(399893.84, -486100.69, 'hogsmeade');
    assert.ok(timUv.u >= 0.77 && timUv.u <= 0.79, `Timothy na plataforma/trilhos (u=${timUv.u})`);
    assert.ok(staUv.u >= 0.785 && staUv.u <= 0.805, `StationSpawn na plataforma da estacao (u=${staUv.u})`);
    assert.ok(timUv.u < staUv.u, 'Timothy fica a Oeste de StationSpawn');

    // 2) Beco Diagonal com similaridade rigida det > 0 (nao espelhado)
    const dgSpec = proj.getMapSpec('diagon_alley');
    assert.ok(dgSpec?.affine, 'Diagon Alley deve usar similaridade calibrada');
    assert.ok((dgSpec.affine.a * dgSpec.affine.d - dgSpec.affine.b * dgSpec.affine.c) > 0, 'Diagon Alley affine det > 0 (nao espelhado)');
    const vassUv = proj.projectWorldToUV(3116.23, 5941.55, 'diagon_alley');
    const malkUv = proj.projectWorldToUV(4687.3, 4671.28, 'diagon_alley');
    assert.ok(vassUv.inBounds && malkUv.inBounds);
    assert.ok(vassUv.v > malkUv.v, 'Em Beco Diagonal nao-espelhado, Vassouras (direita) fica abaixo-direita de Malkin (esquerda) na avenida');
    assert.equal(proj.yawToCompassDeg(27, 'hogsmeade'), 117, 'Camera yaw +27 UE4 em Hogsmeade corresponde a SE 117° na bussola');
    assert.equal(proj.yawToCompassDeg(-90, 'overland'), 0, 'Camera yaw -90 UE4 em Overland corresponde a N 0° na bussola');

    // 3) HUD App: bussola mostra SE 117° (cameraYaw=27) e atualiza atalho F5 de varinha
    const hudDom = new Map();
    const hudListeners = new Map();
    const makeNode = (id) => {
        const classes = new Set();
        const node = {
            id,
            textContent: '',
            value: '',
            src: '',
            dataset: {},
            children: [],
            style: { setProperty: () => { } },
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (x, f) => { if (f === undefined ? !classes.has(x) : Boolean(f)) classes.add(x); else classes.delete(x); },
                contains: (x) => classes.has(x),
            },
            setAttribute: () => { },
            addEventListener: () => { },
            append: (...n) => node.children.push(...n),
            appendChild: (n) => { node.children.push(n); return n; },
            replaceChildren: (...n) => { node.children = [...n]; },
            get childElementCount() { return node.children.length; },
            querySelectorAll: () => [],
            querySelector: () => null,
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }),
            getContext: () => ({
                setTransform: () => { }, clearRect: () => { }, fillRect: () => { }, strokeRect: () => { },
                beginPath: () => { }, moveTo: () => { }, lineTo: () => { }, arc: () => { }, closePath: () => { },
                stroke: () => { }, fill: () => { }, save: () => { }, restore: () => { }, drawImage: () => { },
                createRadialGradient: () => ({ addColorStop: () => { } }),
            }),
        };
        return node;
    };
    class FakeImage {
        set src(v) { this._src = v; this.complete = true; this.naturalWidth = 1024; }
        get src() { return this._src || ''; }
    }
    const hudSandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date, Float32Array,
        Image: FakeImage,
        callEvent: () => { },
        document: {
            documentElement: { setAttribute: () => { } },
            body: makeNode('body'),
            getElementById: (id) => {
                if (!hudDom.has(id)) hudDom.set(id, makeNode(id));
                return hudDom.get(id);
            },
            createElement: (tag) => makeNode(tag),
            createDocumentFragment: () => ({ children: [], appendChild(n) { this.children.push(n); return n; } }),
        },
        window: null,
        addEventListener: (ev, fn) => {
            if (!hudListeners.has(ev)) hudListeners.set(ev, []);
            hudListeners.get(ev).push(fn);
        },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: () => { },
    };
    hudSandbox.window = hudSandbox;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/worldmap/projection.js'), 'utf8'), hudSandbox, { filename: 'projection.js' });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/hud/app.js'), 'utf8'), hudSandbox, { filename: 'hud/app.js' });

    const onHudUpdate = hudListeners.get('viccs:ui:hud:update')[0];
    onHudUpdate({
        detail: {
            visible: true,
            worldMaps: worldMapsData,
            playerPos: { x: 399366.84, y: -486963.25, z: -84962.36 },
            playerAreaId: 'Overland',
            cameraYaw: 27,
            wandEquipped: true,
            wandToggleKey: 'F5',
            quests: null,
        },
    });
    assert.equal(hudDom.get('compass-heading-text').textContent, 'SE 117°');
    assert.equal(hudDom.get('hud-wand-text').textContent, 'Varinha em Mãos');
    assert.equal(hudDom.get('hud-wand-toggle-key').textContent, 'F5');
    assert.equal(hudDom.get('hud-wand-key-hint').classList.contains('is-active'), true);

    // 4) Layout do WorldMap: pilula de waypoint movida para viewport (nao quebra topbar) e footer fora do viewport
    const wmHtml = fs.readFileSync(path.join(__dirname, '../ui/worldmap/index.html'), 'utf8');
    const wmCss = fs.readFileSync(path.join(__dirname, '../ui/worldmap/styles.css'), 'utf8');
    const hudHtml = fs.readFileSync(path.join(__dirname, '../ui/hud/index.html'), 'utf8');
    const topbarBlock = wmHtml.slice(wmHtml.indexOf('<header'), wmHtml.indexOf('</header>'));
    assert.equal(topbarBlock.includes('wm-waypoint-pill'), false, 'Pill de waypoint nao deve residir dentro da topbar');
    assert.ok(wmHtml.includes('id="wm-waypoint-pill"'));
    assert.ok(wmHtml.indexOf('class="wm-footer-hints"') > wmHtml.indexOf('</main>'), 'Footer hints deve ficar fora de .wm-viewport');
    assert.match(wmCss, /\.wm-waypoint-pill\s*\{[\s\S]*white-space:\s*nowrap/);
    assert.ok(hudHtml.includes('id="hud-wand-key-hint"') && hudHtml.includes('action-wand.svg') && hudHtml.includes('id="hud-wand-toggle-key"'));

    // 5) Atalho F5 de varinha: configs, server handler e client shortcut + toggle (sem engolir teclas HL)
    assert.equal(uiCfg.hud.wandToggleKey, 'f5');
    assert.equal(uiDefaultCfg.hud.wandToggleKey, 'f5');
    assert.equal(uiExampleCfg.hud.wandToggleKey, 'f5');
    assert.equal(buildHudConfigPayload(uiCfg).wandToggleKey, 'f5');

    const srvEvents = new Map();
    const cliHandlers = new Map();
    const srvSandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        setTimeout: () => 1, clearTimeout: () => { }, setInterval: () => 1, clearInterval: () => { },
        require: (id) => require(id.startsWith('.') ? path.resolve(__dirname, '../server', id) : id),
        Imports: {
            get: (name) => name === 'hmp-lib'
                ? { logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) }, rateLimit: { create: () => ({ allow: () => true }) } }
                : (name === 'hmp-ui' ? {} : { config: { load: () => uiCfg }, registry: { register: () => { }, setReady: () => { } }, ecosystem: { getApi: () => null }, safeImport: () => null }),
        },
        Exports: { register: () => { } },
        Events: { on: (e, fn) => srvEvents.set(e, fn), onClient: (e, fn) => cliHandlers.set(e, fn), emit: () => { } },
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8'), srvSandbox, { filename: 'viccs-ui/server/main.js' });

    let srvEquipped = false;
    const mockSrvPlayer = {
        id: 42,
        connected: true,
        wand: {
            isEquipped: () => srvEquipped,
            equip: () => { srvEquipped = true; },
            unequip: () => { srvEquipped = false; },
        },
    };
    cliHandlers.get('viccs:ui:wand:toggle')?.(mockSrvPlayer, JSON.stringify({ equipped: true }));
    assert.equal(srvEquipped, true, 'Servidor deve empunhar a varinha do jogador');
    cliHandlers.get('viccs:ui:wand:toggle')?.(mockSrvPlayer, JSON.stringify({ equipped: false }));
    assert.equal(srvEquipped, false, 'Servidor deve guardar a varinha ao alternar');

    const shortcuts = new Map();
    const swallowed = [];
    const cliEvents = new Map();
    const serverEmits = [];
    let localEquipped = false;
    let fakeNowMs = 50000;
    class FakeDate extends Date { static now() { return fakeNowMs; } }
    const cliSandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date: FakeDate,
        setTimeout: () => 1, clearTimeout: () => { }, setInterval: () => 1, clearInterval: () => { },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => { }, warn: () => { }, debug: () => { } }) },
                input: {
                    shortcuts: { register: (def) => { shortcuts.set(def.id, def); return () => { }; } },
                    controls: { held: () => false, acquire: () => ({ release: () => { } }) },
                },
            }),
        },
        Events: {
            on: (ev, fn) => cliEvents.set(ev, fn),
            emit: () => { },
            emitServer: (ev, raw) => serverEmits.push({ ev, raw }),
        },
        Web: { createView: () => 9, on: () => { }, emit: () => { }, showView: () => { }, hideView: () => { }, focusView: () => { }, isViewVisible: () => true },
        Game: { setKeySwallowed: (k, v) => swallowed.push({ k, v }), isMenuOpen: () => false, areControlsLocked: () => false, notify: () => { } },
        Hud: { hideGroup: () => { }, showGroup: () => { } },
        Minimap: { state: () => ({ areaId: 'Overland', region: 'hogsmeade' }) },
        LocalPlayer: {
            position: { x: 399366.84, y: -486963.25, z: -84962.36 },
            location: () => ({ areaId: 'Overland', map: '/Game/Levels/Overland/Overland' }),
            gameplayStat: () => 100,
            wand: {
                isEquipped: () => localEquipped,
                equip: () => { localEquipped = true; },
                unequip: () => { localEquipped = false; },
            },
        },
        Camera: { capture: () => ({ rotation: { yaw: 27 } }) },
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8'), cliSandbox, { filename: 'viccs-ui/client/main.js' });
    cliEvents.get('viccs:ui:hud:meta')?.(JSON.stringify({ hasCharacter: true, house: 'gryffindor', name: 'TESTE F' }));
    cliEvents.get('viccs:ui:hud:config')?.(JSON.stringify(buildHudConfigPayload(uiCfg)));

    const wandDef = shortcuts.get('wand-equip-toggle');
    assert.ok(wandDef, 'Client deve registrar atalho wand-equip-toggle');
    assert.equal(wandDef.key, 'f5');
    assert.equal(wandDef.when(), true);
    assert.equal(swallowed.some((s) => s.k === 'f5'), false, 'Tecla F5 nao deve engolir teclas nativas');

    wandDef.handler();
    assert.equal(localEquipped, true);
    assert.equal(JSON.parse(serverEmits.at(-1).raw).equipped, true);
    // Segundo toque imediato (< 280ms) respeita anti-bounce; apos 320ms guarda a varinha
    wandDef.handler();
    assert.equal(localEquipped, true);
    fakeNowMs += 320;
    wandDef.handler();
    assert.equal(localEquipped, false);
    assert.equal(JSON.parse(serverEmits.at(-1).raw).equipped, false);
});


