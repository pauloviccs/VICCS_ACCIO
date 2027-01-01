// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Frente C (1.20.3.0.0.14a)
// Integração do Menu Radial de Admin (F6 toggle) no client/main.js
// Arquivo: server/tests/fix-3014a-admin-radial-integration.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CLIENT_MAIN_PATH = path.resolve(__dirname, '../resources/viccs-admin/client/main.js');
const RADIAL_VIEW_URL = 'fw://resources/viccs-admin/ui/radial/index.html';

function createClientHarness({ localPlayerId = null } = {}) {
    const clientSrc = fs.readFileSync(CLIENT_MAIN_PATH, 'utf8');
    const eventListeners = new Map();
    const emittedLocal = [];
    const emittedServer = [];
    const notifications = [];
    const consoleErrors = [];

    let nextViewId = 1;
    const views = new Map(); // viewId -> { url, opts, handlers: Map, emitted: [], visible, focused, destroyed }
    const createdViews = [];
    const destroyedViews = [];

    const activeLeases = new Map(); // `${resource}:${id}` -> { resource, id, releaseCount }
    const leaseHistory = [];
    const registeredShortcuts = new Map(); // id -> shortcutDef
    const shortcutHistory = [];

    function isControlsHeld() {
        for (const lease of activeLeases.values()) {
            if (lease.held) return true;
        }
        return false;
    }

    const sandbox = {
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        input: {
                            controls: {
                                acquire: (owner) => {
                                    const key = `${owner.resource}:${owner.id}`;
                                    const rec = {
                                        resource: owner.resource,
                                        id: owner.id,
                                        held: true,
                                        releaseCount: 0,
                                        release() {
                                            this.releaseCount += 1;
                                            this.held = false;
                                            activeLeases.delete(key);
                                            leaseHistory.push({ op: 'release', ...owner });
                                        },
                                    };
                                    activeLeases.set(key, rec);
                                    leaseHistory.push({ op: 'acquire', ...owner });
                                    return rec;
                                },
                                held: () => isControlsHeld(),
                            },
                            shortcuts: {
                                register: (def) => {
                                    registeredShortcuts.set(def.id, def);
                                    shortcutHistory.push({ op: 'register', id: def.id, key: def.key, priority: def.priority });
                                    return () => {
                                        if (registeredShortcuts.get(def.id) === def) {
                                            registeredShortcuts.delete(def.id);
                                        }
                                        shortcutHistory.push({ op: 'dispose', id: def.id });
                                    };
                                },
                            },
                        },
                    };
                }
                if (name === 'hmp-ui') {
                    return {
                        notify: (n) => notifications.push(n),
                    };
                }
                return null;
            },
        },
        Events: {
            on: (name, fn) => {
                if (!eventListeners.has(name)) eventListeners.set(name, []);
                eventListeners.get(name).push(fn);
            },
            emit: (name, data) => emittedLocal.push({ name, data }),
            emitServer: (name, data) => emittedServer.push({ name, data }),
        },
        Web: {
            createView: (url, opts) => {
                const id = nextViewId++;
                const view = {
                    id,
                    url,
                    opts,
                    handlers: new Map(),
                    emitted: [],
                    visible: Boolean(opts?.visible),
                    focused: Boolean(opts?.focus),
                    destroyed: false,
                };
                views.set(id, view);
                createdViews.push({ id, url, opts });
                return id;
            },
            on: (viewId, eventName, fn) => {
                const view = views.get(viewId);
                if (!view) return;
                if (!view.handlers.has(eventName)) view.handlers.set(eventName, []);
                view.handlers.get(eventName).push(fn);
            },
            showView: (viewId) => {
                const view = views.get(viewId);
                if (view) view.visible = true;
            },
            hideView: (viewId) => {
                const view = views.get(viewId);
                if (view) view.visible = false;
            },
            focusView: (viewId, flag = true) => {
                const view = views.get(viewId);
                if (view) view.focused = Boolean(flag);
            },
            emit: (viewId, eventName, data) => {
                const view = views.get(viewId);
                if (view) view.emitted.push({ name: eventName, data });
            },
            destroyView: (viewId) => {
                const view = views.get(viewId);
                if (view) {
                    view.destroyed = true;
                    view.visible = false;
                    view.focused = false;
                }
                destroyedViews.push(viewId);
            },
        },
        LocalPlayer: {
            id: localPlayerId,
            getPosition: () => ({ x: 100, y: 200, z: 300 }),
            getRotation: () => ({ pitch: 0, yaw: 0, roll: 0 }),
            getControlRotation: () => ({ pitch: 0, yaw: 0 }),
            setVisibility: () => {},
            setCollision: () => {},
            resetFall: () => {},
            clearVelocity: () => {},
            setPosition: () => {},
            stateInfo: {
                setInvulnerableToDamage: () => {},
                setGodMode: () => {},
                setHealthRecovery: () => {},
                restoreVitals: () => {},
                resetCooldowns: () => {},
            },
        },
        Game: {
            areControlsLocked: () => false,
            setHudVisible: () => {},
            notify: (msg) => notifications.push({ description: msg }),
        },
        Camera: {
            capture: () => ({ position: { x: 100, y: 200, z: 300 }, rotation: { pitch: 0, yaw: 0, roll: 0 } }),
            getFirstPerson: () => false,
            setFirstPerson: () => {},
            activate: () => {},
            setPose: () => {},
            restore: () => {},
            clearLookAt: () => {},
        },
        Key: { isDown: () => false },
        console: {
            info: () => {},
            warn: () => {},
            error: (m) => consoleErrors.push(m),
        },
        setInterval: () => 999,
        clearInterval: () => {},
        setTimeout: () => 1,
        clearTimeout: () => {},
        Date,
        Math,
        JSON,
        Number,
        Boolean,
        String,
        Array,
        Object,
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-admin/client/main.js' });

    return {
        views,
        createdViews,
        destroyedViews,
        activeLeases,
        leaseHistory,
        registeredShortcuts,
        shortcutHistory,
        emittedLocal,
        emittedServer,
        notifications,
        consoleErrors,
        emitEvent(name, payload) {
            const list = eventListeners.get(name) || [];
            for (const fn of list) fn(payload);
        },
        emitView(viewId, eventName, payload) {
            const view = views.get(viewId);
            if (!view) throw new Error(`View ${viewId} não encontrada`);
            const list = view.handlers.get(eventName) || [];
            for (const fn of list) fn(payload);
        },
        findViewByUrl(url) {
            for (const v of views.values()) {
                if (v.url === url && !v.destroyed) return v;
            }
            return null;
        },
        pressShortcut(id) {
            const sc = registeredShortcuts.get(id);
            if (!sc) return false;
            if (typeof sc.when === 'function' && !sc.when()) return false;
            sc.handler();
            return true;
        },
    };
}

test('1. Jogador comum (!allowed): zero WebView radial e zero atalho radial', () => {
    const h = createClientHarness();

    assert.equal(h.createdViews.some((v) => v.url === RADIAL_VIEW_URL), false);
    assert.equal(h.registeredShortcuts.has('staff-radial-toggle'), false);
    assert.equal(h.registeredShortcuts.has('staff-radial-esc-close'), false);

    // Mesmo após worldReady e evento permissions(allowed: false)
    h.emitEvent('worldReady');
    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: false,
        roleKey: 'user',
        capabilities: [],
        radialShortcut: { enabled: true, key: 'f6', mode: 'toggle' },
    }));

    assert.equal(h.createdViews.some((v) => v.url === RADIAL_VIEW_URL), false);
    assert.equal(h.registeredShortcuts.has('staff-radial-toggle'), false);
    assert.equal(h.registeredShortcuts.has('staff-radial-esc-close'), false);
    assert.equal(h.activeLeases.size, 0);
    assert.equal(h.consoleErrors.length, 0);
});

test('2. Staff: WebView radial é lazy e atalho é configurável (F6 fallback, priority 46)', () => {
    const h = createClientHarness();

    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        roleLabel: 'Administrador',
        capabilities: ['admin.panel', 'admin.god', 'admin.revive'],
        shortcut: { enabled: true, key: 'f4', priority: 45 },
    }));

    // Lazy: ainda não criou radialView
    assert.equal(h.createdViews.some((v) => v.url === RADIAL_VIEW_URL), false);

    const toggle = h.registeredShortcuts.get('staff-radial-toggle');
    assert.ok(toggle, 'Deve registrar staff-radial-toggle');
    assert.equal(toggle.key, 'f6', 'Fallback deve ser f6');
    assert.equal(toggle.state, 'down');
    assert.equal(toggle.priority, 46);

    const esc = h.registeredShortcuts.get('staff-radial-esc-close');
    assert.ok(esc, 'Deve registrar staff-radial-esc-close');
    assert.equal(esc.key, 'escape');
    assert.equal(esc.priority, 74);
    assert.equal(esc.when(), false);

    // Reconfiguração via radialShortcut.key
    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        capabilities: ['admin.panel'],
        radialShortcut: { enabled: true, key: 'F8', mode: 'toggle' },
    }));
    assert.equal(h.registeredShortcuts.get('staff-radial-toggle').key, 'f8');

    // Reconfiguração via shortcut.radialKey (default.json)
    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        capabilities: ['admin.panel'],
        radialShortcut: undefined,
        shortcut: { enabled: true, key: 'f4', priority: 45, radialKey: 'f9' },
    }));
    assert.equal(h.registeredShortcuts.get('staff-radial-toggle').key, 'f9');
});

test('3. Abrir F6 cria WebView lazy, adquire lease radial, emite radial-sync e reutiliza estado', () => {
    const h = createClientHarness();

    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        roleLabel: 'Administrador',
        capabilities: ['admin.panel', 'admin.god', 'admin.items.give'],
        radialActions: [{ id: 'god', action: 'toggle-god' }],
        itemCatalog: [{ id: 'wand_oak', label: 'Varinha de Carvalho' }],
    }));

    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    const rv = h.findViewByUrl(RADIAL_VIEW_URL);
    assert.ok(rv, 'Deve criar radialView ao apertar F6 pela primeira vez');
    assert.equal(rv.visible, false, 'Ainda aguardando ready');
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false);

    // Dispara ready -> abre radial, adquire lease e pede radial-sync
    h.emitView(rv.id, 'ready');
    assert.equal(rv.visible, true);
    assert.equal(rv.focused, true);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), true);

    const openEvt = rv.emitted.find((e) => e.name === 'viccs:admin:radial:open');
    assert.ok(openEvt, 'Deve emitir viccs:admin:radial:open');
    assert.equal(openEvt.data.itemCatalog.length, 1);
    assert.equal(openEvt.data.radialActions.length, 1);

    assert.ok(
        h.emittedServer.some((e) => e.name === 'viccs:admin:panelAction' && JSON.parse(e.data).action === 'radial-sync'),
        'Deve emitir radial-sync em viccs:admin:panelAction ao abrir',
    );

    // Snapshot fresco vindo do servidor atualiza radial aberto e reutiliza mesmo estado
    h.emitEvent('viccs:admin:radial:sync', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        capabilities: ['admin.panel', 'admin.god', 'admin.items.give'],
        players: [{ playerId: 42, characterName: 'Harry', isSelf: true }],
        itemCatalog: [{ id: 'potion_wiggenweld', label: 'Poção Wiggenweld' }],
        states: { godMode: true },
        house: 'gryffindor',
    }));

    const syncEvt = rv.emitted.find((e) => e.name === 'viccs:admin:radial:state');
    assert.ok(syncEvt, 'Deve reemitir snapshot para radialView aberto');
    assert.equal(syncEvt.data.players[0].playerId, 42);
    assert.equal(syncEvt.data.itemCatalog[0].id, 'potion_wiggenweld');
    assert.equal(syncEvt.data.house, 'gryffindor');

    // Toggle F6 novamente fecha radial e libera lease
    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    assert.equal(rv.visible, false);
    assert.equal(rv.focused, false);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false);
    assert.ok(rv.emitted.some((e) => e.name === 'viccs:admin:radial:close'));
});

test('4. Exclusão mútua F4 <-> F6 e ESC fecha somente o Radial', () => {
    const h = createClientHarness();

    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        capabilities: ['admin.panel', 'admin.director_cam'],
    }));

    // Abre painel F4 primeiro
    h.emitEvent('viccs:admin:open', JSON.stringify({ house: 'slytherin', players: [{ playerId: 7, isSelf: true }] }));
    const panelView = h.findViewByUrl('fw://resources/viccs-admin/ui/panel/index.html');
    h.emitView(panelView.id, 'ready');
    assert.equal(panelView.visible, true);
    assert.equal(h.activeLeases.has('viccs-admin:panel'), true);

    // Ativa Director Cam também
    h.emitEvent('viccs:admin:director', JSON.stringify({ enabled: true, hideHud: false, invisible: false }));

    // Aperta F6 com F4 aberto -> fecha F4 (notifica viccs:admin:closed) e abre Radial
    h.emittedServer.length = 0;
    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    const rv = h.findViewByUrl(RADIAL_VIEW_URL);
    h.emitView(rv.id, 'ready');

    assert.equal(panelView.visible, false, 'F4 deve fechar ao abrir Radial');
    assert.equal(h.activeLeases.has('viccs-admin:panel'), false, 'Lease do F4 deve ser liberada');
    assert.ok(h.emittedServer.some((e) => e.name === 'viccs:admin:closed'));
    assert.equal(rv.visible, true, 'Radial deve abrir');
    assert.equal(h.activeLeases.has('viccs-admin:radial'), true);

    // ESC com Radial aberto + Director Cam ativa: apenas staff-radial-esc-close deve ser elegível
    // Com radialReady, ESC delega 1 nível (subpainel -> anel -> fechar) via viccs:admin:radial:esc
    assert.equal(h.registeredShortcuts.get('staff-radial-esc-close').when(), true);
    assert.equal(h.registeredShortcuts.get('director-cam-esc-exit').when(), false);
    assert.equal(h.pressShortcut('staff-radial-esc-close'), true);
    assert.ok(rv.emitted.some((e) => e.name === 'viccs:admin:radial:esc'), 'Deve delegar ESC 1 nível para a UI');
    assert.equal(rv.visible, true, 'Deve aguardar a UI fechar o subpainel ou emitir close');

    // Quando a UI está no anel raiz, emite 'close' e o client fecha o radial e libera a lease
    h.emitView(rv.id, 'close');
    assert.equal(rv.visible, false);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false);

    // Reabre Radial e aperta F4 -> fecha Radial e emite viccs:admin:toggle
    h.emittedServer.length = 0;
    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    assert.equal(rv.visible, true);
    assert.equal(h.pressShortcut('staff-panel-toggle'), true);
    assert.equal(rv.visible, false);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false);
    assert.ok(h.emittedServer.some((e) => e.name === 'viccs:admin:toggle'));
});

test('5. Forward de actions (incluindo self:true targetId, open-panel-f4), feedback e theme', () => {
    const h = createClientHarness();

    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        capabilities: ['admin.panel', 'admin.revive', 'admin.items.give'],
    }));

    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    const rv = h.findViewByUrl(RADIAL_VIEW_URL);
    h.emitView(rv.id, 'ready');

    h.emitEvent('viccs:admin:radial:sync', JSON.stringify({
        allowed: true,
        players: [
            { playerId: 9, characterName: 'Outro', isSelf: false },
            { playerId: 17, characterName: 'Staff Eu', isSelf: true },
        ],
    }));

    // Curar a si com self: true -> deve preencher targetId com 17
    h.emittedServer.length = 0;
    h.emitView(rv.id, 'action', JSON.stringify({ action: 'revive', self: true }));
    const reviveCall = h.emittedServer.find((e) => e.name === 'viccs:admin:panelAction');
    assert.ok(reviveCall);
    assert.deepEqual(JSON.parse(reviveCall.data), { action: 'revive', self: true, targetId: 17 });

    // Feedback vai para radial aberto sem duplicar toast global
    h.notifications.length = 0;
    h.emitEvent('viccs:admin:feedback', JSON.stringify({ ok: true, message: 'Você foi curado.' }));
    assert.ok(rv.emitted.some((e) => e.name === 'viccs:admin:radial:feedback' && e.data.message === 'Você foi curado.'));
    assert.equal(h.notifications.length, 0);

    // Tema é encaminhado ao radial aberto
    h.emitEvent('viccs:theme:changed', JSON.stringify({ house: 'ravenclaw' }));
    assert.ok(rv.emitted.some((e) => e.name === 'viccs:admin:theme' && e.data.house === 'ravenclaw'));

    // open-panel-f4 fecha radial, libera lease e emite viccs:admin:toggle
    h.emittedServer.length = 0;
    h.emitView(rv.id, 'action', { action: 'open-panel-f4' });
    assert.equal(rv.visible, false);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false);
    assert.ok(h.emittedServer.some((e) => e.name === 'viccs:admin:toggle'));
    assert.equal(h.emittedServer.some((e) => e.name === 'viccs:admin:panelAction'), false);
});

test('6. ItemCatalog é filtrado para quem não possui admin.items.give', () => {
    const h = createClientHarness();

    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'mod',
        capabilities: ['admin.panel', 'admin.god'],
        itemCatalog: [{ id: 'secret_item', label: 'Item Secreto' }],
    }));

    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    const rv = h.findViewByUrl(RADIAL_VIEW_URL);
    h.emitView(rv.id, 'ready');

    const openEvt = rv.emitted.find((e) => e.name === 'viccs:admin:radial:open');
    assert.deepEqual([...openEvt.data.itemCatalog], [], 'Moderador sem admin.items.give não deve receber itemCatalog');
});

test('7. Perda de permissão, worldReady e resourceStop liberam lease e destroem WebView radial', () => {
    // 7a. Perda de permissão destrói radialView, libera lease e remove atalhos
    const h = createClientHarness();
    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        capabilities: ['admin.panel', 'admin.items.give'],
        itemCatalog: [{ id: 'wand_1', label: 'Varinha 1' }],
    }));
    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    const rv = h.findViewByUrl(RADIAL_VIEW_URL);
    h.emitView(rv.id, 'ready');
    assert.equal(h.activeLeases.has('viccs-admin:radial'), true);

    h.emitEvent('viccs:admin:permissions', JSON.stringify({ allowed: false, roleKey: 'user', capabilities: [] }));
    assert.equal(rv.destroyed, true, 'radialView deve ser destruída ao perder permissão');
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false, 'Lease deve ser liberada ao perder permissão');
    assert.equal(h.registeredShortcuts.has('staff-radial-toggle'), false);
    assert.equal(h.registeredShortcuts.has('staff-radial-esc-close'), false);

    // 7b. worldReady fecha e libera lease sem recriar radialView
    h.emitEvent('viccs:admin:permissions', JSON.stringify({
        allowed: true,
        roleKey: 'admin',
        capabilities: ['admin.panel'],
    }));
    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    const rv2 = h.findViewByUrl(RADIAL_VIEW_URL);
    assert.notEqual(rv2.id, rv.id, 'Deve recriar nova view se voltar a ser staff');
    h.emitView(rv2.id, 'ready');
    assert.equal(h.activeLeases.has('viccs-admin:radial'), true);

    h.emitEvent('worldReady');
    assert.equal(rv2.visible, false);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false, 'Lease deve ser liberada em worldReady');

    // 7c. resourceStop destrói view e libera lease
    assert.equal(h.pressShortcut('staff-radial-toggle'), true);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), true);
    h.emitEvent('resourceStop', 'viccs-admin');
    assert.equal(rv2.destroyed, true);
    assert.equal(h.activeLeases.has('viccs-admin:radial'), false);
    assert.equal(h.consoleErrors.length, 0);
});
