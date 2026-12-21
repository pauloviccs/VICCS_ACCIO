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
        type: '',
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
        replaceChildren: (...nodes) => { el.children = [...nodes]; },
        closest: () => null,
        getBoundingClientRect: () => ({ left: 24, top: 64, width: 280, height: 360 }),
    };
    return el;
}

function createFakeClock() {
    let now = 10000;
    let nextId = 1;
    const tasks = [];

    const setTimeoutFake = (fn, ms = 0) => {
        const id = nextId++;
        const delay = Math.max(0, Number(ms) || 0);
        tasks.push({ id, fn, at: now + delay, cleared: false });
        return id;
    };

    const clearTimeoutFake = (id) => {
        const entry = tasks.find((t) => t.id === id);
        if (entry) entry.cleared = true;
    };

    const advance = (ms) => {
        const target = now + Math.max(0, Number(ms) || 0);
        let guard = 0;
        while (guard++ < 500) {
            const due = tasks
                .filter((t) => !t.cleared && t.at <= target)
                .sort((a, b) => a.at - b.at || a.id - b.id);
            if (!due.length) break;
            const next = due[0];
            now = next.at;
            next.cleared = true;
            next.fn();
        }
        now = target;
    };

    const activeCount = () => tasks.filter((t) => !t.cleared).length;

    return {
        now: () => now,
        setTimeout: setTimeoutFake,
        clearTimeout: clearTimeoutFake,
        advance,
        activeCount,
    };
}

function loadAvatarHoleWithClock() {
    const clock = createFakeClock();
    const sent = [];
    const logs = [];
    const windowListeners = new Map();

    class FakeDate {
        static now() { return clock.now(); }
    }

    const windowObj = {
        callEvent: (ev, raw) => sent.push({ at: clock.now(), ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: (ev, fn) => {
            if (!windowListeners.has(ev)) windowListeners.set(ev, []);
            windowListeners.get(ev).push(fn);
        },
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false }),
        console: {
            info: (...args) => logs.push({ at: clock.now(), msg: args.join(' ') }),
            warn: (...args) => logs.push({ at: clock.now(), msg: args.join(' ') }),
        },
    };

    const sandbox = {
        console: windowObj.console,
        Math,
        JSON,
        Date: FakeDate,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        document: {
            head: makeDomEl('head'),
            getElementById: () => null,
            createElement: (tag) => makeDomEl(tag),
        },
        window: windowObj,
    };
    windowObj.window = windowObj;

    const code = fs.readFileSync(path.join(__dirname, '../ui/avatar-hole.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'viccs-ui/ui/avatar-hole.js' });

    const emitWindowEvent = (ev, detail) => {
        for (const fn of (windowListeners.get(ev) || [])) fn({ detail });
    };

    return {
        ViccsAvatarHole: windowObj.ViccsAvatarHole,
        clock,
        sent,
        logs,
        emitWindowEvent,
        makeEl: (tag) => makeDomEl(tag),
    };
}

test('timeout honesto de 5s mostra fallback com botão Tentar novamente sem revelar #hole', () => {
    const env = loadAvatarHoleWithClock();
    const ctrl = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'inventory',
        house: 'slytherin',
        framing: 'full',
        yaw: -15,
        readyTimeoutMs: 5000,
        boundsRetryMs: 450,
    });

    ctrl.open({ house: 'slytherin', settleMs: 110 });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');
    assert.equal(ctrl.stage.getAttribute('data-avatar-timeout'), 'false');
    assert.equal(ctrl.retryBtn.classList.contains('hidden'), true);
    assert.equal(ctrl.retryBtn.textContent, 'Tentar novamente');

    // Antes dos 5s ainda não entrou em timeout
    env.clock.advance(4900);
    assert.equal(ctrl.stage.getAttribute('data-avatar-timeout'), 'false');
    assert.equal(ctrl.retryBtn.classList.contains('hidden'), true);

    // Exatamente aos 5000ms dispara timeout honesto
    env.clock.advance(100);
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');
    assert.equal(ctrl.stage.getAttribute('data-avatar-timeout'), 'true');
    assert.equal(ctrl.retryBtn.classList.contains('hidden'), false);
    assert.equal(ctrl.getState().timedOut, true);
    assert.equal(env.clock.activeCount(), 0, 'timeout deve interromper timers de retry');

    // Clicar em "Tentar novamente" reinicia o ciclo preservando framing/yaw/backdrop
    const claimsBefore = env.sent.filter((s) => s.ev === 'avatar:claim').length;
    ctrl.retryBtn.dispatch('click', { stopPropagation: () => {} });
    const claimsAfter = env.sent.filter((s) => s.ev === 'avatar:claim');
    assert.equal(claimsAfter.length, claimsBefore + 1);
    assert.equal(ctrl.getState().retryCount, 1);
    assert.equal(ctrl.getState().timedOut, false);
    assert.equal(ctrl.retryBtn.classList.contains('hidden'), true);
    assert.deepEqual(claimsAfter.at(-1).payload.backdrop, { match: false, color: '#0A0808' });
    assert.equal(claimsAfter.at(-1).payload.framing, 'full');
    assert.equal(claimsAfter.at(-1).payload.yaw, -15);
});

test('slab=false e backdrop=false (campo real ArcaneMP 1.19.3) nunca revelam #hole transparente', () => {
    const env = loadAvatarHoleWithClock();
    const ctrl = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'book',
        framing: 'full',
        yaw: -14,
        readyTimeoutMs: 5000,
    });
    ctrl.open({ settleMs: 100 });

    // Caso legado: slab === false
    env.emitWindowEvent('viccs:avatar:state', {
        owner: 'book',
        ok: true,
        ready: true,
        visible: true,
        hold: 'none',
        slab: false,
        match: { status: 'converged' },
    });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');

    // Caso real observado no ArcaneMP_4.log (1.19.3): backdrop === false, slab undefined
    env.emitWindowEvent('viccs:avatar:state', {
        owner: 'book',
        ok: true,
        ready: true,
        visible: true,
        hold: 'none',
        backdrop: false,
        match: { status: 'off' },
        debug: { slab: null },
    });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');

    // Avança 5s com backdrop ainda false -> timeout honesto mantendo hole fechado
    env.clock.advance(5000);
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'false');
    assert.equal(ctrl.stage.getAttribute('data-avatar-timeout'), 'true');
    assert.equal(ctrl.retryBtn.classList.contains('hidden'), false);

    // Quando o slab sobe (backdrop: true, match: off com backdrop.match=false), revela #hole e limpa timeout
    env.emitWindowEvent('viccs:avatar:state', {
        owner: 'book',
        ok: true,
        ready: true,
        visible: true,
        hold: 'none',
        backdrop: true,
        match: { status: 'off' },
    });
    assert.equal(ctrl.stage.getAttribute('data-avatar-ready'), 'true');
    assert.equal(ctrl.stage.getAttribute('data-avatar-timeout'), 'false');
    assert.equal(ctrl.retryBtn.classList.contains('hidden'), true);
    assert.equal(env.clock.activeCount(), 0);
});

test('re-emite avatar:bounds até ready mesmo com rect idêntico e para imediatamente ao ficar ready', () => {
    const env = loadAvatarHoleWithClock();
    const ctrl = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'inventory',
        readyTimeoutMs: 5000,
        boundsRetryMs: 450,
    });

    ctrl.open({ settleMs: 100 });
    assert.equal(env.sent.filter((s) => s.ev === 'avatar:bounds').length, 0);

    // settle inicial (100ms) + 3 retries (550ms, 1000ms, 1450ms) = 4 emissões
    env.clock.advance(1500);
    const boundsBeforeReady = env.sent.filter((s) => s.ev === 'avatar:bounds');
    assert.equal(boundsBeforeReady.length, 4);
    assert.equal(ctrl.getState().boundsRetryCount, 3);
    assert.ok(boundsBeforeReady.every((b) => b.payload.visible === true));

    // Atinge ready -> cessa retries imediatamente
    env.emitWindowEvent('viccs:avatar:state', {
        owner: 'inventory',
        ok: true,
        ready: true,
        visible: true,
        hold: 'none',
        backdrop: true,
        match: { status: 'off' },
    });
    const countAtReady = env.sent.filter((s) => s.ev === 'avatar:bounds').length;
    env.clock.advance(4000);
    assert.equal(env.sent.filter((s) => s.ev === 'avatar:bounds').length, countAtReady);
});

test('throttle de log de estado evita spam durante polling e registra imediatamente transição para ready', () => {
    const env = loadAvatarHoleWithClock();
    const ctrl = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'inventory',
        readyTimeoutMs: 5000,
        stateLogThrottleMs: 1500,
    });
    ctrl.open({ settleMs: 100 });

    // 10 estados em 900ms (a cada 100ms) -> deve logar apenas 1 vez dentro da janela de throttle
    for (let i = 0; i < 10; i++) {
        env.emitWindowEvent('viccs:avatar:state', {
            owner: 'inventory',
            ok: true,
            ready: false,
            visible: true,
            hold: 'none',
            backdrop: true,
            match: { status: 'off' },
        });
        env.clock.advance(100);
    }
    const stateLogsFirstWindow = env.logs.filter((l) => l.msg.includes('[viccs-avatar-hole][inventory] state'));
    assert.equal(stateLogsFirstWindow.length, 1, 'throttle deve impedir spam de logs dentro de 1500ms');
    assert.equal(ctrl.getState().stateRxCount, 10, 'contador rx deve rastrear todos os eventos recebidos');

    // Após passar de 1500ms, novo estado loga novamente
    env.clock.advance(700);
    env.emitWindowEvent('viccs:avatar:state', {
        owner: 'inventory',
        ok: true,
        ready: false,
        visible: true,
        hold: 'none',
        backdrop: true,
        match: { status: 'off' },
    });
    assert.equal(env.logs.filter((l) => l.msg.includes('[viccs-avatar-hole][inventory] state')).length, 2);

    // Transição para ready loga imediatamente sem esperar próximo throttle
    env.emitWindowEvent('viccs:avatar:state', {
        owner: 'inventory',
        ok: true,
        ready: true,
        visible: true,
        hold: 'none',
        backdrop: true,
        match: { status: 'off' },
    });
    assert.equal(env.logs.filter((l) => l.msg.includes('[viccs-avatar-hole][inventory] ready')).length, 1);
});

test('variável única backdrop.match: false é enviada por padrão e permite override explícito', () => {
    const env = loadAvatarHoleWithClock();
    const ctrlDefault = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'book',
        surround: '#0A0808',
    });
    ctrlDefault.open({ settleMs: 100 });
    assert.deepEqual(env.sent[0].payload.backdrop, { match: false, color: '#0A0808' });
    ctrlDefault.destroy();

    const ctrlMatch = env.ViccsAvatarHole.attach(env.makeEl('div'), {
        owner: 'book',
        surround: '#0A0808',
        backdrop: { match: true, color: '#112233' },
    });
    ctrlMatch.open({ settleMs: 100 });
    const lastClaim = env.sent.filter((s) => s.ev === 'avatar:claim').at(-1);
    assert.deepEqual(lastClaim.payload.backdrop, { match: true, color: '#112233' });
    ctrlMatch.destroy();
});

test('contratos em disco: book/app.js, inventory/app.js, hmp-inventory e world.depth:120', () => {
    const bookApp = fs.readFileSync(path.join(__dirname, '../ui/book/app.js'), 'utf8');
    const invApp = fs.readFileSync(path.join(__dirname, '../ui/inventory/app.js'), 'utf8');
    const clientMain = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const hmpInvClient = fs.readFileSync(path.join(__dirname, '../../hmp-inventory/dist/client.js'), 'utf8');

    assert.match(bookApp, /backdrop:\s*\{\s*match:\s*false,\s*color:\s*'#0A0808'\s*\}/);
    assert.match(bookApp, /readyTimeoutMs:\s*5000/);
    assert.match(invApp, /backdrop:\s*\{\s*match:\s*false,\s*color:\s*'#0A0808'\s*\}/);
    assert.match(invApp, /readyTimeoutMs:\s*5000/);

    // Não alterar depth de 120 para 40 sem evidência instrumentada
    assert.match(clientMain, /depth:\s*120/);

    // Diagnóstico real: inventoryView vive em hmp-inventory e JÁ faz bridge dos 5 eventos + state
    for (const ev of ['avatar:claim', 'avatar:bounds', 'avatar:rotate', 'avatar:framing', 'avatar:release']) {
        assert.ok(hmpInvClient.includes(`"${ev}"`), `hmp-inventory deve continuar encaminhando ${ev}`);
    }
    assert.ok(hmpInvClient.includes('Events.on("viccs:ui:avatar:state:inventory"'));
});
