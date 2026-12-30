'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { HL_COLLECTIBLES } = require('../../viccs-ui/server/hl-collectibles');
const { ARCHETYPE_PRESETS, RESOURCE_PROP_PRESETS } = require('../shared/constants');
const { normalizeZoneDefinition, serializeZoneDefinition } = require('../shared/geometry');
const defaultConfig = require('../config/default.json');
const ItemCatalog = require('../ui/item-catalog');
const LootEditor = require('../ui/loot-editor');

// ─── DOM Mínimo Funcional (sem dependências externas) ──────────

function createFakeElement(tagName, ownerDocument) {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
        tagName: String(tagName || 'div').toUpperCase(),
        ownerDocument,
        parentNode: null,
        children: [],
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        disabled: false,
        open: false,
        type: '',
        min: '',
        max: '',
        step: '',
        src: '',
        alt: '',
        title: '',
        _className: '',
        get className() {
            return this._className;
        },
        set className(val) {
            this._className = String(val || '').trim();
        },
        get classList() {
            const getList = () => this._className.split(/\s+/).filter(Boolean);
            return {
                contains: (c) => getList().includes(c),
                add: (...cs) => {
                    const s = new Set(getList());
                    cs.forEach((c) => c && s.add(c));
                    this._className = Array.from(s).join(' ');
                },
                remove: (...cs) => {
                    const s = new Set(getList());
                    cs.forEach((c) => s.delete(c));
                    this._className = Array.from(s).join(' ');
                },
                toggle: (c, force) => {
                    const s = new Set(getList());
                    const next = force === undefined ? !s.has(c) : Boolean(force);
                    if (next) s.add(c);
                    else s.delete(c);
                    this._className = Array.from(s).join(' ');
                    return next;
                },
            };
        },
        set innerHTML(_html) {
            this.children.forEach((c) => { c.parentNode = null; });
            this.children = [];
        },
        get innerHTML() {
            return '';
        },
        setAttribute(k, v) {
            const str = String(v);
            attrs.set(k, str);
            if (k === 'class') this._className = str;
            else if (k === 'src') this.src = str;
            else if (k === 'alt') this.alt = str;
            else if (k === 'title') this.title = str;
            else if (k === 'type') this.type = str;
            else if (k === 'min') this.min = str;
            else if (k === 'max') this.max = str;
            else if (k === 'step') this.step = str;
            else if (k === 'value') this.value = str;
            else if (k.startsWith('data-')) {
                const key = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
                this.dataset[key] = str;
            }
        },
        getAttribute(k) {
            return attrs.has(k) ? attrs.get(k) : null;
        },
        appendChild(child) {
            if (!child) return child;
            if (child.parentNode) child.parentNode.removeChild(child);
            child.parentNode = this;
            this.children.push(child);
            return child;
        },
        removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx >= 0) {
                this.children.splice(idx, 1);
                child.parentNode = null;
            }
            return child;
        },
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        dispatchEvent(ev) {
            const event = ev || {};
            if (!event.target) event.target = this;
            if (!event.preventDefault) event.preventDefault = () => {};
            if (!event.stopPropagation) event.stopPropagation = () => {};
            const list = listeners.get(event.type) || [];
            for (const fn of list) fn(event);
        },
        click() {
            if (this.disabled) return;
            this.dispatchEvent({ type: 'click', target: this });
        },
        focus() {},
        querySelectorAll(selector) {
            const matches = [];
            const matchSimple = (node, sel) => {
                if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
                if (sel.startsWith('#')) return node.getAttribute('id') === sel.slice(1);
                return node.tagName === sel.toUpperCase();
            };
            const parts = selector.trim().split(/\s+/);
            const walk = (node) => {
                for (const child of node.children) {
                    if (parts.length === 1 && matchSimple(child, parts[0])) {
                        matches.push(child);
                    } else if (parts.length === 2 && matchSimple(node, parts[0]) && matchSimple(child, parts[1])) {
                        matches.push(child);
                    }
                    walk(child);
                }
            };
            walk(this);
            return matches;
        },
        querySelector(selector) {
            return this.querySelectorAll(selector)[0] || null;
        },
    };
    return el;
}

function createFakeDocument() {
    const docListeners = new Map();
    const doc = {
        body: null,
        createElement(tag) {
            return createFakeElement(tag, doc);
        },
        addEventListener(type, fn) {
            if (!docListeners.has(type)) docListeners.set(type, []);
            docListeners.get(type).push(fn);
        },
        dispatchEvent(ev) {
            const list = docListeners.get(ev.type) || [];
            for (const fn of list) fn(ev);
        },
    };
    doc.body = createFakeElement('body', doc);
    return doc;
}

// ─── Testes de Catálogo & Assets ───────────────────────────────

test('Catálogo estático cobre 100% de HL_COLLECTIBLES, itens curados hmp-inventory e presets com ícones reais no disco', () => {
    const catalog = ItemCatalog.STATIC_ITEM_CATALOG;
    const byId = new Map(catalog.map((i) => [i.id, i]));

    // Sem IDs duplicados
    assert.equal(byId.size, catalog.length, 'Não deve haver itemId duplicado no catálogo estático');

    // Todos os 45 HL_COLLECTIBLES
    for (const entry of HL_COLLECTIBLES) {
        assert.ok(byId.has(entry.name), `Falta collectible '${entry.name}' no catálogo da UI`);
        assert.equal(byId.get(entry.name).label, entry.label);
    }

    // 9 itens curados extras de hmp-inventory
    const hmpExtras = [
        'focus_potion',
        'thunderbrew',
        'edurus_potion',
        'felix_felicis',
        'invisibility_potion',
        'maxima_potion',
        'wiggenweld_potion',
        'fertiliser',
        'galleons',
    ];
    for (const id of hmpExtras) {
        assert.ok(byId.has(id), `Falta item curado hmp-inventory '${id}' no catálogo da UI`);
    }
    assert.equal(catalog.length, HL_COLLECTIBLES.length + hmpExtras.length);

    // Todos os itens referenciados pelos presets de mob e recurso existem
    for (const arch of ARCHETYPE_PRESETS) {
        for (const loot of (arch.lootTable || [])) {
            assert.ok(byId.has(loot.itemId), `Preset mob '${arch.id}' referencia '${loot.itemId}' fora do catálogo`);
        }
    }
    for (const res of RESOURCE_PROP_PRESETS) {
        assert.ok(byId.has(res.itemId), `Preset recurso '${res.id}' referencia '${res.itemId}' fora do catálogo`);
    }

    // Todos os ícones (incluindo fallback) existem no disco
    const resourcesRoot = path.resolve(__dirname, '../../..');
    const checkIcon = (fwUrl, label) => {
        const rel = fwUrl.replace(/^fw:\/\/resources\//, 'resources/');
        const full = path.join(resourcesRoot, rel);
        assert.equal(fs.existsSync(full), true, `Ícone ausente para ${label}: ${full}`);
    };
    checkIcon(ItemCatalog.FALLBACK_ICON, 'FALLBACK_ICON');
    for (const item of catalog) {
        checkIcon(item.icon, item.id);
    }
});

test('getCatalog mescla catálogo dinâmico do servidor (presets.items) preservando fallback estático', () => {
    const merged = ItemCatalog.getCatalog([
        { id: 'acromantula_venom', label: 'Veneno de Acromântula', category: 'Ingredientes & Outros', rarity: 'arcane' },
        { id: 'spider_fang', label: 'Presa de Aranha (Server)', rarity: 'rare' },
    ]);

    const venom = ItemCatalog.resolveItemMeta('acromantula_venom', merged);
    assert.equal(venom.unknown, false);
    assert.equal(venom.label, 'Veneno de Acromântula');
    assert.equal(venom.rarity, 'arcane');

    const fang = ItemCatalog.resolveItemMeta('spider_fang', merged);
    assert.equal(fang.label, 'Presa de Aranha (Server)');
    assert.equal(fang.rarity, 'rare');
    assert.ok(fang.icon.includes('spider-fang.png'), 'Deve manter ícone estático quando servidor não envia ícone');

    // Itens não mencionados pelo servidor permanecem no catálogo
    assert.equal(ItemCatalog.resolveItemMeta('moonstone', merged).unknown, false);
});

// ─── Testes de Invariante & Validação ──────────────────────────

test('Normalização da UI produz saída 100% idêntica a shared/geometry.js (inclui chance=0 e min>max)', () => {
    const dirtyLoot = [
        { itemId: 'spider_fang', chance: 0, min: 5, max: 2 },
        { itemId: 'galleons', chance: 2.5, min: 0, max: -1 },
        { itemId: 'moonstone', chance: NaN, min: 1.9, max: 3.7 },
        { itemId: '   ', chance: 0.5, min: 1, max: 1 },
        { itemId: 'x'.repeat(120), chance: 0.346, min: 2, max: 4 },
    ];
    const dirtyVariants = [
        { weight: 0, propAsset: '/Game/Test/A.A', itemId: 'moonstone', minYield: 4, maxYield: 2 },
        { weight: -5, propAsset: 'p'.repeat(260), itemId: 'i'.repeat(100), minYield: 0, maxYield: -3 },
        { weight: 10, propAsset: '', itemId: 'moonstone', minYield: 1, maxYield: 2 },
    ];

    const uiLoot = ItemCatalog.normalizeLootTable(dirtyLoot);
    const uiVariants = ItemCatalog.normalizeResourceVariants(dirtyVariants);

    const serverZone = normalizeZoneDefinition('test_zone', {
        type: 'box',
        center: { x: 0, y: 0, z: 0 },
        length: 400,
        width: 400,
        proceduralMobs: [{ spawnerId: 'm1', archetypeId: 'Wolf', lootTable: dirtyLoot }],
        proceduralResources: [{ nodePoolId: 'r1', variants: dirtyVariants }],
    });

    assert.deepEqual(uiLoot, serverZone.proceduralMobs[0].lootTable);
    assert.deepEqual(uiVariants, serverZone.proceduralResources[0].variants);
    assert.equal(uiLoot[0].chance, 0.01, 'chance=0 não deve virar 1.0 (bug legado corrigido)');
    assert.equal(uiLoot[0].min, 5);
    assert.equal(uiLoot[0].max, 5);
});

test('Parsers estritos do modo avançado rejeitam entradas inválidas sem descartar ou corromper em silêncio', () => {
    // Loot text
    assert.equal(ItemCatalog.parseLootLines('spider_fang:0:1:2').ok, false);
    assert.equal(ItemCatalog.parseLootLines('spider_fang:1.5:1:2').ok, false);
    assert.equal(ItemCatalog.parseLootLines('spider_fang:0.5:4:2').ok, false);
    assert.equal(ItemCatalog.parseLootLines('linha_sem_dois_pontos').ok, false);
    const okLoot = ItemCatalog.parseLootLines('spider_fang:0.75:1:2\ngalleons:0.5:10:20');
    assert.equal(okLoot.ok, true);
    assert.deepEqual(okLoot.entries, [
        { itemId: 'spider_fang', chance: 0.75, min: 1, max: 2 },
        { itemId: 'galleons', chance: 0.5, min: 10, max: 20 },
    ]);

    // Variant text
    assert.equal(ItemCatalog.parseVariantLines('').ok, false);
    assert.equal(ItemCatalog.parseVariantLines('0 | /Game/A.A | moonstone | 1 | 2').ok, false);
    assert.equal(ItemCatalog.parseVariantLines('70 | /Game/A.A | moonstone | 5 | 2').ok, false);
    assert.equal(ItemCatalog.parseVariantLines('70 | /Game/A.A | moonstone').ok, false);
    const okVar = ItemCatalog.parseVariantLines('70 | /Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C | moonstone | 2 | 4');
    assert.equal(okVar.ok, true);
    assert.equal(okVar.variants.length, 1);

    // JSON parsers
    assert.equal(ItemCatalog.parseLootJson('{broken').ok, false);
    assert.equal(ItemCatalog.parseVariantJson('[]').ok, false);

    // Percentuais ponderados e short name
    assert.deepEqual(ItemCatalog.computeVariantPercentages([{ weight: 70 }, { weight: 30 }]), [70, 30]);
    const pcts3 = ItemCatalog.computeVariantPercentages([{ weight: 1 }, { weight: 1 }, { weight: 1 }]);
    assert.equal(Math.round(pcts3.reduce((a, b) => a + b, 0)), 100);
    assert.equal(
        ItemCatalog.extractAssetShortName('/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C'),
        'BP_Moonstone_S'
    );
});

// ─── Testes DOM: Progressive Disclosure, Information Scent & Round-trip ──

test('Editor de loot de mob preserva item fora do catálogo, aplica progressive disclosure/information scent e faz round-trip completo', () => {
    const doc = createFakeDocument();
    const container = doc.createElement('div');
    doc.body.appendChild(container);

    const spiderZone = defaultConfig.zones.forbidden_forest_spider_hollow;
    let currentLoot = [
        ...JSON.parse(JSON.stringify(spiderZone.proceduralMobs[0].lootTable)),
        { itemId: 'legacy_unregistered_item', chance: 0.1, min: 1, max: 1 },
    ];

    LootEditor.renderMobLootEditor({
        container,
        entries: currentLoot,
        catalog: ItemCatalog.getCatalog(),
        onChange: (next) => { currentLoot = next; },
    });

    // Progressive disclosure: modo avançado começa fechado
    const advDetails = container.querySelector('.loot-advanced');
    assert.ok(advDetails);
    assert.equal(advDetails.open, false);

    // Information scent: spider_fang e acromantula_venom conhecidos com ícones reais; alerta âmbar para item sintético fora do catálogo
    const warnBadge = container.querySelector('.loot-warn-badge');
    assert.ok(warnBadge);
    assert.match(warnBadge.textContent, /1 fora do catálogo/);

    const rows = container.querySelectorAll('.loot-row');
    assert.equal(rows.length, 3);
    assert.equal(rows[0].classList.contains('is-unknown'), false);
    assert.equal(rows[1].classList.contains('is-unknown'), false);
    assert.equal(rows[2].classList.contains('is-unknown'), true);
    assert.ok(rows[0].querySelector('.loot-item-icon').src.includes('spider-fang.png'));
    assert.ok(rows[1].querySelector('.loot-item-icon').src.includes('UI_T_COL_SpiderAccromantula_Drawing.png'));
    assert.notEqual(rows[0].querySelector('.loot-item-icon').src, rows[1].querySelector('.loot-item-icon').src);
    assert.equal(rows[0].querySelector('.loot-chance-value').textContent, '75%');

    // Adicionar item via botão visual + escolher Wiggenweld via popover pesquisável
    const addBtn = container.querySelector('.loot-btn-add');
    addBtn.click();
    assert.equal(currentLoot.length, 4);

    const triggers = container.querySelectorAll('.loot-item-trigger');
    triggers[3].click();
    assert.equal(LootEditor.isItemPickerOpen(), true);

    const search = doc.body.querySelector('.loot-picker-search');
    search.value = 'wiggenweld';
    search.dispatchEvent({ type: 'input', target: search });
    const opts = doc.body.querySelectorAll('.loot-picker-item');
    assert.equal(opts.length, 1);
    assert.equal(opts[0].dataset.itemId, 'wiggenweld_potion');
    opts[0].click();
    assert.equal(LootEditor.isItemPickerOpen(), false);
    assert.equal(currentLoot[3].itemId, 'wiggenweld_potion');

    // Ajustar slider para 80% e min=3 / max=1 (deve auto-corrigir max para 3)
    const sliders = container.querySelectorAll('.loot-chance-slider');
    sliders[3].value = '80';
    sliders[3].dispatchEvent({ type: 'input', target: sliders[3] });
    const mins = container.querySelectorAll('.loot-min-input');
    const maxs = container.querySelectorAll('.loot-max-input');
    mins[3].value = '3';
    maxs[3].value = '1';
    mins[3].dispatchEvent({ type: 'change', target: mins[3] });
    assert.equal(currentLoot[3].chance, 0.8);
    assert.equal(currentLoot[3].min, 3);
    assert.equal(currentLoot[3].max, 3);

    // Round-trip: salvar no validador do servidor e reabrir
    const updatedZone = JSON.parse(JSON.stringify(spiderZone));
    updatedZone.proceduralMobs[0].lootTable = currentLoot;
    const saved = serializeZoneDefinition(normalizeZoneDefinition('forbidden_forest_spider_hollow', updatedZone));
    const reopenedLoot = saved.proceduralMobs[0].lootTable;

    assert.deepEqual(reopenedLoot, [
        { itemId: 'spider_fang', chance: 0.75, min: 1, max: 2 },
        { itemId: 'acromantula_venom', chance: 0.2, min: 1, max: 1 },
        { itemId: 'legacy_unregistered_item', chance: 0.1, min: 1, max: 1 },
        { itemId: 'wiggenweld_potion', chance: 0.8, min: 3, max: 3 },
    ]);

    // Modo avançado rejeita texto inválido com mensagem inline
    const rawArea = container.querySelector('.loot-raw-textarea');
    const applyBtn = container.querySelector('.loot-advanced-actions').querySelector('button');
    rawArea.value = 'spider_fang:0:1:2';
    applyBtn.click();
    const errMsg = container.querySelector('.loot-inline-msg');
    assert.equal(errMsg.classList.contains('is-error'), true);
    assert.match(errMsg.textContent, /chance/i);
    assert.equal(currentLoot.length, 4, 'Texto inválido não deve sobrescrever o estado');
});

test('Editor de variantes de recurso calcula %, oculta propAsset em progressive disclosure e protege última variante', () => {
    const doc = createFakeDocument();
    const container = doc.createElement('div');
    doc.body.appendChild(container);

    const spiderZone = defaultConfig.zones.forbidden_forest_spider_hollow;
    let currentVariants = JSON.parse(JSON.stringify(spiderZone.proceduralResources[0].variants));

    LootEditor.renderResourceVariantsEditor({
        container,
        variants: currentVariants,
        resourcePresets: RESOURCE_PROP_PRESETS,
        catalog: ItemCatalog.getCatalog(),
        onChange: (next) => { currentVariants = next; },
    });

    // Progressive disclosure: caminho propAsset e modo avançado fechados por padrão
    const assetDetails = container.querySelectorAll('.variant-asset-details');
    assert.equal(assetDetails.length, 2);
    assert.equal(assetDetails[0].open, false);
    assert.equal(container.querySelector('.loot-advanced').open, false);

    // Information scent: porcentagens 70% e 30% + barra ponderada
    const pctTexts = container.querySelectorAll('.variant-pct-value').map((el) => el.textContent);
    assert.deepEqual(pctTexts, ['70 (70%)', '30 (30%)']);
    const segs = container.querySelectorAll('.variant-dist-seg');
    assert.equal(segs[0].style.width, '70%');
    assert.equal(segs[1].style.width, '30%');

    // Ajustar peso da segunda variante para 70 => 50% / 50%
    const weightSliders = container.querySelectorAll('.variant-weight-slider');
    weightSliders[1].value = '70';
    weightSliders[1].dispatchEvent({ type: 'input', target: weightSliders[1] });
    assert.deepEqual(
        container.querySelectorAll('.variant-pct-value').map((el) => el.textContent),
        ['70 (50%)', '70 (50%)']
    );

    // Remover uma variante: permitido enquanto > 1
    const delButtons = container.querySelectorAll('.loot-row-del');
    assert.equal(delButtons[0].disabled, false);
    delButtons[1].click();
    assert.equal(currentVariants.length, 1);

    // Última variante deve ficar bloqueada (preserva invariante normalizeResourcePool)
    const remainingDel = container.querySelector('.loot-row-del');
    assert.equal(remainingDel.disabled, true);
    remainingDel.click();
    assert.equal(currentVariants.length, 1);

    // Regressão QA: peso salvo > 200 não é truncado para <= 200 pelo slider
    let heavyVariants = [
        { weight: 350, propAsset: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_L.BP_Moonstone_L_C', itemId: 'moonstone', minYield: 1, maxYield: 2 },
    ];
    LootEditor.renderResourceVariantsEditor({
        container,
        variants: heavyVariants,
        resourcePresets: RESOURCE_PROP_PRESETS,
        catalog: ItemCatalog.getCatalog(),
        onChange: (next) => { heavyVariants = next; },
    });
    const heavySlider = container.querySelector('.variant-weight-slider');
    assert.equal(Number(heavySlider.max), 350);
    assert.equal(Number(heavySlider.value), 350);
    heavySlider.dispatchEvent({ type: 'input', target: heavySlider });
    assert.equal(heavyVariants[0].weight, 350);
});

test('ui/index.html substituiu as textareas cruas pelos editores visuais e carrega os módulos na ordem correta', () => {
    const html = fs.readFileSync(path.join(__dirname, '../ui/index.html'), 'utf8');
    assert.equal(/id="inp-mob-loot"/.test(html), false);
    assert.equal(/id="inp-res-variants"/.test(html), false);
    assert.match(html, /id="mob-loot-editor"/);
    assert.match(html, /id="res-variants-editor"/);

    const idxCatalog = html.indexOf('src="item-catalog.js"');
    const idxEditor = html.indexOf('src="loot-editor.js"');
    const idxApp = html.indexOf('src="app.js"');
    assert.ok(idxCatalog > 0 && idxEditor > idxCatalog && idxApp > idxEditor, 'Ordem de scripts deve ser item-catalog -> loot-editor -> app');
});
