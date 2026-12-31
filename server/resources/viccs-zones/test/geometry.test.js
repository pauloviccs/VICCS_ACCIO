'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const {
    computePolygonBounds,
    computePolygonAreaM2,
    computeZoneCentroid,
    isPointInPolyZone,
    isPointInBoxZone,
    isPointInSphereZone,
    isPointInZone,
    sampleRandomPointInPoly,
    sampleRandomPointInZone,
    normalizeZoneDefinition,
} = require('../shared/geometry');
const { SpatialHashGrid } = require('../server/spatial-grid');
const { createZoneManager } = require('../server/zone-manager');
const { createModifiersController } = require('../server/modifiers');
const {
    createProceduralEngine,
    pickWeightedVariant,
    rollLootTable,
    isTimeWindowActive,
} = require('../server/procedural-engine');
const defaultConfig = require('../config/default.json');

test('Ray-Casting detects interior, exterior, concavity notch and Z bounds on concave L-shaped polygon', () => {
    // Polígono côncavo em formato de "L": braço inferior (0..1000 x 0..400), braço esquerdo (0..400 x 0..1000)
    const lZone = normalizeZoneDefinition('concave_l', {
        label: 'Sala L',
        type: 'poly',
        minZ: -200,
        maxZ: 300,
        points: [
            { x: 0, y: 0 },
            { x: 1000, y: 0 },
            { x: 1000, y: 400 },
            { x: 400, y: 400 },
            { x: 400, y: 1000 },
            { x: 0, y: 1000 },
        ],
    });

    assert.equal(isPointInPolyZone({ x: 200, y: 200, z: 0 }, lZone), true);
    assert.equal(isPointInPolyZone({ x: 800, y: 200, z: 0 }, lZone), true);
    assert.equal(isPointInPolyZone({ x: 200, y: 800, z: 0 }, lZone), true);
    // Cavidade côncava (dentro da AABB, porém fora do polígono!)
    assert.equal(isPointInPolyZone({ x: 750, y: 750, z: 0 }, lZone), false);
    // Fora dos limites verticais minZ/maxZ
    assert.equal(isPointInPolyZone({ x: 200, y: 200, z: -250 }, lZone), false);
    assert.equal(isPointInPolyZone({ x: 200, y: 200, z: 350 }, lZone), false);

    // Área esperada: (10x4m) + (4x6m) = 64 m²
    assert.equal(computePolygonAreaM2(lZone.points), 64);
    const bounds = computePolygonBounds(lZone.points);
    assert.deepEqual(bounds, { minX: 0, maxX: 1000, minY: 0, maxY: 1000, width: 1000, height: 1000 });
});

test('BoxZone supports heading rotation and SphereZone supports 3D sphere vs 2D cylinder', () => {
    const box = normalizeZoneDefinition('rot_box', {
        type: 'box',
        center: { x: 1000, y: 1000, z: 0 },
        length: 1000,
        width: 200,
        heading: 45,
        minZ: -100,
        maxZ: 200,
    });

    // Ponto ao longo do eixo rotacionado 45 graus (~400cm de distância no quadrante +X/+Y)
    const diag = Math.cos(Math.PI / 4) * 400;
    assert.equal(isPointInBoxZone({ x: 1000 + diag, y: 1000 + diag, z: 50 }, box), true);
    // Ponto perpendicular a 45 graus a 300cm (> halfWidth 100cm)
    assert.equal(isPointInBoxZone({ x: 1000 - diag, y: 1000 + diag, z: 50 }, box), false);

    const sphere3D = normalizeZoneDefinition('sph_3d', {
        type: 'sphere',
        center: { x: 0, y: 0, z: 500 },
        radius: 300,
        useZ: true,
        minZ: 0,
        maxZ: 1000,
    });
    assert.equal(isPointInSphereZone({ x: 100, y: 100, z: 600 }, sphere3D), true);
    assert.equal(isPointInSphereZone({ x: 0, y: 0, z: 900 }, sphere3D), false); // dz=400 > radius=300
});

test('sampleRandomPointInPoly and sampleRandomPointInZone always generate interior points respecting spacing', () => {
    const uPoly = [
        { x: 0, y: 0 },
        { x: 1200, y: 0 },
        { x: 1200, y: 1200 },
        { x: 850, y: 1200 },
        { x: 850, y: 350 },
        { x: 350, y: 350 },
        { x: 350, y: 1200 },
        { x: 0, y: 1200 },
    ];
    const uZone = normalizeZoneDefinition('u_shape', {
        type: 'poly',
        minZ: 0,
        maxZ: 500,
        points: uPoly,
    });

    const sampled = [];
    for (let i = 0; i < 40; i += 1) {
        const pt = sampleRandomPointInPoly(uPoly);
        assert.ok(pt);
        assert.equal(isPointInPolyZone({ ...pt, z: 200 }, uZone), true);
        sampled.push(pt);
    }

    const spacedPoints = [];
    for (let i = 0; i < 6; i += 1) {
        const pt = sampleRandomPointInZone(uZone, spacedPoints, 150);
        assert.ok(pt);
        assert.equal(isPointInZone(pt, uZone, 0), true);
        spacedPoints.push(pt);
    }
});

test('SpatialHashGrid indexes zones by virtualWorld and queries adjacent cells accurately', () => {
    const grid = new SpatialHashGrid(5000);
    const z1 = normalizeZoneDefinition('z_main', {
        type: 'sphere',
        virtualWorld: 0,
        center: { x: 2000, y: 2000, z: 0 },
        radius: 600,
    });
    const z2 = normalizeZoneDefinition('z_vw', {
        type: 'sphere',
        virtualWorld: 42,
        center: { x: 2000, y: 2000, z: 0 },
        radius: 600,
    });
    grid.upsertZone(z1);
    grid.upsertZone(z2);

    assert.deepEqual(grid.queryPoint(2100, 2100, 0).map((z) => z.zoneId), ['z_main']);
    assert.deepEqual(grid.queryPoint(2100, 2100, 42).map((z) => z.zoneId), ['z_vw']);
    assert.deepEqual(grid.queryNearby(5500, 2000, 0, 1).map((z) => z.zoneId), ['z_main']);
});

test('ZoneManager emits enter/exit events, enforces floorId/virtualWorld and throttles entry banner cooldown', () => {
    const emitted = [];
    const clientEmits = [];
    const events = {
        emit: (name, payload) => emitted.push({ name, payload }),
    };

    const zm = createZoneManager({
        config: {
            ...defaultConfig,
            engine: { ...defaultConfig.engine, bannerCooldownMs: 60000 },
        },
        events,
        database: null,
        logger: null,
    });

    zm.loadInitialZones({
        great_hall_upper: {
            label: 'Galeria do Salão Principal',
            type: 'box',
            virtualWorld: 0,
            floorId: 2,
            minZ: 400,
            maxZ: 1200,
            center: { x: 1000, y: 1000, z: 800 },
            length: 1000,
            width: 1000,
            heading: 0,
            banner: { enabled: true, title: 'Galeria Superior', dangerLevel: 'safe', durationMs: 4000 },
        },
    });

    const player = {
        id: 7,
        connected: true,
        virtualWorld: 0,
        position: { x: 1000, y: 1000, z: 600 },
        emit: (ev, data) => clientEmits.push({ ev, data: JSON.parse(data) }),
    };

    // Floor diferente -> não entra
    zm.setPlayerFloorHint(7, 1);
    zm.tickPlayers([player]);
    assert.equal(zm.isPlayerInside(7, 'great_hall_upper'), false);

    // Floor correto -> entra e exibe banner
    zm.setPlayerFloorHint(7, 2);
    zm.tickPlayers([player]);
    assert.equal(zm.isPlayerInside(7, 'great_hall_upper'), true);
    assert.equal(emitted.some((e) => e.name === 'viccs:zones:enter'), true);
    assert.equal(clientEmits.filter((e) => e.ev === 'viccs:zones:showBanner').length, 1);

    // Sai e entra imediatamente -> cooldown impede spam do banner
    player.position = { x: 9000, y: 9000, z: 600 };
    zm.tickPlayers([player]);
    assert.equal(emitted.some((e) => e.name === 'viccs:zones:exit'), true);

    player.position = { x: 1000, y: 1000, z: 600 };
    zm.tickPlayers([player]);
    assert.equal(clientEmits.filter((e) => e.ev === 'viccs:zones:showBanner').length, 1);
});

test('Modifiers enforce pvpAllowed=false via hmp-pvp rule and block forbidden spell categories', () => {
    const handlers = new Map();
    const notifications = [];
    const forceStops = [];
    let pvpRule = null;

    const zm = createZoneManager({
        config: defaultConfig,
        events: { emit: () => {} },
        database: null,
        logger: null,
    });
    zm.loadInitialZones({
        sanctuary: {
            label: 'Ala Hospitalar',
            type: 'sphere',
            center: { x: 0, y: 0, z: 0 },
            radius: 1000,
            minZ: -500,
            maxZ: 500,
            rules: {
                pvpAllowed: false,
                allowBroomFlight: false,
                blockedSpellCategories: ['unforgivable', 'damage'],
                manaRegenMultiplier: 1.5,
                allowedHouses: ['ravenclaw'],
            },
        },
    });

    const p1 = {
        id: 1,
        connected: true,
        virtualWorld: 0,
        house: 'gryffindor',
        position: { x: 0, y: 0, z: 0 },
        emit: (ev, raw) => {
            if (ev === 'viccs:spells:forceStop') forceStops.push(JSON.parse(raw));
        },
    };
    zm.tickPlayers([p1]);

    const mod = createModifiersController({
        resourceName: 'viccs-zones',
        config: defaultConfig,
        zoneManager: zm,
        events: {
            on: (ev, fn) => handlers.set(ev, fn),
            emit: () => {},
        },
        getOptApi: (name) => {
            if (name === 'hmp-pvp') {
                return {
                    policy: {
                        register: (rule) => {
                            if (!pvpRule || rule?.id === 'viccs-zones:pvp-guard') pvpRule = rule;
                            return () => {};
                        },
                    },
                };
            }
            if (name === 'viccs-ui') {
                return { notify: (_p, msg) => notifications.push(msg) };
            }
            return null;
        },
        resolveOnlinePlayer: (id) => (Number(id) === 1 ? p1 : null),
    });

    mod.register();
    assert.ok(pvpRule);
    assert.deepEqual(pvpRule.decide({ casterId: 1, victimId: 99 }), { allow: false });

    // Conjuração de Confringo (damage) dentro da zona bloqueada
    handlers.get('hmp:spells:cast')({ player: p1, spell: 'Confringo' });
    assert.equal(forceStops.length, 1);
    assert.equal(forceStops[0].reason, 'zone_blocked');
    assert.equal(notifications.length, 1);
});

test('ProceduralEngine spawns grounded mobs and harvestable spell resource nodes with weighted loot', async () => {
    const emitted = [];
    const interactNodes = new Map();
    const spawnedNpcs = [];
    const givenItems = [];

    const zm = createZoneManager({
        config: defaultConfig,
        events: { emit: (n, p) => emitted.push({ n, p }) },
        database: null,
        logger: null,
    });
    zm.loadInitialZones(defaultConfig.zones);

    const player = {
        id: 10,
        connected: true,
        virtualWorld: 0,
        position: { x: -41000, y: 20500, z: -85296 },
        emit: () => {},
        inventory: {
            patch: (ops, _opts, cb) => {
                for (const op of ops) givenItems.push(op);
                if (typeof cb === 'function') cb(null, { revision: 1, rows: ops.length });
            },
        },
    };
    zm.tickPlayers([player]);

    const engine = createProceduralEngine({
        resourceName: 'viccs-zones',
        config: { ...defaultConfig, engine: { ...defaultConfig.engine, groundTraceTimeoutMs: 50 } },
        zoneManager: zm,
        events: { emit: (n, p) => emitted.push({ n, p }) },
        getOptApi: (name) => {
            if (name === 'hmp-npcs') {
                return {
                    catalog: { has: () => true },
                    spawn: (input) => {
                        const npc = { id: 500 + spawnedNpcs.length, ...input };
                        spawnedNpcs.push(npc);
                        return npc;
                    },
                    destroy: () => true,
                    setVirtualWorld: () => true,
                    movement: { along: () => true, setIdle: () => true },
                };
            }
            if (name === 'hmp-interact') {
                return {
                    register: (def) => {
                        interactNodes.set(def.id, def);
                        return () => interactNodes.delete(def.id);
                    },
                };
            }
            if (name === 'hmp-world') {
                return { environment: { state: () => ({ hour: 22 }) } };
            }
            if (name === 'viccs-ui') {
                return { notify: () => {}, audioCue: () => {} };
            }
            return null;
        },
        resolveOnlinePlayer: (id) => (Number(id) === 10 ? player : null),
        rng: () => 0.1,
    });

    // Roda 6 ciclos curtos para popular ambos spawners + nós
    for (let i = 0; i < 6; i += 1) {
        await engine.tickProcedural([player]);
    }

    const stats = engine.getZoneRuntimeStats('forbidden_forest_spider_hollow');
    assert.equal(stats.active, true);
    assert.ok(spawnedNpcs.length >= 1);
    assert.ok(interactNodes.size >= 1);

    // Morte de mob concede loot + evento após confirmação assíncrona do patch
    engine.onNpcDied(spawnedNpcs[0].id, player);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(emitted.some((e) => e.n === 'viccs:zones:proceduralMobKilled'), true);
    assert.ok(givenItems.length >= 1);
    assert.ok(givenItems.every((op) => op.op === 'give' && Boolean(op.itemId) && !('name' in op)));

    // Extração mágica de veio (2 golpes com Diffindo) + validação ID <= 64 chars e model oficial UE .Name/_C
    const firstNode = Array.from(interactNodes.values())[0];
    assert.ok(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/.test(firstNode.id), `nodeId inválido para hmp-interact: ${firstNode.id}`);
    assert.match(firstNode.object.model, /\.[A-Za-z0-9_]+$/);
    const snapBeforeHarvest = engine.getActiveNodesSnapshot();
    assert.ok(snapBeforeHarvest.nodes.some((n) => n.kind === 'resource'));
    assert.ok(snapBeforeHarvest.nodes.some((n) => n.kind === 'mob'));
    player.position = { ...firstNode.position };
    assert.equal(engine.handleSpellCastOnNodes({ player, spell: 'Diffindo' }), false);
    assert.equal(emitted.some((e) => e.n === 'viccs:zones:resourceHarvested'), false);
    firstNode.handler({ player });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(emitted.some((e) => e.n === 'viccs:zones:resourceHarvested'), true);

    assert.equal(isTimeWindowActive('night', 23), true);
    assert.equal(isTimeWindowActive('day', 23), false);
    assert.equal(pickWeightedVariant([{ weight: 10, itemId: 'a' }], () => 0.5).itemId, 'a');
    assert.equal(rollLootTable([{ itemId: 'x', chance: 1, min: 2, max: 2 }], () => 0.1)[0].amount, 2);
});

test('Client contracts preserve Web.focusView release, avoid Input global, and CEF UI initializes cleanly', () => {
    const clientMain = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const debugRenderer = fs.readFileSync(path.join(__dirname, '../client/debug-renderer.js'), 'utf8');
    const uiApp = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8');
    const uiIndex = fs.readFileSync(path.join(__dirname, '../ui/index.html'), 'utf8');
    const uiOverlay = fs.readFileSync(path.join(__dirname, '../ui/overlay.html'), 'utf8');

    assert.doesNotMatch(clientMain, /\bInput\.showCursor\b/);
    assert.doesNotMatch(clientMain, /\?layer=/);
    assert.doesNotMatch(debugRenderer, /\bInput\.showCursor\b/);
    assert.match(clientMain, /Web\.focusView\(dashboardView,\s*true\)/);
    assert.match(clientMain, /Web\.focusView\(dashboardView,\s*false\)/);
    assert.match(uiIndex, /data-layer="dashboard"/);
    assert.match(uiOverlay, /data-layer="overlay"/);
    assert.match(uiApp, /global\.callEvent/);
    assert.match(debugRenderer, /Camera\.worldToScreen/);
    assert.match(debugRenderer, /Camera\.screenToRay/);
    assert.match(debugRenderer, /World\.lineTrace/);

    // Testa inicialização limpa de ui/app.js em sandbox DOM leve
    const elements = new Map();
    const makeEl = (id) => ({
        id,
        value: '',
        checked: false,
        textContent: '',
        innerHTML: '',
        className: '',
        dataset: {},
        childElementCount: 0,
        classList: { add: () => {}, remove: () => {}, toggle: () => {} },
        setAttribute: () => {},
        addEventListener: () => {},
        appendChild: () => {},
        prepend: () => {},
        querySelector: () => makeEl('sub'),
        querySelectorAll: () => [],
        getContext: () => ({ setTransform: () => {}, clearRect: () => {}, beginPath: () => {}, stroke: () => {}, arc: () => {}, fill: () => {}, moveTo: () => {}, lineTo: () => {}, fillText: () => {}, fillRect: () => {}, strokeRect: () => {}, measureText: () => ({ width: 120 }), save: () => {}, restore: () => {}, setLineDash: () => {} }),
    });

    const emittedToClient = [];
    const windowObj = {
        location: { search: '' },
        innerWidth: 1280,
        innerHeight: 720,
        devicePixelRatio: 1,
        addEventListener: () => {},
        callEvent: (ev, payload) => emittedToClient.push({ ev, payload }),
        ViccsOrnaments: {
            injectFrameCorners: () => {},
            createDivider: () => makeEl('div'),
            applyHouseTheme: () => {},
        },
    };
    windowObj.window = windowObj;

    const documentObj = {
        readyState: 'complete',
        body: { dataset: { layer: 'dashboard' } },
        getElementById: (id) => {
            if (!elements.has(id)) elements.set(id, makeEl(id));
            return elements.get(id);
        },
        createElement: (tag) => makeEl(tag),
        createTextNode: (txt) => ({ textContent: txt }),
        querySelectorAll: () => [],
        addEventListener: () => {},
    };

    const centroid = computeZoneCentroid(defaultConfig.zones.forbidden_forest_spider_hollow);
    assert.ok(Number.isFinite(centroid.x) && Number.isFinite(centroid.y));

    vm.runInNewContext(uiApp, {
        window: windowObj,
        document: documentObj,
        URLSearchParams,
        setTimeout,
        clearTimeout,
    });

    assert.equal(emittedToClient.some((m) => m.ev === 'ready'), true);
});

test('registerCommands wires chatCommand event to router.handle and opens /poly for staff', async () => {
    const { registerCommands } = require('../server/commands');
    const eventHandlers = new Map();
    const openedFor = [];

    const mockHmp = {
        command: {
            createRouter() {
                const map = new Map();
                return {
                    register(name, spec, handler) {
                        map.set(name, { spec, handler });
                    },
                    async handle(player, _msg, cmd, args) {
                        const entry = map.get(String(cmd || '').toLowerCase());
                        if (!entry) return false;
                        const ok = await entry.spec.guard({ player });
                        if (ok === true) {
                            await entry.handler({ player, args: args || [], reply: () => {} });
                        }
                        return true;
                    },
                };
            },
        },
    };

    registerCommands({
        hmp: mockHmp,
        events: { on: (ev, fn) => eventHandlers.set(ev, fn) },
        config: defaultConfig,
        zoneManager: { listZones: () => [] },
        eventsApi: { openDashboardForPlayer: async (p) => openedFor.push(p.id) },
        hasDashboardAccess: async () => ({ allowed: true }),
    });

    assert.equal(typeof eventHandlers.get('chatCommand'), 'function');
    await eventHandlers.get('chatCommand')({ id: 4 }, '/poly', 'poly', []);
    assert.deepEqual(openedFor, [4]);
});

test('DebugRenderer clips near-plane segments at negative HL Overland Z and constants include all 39 hmp-npcs entities', () => {
    const debug = require('../client/debug-renderer');
    const { ARCHETYPE_PRESETS, RESOURCE_PROP_PRESETS } = require('../shared/constants');

    assert.ok(ARCHETYPE_PRESETS.length >= 39);
    assert.ok(ARCHETYPE_PRESETS.some((a) => a.id === 'Spider_Venomous'));
    assert.ok(ARCHETYPE_PRESETS.some((a) => a.id === 'Ranrak'));
    assert.ok(ARCHETYPE_PRESETS.some((a) => a.id === 'Goblin_Chieftain'));
    assert.ok(RESOURCE_PROP_PRESETS.some((r) => r.itemId === 'moonstone'));
    assert.ok(RESOURCE_PROP_PRESETS.some((r) => r.itemId === 'horklump_juice'));

    const zone = defaultConfig.zones.forbidden_forest_spider_hollow;
    const camInsideZone = {
        position: { x: -41000, y: 20500, z: -85120 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
    };
    const frame = debug.buildProjectedDebugFrame(zone, null, camInsideZone);
    assert.equal(frame.active, true);
    assert.ok(frame.edges.length > 0, 'Deve recortar e desenhar arestas mesmo com câmera dentro da zona');
    assert.equal(frame.heightMismatch, false);

    // Projeção de nodes procedurais (recurso + mob)
    const nodesFrame = debug.buildProjectedDebugFrame(zone, null, camInsideZone, [
        {
            kind: 'resource',
            id: 'vz_1',
            zoneId: zone.zoneId,
            label: 'Pedra da Lua',
            itemId: 'moonstone',
            hitsRemaining: 2,
            hitsRequired: 2,
            position: { x: -40200, y: 20500, z: -85280 },
        },
        {
            kind: 'mob',
            id: 'mob_1',
            zoneId: zone.zoneId,
            label: 'Aranha Venenosa',
            archetypeId: 'Spider_Venomous',
            level: 18,
            position: { x: -40400, y: 20600, z: -85280 },
        },
    ]);
    assert.equal(nodesFrame.nodes.length, 2);
    assert.equal(nodesFrame.nodes.every((n) => n.onScreen === true), true);

    // Verifica contratos de Noclip 3D + Dropdown Customizado CEF (tokens.css + ornaments.js)
    const clientMain = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const uiIndex = fs.readFileSync(path.join(__dirname, '../ui/index.html'), 'utf8');
    const tokensCss = fs.readFileSync(path.join(__dirname, '../../viccs-ui/ui/tokens.css'), 'utf8');
    const ornamentsJs = fs.readFileSync(path.join(__dirname, '../../viccs-ui/ui/ornaments.js'), 'utf8');
    const zonesCss = fs.readFileSync(path.join(__dirname, '../ui/styles.css'), 'utf8');
    assert.match(clientMain, /setFlyMode/);
    assert.match(clientMain, /viccs:zones:setNodesInspector/);
    assert.match(uiIndex, /btn-fly-mode/);
    assert.match(uiIndex, /chk-show-nodes/);
    assert.match(tokensCss, /\.viccs-select-menu/);
    assert.match(tokensCss, /margin:\s*6px auto/);
    assert.match(zonesCss, /#banner-divider\s*\{/);
    assert.match(zonesCss, /white-space:\s*nowrap/);
    assert.match(ornamentsJs, /enhanceSelects/);

    // Valida traceGroundZAt ignorando copa de árvore (Tree/Foliage) até atingir terreno real
    const debugCtx = {
        World: {
            lineTrace: (start) => {
                if (start.z > -84100) {
                    return { hit: true, position: { x: start.x, y: start.y, z: -84000 }, actor: { name: 'SM_Tree_Pine_A' } };
                }
                return { hit: true, position: { x: start.x, y: start.y, z: -84960 }, actor: { name: 'LandscapeTerrain' } };
            },
        },
        module: { exports: {} },
    };
    const debugSrc = fs.readFileSync(path.join(__dirname, '../client/debug-renderer.js'), 'utf8');
    vm.runInNewContext(debugSrc, debugCtx);
    assert.equal(debugCtx.module.exports.traceGroundZAt(400000, -490000, -83000, -90000), -84960);
});


test('1.64.1.0.0.6r viccs-zones: Voo Noclip oculta personagem via LocalPlayer.setVisibility e ViccsCore.noclip', () => {
    const clientMain = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const serverEvents = fs.readFileSync(path.join(__dirname, '../server/events.js'), 'utf8');
    assert.match(clientMain, /setFlyLocallyHidden\(true\)/);
    assert.match(clientMain, /setFlyLocallyHidden\(false\)/);
    assert.match(clientMain, /LocalPlayer\??\.setVisibility\?\.\(!hidden\)/);
    assert.match(clientMain, /viccs:core:noclipLanded/);
    assert.match(serverEvents, /viccsCore\??\.noclip\??\.enter/);
    assert.match(serverEvents, /viccsCore\??\.noclip\??\.exit/);
    assert.equal(/player\.stateInfo\??\.setInvulnerableToDamage/.test(serverEvents), false);
});

test('1.17.4.0.0.7e viccs-zones: ESC no PolyZone Studio fecha painel CEF e notifica viccs:ui:overlayClosed', () => {
    const zonesUiApp = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8');
    const zonesClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.match(zonesUiApp, /if \(ev\.key === 'Escape'\)/);
    assert.match(zonesUiApp, /emitToClient\('viccs:zones:close', \{\}\)/);
    assert.match(zonesClient, /Events\.emit\('viccs:ui:overlayClosed'/);
});
