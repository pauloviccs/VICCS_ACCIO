// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes de Regressão do Reteste 1.20.3.0.0.12j
// Cobre:
//  - hmp-blips kind:'marker' + areaId + sem fw:// em icon
//  - worldmap-bridge expondo 13 estações (alwaysVisible) e ocultando nós não descobertos
//  - viccs-ui/client/main.js propagando discoveredNodeIds
//  - buildPlayerBookPayload preservando lifeskillsView e statusText
//  - viccs-lifeskills/client/main.js e package.json (clientScripts, exports, hmp-blips)
//  - viccs-items/package.json declarando hmp-interact
//  - Zero ciclos no grafo de dependências
//  - viccs-builder adiando as 3 lojas até viccs-quests subir
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createLifeSkillsDatabase } = require('../resources/viccs-lifeskills/server/database');
const { createLifeSkillService } = require('../resources/viccs-lifeskills/server/service');
const { createWorldMapBridge } = require('../resources/viccs-ui/server/worldmap-bridge');
const { buildPlayerBookPayload } = require('../resources/viccs-ui/server/service');
const herbChain = require('../resources/viccs-lifeskills/server/chains/herbology-potions');
const mineChain = require('../resources/viccs-lifeskills/server/chains/mining-blacksmithing');
const woodChain = require('../resources/viccs-lifeskills/server/chains/woodcutting-carpentry');

const ALL_STATIONS = [...herbChain.getStations(), ...mineChain.getStations(), ...woodChain.getStations()];
const ALL_NODES = [...herbChain.getNodes(), ...mineChain.getNodes(), ...woodChain.getNodes()];

test('Frente A: publishStationBlips e discoverNode enviam kind="marker", areaId válido e sem fw:// em icon', async () => {
    const upserts = [];
    const blipsApi = {
        markers: {
            async upsert(raw) {
                if (raw.kind !== 'marker' && raw.kind !== 'circle') {
                    throw new TypeError('blip kind must be marker or circle');
                }
                upserts.push(raw);
            },
        },
    };
    const db = createLifeSkillsDatabase({ mysql: null });
    const svc = createLifeSkillService({ database: db, getBlipsApi: () => blipsApi });
    svc.registerStations(ALL_STATIONS);

    const pub = await svc.publishStationBlips(blipsApi);
    assert.equal(pub.ok, true);
    assert.equal(pub.published, ALL_STATIONS.length);
    for (const u of upserts) {
        assert.equal(u.kind, 'marker');
        assert.ok(u.areaId, 'areaId obrigatório');
        assert.ok(!String(u.icon || '').includes('://'), `icon de hmp-blips não pode conter fw:// (${u.icon})`);
    }

    upserts.length = 0;
    const disc = await svc.discoverNode({ id: 1, characterId: 50 }, ALL_NODES[0], { blipsApi });
    assert.equal(disc.ok, true);
    assert.equal(upserts.length, 1);
    assert.equal(upserts[0].kind, 'marker');
    assert.ok(upserts[0].areaId);
    assert.ok(!String(upserts[0].icon || '').includes('://'));
});

test('Frente A: worldmap-bridge expõe 13 estações públicas e bloqueia 12 nós não descobertos', async () => {
    const lsApi = {
        stations: {
            list: () => ALL_STATIONS,
            listNodes: () => ALL_NODES,
        },
        skills: {
            getDiscoveredNodeIds: async () => ['node_herb_hogwarts_courtyard'],
        },
    };
    const emitted = [];
    const player = {
        id: 1,
        connected: true,
        location: () => ({ areaId: 'Overland', position: { x: 387240, y: -513920, z: -83219 } }),
        emit(event, raw) {
            emitted.push({ event, data: typeof raw === 'string' ? JSON.parse(raw) : raw });
        },
    };
    const bridge = createWorldMapBridge({
        getOptApi: (name) => (name === 'viccs-lifeskills' ? lsApi : null),
        logger: { warn() {}, info() {} },
    });

    await bridge.syncPlayer(player, 'test');
    const pkt = emitted.find((e) => e.event === 'viccs:ui:worldmap:data');
    assert.ok(pkt, 'syncPlayer deve emitir viccs:ui:worldmap:data');
    const blips = pkt.data.custom || [];
    const stations = blips.filter((b) => b.id.startsWith('ls_station_'));
    const nodes = blips.filter((b) => b.id.startsWith('ls_node_'));
    assert.equal(stations.length, 13, 'deve expor todas as 13 estações');
    assert.equal(nodes.length, 1, 'deve expor APENAS o 1 nó descoberto (nunca os 11 ocultos)');
    assert.equal(nodes[0].nodeId, 'node_herb_hogwarts_courtyard');
    assert.ok(stations.every((s) => s.alwaysVisible === true && s.category === 'lifeskill'));
    assert.deepEqual(pkt.data.discoveredNodeIds, ['node_herb_hogwarts_courtyard']);

    const clientMain = fs.readFileSync(path.join(__dirname, '../resources/viccs-ui/client/main.js'), 'utf8');
    assert.match(clientMain, /discoveredNodeIds:\s*\[\]/);
    assert.match(clientMain, /worldMapState\.discoveredNodeIds\s*=/);
});

test('Frente B: buildPlayerBookPayload preserva lifeskillsView e statusText', () => {
    const view = { academicYear: 5, capForYear: 44, skills: [{ id: 'herbology', level: 10 }] };
    const payload = buildPlayerBookPayload({
        player: { id: 1, nickname: 'Teste' },
        character: { id: 10, first_name: 'Teste', last_name: 'G', house: 'Hufflepuff', academic_year: 5 },
        customPages: [
            {
                id: 'lifeskills',
                providerId: 'viccs-lifeskills:lifeskills',
                title: 'Ofícios & Artesanato',
                eyebrow: 'TRADE SKILLS • ACCIO',
                status: 'Fonte única de nível',
                lifeskillsView: view,
            },
        ],
    });
    const page = payload.pages.find((p) => p.id === 'lifeskills');
    assert.ok(page, 'página lifeskills deve existir');
    assert.deepEqual(page.lifeskillsView, view, 'lifeskillsView não pode ser descartado na whitelist');
    assert.equal(page.statusText, 'Fonte única de nível', 'status deve ser preservado em statusText');
});

test('Frente C/D: manifestos, clientScripts e zero ciclos entre recursos', () => {
    const lsPkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/viccs-lifeskills/package.json'), 'utf8'));
    assert.deepEqual(lsPkg.mafiahub.clientScripts, ['client/gather-vfx.js', 'client/main.js', 'client/procedural-nodes.js']);
    assert.ok(lsPkg.mafiahub.exports.includes('getDiscoveredNodeIds'));
    assert.ok(lsPkg.mafiahub.resourceDependencies.some((d) => d.name === 'hmp-blips'));
    assert.ok(fs.existsSync(path.join(__dirname, '../resources/viccs-lifeskills/client/main.js')));

    const itemsPkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../resources/viccs-items/package.json'), 'utf8'));
    assert.ok(itemsPkg.mafiahub.resourceDependencies.some((d) => d.name === 'hmp-interact'));

    const resDir = path.join(__dirname, '../resources');
    const graph = new Map();
    for (const d of fs.readdirSync(resDir, { withFileTypes: true })) {
        if (!d.isDirectory()) continue;
        const pj = path.join(resDir, d.name, 'package.json');
        if (!fs.existsSync(pj)) continue;
        const parsed = JSON.parse(fs.readFileSync(pj, 'utf8'));
        const deps = (parsed.mafiahub?.resourceDependencies || []).map((x) => x.name);
        graph.set(d.name, deps);
    }
    const visiting = new Set();
    const visited = new Set();
    const cycles = [];
    function dfs(u, stack) {
        if (visiting.has(u)) {
            cycles.push([...stack.slice(stack.indexOf(u)), u].join(' -> '));
            return;
        }
        if (visited.has(u)) return;
        visiting.add(u);
        for (const v of graph.get(u) || []) {
            if (graph.has(v)) dfs(v, [...stack, v]);
        }
        visiting.delete(u);
        visited.add(u);
    }
    for (const k of graph.keys()) dfs(k, [k]);
    assert.deepEqual(cycles, [], `ciclos detectados: ${cycles.join('; ')}`);

    const stationApp = fs.readFileSync(path.join(__dirname, '../resources/viccs-lifeskills/ui/station/app.js'), 'utf8');
    assert.match(stationApp, /addEventListener\(['"]lifeskill:station:result['"]/);
});

test('Frente C: viccs-builder adia lojas com itens ausentes até viccs-quests subir', () => {
    const shopsSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-builder/server/shops.js'), 'utf8');
    const mainSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-builder/server/main.js'), 'utf8');
    assert.match(shopsSrc, /pendingSyncIds/);
    assert.match(shopsSrc, /syncPendingToHmpShops/);
    assert.match(mainSrc, /areShopItemProvidersReady/);
    assert.match(mainSrc, /deferMissingItems/);
});
