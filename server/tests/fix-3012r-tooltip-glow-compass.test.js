// ═══════════════════════════════════════════════════════════════
// Fix 3012r — Frentes A, B, G(editor) e H
// - Tooltip so com Alt segurado + evento viccs:worldDrops:nodeAimed
// - Estado visual de cooldown (.is-cooldown + Recarga: XXs / MM:SS)
// - Brilho dos nos configuravel e persistido (color/opacity/size)
// - Notificacoes no Editor de HUD (HUD_LAYOUT_WIDGETS + ancora)
// - Nos descobertos e waypoint manual na bussola mesmo com quest ativa
// - Zero backdrop-filter e zero emojis
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const UI_ROOT = path.resolve(__dirname, '../resources/viccs-ui');

const {
    DEFAULT_WORLD_DROP_PREFS,
    DEFAULT_WORLD_DROP_GLOW_PREFS,
    normalizeWorldDropPrefs,
    normalizeWorldDropGlowPrefs,
    createWorldDropBridge,
} = require(path.join(UI_ROOT, 'client/world-drop-bridge.js'));

const {
    formatCooldownText,
    createWorldDropsController,
} = require(path.join(UI_ROOT, 'ui/hud/world-drops.js'));

const {
    HUD_LAYOUT_WIDGETS,
    normalizeHudLayout,
} = require(path.join(UI_ROOT, 'server/service.js'));

const SystemSettings = require(path.join(UI_ROOT, 'ui/book/system-settings.js'));

function createMockEvents() {
    const listeners = new Map();
    return {
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
        },
        off(name, fn) {
            listeners.get(name)?.delete(fn);
        },
        emit(name, ...args) {
            const set = listeners.get(name);
            if (!set) return;
            for (const fn of [...set]) fn(...args);
        },
    };
}

function createFakeDomEnvironment() {
    function createEl(tag) {
        const styles = {};
        const el = {
            tagName: tag.toUpperCase(),
            className: '',
            textContent: '',
            dataset: {},
            style: Object.assign(styles, {
                setProperty(k, v) { styles[k] = String(v); },
                getPropertyValue(k) { return styles[k] || ''; },
            }),
            children: [],
            parentNode: null,
            attributes: {},
            setAttribute(k, v) { this.attributes[k] = String(v); },
            removeAttribute(k) { delete this.attributes[k]; },
            appendChild(child) {
                child.parentNode = this;
                this.children.push(child);
                return child;
            },
            removeChild(child) {
                const idx = this.children.indexOf(child);
                if (idx >= 0) this.children.splice(idx, 1);
                child.parentNode = null;
                return child;
            },
        };
        return el;
    }
    const prevDoc = globalThis.document;
    globalThis.document = { createElement: createEl };
    const container = createEl('div');
    return {
        container,
        restore() {
            if (prevDoc === undefined) delete globalThis.document;
            else globalThis.document = prevDoc;
        },
    };
}

test('Frente A: tooltip SÓ com Alt segurado e evento viccs:worldDrops:nodeAimed', () => {
    const events = createMockEvents();
    const hudEmits = [];
    const aimedEvents = [];
    let altHeld = false;
    let clock = 100_000;

    events.on('viccs:worldDrops:nodeAimed', (payload) => aimedEvents.push(payload));

    const bridge = createWorldDropBridge({
        events,
        camera: {
            worldToScreen: (pos) => ({ x: 0.5, y: 0.5, visible: true, z: pos.z }),
        },
        localPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
        isAltHeld: () => altHeld,
        emitToHud: (name, payload) => hudEmits.push({ name, payload }),
        now: () => clock,
        setIntervalFn: () => 1,
        clearIntervalFn: () => {},
    });

    bridge.start();
    bridge.setItems([
        {
            id: 'node_moon_1',
            label: 'Veio de Pedra da Lua',
            kind: 'node',
            skillId: 'mining',
            tier: 1,
            cooldown: true,
            cooldownSeconds: 45,
            pos: { x: 400, y: 0, z: 0 },
        },
    ]);

    // Sem Alt: orb aparece, aimed e SEMPRE false, ZERO evento nodeAimed ativo
    let latest = hudEmits.at(-1).payload.items;
    assert.equal(latest.length, 1);
    assert.equal(latest[0].aimed, false);
    assert.equal(aimedEvents.length, 0);

    // Segurando Alt: aimed vira true e dispara viccs:worldDrops:nodeAimed com cooldown=true
    altHeld = true;
    bridge.projectAndEmit(false);
    latest = hudEmits.at(-1).payload.items;
    assert.equal(latest[0].aimed, true);
    assert.equal(latest[0].cooldown, true);
    assert.equal(latest[0].cooldownSeconds, 45);
    assert.equal(aimedEvents.length, 1);
    assert.deepEqual(aimedEvents[0], {
        active: true,
        id: 'node_moon_1',
        skillId: 'mining',
        cooldown: true,
        pos: { x: 400, y: 0, z: 0 },
    });

    // Tick repetido sem mudanca: NAO spama evento
    bridge.projectAndEmit(false);
    assert.equal(aimedEvents.length, 1);

    // Solta Alt: aimed volta para false e emite { active: false }
    altHeld = false;
    bridge.projectAndEmit(false);
    latest = hudEmits.at(-1).payload.items;
    assert.equal(latest[0].aimed, false);
    assert.equal(aimedEvents.length, 2);
    assert.deepEqual(aimedEvents[1], { active: false });

    bridge.stop();
});

test('Frente A: world-drops controller exibe .is-cooldown e formata Recarga XXs / MM:SS sem truncamento', () => {
    assert.equal(formatCooldownText(42), 'Recarga: 42s');
    assert.equal(formatCooldownText(135), 'Recarga: 02:15');
    assert.equal(formatCooldownText(0), 'Recarga ativa');

    const fakeDom = createFakeDomEnvironment();
    try {
        const ctrl = createWorldDropsController();
        ctrl.init(fakeDom.container);
        const nowTs = 500_000;

        ctrl.update([
            {
                id: 'n1',
                label: 'Dittany',
                kind: 'node',
                tier: 1,
                screenX: 0.4,
                screenY: 0.5,
                normalized: true,
                visible: true,
                aimed: true,
                cooldown: true,
                respawnAt: nowTs + 45_000,
            },
            {
                id: 'n2',
                label: 'Moonstone',
                kind: 'node',
                tier: 2,
                screenX: 0.6,
                screenY: 0.5,
                normalized: true,
                visible: true,
                aimed: true,
                depleted: true,
                respawnAt: nowTs + 135_000,
            },
        ], { now: nowTs, viewport: { width: 1920, height: 1080 } });

        const [n1, n2] = ctrl.getNodes();
        assert.ok(n1.className.includes('is-cooldown'));
        assert.equal(n1.dataset.cooldown, '1');
        assert.equal(n1._keyEl.textContent, '');
        assert.equal(n1._cooldownEl.textContent, 'Recarga: 45s');

        assert.ok(n2.className.includes('is-cooldown'));
        assert.equal(n2._cooldownEl.textContent, 'Recarga: 02:15');

        ctrl.destroy();
    } finally {
        fakeDom.restore();
    }
});

test('Frente B: prefs de brilho dos nos (compatibilidade retroativa + clamping + CSS vars)', () => {
    assert.deepEqual(DEFAULT_WORLD_DROP_PREFS, { enabled: true, distanceM: 12, intensity: 0.7 });
    assert.deepEqual(DEFAULT_WORLD_DROP_GLOW_PREFS, {
        enabled: true,
        distanceM: 12,
        intensity: 0.7,
        color: '#F5C451',
        opacity: 0.85,
        size: 1.0,
    });

    // Compatibilidade retroativa com testes antigos
    assert.deepEqual(normalizeWorldDropPrefs({}), { enabled: true, distanceM: 12, intensity: 0.7 });

    // Clamping seguro de color/opacity/size
    assert.deepEqual(normalizeWorldDropGlowPrefs({
        enabled: false,
        distanceM: 50,
        intensity: 2,
        color: 'invalid',
        opacity: 0.01,
        size: 9,
    }), {
        enabled: false,
        distanceM: 30,
        intensity: 1.0,
        color: '#F5C451',
        opacity: 0.15,
        size: 2.0,
    });

    assert.deepEqual(normalizeWorldDropPrefs({
        color: '#4ade80',
        opacity: 0.6,
        size: 1.4,
    }), {
        enabled: true,
        distanceM: 12,
        intensity: 0.7,
        color: '#4ADE80',
        opacity: 0.6,
        size: 1.4,
    });

    // world-drops.js aplica vars CSS
    const fakeDom = createFakeDomEnvironment();
    try {
        const ctrl = createWorldDropsController();
        ctrl.init(fakeDom.container);
        ctrl.applyPrefs({ color: '#38bdf8', opacity: 0.55, size: 1.35 });
        const layer = fakeDom.container.children[0];
        assert.equal(layer.style.getPropertyValue('--drop-color'), '#38BDF8');
        assert.equal(layer.style.getPropertyValue('--drop-rgb'), '56, 189, 248');
        assert.equal(layer.style.getPropertyValue('--drop-opacity'), '0.55');
        assert.equal(layer.style.getPropertyValue('--drop-size'), '1.35');
        ctrl.destroy();
    } finally {
        fakeDom.restore();
    }

    // system-settings.js preserva novos campos de worldDrops e notifications
    const normalizedSys = SystemSettings.normalizePrefs({
        worldDrops: { color: '#ff8800', opacity: 0.02, size: 3.5 },
        notifications: { enabled: true, opacity: 0.1, scale: 2.0, leftPct: 12.345, topPct: 99 },
    });
    assert.equal(normalizedSys.worldDrops.color, '#FF8800');
    assert.equal(normalizedSys.worldDrops.opacity, 0.15);
    assert.equal(normalizedSys.worldDrops.size, 2.0);
    assert.equal(normalizedSys.notifications.opacity, 0.2);
    assert.equal(normalizedSys.notifications.scale, 1.4);
    assert.equal(normalizedSys.notifications.leftPct, 12.35);
    assert.equal(normalizedSys.notifications.topPct, 92);
});

test('Frente G: notifications em HUD_LAYOUT_WIDGETS, ancora arrastavel e controles no Editor', () => {
    assert.ok(HUD_LAYOUT_WIDGETS.includes('notifications'));
    const layout = normalizeHudLayout({
        notifications: { leftPct: 10.5, topPct: 18.2, hidden: true },
    });
    assert.deepEqual(layout.notifications, { leftPct: 10.5, topPct: 18.2, hidden: true });

    const html = fs.readFileSync(path.join(UI_ROOT, 'ui/hud/index.html'), 'utf8');
    assert.match(html, /id="hud-notify-anchor"/);
    assert.match(html, /data-hud-widget="notifications"/);
    assert.match(html, /id="hud-ed-glow-enabled"/);
    assert.match(html, /id="hud-ed-glow-color"/);
    assert.match(html, /id="hud-ed-glow-opacity"/);
    assert.match(html, /id="hud-ed-glow-size"/);
    assert.match(html, /id="hud-ed-notif-enabled"/);
    assert.match(html, /id="hud-ed-notif-opacity"/);

    const serverMain = fs.readFileSync(path.join(UI_ROOT, 'server/main.js'), 'utf8');
    assert.match(serverMain, /Events\.onClient\('viccs:ui:systemPrefs:save'/);
    assert.match(serverMain, /Events\.onClient\('viccs:ui:system:prefs:save'/);
});

test('Frente H: bussola aceita nodes/lifeskill/waypoint e mantem waypoint com quest ativa', () => {
    const clientMain = fs.readFileSync(path.join(UI_ROOT, 'client/main.js'), 'utf8');
    assert.match(clientMain, /id:\s*'__waypoint__'/);
    assert.match(clientMain, /category:\s*'waypoint'/);
    assert.match(clientMain, /c\.category === 'nodes' \|\| c\.category === 'lifeskill'/);

    const hudApp = fs.readFileSync(path.join(UI_ROOT, 'ui/hud/app.js'), 'utf8');
    assert.match(hudApp, /m\.category === 'nodes' \|\| m\.category === 'lifeskill'/);
    assert.match(hudApp, /m\.category === 'waypoint' \|\| m\.id === '__waypoint__'/);
    assert.match(hudApp, /waypoint:\s*data\.waypoint \|\| null/);
    assert.match(hudApp, /const hasQuestTarget =/);

    const hudCss = fs.readFileSync(path.join(UI_ROOT, 'ui/hud/styles.css'), 'utf8');
    assert.match(hudCss, /\.hud-compass-marker\.is-node/);
    assert.match(hudCss, /\.hud-compass-marker\.is-waypoint/);
});

test('Higiene: zero backdrop-filter e zero emojis nos arquivos tocados', () => {
    const files = [
        path.join(UI_ROOT, 'client/world-drop-bridge.js'),
        path.join(UI_ROOT, 'ui/hud/world-drops.js'),
        path.join(UI_ROOT, 'ui/hud/world-drops.css'),
        path.join(UI_ROOT, 'ui/hud/index.html'),
        path.join(UI_ROOT, 'ui/hud/app.js'),
        path.join(UI_ROOT, 'ui/hud/styles.css'),
        path.join(UI_ROOT, 'ui/book/system-settings.js'),
    ];
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        assert.doesNotMatch(content, /backdrop-filter|backdropFilter/i, `backdrop-filter em ${path.basename(file)}`);
        assert.equal(emojiRe.test(content), false, `emoji em ${path.basename(file)}`);
    }
});
