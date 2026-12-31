// ===============================================================
// Frente A - Numeros de Dano Flutuantes Personalizaveis
// Tests: damageNumberService, damage-number-bridge, damage-numbers
// ===============================================================

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    EVENT_DAMAGE_NUMBER,
    DEFAULT_DAMAGE_NUMBER_PREFS,
    normalizeDamageNumberPrefs,
    createDamageNumberService,
} = require('../resources/viccs-core/server/damageNumberService');
const {
    createDamageNumberBridge,
} = require('../resources/viccs-ui/client/damage-number-bridge');
const {
    POOL_SIZE,
    createDamageNumbersController,
} = require('../resources/viccs-ui/ui/hud/damage-numbers');

function createMockEvents() {
    const listeners = new Map();
    return {
        listenerCount(name) {
            return listeners.get(name)?.size || 0;
        },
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

function createMockPlayer(id, pos = { x: 0, y: 0, z: 0 }) {
    const emitted = [];
    return {
        id,
        connected: true,
        emitted,
        getPosition() { return { ...pos }; },
        emit(eventName, payload) {
            emitted.push({ eventName, raw: payload, data: JSON.parse(payload) });
        },
    };
}

function createFakeTimerHarness() {
    let nextId = 1;
    const timers = new Map();
    return {
        activeCount: () => timers.size,
        setIntervalFn(fn, ms) {
            const id = nextId++;
            timers.set(id, { fn, ms });
            return id;
        },
        clearIntervalFn(id) {
            timers.delete(id);
        },
        fireAll() {
            for (const entry of [...timers.values()]) entry.fn();
        },
    };
}

function createFakeDomEnvironment() {
    const counters = { created: 0, appended: 0, removed: 0 };
    function createEl(tag) {
        counters.created += 1;
        const styleProps = {};
        const style = {
            setProperty(k, v) { styleProps[k] = String(v); },
            getPropertyValue(k) { return styleProps[k] || ''; },
        };
        const el = {
            tagName: tag.toUpperCase(),
            className: '',
            textContent: '',
            dataset: {},
            style,
            styleProps,
            children: [],
            parentNode: null,
            attributes: {},
            setAttribute(k, v) { this.attributes[k] = String(v); },
            appendChild(child) {
                counters.appended += 1;
                child.parentNode = this;
                this.children.push(child);
                return child;
            },
            removeChild(child) {
                counters.removed += 1;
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
    counters.created = 0;
    counters.appended = 0;
    counters.removed = 0;
    return {
        container,
        counters,
        restore() {
            if (prevDoc === undefined) delete globalThis.document;
            else globalThis.document = prevDoc;
        },
    };
}

test('normalizeDamageNumberPrefs: defaults, clamping de size, validacao de hex e booleans', () => {
    assert.deepEqual(normalizeDamageNumberPrefs(null), DEFAULT_DAMAGE_NUMBER_PREFS);

    assert.deepEqual(DEFAULT_DAMAGE_NUMBER_PREFS, {
        enabled: true,
        size: 1.0,
        color: '#F5D276',
        critColor: '#FF5A5F',
        incomingColor: '#E06C75',
        showIncoming: true,
    });

    const low = normalizeDamageNumberPrefs({ size: 0.1, color: '#abc', critColor: 'red', incomingColor: '#00ffaa', enabled: false, showIncoming: false });
    assert.equal(low.size, 0.6);
    assert.equal(low.color, '#F5D276');
    assert.equal(low.critColor, '#FF5A5F');
    assert.equal(low.incomingColor, '#00FFAA');
    assert.equal(low.enabled, false);
    assert.equal(low.showIncoming, false);

    const high = normalizeDamageNumberPrefs({ size: 9.9, color: '#123456' });
    assert.equal(high.size, 1.8);
    assert.equal(high.color, '#123456');

    const bad = normalizeDamageNumberPrefs({ size: 'not-a-num', enabled: 'yes' });
    assert.equal(bad.size, 1.0);
    assert.equal(bad.enabled, true);
});

test('damageNumberService: npcDamaged emite APENAS para atacante (e opcionalmente proximos <= 2500cm)', () => {
    const events = createMockEvents();
    const attacker = createMockPlayer(1, { x: 100, y: 0, z: 0 });
    const nearby = createMockPlayer(2, { x: 2000, y: 0, z: 0 });
    const far = createMockPlayer(3, { x: 4000, y: 0, z: 0 });
    const npcPos = { x: 500, y: 0, z: 100 };

    const service = createDamageNumberService({
        events,
        resolveNpcPos: (id) => (String(id) === '99' ? npcPos : null),
        listPlayers: () => [attacker, nearby, far],
        resolvePlayer: (id) => [attacker, nearby, far].find((p) => String(p.id) === String(id)) || null,
        now: () => 1000,
    });

    service.attachEvents();
    service.attachEvents();
    assert.equal(events.listenerCount('npcDamaged'), 1);
    assert.equal(events.listenerCount('playerDamaged'), 1);

    events.emit('npcDamaged', 99, 1, 28, null);

    assert.equal(attacker.emitted.length, 1);
    assert.equal(nearby.emitted.length, 0);
    assert.equal(far.emitted.length, 0);

    const msg = attacker.emitted[0];
    assert.equal(msg.eventName, EVENT_DAMAGE_NUMBER);
    assert.equal(typeof msg.raw, 'string');
    assert.equal(msg.data.kind, 'dealt');
    assert.equal(msg.data.incoming, false);
    assert.equal(msg.data.targetType, 'npc');
    assert.equal(msg.data.targetId, 99);
    assert.equal(msg.data.amount, 28);
    assert.equal(msg.data.crit, false);
    assert.deepEqual(msg.data.pos, npcPos);
    assert.equal(msg.data.ts, 1000);
    assert.ok(msg.data.id);

    service.stop();
    assert.equal(events.listenerCount('npcDamaged'), 0);
    assert.equal(events.listenerCount('playerDamaged'), 0);

    // Com emitNearbyDealt: true, jogador a <= 2500cm recebe, jogador a > 2500cm nao
    const events2 = createMockEvents();
    attacker.emitted.length = 0;
    nearby.emitted.length = 0;
    far.emitted.length = 0;
    const serviceNearby = createDamageNumberService({
        events: events2,
        resolveNpcPos: () => npcPos,
        listPlayers: () => [attacker, nearby, far],
        emitNearbyDealt: true,
        now: () => 2000,
    });
    serviceNearby.attachEvents();
    events2.emit('npcDamaged', 99, attacker, 20, null);
    assert.equal(attacker.emitted.length, 1);
    assert.equal(nearby.emitted.length, 1);
    assert.equal(far.emitted.length, 0);
    serviceNearby.detach();
    assert.equal(events2.listenerCount('npcDamaged'), 0);
});

test('damageNumberService: playerDamaged segue assinatura REAL (victim, amount, npcId, enemyId) e nunca emite dealt fantasma', () => {
    const events = createMockEvents();
    const victim = createMockPlayer(10, { x: 200, y: 300, z: 50 });
    const bystander = createMockPlayer(30, { x: 210, y: 300, z: 50 });

    const service = createDamageNumberService({
        events,
        listPlayers: () => [victim, bystander],
        resolvePlayerMaxHp: (id) => (String(id) === '10' ? 100 : null),
        now: () => 5000,
    });
    service.attachEvents();

    // Assinatura real do ArcaneMPServer.exe: (player, amount, npcId, enemyId)
    events.emit('playerDamaged', victim, 18, 4294967308, 'Spider_Venomous');
    assert.equal(victim.emitted.length, 1);
    const data = victim.emitted[0].data;
    assert.equal(data.kind, 'incoming');
    assert.equal(data.incoming, true);
    assert.equal(data.targetType, 'player');
    assert.equal(data.targetId, 10);
    assert.equal(data.amount, 18);
    assert.equal(data.crit, false);
    assert.equal(data.maxHp, 100);
    assert.equal(data.sourceType, 'npc');
    assert.equal(data.sourceId, 4294967308);
    assert.equal(data.enemyId, 'Spider_Venomous');
    assert.deepEqual(data.pos, { x: 200, y: 300, z: 50 });
    assert.equal(bystander.emitted.length, 0);

    // Origem desconhecida (npcId nulo) e ID numerico de vitima
    events.emit('playerDamaged', 10, 22, null, null);
    assert.equal(victim.emitted.length, 2);
    assert.equal(victim.emitted[1].data.kind, 'incoming');
    assert.equal(victim.emitted[1].data.amount, 22);
    assert.equal(victim.emitted[1].data.crit, true); // 22/100 >= 0.20
    assert.equal(victim.emitted[1].data.sourceType, 'unknown');
    assert.equal(victim.emitted[1].data.sourceId, null);
    assert.equal(victim.emitted[1].data.enemyId, null);

    service.stop();
});

test('damageNumberService: guarda anti-ID e anti-lixo descarta 4294967308, invalidos e teto absurdo com warning throttled', () => {
    let clock = 1000;
    const warnings = [];
    const events = createMockEvents();
    const victim = createMockPlayer(10);
    const attacker = createMockPlayer(1);

    const service = createDamageNumberService({
        events,
        listPlayers: () => [victim, attacker],
        resolveNpcMaxHp: (id) => (String(id) === '9' ? 8000 : 300),
        resolvePlayerMaxHp: () => 100,
        logger: { warn: (msg) => warnings.push(msg) },
        now: () => clock,
    });
    service.attachEvents();

    // Se algum evento mandar npcId 4294967308 como amount -> descartado
    const r1 = service.handlePlayerDamaged(victim, 4294967308, 4294967308, 'Spider_Venomous');
    assert.equal(r1.emitted, 0);
    assert.equal(r1.reason, 'amount_matches_id');

    // Repeticao imediata do mesmo tipo deve respeitar throttle de log
    const r2 = service.handlePlayerDamaged(victim, 4294967308, 4294967308, 'Spider_Venomous');
    assert.equal(r2.emitted, 0);
    assert.equal(warnings.length, 1);

    // Invalidos
    assert.equal(service.handlePlayerDamaged(victim, NaN, 5, 'Spider').reason, 'invalid_amount');
    assert.equal(service.handlePlayerDamaged(victim, -10, 5, 'Spider').reason, 'invalid_amount');
    assert.equal(service.handleNpcDamaged(4294967309, attacker, 0, null).reason, 'invalid_amount');
    assert.equal(service.handleNpcDamaged(4294967309, attacker, Infinity, null).reason, 'invalid_amount');

    // Acima do teto max(maxHp * 2, 10000)
    assert.equal(service.handleNpcDamaged(5, attacker, 10001, null).reason, 'amount_exceeds_ceiling'); // 300 HP -> cap 10000
    assert.equal(service.handleNpcDamaged(9, attacker, 16000, null).emitted, 1); // 8000 HP -> cap 16000 (permitido)
    assert.equal(service.handleNpcDamaged(9, attacker, 16001, null).reason, 'amount_exceeds_ceiling');

    assert.equal(victim.emitted.length, 0);
    assert.equal(attacker.emitted.length, 1);
    assert.equal(service.getStats().droppedAnomalies, 8);

    // Valores reais exatos preservados sem distorcao
    for (const realDmg of [3, 6, 20, 23, 30]) {
        service.handleNpcDamaged(5, attacker, realDmg, null);
    }
    assert.deepEqual(
        attacker.emitted.slice(1).map((e) => e.data.amount),
        [3, 6, 20, 23, 30],
    );

    service.stop();
});

test('damageNumberService: dedupe de frame (40ms) evita duplicatas sem engolir multi-hits distintos', () => {
    let clock = 2000;
    const events = createMockEvents();
    const attacker = createMockPlayer(1);

    const service = createDamageNumberService({
        events,
        listPlayers: () => [attacker],
        dedupeWindowMs: 40,
        now: () => clock,
    });
    service.attachEvents();

    // Mesmo hit repetido dentro de 40ms
    assert.equal(service.handleNpcDamaged(50, attacker, 20, null).emitted, 1);
    clock += 20;
    const dup = service.handleNpcDamaged(50, attacker, 20, null);
    assert.equal(dup.emitted, 0);
    assert.equal(dup.reason, 'duplicate');
    assert.equal(service.getStats().droppedDuplicates, 1);

    // Multi-hit diferente no mesmo ms passa normalmente (20 e 23 / 3 e 30)
    assert.equal(service.handleNpcDamaged(50, attacker, 23, null).emitted, 1);
    assert.equal(service.handleNpcDamaged(50, attacker, 3, null).emitted, 1);
    assert.equal(service.handleNpcDamaged(50, attacker, 30, null).emitted, 1);

    // Apos 40ms, mesmo valor volta a passar
    clock += 41;
    assert.equal(service.handleNpcDamaged(50, attacker, 20, null).emitted, 1);

    assert.deepEqual(
        attacker.emitted.map((e) => e.data.amount),
        [20, 23, 3, 30, 20],
    );

    service.stop();
});

test('damageNumberService: critico proporcional ao maxHp real (300, 850, 3200, fallback e meta.crit explicito)', () => {
    const events = createMockEvents();
    const attacker = createMockPlayer(1);
    const victim = createMockPlayer(2);
    const maxHpByNpc = { 300: 300, 850: 850, 3200: 3200 };

    const service = createDamageNumberService({
        events,
        listPlayers: () => [attacker, victim],
        resolveNpcMaxHp: (id) => maxHpByNpc[Number(id)] ?? null,
        resolvePlayerMaxHp: (id) => (Number(id) === 2 ? 100 : null),
        now: () => 100,
    });
    service.attachEvents();

    // NPC 300 HP (ratio 0.18 -> >= 54)
    events.emit('npcDamaged', 300, 1, 53, null);
    events.emit('npcDamaged', 300, 1, 54, null);
    // NPC 850 HP (ratio 0.18 -> >= 153)
    events.emit('npcDamaged', 850, 1, 152, null);
    events.emit('npcDamaged', 850, 1, 153, null);
    // NPC 3200 HP (ratio 0.18 -> >= 576)
    events.emit('npcDamaged', 3200, 1, 575, null);
    events.emit('npcDamaged', 3200, 1, 576, null);
    // NPC sem maxHp -> fallback 55
    events.emit('npcDamaged', 999, 1, 54, null);
    events.emit('npcDamaged', 999, 1, 55, null);
    // Meta explicita vence proporcao e fallback
    events.emit('npcDamaged', 300, 1, 12, { crit: true });
    events.emit('npcDamaged', 300, 1, 90, { crit: false });

    assert.deepEqual(
        attacker.emitted.map((e) => e.data.crit),
        [false, true, false, true, false, true, false, true, true, false],
    );

    // Player com maxHp 100 (ratio 0.20 -> >= 20)
    events.emit('playerDamaged', victim, 19, 300, 'Spider_Venomous');
    events.emit('playerDamaged', victim, 20, 300, 'Spider_Venomous');
    // Player sem maxHp -> fallback 25
    const noHpVictim = createMockPlayer(99);
    events.emit('playerDamaged', noHpVictim, 24, 300, 'Spider_Venomous');
    events.emit('playerDamaged', noHpVictim, 25, 300, 'Spider_Venomous');

    assert.deepEqual(victim.emitted.map((e) => e.data.crit), [false, true]);
    assert.deepEqual(noHpVictim.emitted.map((e) => e.data.crit), [false, true]);

    service.stop();
});

test('damageNumberService: rate cap anti-spam limita a <= 20 eventos/seg por jogador', () => {
    let clock = 10_000;
    const events = createMockEvents();
    const attacker = createMockPlayer(7);
    const service = createDamageNumberService({
        events,
        listPlayers: () => [attacker],
        maxEventsPerSecond: 20,
        now: () => clock,
    });
    service.attachEvents();

    for (let i = 0; i < 40; i += 1) {
        events.emit('npcDamaged', 5, 7, 10 + i, null);
    }

    assert.equal(attacker.emitted.length, 20);
    assert.equal(service.getStats().droppedCount, 20);

    clock += 1001;
    events.emit('npcDamaged', 5, 7, 30, null);
    assert.equal(attacker.emitted.length, 21);

    service.stop();
});

test('damage-number-bridge: projeta pos+140, fallback center incoming, cap 24, TTL 1100ms e zero idle timer', () => {
    let clock = 0;
    const events = createMockEvents();
    const timers = createFakeTimerHarness();
    const hudEmits = [];
    const projectedInputs = [];

    const bridge = createDamageNumberBridge({
        events,
        camera: {
            worldToScreen(pos) {
                projectedInputs.push({ ...pos });
                return { x: 0.62, y: 0.34, visible: true };
            },
        },
        emitToHud(name, payload) {
            hudEmits.push({ name, payload });
        },
        now: () => clock,
        setIntervalFn: timers.setIntervalFn,
        clearIntervalFn: timers.clearIntervalFn,
    });

    bridge.start();
    assert.equal(bridge.isTimerActive(), false);
    assert.equal(timers.activeCount(), 0);

    // Dealt com pos -> projeta z + 140 e liga timer
    events.emit('viccs:ui:hud:damageNumber', JSON.stringify({
        id: 'd1',
        kind: 'dealt',
        targetType: 'npc',
        targetId: 5,
        amount: 48,
        crit: true,
        pos: { x: 10, y: 20, z: 100 },
        ts: clock,
    }));

    assert.equal(bridge.isTimerActive(), true);
    assert.equal(timers.activeCount(), 1);
    assert.deepEqual(projectedInputs[0], { x: 10, y: 20, z: 240 });
    const last = hudEmits[hudEmits.length - 1];
    assert.equal(last.name, 'viccs:hud:damageNumbers');
    assert.equal(last.payload.items.length, 1);
    assert.equal(last.payload.items[0].screenX, 0.62);
    assert.equal(last.payload.items[0].screenY, 0.34);

    // Incoming sem pos -> fallback center screen visivel
    events.emit('viccs:ui:hud:damageNumber', JSON.stringify({
        id: 'd2',
        kind: 'incoming',
        targetType: 'player',
        targetId: 1,
        amount: 19,
        crit: false,
        pos: null,
        ts: clock,
    }));
    const lastIncoming = hudEmits[hudEmits.length - 1].payload.items.find((i) => i.id === 'd2');
    assert.ok(lastIncoming);
    assert.equal(lastIncoming.visible, true);
    assert.equal(lastIncoming.fallbackCenter, true);

    // Cap 24 entradas
    for (let i = 0; i < 30; i += 1) {
        bridge.handleDamageNumber({ id: `cap_${i}`, kind: 'dealt', amount: 10 + i, pos: { x: 1, y: 2, z: 3 } });
    }
    assert.equal(bridge.getStats().activeCount, 24);

    // Apos TTL (1100ms), limpa itens e desliga timer (zero idle CPU)
    clock += 1101;
    timers.fireAll();
    assert.equal(bridge.isTimerActive(), false);
    assert.equal(timers.activeCount(), 0);
    assert.equal(hudEmits[hudEmits.length - 1].payload.items.length, 0);

    // Prefs enabled: false impede novos itens e mantem timer desligado
    events.emit('viccs:ui:damageNumbers:prefs', JSON.stringify({ enabled: false, size: 1.4 }));
    assert.equal(bridge.getPrefs().enabled, false);
    assert.equal(bridge.getPrefs().size, 1.4);
    const rejected = bridge.handleDamageNumber({ id: 'x1', kind: 'dealt', amount: 50, pos: { x: 0, y: 0, z: 0 } });
    assert.equal(rejected.accepted, false);
    assert.equal(bridge.isTimerActive(), false);

    // Reabilita, mas esconde incoming
    events.emit('viccs:ui:damageNumbers:prefs', JSON.stringify({ enabled: true, showIncoming: false }));
    const rejectedInc = bridge.handleDamageNumber({ id: 'x2', kind: 'incoming', amount: 12 });
    assert.equal(rejectedInc.accepted, false);

    bridge.stop();
    assert.equal(events.listenerCount('viccs:ui:hud:damageNumber'), 0);
    assert.equal(events.listenerCount('viccs:ui:damageNumbers:prefs'), 0);
});

test('damage-numbers HUD: pool fixo de exatamente 24 nos, zero alocacao no loop e respeito as prefs', () => {
    const dom = createFakeDomEnvironment();
    try {
        assert.equal(POOL_SIZE, 24);
        const ctrl = createDamageNumbersController();
        assert.equal(ctrl.init(dom.container), true);

        const layer = dom.container.children[0];
        assert.equal(layer.className, 'hud-damage-numbers-layer');
        assert.equal(layer.children.length, 24);
        assert.ok(layer.children.every((n) => n.className.includes('viccs-dmg-node')));

        const afterInit = { ...dom.counters };

        // Envia 40 itens -> capped em 24 nos sem criar/remover nenhum no DOM
        const items = [];
        for (let i = 0; i < 40; i += 1) {
            items.push({
                id: `i_${i}`,
                kind: i % 3 === 0 ? 'incoming' : 'dealt',
                amount: 10 + i,
                crit: i === 1,
                screenX: 0.5,
                screenY: 0.5,
                normalized: true,
                progress: 0.25,
            });
        }
        const res = ctrl.update(items, {
            prefs: {
                enabled: true,
                size: 1.5,
                color: '#F5D276',
                critColor: '#FF5A5F',
                incomingColor: '#E06C75',
                showIncoming: true,
            },
            viewport: { width: 1280, height: 720 },
        });
        assert.equal(res.activeCount, 24);
        assert.equal(res.poolSize, 24);
        assert.equal(dom.counters.created, afterInit.created);
        assert.equal(dom.counters.appended, afterInit.appended);
        assert.equal(dom.counters.removed, afterInit.removed);

        const nodes = ctrl.getNodes();
        assert.equal(nodes[0].className, 'viccs-dmg-node is-incoming');
        assert.equal(nodes[0].textContent, '-10');
        assert.equal(nodes[0].style.color, '#E06C75');

        assert.equal(nodes[1].className, 'viccs-dmg-node is-dealt is-crit');
        assert.equal(nodes[1].textContent, '11');
        assert.equal(nodes[1].style.color, '#FF5A5F');
        assert.ok(nodes[1].style.textShadow.includes('rgba(255, 90, 95'));
        assert.ok(nodes[1].style.transform.includes('scale('));

        // Oculta incoming
        const resNoInc = ctrl.update(items.slice(0, 4), { prefs: { showIncoming: false } });
        assert.equal(resNoInc.activeCount, 2);

        // Desabilita tudo
        const resOff = ctrl.update(items.slice(0, 4), { prefs: { enabled: false } });
        assert.equal(resOff.activeCount, 0);
        assert.ok(nodes.every((n) => n.className === 'viccs-dmg-node is-hidden'));

        ctrl.destroy();
    } finally {
        dom.restore();
    }
});

test('damage-number-bridge: anti-overlap separa hits simultaneos (20 e 23) no mesmo alvo e no HUD', () => {
    let clock = 1000;
    const events = createMockEvents();
    const timers = createFakeTimerHarness();
    const hudEmits = [];

    const bridge = createDamageNumberBridge({
        events,
        camera: {
            worldToScreen() {
                return { x: 0.5, y: 0.5, visible: true };
            },
        },
        emitToHud(name, payload) {
            hudEmits.push({ name, payload });
        },
        now: () => clock,
        setIntervalFn: timers.setIntervalFn,
        clearIntervalFn: timers.clearIntervalFn,
    });
    bridge.start();

    bridge.handleDamageNumber({ id: 'h1', kind: 'dealt', targetType: 'npc', targetId: 77, amount: 20, pos: { x: 10, y: 20, z: 100 } });
    clock += 50;
    bridge.handleDamageNumber({ id: 'h2', kind: 'dealt', targetType: 'npc', targetId: 77, amount: 23, pos: { x: 10, y: 20, z: 100 } });

    const items = hudEmits[hudEmits.length - 1].payload.items;
    assert.equal(items.length, 2);
    const [a, b] = items;
    assert.notEqual(a.stackSlot, b.stackSlot);
    assert.ok(
        Math.hypot(a.stackOffsetX - b.stackOffsetX, a.stackOffsetY - b.stackOffsetY) >= 40,
        `offsets proximos demais: (${a.stackOffsetX},${a.stackOffsetY}) vs (${b.stackOffsetX},${b.stackOffsetY})`,
    );

    // Verifica separacao ja no frame 0 no HUD controller
    const dom = createFakeDomEnvironment();
    try {
        const ctrl = createDamageNumbersController();
        ctrl.init(dom.container);
        ctrl.update(items.map((it) => ({ ...it, progress: 0 })), { viewport: { width: 1360, height: 768 } });
        const nodes = ctrl.getNodes();
        const parseXY = (tr) => {
            const m = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(tr);
            return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
        };
        const p1 = parseXY(nodes[0].style.transform);
        const p2 = parseXY(nodes[1].style.transform);
        assert.ok(p1 && p2);
        assert.ok(Math.hypot(p1.x - p2.x, p1.y - p2.y) >= 40, `posicoes HUD proximas demais: ${JSON.stringify(p1)} vs ${JSON.stringify(p2)}`);
        ctrl.destroy();
    } finally {
        dom.restore();
    }

    bridge.stop();
});

test('manifestos: damageNumbers exportado em viccs-core e hmp-loot 0.13.0 declarado em viccs-ui', () => {
    const corePkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../resources/viccs-core/package.json'), 'utf8'));
    const uiPkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../resources/viccs-ui/package.json'), 'utf8'));

    assert.ok(Array.isArray(corePkg.mafiahub?.exports));
    assert.ok(corePkg.mafiahub.exports.includes('damageNumbers'));
    assert.ok(corePkg.mafiahub.exports.includes('calendar'));
    assert.equal(corePkg.mafiahub.exports.length, 19);

    assert.ok(Array.isArray(uiPkg.mafiahub?.resourceDependencies));
    const hmpLootDep = uiPkg.mafiahub.resourceDependencies.find((d) => d && d.name === 'hmp-loot');
    assert.deepEqual(hmpLootDep, { name: 'hmp-loot', version: '0.13.0' });
});

test('hygiene: zero backdrop-filter e zero emojis em todos os arquivos criados', () => {
    const files = [
        path.resolve(__dirname, '../resources/viccs-core/server/damageNumberService.js'),
        path.resolve(__dirname, '../resources/viccs-ui/client/damage-number-bridge.js'),
        path.resolve(__dirname, '../resources/viccs-ui/ui/hud/damage-numbers.js'),
        path.resolve(__dirname, '../resources/viccs-ui/ui/hud/damage-numbers.css'),
    ];
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        assert.equal(/backdrop-filter/i.test(content), false, `backdrop-filter encontrado em ${path.basename(file)}`);
        assert.equal(emojiRe.test(content), false, `emoji encontrado em ${path.basename(file)}`);
    }
});
