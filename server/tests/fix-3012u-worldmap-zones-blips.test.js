// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes das Frentes C + D (Wave 1.20.3.0.0.12u)
// Zonas reais (viccs-zones), legenda em pergaminho e blips 256×256
// Arquivo: server/tests/fix-3012u-worldmap-zones-blips.test.js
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
const BLIPS_DIR = path.resolve(__dirname, '../resources/viccs-ui/ui/assets/maps/blips');

const REQUIRED_BLIPS = [
    'blip_quest.png',
    'blip_shop.png',
    'blip_bank.png',
    'blip_mail.png',
    'blip_travel.png',
    'blip_danger.png',
    'blip_landmark.png',
    'blip_house.png',
    'blip_magic.png',
    'blip_potion.png',
    'blip_lifeskill.png',
    'blip_nodes.png',
];

function readPngSize(filePath) {
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Assinatura PNG inválida: ${filePath}`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return { width, height };
}

function makePlayer(id, extra = {}) {
    const emitted = [];
    return {
        id,
        connected: true,
        virtualWorld: 0,
        location: () => ({ areaId: 'Overland', virtualWorld: 0, position: { x: 387240, y: -513920, z: -83219 } }),
        emit(event, raw) {
            emitted.push({ event, data: typeof raw === 'string' ? JSON.parse(raw) : raw });
        },
        _emitted: emitted,
        ...extra,
    };
}

test('Frente D: todos os 12 blips existem em 256×256 (>= 128px, zero pixelização)', () => {
    for (const file of REQUIRED_BLIPS) {
        const full = path.join(BLIPS_DIR, file);
        assert.ok(fs.existsSync(full), `Blip ausente: ${file}`);
        const { width, height } = readPngSize(full);
        assert.ok(width >= 128 && height >= 128, `Dimensão insuficiente para ${file}: ${width}x${height}`);
        assert.equal(width, 256, `Esperado 256px de largura para ${file}, obtido ${width}`);
        assert.equal(height, 256, `Esperado 256px de altura para ${file}, obtido ${height}`);
    }
});

test('Frente C: worldmap-bridge injeta zonas reais (polygon + circle + box) e filtra desabilitadas/VW', async () => {
    const sampleZones = [
        {
            zoneId: 'vale_hogsmeade_seguro',
            label: 'Vale de Hogsmeade',
            type: 'poly',
            enabled: true,
            virtualWorld: 0,
            areaId: 'Overland',
            points: [
                { x: 375000, y: -560000 },
                { x: 412000, y: -560000 },
                { x: 412000, y: -528000 },
                { x: 375000, y: -528000 },
            ],
            banner: { title: 'Vale de Hogsmeade', subtitle: 'Vila Bruxa', dangerLevel: 'safe' },
        },
        {
            zoneId: 'clareira_aranhas',
            label: 'Clareira das Acromântulas',
            type: 'sphere',
            enabled: true,
            virtualWorld: 0,
            areaId: 'Overland',
            center: { x: 355000, y: -555000, z: -84000 },
            radius: 18000,
            banner: { title: 'Clareira das Acromântulas', subtitle: 'Floresta Proibida', dangerLevel: 'dangerous' },
        },
        {
            zoneId: 'arena_box',
            label: 'Pátio de Duelos',
            type: 'box',
            enabled: true,
            virtualWorld: 0,
            areaId: 'Overland',
            center: { x: 388000, y: -514000, z: -83000 },
            length: 4000,
            width: 3000,
            heading: 30,
            banner: { dangerLevel: 'caution' },
        },
        {
            zoneId: 'zona_desligada',
            label: 'Desligada',
            type: 'sphere',
            enabled: false,
            virtualWorld: 0,
            center: { x: 388000, y: -514000, z: 0 },
            radius: 2000,
        },
        {
            zoneId: 'zona_outro_vw',
            label: 'Instância Separada',
            type: 'sphere',
            enabled: true,
            virtualWorld: 7,
            center: { x: 388000, y: -514000, z: 0 },
            radius: 2000,
        },
    ];

    const bridge = createWorldMapBridge({
        getOptApi: (name) => (name === 'viccs-zones' ? { listZones: () => sampleZones } : null),
        logger: { warn() {}, info() {} },
    });

    const p1 = makePlayer(1);
    await bridge.syncPlayer(p1);
    const data = p1._emitted.find((e) => e.event === 'viccs:ui:worldmap:data').data;

    assert.equal(data.zones.length, 3);
    const byId = new Map(data.zones.map((z) => [z.id, z]));

    const poly = byId.get('vale_hogsmeade_seguro');
    assert.equal(poly.shape, 'polygon');
    assert.equal(poly.kind, 'polygon');
    assert.equal(poly.name, 'Vale de Hogsmeade');
    assert.equal(poly.category, 'safe');
    assert.equal(poly.points.length, 4);
    assert.equal(poly.color, '#D89B35');

    const circle = byId.get('clareira_aranhas');
    assert.equal(circle.shape, 'circle');
    assert.equal(circle.radius, 18000);
    assert.equal(circle.category, 'dangerous');
    assert.equal(circle.color, '#8E2428');

    const box = byId.get('arena_box');
    assert.equal(box.shape, 'box');
    assert.equal(box.length, 4000);
    assert.equal(box.width, 3000);
    assert.equal(box.heading, 30);

    assert.equal(byId.has('zona_desligada'), false);
    assert.equal(byId.has('zona_outro_vw'), false);
});

test('Frente C: worldmap-bridge tolera ausência e erro de viccs-zones sem quebrar', async () => {
    const absentBridge = createWorldMapBridge({
        getOptApi: () => null,
        logger: { warn() {}, info() {} },
    });
    const p1 = makePlayer(1);
    await absentBridge.syncPlayer(p1);
    const d1 = p1._emitted.find((e) => e.event === 'viccs:ui:worldmap:data').data;
    assert.deepEqual(d1.zones, []);

    const throwingBridge = createWorldMapBridge({
        getOptApi: (name) => (name === 'viccs-zones' ? { listZones: () => { throw new Error('boom'); } } : null),
        logger: { warn() {}, info() {} },
    });
    const p2 = makePlayer(2);
    await throwingBridge.syncPlayer(p2);
    const d2 = p2._emitted.find((e) => e.event === 'viccs:ui:worldmap:data').data;
    assert.deepEqual(d2.zones, []);
});

test('Frente C + D UI: zero backdrop-filter, zero emoji, zero ellipsis e legenda PT-BR completa', () => {
    const html = fs.readFileSync(path.join(WORLDMAP_DIR, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(WORLDMAP_DIR, 'styles.css'), 'utf8');
    const js = fs.readFileSync(path.join(WORLDMAP_DIR, 'app.js'), 'utf8');

    for (const [name, src] of [['index.html', html], ['styles.css', css], ['app.js', js]]) {
        assert.doesNotMatch(src, /backdrop-filter|backdropFilter/i, `backdrop-filter proibido em ${name}`);
        assert.equal(src.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu), null, `Emoji proibido em ${name}`);
        assert.doesNotMatch(src, /text-overflow\s*:\s*ellipsis/i, `text-overflow: ellipsis proibido em ${name}`);
    }

    // Legenda em pergaminho com todas as 9 categorias PT-BR e mesmos ícones blip_*.png
    for (const [cat, label, icon] of [
        ['landmark', 'Locais &amp; Hogsmeade', 'blip_landmark.png'],
        ['travel', 'Rede de Flu', 'blip_travel.png'],
        ['shop', 'Lojas', 'blip_shop.png'],
        ['bank', 'Gringottes', 'blip_bank.png'],
        ['mail', 'Correio', 'blip_mail.png'],
        ['lifeskill', 'Ofícios', 'blip_lifeskill.png'],
        ['nodes', 'Nós Descobertos', 'blip_nodes.png'],
        ['danger', 'Perigo', 'blip_danger.png'],
        ['quest', 'Missões', 'blip_quest.png'],
    ]) {
        assert.ok(html.includes(`data-legend-cat="${cat}"`), `Legenda sem categoria ${cat}`);
        assert.ok(html.includes(label), `Legenda sem rótulo ${label}`);
        assert.ok(html.includes(icon), `Legenda sem ícone ${icon}`);
    }

    // BLIP_ICON_FILES aponta para ícones dedicados
    assert.match(js, /lifeskill:\s*'blip_lifeskill\.png'/);
    assert.match(js, /nodes:\s*'blip_nodes\.png'/);
    assert.match(js, /bank:\s*'blip_bank\.png'/);
    assert.match(js, /mail:\s*'blip_mail\.png'/);
});

test('Frente C + D runtime: app.js projeta zonas (polygon/circle/box), usa progressive disclosure e filtra via legenda', () => {
    const elements = new Map();
    const makeEl = (id = '', tag = 'div') => {
        const classes = new Set();
        const attrs = new Map();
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
            clientWidth: 1200,
            clientHeight: 720,
            width: 1200,
            height: 720,
            setAttribute: (k, v) => attrs.set(k, String(v)),
            getAttribute: (k) => attrs.get(k) || null,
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
            appendChild(child) { el.children.push(child); return child; },
            append(...items) { el.children.push(...items); },
            remove() {},
            addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
            dispatch(type, ev = {}) { for (const fn of listeners[type] || []) fn(ev); },
            querySelectorAll: () => [],
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 720 }),
            getContext: () => ctx2d,
        };
        if (id) elements.set(id, el);
        return el;
    };

    const drawnTexts = [];
    const dashedCalls = [];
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
        setLineDash(arr) { dashedCalls.push(arr); },
        drawImage() {},
        measureText: (t) => ({ width: String(t).length * 7 }),
        strokeText() {},
        fillText(text, x, y) { drawnTexts.push({ text: String(text), x, y }); },
    };

    const legendCats = ['landmark', 'travel', 'shop', 'bank', 'mail', 'lifeskill', 'nodes', 'danger', 'quest'];
    const legendBtns = legendCats.map((cat) => {
        const b = makeEl('', 'button');
        b.dataset.legendCat = cat;
        b.setAttribute('aria-pressed', 'true');
        return b;
    });

    for (const id of [
        'wm-canvas', 'wm-shell', 'wm-inspector', 'wm-divider-host', 'wm-house-emblem',
        'wm-region-tabs', 'wm-map-title', 'wm-floor-bar', 'wm-legend-list',
        'wm-paper-legend', 'wm-paper-legend-toggle',
        'wm-cnt-all', 'wm-cnt-quest', 'wm-cnt-npc', 'wm-cnt-shop', 'wm-cnt-bank', 'wm-cnt-mail',
        'wm-cnt-travel', 'wm-cnt-landmark', 'wm-cnt-danger', 'wm-cnt-house', 'wm-cnt-magic',
        'wm-cnt-potion', 'wm-cnt-lifeskill', 'wm-cnt-nodes', 'wm-cnt-player',
        ...legendCats.map((c) => `wm-lcnt-${c}`),
        'wm-waypoint-pill', 'wm-waypoint-text', 'wm-insp-icon', 'wm-insp-cat',
        'wm-insp-title', 'wm-insp-desc', 'wm-insp-meta', 'wm-insp-route', 'wm-insp-teleport',
        'wm-scale-line', 'wm-scale-label', 'wm-coords-label', 'wm-zoom-in',
    ]) {
        makeEl(id);
    }

    const windowListeners = {};
    const doc = {
        body: makeEl('__body__'),
        documentElement: { setAttribute() {} },
        activeElement: null,
        getElementById: (id) => elements.get(id) || null,
        createElement: (tag) => makeEl('', tag),
        createDocumentFragment: () => ({ children: [], appendChild(c) { this.children.push(c); } }),
        querySelectorAll(sel) {
            if (sel === '.wm-paper-legend-item') return legendBtns;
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
                this.naturalWidth = 256;
                this.naturalHeight = 256;
                this.src = '';
            }
        },
        addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
        callEvent() {},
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
        zones: [
            {
                id: 'regiao_grande',
                name: 'Terras do Norte',
                subtitle: 'Região ampla',
                category: 'safe',
                shape: 'polygon',
                color: '#D89B35',
                areaId: 'Overland',
                points: [
                    { x: 300000, y: -620000 },
                    { x: 460000, y: -620000 },
                    { x: 460000, y: -500000 },
                    { x: 300000, y: -500000 },
                ],
            },
            {
                id: 'subarea_pequena',
                name: 'Cabana Oculta',
                subtitle: 'Subárea secreta',
                category: 'safe',
                shape: 'circle',
                color: '#D89B35',
                areaId: 'Overland',
                center: { x: 387500, y: -514000, z: -83200 },
                radius: 2500,
            },
            {
                id: 'zona_perigo',
                name: 'Antro das Aranhas',
                category: 'dangerous',
                shape: 'box',
                color: '#8E2428',
                areaId: 'Overland',
                center: { x: 356000, y: -556000, z: -83200 },
                length: 20000,
                width: 18000,
                heading: 15,
            },
        ],
        custom: [
            {
                id: 'bank_1',
                label: 'Gringottes',
                category: 'bank',
                icon: 'bank',
                alwaysVisible: true,
                areaId: 'Overland',
                position: { x: 387240, y: -513920, z: -83219 },
            },
            {
                id: 'mail_1',
                label: 'Corujal Central',
                category: 'mail',
                icon: 'mail',
                alwaysVisible: true,
                areaId: 'Overland',
                position: { x: 387400, y: -514050, z: -83219 },
            },
        ],
    });

    // Zonas renderizadas com borda tracejada [7, 5]
    assert.ok(dashedCalls.some((d) => Array.isArray(d) && d[0] === 7 && d[1] === 5), 'Esperada borda tracejada nas zonas');

    // Contadores de bank/mail preenchidos tanto na sidebar quanto na legenda em pergaminho
    assert.equal(elements.get('wm-cnt-bank').textContent, '1');
    assert.equal(elements.get('wm-lcnt-bank').textContent, '1');
    assert.equal(elements.get('wm-cnt-mail').textContent, '1');
    assert.equal(elements.get('wm-lcnt-mail').textContent, '1');

    // Progressive disclosure: região grande visível em zoom 1.55? Vamos aproximar para revelar subárea e subtítulo!
    drawnTexts.length = 0;
    elements.get('wm-zoom-in').dispatch('click');
    elements.get('wm-zoom-in').dispatch('click');
    const zoomedTexts = drawnTexts.map((t) => t.text);
    assert.ok(zoomedTexts.includes('TERRAS DO NORTE'), 'Título da região grande deve aparecer');
    assert.ok(zoomedTexts.includes('CABANA OCULTA'), 'Subárea deve aparecer em zoom próximo');
    assert.ok(zoomedTexts.includes('ANTRO DAS ARANHAS'), 'Zona de perigo deve aparecer');
    assert.ok(zoomedTexts.includes('Subárea secreta'), 'Subtítulo deve ser revelado em zoom próximo');

    // Clique na legenda em pergaminho oculta categoria "bank" com 1 clique
    const bankBtn = legendBtns.find((b) => b.dataset.legendCat === 'bank');
    bankBtn.dispatch('click');
    assert.equal(bankBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(bankBtn.classList.contains('is-off'), true);
    const itemsAfterHide = elements.get('wm-legend-list').children[0].children;
    assert.equal(itemsAfterHide.length, 1, 'Ao ocultar Gringottes, apenas Corujal Central deve permanecer visível');

    // Segundo clique reexibe "bank"
    bankBtn.dispatch('click');
    assert.equal(bankBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(elements.get('wm-legend-list').children[0].children.length, 2);

    // Botão recolher/expandir legenda
    elements.get('wm-paper-legend-toggle').dispatch('click');
    assert.equal(elements.get('wm-paper-legend').classList.contains('collapsed'), true);
});
