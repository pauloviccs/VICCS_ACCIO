'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { createZoneManager } = require('../server/zone-manager');
const { createModifiersController } = require('../server/modifiers');
const defaultConfig = require('../config/default.json');

const CLIENT_MAIN_SRC = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

function createFakeClock() {
    let now = 100000;
    let nextId = 1;
    const intervals = new Map();
    const timeouts = new Map();

    function setIntervalFn(fn, ms) {
        const id = nextId++;
        const delay = Math.max(1, Number(ms) || 1);
        intervals.set(id, { id, fn, delay, nextRun: now + delay });
        return id;
    }

    function clearIntervalFn(id) {
        intervals.delete(id);
    }

    function setTimeoutFn(fn, ms) {
        const id = nextId++;
        const delay = Math.max(0, Number(ms) || 0);
        timeouts.set(id, { id, fn, nextRun: now + delay });
        return id;
    }

    function clearTimeoutFn(id) {
        timeouts.delete(id);
    }

    function advance(ms) {
        const target = now + Math.max(0, ms);
        let guard = 0;
        while (guard++ < 5000) {
            let earliest = null;
            for (const item of intervals.values()) {
                if (item.nextRun <= target && (!earliest || item.nextRun < earliest.nextRun)) {
                    earliest = { type: 'interval', item };
                }
            }
            for (const item of timeouts.values()) {
                if (item.nextRun <= target && (!earliest || item.nextRun < earliest.nextRun)) {
                    earliest = { type: 'timeout', item };
                }
            }
            if (!earliest) break;
            now = earliest.item.nextRun;
            if (earliest.type === 'interval') {
                earliest.item.nextRun = now + earliest.item.delay;
                earliest.item.fn();
            } else {
                timeouts.delete(earliest.item.id);
                earliest.item.fn();
            }
        }
        now = target;
    }

    return {
        Date: { now: () => now },
        setInterval: setIntervalFn,
        clearInterval: clearIntervalFn,
        setTimeout: setTimeoutFn,
        clearTimeout: clearTimeoutFn,
        advance,
        activeIntervals: () => intervals.size,
        activeTimeouts: () => timeouts.size,
        now: () => now,
    };
}

function createEventBus() {
    const serverHandlers = new Map();
    const clientHandlers = new Map();
    const emitted = [];

    return {
        serverHandlers,
        clientHandlers,
        emitted,
        on(name, fn) {
            if (!serverHandlers.has(name)) serverHandlers.set(name, []);
            serverHandlers.get(name).push(fn);
        },
        off(name, fn) {
            const list = serverHandlers.get(name);
            if (!list) return;
            const idx = list.indexOf(fn);
            if (idx >= 0) list.splice(idx, 1);
        },
        emit(name, payload) {
            emitted.push({ name, payload });
            const list = serverHandlers.get(name) || [];
            for (const fn of [...list]) fn(payload);
        },
        onClient(name, fn) {
            if (!clientHandlers.has(name)) clientHandlers.set(name, []);
            clientHandlers.get(name).push(fn);
        },
        offClient(name, fn) {
            const list = clientHandlers.get(name);
            if (!list) return;
            const idx = list.indexOf(fn);
            if (idx >= 0) list.splice(idx, 1);
        },
        dispatchClient(name, player, raw) {
            const list = clientHandlers.get(name) || [];
            for (const fn of [...list]) fn(player, raw);
        },
    };
}

function createClientHarness({
    startPos = { x: 100, y: 200, z: 3000 },
    groundZ = 0,
    hasProtection = true,
    hasSetPosition = true,
    throwOnSetPosition = false,
    gravityDropPerTick = 0,
    onEmitServer = null,
    clock = null,
} = {}) {
    const fakeClock = clock || createFakeClock();
    const pos = { ...startPos };
    const eventListeners = new Map();
    const callLog = [];
    const notifications = [];
    const serverReports = [];
    const webViews = new Map();
    let nextViewId = 1;
    let invulnerable = false;
    let godMode = false;
    let currentGroundZ = groundZ;
    let groundTraceCalls = 0;

    const stateInfo = hasProtection ? {
        setInvulnerableToDamage(v) {
            invulnerable = Boolean(v);
            callLog.push({ fn: 'setInvulnerableToDamage', value: invulnerable, z: pos.z, t: fakeClock.now() });
        },
        setGodMode(v) {
            godMode = Boolean(v);
            callLog.push({ fn: 'setGodMode', value: godMode, z: pos.z, t: fakeClock.now() });
        },
    } : null;

    const localPlayer = {
        getPosition: () => ({ ...pos }),
        getControlRotation: () => ({ yaw: 0, pitch: 0 }),
        getRotation: () => ({ yaw: 0, pitch: 0 }),
        resetFall: () => callLog.push({ fn: 'resetFall', z: pos.z, t: fakeClock.now() }),
        clearVelocity: () => callLog.push({ fn: 'clearVelocity', z: pos.z, t: fakeClock.now() }),
        setCollision: (v) => callLog.push({ fn: 'setCollision', value: Boolean(v), t: fakeClock.now() }),
        setVisibility: (v) => callLog.push({ fn: 'setVisibility', value: Boolean(v), t: fakeClock.now() }),
        dismount: () => callLog.push({ fn: 'dismount', z: pos.z, invulnerable, godMode, t: fakeClock.now() }),
        ...(stateInfo ? { stateInfo } : {}),
    };

    if (hasSetPosition) {
        localPlayer.setPosition = (x, y, z) => {
            if (throwOnSetPosition) throw new Error('setPosition unavailable');
            pos.x = x;
            pos.y = y;
            pos.z = z;
            callLog.push({ fn: 'setPosition', z, t: fakeClock.now() });
        };
    }

    const sandbox = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        JSON,
        Date: fakeClock.Date,
        setInterval: (fn, ms) => fakeClock.setInterval(() => {
            if (gravityDropPerTick > 0) {
                pos.z = Math.max(currentGroundZ ?? 0, pos.z - gravityDropPerTick);
            }
            fn();
        }, ms),
        clearInterval: fakeClock.clearInterval,
        setTimeout: fakeClock.setTimeout,
        clearTimeout: fakeClock.clearTimeout,
        Imports: {
            get(name) {
                if (name === 'hmp-lib') {
                    return {
                        input: {
                            controls: { acquire: () => ({ release: () => {} }) },
                            shortcuts: { register: () => () => {} },
                        },
                    };
                }
                return null;
            },
        },
        __viccsZonesDebug: {
            traceGroundZAt() {
                groundTraceCalls += 1;
                return currentGroundZ;
            },
            readCurrentFloorId: () => 0,
            buildProjectedDebugFrame: () => ({ active: false }),
        },
        LocalPlayer: localPlayer,
        Game: {
            notify: (msg) => notifications.push(String(msg)),
            areControlsLocked: () => false,
        },
        Web: {
            createView() {
                const id = nextViewId++;
                webViews.set(id, new Map());
                return id;
            },
            on(id, ev, fn) {
                const map = webViews.get(id);
                if (map) map.set(ev, fn);
            },
            emit() {},
            showView() {},
            hideView() {},
            focusView() {},
            destroyView(id) { webViews.delete(id); },
        },
        Events: {
            on(name, fn) {
                if (!eventListeners.has(name)) eventListeners.set(name, []);
                eventListeners.get(name).push(fn);
            },
            emit() {},
            emitServer(name, raw) {
                if (name === 'viccs:zones:noFlyReport') {
                    serverReports.push(JSON.parse(raw));
                }
                onEmitServer?.(name, raw);
            },
        },
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(CLIENT_MAIN_SRC, sandbox, { filename: 'client/main.js' });

    function trigger(name, payload) {
        const list = eventListeners.get(name) || [];
        for (const fn of list) fn(payload);
    }

    return {
        clock: fakeClock,
        pos,
        callLog,
        notifications,
        serverReports,
        trigger,
        getProtected: () => ({ invulnerable, godMode }),
        setGroundZ: (z) => { currentGroundZ = z; },
        getGroundTraceCalls: () => groundTraceCalls,
        webViews,
        openDashboardAndFly() {
            trigger('viccs:zones:openDashboard', JSON.stringify({ zones: [] }));
            for (const map of webViews.values()) {
                map.get('ready')?.();
            }
            trigger('viccs:zones:openDashboard', JSON.stringify({ zones: [] }));
            for (const map of webViews.values()) {
                map.get('setFlyMode')?.(JSON.stringify({ enabled: true }));
            }
        },
    };
}

function createServerSetup() {
    const bus = createEventBus();
    const logs = [];
    const uiNotifications = [];
    const playerEmits = [];

    const logger = {
        info: (msg) => logs.push({ level: 'info', msg: String(msg) }),
        warn: (msg) => logs.push({ level: 'warn', msg: String(msg) }),
        error: (msg) => logs.push({ level: 'error', msg: String(msg) }),
    };

    const zm = createZoneManager({
        config: defaultConfig,
        events: bus,
        database: null,
        logger,
    });

    zm.loadInitialZones({
        no_fly_a: {
            label: 'Clareira Proibida',
            type: 'sphere',
            center: { x: 0, y: 0, z: 0 },
            radius: 1000,
            useZ: false,
            minZ: -500,
            maxZ: 50000,
            rules: { allowBroomFlight: false },
        },
        no_fly_b: {
            label: 'Floresta Densa',
            type: 'sphere',
            center: { x: 800, y: 0, z: 0 },
            radius: 600,
            useZ: false,
            minZ: -500,
            maxZ: 50000,
            rules: { allowBroomFlight: false },
        },
    });

    const players = new Map();
    const makePlayer = (id, position) => {
        const p = {
            id,
            connected: true,
            virtualWorld: 0,
            position: { ...position },
            emit(ev, raw) {
                playerEmits.push({ playerId: id, ev, data: JSON.parse(raw || '{}') });
            },
        };
        players.set(id, p);
        return p;
    };

    const modifiers = createModifiersController({
        resourceName: 'viccs-zones',
        config: defaultConfig,
        zoneManager: zm,
        events: bus,
        getOptApi: (name) => {
            if (name === 'viccs-ui') {
                return { notify: (p, payload) => uiNotifications.push({ playerId: p.id, ...payload }) };
            }
            return null;
        },
        resolveOnlinePlayer: (id) => players.get(Number(id)) || null,
        logger,
    });
    modifiers.register();

    return { bus, zm, modifiers, logs, uiNotifications, playerEmits, makePlayer };
}

test('No-fly aerial entry: warns, protects BEFORE dismount, descends smoothly to ground, logs and releases protection', () => {
    const server = createServerSetup();
    const p1 = server.makePlayer(42, { x: 0, y: 0, z: 3000 });
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 3000 },
        groundZ: 0,
        onEmitServer: (ev, raw) => server.bus.dispatchClient(ev, p1, raw),
    });

    // Servidor detecta entrada na zona no-fly
    server.zm.tickPlayers([p1]);
    const enforce = server.playerEmits.find((e) => e.ev === 'viccs:zones:enforceNoFly');
    assert.ok(enforce, 'Servidor deve emitir enforceNoFly');
    assert.equal(enforce.data.zoneId, 'no_fly_a');
    assert.equal(enforce.data.label, 'Clareira Proibida');
    assert.ok(server.logs.some((l) => l.level === 'info' && l.msg.includes('no-fly aplicado')), 'Servidor deve registrar log de no-fly');

    // Cliente recebe enforceNoFly voando a 30m de altura
    client.trigger('viccs:zones:enforceNoFly', JSON.stringify(enforce.data));

    // Invariante: proteção e resetFall ANTES do dismount
    const dismountIdx = client.callLog.findIndex((c) => c.fn === 'dismount');
    const protectIdx = client.callLog.findIndex((c) => c.fn === 'setInvulnerableToDamage' && c.value === true);
    const resetFallIdx = client.callLog.findIndex((c) => c.fn === 'resetFall');
    assert.ok(protectIdx >= 0 && dismountIdx > protectIdx, 'Proteção contra dano deve ser ligada antes de dismount()');
    assert.ok(resetFallIdx >= 0 && dismountIdx > resetFallIdx, 'resetFall() deve rodar antes de dismount()');
    assert.equal(client.callLog[dismountIdx].invulnerable, true);
    assert.equal(client.callLog[dismountIdx].godMode, true);

    // Aviso ao jogador (cliente + servidor viccs-ui)
    assert.ok(client.notifications.some((m) => m.includes('Pousando com segurança')));
    assert.ok(server.uiNotifications.some((n) => n.tone === 'warning' && n.description.includes('Clareira Proibida')));

    // Descida suave: após 1 tick (100ms), ainda não teleportou direto para o chão
    client.clock.advance(100);
    assert.ok(client.pos.z > 2000 && client.pos.z < 3000, `Esperado pouso suave intermediário, recebeu z=${client.pos.z}`);
    assert.equal(client.getProtected().invulnerable, true);

    // Após tempo suficiente (~3.5s), está no solo (95cm), proteção liberada e sem timers pendentes
    client.clock.advance(4000);
    assert.equal(client.pos.z, 95);
    assert.equal(client.getProtected().invulnerable, false);
    assert.equal(client.getProtected().godMode, false);
    assert.equal(client.clock.activeIntervals(), 0, 'Nenhum timer deve vazar após pouso');

    const completed = client.serverReports.find((r) => r.action === 'safe_landing_completed');
    assert.ok(completed);
    assert.equal(completed.timedOut, false);
    assert.equal(completed.reason, 'grounded');
    server.modifiers.stop();
});

test('No-fly ground entry: no god-mode lock, no emergency loop, quiet warning and safe dismount', () => {
    const server = createServerSetup();
    const p1 = server.makePlayer(7, { x: 0, y: 0, z: 95 });
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 95 },
        groundZ: 0,
        onEmitServer: (ev, raw) => server.bus.dispatchClient(ev, p1, raw),
    });

    server.zm.tickPlayers([p1]);
    const enforce = server.playerEmits.find((e) => e.ev === 'viccs:zones:enforceNoFly');
    client.trigger('viccs:zones:enforceNoFly', JSON.stringify(enforce.data));

    assert.equal(client.callLog.some((c) => c.fn === 'setInvulnerableToDamage' || c.fn === 'setGodMode'), false);
    assert.equal(client.callLog.some((c) => c.fn === 'setPosition'), false);
    assert.equal(client.clock.activeIntervals(), 0);
    assert.equal(client.serverReports.length, 1);
    assert.equal(client.serverReports[0].action, 'ground_entry');
    assert.equal(server.uiNotifications.length, 0, 'Entrada em solo não deve disparar alerta de emergência no servidor');
    assert.ok(client.notifications.some((m) => m.includes('Voo de vassoura desativado')));
    server.modifiers.stop();
});

test('No-fly high-altitude entry (200m): adaptive descent completes inside maxLandingMs without timeout', () => {
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 20000 },
        groundZ: 0,
    });

    client.trigger('viccs:zones:enforceNoFly', JSON.stringify({
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
        maxLandingMs: 10000,
    }));

    client.clock.advance(10000);
    assert.equal(client.pos.z, 95, 'Descida adaptativa deve pousar em groundZ + 95 antes do timeout');
    assert.equal(client.getProtected().invulnerable, false);
    assert.equal(client.clock.activeIntervals(), 0);
    const completed = client.serverReports.find((r) => r.action === 'safe_landing_completed');
    assert.ok(completed);
    assert.equal(completed.timedOut, false);
});

test('No-fly border oscillation and overlapping exit: no duplicate spam, no infinite loop, protection kept mid-fall', () => {
    const server = createServerSetup();
    const p1 = server.makePlayer(99, { x: 0, y: 0, z: 2500 });
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 2500 },
        groundZ: 0,
        onEmitServer: (ev, raw) => server.bus.dispatchClient(ev, p1, raw),
    });

    // Entra em no_fly_a
    server.zm.tickPlayers([p1]);
    assert.equal(server.playerEmits.filter((e) => e.ev === 'viccs:zones:enforceNoFly').length, 1);

    const enforce = server.playerEmits[0];
    client.trigger('viccs:zones:enforceNoFly', JSON.stringify(enforce.data));
    // Re-disparos repetidos durante pouso NÃO reiniciam timer nem duplicam dismount
    client.trigger('viccs:zones:enforceNoFly', JSON.stringify(enforce.data));
    client.trigger('viccs:zones:enforceNoFly', JSON.stringify(enforce.data));
    assert.equal(client.callLog.filter((c) => c.fn === 'dismount').length, 1);

    // Move para sobreposição no_fly_a + no_fly_b, depois sai de no_fly_a mas continua em no_fly_b
    p1.position = { x: 700, y: 0, z: 2000 };
    server.zm.tickPlayers([p1]);
    p1.position = { x: 1200, y: 0, z: 2000 };
    server.zm.tickPlayers([p1]);
    assert.equal(
        server.playerEmits.filter((e) => e.ev === 'viccs:zones:releaseNoFly').length,
        0,
        'Não deve liberar no-fly enquanto o jogador ainda estiver em outra zona proibida',
    );

    // Sai também de no_fly_b enquanto cliente ainda está caindo em pleno ar
    p1.position = { x: 3000, y: 0, z: 2000 };
    server.zm.tickPlayers([p1]);
    const rel = server.playerEmits.find((e) => e.ev === 'viccs:zones:releaseNoFly');
    assert.ok(rel, 'Deve emitir releaseNoFly ao sair de todas as zonas no-fly');

    client.clock.advance(200);
    assert.ok(client.pos.z > 500, 'Ainda deve estar em pleno ar');
    client.trigger('viccs:zones:releaseNoFly', JSON.stringify(rel.data));
    assert.equal(client.getProtected().invulnerable, true, 'NÃO deve remover proteção em pleno ar ao sair da zona');

    // Continua até o chão e só então libera proteção
    client.clock.advance(3500);
    assert.equal(client.pos.z, 95);
    assert.equal(client.getProtected().invulnerable, false);
    assert.equal(client.clock.activeIntervals(), 0);
    server.modifiers.stop();
});

test('Graceful degradation: unknown ground (null) avoids blind dismount and stops retrying after maxRetries', () => {
    const server = createServerSetup();
    const p1 = server.makePlayer(12, { x: 0, y: 0, z: 2500 });
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 2500 },
        groundZ: null,
        onEmitServer: (ev, raw) => server.bus.dispatchClient(ev, p1, raw),
    });

    client.trigger('viccs:zones:enforceNoFly', JSON.stringify({
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
        retryIntervalMs: 1000,
        maxRetries: 3,
    }));

    assert.equal(client.callLog.some((c) => c.fn === 'dismount'), false, 'Nunca desmontar às cegas sem altura do solo');
    assert.equal(client.getProtected().invulnerable, false);
    assert.ok(client.notifications.some((m) => m.includes('Pouse manualmente')));

    client.clock.advance(5000);
    assert.equal(client.clock.activeIntervals(), 0, 'Retry deve encerrar após maxRetries (liveness)');
    assert.equal(client.getGroundTraceCalls(), 4, '1 tentativa inicial + 3 retries');
    assert.ok(client.serverReports.some((r) => r.action === 'degraded_no_ground'));
    assert.ok(server.logs.some((l) => l.level === 'warn' && l.msg.includes('degraded_no_ground')));
    server.modifiers.stop();
});

test('Graceful degradation: missing stateInfo protection while airborne warns without unprotected dismount', () => {
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 2000 },
        groundZ: 0,
        hasProtection: false,
    });

    client.trigger('viccs:zones:enforceNoFly', JSON.stringify({
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
    }));

    assert.equal(client.callLog.some((c) => c.fn === 'dismount'), false, 'Não deve desmontar em voo sem proteção contra dano');
    assert.equal(client.clock.activeIntervals(), 0);
    assert.ok(client.serverReports.some((r) => r.action === 'warn_only_no_protection'));
    assert.ok(client.notifications.some((m) => m.includes('Pouse manualmente')));
});

test('Graceful degradation + liveness: broken setPosition terminates cleanly at maxLandingMs and releases protection', () => {
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 5000 },
        groundZ: 0,
        hasSetPosition: true,
        throwOnSetPosition: true,
        // Simula queda contínua > 2cm/tick para não acionar stableTicks antes de maxLandingMs.
        gravityDropPerTick: 15,
    });

    const startedAt = client.clock.now();
    client.trigger('viccs:zones:enforceNoFly', JSON.stringify({
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
        maxLandingMs: 4000,
    }));

    client.clock.advance(3900);
    assert.equal(client.getProtected().invulnerable, true, 'Ainda deve proteger antes de atingir maxLandingMs');
    assert.equal(client.clock.activeIntervals(), 1);

    client.clock.advance(200);
    const elapsed = client.clock.now() - startedAt;
    assert.ok(elapsed >= 4000 && elapsed <= 4100, `Esperado término em ~4000ms, recebeu ${elapsed}ms`);
    assert.equal(client.clock.activeIntervals(), 0);
    assert.equal(client.getProtected().invulnerable, false);
    assert.equal(client.getProtected().godMode, false);
    const done = client.serverReports.find((r) => r.action === 'safe_landing_completed');
    assert.ok(done, 'Deve finalizar e reportar mesmo com setPosition falhando');
    assert.equal(done.timedOut, true);
    assert.equal(done.reason, 'timeout');
    assert.ok(client.notifications.some((m) => m.includes('tempo limite')));
});

test('Server onNoFlyReport throttles duplicate spam on logs, events and notifications and ignores unknown actions', () => {
    const server = createServerSetup();
    const p1 = server.makePlayer(55, { x: 0, y: 0, z: 2000 });

    const spam = JSON.stringify({
        action: 'deferred_no_ground',
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
        reason: 'no_ground_trace',
    });

    for (let i = 0; i < 10; i += 1) {
        server.bus.dispatchClient('viccs:zones:noFlyReport', p1, spam);
    }
    server.bus.dispatchClient('viccs:zones:noFlyReport', p1, JSON.stringify({
        action: 'evil_unknown_action',
        zoneId: 'no_fly_a',
    }));

    const reportLogs = server.logs.filter((l) => l.msg.includes('no-fly report'));
    const reportEvents = server.bus.emitted.filter((e) => e.name === 'viccs:zones:noFlyReport');
    assert.equal(reportLogs.length, 1, 'Logs devem sofrer throttle contra spam do cliente');
    assert.equal(reportEvents.length, 1, 'Events emitidos devem sofrer throttle contra spam do cliente');
    assert.equal(server.uiNotifications.length, 1, 'Notificações devem sofrer throttle contra spam do cliente');
    server.modifiers.stop();
});

test('Admin /poly flyMode is not dismounted by no-fly and resourceStop cleans up active landing', () => {
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 5000 },
        groundZ: 0,
    });

    // Ativa modo voo de admin (/poly)
    client.openDashboardAndFly();
    assert.equal(client.getProtected().invulnerable, true);

    client.trigger('viccs:zones:enforceNoFly', JSON.stringify({
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
    }));
    assert.equal(client.callLog.some((c) => c.fn === 'dismount'), false, 'Admin em flyMode não deve ser desmontado');
    assert.equal(client.getProtected().invulnerable, true, 'Proteção do flyMode deve permanecer intacta');

    // Fecha dashboard / desliga flyMode e testa cleanup em resourceStop durante pouso no-fly
    client.trigger('worldReady');
    client.trigger('viccs:zones:enforceNoFly', JSON.stringify({
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
    }));
    assert.equal(client.getProtected().invulnerable, true);
    client.trigger('resourceStop', 'viccs-zones');
    assert.equal(client.getProtected().invulnerable, false);
    assert.equal(client.clock.activeIntervals(), 0);
});

test('Graceful degradation: unknown ground transitions into safe landing once ground trace recovers on retry', () => {
    const client = createClientHarness({
        startPos: { x: 0, y: 0, z: 2500 },
        groundZ: null,
    });

    client.trigger('viccs:zones:enforceNoFly', JSON.stringify({
        zoneId: 'no_fly_a',
        label: 'Clareira Proibida',
        retryIntervalMs: 1000,
        maxRetries: 3,
    }));

    assert.equal(client.callLog.some((c) => c.fn === 'dismount'), false);
    // Solo carrega antes do 2º retry
    client.clock.advance(1000);
    assert.equal(client.callLog.some((c) => c.fn === 'dismount'), false);
    client.setGroundZ(0);
    client.clock.advance(1000);

    assert.equal(client.callLog.filter((c) => c.fn === 'dismount').length, 1);
    assert.equal(client.getProtected().invulnerable, true);

    client.clock.advance(3500);
    assert.equal(client.pos.z, 95);
    assert.equal(client.getProtected().invulnerable, false);
    assert.equal(client.clock.activeIntervals(), 0);
});
