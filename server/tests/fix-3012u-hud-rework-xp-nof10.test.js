'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const HUD_DIR = path.join(ROOT, 'resources/viccs-ui/ui/hud');
const CLIENT_MAIN = path.join(ROOT, 'resources/viccs-ui/client/main.js');
const SERVER_MAIN = path.join(ROOT, 'resources/viccs-ui/server/main.js');
const DEFAULT_CFG = path.join(ROOT, 'resources/viccs-ui/config/default.json');
const PROJ_JS = path.join(ROOT, 'resources/viccs-ui/ui/worldmap/projection.js');

function makeNode(id = '') {
    const classes = new Set();
    const attrs = new Map();
    const listeners = new Map();
    return {
        id,
        textContent: '',
        innerHTML: '',
        value: '',
        src: '',
        title: '',
        style: {
            setProperty(k, v) { this[k] = v; },
        },
        children: [],
        childElementCount: 0,
        dataset: {},
        offsetWidth: 100,
        width: 216,
        height: 216,
        classList: {
            add: (...xs) => xs.forEach((x) => classes.add(x)),
            remove: (...xs) => xs.forEach((x) => classes.delete(x)),
            toggle: (x, force) => {
                if (force === undefined) {
                    if (classes.has(x)) { classes.delete(x); return false; }
                    classes.add(x); return true;
                }
                if (force) classes.add(x); else classes.delete(x);
                return Boolean(force);
            },
            contains: (x) => classes.has(x),
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k) || null,
        addEventListener: (ev, fn) => {
            if (!listeners.has(ev)) listeners.set(ev, []);
            listeners.get(ev).push(fn);
        },
        appendChild(c) { this.children.push(c); this.childElementCount = this.children.length; return c; },
        append(...cs) { cs.forEach((c) => this.appendChild(c)); },
        replaceChildren(...cs) { this.children = [...cs]; this.childElementCount = this.children.length; },
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 60 }),
        getContext: () => ({
            clearRect: () => {},
            fillRect: () => {},
            beginPath: () => {},
            arc: () => {},
            clip: () => {},
            save: () => {},
            restore: () => {},
            moveTo: () => {},
            lineTo: () => {},
            closePath: () => {},
            fill: () => {},
            stroke: () => {},
            drawImage: () => {},
            createRadialGradient: () => ({ addColorStop: () => {} }),
        }),
    };
}

function loadHudSandbox() {
    const dom = new Map();
    const winListeners = new Map();
    const webListeners = new Map();
    const timers = [];

    const getEl = (id) => {
        if (!dom.has(id)) dom.set(id, makeNode(id));
        return dom.get(id);
    };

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
        Set,
        Map,
        RegExp,
        CustomEvent: class CustomEvent {
            constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
        },
        setTimeout: (fn, ms) => {
            const t = { fn, ms };
            timers.push(t);
            return timers.length;
        },
        clearTimeout: () => {},
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        callEvent: () => {},
        document: {
            documentElement: makeNode('html'),
            body: makeNode('body'),
            getElementById: (id) => getEl(id),
            createElement: (tag) => makeNode(tag),
            createDocumentFragment: () => makeNode('frag'),
        },
        addEventListener: (ev, fn) => {
            if (!winListeners.has(ev)) winListeners.set(ev, []);
            winListeners.get(ev).push(fn);
        },
        dispatchEvent: (ev) => {
            for (const fn of (winListeners.get(ev.type) || [])) fn(ev);
        },
        Web: {
            on: (ev, fn) => {
                if (!webListeners.has(ev)) webListeners.set(ev, []);
                webListeners.get(ev).push(fn);
            },
        },
    };
    sandbox.window = sandbox;

    vm.runInNewContext(fs.readFileSync(PROJ_JS, 'utf8'), sandbox, { filename: 'projection.js' });
    vm.runInNewContext(fs.readFileSync(path.join(HUD_DIR, 'app.js'), 'utf8'), sandbox, { filename: 'hud/app.js' });

    const emitWin = (ev, detail) => {
        for (const fn of (winListeners.get(ev) || [])) fn({ type: ev, detail });
    };

    return { dom, getEl, emitWin, timers, webListeners };
}

test('12u Frente A: F10 nativo removido do client, config, HUD HTML e HUD JS', () => {
    const html = fs.readFileSync(path.join(HUD_DIR, 'index.html'), 'utf8');
    const app = fs.readFileSync(path.join(HUD_DIR, 'app.js'), 'utf8');
    const cfg = JSON.parse(fs.readFileSync(DEFAULT_CFG, 'utf8'));
    const srv = fs.readFileSync(SERVER_MAIN, 'utf8');

    assert.equal(cfg.book?.settingsKey, '', 'settingsKey em default.json deve estar vazio');
    assert.equal(html.includes('hud-native-hint'), false, 'HTML nao deve conter #hud-native-hint');
    assert.equal(html.includes('F10'), false, 'HTML da HUD nao deve exibir F10');
    assert.equal(app.includes('nativeHintEl'), false, 'app.js nao deve referenciar nativeHintEl');
    assert.equal(app.includes('hud-native-hint'), false, 'app.js nao deve referenciar hud-native-hint');
    assert.match(srv, /async function syncNativeMenuAuthForPlayer[\s\S]{0,220}allowed:\s*false/);

    // Validação em runtime do client/main.js
    const shortcuts = new Map();
    const listeners = new Map();
    const emitted = [];
    let pauseEnabled = true;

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
                            shortcuts.set(spec.id, spec);
                            return () => shortcuts.delete(spec.id);
                        },
                    },
                    controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                },
                ui: { notify: () => {} },
            }),
        },
        Events: {
            on: (ev, fn) => listeners.set(ev, fn),
            emit: (ev, raw) => emitted.push({ ev, raw }),
            emitServer: () => {},
        },
        Web: { createView: () => 1, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {}, destroyView: () => {} },
        Game: { setPauseMenuEnabled: (v) => { pauseEnabled = Boolean(v); }, areControlsLocked: () => false },
    };

    vm.runInNewContext(fs.readFileSync(CLIENT_MAIN, 'utf8'), sandbox, { filename: 'viccs-ui/client/main.js' });
    assert.equal(shortcuts.has('native-settings-bypass'), false);
    listeners.get('viccs:admin:permissions')?.(JSON.stringify({ allowed: true }));
    listeners.get('viccs:ui:nativeMenu:auth')?.(JSON.stringify({ allowed: true }));
    listeners.get('viccs:ui:book:config')?.(JSON.stringify({ enabled: true, settingsKey: 'f10', allowNativeMenuToggle: true }));
    listeners.get('viccs:ui:nativeMenu:toggle')?.(JSON.stringify({ enabled: true }));
    assert.equal(shortcuts.has('native-settings-bypass'), false);
    assert.equal(pauseEnabled, false);
    assert.equal(emitted.some((e) => e.ev === 'viccs:ui:nativeMenu:closeCustom'), false);
});

test('12u Frente B: minimapa circular, nucleo alado, zero backdrop-filter, zero ellipsis novo e presets intactos', () => {
    const html = fs.readFileSync(path.join(HUD_DIR, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(HUD_DIR, 'styles.css'), 'utf8');

    assert.equal(/backdrop-filter/i.test(css), false, 'styles.css nao pode usar backdrop-filter');
    assert.match(css, /\.hud-minimap-frame\s*\{[\s\S]*?border-radius:\s*50%/);
    assert.match(html, /id="hud-vitals"[^>]*data-hud-widget="vitals"/);
    assert.match(html, /class="hud-vitals hud-vitals-wing"/);
    assert.match(html, /id="hud-xp-bar"/);
    assert.match(html, /id="hud-xp-fill"/);
    assert.match(html, /id="hud-action-bar"/);
    assert.match(html, /id="hud-bottom-right"[^>]*data-hud-widget="spells"/);
    assert.equal(html.includes('hud-corner-card'), false, 'card retangular de 9 keycaps deve ser removido');
    assert.match(html, /class="hud-status-strip"/);
    assert.match(css, /\.hud-notify-anchor\s*\{[\s\S]*?top:\s*24px;[\s\S]*?left:\s*24px;[\s\S]*?transform-origin:\s*top left;/);

    // Todos os data-hud-widget dos presets preservados
    for (const widget of ['compass', 'quests', 'vitals', 'spells', 'seasonClock', 'notifications']) {
        assert.ok(html.includes(`data-hud-widget="${widget}"`), `widget ${widget} deve ser preservado`);
    }

    // Sem ellipsis novo nos componentes refatorados
    for (const sel of ['.hud-minimap-region', '.hud-name', '.hud-status-strip', '.hud-action-label']) {
        const re = new RegExp(`\\${sel}\\s*\\{[^}]*ellipsis`, 'i');
        assert.equal(re.test(css), false, `${sel} nao deve truncar com ellipsis`);
    }
});

test('12u Frente E + Diegetic Action Bar: payload XP no server e atualizacao DOM de #hud-xp-fill e #hud-action-bar', () => {
    const srv = fs.readFileSync(SERVER_MAIN, 'utf8');
    assert.match(srv, /payload\.xpCurrent\s*=\s*xpCurrent/);
    assert.match(srv, /payload\.xpNextLevel\s*=\s*xpNextLevel/);
    assert.match(srv, /payload\.xpPercent\s*=\s*xpPercent/);
    assert.match(srv, /player\.emit\('viccs:ui:hud:xp'[\s\S]{0,600}xpCurrent[\s\S]{0,120}xpNextLevel[\s\S]{0,120}xpPercent/);

    const { getEl, emitWin } = loadHudSandbox();

    // Snapshot inicial da HUD atualiza percentuais, XP, galeões formatados e nível
    emitWin('viccs:ui:hud:update', {
        visible: true,
        name: 'Harry',
        house: 'gryffindor',
        houseLabel: 'Grifinória',
        yearLabel: '3º Ano',
        level: 7,
        xpCurrent: 130,
        xpNextLevel: 200,
        xpPercent: 65,
        health: 97,
        maxHealth: 100,
        needs: { mana: 100, manaMax: 100, hunger: 80, thirst: 90 },
        galleons: 5108,
    });
    assert.equal(getEl('hud-level-badge').textContent, 'Nv. 7');
    assert.equal(getEl('hud-xp-fill').style.width, '65%');
    assert.equal(getEl('hud-xp-bar').getAttribute('aria-valuenow'), '65');
    assert.equal(getEl('hud-health-pct').textContent, '97%');
    assert.equal(getEl('hud-mana-pct').textContent, '100%');
    assert.equal(getEl('hud-galleons-text').textContent, (5108).toLocaleString('pt-BR'));

    // Evento viccs:ui:hud:xp atualiza barra e aplica pulso suave
    emitWin('viccs:ui:hud:xp', {
        amount: 20,
        levelAfter: 7,
        xpCurrent: 150,
        xpNextLevel: 200,
        xpPercent: 75,
        leveledUp: false,
    });
    assert.equal(getEl('hud-xp-fill').style.width, '75%');
    assert.equal(getEl('hud-xp-bar').classList.contains('is-xp-pulse'), true);

    // Barra diegética de ação efêmera (#hud-action-bar)
    emitWin('viccs:ui:hud:actionProgress', {
        active: true,
        label: 'Coletando',
        progress: 0.62,
    });
    assert.equal(getEl('hud-action-bar').classList.contains('hidden'), false);
    assert.equal(getEl('hud-action-label').textContent, 'COLETANDO');
    assert.equal(getEl('hud-action-pct').textContent, '62%');
    assert.equal(getEl('hud-action-fill').style.width, '62%');

    emitWin('viccs:ui:hud:actionProgress', { active: false });
    assert.equal(getEl('hud-action-bar').classList.contains('hidden'), true);
});
