// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Post-Deploy fb07b9b Frente B Tests
// (Talentos T + Índice, Atalhos & Câmera no Sistema, Conjuntos I–IV)
// Arquivo: server/tests/fix-post-deploy-b-controls.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const { buildDefaultDestinations, HUB_ICON_BASE } = require('../resources/viccs-ui/server/hub-snapshot');

// ── 1. viccs-talents/package.json declara exports de controle ────
test('1. viccs-talents/package.json declara toggle, rebindToggleKey e getToggleKey em mafiahub.exports', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'resources/viccs-talents/package.json'), 'utf8'));
    const exp = pkg?.mafiahub?.exports || [];
    assert.ok(exp.includes('talents'), 'export talents preservado');
    assert.ok(exp.includes('status'), 'export status preservado');
    assert.ok(exp.includes('toggle'), 'export toggle presente');
    assert.ok(exp.includes('rebindToggleKey'), 'export rebindToggleKey presente');
    assert.ok(exp.includes('getToggleKey'), 'export getToggleKey presente');
});

// ── 2. viccs-talents/ui/app.js usa callEvent + window.addEventListener (ArcaneMP CEF) ──
test('2. viccs-talents/ui/app.js usa bridge CEF real (callEvent + window.addEventListener) e emite viccs:talents:ui:ready', () => {
    const uiSrc = fs.readFileSync(path.join(ROOT, 'resources/viccs-talents/ui/app.js'), 'utf8');
    const emitted = [];
    const windowListeners = new Map();
    const makeEl = () => ({
        textContent: '',
        innerHTML: '',
        className: '',
        disabled: false,
        title: '',
        src: '',
        dataset: {},
        style: { setProperty() {}, width: '', transform: '' },
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        setAttribute() {},
        appendChild() {},
        addEventListener() {},
        getBoundingClientRect: () => ({ width: 920, height: 660 }),
        querySelectorAll: () => [],
        closest: () => null,
    });
    const ctx = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        JSON,
        Map,
        Set,
        setTimeout: () => 1,
        clearTimeout: () => {},
        callEvent: (name, payload) => emitted.push({ name, payload: JSON.parse(payload || '{}') }),
        document: {
            getElementById: () => makeEl(),
            createElement: () => makeEl(),
            createElementNS: () => makeEl(),
        },
        window: {
            addEventListener: (ev, fn) => {
                const list = windowListeners.get(ev) || [];
                list.push(fn);
                windowListeners.set(ev, list);
            },
        },
    };
    vm.runInNewContext(uiSrc, ctx, { filename: 'viccs-talents-ui-app.js' });

    assert.equal(
        emitted.some((e) => e.name === 'viccs:talents:ui:ready'),
        true,
        'deve emitir viccs:talents:ui:ready via callEvent no boot CEF',
    );
    assert.ok(windowListeners.has('viccs:talents:ui:state'), 'deve ouvir viccs:talents:ui:state no window');
    assert.ok(windowListeners.has('viccs:talents:ui:feedback'), 'deve ouvir viccs:talents:ui:feedback no window');
    assert.ok(windowListeners.has('viccs:talents:ui:opened'), 'deve ouvir viccs:talents:ui:opened no window');

    // Fecha via ESC no window
    const keydowns = windowListeners.get('keydown') || [];
    assert.ok(keydowns.length > 0);
    let prevented = false;
    keydowns[0]({ key: 'Escape', preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(
        emitted.some((e) => e.name === 'viccs:talents:ui:close'),
        true,
        'ESC deve emitir viccs:talents:ui:close via callEvent',
    );
});

// ── 3. viccs-talents/client/main.js abre/fecha via T e viccs:talents:open sem travar em otherMenuOpen ──
test('3. viccs-talents/client/main.js abre por viccs:talents:open (pendente -> ready), alterna com T e fecha com Esc sem travar menuState', () => {
    const clientSrc = fs.readFileSync(path.join(ROOT, 'resources/viccs-talents/client/main.js'), 'utf8');
    const events = new Map();
    const emittedEvents = [];
    const emittedServer = [];
    const webHandlers = new Map();
    const webActions = [];
    const shortcuts = new Map();
    const registeredExports = new Map();
    let controlsHeld = false;
    let leaseReleased = 0;

    const ctx = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        JSON,
        Map,
        Set,
        setTimeout: () => 1,
        clearTimeout: () => {},
        Exports: { register: (name, val) => registeredExports.set(name, val) },
        Events: {
            on: (ev, fn) => {
                const list = events.get(ev) || [];
                list.push(fn);
                events.set(ev, list);
            },
            emit: (ev, raw) => emittedEvents.push({ ev, data: typeof raw === 'string' ? JSON.parse(raw) : raw }),
            emitServer: (ev, raw) => emittedServer.push({ ev, raw }),
        },
        Web: {
            createView: () => 7,
            on: (viewId, ev, fn) => webHandlers.set(`${viewId}:${ev}`, fn),
            emit: (viewId, ev, data) => webActions.push({ op: 'emit', viewId, ev, data }),
            showView: (viewId) => webActions.push({ op: 'show', viewId }),
            hideView: (viewId) => webActions.push({ op: 'hide', viewId }),
            focusView: (viewId, focused) => webActions.push({ op: 'focus', viewId, focused }),
            destroyView: (viewId) => webActions.push({ op: 'destroy', viewId }),
        },
        Imports: {
            get: () => ({
                logger: { create: () => ({ info() {}, warn() {}, debug() {}, error() {} }) },
                input: {
                    controls: {
                        held: () => controlsHeld,
                        acquire: () => ({ release: () => { leaseReleased += 1; } }),
                    },
                    shortcuts: {
                        register: (spec) => {
                            shortcuts.set(spec.id, spec);
                            return () => {
                                if (shortcuts.get(spec.id) === spec) shortcuts.delete(spec.id);
                            };
                        },
                        unregister: (_res, id) => { shortcuts.delete(id); },
                    },
                },
            }),
        },
    };
    const emitClientEvent = (ev, payload) => {
        for (const fn of (events.get(ev) || [])) {
            fn(typeof payload === 'string' ? payload : JSON.stringify(payload));
        }
    };

    vm.runInNewContext(clientSrc, ctx, { filename: 'viccs-talents-client-main.js' });

    assert.equal(typeof registeredExports.get('toggle'), 'function');
    assert.equal(typeof registeredExports.get('rebindToggleKey'), 'function');
    assert.equal(registeredExports.get('getToggleKey')(), 't');

    // Simula viccs:talents:open chegando ANTES do ready da view 7
    emitClientEvent('viccs:talents:open', { state: { level: 5, nodes: [] } });
    assert.equal(webActions.some((a) => a.op === 'show'), false, 'aguarda ready antes de exibir');

    // Agora UI emite ready -> abre automaticamente!
    webHandlers.get('7:viccs:talents:ui:ready')();
    assert.equal(webActions.some((a) => a.op === 'show' && a.viewId === 7), true, 'deve exibir view 7 após ready');
    assert.equal(webActions.some((a) => a.op === 'focus' && a.viewId === 7 && a.focused === true), true);
    assert.ok(shortcuts.has('talents-close-esc'), 'ESC dinâmico registrado ao abrir');

    // Fecha via ESC
    shortcuts.get('talents-close-esc').handler();
    assert.equal(webActions.some((a) => a.op === 'hide' && a.viewId === 7), true);
    assert.equal(leaseReleased, 1);
    assert.equal(
        emittedEvents.some((e) => e.ev === 'viccs:ui:overlayClosed' && e.data?.source === 'viccs-talents:panel'),
        true,
    );

    // Menu state com 2 fontes: fechar uma via overlayClosed e outra via menuState libera tecla T
    emitClientEvent('viccs:ui:menuState', { source: 'book', open: true });
    emitClientEvent('viccs:ui:menuState', { source: 'eye', open: true });
    assert.equal(shortcuts.get('talents-toggle').when(), false);
    emitClientEvent('viccs:ui:menuState', { source: 'book', open: false });
    assert.equal(shortcuts.get('talents-toggle').when(), false, 'eye ainda aberto');
    emitClientEvent('viccs:ui:overlayClosed', { source: 'eye' });
    assert.equal(shortcuts.get('talents-toggle').when(), true, 'overlayClosed destrava tecla T');

    // Abre via tecla T e fecha via viccs:talents:ui:close
    shortcuts.get('talents-toggle').handler();
    webHandlers.get('7:viccs:talents:ui:close')();
    assert.equal(leaseReleased, 2);

    // Rebind dinâmico via viccs:keybinds:changed
    emitClientEvent('viccs:keybinds:changed', { 'talents-toggle': 'g' });
    assert.equal(registeredExports.get('getToggleKey')(), 'g');
    assert.equal(shortcuts.get('talents-toggle').key, 'g');
});

// ── 4. Hub Sistema tem destino "Atalhos & Câmera" com ícone HL real ──
test('4. hub-snapshot e book/app.js expõem Atalhos & Câmera na página Sistema com ícone HL real', () => {
    const dests = buildDefaultDestinations();
    const kb = dests.find((d) => d.id === 'keybinds');
    assert.ok(kb, 'destino keybinds registrado');
    assert.equal(kb.group, 'system');
    assert.equal(kb.label, 'Atalhos & Câmera');
    assert.equal(kb.action?.target, 'keybinds');
    assert.ok(kb.icon.startsWith(`${HUB_ICON_BASE}/hl/`), 'usa ícone HL real');

    const relIcon = kb.icon.replace('fw://resources/viccs-ui/ui/', '');
    const iconPath = path.join(ROOT, 'resources/viccs-ui/ui', relIcon);
    assert.equal(fs.existsSync(iconPath), true, `ícone HL existe em disco: ${iconPath}`);

    const bookSrc = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/ui/book/app.js'), 'utf8');
    assert.match(bookSrc, /id:\s*'open-keybinds-settings'/);
    assert.match(bookSrc, /action:\s*'open-keybinds'/);
    assert.match(bookSrc, /Atalhos & Câmera/);
});

// ── 5. viccs-ui/client/main.js: keybinds view adapter + shortcuts dinâmicos spell-loadout-next/prev + forward loadout ──
test('5. viccs-ui/client/main.js integra keybinds:open/close, adapta {event,payload}, registra X/U dinâmicos e encaminha loadout', () => {
    const src = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/client/main.js'), 'utf8');

    // Interceptação no Livro (Sistema + Índice)
    assert.match(src, /'open-keybinds'[\s\S]*?openKeybindsPanel\(\)/);
    assert.match(src, /'keybinds'[\s\S]*?openKeybindsPanel\(\)/);

    // Ciclo de abertura/fechamento da tela de Atalhos & Câmera com lease + Escape
    assert.match(src, /function openKeybindsPanel\(\)/);
    assert.match(src, /function closeKeybindsPanel\(\)/);
    assert.match(src, /closeBookOverlay\(true\)/);
    assert.match(src, /id:\s*'keybinds-close-esc'/);
    assert.match(src, /source:\s*'viccs-ui:keybinds'/);

    // Adaptador { event, payload } vindo de ui/keybinds/app.js (incluindo keybinds:ready e keybinds:close)
    assert.match(src, /const evt = String\(msg\.event \|\| msg\.action \|\| ''\)/);
    assert.match(src, /if \(evt === 'keybinds:ready' && !keybindsReady\)/);
    assert.match(src, /if \(evt === 'keybinds:close'\)/);

    // Shortcuts dinâmicos X/U + rebind + emitServer viccs:spells:loadout:cycle
    assert.match(src, /function registerDynamicShortcut\(/);
    assert.match(src, /'spell-loadout-next'/);
    assert.match(src, /'spell-loadout-prev'/);
    assert.match(src, /viccs:spells:loadout:cycle[\s\S]*?delta:\s*1/);
    assert.match(src, /viccs:spells:loadout:cycle[\s\S]*?delta:\s*-1/);
    assert.match(src, /let spellLoadoutNextKey = 'x';/);
    assert.match(src, /let spellLoadoutPrevKey = 'u';/);

    // Encaminhamento de loadout para hudView via viccs:spells:state, viccs:ui:hud:spells e viccs:spells:hudSync
    assert.match(src, /Events\.on\('viccs:spells:state'/);
    assert.match(src, /Web\.emit\(hudView,\s*'viccs:ui:hud:loadout'/);
    assert.match(src, /function applyEffectiveKeybinds\(effective\)/);

    // Execução real do bloco de keybinds/loadout extraído
    const startIdx = src.indexOf("const KEYBINDS_URL = 'fw://resources/viccs-ui/ui/keybinds/index.html';");
    assert.ok(startIdx > 0);
    const snippet = src.slice(startIdx);

    const events = new Map();
    const shortcuts = new Map();
    const emittedServer = [];
    const emittedEvents = [];
    const webEmits = [];
    const webHandlers = new Map();
    let bookClosed = 0;
    let leaseCount = 0;
    let leaseReleased = 0;

    const ctx = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        JSON,
        Map,
        Set,
        parseJsonSafe: (raw, fb) => {
            try { return typeof raw === 'string' ? JSON.parse(raw) : (raw ?? fb); } catch (_) { return fb; }
        },
        cameraController: {
            getState: () => ({ supported: true, firstPerson: false, distanceScale: 1 }),
            toggleFirstPerson: () => ({ supported: true, firstPerson: true, distanceScale: 1 }),
            setDistanceScale: (scale) => ({ supported: true, firstPerson: false, distanceScale: Number(scale) }),
        },
        hudView: 12,
        hudReady: true,
        hudSpells: { activeLoadoutIndex: 0, activeLoadoutRoman: 'I', loadoutCount: 4 },
        bookOpen: false,
        hudEditorOpen: false,
        worldMapOpen: false,
        gringottesOpen: false,
        marketOpen: false,
        eyeOpen: false,
        parchmentFocused: false,
        crosshairEditorOpen: false,
        activeExternalOverlays: new Set(),
        closeEyeOverlay() {},
        closeWorldMapOverlay() {},
        closeBookOverlay: () => { bookClosed += 1; },
        Hmp: {
            input: {
                controls: {
                    held: () => false,
                    acquire: () => { leaseCount += 1; return { release: () => { leaseReleased += 1; } }; },
                },
                shortcuts: {
                    register: (spec) => {
                        shortcuts.set(spec.id, spec);
                        return () => { if (shortcuts.get(spec.id) === spec) shortcuts.delete(spec.id); };
                    },
                    unregister: (_res, id) => { shortcuts.delete(id); },
                },
            },
        },
        Web: {
            createView: () => 21,
            on: (v, ev, fn) => webHandlers.set(`${v}:${ev}`, fn),
            emit: (v, ev, data) => webEmits.push({ v, ev, data }),
            showView() {},
            hideView() {},
            focusView() {},
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            emit: (ev, raw) => emittedEvents.push({ ev, raw }),
            emitServer: (ev, raw) => emittedServer.push({ ev, data: JSON.parse(raw || '{}') }),
        },
    };
    vm.runInNewContext(snippet, ctx, { filename: 'viccs-ui-client-keybinds-slice.js' });

    // Shortcuts padrão X/U
    assert.equal(shortcuts.get('spell-loadout-next').key, 'x');
    assert.equal(shortcuts.get('spell-loadout-prev').key, 'u');
    shortcuts.get('spell-loadout-next').handler();
    shortcuts.get('spell-loadout-prev').handler();
    assert.deepEqual(
        emittedServer.filter((e) => e.ev === 'viccs:spells:loadout:cycle').map((e) => e.data.delta),
        [1, -1],
    );

    // Rebind via viccs:ui:keybinds:effective atualiza X/U e avisa HUD
    events.get('viccs:ui:keybinds:effective')(JSON.stringify({
        'spell-loadout-next': 'r',
        'spell-loadout-prev': 'q',
        'talents-toggle': 'g',
    }));
    assert.equal(shortcuts.get('spell-loadout-next').key, 'r');
    assert.equal(shortcuts.get('spell-loadout-prev').key, 'q');
    assert.equal(webEmits.some((e) => e.ev === 'viccs:ui:hud:loadout' && e.data.nextKey === 'r' && e.data.prevKey === 'q'), true);

    // Abre painel de keybinds fecha o livro e adquire lease
    events.get('viccs:ui:keybinds:open')();
    assert.equal(bookClosed, 1);
    assert.equal(leaseCount, 1);
    assert.equal(shortcuts.get('spell-loadout-next').when(), false, 'bloqueado enquanto keybindsOpen');

    // Simula keybinds:ready via action (formato real do ui/keybinds/app.js)
    events.get('viccs:ui:keybinds:state')(JSON.stringify({ items: [], effective: { 'spell-loadout-next': 'p' } }));
    assert.equal(shortcuts.get('spell-loadout-next').key, 'p', 'effective em state também aplica rebind (pós-relog)');
    webHandlers.get('21:action')(JSON.stringify({ event: 'keybinds:ready', payload: {} }));
    assert.equal(webEmits.some((e) => e.v === 21 && e.ev === 'viccs:ui:keybinds:state'), true, 'pending state entregue após keybinds:ready');

    // Fecha via action keybinds:close libera lease
    webHandlers.get('21:action')(JSON.stringify({ event: 'keybinds:close', payload: {} }));
    assert.equal(leaseReleased, 1);
    assert.equal(shortcuts.get('spell-loadout-next').when(), true);
});

// ── 6. HUD badge I–IV cicla corretamente e atualiza com teclas remapeadas ──
test('6. viccs-ui/ui/hud/app.js atualiza badge I–IV (I→II→III→IV→I), expõe pointer-events:auto e dispara spells:loadout:cycle', () => {
    const hudSrc = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/ui/hud/app.js'), 'utf8');
    assert.match(hudSrc, /pointer-events:auto/);
    assert.match(hudSrc, /send\('spells:loadout:cycle', \{ delta: 1 \}\)/);
    assert.match(hudSrc, /send\('spells:loadout:cycle', \{ delta: -1 \}\)/);

    const startIdx = hudSrc.indexOf('const MAX_SPELL_SLOTS = 4;');
    const endIdx = hudSrc.indexOf('function renderSpells(');
    assert.ok(startIdx > 0 && endIdx > startIdx);
    const slice = hudSrc.slice(startIdx, endIdx);

    let createdBadge = null;
    const sent = [];
    const badgeListeners = new Map();
    const ctx = {
        editorOpen: false,
        spellsBarEl: {
            parentElement: {
                insertBefore: (el) => { createdBadge = el; },
            },
        },
        send: (ev, payload) => sent.push({ ev, payload }),
        document: {
            getElementById: () => createdBadge,
            createElement: () => ({
                id: '',
                type: '',
                className: '',
                style: { cssText: '' },
                textContent: '',
                title: '',
                dataset: {},
                setAttribute() {},
                addEventListener: (ev, fn) => badgeListeners.set(ev, fn),
            }),
        },
    };
    vm.runInNewContext(slice, ctx, { filename: 'viccs-ui-hud-loadout-slice.js' });

    const steps = [
        { idx: 0, roman: 'I' },
        { idx: 1, roman: 'II' },
        { idx: 2, roman: 'III' },
        { idx: 3, roman: 'IV' },
        { idx: 0, roman: 'I' },
    ];
    for (const s of steps) {
        ctx.updateLoadoutIndicator({ activeLoadoutIndex: s.idx, activeLoadoutRoman: s.roman, nextKey: 'x', prevKey: 'u' });
        assert.equal(createdBadge.dataset.loadoutRoman, s.roman);
        assert.equal(createdBadge.dataset.loadoutIndex, String(s.idx));
        assert.ok(createdBadge.textContent.includes(s.roman));
    }
    assert.match(createdBadge.style.cssText, /pointer-events:auto/);
    badgeListeners.get('click')();
    badgeListeners.get('contextmenu')({ preventDefault() {} });
    assert.deepEqual(
        JSON.parse(JSON.stringify(sent)),
        [
            { ev: 'spells:loadout:cycle', payload: { delta: 1 } },
            { ev: 'spells:loadout:cycle', payload: { delta: -1 } },
        ],
    );

    // Atualização de tecla remapeada
    ctx.updateLoadoutIndicator({ activeLoadoutIndex: 2, activeLoadoutRoman: 'III', nextKey: 'r', prevKey: 'q' });
    assert.equal(createdBadge.textContent, 'III · Q/R');
});
