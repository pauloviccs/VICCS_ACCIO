// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes da Frente D (Camada "Nós Descobertos" no Mapa)
// Arquivo: server/tests/fix-3012q-worldmap-nodes.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { createWorldMapBridge } = require('../resources/viccs-ui/server/worldmap-bridge');
const Proj = require('../resources/viccs-ui/ui/worldmap/projection');

const WORLDMAP_DIR = path.resolve(__dirname, '../resources/viccs-ui/ui/worldmap');
const LIFESKILL_ASSETS = path.resolve(__dirname, '../resources/viccs-ui/ui/assets/hl/lifeskills');
const FW_LS_PREFIX = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

function makePlayer(id, extra = {}) {
    const emitted = [];
    return {
        id,
        connected: true,
        location: () => ({ areaId: 'Overland', position: { x: 387240, y: -513920, z: -83219 } }),
        emit(event, raw) {
            emitted.push({ event, data: typeof raw === 'string' ? JSON.parse(raw) : raw });
        },
        _emitted: emitted,
        ...extra,
    };
}

test('worldmap-bridge: nós estáticos e procedurais em category="nodes" com zero radar global', async () => {
    const station = {
        id: 'st_carpentry_1',
        label: 'Bancada de Carpintaria',
        mapId: 'Overland',
        position: { x: 387240, y: -513920, z: -83219 },
        icon: `${FW_LS_PREFIX}UI_T_Sanc_ChoppingStation.png`,
        tier: 1,
    };
    const staticNodes = [
        {
            id: 'node_static_wood',
            label: 'Freixo do Pátio',
            skillId: 'woodcutting',
            mapId: 'Overland',
            tier: 1,
            position: { x: 387300, y: -513900, z: -83200 },
        },
        {
            id: 'node_static_hidden',
            label: 'Erva Oculta',
            skillId: 'herbology',
            mapId: 'Overland',
            tier: 1,
            position: { x: 387400, y: -513800, z: -83200 },
        },
    ];
    const procByPlayer = new Map([
        [1, [
            {
                id: 'node_proc_ash_p1',
                label: 'Freixo Silvestre',
                skillId: 'woodcutting',
                mapId: 'Overland',
                tier: 1,
                position: { x: 387500, y: -513700, z: -83200 },
                metadata: { procedural: true },
            },
            {
                id: 'node_proc_stone_p1',
                label: 'Rocha de Pedra Bruta',
                skillId: 'mining',
                mapId: 'Overland',
                tier: 1,
                position: { x: 387550, y: -513720, z: -83200 },
                metadata: { procedural: true },
            },
        ]],
        [2, [
            {
                id: 'node_proc_herb_p2',
                label: 'Ditamno Silvestre',
                skillId: 'herbology',
                mapId: 'Overland',
                tier: 1,
                position: { x: 387600, y: -513600, z: -83200 },
                metadata: { procedural: true },
            },
            {
                id: 'node_proc_unknown_p2',
                label: 'Recurso Misterioso',
                skillId: 'alchemy_mystery',
                mapId: 'Overland',
                tier: 2,
                position: { x: 387650, y: -513620, z: -83200 },
                metadata: { procedural: true },
            },
        ]],
        [3, []],
    ]);

    const lsApi = {
        stations: {
            list: () => [station],
            listNodes: () => staticNodes,
            listProceduralNodes: async (player) => procByPlayer.get(player.id) || [],
        },
        skills: {
            getDiscoveredNodeIds: async (player) => (player.id === 1 ? ['node_static_wood'] : []),
        },
    };

    const bridge = createWorldMapBridge({
        getOptApi: (name) => (name === 'viccs-lifeskills' ? lsApi : null),
        logger: { warn() {}, info() {} },
    });

    const p1 = makePlayer(1);
    const p2 = makePlayer(2);
    const p3 = makePlayer(3);
    await bridge.syncPlayer(p1);
    await bridge.syncPlayer(p2);
    await bridge.syncPlayer(p3);

    const d1 = p1._emitted.find((e) => e.event === 'viccs:ui:worldmap:data').data;
    const d2 = p2._emitted.find((e) => e.event === 'viccs:ui:worldmap:data').data;
    const d3 = p3._emitted.find((e) => e.event === 'viccs:ui:worldmap:data').data;

    // Estações permanecem category: 'lifeskill', kind: 'station', alwaysVisible: true
    for (const d of [d1, d2, d3]) {
        const st = d.custom.filter((b) => b.kind === 'station');
        assert.equal(st.length, 1);
        assert.equal(st[0].category, 'lifeskill');
        assert.equal(st[0].alwaysVisible, true);
    }

    // Player 1: vê apenas static wood + seus 2 procedurais (zero vazamento de P2 ou static_hidden)
    const n1 = d1.custom.filter((b) => b.category === 'nodes');
    assert.deepEqual(
        n1.map((b) => b.nodeId).sort(),
        ['node_proc_ash_p1', 'node_proc_stone_p1', 'node_static_wood']
    );
    assert.ok(n1.every((b) => b.kind === 'node' && b.alwaysVisible === false && b.requiresDiscovery === true));
    assert.ok(d1.discoveredNodeIds.includes('node_static_wood'));
    assert.ok(d1.discoveredNodeIds.includes('node_proc_ash_p1'));
    assert.ok(d1.discoveredNodeIds.includes('node_proc_stone_p1'));
    assert.ok(!d1.discoveredNodeIds.includes('node_proc_herb_p2'));
    assert.ok(!d1.discoveredNodeIds.includes('node_static_hidden'));

    // Verifica ícones raw HL por skillId em P1 e P2 + existência em disco
    const byId1 = new Map(n1.map((b) => [b.nodeId, b]));
    assert.equal(byId1.get('node_proc_ash_p1').icon, `${FW_LS_PREFIX}UI_T_WoodResource.png`);
    assert.equal(byId1.get('node_proc_ash_p1').skillLabel, 'Corte de Madeira');
    assert.equal(byId1.get('node_proc_stone_p1').icon, `${FW_LS_PREFIX}UI_T_Moonstone.png`);
    assert.equal(byId1.get('node_proc_stone_p1').skillLabel, 'Mineração');

    // Player 2: vê apenas os 2 procedurais dele (zero vazamento de P1)
    const n2 = d2.custom.filter((b) => b.category === 'nodes');
    assert.deepEqual(
        n2.map((b) => b.nodeId).sort(),
        ['node_proc_herb_p2', 'node_proc_unknown_p2']
    );
    const byId2 = new Map(n2.map((b) => [b.nodeId, b]));
    assert.equal(byId2.get('node_proc_herb_p2').icon, `${FW_LS_PREFIX}UI_T_Dittany.png`);
    assert.equal(byId2.get('node_proc_herb_p2').skillLabel, 'Herbologia');
    assert.equal(byId2.get('node_proc_unknown_p2').icon, `${FW_LS_PREFIX}UI_T_Category_Forage.png`);

    // Player 3: zero nós descobertos e zero radar global
    assert.equal(d3.custom.filter((b) => b.category === 'nodes').length, 0);
    assert.deepEqual(d3.discoveredNodeIds, []);

    // Todos os arquivos PNG referenciados existem em ui/assets/hl/lifeskills/
    for (const file of ['UI_T_WoodResource.png', 'UI_T_Moonstone.png', 'UI_T_Dittany.png', 'UI_T_Category_Forage.png']) {
        assert.ok(fs.existsSync(path.join(LIFESKILL_ASSETS, file)), `Asset ausente: ${file}`);
    }
});

test('worldmap UI: camada nodes, filtro sem truncamento, zero emoji e zero backdrop-filter', () => {
    const html = fs.readFileSync(path.join(WORLDMAP_DIR, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(WORLDMAP_DIR, 'styles.css'), 'utf8');
    const js = fs.readFileSync(path.join(WORLDMAP_DIR, 'app.js'), 'utf8');

    assert.match(html, /data-cat="nodes"/);
    assert.match(html, /Nós Descobertos/);
    assert.match(html, /id="wm-cnt-nodes"/);

    assert.match(js, /'nodes'/);
    assert.match(js, /nodes:\s*'Nós Descobertos'/);
    assert.match(js, /function isDirectIconUrl/);
    assert.match(js, /semanticCat === 'nodes'/);
    assert.doesNotMatch(js, /Math\.min\(210,/);
    assert.doesNotMatch(js, /ctx\.fillText\(txt,\s*sx,\s*ly \+ 9,\s*200\)/);

    assert.match(css, /\.wm-filter-btn\s*\{[^}]*white-space:\s*nowrap/s);
    assert.doesNotMatch(css, /\.wm-legend-name\s*\{[^}]*text-overflow:\s*ellipsis/s);
    assert.doesNotMatch(css, /\.wm-legend-sub\s*\{[^}]*text-overflow:\s*ellipsis/s);

    for (const [name, src] of [['index.html', html], ['styles.css', css], ['app.js', js]]) {
        assert.doesNotMatch(src, /backdrop-filter|backdropFilter/i, `backdrop-filter proibido em ${name}`);
        assert.equal(src.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu), null, `Emoji proibido em ${name}`);
    }
});

test('worldmap app.js: filtra "nodes", protege não descobertos e exibe nome completo/ícone HL/rota no card', () => {
    const elements = new Map();
    const makeEl = (id = '', tag = 'div') => {
        const classes = new Set();
        const listeners = {};
        const el = {
            id,
            tagName: tag.toUpperCase(),
            dataset: {},
            style: {},
            children: [],
            textContent: '',
            _innerHTML: '',
            get innerHTML() { return el._innerHTML; },
            set innerHTML(v) {
                el._innerHTML = String(v);
                if (el._innerHTML === '') el.children.length = 0;
            },
            src: '',
            value: '',
            clientWidth: 1000,
            clientHeight: 700,
            width: 1000,
            height: 700,
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (c, force) => {
                    const add = force === undefined ? !classes.has(c) : Boolean(force);
                    if (add) classes.add(c);
                    else classes.delete(c);
                    return add;
                },
                contains: (c) => classes.has(c),
            },
            appendChild(child) {
                el.children.push(child);
                return child;
            },
            append(...items) {
                el.children.push(...items);
            },
            remove() {},
            addEventListener(type, fn) {
                (listeners[type] ||= []).push(fn);
            },
            dispatch(type, ev = {}) {
                for (const fn of listeners[type] || []) fn(ev);
            },
            querySelectorAll: () => [],
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 700 }),
            getContext: () => ctx2d,
        };
        if (id) elements.set(id, el);
        return el;
    };

    const drawnTexts = [];
    const ctx2d = {
        setTransform() {},
        fillRect() {},
        strokeRect() {},
        beginPath() {},
        rect() {},
        clip() {},
        arc() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        setLineDash() {},
        drawImage() {},
        measureText: (t) => ({ width: String(t).length * 7 }),
        strokeText() {},
        fillText(text, x, y, maxW) {
            drawnTexts.push({ text: String(text), x, y, maxW });
        },
    };

    const filterBtns = ['all', 'lifeskill', 'nodes'].map((cat) => {
        const b = makeEl('', 'button');
        b.dataset.cat = cat;
        return b;
    });
    const regionBtns = ['overland'].map((mapId) => {
        const b = makeEl('', 'button');
        b.dataset.mapId = mapId;
        return b;
    });

    for (const id of [
        'wm-canvas', 'wm-shell', 'wm-inspector', 'wm-divider-host', 'wm-house-emblem',
        'wm-region-tabs', 'wm-map-title', 'wm-floor-bar', 'wm-legend-list',
        'wm-cnt-all', 'wm-cnt-quest', 'wm-cnt-npc', 'wm-cnt-shop', 'wm-cnt-travel',
        'wm-cnt-landmark', 'wm-cnt-danger', 'wm-cnt-house', 'wm-cnt-magic',
        'wm-cnt-potion', 'wm-cnt-lifeskill', 'wm-cnt-nodes', 'wm-cnt-player',
        'wm-waypoint-pill', 'wm-waypoint-text', 'wm-insp-icon', 'wm-insp-cat',
        'wm-insp-title', 'wm-insp-desc', 'wm-insp-meta', 'wm-insp-route', 'wm-insp-teleport',
        'wm-scale-line', 'wm-scale-label', 'wm-coords-label',
    ]) {
        makeEl(id);
    }

    const windowListeners = {};
    const emitted = [];
    const doc = {
        body: makeEl('__body__'),
        documentElement: { setAttribute() {} },
        activeElement: null,
        getElementById: (id) => elements.get(id) || null,
        createElement: (tag) => makeEl('', tag),
        createDocumentFragment: () => {
            const frag = { children: [], appendChild(c) { frag.children.push(c); } };
            return frag;
        },
        querySelectorAll(sel) {
            if (sel === '.wm-filter-btn') return filterBtns;
            if (sel === '.wm-region-btn') return regionBtns;
            return [];
        },
    };

    const sandbox = {
        window: null,
        document: doc,
        console,
        setTimeout,
        clearTimeout,
        devicePixelRatio: 1,
        ViccsWorldMapProjection: Proj,
        ViccsWorldMapTileLayer: null,
        Image: class MockImg {
            constructor() {
                this.complete = true;
                this.naturalWidth = 64;
                this.naturalHeight = 64;
                this.src = '';
            }
        },
        addEventListener(type, fn) {
            (windowListeners[type] ||= []).push(fn);
        },
        callEvent(name, payload) {
            emitted.push({ name, payload: JSON.parse(payload) });
        },
    };
    sandbox.window = sandbox;

    const appCode = fs.readFileSync(path.join(WORLDMAP_DIR, 'app.js'), 'utf8');
    vm.runInNewContext(appCode, sandbox, { filename: 'app.js' });

    const fire = (type, data) => {
        for (const fn of windowListeners[type] || []) fn({ detail: data });
    };

    fire('viccs:ui:worldmap:open', {
        mapId: 'overland',
        playerAreaId: 'Overland',
        playerPos: { x: 387240, y: -513920, z: -83219 },
        discoveredNodeIds: ['node_ash_1', 'node_stone_1'],
        custom: [
            {
                id: 'ls_station_1',
                label: 'Bancada de Carpintaria',
                category: 'lifeskill',
                kind: 'station',
                alwaysVisible: true,
                areaId: 'Overland',
                position: { x: 387240, y: -513920, z: -83219 },
                icon: `${FW_LS_PREFIX}UI_T_Sanc_ChoppingStation.png`,
            },
            {
                id: 'ls_node_ash_1',
                nodeId: 'node_ash_1',
                label: 'Freixo Silvestre',
                category: 'nodes',
                kind: 'node',
                skillId: 'woodcutting',
                skillLabel: 'Corte de Madeira',
                tierLabel: 'T1',
                description: 'Nó de Corte de Madeira (Silvestre) · T1',
                alwaysVisible: false,
                requiresDiscovery: true,
                areaId: 'Overland',
                position: { x: 387300, y: -513900, z: -83219 },
                icon: `${FW_LS_PREFIX}UI_T_WoodResource.png`,
            },
            {
                id: 'ls_node_stone_1',
                nodeId: 'node_stone_1',
                label: 'Rocha de Pedra Bruta',
                category: 'nodes',
                kind: 'node',
                skillId: 'mining',
                skillLabel: 'Mineração',
                tierLabel: 'T1',
                description: 'Nó de Mineração (Silvestre) · T1',
                alwaysVisible: false,
                requiresDiscovery: true,
                areaId: 'Overland',
                position: { x: 387350, y: -513880, z: -83219 },
                icon: `${FW_LS_PREFIX}UI_T_Moonstone.png`,
            },
            {
                id: 'ls_node_secret_9',
                nodeId: 'node_secret_9',
                label: 'Carvalho Silvestre Oculto',
                category: 'nodes',
                kind: 'node',
                skillId: 'woodcutting',
                alwaysVisible: false,
                requiresDiscovery: true,
                areaId: 'Overland',
                position: { x: 387380, y: -513860, z: -83219 },
                icon: `${FW_LS_PREFIX}UI_T_WoodResource.png`,
            },
        ],
    });

    // Contador separa Ofícios (1 estação) de Nós Descobertos (2 nós; 1 oculto bloqueado!)
    assert.equal(elements.get('wm-cnt-lifeskill').textContent, '1');
    assert.equal(elements.get('wm-cnt-nodes').textContent, '2');
    assert.equal(elements.get('wm-cnt-all').textContent, '3');

    // Filtra apenas "Nós Descobertos"
    drawnTexts.length = 0;
    filterBtns.find((b) => b.dataset.cat === 'nodes').dispatch('click');
    const frag = elements.get('wm-legend-list').children[0];
    assert.equal(frag.children.length, 2);

    // Pin labels exibem nomes completos sem maxWidth truncando
    const pinTexts = drawnTexts.map((d) => d.text);
    assert.ok(pinTexts.includes('Freixo Silvestre'));
    assert.ok(pinTexts.includes('Rocha de Pedra Bruta'));
    assert.ok(!pinTexts.includes('Carvalho Silvestre Oculto'));
    assert.ok(drawnTexts.filter((d) => d.text === 'Rocha de Pedra Bruta').every((d) => d.maxW === undefined));

    // Clica no nó de pedra na legenda -> abre inspector com nome completo, skill, ícone HL e rota
    frag.children[1].dispatch('click');
    assert.equal(elements.get('wm-inspector').classList.contains('hidden'), false);
    assert.equal(elements.get('wm-insp-title').textContent, 'Rocha de Pedra Bruta');
    assert.equal(elements.get('wm-insp-cat').textContent, 'Nó Descoberto · Mineração');
    assert.equal(elements.get('wm-insp-icon').src, `${FW_LS_PREFIX}UI_T_Moonstone.png`);
    assert.equal(elements.get('wm-insp-icon').classList.contains('hidden'), false);
    assert.equal(elements.get('wm-insp-route').textContent, 'Marcar Rota');

    elements.get('wm-insp-route').dispatch('click');
    const wpEvent = emitted.find((e) => e.name === 'viccs:ui:worldmap:waypoint:set');
    assert.ok(wpEvent, 'botão Marcar Rota deve emitir waypoint:set');
    assert.equal(wpEvent.payload.label, 'Rocha de Pedra Bruta');
});
