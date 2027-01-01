'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '../..');
const BUILDER_DIR = path.join(REPO_ROOT, 'server/resources/viccs-builder');
const CONSTANTS_PATH = path.join(BUILDER_DIR, 'shared/constants.js');
const CATALOG_PATH = path.join(REPO_ROOT, 'server/data/viccs-builder-catalog.json');
const ICON_MAP_PATH = path.join(BUILDER_DIR, 'ui/assets/prop-icon-map.json');
const HL_PROPS_DIR = path.join(BUILDER_DIR, 'ui/assets/hl-props');
const STUDIO_HTML_PATH = path.join(BUILDER_DIR, 'ui/studio/index.html');
const STUDIO_APP_PATH = path.join(BUILDER_DIR, 'ui/studio/app.js');
const STUDIO_CSS_PATH = path.join(BUILDER_DIR, 'ui/studio/styles.css');

const constants = require(CONSTANTS_PATH);

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

test('fix-3014a: PROP_CATALOG contém todos os props reais verificados, sem duplicatas e com paths /Game/ reais', () => {
    const rawCatalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    assert.ok(Array.isArray(constants.PROP_CATALOG), 'PROP_CATALOG deve ser array');
    assert.ok(constants.PROP_CATALOG.length >= rawCatalog.items.length, 'PROP_CATALOG não deve perder nenhum prop real do catálogo base');
    assert.equal(constants.PROP_CATALOG.length, 412, 'Deve conter 410 props de viccs-builder-catalog.json + 2 extras reais de viccs-seating.json');

    const ids = new Set();
    const models = new Set();
    const allowedSources = new Set(['arcanemp-binary', 'seating.default.json']);
    for (const item of constants.PROP_CATALOG) {
        const idLow = String(item.id || '').toLowerCase();
        const modelLow = String(item.model || '').toLowerCase();
        assert.ok(idLow, 'Todo prop precisa de id');
        assert.ok(!ids.has(idLow), `ID duplicado: ${item.id}`);
        assert.ok(!models.has(modelLow), `Model duplicado: ${item.model}`);
        ids.add(idLow);
        models.add(modelLow);

        assert.match(item.model, /^\/Game\//, `Path inválido (deve começar com /Game/): ${item.model}`);
        assert.ok(allowedSources.has(item.source), `Fonte não verificada para ${item.id}: ${item.source}`);
        assert.ok(Array.isArray(item.tags) && item.tags.length > 0, `Tags obrigatórias em ${item.id}`);
    }

    for (const baseItem of rawCatalog.items) {
        assert.ok(ids.has(String(baseItem.id).toLowerCase()), `Prop real ausente em PROP_CATALOG: ${baseItem.id}`);
    }
});

test('fix-3014a: visualCost determinístico (leve|medio|alto) e costScore numérico em todo prop', () => {
    const allowedCosts = new Set(['leve', 'medio', 'alto']);
    const counts = { leve: 0, medio: 0, alto: 0 };

    for (const item of constants.PROP_CATALOG) {
        assert.ok(allowedCosts.has(item.visualCost), `visualCost inválido em ${item.id}: ${item.visualCost}`);
        assert.equal(typeof item.costScore, 'number', `costScore deve ser numérico em ${item.id}`);
        assert.ok(Number.isFinite(item.costScore) && item.costScore >= 1 && item.costScore <= 100, `costScore fora de faixa em ${item.id}: ${item.costScore}`);

        const recomputed = constants.computePropVisualCost(item);
        assert.equal(recomputed.visualCost, item.visualCost, `visualCost não determinístico em ${item.id}`);
        assert.equal(recomputed.costScore, item.costScore, `costScore não determinístico em ${item.id}`);
        counts[item.visualCost] += 1;
    }

    assert.ok(counts.leve > 0 && counts.medio > 0 && counts.alto > 0, `Todas as faixas de custo devem ter itens reais: ${JSON.stringify(counts)}`);
});

test('fix-3014a: classificação rica por categorias — apenas categorias com itens reais', () => {
    assert.ok(Array.isArray(constants.PROP_CATEGORIES) && constants.PROP_CATEGORIES.length >= 12);
    const byCat = new Map();
    for (const item of constants.PROP_CATALOG) {
        assert.ok(constants.PROP_CATEGORIES.includes(item.category), `Categoria fora de PROP_CATEGORIES em ${item.id}: ${item.category}`);
        byCat.set(item.category, (byCat.get(item.category) || 0) + 1);
    }
    for (const cat of constants.PROP_CATEGORIES) {
        assert.ok((byCat.get(cat) || 0) > 0, `Categoria vazia não permitida: ${cat}`);
    }
});

test('fix-3014a: prop-icon-map.json ampliado, sem BOM, com PNGs reais válidos em hl-props/ e zero órfãos', () => {
    const rawBytes = fs.readFileSync(ICON_MAP_PATH);
    assert.ok(!(rawBytes[0] === 0xef && rawBytes[1] === 0xbb && rawBytes[2] === 0xbf), 'UTF-8 sem BOM obrigatório');

    const map = JSON.parse(rawBytes.toString('utf8'));
    const catalogIds = new Set(JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8')).items.map((x) => x.id));
    const entries = Object.entries(map);

    assert.ok(entries.length >= 340, `Esperava cobertura >= 340/410 após expansão, obteve ${entries.length}`);

    const referenced = new Set();
    for (const [pid, fname] of entries) {
        assert.ok(catalogIds.has(pid), `ID inexistente no catálogo base: ${pid}`);
        assert.match(fname, /^UI_T_[A-Za-z0-9_.\-]+\.png$/, `Nome deve ser raw UI_T_*.png: ${fname}`);
        const full = path.join(HL_PROPS_DIR, fname);
        assert.ok(fs.existsSync(full), `Arquivo ausente em hl-props/: ${fname}`);
        const magic = fs.readFileSync(full).subarray(0, 8);
        assert.ok(magic.equals(PNG_MAGIC), `PNG corrompido/inválido: ${fname}`);
        referenced.add(fname);
    }

    const diskFiles = fs.readdirSync(HL_PROPS_DIR).filter((n) => fs.statSync(path.join(HL_PROPS_DIR, n)).isFile());
    const orphans = diskFiles.filter((n) => !referenced.has(n));
    assert.deepEqual(orphans, [], `PNGs órfãos encontrados em hl-props/: ${orphans.join(', ')}`);
});

test('fix-3014a: invariantes visuais e estruturais (zero backdrop-filter, zero ellipsis, zero emoji, responsivo)', () => {
    const html = fs.readFileSync(STUDIO_HTML_PATH, 'utf8');
    const appJs = fs.readFileSync(STUDIO_APP_PATH, 'utf8');
    const css = fs.readFileSync(STUDIO_CSS_PATH, 'utf8');

    assert.equal(/backdrop-filter/i.test(css), false, 'styles.css não pode usar backdrop-filter');
    assert.equal(/text-overflow\s*:\s*ellipsis/i.test(css), false, 'styles.css não pode usar text-overflow: ellipsis');
    assert.equal(EMOJI_RX.test(html), false, 'index.html não pode conter emojis/símbolos decorativos proibidos');
    assert.equal(EMOJI_RX.test(appJs), false, 'app.js não pode conter emojis');

    assert.match(html, /fw:\/\/resources\/viccs-builder\/shared\/constants\.js/, 'index.html deve carregar shared/constants.js');
    assert.match(html, /id="cat-cost-bar"/, 'index.html deve conter barra de filtros por custo visual');
    assert.match(html, /data-cost="leve"/, 'filtro Leve presente');
    assert.match(html, /data-cost="medio"/, 'filtro Médio presente');
    assert.match(html, /data-cost="alto"/, 'filtro Alto presente');

    assert.match(css, /\.cost-badge\.cost-leve/, 'badge Leve estilizado');
    assert.match(css, /\.cost-badge\.cost-medio/, 'badge Médio estilizado');
    assert.match(css, /\.cost-badge\.cost-alto/, 'badge Alto estilizado');
    assert.match(css, /@media\s*\(max-width:\s*1400px\)/, 'breakpoint 1360x768 presente');
    assert.match(css, /@media\s*\(min-width:\s*1700px\)/, 'breakpoint 1920x1080 presente');
});

test('fix-3014a: Studio app.js executa busca instantânea, filtro de categoria, custo visual e contador real', () => {
    const appCode = fs.readFileSync(STUDIO_APP_PATH, 'utf8');
    const elements = new Map();
    const costButtons = ['', 'leve', 'medio', 'alto'].map((cost) => {
        const listeners = new Map();
        const classSet = new Set(cost === '' ? ['cost-pill', 'active'] : ['cost-pill', `cost-${cost}`]);
        return {
            dataset: { cost },
            textContent: cost || 'Todos',
            attrs: {},
            classList: {
                add: (...c) => c.forEach((x) => classSet.add(x)),
                remove: (...c) => c.forEach((x) => classSet.delete(x)),
                toggle: (x, f) => (f === undefined ? (classSet.has(x) ? classSet.delete(x) : classSet.add(x)) : (f ? classSet.add(x) : classSet.delete(x))),
                contains: (x) => classSet.has(x),
            },
            setAttribute(k, v) { this.attrs[k] = String(v); },
            addEventListener: (ev, fn) => listeners.set(ev, fn),
            click: () => listeners.get('click')?.({}),
        };
    });

    const makeEl = (id = '') => {
        if (id && elements.has(id)) return elements.get(id);
        const listeners = new Map();
        const classSet = new Set();
        const attrs = {};
        let _text = '';
        const el = {
            id,
            value: '',
            get textContent() { return _text; },
            set textContent(v) {
                _text = String(v ?? '');
                if (_text === '') {
                    el.children.length = 0;
                    if (id === 'sel-cat-filter') el.options.length = 0;
                }
            },
            checked: true,
            style: {},
            dataset: {},
            options: [],
            selectedOptions: [],
            children: [],
            classList: {
                add: (...c) => c.forEach((x) => classSet.add(x)),
                remove: (...c) => c.forEach((x) => classSet.delete(x)),
                toggle: (x, force) => (force === undefined ? (classSet.has(x) ? classSet.delete(x) : classSet.add(x)) : (force ? classSet.add(x) : classSet.delete(x))),
                contains: (x) => classSet.has(x),
            },
            appendChild: (c) => {
                el.children.push(c);
                if (id === 'sel-cat-filter') el.options.push(c);
                return c;
            },
            append: (...nodes) => { el.children.push(...nodes); },
            prepend: (...nodes) => { el.children.unshift(...nodes); },
            remove: () => {},
            addEventListener: (ev, fn) => listeners.set(ev, fn),
            dispatchInput: () => listeners.get('input')?.({}),
            dispatchChange: () => listeners.get('change')?.({}),
            querySelectorAll: (sel) => (id === 'cat-cost-bar' && sel === '.cost-pill' ? costButtons : []),
            querySelector: () => null,
            focus: () => {},
            scrollIntoView: () => {},
            setAttribute: (k, v) => { attrs[k] = String(v); },
            getAttribute: (k) => attrs[k] ?? null,
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
        };
        if (id) elements.set(id, el);
        return el;
    };

    const windowListeners = new Map();
    const sandbox = {
        console,
        Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date, URL,
        setTimeout, clearTimeout, setInterval, clearInterval,
        CustomEvent: function (t, init) { this.type = t; this.detail = init?.detail; },
        window: {
            addEventListener: (ev, fn) => windowListeners.set(ev, fn),
            ViccsBuilderConstants: constants,
            ViccsBuilderCatalogArt: {
                categoryFallback: () => 'fw://resources/viccs-builder/ui/assets/categories/decoracao-geral.svg',
                resolvePropArt: () => ({ src: 'fw://resources/viccs-builder/ui/assets/hl-props/UI_T_Moonstone.png', fallback: '', isNativeIcon: true, isHlPropIcon: true }),
                formatDisplayLabel: (s) => String(s || ''),
                loadPropIconMap: () => Promise.resolve({}),
            },
            ViccsOrnaments: { enhanceSelects: () => {}, createDivider: () => makeEl('divider') },
            callEvent: () => {},
            innerWidth: 1360,
            innerHeight: 768,
        },
        document: {
            getElementById: (id) => makeEl(id),
            querySelectorAll: () => [],
            querySelector: () => makeEl(''),
            createElement: () => makeEl(''),
            createTextNode: (t) => ({ nodeValue: t }),
            addEventListener: () => {},
            body: makeEl('body'),
            documentElement: makeEl('html'),
        },
        navigator: {},
        location: {},
    };
    sandbox.globalThis = sandbox.window;
    sandbox.window.document = sandbox.document;
    sandbox.window.window = sandbox.window;
    sandbox.window.globalThis = sandbox.window;

    vm.createContext(sandbox);
    vm.runInContext(appCode, sandbox, { filename: 'app.js' });

    const total = constants.PROP_CATALOG.length;
    assert.equal(makeEl('catalog-count').textContent, `exibindo ${total} de ${total} props`);
    assert.equal(makeEl('catalog-list').children.length, total);

    // Filtro por custo visual: Leve
    const leveExpected = constants.PROP_CATALOG.filter((p) => p.visualCost === 'leve').length;
    costButtons.find((b) => b.dataset.cost === 'leve').click();
    assert.equal(makeEl('catalog-count').textContent, `exibindo ${leveExpected} de ${total} props`);
    assert.equal(makeEl('catalog-list').children.length, leveExpected);

    // Filtro por custo visual: Alto
    const altoExpected = constants.PROP_CATALOG.filter((p) => p.visualCost === 'alto').length;
    costButtons.find((b) => b.dataset.cost === 'alto').click();
    assert.equal(makeEl('catalog-count').textContent, `exibindo ${altoExpected} de ${total} props`);

    // Volta para Todos + busca instantânea por tag PT-BR
    costButtons.find((b) => b.dataset.cost === '').click();
    makeEl('inp-cat-search').value = 'quadribol';
    makeEl('inp-cat-search').dispatchInput();
    const quidditchCount = makeEl('catalog-list').children.length;
    assert.ok(quidditchCount > 0 && quidditchCount < total, `Busca por 'quadribol' deve filtrar: ${quidditchCount}`);
    assert.equal(makeEl('catalog-count').textContent, `exibindo ${quidditchCount} de ${total} props`);

    // Limpa busca + filtra por categoria 'Camas'
    makeEl('inp-cat-search').value = '';
    makeEl('sel-cat-filter').value = 'Camas';
    makeEl('sel-cat-filter').dispatchChange();
    const bedsExpected = constants.PROP_CATALOG.filter((p) => p.category === 'Camas').length;
    assert.equal(makeEl('catalog-count').textContent, `exibindo ${bedsExpected} de ${total} props`);
});

test('fix-3014a: shared/constants.js também expõe globalThis.ViccsBuilderConstants no ambiente browser/CEF', () => {
    const code = fs.readFileSync(CONSTANTS_PATH, 'utf8');
    const ctx = {};
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(code, ctx, { filename: 'constants.js' });
    assert.ok(ctx.ViccsBuilderConstants, 'Deve anexar globalThis.ViccsBuilderConstants');
    assert.equal(ctx.ViccsBuilderConstants.PROP_CATALOG.length, 412);
    assert.equal(typeof ctx.ViccsBuilderConstants.computePropVisualCost, 'function');
    assert.equal(typeof ctx.ViccsBuilderConstants.classifyPropCategory, 'function');
});
