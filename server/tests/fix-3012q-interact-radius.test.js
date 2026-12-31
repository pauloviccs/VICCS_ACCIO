// ═══════════════════════════════════════════════════════════════
// Fix 3012q — Frente B: Raio Alt+F 10,5 m, oclusao de parede,
// motivo claro de recusa e prompt ancorado na base.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createWorldInteractionService,
    normalizeWorldNode,
} = require('../resources/viccs-items/server/worldInteractionService');

const {
    evaluateEyeTarget,
    selectMagicEyeTarget,
} = require('../resources/viccs-ui/server/service');

const {
    createWorldDropBridge,
} = require('../resources/viccs-ui/client/world-drop-bridge');

const UI_MAIN_PATH = path.resolve(__dirname, '../resources/viccs-ui/server/main.js');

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

test('worldInteractionService: BASE_DEFAULTS 1050/1050/35, Alt+F imutavel e promptOffsetZ=35 para node', () => {
    const normalized = normalizeWorldNode(
        {
            id: 'node.moonstone.base',
            kind: 'node',
            subtype: 'ore',
            label: 'Veio na Base',
            position: { x: 100, y: 200, z: 300 },
            interactionKey: 'f',
            standalonePrompt: true,
        },
        // Mesmo se defaults externos passarem promptOffsetZ antigo (90), kind==='node' usa 35
        { radius: 1050, promptDistance: 1050, promptOffsetZ: 90 },
    );

    assert.equal(normalized.ok, true);
    assert.equal(normalized.forcedAltF, true);
    assert.equal(normalized.node.radius, 1050);
    assert.equal(normalized.node.promptDistance, 1050);
    assert.equal(normalized.node.promptOffsetZ, 35);
    assert.equal(normalized.node.interactionKey, 'alt+f');
    assert.equal(normalized.node.standalonePrompt, false);

    // Valor explicito continua respeitado
    const explicit = normalizeWorldNode({
        id: 'node.moonstone.custom',
        kind: 'node',
        subtype: 'ore',
        label: 'Veio Custom',
        position: { x: 0, y: 0, z: 0 },
        promptOffsetZ: 60,
    });
    assert.equal(explicit.ok, true);
    assert.equal(explicit.node.promptOffsetZ, 60);

    // Sem defaults externos, BASE_DEFAULTS aplica 1050/1050/35 diretamente
    const fromBase = normalizeWorldNode({
        id: 'station.anvil.base',
        kind: 'station',
        subtype: 'anvil',
        label: 'Bigorna',
        position: { x: 0, y: 0, z: 0 },
    });
    assert.equal(fromBase.ok, true);
    assert.equal(fromBase.node.radius, 1050);
    assert.equal(fromBase.node.promptDistance, 1050);
    assert.equal(fromBase.node.promptOffsetZ, 35);
});

test('worldInteractionService: registerDiegetic ajusta distanceM >= ceil(promptDistance/100) dentro de 3..30', () => {
    const events = createMockEvents();
    const svc = createWorldInteractionService({
        defaultNodesConfig: { defaults: {}, nodes: [] },
        events,
    });

    // promptDistance 1050 => ceil = 11 > diegetic.distanceM (5)
    svc.registerNode({
        id: 'node.short_beacon',
        kind: 'node',
        subtype: 'herb',
        label: 'Erva Curta',
        position: { x: 0, y: 0, z: 0 },
        diegetic: { enabled: true, distanceM: 5, intensity: 0.8 },
    });

    // promptDistance 1050 => ceil = 11 < diegetic.distanceM (18) => mantem 18
    svc.registerNode({
        id: 'node.wide_beacon',
        kind: 'node',
        subtype: 'herb',
        label: 'Erva Ampla',
        position: { x: 50, y: 0, z: 0 },
        diegetic: { enabled: true, distanceM: 18, intensity: 0.7 },
    });

    const regEvents = events.log.filter((e) => e.name === 'viccs:worldDrops:register');
    const shortEv = regEvents.find((e) => e.payload.id === 'world:node.short_beacon');
    const wideEv = regEvents.find((e) => e.payload.id === 'world:node.wide_beacon');

    assert.equal(shortEv.payload.distanceM, 11);
    assert.equal(shortEv.payload.promptDistance, 1050);
    assert.equal(shortEv.payload.interactionKey, 'alt+f');
    assert.equal(wideEv.payload.distanceM, 18);

    svc.stop();
});

test('evaluateEyeTarget: motivo claro em PT-BR com distancia atual e maxima', () => {
    const res = evaluateEyeTarget({
        id: 'node.ore.1',
        label: 'Veio de Pedra da Lua',
        position: { x: 1230, y: 0, z: 0 },
        promptDistance: 1050,
    }, {
        playerPos: { x: 0, y: 0, z: 0 },
        hasCharacter: true,
    });

    assert.equal(res.state, 'unavailable');
    assert.equal(res.reason, 'Fora do alcance (12,3 m / máx. 10,5 m)');
});

test('selectMagicEyeTarget: ignora oclusao de parede e relaxa cone por faixa (3 m -> 0.55, 10 m -> 0.72)', () => {
    const camera = {
        position: { x: 0, y: 0, z: 100 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
    };

    // 1) No dentro da parede <= 400 cm (dist = 350 cm, dot = 0.60 >= 0.55 e < 0.72)
    // lineTrace bate na parede em x=120, no esta em (210, 280) => dist = 350 cm, dot = 210/350 = 0.60
    const closeRelaxed = selectMagicEyeTarget({
        camera,
        playerPos: { x: 0, y: 0, z: 100 },
        traceHit: { position: { x: 120, y: 0, z: 100 }, levelObjectKey: 'wall_01' },
        maxRadiusCm: 1800,
        minDot: 0.84,
        candidates: [
            {
                id: 'node.close_3m',
                label: 'Veio 3,5m',
                position: { x: 210, y: 280, z: 100 },
                promptDistance: 1050,
            },
        ],
    });
    assert.equal(closeRelaxed.target?.id, 'node.close_3m');
    assert.equal(closeRelaxed.target?.state, 'available');

    // 2) Faixa media/longa (400..1050 cm): dist = 1000 cm, dot = 0.76 (>= 0.72, < 0.84) => seleciona!
    const midRelaxed = selectMagicEyeTarget({
        camera,
        playerPos: { x: 0, y: 0, z: 100 },
        traceHit: { position: { x: 250, y: 0, z: 100 }, levelObjectKey: 'wall_02' },
        maxRadiusCm: 1800,
        minDot: 0.84,
        candidates: [
            {
                id: 'node.mid_10m',
                label: 'Veio 10m',
                position: { x: 760, y: 650, z: 100 }, // dist ~1000, dot ~0.76
                promptDistance: 1050,
            },
        ],
    });
    assert.equal(midRelaxed.target?.id, 'node.mid_10m');
    assert.equal(midRelaxed.target?.state, 'available');

    // 3) Faixa media/longa (400..1050 cm): dot = 0.60 (< 0.72) => NAO seleciona
    const midTooWide = selectMagicEyeTarget({
        camera,
        playerPos: { x: 0, y: 0, z: 100 },
        maxRadiusCm: 1800,
        minDot: 0.84,
        candidates: [
            {
                id: 'node.too_wide',
                label: 'Veio Fora do Cone',
                position: { x: 600, y: 800, z: 100 }, // dist = 1000, dot = 0.60
                promptDistance: 1050,
            },
        ],
    });
    assert.equal(midTooWide.target, null);

    // 4) Prioridade: matchedByTrace vence alvo mais perto sem traceHit
    const tracePriority = selectMagicEyeTarget({
        camera,
        playerPos: { x: 0, y: 0, z: 100 },
        traceHit: { position: { x: 900, y: 0, z: 100 }, levelObjectKey: 'ore_target' },
        maxRadiusCm: 1800,
        minDot: 0.84,
        candidates: [
            {
                id: 'node.near_untraced',
                label: 'Perto Sem Trace',
                position: { x: 300, y: 0, z: 100 },
                promptDistance: 1050,
            },
            {
                id: 'node.traced',
                label: 'No Trace',
                position: { x: 900, y: 0, z: 100 },
                levelObjectKey: 'ore_target',
                promptDistance: 1050,
            },
        ],
    });
    assert.equal(tracePriority.target?.id, 'node.traced');
});

test('viccs-ui/server/main.js: collectWorldEyeCandidates usa max(promptDistance, radius) e handleEyeTrigger informa distancia', () => {
    const src = fs.readFileSync(UI_MAIN_PATH, 'utf8');
    assert.match(
        src,
        /promptDistance:\s*Math\.max\(Number\(entry\.promptDistance\)\s*\|\|\s*0,\s*Number\(entry\.radius\)\s*\|\|\s*0,\s*0\)\s*\|\|\s*Number\(config\.eye\?\.radiusCm\)\s*\|\|\s*1800/,
    );
    assert.match(
        src,
        /Não foi possível interagir \(\$\{distM\} m \/ máx\. \$\{maxM\} m\) — verifique distância ou feche menus abertos\./,
    );
});

test('world-drop-bridge: node usa z+18 e closeAimDistM 10.5 m enquanto drop mantem z+28 e 2.8 m', () => {
    const events = createMockEvents();
    const hudEmits = [];
    const worldToScreenCalls = [];

    const bridge = createWorldDropBridge({
        events,
        camera: {
            worldToScreen: (pos) => {
                worldToScreenCalls.push({ ...pos });
                // Fora da retícula central para testar close-range aim puro
                return { x: 0.85, y: 0.80 };
            },
        },
        localPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
        emitToHud: (name, payload) => hudEmits.push({ name, payload }),
        setIntervalFn: () => 1,
        clearIntervalFn: () => {},
    });

    bridge.start();
    bridge.setItems([
        { id: 'node_10m', label: 'Veio 9.5m', kind: 'node', pos: { x: 950, y: 0, z: 0 } },
    ]);

    assert.ok(worldToScreenCalls.some((p) => p.x === 950 && p.y === 0 && p.z === 18), 'node deve projetar em z + 18');
    const nodeOut = hudEmits.at(-1).payload.items;
    assert.equal(nodeOut.length, 1);
    assert.equal(nodeOut[0].aimed, true, 'node a 9.5 m deve ser aimed com DEFAULT_NODE_CLOSE_AIM_DIST_M=10.5');

    // Drop comum continua com z + 28 e closeAimDistM 2.8 m
    worldToScreenCalls.length = 0;
    bridge.setItems([
        { id: 'drop_5m', label: 'Moeda Longe', kind: 'drop', pos: { x: 500, y: 0, z: 0 } },
    ]);
    assert.ok(worldToScreenCalls.some((p) => p.x === 500 && p.y === 0 && p.z === 28), 'drop deve manter z + 28');
    const dropOut = hudEmits.at(-1).payload.items;
    assert.equal(dropOut.length, 1);
    assert.equal(dropOut[0].aimed, false, 'drop a 5 m fora da mira deve continuar aimed=false (limite 2.8 m)');

    bridge.stop();
});
