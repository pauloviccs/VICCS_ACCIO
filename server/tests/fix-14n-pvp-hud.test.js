// ═══════════════════════════════════════════════════════════════
// Wave 1.21.1.0.0.14n — Indicador de vida e dano flutuante em PvP
// IGUAL aos mobs (live player pos, Z+20 offset, isSelf oculto,
// refreshPlayerPositions periódico, dealt live pos + crit PvP)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    DEFAULT_PLAYER_Z_OFFSET_CM,
    defaultResolveActorPos,
    createMobGlyphBridge,
} = require('../resources/viccs-ui/client/mob-glyph-bridge');
const {
    createMobHealthStateTracker,
    MOB_STATES,
} = require('../resources/viccs-core/server/mobHealthState');
const {
    EVENT_DAMAGE_NUMBER,
    createDamageNumberService,
} = require('../resources/viccs-core/server/damageNumberService');

function createMockEvents() {
    const listeners = new Map();
    const emitted = [];
    return {
        emitted,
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

function createMockPlayer(id, getPosFn, maxHp = 100) {
    const emitted = [];
    return {
        id,
        connected: true,
        emitted,
        getId: () => id,
        getPosition: () => (typeof getPosFn === 'function' ? { ...getPosFn() } : { ...getPosFn }),
        getMaxHealth: () => maxHp,
        emit(eventName, payload) {
            emitted.push({ eventName, raw: payload, data: JSON.parse(payload) });
        },
    };
}

test('mob-glyph-bridge: resolve pos ao vivo de player:9 via PlayerManager.getById(9), acompanha movimento, aplica Z+20 e oculta isSelf', () => {
    const prevPlayerManager = globalThis.PlayerManager;
    const prevPlayers = globalThis.Players;
    const prevWorld = globalThis.World;
    const prevNpc = globalThis.NPC;

    try {
        delete globalThis.Players;
        delete globalThis.World;
        delete globalThis.NPC;

        let livePlayer9Pos = { x: 200, y: 100, z: 50 };
        globalThis.PlayerManager = {
            getById(id) {
                if (id === 9) {
                    return {
                        id: 9,
                        getPosition: () => ({ ...livePlayer9Pos }),
                    };
                }
                return null;
            },
            getAll() {
                return [
                    { id: 9, getPosition: () => ({ ...livePlayer9Pos }) },
                ];
            },
        };

        // Teste direto de defaultResolveActorPos
        assert.deepEqual(defaultResolveActorPos('player:9', null, 'player'), { x: 200, y: 100, z: 50 });
        assert.equal(defaultResolveActorPos('player:999', null, 'player'), null);

        const events = createMockEvents();
        const timers = createFakeTimerHarness();
        const hudEmits = [];
        const projectedPositions = [];

        const bridge = createMobGlyphBridge({
            events,
            camera: {
                capture: () => ({ position: { x: 0, y: 0, z: 50 }, rotation: { pitch: 0, yaw: 0, roll: 0 }, fov: 90 }),
                worldToScreen(pos) {
                    projectedPositions.push({ ...pos });
                    return { x: 0.5 + pos.y / 1000, y: 0.4 + pos.z / 1000, visible: true };
                },
            },
            localPlayer: {
                getId: () => 1,
                getPosition: () => ({ x: 0, y: 0, z: 50 }),
            },
            emitToHud: (name, payload) => hudEmits.push({ name, payload }),
            setIntervalFn: timers.setIntervalFn,
            clearIntervalFn: timers.clearIntervalFn,
        });

        bridge.start();
        assert.equal(DEFAULT_PLAYER_Z_OFFSET_CM, 20);

        // Envia player:9 (com pos stale), player:7 marcado isSelf: true, player:1 (id local), e mob 500
        events.emit('viccs:ui:hud:mobGlyphs', JSON.stringify({
            entries: [
                { npcId: 'player:9', targetType: 'player', targetId: '9', state: 'wounded', pos: { x: 10, y: 10, z: 10 } },
                { npcId: 'player:7', targetType: 'player', targetId: '7', state: 'critical', isSelf: true, pos: { x: 50, y: 0, z: 50 } },
                { npcId: 'player:1', targetType: 'player', targetId: '1', state: 'wounded', pos: { x: 0, y: 0, z: 50 } },
                { npcId: '500', targetType: 'npc', targetId: '500', state: 'wounded', pos: { x: 300, y: 0, z: 50 } },
            ],
        }));

        assert.equal(bridge.isTimerActive(), true);
        let emittedEntries = hudEmits.at(-1).payload.entries;
        assert.equal(emittedEntries.length, 2, 'Deve ocultar isSelf:true e o próprio localPlayer');

        const p9First = emittedEntries.find((e) => e.npcId === 'player:9');
        const mob500 = emittedEntries.find((e) => e.npcId === '500');
        assert.ok(p9First);
        assert.deepEqual(p9First.pos, { x: 200, y: 100, z: 70 }, 'Posição ao vivo de player:9 deve ter offset Z+20cm');
        assert.equal(p9First.visible, true);
        assert.deepEqual(mob500.pos, { x: 300, y: 0, z: 50 }, 'Mob não recebe offset extra de jogador');

        // Movimento em tempo real: player:9 se move e tick de 20Hz acompanha automaticamente
        livePlayer9Pos = { x: 500, y: 250, z: 80 };
        timers.fireAll();

        emittedEntries = hudEmits.at(-1).payload.entries;
        const p9Moved = emittedEntries.find((e) => e.npcId === 'player:9');
        assert.deepEqual(p9Moved.pos, { x: 500, y: 250, z: 100 });
        assert.deepEqual(projectedPositions.at(-2), { x: 500, y: 250, z: 100 });

        // Se só sobrar isSelf: true -> lista vazia e timer desliga
        events.emit('viccs:ui:hud:mobGlyphs', JSON.stringify({
            entries: [
                { npcId: 'player:9', targetType: 'player', targetId: '9', state: 'wounded', isSelf: true, pos: { x: 500, y: 250, z: 80 } },
            ],
        }));
        assert.equal(hudEmits.at(-1).payload.entries.length, 0);
        assert.equal(bridge.isTimerActive(), false);

        bridge.stop();
    } finally {
        if (prevPlayerManager === undefined) delete globalThis.PlayerManager; else globalThis.PlayerManager = prevPlayerManager;
        if (prevPlayers === undefined) delete globalThis.Players; else globalThis.Players = prevPlayers;
        if (prevWorld === undefined) delete globalThis.World; else globalThis.World = prevWorld;
        if (prevNpc === undefined) delete globalThis.NPC; else globalThis.NPC = prevNpc;
    }
});

test('mob-glyph-bridge: fallbacks Players.getById, World.getPlayerById, Players.getAll e entry.pos', () => {
    const prevPlayerManager = globalThis.PlayerManager;
    const prevPlayers = globalThis.Players;
    const prevWorld = globalThis.World;

    try {
        delete globalThis.PlayerManager;
        delete globalThis.World;

        // Fallback 1: Players.getById
        globalThis.Players = {
            getById: (id) => (id === 12 ? { getPosition: () => ({ x: 1, y: 2, z: 3 }) } : null),
        };
        assert.deepEqual(defaultResolveActorPos('player:12', null, 'player'), { x: 1, y: 2, z: 3 });

        // Fallback 2: World.getPlayerById
        delete globalThis.Players;
        globalThis.World = {
            getPlayerById: (id) => (id === 13 ? { position: { x: 4, y: 5, z: 6 } } : null),
        };
        assert.deepEqual(defaultResolveActorPos('player:13', null, 'player'), { x: 4, y: 5, z: 6 });

        // Fallback 3: Players.getAll
        delete globalThis.World;
        globalThis.Players = {
            getAll: () => [{ id: 14, position: { x: 7, y: 8, z: 9 } }],
        };
        assert.deepEqual(defaultResolveActorPos('player:14', null, 'player'), { x: 7, y: 8, z: 9 });

        // Fallback 4: sem API -> bridge usa entry.pos + Z+20
        delete globalThis.Players;
        const hudEmits = [];
        const bridge = createMobGlyphBridge({
            camera: { worldToScreen: (pos) => ({ x: 0.5, y: 0.5, visible: pos.z === 30 }) },
            emitToHud: (name, payload) => hudEmits.push({ name, payload }),
        });
        bridge.setServerEntries([
            { npcId: 'player:15', targetType: 'player', targetId: '15', state: 'wounded', pos: { x: 10, y: 20, z: 10 } },
        ]);
        assert.deepEqual(hudEmits.at(-1).payload.entries[0].pos, { x: 10, y: 20, z: 30 });
        assert.equal(hudEmits.at(-1).payload.entries[0].visible, true);
        bridge.stop();
    } finally {
        if (prevPlayerManager === undefined) delete globalThis.PlayerManager; else globalThis.PlayerManager = prevPlayerManager;
        if (prevPlayers === undefined) delete globalThis.Players; else globalThis.Players = prevPlayers;
        if (prevWorld === undefined) delete globalThis.World; else globalThis.World = prevWorld;
    }
});

test('mobHealthState: refreshPlayerPositions atualiza pos viva, marca isSelf e não envia para a vítima', () => {
    const events = createMockEvents();
    let victimPos = { x: 100, y: 200, z: 300 };
    const attacker = createMockPlayer(1, { x: 0, y: 0, z: 300 }, 100);
    const victim = createMockPlayer(9, () => victimPos, 100);
    const observer = createMockPlayer(5, { x: 50, y: 50, z: 300 }, 100);

    const tracker = createMobHealthStateTracker({
        events,
        defaultMaxHp: 100,
        listPlayers: () => [attacker, victim, observer],
        resolvePlayerPos: (id) => (String(id) === '9' ? { ...victimPos } : null),
        resolvePlayerMaxHp: () => 100,
    });
    tracker.attachEvents(events);

    // Sem jogadores wounded/critical -> refresh é no-op
    const idleRefresh = tracker.refreshPlayerPositions({ emit: true });
    assert.equal(idleRefresh.active, 0);
    assert.equal(idleRefresh.moved, 0);
    assert.equal(attacker.emitted.length, 0);
    assert.equal(victim.emitted.length, 0);

    // Vítima fica wounded (100 -> 25)
    events.emit('viccs:combat:pvpDamage', { attacker: 1, victim: 9, amount: 75, pos: victimPos });
    assert.equal(tracker.getPlayerState(9), MOB_STATES.WOUNDED);

    // emitPlayerTransition marca isSelf corretamente por viewerId
    const entry = tracker.getPlayerEntry(9);
    const forVictim = tracker.emitPlayerTransition(entry, MOB_STATES.NORMAL, '1', null, 9);
    const forAttacker = tracker.emitPlayerTransition(entry, MOB_STATES.NORMAL, '1', null, 1);
    assert.equal(forVictim.isSelf, true);
    assert.equal(forAttacker.isSelf, false);

    // getVisibleGlyphs com excludeSelf: true oculta apenas da vítima
    assert.equal(tracker.getVisibleGlyphs({ viewerId: 9, excludeSelf: true }).length, 0);
    const attackerGlyphs = tracker.getVisibleGlyphs({ viewerId: 1, excludeSelf: true });
    assert.equal(attackerGlyphs.length, 1);
    assert.equal(attackerGlyphs[0].npcId, 'player:9');
    assert.equal(attackerGlyphs[0].isSelf, false);

    // Vítima se move -> refreshPlayerPositions atualiza e envia só p/ atacante e observador
    victimPos = { x: 420, y: 510, z: 300 };
    const refreshRes = tracker.refreshPlayerPositions({ emit: true });
    assert.equal(refreshRes.active, 1);
    assert.equal(refreshRes.updated, 1);
    assert.equal(refreshRes.moved, 1);
    assert.deepEqual(tracker.getPlayerEntry(9).pos, { x: 420, y: 510, z: 300 });

    assert.equal(victim.emitted.length, 1);
    assert.equal(victim.emitted[0].data.entries.length, 0, 'Vítima não deve receber o próprio glifo');

    assert.equal(attacker.emitted.length, 1);
    assert.equal(attacker.emitted[0].eventName, 'viccs:ui:hud:mobGlyphs');
    assert.equal(attacker.emitted[0].data.entries.length, 1);
    assert.equal(attacker.emitted[0].data.entries[0].npcId, 'player:9');
    assert.deepEqual(attacker.emitted[0].data.entries[0].pos, { x: 420, y: 510, z: 300 });
    assert.equal(attacker.emitted[0].data.entries[0].isSelf, false);

    assert.equal(observer.emitted.length, 1);
    assert.equal(observer.emitted[0].data.entries.length, 1);
    assert.deepEqual(observer.emitted[0].data.entries[0].pos, { x: 420, y: 510, z: 300 });

    // Segundo refresh sem movimento não re-emite à toa
    const noMove = tracker.refreshPlayerPositions({ emit: true });
    assert.equal(noMove.moved, 0);
    assert.equal(attacker.emitted.length, 1);

    tracker.stop();
});

test('damageNumberService: PvP resolve pos ao vivo da vítima e emite dealt (atacante) com crit igual aos mobs + incoming (vítima)', () => {
    const events = createMockEvents();
    let victimLivePos = { x: 640, y: 320, z: 110 };
    const attacker = createMockPlayer(1, { x: 0, y: 0, z: 110 }, 100);
    const victim = createMockPlayer(9, () => victimLivePos, 100);
    const players = [attacker, victim];

    const service = createDamageNumberService({
        events,
        now: () => 10_000,
        listPlayers: () => players,
        resolvePlayer: (id) => players.find((p) => String(p.id) === String(id)) || null,
    });
    service.attachEvents(events);

    // Envia payload com pos STALE (10, 10, 10) -> deve priorizar pos AO VIVO da vítima (640, 320, 110)
    const res = service.handlePvpDamage({
        attacker,
        victim,
        amount: 25,
        critical: true,
        spellId: 'Diffindo',
        pos: { x: 10, y: 10, z: 10 },
    });

    assert.equal(res.emitted, 2);
    assert.equal(res.crit, true);

    assert.equal(attacker.emitted.length, 1);
    assert.equal(attacker.emitted[0].eventName, EVENT_DAMAGE_NUMBER);
    const dealt = attacker.emitted[0].data;
    assert.equal(dealt.kind, 'dealt');
    assert.equal(dealt.incoming, false);
    assert.equal(dealt.targetType, 'player');
    assert.equal(dealt.targetId, 9);
    assert.equal(dealt.amount, 25);
    assert.equal(dealt.crit, true);
    assert.equal(dealt.maxHp, 100);
    assert.deepEqual(dealt.pos, { x: 640, y: 320, z: 110 });

    assert.equal(victim.emitted.length, 1);
    const incoming = victim.emitted[0].data;
    assert.equal(incoming.kind, 'incoming');
    assert.equal(incoming.incoming, true);
    assert.equal(incoming.targetType, 'player');
    assert.equal(incoming.targetId, 9);
    assert.equal(incoming.sourceType, 'player');
    assert.equal(incoming.sourceId, 1);
    assert.equal(incoming.amount, 25);
    assert.equal(incoming.crit, true);
    assert.deepEqual(incoming.pos, { x: 640, y: 320, z: 110 });

    // Compara formato de payload dealt PvP com dealt NPC (mesmas chaves!)
    const npcRes = service.handleNpcDamaged(500, attacker, 60, null, { pos: { x: 100, y: 0, z: 110 }, maxHp: 300 });
    assert.equal(npcRes.emitted, 1);
    const npcDealt = attacker.emitted[1].data;
    assert.deepEqual(Object.keys(dealt).sort(), Object.keys(npcDealt).sort());

    service.stop();
});
