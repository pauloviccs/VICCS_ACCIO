// ═══════════════════════════════════════════════════════════════
// Correções pós-deploy fb07b9b — Frente C (Combate, Glifos, PvP)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    createMobHealthStateTracker,
    MOB_STATES,
} = require('../resources/viccs-core/server/mobHealthState');
const {
    createMobStateGlyphController,
    resolveDistanceMeters,
    projectWorldToScreen,
} = require('../resources/viccs-ui/ui/hud/mob-state-glyph');
const { createZoneManager } = require('../resources/viccs-zones/server/zone-manager');
const { createModifiersController } = require('../resources/viccs-zones/server/modifiers');
const zonesDefaultConfig = require('../resources/viccs-zones/config/default.json');
const zonesManifest = require('../resources/viccs-zones/config/balance.manifest.json');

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

function createFakeHostPvp(initial = {}) {
    const rules = {
        who: initial.who || 'none',
        defeat: initial.defeat || 'death',
        kneelHp: initial.kneelHp ?? 0,
        kneelSeconds: initial.kneelSeconds ?? 0,
    };
    const configureCalls = [];
    const setLethalCalls = [];
    let lethalMode = rules.who === 'everyone';

    const hostPvp = {
        configureCalls,
        getRules: () => ({ ...rules }),
        configure: (patch) => {
            configureCalls.push({ ...patch });
            Object.assign(rules, patch);
            // Espelha comportamento real do hmp-pvp em pvpRulesChanged
            lethalMode = rules.who === 'everyone';
        },
    };

    const hmpPvpApi = {
        setLethalCalls,
        mode: {
            isLethal: () => lethalMode,
            setLethal: (enabled, ctx) => {
                setLethalCalls.push({ enabled: enabled === true, ctx });
                lethalMode = enabled === true;
                // Espelha bug real do hmp-pvp/dist/server.js:145-146:
                if (lethalMode && rules.who !== 'everyone') {
                    rules.who = 'everyone';
                } else if (!lethalMode && rules.who === 'everyone') {
                    rules.who = 'none';
                }
                return true;
            },
        },
        policy: {
            register: () => () => true,
        },
    };

    return { hostPvp, hmpPvpApi };
}

test('mobHealthState.stop() limpa timer, desanexa listener npcDamaged e é idempotente', () => {
    const events = createMockEvents();
    const tracker = createMobHealthStateTracker({ events });

    // Anexar duas vezes no mesmo emitter não deve duplicar listener
    tracker.attachEvents(events);
    tracker.attachEvents(events);
    assert.equal(events.listenerCount('npcDamaged'), 1);

    tracker.startPruneTimer(5000);
    tracker.registerNpc('mob-stop', { hp: 100, maxHp: 100 });

    tracker.stop();
    assert.equal(events.listenerCount('npcDamaged'), 0);

    // Após stop(), eventos npcDamaged não devem alterar HP
    events.emit('npcDamaged', 'mob-stop', 1, 90, null);
    assert.equal(tracker.getEntry('mob-stop').hp, 100);
    assert.equal(tracker.getState('mob-stop'), MOB_STATES.NORMAL);

    // Chamar stop() novamente não deve lançar erro
    assert.doesNotThrow(() => tracker.stop());
});

test('mobHealthState enriquece pos e maxHp via resolvers e respeita histerese em NPC de 688 HP', () => {
    const events = createMockEvents();
    const transitions = [];
    let npcPos = { x: 1000, y: 2000, z: 300 };
    let maxHpReady = false;

    const tracker = createMobHealthStateTracker({
        events,
        defaultMaxHp: 100,
        resolveNpcPos: (id) => (id === 'boss-688' ? { ...npcPos } : null),
        resolveNpcMaxHp: (id) => (id === 'boss-688' && maxHpReady ? 688 : null),
        onTransition: (payload) => transitions.push(payload),
    });
    tracker.attachEvents(events);

    // Primeiro hit chega antes do resolver conhecer 688 HP (dano 50 em 688 -> ainda normal!)
    events.emit('npcDamaged', 'boss-688', 7, 50, null);
    assert.equal(tracker.getEntry('boss-688').maxHp, 100);
    assert.equal(tracker.getEntry('boss-688').hp, 50);

    // Resolver passa a retornar 688 HP: próximo dano preserva os 50 já tomados!
    // 688 - 50 - 200 = 438 (~63.66%) -> continua normal (não vira dead/wounded errado)
    maxHpReady = true;
    events.emit('npcDamaged', 'boss-688', 7, 200, null);
    assert.equal(tracker.getEntry('boss-688').maxHp, 688);
    assert.equal(tracker.getEntry('boss-688').hp, 438);
    assert.equal(tracker.getState('boss-688'), MOB_STATES.NORMAL);
    assert.equal(transitions.length, 0);

    // Dano para 240/688 = 34.88% (< 35%) -> normal -> wounded
    events.emit('npcDamaged', 'boss-688', 7, 198, null);
    assert.equal(tracker.getState('boss-688'), MOB_STATES.WOUNDED);
    assert.equal(transitions.length, 1);
    assert.deepEqual(transitions[0].pos, { x: 1000, y: 2000, z: 300 });

    // Cura leve para 270/688 = 39.24% (< 40%) -> histerese mantém wounded
    assert.equal(tracker.setHealth('boss-688', 270).transitioned, false);
    assert.equal(tracker.getState('boss-688'), MOB_STATES.WOUNDED);

    // Cura para 276/688 = 40.12% (>= 40%) -> volta para normal
    assert.equal(tracker.setHealth('boss-688', 276).transitioned, true);
    assert.equal(tracker.getState('boss-688'), MOB_STATES.NORMAL);

    // Dano para 103/688 = 14.97% (< 15%) -> critical
    events.emit('npcDamaged', 'boss-688', 7, 173, null);
    assert.equal(tracker.getState('boss-688'), MOB_STATES.CRITICAL);

    // Cura para 130/688 = 18.9% (< 20%) -> histerese mantém critical
    assert.equal(tracker.setHealth('boss-688', 130).transitioned, false);
    assert.equal(tracker.getState('boss-688'), MOB_STATES.CRITICAL);

    // Cura para 138/688 = 20.06% (>= 20%) -> volta para wounded
    assert.equal(tracker.setHealth('boss-688', 138).transitioned, true);
    assert.equal(tracker.getState('boss-688'), MOB_STATES.WOUNDED);

    // NPC anda: getVisibleGlyphs() deve atualizar posição viva via resolveNpcPos
    npcPos = { x: 1450, y: 2300, z: 320 };
    const glyphs = tracker.getVisibleGlyphs();
    assert.equal(glyphs.length, 1);
    assert.equal(glyphs[0].npcId, 'boss-688');
    assert.equal(glyphs[0].state, 'wounded');
    assert.deepEqual(glyphs[0].pos, { x: 1450, y: 2300, z: 320 });

    tracker.stop();
});

test('viccs-zones PvP global mantém who=everyone/kneel com lethalMode=false e bloqueia zona segura', () => {
    // Coerência dos defaults e manifesto
    assert.equal(zonesDefaultConfig.pvp.openWorldAllowed, true);
    assert.equal(zonesDefaultConfig.pvp.defaultDecision, 'allow');
    assert.equal(zonesDefaultConfig.pvp.lethalMode, false);
    assert.equal(zonesDefaultConfig.pvp.globalDamageMultiplier, 1.0);
    assert.equal(zonesManifest.fields.find((f) => f.path === 'pvp.openWorldAllowed').default, true);
    assert.equal(zonesManifest.fields.find((f) => f.path === 'pvp.defaultDecision').default, 'allow');

    const { hostPvp, hmpPvpApi } = createFakeHostPvp({
        who: 'everyone',
        defeat: 'kneel',
        kneelHp: 1,
        kneelSeconds: 0,
    });

    const events = createMockEvents();
    const zoneManager = createZoneManager({
        config: {
            ...zonesDefaultConfig,
            zones: {
                safe_courtyard: {
                    label: 'Pátio Seguro',
                    type: 'sphere',
                    enabled: true,
                    center: { x: 0, y: 0, z: 0 },
                    radius: 500,
                    minZ: -500,
                    maxZ: 500,
                    rules: { pvpAllowed: false, allowBroomFlight: true, blockedSpellCategories: [] },
                },
            },
        },
        events,
    });
    zoneManager.loadInitialZones({
        safe_courtyard: {
            label: 'Pátio Seguro',
            type: 'sphere',
            enabled: true,
            center: { x: 0, y: 0, z: 0 },
            radius: 500,
            minZ: -500,
            maxZ: 500,
            rules: { pvpAllowed: false, allowBroomFlight: true, blockedSpellCategories: [] },
        },
    }, []);

    const modifiers = createModifiersController({
        resourceName: 'viccs-zones',
        config: zonesDefaultConfig,
        zoneManager,
        events,
        getOptApi: (name) => (name === 'hmp-pvp' ? hmpPvpApi : null),
        pvpGlobal: hostPvp,
    });

    modifiers.register();

    // NÃO pode ter chamado setLethal(false) (que desligaria who='everyone' -> 'none'!)
    assert.equal(hmpPvpApi.setLethalCalls.length, 0);
    assert.deepEqual(hostPvp.getRules(), {
        who: 'everyone',
        defeat: 'kneel',
        kneelHp: 1,
        kneelSeconds: 0,
    });

    // Jogador em zona segura continua bloqueado; fora da zona (a pé ou vassoura) fica liberado
    zoneManager.tickPlayers([
        { id: 1, virtualWorld: 0, position: { x: 50, y: 50, z: 0 } },
        { id: 2, virtualWorld: 0, position: { x: 5000, y: 5000, z: 0 } },
        { id: 3, virtualWorld: 0, position: { x: 5100, y: 5000, z: 1200 } }, // em voo de vassoura
    ]);
    assert.deepEqual(modifiers.evaluatePvpHit({ casterId: 1, victimId: 2, damage: 30 }), { allow: false });
    assert.equal(modifiers.evaluatePvpHit({ casterId: 2, victimId: 3, damage: 30 }), undefined);
    assert.equal(modifiers.evaluateGlobalPvpHit({ casterId: 2, victimId: 3, damage: 30 }), undefined);

    // Reload com lethalMode=true habilita defeat='death' e chama setLethal(true)
    modifiers.reloadConfig({
        ...zonesDefaultConfig,
        pvp: { ...zonesDefaultConfig.pvp, lethalMode: true },
    });
    assert.equal(hostPvp.getRules().who, 'everyone');
    assert.equal(hostPvp.getRules().defeat, 'death');
    assert.equal(hmpPvpApi.setLethalCalls.at(-1).enabled, true);

    // Reload com openWorldAllowed=false desliga mundo aberto e chama setLethal(false)
    modifiers.reloadConfig({
        ...zonesDefaultConfig,
        pvp: { ...zonesDefaultConfig.pvp, openWorldAllowed: false, lethalMode: false },
    });
    assert.equal(hostPvp.getRules().who, 'none');
    assert.deepEqual(modifiers.evaluateGlobalPvpHit({ casterId: 2, victimId: 3, damage: 30 }), { allow: false });

    modifiers.stop();
});

test('mob-state-glyph aceita screenX/screenY/distanceM e projeta via Camera.capture()', () => {
    // distanceM e proteção contra null/'' virarem 0
    assert.equal(resolveDistanceMeters({ distanceM: 12.5 }), 12.5);
    assert.equal(resolveDistanceMeters({ distanceMeters: null, distanceM: 18 }), 18);
    assert.equal(resolveDistanceMeters({ distanceMeters: '', distanceCm: 900 }), 9);

    const cam = {
        position: { x: 0, y: 0, z: 100 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
        fov: 90,
    };
    const vp = { width: 1920, height: 1080 };

    // À frente no centro -> (960, 540), 10m
    const center = projectWorldToScreen({ x: 1000, y: 0, z: 100 }, cam, vp);
    assert.equal(center.visible, true);
    assert.ok(Math.abs(center.x - 960) < 0.5);
    assert.ok(Math.abs(center.y - 540) < 0.5);
    assert.equal(resolveDistanceMeters({ pos: { x: 1000, y: 0, z: 100 } }, cam), 10);

    // Atrás da câmera -> invisível
    const behind = projectWorldToScreen({ x: -500, y: 0, z: 100 }, cam, vp);
    assert.equal(behind.visible, false);

    // Controller sem DOM aceita tanto screenX/screenY quanto pos+camera sem quebrar
    const ctrl = createMobStateGlyphController({ poolSize: 12, maxDistanceMeters: 25 });
    const ranked = ctrl.filterAndRank([
        { npcId: 'a', state: 'wounded', screenX: 640, screenY: 360, distanceM: 14 },
        { npcId: 'b', state: 'critical', pos: { x: 1000, y: 0, z: 100 } },
        { npcId: 'c', state: 'wounded', pos: { x: 4000, y: 0, z: 100 } }, // 40m > 25m
    ], cam);
    assert.deepEqual(ranked.map((e) => e.npcId), ['b', 'a']);
});
