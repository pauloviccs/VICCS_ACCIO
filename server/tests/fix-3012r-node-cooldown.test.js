// ═══════════════════════════════════════════════════════════════
// Fix 3012r — Frente F: Cooldown/respawn do no visivel sem interagir
// Testa propagacao de cooldown/depleted/respawnAt/cooldownTotalMs em:
//   - worldInteractionService (registerDiegetic, markHarvested,
//     respawn timer, registerAll/registerNode durante respawn)
//   - procedural-nodes (markHarvested com e sem worldNodes, estado
//     consistente em getNode)
//   - world-drop-service (registerDrop, copyMetaFields, diff de
//     assinatura ativo<->cooldown e autocura defensiva)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    createWorldInteractionService,
} = require('../resources/viccs-items/server/worldInteractionService');
const {
    createProceduralNodeRegistry,
} = require('../resources/viccs-lifeskills/server/procedural-nodes');
const {
    createWorldDropService,
} = require('../resources/viccs-ui/server/world-drop-service');

function createMockEvents() {
    const log = [];
    const listeners = new Map();
    return {
        log,
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
        },
        off(name, fn) {
            listeners.get(name)?.delete(fn);
        },
        emit(name, payload) {
            log.push({ name, payload });
            const set = listeners.get(name);
            if (!set) return;
            for (const fn of [...set]) fn(payload);
        },
    };
}

function createFakeTimers() {
    let nextId = 1;
    const timers = new Map();
    return {
        timers,
        setTimeoutFn(fn, ms) {
            const id = nextId++;
            timers.set(id, { id, fn, ms });
            return id;
        },
        clearTimeoutFn(id) {
            timers.delete(id);
        },
        fireAll() {
            const pending = [...timers.values()];
            timers.clear();
            for (const t of pending) t.fn();
        },
    };
}

test('worldInteractionService: no procedural mantem brilho em cooldown ao colher e restaura ao expirar respawn', () => {
    let clock = 100_000;
    const events = createMockEvents();
    const timers = createFakeTimers();

    const svc = createWorldInteractionService({
        defaultNodesConfig: { nodes: [] },
        events,
        now: () => clock,
        setTimeoutFn: timers.setTimeoutFn,
        clearTimeoutFn: timers.clearTimeoutFn,
    });

    const reg = svc.registerNode({
        id: 'proc_woodcutting_1_2',
        kind: 'node',
        subtype: 'tree',
        label: 'Freixo Silvestre',
        position: { x: 200, y: 400, z: 100 },
        respawnSec: 120,
        metadata: { procedural: true },
    });
    assert.equal(reg.ok, true);

    const harvested = svc.markHarvested('proc_woodcutting_1_2');
    assert.equal(harvested.ok, true);
    assert.equal(harvested.diegeticRemoved, false);
    assert.equal(harvested.diegeticUpdated, true);
    assert.equal(harvested.respawnAt, clock + 120_000);
    assert.equal(harvested.cooldownTotalMs, 120_000);

    // Nao removeu o diegetic durante o cooldown
    assert.equal(
        events.log.some((e) => e.name === 'viccs:worldDrops:remove' && e.payload.id === 'world:proc_woodcutting_1_2'),
        false,
    );

    const regEvents = events.log.filter(
        (e) => e.name === 'viccs:worldDrops:register' && e.payload.id === 'world:proc_woodcutting_1_2',
    );
    assert.equal(regEvents.length, 2);
    assert.equal(regEvents[0].payload.cooldown, false);
    assert.equal(regEvents[0].payload.depleted, false);
    assert.equal(regEvents[0].payload.respawnAt, null);
    assert.equal(regEvents[0].payload.cooldownTotalMs, 0);

    assert.equal(regEvents[1].payload.cooldown, true);
    assert.equal(regEvents[1].payload.depleted, true);
    assert.equal(regEvents[1].payload.respawnAt, clock + 120_000);
    assert.equal(regEvents[1].payload.cooldownTotalMs, 120_000);

    // Re-registerAll e registerNode durante respawn publicam cooldown imediatamente
    events.log.length = 0;
    svc.registerAll();
    const afterAll = events.log.find(
        (e) => e.name === 'viccs:worldDrops:register' && e.payload.id === 'world:proc_woodcutting_1_2',
    );
    assert.equal(afterAll.payload.cooldown, true);
    assert.equal(afterAll.payload.depleted, true);
    assert.equal(afterAll.payload.respawnAt, clock + 120_000);
    assert.equal(afterAll.payload.cooldownTotalMs, 120_000);

    events.log.length = 0;
    svc.registerNode({
        id: 'proc_woodcutting_1_2',
        kind: 'node',
        subtype: 'tree',
        label: 'Freixo Silvestre',
        position: { x: 200, y: 400, z: 100 },
        respawnSec: 120,
        metadata: { procedural: true },
    });
    const afterReReg = events.log.find(
        (e) => e.name === 'viccs:worldDrops:register' && e.payload.id === 'world:proc_woodcutting_1_2',
    );
    assert.equal(afterReReg.payload.cooldown, true);
    assert.equal(afterReReg.payload.depleted, true);
    assert.equal(afterReReg.payload.respawnAt, clock + 120_000);
    assert.equal(afterReReg.payload.cooldownTotalMs, 120_000);

    // Expira timer -> restaura estado ativo
    events.log.length = 0;
    clock += 120_000;
    timers.fireAll();
    const restored = events.log.find(
        (e) => e.name === 'viccs:worldDrops:register' && e.payload.id === 'world:proc_woodcutting_1_2',
    );
    assert.equal(restored.payload.cooldown, false);
    assert.equal(restored.payload.depleted, false);
    assert.equal(restored.payload.respawnAt, null);
    assert.equal(restored.payload.cooldownTotalMs, 0);

    svc.stop();
});

test('worldInteractionService: keepDiegeticOnCooldown funciona para node nao-procedural; station mantem removeDiegetic', () => {
    let clock = 200_000;
    const events = createMockEvents();
    const timers = createFakeTimers();

    const svc = createWorldInteractionService({
        defaultNodesConfig: { nodes: [] },
        events,
        keepDiegeticOnCooldown: true,
        now: () => clock,
        setTimeoutFn: timers.setTimeoutFn,
        clearTimeoutFn: timers.clearTimeoutFn,
    });

    svc.registerNode({
        id: 'herb.static.1',
        kind: 'node',
        subtype: 'herb',
        label: 'Ditamno',
        position: { x: 10, y: 20, z: 30 },
        respawnSec: 60,
    });
    svc.registerNode({
        id: 'station.test.1',
        kind: 'station',
        subtype: 'cauldron',
        label: 'Caldeirao',
        position: { x: 50, y: 60, z: 30 },
        respawnSec: 30,
    });

    const nodeH = svc.markHarvested('herb.static.1');
    assert.equal(nodeH.diegeticRemoved, false);
    assert.equal(nodeH.diegeticUpdated, true);
    assert.equal(
        events.log.some((e) => e.name === 'viccs:worldDrops:remove' && e.payload.id === 'world:herb.static.1'),
        false,
    );

    const stH = svc.markHarvested('station.test.1');
    assert.equal(stH.diegeticRemoved, true);
    assert.equal(
        events.log.some((e) => e.name === 'viccs:worldDrops:remove' && e.payload.id === 'world:station.test.1'),
        true,
    );

    svc.stop();
});

test('integracao procedural-nodes -> worldInteractionService -> world-drop-service (broadcast, diff e autocura)', () => {
    let clock = 300_000;
    const events = createMockEvents();
    const timers = createFakeTimers();
    const emitted = [];

    const player = {
        id: 1,
        connected: true,
        pos: { x: 200, y: 200, z: 100 },
        getPosition() { return { ...this.pos }; },
        emit(name, payload) { emitted.push({ name, payload: JSON.parse(payload) }); },
    };

    const worldNodes = createWorldInteractionService({
        defaultNodesConfig: { nodes: [] },
        events,
        now: () => clock,
        setTimeoutFn: timers.setTimeoutFn,
        clearTimeoutFn: timers.clearTimeoutFn,
    });

    const dropService = createWorldDropService({
        events,
        listPlayers: () => [player],
        now: () => clock,
        setIntervalFn: () => 999,
        clearIntervalFn: () => {},
    });
    dropService.start();

    const registry = createProceduralNodeRegistry({
        getWorldNodes: () => worldNodes,
        events,
        now: () => clock,
        setTimeoutFn: timers.setTimeoutFn,
        clearTimeoutFn: timers.clearTimeoutFn,
    });

    const reg = registry.registerCandidate(player, {
        skillId: 'woodcutting',
        itemId: 'ls_ash_log',
        x: 250,
        y: 250,
        z: 100,
    });
    assert.equal(reg.ok, true);

    const initialItem = emitted.at(-1).payload.items.find((i) => i.id === `world:${reg.id}`);
    assert.ok(initialItem);
    assert.equal(initialItem.cooldown, false);
    assert.equal(initialItem.depleted, false);
    assert.equal(initialItem.respawnAt, null);
    assert.equal(initialItem.cooldownTotalMs, 0);

    // Colhe -> assinatura muda e broadcast imediato mostra cooldown
    const prevCount = emitted.length;
    const h = registry.markHarvested(player, reg.id);
    assert.equal(h.ok, true);
    assert.equal(h.cooldown, true);
    assert.equal(h.depleted, true);
    assert.equal(h.cooldownTotalMs, 120_000);
    assert.ok(emitted.length > prevCount);

    const cdItem = emitted.at(-1).payload.items.find((i) => i.id === `world:${reg.id}`);
    assert.ok(cdItem);
    assert.equal(cdItem.cooldown, true);
    assert.equal(cdItem.depleted, true);
    assert.equal(cdItem.respawnAt, clock + 120_000);
    assert.equal(cdItem.cooldownTotalMs, 120_000);

    // Autocura defensiva: avanca relogio SEM disparar timer -> snapshot ja volta para ativo
    const countBeforeHeal = emitted.length;
    clock += 120_000;
    dropService.broadcast({ force: false });
    assert.ok(emitted.length > countBeforeHeal, 'Mudanca cooldown->ativo via autocura deve disparar novo broadcast');
    const healedItem = emitted.at(-1).payload.items.find((i) => i.id === `world:${reg.id}`);
    assert.ok(healedItem);
    assert.equal(healedItem.cooldown, false);
    assert.equal(healedItem.depleted, false);
    assert.equal(healedItem.respawnAt, null);
    assert.equal(healedItem.cooldownTotalMs, 0);

    // Pode colher novamente apos autocura
    assert.equal(registry.canHarvest(player, reg.id).ok, true);

    registry.stop();
    dropService.stop();
    worldNodes.stop();
});

test('procedural-nodes sem worldNodes mantem depleted/respawnAt consistentes e world-drop-service autocura registerDrop expirado', () => {
    let clock = 500_000;
    const timers = createFakeTimers();
    const player = { id: 9, pos: { x: 0, y: 0, z: 0 } };

    const registry = createProceduralNodeRegistry({
        getWorldNodes: () => null,
        now: () => clock,
        setTimeoutFn: timers.setTimeoutFn,
        clearTimeoutFn: timers.clearTimeoutFn,
    });

    const reg = registry.registerCandidate(player, {
        skillId: 'mining',
        itemId: 'ls_iron_ore',
        x: 100,
        y: 100,
        z: 0,
    });
    assert.equal(reg.ok, true);

    const h = registry.markHarvested(player, reg.id);
    assert.equal(h.ok, true);
    assert.equal(h.depleted, true);
    assert.equal(h.cooldown, true);
    assert.equal(h.respawnAt, clock + 120_000);
    assert.equal(h.cooldownTotalMs, 120_000);

    const snapshot = registry.getNode(reg.id);
    assert.equal(snapshot.depleted, true);
    assert.equal(snapshot.cooldown, true);
    assert.equal(snapshot.depletedUntil, clock + 120_000);
    assert.equal(snapshot.respawnAt, clock + 120_000);
    assert.equal(snapshot.cooldownTotalMs, 120_000);

    const dropService = createWorldDropService({ now: () => clock });
    const expiredReg = dropService.registerDrop({
        id: 'world:expired_node',
        label: 'Rocha',
        kind: 'node',
        pos: { x: 0, y: 0, z: 0 },
        cooldown: true,
        depleted: true,
        respawnAt: clock - 1,
        cooldownTotalMs: 120_000,
    });
    assert.equal(expiredReg.ok, true);
    assert.equal(expiredReg.drop.cooldown, false);
    assert.equal(expiredReg.drop.depleted, false);
    assert.equal(expiredReg.drop.respawnAt, null);
    assert.equal(expiredReg.drop.cooldownTotalMs, 0);

    registry.stop();
    dropService.stop();
});
