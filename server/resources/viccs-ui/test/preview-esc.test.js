'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeDomEl(tag = 'div', id = '') {
    const classes = new Set();
    const attrs = {};
    const listeners = new Map();
    const styleProps = new Map();
    const el = {
        tagName: String(tag).toUpperCase(),
        id,
        className: '',
        textContent: '',
        value: '',
        src: '',
        alt: '',
        title: '',
        dataset: {},
        children: [],
        style: {
            setProperty: (k, v) => styleProps.set(k, v),
            getPropertyValue: (k) => styleProps.get(k) || '',
        },
        classList: {
            add: (...xs) => xs.forEach((x) => classes.add(x)),
            remove: (...xs) => xs.forEach((x) => classes.delete(x)),
            toggle: (x, force) => (force === undefined
                ? (classes.has(x) ? classes.delete(x) : classes.add(x))
                : (force ? classes.add(x) : classes.delete(x))),
            contains: (x) => classes.has(x),
        },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => attrs[k] ?? null,
        addEventListener: (ev, fn) => {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push(fn);
        },
        removeEventListener: (ev, fn) => {
            const arr = listeners.get(ev);
            if (!arr) return;
            const idx = arr.indexOf(fn);
            if (idx >= 0) arr.splice(idx, 1);
        },
        dispatch(ev, payload) {
            for (const fn of (listeners.get(ev) || [])) fn(payload);
        },
        append: (...nodes) => el.children.push(...nodes),
        appendChild: (node) => { el.children.push(node); return node; },
        prepend: (...nodes) => el.children.unshift(...nodes),
        replaceChildren: (...nodes) => { el.children = [...nodes]; },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        focus: () => {},
        getBoundingClientRect: () => ({ left: 24, top: 64, width: 280, height: 360 }),
    };
    return el;
}

function loadAvatarHoleSandbox({ rect } = {}) {
    const sent = [];
    const timers = [];
    let nextTimerId = 1;
    const windowListeners = new Map();

    const makeEl = (tag) => {
        const el = makeDomEl(tag);
        if (rect !== undefined) {
            el.getBoundingClientRect = () => rect;
        }
        return el;
    };

    const windowObj = {
        callEvent: (ev, raw) => sent.push({ ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: (ev, fn) => {
            if (!windowListeners.has(ev)) windowListeners.set(ev, []);
            windowListeners.get(ev).push(fn);
        },
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false }),
    };
    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout: (fn, ms) => {
            const id = nextTimerId++;
            timers.push({ id, fn, ms, cleared: false });
            return id;
        },
        clearTimeout: (id) => {
            const entry = timers.find((t) => t.id === id);
            if (entry) entry.cleared = true;
        },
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
    return {
        ViccsAvatarHole: windowObj.ViccsAvatarHole,
        sent,
        timers,
        windowListeners,
        makeEl,
        flushTimers() {
            const pending = timers.filter((t) => !t.cleared);
            for (const t of pending) {
                t.cleared = true;
                t.fn();
            }
        },
    };
}

function loadClientMainSandbox({
    avatarCreateImpl,
    avatarUpdateImpl,
    avatarStateImpl,
    avatarDestroyImpl,
    withGranularMenu = true,
} = {}) {
    const clientEvents = new Map();
    const webHandlers = new Map();
    const webEmits = [];
    const clientEmits = [];
    const warnings = [];
    const pauseMenuCalls = [];
    const swallowedCalls = [];
    const pageCalls = [];
    const shortcuts = [];
    const intervals = [];
    const timeouts = [];
    let nextTimeoutId = 1;
    const createCalls = [];
    const updateCalls = [];
    const destroyCalls = [];
    let nextIntervalId = 1;
    let fakeNow = 50000;

    class FakeDate {
        static now() { return fakeNow; }
    }

    const gameMock = {
        setPauseMenuEnabled: (enabled) => pauseMenuCalls.push(Boolean(enabled)),
        setActionScreenEnabled: () => {},
        setToolWheelEnabled: () => {},
        areControlsLocked: () => false,
    };
    if (withGranularMenu) {
        gameMock.setMenuPageEnabled = (page, enabled) => pageCalls.push({ page, enabled: Boolean(enabled) });
        gameMock.setKeySwallowed = (key, swallowed) => swallowedCalls.push({ key, swallowed: Boolean(swallowed) });
        gameMock._menuTabToggle = () => {};
        gameMock._menuPagesState = () => ({ open: false, uiShown: false, hidden: [] });
        gameMock._mapState = () => ({ mapActive: false, uiShown: false, possessedIsBody: true });
    }

    const sandbox = {
        console: {
            log: () => {},
            info: () => {},
            warn: (...args) => warnings.push(args.join(' ')),
            error: (...args) => warnings.push(args.join(' ')),
        },
        Date: FakeDate,
        Math,
        JSON,
        Set,
        Map,
        Number,
        String,
        Boolean,
        Array,
        Object,
        setTimeout: (fn, ms = 0) => {
            const id = nextTimeoutId++;
            timeouts.push({ id, fn, runAt: fakeNow + Math.max(0, Number(ms) || 0), cleared: false });
            return id;
        },
        clearTimeout: (id) => {
            const entry = timeouts.find((t) => t.id === id);
            if (entry) entry.cleared = true;
        },
        setInterval: (fn, ms) => {
            const id = nextIntervalId++;
            intervals.push({ id, fn, ms, cleared: false });
            return id;
        },
        clearInterval: (id) => {
            const entry = intervals.find((t) => t.id === id);
            if (entry) entry.cleared = true;
        },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        input: {
                            controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                            shortcuts: {
                                register: (spec) => {
                                    shortcuts.push(spec);
                                    return () => {};
                                },
                            },
                        },
                    };
                }
                if (name === 'hmp-interact') return { setStandalonePrompt: () => {} };
                if (name === 'hmp-ui') return { notify: () => {} };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => {
                if (!clientEvents.has(ev)) clientEvents.set(ev, []);
                clientEvents.get(ev).push(fn);
            },
            emit: (ev, raw) => clientEmits.push({ ev, raw }),
            emitServer: () => {},
        },
        Web: {
            createView: () => 42,
            on: (viewId, ev, fn) => {
                webHandlers.set(`${viewId}:${ev}`, fn);
            },
            emit: (viewId, ev, payload) => webEmits.push({ viewId, ev, payload }),
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Game: gameMock,
        Hud: { groups: () => ['minimap', 'status'], hideGroup: () => {}, showGroup: () => {} },
        Camera: { capture: () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { pitch: 0, yaw: 0 } }) },
        LocalPlayer: {
            getPosition: () => ({ x: 0, y: 0, z: 0 }),
            emotePreview: () => {},
        },
        World: { lineTrace: () => null },
        AvatarPreview: {
            create: (opts) => {
                createCalls.push(opts);
                return avatarCreateImpl ? avatarCreateImpl(opts, createCalls.length) : createCalls.length;
            },
            update: (id, patch) => {
                updateCalls.push({ id, patch });
                return avatarUpdateImpl ? avatarUpdateImpl(id, patch) : true;
            },
            state: (id) => (avatarStateImpl
                ? avatarStateImpl(id)
                : { ok: true, ready: true, visible: true, slab: true, hold: 'none', match: { status: 'converged' } }),
            destroy: (id) => {
                destroyCalls.push(id);
                return avatarDestroyImpl ? avatarDestroyImpl(id) : true;
            },
        },
    };

    const code = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/client/main.js' });

    const fireEvent = (ev, payload) => {
        for (const fn of (clientEvents.get(ev) || [])) fn(payload);
    };

    return {
        sandbox,
        fireEvent,
        webEmits,
        clientEmits,
        warnings,
        pauseMenuCalls,
        swallowedCalls,
        pageCalls,
        shortcuts,
        intervals,
        createCalls,
        updateCalls,
        destroyCalls,
        advanceTime: (ms) => {
            const target = fakeNow + ms;
            while (true) {
                const pending = timeouts.filter((t) => !t.cleared && t.runAt <= target).sort((a, b) => a.runAt - b.runAt);
                if (!pending.length) break;
                const next = pending[0];
                next.cleared = true;
                fakeNow = next.runAt;
                next.fn();
            }
            fakeNow = target;
        },
        tickIntervals: () => {
            for (const entry of intervals.filter((i) => !i.cleared)) entry.fn();
        },
    };
}

test('framing Rosto recentraliza para frente quando o personagem estava de costas e evita duplo update', () => {
    const env = loadAvatarHoleSandbox();
    const ctrl = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'book',
        framing: 'full',
        yaw: -14,
    });
    ctrl.open({ house: 'gryffindor', settleMs: 60 });
    env.flushTimers();
    env.sent.length = 0;

    // Gira para as costas (175°) e clica em "Rosto" (head)
    ctrl.setYaw(175);
    env.sent.length = 0;
    ctrl.setFraming('head');

    assert.equal(ctrl.getState().framing, 'head');
    assert.equal(ctrl.getState().yaw, -14, 'Rosto deve voltar o personagem de frente, nunca nas costas');
    assert.equal(env.sent.length, 1, 'setFraming deve emitir um único evento atômico quando rect é mensurável');
    assert.equal(env.sent[0].ev, 'avatar:bounds');
    assert.equal(env.sent[0].payload.framing, 'head');
    assert.equal(env.sent[0].payload.yaw, -14);

    // Verifica information scent dos chips (data-framing, title, aria-pressed)
    const toolbar = ctrl.stage.children.find((c) => c.className === 'viccs-avatar-toolbar');
    const framingGroup = toolbar.children[0];
    const headBtn = framingGroup.children.find((b) => b.getAttribute('data-framing') === 'head');
    assert.ok(headBtn, 'chip head deve ter data-framing="head"');
    assert.equal(headBtn.getAttribute('aria-pressed'), 'true');
    assert.match(headBtn.title, /frente/i);

    // Framing inválido deve ser normalizado sem corromper o estado
    ctrl.setFraming('invalid_mode');
    assert.equal(ctrl.getState().framing, 'head');
});

test('framing sem rect mensurável faz fallback para avatar:framing preservando yaw frontal', () => {
    const env = loadAvatarHoleSandbox({ rect: { left: 0, top: 0, width: 0, height: 0 } });
    const ctrl = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'book',
        framing: 'full',
        yaw: -15,
    });
    ctrl.open({ settleMs: 40 });
    ctrl.setYaw(180);
    env.sent.length = 0;
    ctrl.setFraming('head');

    assert.equal(env.sent.length, 1);
    assert.equal(env.sent[0].ev, 'avatar:framing');
    assert.equal(env.sent[0].payload.framing, 'head');
    assert.equal(env.sent[0].payload.yaw, -15);
});

test('graceful degradation: fallback opaco permanece visível se slab=false ou match pendente', () => {
    const env = loadAvatarHoleSandbox();
    const ctrl = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'book',
        framing: 'full',
        yaw: -14,
    });
    ctrl.open({ settleMs: 40 });

    // slab=false não pode revelar o cenário 3D inteiro pelo #hole transparente
    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'none', slab: false, match: { status: 'converged' } });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');

    // match=waiting / converging também mantém fallback opaco
    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'none', slab: true, match: { status: 'waiting' } });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');
    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'none', slab: true, match: { status: 'converging' } });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');

    // Apenas quando slab está de pé, visível, pronto e sem isolate/pending
    ctrl.applyState({ ok: true, ready: true, visible: true, hold: 'none', slab: true, match: { status: 'converged' } });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'true');

    // hide() quando já oculto não emite avatar:release espúrio
    ctrl.hide();
    env.sent.length = 0;
    ctrl.hide();
    assert.equal(env.sent.length, 0, 'hide() idempotente não deve emitir release/bounds quando já inativo');
});

test('book/app.js tecla R restaura yaw frontal (-14) sem inverter para +14', () => {
    const calledYaws = [];
    let resetCalled = 0;
    const elements = new Map();
    const winListeners = new Map();
    const mk = (id = '') => {
        const el = makeDomEl('div', id);
        if (id) elements.set(id, el);
        return el;
    };
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        document: {
            documentElement: mk('html'),
            activeElement: null,
            getElementById: (id) => elements.get(id) || mk(id),
            createElement: (tag) => makeDomEl(tag),
            createElementNS: (_ns, tag) => makeDomEl(tag),
            querySelectorAll: () => [],
        },
        callEvent: () => {},
    };
    sandbox.window = {
        ...sandbox,
        ViccsOrnaments: { houseEmblemUrl: () => 'x.png', injectFrameCorners: () => {} },
        ViccsAvatarHole: {
            attach: () => ({
                open: () => {},
                hide: () => {},
                rotateBy: () => {},
                setYaw: (y) => calledYaws.push(y),
                resetYaw: () => { resetCalled += 1; },
                updateFallbackHouse: () => {},
            }),
        },
        addEventListener: (ev, fn) => winListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/book/app.js'), 'utf8'), sandbox, { filename: 'book/app.js' });

    winListeners.get('viccs:ui:book:open')({
        detail: {
            house: 'gryffindor',
            activePage: 'character',
            character: { name: 'Harry', houseLabel: 'Grifinória' },
            pages: [{ id: 'character', title: 'Personagem', stats: [] }],
        },
    });
    winListeners.get('viccs:ui:book:navigate')({ detail: { pageId: 'character' } });
    winListeners.get('keydown')({ key: 'r', preventDefault: () => {} });
    assert.equal(resetCalled, 1);
    assert.equal(calledYaws.includes(14), false, 'R não deve mais forçar yaw +14 invertido');
});

test('client/main.js evita duplicação ao reclamar mesmo dono/view e protege preview ativa contra claim inválido', () => {
    const env = loadClientMainSandbox();

    // 1) Claim inicial para book (viewId 11)
    env.fireEvent('viccs:ui:avatar:claim', JSON.stringify({ owner: 'book', viewId: 11, framing: 'full', yaw: -14 }));
    assert.equal(env.createCalls.length, 1);
    assert.equal(env.destroyCalls.length, 0);

    // 2) Re-claim do mesmo owner + viewId deve reutilizar via update() (zero destroy/respawn)
    env.fireEvent('viccs:ui:avatar:claim', JSON.stringify({ owner: 'book', viewId: 11, framing: 'head', yaw: -14 }));
    assert.equal(env.createCalls.length, 1, 'não deve destruir e recriar ator para mesmo owner+viewId');
    assert.equal(env.destroyCalls.length, 0);
    assert.equal(env.updateCalls.length, 1);
    assert.equal(env.updateCalls[0].patch.camera.framing, 'head');

    // 3) Claim inválido (viewId -1) NÃO deve destruir preview saudável de book
    env.fireEvent('viccs:ui:avatar:claim', JSON.stringify({ owner: 'external', viewId: -1 }));
    assert.equal(env.destroyCalls.length, 0, 'claim inválido não pode derrubar preview ativa');

    // 4) Troca legítima de dono (book -> inventory) destrói exatamente 1x e respeita cooldown destroy->create (280ms) antes de criar o novo
    env.fireEvent('viccs:ui:avatar:claim', JSON.stringify({ owner: 'inventory', viewId: 12, framing: 'full', yaw: -15 }));
    assert.deepEqual(env.destroyCalls, [1]);
    assert.equal(env.createCalls.length, 1, 'não deve chamar AvatarPreview.create no mesmo tick após destroy');
    env.advanceTime(300);
    assert.equal(env.createCalls.length, 2, 'deve criar novo AvatarPreview após cooldown destroy->create');

    // 5) Bounds atrasado de book é ignorado depois que inventory assumiu
    const updatesBefore = env.updateCalls.length;
    env.fireEvent('viccs:ui:avatar:bounds', JSON.stringify({ owner: 'book', visible: true, x: 1, y: 2, w: 100, h: 200 }));
    assert.equal(env.updateCalls.length, updatesBefore);

    // 6) Framing inválido vindo do cliente é normalizado antes do update
    env.fireEvent('viccs:ui:avatar:framing', JSON.stringify({ owner: 'inventory', framing: 'zoom_costas', yaw: 0 }));
    assert.equal(env.updateCalls.at(-1).patch.camera.framing, 'full');
    assert.equal(env.updateCalls.at(-1).patch.camera.yaw, 0);
});

test('client/main.js encerra poll se AvatarPreview morrer e não spamma aviso de slab=false', () => {
    let alive = true;
    const env = loadClientMainSandbox({
        avatarStateImpl: () => (alive
            ? { ok: true, ready: true, visible: true, slab: false, match: { status: 'unsupported' }, status: 'material ausente' }
            : { ok: false, ready: false, visible: false, status: 'ended with the level' }),
    });

    env.fireEvent('viccs:ui:avatar:claim', JSON.stringify({ owner: 'book', viewId: 11 }));
    const slabWarningsInitial = env.warnings.filter((w) => w.includes('slab inativo')).length;
    assert.equal(slabWarningsInitial, 1);

    // Múltiplos ticks de poll com mesmo slab=false não repetem warning
    env.tickIntervals();
    env.tickIntervals();
    assert.equal(env.warnings.filter((w) => w.includes('slab inativo')).length, 1);

    // Quando o host devolve ok=false, o poll é encerrado
    alive = false;
    env.tickIntervals();
    const activeIntervals = env.intervals.filter((i) => !i.cleared);
    assert.equal(activeIntervals.length, 0, 'poll deve parar assim que st.ok === false');
});

test('client/main.js segura PauseMenu=false com mapa customizado ativo e restaura em legado/F10/resourceStop', () => {
    const env = loadClientMainSandbox({ withGranularMenu: true });

    // Por padrão, worldMapConfig.enabled === true (Mapa 2D customizado) -> PauseMenu deve estar DESABILITADO
    assert.equal(env.pauseMenuCalls.at(-1), false, 'deve chamar Game.setPauseMenuEnabled(false) quando mapa customizado está ativo');
    assert.ok(env.swallowedCalls.some((c) => c.key === 'escape' && c.swallowed === true));

    // Eventos de ciclo de vida NÃO podem reabilitar PauseMenu=true com mapa customizado ativo
    const callsBefore = env.pauseMenuCalls.length;
    env.fireEvent('loadingFinished');
    env.fireEvent('hmp-spawn:complete');
    env.fireEvent('playerMapTravelComplete');
    env.fireEvent('hmp-characters:close');
    assert.equal(
        env.pauseMenuCalls.slice(callsBefore).includes(true),
        false,
        'ciclo de vida não pode reativar PauseMenu=true quando mapa customizado está ativo'
    );

    // Se servidor desativar mapa customizado (modo legado mapa nativo), PauseMenu=true volta imediatamente
    env.fireEvent('viccs:ui:worldmap:data', JSON.stringify({ config: { enabled: false } }));
    assert.equal(env.pauseMenuCalls.at(-1), true, 'modo legado de mapa nativo deve reativar PauseMenu=true');

    // Reativando mapa customizado, PauseMenu volta para false
    env.fireEvent('viccs:ui:worldmap:data', JSON.stringify({ config: { enabled: true } }));
    assert.equal(env.pauseMenuCalls.at(-1), false);

    // resourceStop deve sempre devolver PauseMenu=true e liberar ESC
    env.fireEvent('resourceStop', 'viccs-ui');
    assert.equal(env.pauseMenuCalls.at(-1), true);
    assert.equal(env.swallowedCalls.filter((c) => c.key === 'escape').at(-1).swallowed, false);
});

test('client/main.js F5 envia clientApplied:true, respeita backoff de WAND_REVERTED e limpa estado no resourceStop', () => {
    const serverEmits = [];
    let equipCalls = 0;
    let unequipCalls = 0;
    let isEquippedVal = false;
    let clearedTimers = 0;
    let nextTimerId = 100;

    const env = loadClientMainSandbox();
    env.sandbox.Events.emitServer = (ev, raw) => serverEmits.push({ ev, payload: JSON.parse(raw || '{}') });
    env.sandbox.setTimeout = () => nextTimerId++;
    env.sandbox.clearTimeout = () => { clearedTimers += 1; };
    env.sandbox.LocalPlayer.wand = {
        isEquipped: () => isEquippedVal,
        equip: () => { equipCalls += 1; isEquippedVal = true; },
        unequip: () => { unequipCalls += 1; isEquippedVal = false; },
    };

    env.fireEvent('viccs:ui:hud:meta', JSON.stringify({ hasCharacter: true, house: 'gryffindor', name: 'Teste F5' }));
    const wandDef = [...env.shortcuts].reverse().find((s) => s.id === 'wand-equip-toggle');
    assert.ok(wandDef);

    // 1) Primeiro F5 saca e envia clientApplied: true
    wandDef.handler();
    assert.equal(equipCalls, 1);
    assert.equal(unequipCalls, 0);
    const firstEmit = serverEmits.filter((e) => e.ev === 'viccs:ui:wand:toggle').at(-1);
    assert.deepEqual(firstEmit.payload, { equipped: true, clientApplied: true, seq: 1 });

    // 2) Servidor sinaliza WAND_REVERTED com backoff de 1800ms (mantém varinha sacada em combate)
    env.fireEvent('viccs:ui:wand:toggle:result', JSON.stringify({
        ok: false,
        code: 'WAND_REVERTED',
        equipped: true,
        seq: 1,
        retryAfterMs: 1800,
    }));

    // 3) Tentar guardar durante backoff não dispara unequip() nem round-trip
    env.advanceTime(400);
    const emitsBefore = serverEmits.filter((e) => e.ev === 'viccs:ui:wand:toggle').length;
    wandDef.handler();
    assert.equal(unequipCalls, 0, 'não deve disparar unequip() durante backoff de WAND_REVERTED');
    assert.equal(serverEmits.filter((e) => e.ev === 'viccs:ui:wand:toggle').length, emitsBefore);

    // 4) Após expirar backoff, guardar funciona normalmente com clientApplied: true
    env.advanceTime(1600);
    wandDef.handler();
    assert.equal(unequipCalls, 1);
    const lastEmit = serverEmits.filter((e) => e.ev === 'viccs:ui:wand:toggle').at(-1);
    assert.deepEqual(lastEmit.payload, { equipped: false, clientApplied: true, seq: 2 });

    // 5) resourceStop limpa timers pendentes
    const clearedBefore = clearedTimers;
    env.fireEvent('resourceStop', 'viccs-ui');
    assert.ok(clearedTimers > clearedBefore, 'resourceStop deve limpar wandSyncTimers');
});
