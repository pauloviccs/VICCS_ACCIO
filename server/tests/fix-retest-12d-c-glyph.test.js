// ═══════════════════════════════════════════════════════════════
// Retest 12D — Frente C: Glifo de mob em todos os atacáveis
// (mobHealthState, npcDied, resolveNpcHealth, mob-state-glyph,
//  bridge cosmética OnActorDamaged + benchmark 1.000 updates)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');

const {
    createMobHealthStateTracker,
    MOB_STATES,
} = require('../resources/viccs-core/server/mobHealthState');
const {
    createMobStateGlyphController,
    resolveDistanceMeters,
} = require('../resources/viccs-ui/ui/hud/mob-state-glyph');
const {
    createMobGlyphBridge,
} = require('../resources/viccs-ui/client/mob-glyph-bridge');

function createMockEvents() {
    const listeners = new Map();
    const emitted = [];
    const serverEmits = [];
    return {
        emitted,
        serverEmits,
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
            emitted.push({ name, args });
            const set = listeners.get(name);
            if (!set) return;
            for (const fn of [...set]) fn(...args);
        },
        emitServer(name, ...args) {
            serverEmits.push({ name, args });
        },
    };
}

function createFakeDomEnvironment() {
    function createEl(tag) {
        const el = {
            tagName: tag.toUpperCase(),
            className: '',
            dataset: {},
            style: {},
            children: [],
            parentNode: null,
            attributes: {},
            setAttribute(k, v) { this.attributes[k] = String(v); },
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

test('mobHealthState: npcDied transiciona imediatamente para dead, remove de records e stop() desanexa npcDamaged+npcDied', () => {
    const events = createMockEvents();
    const transitions = [];
    let pos = { x: 100, y: 200, z: 300 };

    const tracker = createMobHealthStateTracker({
        events,
        resolveNpcPos: (id) => (id === 'mob-die' ? { ...pos } : null),
        onTransition: (t) => transitions.push(t),
    });

    tracker.attachEvents(events);
    tracker.attachEvents(events);
    assert.equal(events.listenerCount('npcDamaged'), 1);
    assert.equal(events.listenerCount('npcDied'), 1);

    tracker.registerNpc('mob-die', { hp: 30, maxHp: 100, pos });
    assert.equal(tracker.getState('mob-die'), MOB_STATES.WOUNDED);
    assert.equal(tracker.getVisibleGlyphs().length, 1);

    pos = { x: 150, y: 250, z: 310 };
    events.emit('npcDied', 'mob-die', { id: 42 }, null);

    // Transição imediata para dead com pos viva + remoção imediata de records
    assert.equal(transitions.length, 1);
    assert.equal(transitions[0].prevState, MOB_STATES.WOUNDED);
    assert.equal(transitions[0].state, MOB_STATES.DEAD);
    assert.equal(transitions[0].attackerId, 42);
    assert.deepEqual(transitions[0].pos, { x: 150, y: 250, z: 310 });
    assert.equal(tracker.getEntry('mob-die'), null);
    assert.equal(tracker.size(), 0);
    assert.equal(tracker.getVisibleGlyphs().length, 0);

    // npcDied duplicado ou desconhecido não polui records
    events.emit('npcDied', 'mob-die', 42, null);
    events.emit('npcDied', 'mob-unknown', 42, null);
    assert.equal(tracker.size(), 0);

    tracker.startPruneTimer(5000);
    tracker.stop();
    assert.equal(events.listenerCount('npcDamaged'), 0);
    assert.equal(events.listenerCount('npcDied'), 0);
    assert.doesNotThrow(() => tracker.stop());
});

test('mobHealthState: resolveNpcHealth/resolveNpcMaxHp (mock new NPC(id)) cobrem unattributed HP loss e syncActiveMobs()', () => {
    const events = createMockEvents();
    const transitions = [];
    const worldNpcs = new Map([
        ['701', { id: 701, hp: 500, maxHp: 500, pos: { x: 10, y: 20, z: 30 } }],
        ['702', { id: 702, hp: 200, maxHp: 200, pos: { x: 50, y: 60, z: 70 } }],
    ]);

    // Mock estilo `new NPC(id)`
    class MockNPC {
        constructor(id) {
            this.data = worldNpcs.get(String(id)) || null;
        }
        getHealth() { return this.data ? this.data.hp : null; }
        getMaxHealth() { return this.data ? this.data.maxHp : null; }
        getPosition() { return this.data ? { ...this.data.pos } : null; }
    }

    const tracker = createMobHealthStateTracker({
        events,
        resolveNpcPos: (id) => new MockNPC(id).getPosition(),
        resolveNpcMaxHp: (id) => new MockNPC(id).getMaxHealth(),
        resolveNpcHealth: (id) => {
            const npc = new MockNPC(id);
            const hp = npc.getHealth();
            const maxHp = npc.getMaxHealth();
            return hp === null ? null : { hp, maxHp };
        },
        onTransition: (t) => transitions.push(t),
    });
    tracker.attachEvents(events);

    // 701 sofreu perda não atribuída (500 -> 150) e depois recebeu hit de 10 (150 -> 140 = 28% -> wounded)
    worldNpcs.get('701').hp = 140;
    events.emit('npcDamaged', '701', 9, 10, null);
    assert.equal(tracker.getEntry('701').maxHp, 500);
    assert.equal(tracker.getEntry('701').hp, 140);
    assert.equal(tracker.getState('701'), MOB_STATES.WOUNDED);
    assert.equal(transitions.at(-1).state, MOB_STATES.WOUNDED);

    // 702 registrado normal, sofre unattributed HP loss até 20/200 (10% -> critical) sem novo npcDamaged
    tracker.registerNpc('702', { hp: 200, maxHp: 200 });
    worldNpcs.get('702').hp = 20;
    worldNpcs.get('702').pos = { x: 55, y: 65, z: 75 };
    const sync1 = tracker.syncActiveMobs();
    assert.equal(sync1.synced, 2);
    assert.equal(sync1.transitioned, 1);
    assert.equal(tracker.getState('702'), MOB_STATES.CRITICAL);
    assert.deepEqual(tracker.getVisibleGlyphs().find((g) => g.npcId === '702').pos, { x: 55, y: 65, z: 75 });

    // 702 morre sem evento npcDied (backstop): HP real cai para 0
    worldNpcs.get('702').hp = 0;
    const sync2 = tracker.syncActiveMobs();
    assert.equal(sync2.removed, 1);
    assert.equal(tracker.getEntry('702'), null);
    assert.equal(tracker.getVisibleGlyphs().length, 1);

    tracker.stop();
});

test('mob-state-glyph: pos=null retorna Infinity, respeita visible=false e benchmark 1.000 updates com 30 mobs', () => {
    assert.equal(resolveDistanceMeters({ npcId: 'no-pos', state: 'wounded', pos: null }), Infinity);
    assert.equal(resolveDistanceMeters({}), Infinity);

    let projectorCalls = 0;
    const cam = {
        position: { x: 0, y: 0, z: 100 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
        fov: 90,
    };
    const fakeDom = createFakeDomEnvironment();
    try {
        const ctrl = createMobStateGlyphController({
            poolSize: 12,
            maxDistanceMeters: 25,
            projector: () => {
                projectorCalls += 1;
                return { x: 500, y: 300, visible: true };
            },
        });
        assert.equal(ctrl.init(fakeDom.container), true);

        const resHidden = ctrl.update([
            { npcId: 'no-pos', state: 'wounded', pos: null },
            { npcId: 'offscreen', state: 'critical', pos: { x: 800, y: 0, z: 100 }, visible: false },
            { npcId: 'too-far', state: 'critical', pos: { x: 3000, y: 0, z: 100 } },
        ], { camera: cam, force: true });
        assert.equal(resHidden.activeCount, 0);
        assert.equal(projectorCalls, 0, 'Não deve re-projetar entradas com visible=false ou pos=null');

        // Pool fixo 12 + teto 25m + benchmark 1.000 updates com 30 mobs
        const crowd = [];
        for (let i = 0; i < 30; i += 1) {
            crowd.push({
                npcId: `m-${i}`,
                state: i % 5 === 0 ? 'critical' : 'wounded',
                pos: { x: 400 + (i * 110), y: ((i % 7) - 3) * 120, z: 100 },
                screenX: 0.2 + (i % 6) * 0.1,
                screenY: 0.25 + (i % 4) * 0.12,
                normalized: true,
                visible: true,
                distanceMeters: 4 + (i % 24),
            });
        }

        const samples = [];
        for (let u = 0; u < 1000; u += 1) {
            const t0 = performance.now();
            const r = ctrl.update(crowd, { camera: cam, viewport: { width: 1920, height: 1080 }, force: true });
            samples.push(performance.now() - t0);
            assert.equal(r.activeCount, 12);
        }

        samples.sort((a, b) => a - b);
        const avgMs = samples.reduce((s, v) => s + v, 0) / samples.length;
        const p99Ms = samples[Math.floor(samples.length * 0.99)];
        const stats = ctrl.getStats();
        assert.equal(stats.poolSize, 12);
        assert.equal(stats.activeCount, 12);
        assert.equal(stats.updates, 1001);
        assert.ok(avgMs < 5, `Média de frame acima do esperado: ${avgMs.toFixed(4)}ms`);
        console.log(`[bench] mob-state-glyph 1000x30 mobs -> avg=${avgMs.toFixed(4)}ms p99=${p99Ms.toFixed(4)}ms max=${stats.maxFrameMs.toFixed(4)}ms active=${stats.activeCount}/${stats.poolSize}`);

        ctrl.destroy();
    } finally {
        fakeDom.restore();
    }
});

test('mob-glyph-bridge: worldToScreen null -> visible=false, OnActorDamaged cosmético sem emitServer, TTL 20s, cap 32 e stop() limpo', () => {
    const events = createMockEvents();
    const hudEmits = [];
    let clock = 100_000;
    let timerCounter = 1;
    const activeTimers = new Map();

    const actorPositions = new Map([
        [9001, { x: 1000, y: 0, z: 100 }],
        [9002, { x: -500, y: 0, z: 100 }], // atrás da câmera
    ]);
    for (let i = 1; i <= 40; i += 1) {
        actorPositions.set(8000 + i, { x: 600 + i * 10, y: 0, z: 100 });
    }

    const bridge = createMobGlyphBridge({
        events,
        camera: {
            capture: () => ({ position: { x: 0, y: 0, z: 100 }, rotation: { pitch: 0, yaw: 0, roll: 0 }, fov: 90 }),
            worldToScreen: (pos) => (pos.x < 0 ? null : { x: 0.5, y: 0.45 }),
        },
        localPlayer: { getPosition: () => ({ x: 0, y: 0, z: 100 }) },
        emitToHud: (name, payload) => hudEmits.push({ name, payload }),
        resolveActorPos: (id) => actorPositions.get(id) || null,
        now: () => clock,
        setIntervalFn: (fn, ms) => {
            const id = timerCounter++;
            activeTimers.set(id, { fn, ms });
            return id;
        },
        clearIntervalFn: (id) => {
            activeTimers.delete(id);
        },
        cosmeticTtlMs: 20_000,
        cosmeticMaxEntries: 32,
        cosmeticDefaultMaxHp: 150,
    });

    bridge.start();
    assert.equal(events.listenerCount('viccs:ui:hud:mobGlyphs'), 1);
    assert.equal(events.listenerCount('OnActorDamaged'), 1);
    assert.equal(bridge.isTimerActive(), false);

    // 1. Server-spawned: pos atrás da câmera (worldToScreen === null) -> visible: false
    events.emit('viccs:ui:hud:mobGlyphs', JSON.stringify({
        entries: [
            { npcId: '500', state: 'wounded', pos: { x: 1000, y: 0, z: 100 } },
            { npcId: '9002', state: 'critical', pos: { x: -500, y: 0, z: 100 } },
        ],
    }));
    assert.equal(bridge.isTimerActive(), true);
    assert.equal([...activeTimers.values()][0].ms, 50);
    const lastServerEmit = hudEmits.at(-1).payload.entries;
    const front = lastServerEmit.find((e) => e.npcId === '500');
    const back = lastServerEmit.find((e) => e.npcId === '9002');
    assert.equal(front.visible, true);
    assert.equal(front.normalized, true);
    assert.equal(front.distanceMeters, 10);
    assert.equal(back.visible, false);
    assert.equal(back.screenX, undefined);

    // 2. OnActorDamaged cosmético ignora local player, dano inválido e server-authoritative
    assert.equal(bridge.handleActorDamaged(120, 'Enemy', 9001, true).reason, 'local_player');
    assert.equal(bridge.handleActorDamaged(0, 'Enemy', 9001, false).reason, 'invalid_damage');
    assert.equal(bridge.handleActorDamaged(120, 'Enemy', 500, false).reason, 'server_authoritative');
    assert.equal(bridge.handleActorDamaged(120, 'Wild_Unknown', 77777, false).reason, 'no_real_position');

    // 3. Mob selvagem com posição real -> entra como cosmético quando wounded/critical
    events.emit('OnActorDamaged', 110, 'Goblin_Wild', 9001, false, 'Student', true);
    // 150 - 110 = 40 (26.6% < 35%) -> wounded
    const wildWounded = hudEmits.at(-1).payload.entries.find((e) => e.npcId === '9001');
    assert.ok(wildWounded);
    assert.equal(wildWounded.state, 'wounded');
    assert.equal(wildWounded.source, 'client_cosmetic');

    // Hit extra -> 150 - 135 = 15 (10% < 15%) -> critical
    events.emit('OnActorDamaged', 25, 'Goblin_Wild', 9001, false, 'Student', true);
    const wildCritical = hudEmits.at(-1).payload.entries.find((e) => e.npcId === '9001');
    assert.equal(wildCritical.state, 'critical');

    // Cap 32 entradas cosméticas
    for (let i = 1; i <= 40; i += 1) {
        events.emit('OnActorDamaged', 120, 'Spider_Wild', 8000 + i, false, 'Student', true);
    }
    assert.equal(bridge.getStats().cosmeticCount, 32);

    // Zero emissão para servidor!
    assert.equal(events.serverEmits.length, 0);

    // Limpa server entries e avança TTL 20s -> timer desliga automaticamente
    events.emit('viccs:ui:hud:mobGlyphs', JSON.stringify({ entries: [] }));
    assert.equal(bridge.isTimerActive(), true); // ainda há cosméticos
    clock += 20_001;
    bridge.projectAndEmit(false);
    assert.equal(bridge.isTimerActive(), false);
    assert.equal(hudEmits.at(-1).payload.entries.length, 0);

    // stop() limpo e idempotente
    events.emit('viccs:ui:hud:mobGlyphs', JSON.stringify({ entries: [{ npcId: '501', state: 'wounded', pos: { x: 500, y: 0, z: 100 } }] }));
    assert.equal(bridge.isTimerActive(), true);
    bridge.stop();
    assert.equal(bridge.isTimerActive(), false);
    assert.equal(activeTimers.size, 0);
    assert.equal(events.listenerCount('viccs:ui:hud:mobGlyphs'), 0);
    assert.equal(events.listenerCount('OnActorDamaged'), 0);
    assert.doesNotThrow(() => bridge.stop());
});
