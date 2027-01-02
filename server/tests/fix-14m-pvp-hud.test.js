// ═══════════════════════════════════════════════════════════════
// Wave 1.21.1.0.0.14m — Indicador de vida morrendo + Números
// flutuantes de dano em PvP
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    createMobHealthStateTracker,
    MOB_STATES,
} = require('../resources/viccs-core/server/mobHealthState');
const {
    EVENT_DAMAGE_NUMBER,
    createDamageNumberService,
} = require('../resources/viccs-core/server/damageNumberService');
const {
    createMobStateGlyphController,
} = require('../resources/viccs-ui/ui/hud/mob-state-glyph');
const {
    createSpellEffects,
} = require('../resources/viccs-spells/server/spell-effects');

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

function createMockPlayer(id, pos = { x: 0, y: 0, z: 0 }, maxHp = 100) {
    const emitted = [];
    let hp = maxHp;
    return {
        id,
        nickname: `Bruxo_${id}`,
        connected: true,
        emitted,
        getPosition() { return { ...pos }; },
        getHealth() { return hp; },
        getMaxHealth() { return maxHp; },
        setHealth(val) { hp = Math.max(0, Math.min(maxHp, Number(val) || 0)); },
        emit(eventName, payload) {
            emitted.push({ eventName, raw: payload, data: JSON.parse(payload) });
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

test('mobHealthState PvP: transições normal -> wounded -> critical -> dead -> revived', () => {
    const events = createMockEvents();
    const transitions = [];
    let clock = 1000;
    const victimPos = { x: 100, y: 200, z: 300 };

    const tracker = createMobHealthStateTracker({
        events,
        defaultMaxHp: 100,
        now: () => clock,
        resolvePlayerPos: (id) => (String(id) === '42' ? { ...victimPos } : null),
        resolvePlayerMaxHp: (id) => (String(id) === '42' ? 100 : null),
        onTransition: (t) => transitions.push(t),
    });
    tracker.attachEvents(events);

    // Hit 1: 100 -> 60 (normal, sem transição)
    clock += 100;
    events.emit('playerDamaged', { id: 42, position: victimPos }, 40, null, { attackerPlayerId: 7 });
    assert.equal(tracker.getPlayerState(42), MOB_STATES.NORMAL);
    assert.equal(transitions.length, 0);
    assert.equal(tracker.getVisibleGlyphs().length, 0);

    // Hit 2: 60 -> 30 (normal -> wounded < 35%)
    clock += 100;
    events.emit('viccs:combat:pvpDamage', { attacker: 7, victim: 42, amount: 30, pos: victimPos });
    assert.equal(tracker.getPlayerState(42), MOB_STATES.WOUNDED);
    assert.equal(transitions.length, 1);
    assert.equal(transitions[0].targetType, 'player');
    assert.equal(transitions[0].targetId, '42');
    assert.equal(transitions[0].prevState, 'normal');
    assert.equal(transitions[0].state, 'wounded');
    assert.equal(transitions[0].hp, 30);
    assert.equal(transitions[0].maxHp, 100);
    assert.ok(Math.abs(transitions[0].ratio - 0.3) < 0.001);
    assert.deepEqual(transitions[0].pos, victimPos);
    assert.equal(transitions[0].attackerId, '7');

    // Hit duplicado cross-source dentro de 40ms (playerDamaged nativo do mesmo hit de 30) não aplica dano 2x
    clock += 10;
    events.emit('playerDamaged', { id: 42, position: victimPos }, 30, null, null);
    assert.equal(tracker.getPlayerState(42), MOB_STATES.WOUNDED);
    assert.equal(tracker.getPlayerEntry(42).hp, 30);

    // Glifo visível inclui player wounded
    let glyphs = tracker.getVisibleGlyphs();
    assert.equal(glyphs.length, 1);
    assert.equal(glyphs[0].targetType, 'player');
    assert.equal(glyphs[0].targetId, '42');
    assert.equal(glyphs[0].state, 'wounded');
    assert.equal(glyphs[0].hp, 30);
    assert.equal(glyphs[0].maxHp, 100);

    // Hit 3: 30 -> 10 (wounded -> critical < 15%)
    clock += 100;
    events.emit('viccs:combat:pvpDamage', { attacker: 7, victim: 42, amount: 20, pos: victimPos });
    assert.equal(tracker.getPlayerState(42), MOB_STATES.CRITICAL);
    assert.equal(transitions.length, 2);
    assert.equal(transitions[1].prevState, 'wounded');
    assert.equal(transitions[1].state, 'critical');
    assert.equal(transitions[1].hp, 10);

    // Morte: playerDied -> dead (some dos glifos visíveis)
    clock += 100;
    events.emit('playerDied', { id: 42 }, { id: 7 });
    assert.equal(tracker.getPlayerState(42), MOB_STATES.DEAD);
    assert.equal(transitions.length, 3);
    assert.equal(transitions[2].prevState, 'critical');
    assert.equal(transitions[2].state, 'dead');
    assert.equal(transitions[2].hp, 0);
    assert.equal(tracker.getVisibleGlyphs().length, 0);

    // Revive admin -> normal
    clock += 100;
    events.emit('viccs:admin:playerRevived', { playerId: 42 });
    assert.equal(tracker.getPlayerState(42), MOB_STATES.NORMAL);
    assert.equal(transitions.length, 4);
    assert.equal(transitions[3].prevState, 'dead');
    assert.equal(transitions[3].state, 'normal');
    assert.equal(transitions[3].hp, 100);
    assert.equal(tracker.getVisibleGlyphs().length, 0);

    // Heal admin também reseta wounded -> normal
    clock += 100;
    events.emit('viccs:combat:pvpDamage', { attacker: 7, victim: 42, amount: 70, pos: victimPos });
    assert.equal(tracker.getPlayerState(42), MOB_STATES.WOUNDED);
    clock += 100;
    events.emit('viccs:admin:playerHealed', { playerId: 42 });
    assert.equal(tracker.getPlayerState(42), MOB_STATES.NORMAL);

    // stop() desanexa todos os listeners PvP
    tracker.stop();
    assert.equal(events.listenerCount('npcDamaged'), 0);
    assert.equal(events.listenerCount('npcDied'), 0);
    assert.equal(events.listenerCount('playerDamaged'), 0);
    assert.equal(events.listenerCount('viccs:combat:pvpDamage'), 0);
    assert.equal(events.listenerCount('playerDied'), 0);
    assert.equal(events.listenerCount('viccs:admin:playerRevived'), 0);
    assert.equal(events.listenerCount('viccs:admin:playerHealed'), 0);
});

test('mobHealthState PvP: não colide entre NPC id=1 e Player id=1', () => {
    const events = createMockEvents();
    const tracker = createMobHealthStateTracker({ events, defaultMaxHp: 100 });
    tracker.attachEvents(events);

    tracker.registerNpc('1', { hp: 100, maxHp: 100, pos: { x: 10, y: 0, z: 0 } });
    events.emit('viccs:combat:pvpDamage', { attacker: 9, victim: 1, amount: 75, pos: { x: 50, y: 0, z: 0 } });

    assert.equal(tracker.getState('1'), MOB_STATES.NORMAL);
    assert.equal(tracker.getPlayerState('1'), MOB_STATES.WOUNDED);

    const glyphs = tracker.getVisibleGlyphs();
    assert.equal(glyphs.length, 1);
    assert.equal(glyphs[0].targetType, 'player');
    assert.equal(glyphs[0].targetId, '1');
    assert.equal(glyphs[0].npcId, 'player:1');

    tracker.stop();
});

test('damageNumberService PvP: emite incoming na vítima e dealt no atacante, com dedupe cross-event', () => {
    const events = createMockEvents();
    let clock = 5000;
    const attacker = createMockPlayer(1, { x: 0, y: 0, z: 0 }, 100);
    const victim = createMockPlayer(2, { x: 300, y: 0, z: 0 }, 100);
    const players = [attacker, victim];

    const service = createDamageNumberService({
        events,
        now: () => clock,
        listPlayers: () => players,
        resolvePlayer: (id) => players.find((p) => String(p.id) === String(id)) || null,
    });
    service.attachEvents(events);

    // 1) Via handlePlayerDamaged com attackerPlayerId
    const res1 = service.handlePlayerDamaged(victim, 25, null, { attackerPlayerId: 1, crit: true, spellId: 'Crucio' });
    assert.equal(res1.emitted, 2);
    assert.equal(victim.emitted.length, 1);
    assert.equal(victim.emitted[0].eventName, EVENT_DAMAGE_NUMBER);
    assert.equal(victim.emitted[0].data.kind, 'incoming');
    assert.equal(victim.emitted[0].data.amount, 25);
    assert.equal(victim.emitted[0].data.crit, true);
    assert.equal(victim.emitted[0].data.sourceType, 'player');
    assert.equal(victim.emitted[0].data.sourceId, 1);

    assert.equal(attacker.emitted.length, 1);
    assert.equal(attacker.emitted[0].eventName, EVENT_DAMAGE_NUMBER);
    assert.equal(attacker.emitted[0].data.kind, 'dealt');
    assert.equal(attacker.emitted[0].data.targetType, 'player');
    assert.equal(attacker.emitted[0].data.targetId, 2);
    assert.equal(attacker.emitted[0].data.amount, 25);
    assert.equal(attacker.emitted[0].data.crit, true);

    // 2) Hit via viccs:combat:pvpDamage seguido de playerDamaged nativo (10ms) -> deduplica nativa!
    clock += 200;
    events.emit('viccs:combat:pvpDamage', {
        attacker,
        victim,
        amount: 30,
        crit: false,
        spellId: 'Depulso',
        pos: { x: 300, y: 0, z: 0 },
    });
    assert.equal(victim.emitted.length, 2);
    assert.equal(attacker.emitted.length, 2);

    clock += 10;
    events.emit('playerDamaged', victim, 30, null, null);
    assert.equal(victim.emitted.length, 2, 'não deve duplicar incoming da nativa após pvpDamage');
    assert.equal(attacker.emitted.length, 2);

    // 3) Ordem inversa: playerDamaged nativo chega antes (sem atacante), depois viccs:combat:pvpDamage -> não duplica incoming, emite só dealt!
    clock += 200;
    events.emit('playerDamaged', victim, 18, null, null);
    assert.equal(victim.emitted.length, 3);
    assert.equal(attacker.emitted.length, 2);

    clock += 10;
    events.emit('viccs:combat:pvpDamage', {
        attacker,
        victim,
        amount: 18,
        crit: false,
        spellId: 'Oppugno',
    });
    assert.equal(victim.emitted.length, 3, 'incoming não deve duplicar quando nativa chegou antes');
    assert.equal(attacker.emitted.length, 3, 'atacante ainda deve receber dealt');
    assert.equal(attacker.emitted[2].data.kind, 'dealt');
    assert.equal(attacker.emitted[2].data.amount, 18);

    // 4) Self-damage não emite dealt
    clock += 200;
    events.emit('viccs:combat:pvpDamage', { attacker: victim, victim, amount: 10 });
    assert.equal(victim.emitted.length, 4);
    assert.equal(victim.emitted[3].data.kind, 'incoming');

    service.stop();
    assert.equal(events.listenerCount('viccs:combat:pvpDamage'), 0);
});

test('mob-state-glyph aceita targetType player e ignora isSelf', () => {
    const dom = createFakeDomEnvironment();
    try {
        const ctrl = createMobStateGlyphController({
            projector: (pos) => ({ x: pos.x, y: pos.y, visible: true }),
        });
        assert.equal(ctrl.init(dom.container), true);

        const res = ctrl.update([
            {
                npcId: 'player:42',
                targetType: 'player',
                targetId: '42',
                state: 'critical',
                distanceMeters: 8,
                pos: { x: 400, y: 250, z: 100 },
            },
            {
                npcId: 'player:99',
                targetType: 'player',
                targetId: '99',
                state: 'wounded',
                distanceMeters: 2,
                isSelf: true,
                pos: { x: 100, y: 100, z: 100 },
            },
        ], { force: true });

        assert.equal(res.activeCount, 1);
        const layer = dom.container.children[0];
        const firstNode = layer.children[0];
        assert.equal(firstNode.className, 'mob-glyph is-critical');
        assert.equal(firstNode.dataset.targetType, 'player');
        assert.equal(firstNode.dataset.targetId, '42');
        assert.equal(firstNode.dataset.npcId, 'player:42');

        ctrl.destroy();
    } finally {
        dom.restore();
    }
});

test('spell-effects emite viccs:combat:pvpDamage ao causar dano PvP (Crucio e AvadaKedavra)', async () => {
    const events = createMockEvents();
    const pvpHits = [];
    events.on('viccs:combat:pvpDamage', (payload) => pvpHits.push(payload));

    const caster = createMockPlayer(1, { x: 0, y: 0, z: 0 }, 100);
    const victim = createMockPlayer(2, { x: 500, y: 0, z: 0 }, 100);

    const effects = createSpellEffects({
        events,
        getAllPlayers: () => [caster, victim],
        readHealth: (p) => ({ hp: p.getHealth(), maxHp: p.getMaxHealth() }),
        readPos: (p) => ({ pos: p.getPosition(), yaw: 0, virtualWorld: 0, areaId: null }),
        canApplyDamage: () => ({ allowed: true, damageMultiplier: 1, minHp: 5 }),
        setIntervalFn: () => 1,
        clearIntervalFn: () => {},
        setTimeoutFn: () => 1,
        clearTimeoutFn: () => {},
    });

    await effects.applyEffect(caster, {
        id: 'Crucio',
        name: 'Crucio',
        effectType: 'torture_curse',
        damage: 25,
        rangeMeters: 18,
    }, { aimYaw: 0 });

    assert.equal(pvpHits.length, 1);
    assert.equal(pvpHits[0].attacker.id, 1);
    assert.equal(pvpHits[0].victim.id, 2);
    assert.equal(pvpHits[0].amount, 25);
    assert.equal(pvpHits[0].crit, false);
    assert.equal(pvpHits[0].spellId, 'Crucio');
    assert.deepEqual(pvpHits[0].pos, { x: 500, y: 0, z: 0 });

    await effects.applyEffect(caster, {
        id: 'AvadaKedavra',
        name: 'Avada Kedavra',
        rangeMeters: 28,
    }, { aimYaw: 0 });

    assert.equal(pvpHits.length, 2);
    assert.equal(pvpHits[1].spellId, 'AvadaKedavra');
    assert.equal(pvpHits[1].crit, true);
    assert.equal(pvpHits[1].amount, 9999);

    effects.dispose();
});
