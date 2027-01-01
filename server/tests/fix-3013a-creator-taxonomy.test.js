// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Wave 1.20.3.0.0.13a (Frente B)
// Character Creator Taxonomy, Slot Budget & Presets Salvos
// Arquivo: server/tests/fix-3013a-creator-taxonomy.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CREATOR_DIR = path.resolve(__dirname, '..', 'resources', 'hmp-characters', 'dist');
const CREATOR_JS_PATH = path.join(CREATOR_DIR, 'creator.js');
const CREATOR_HTML_PATH = path.join(CREATOR_DIR, 'creator.html');

const creator = require(CREATOR_JS_PATH);

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem(k) {
            return map.has(k) ? map.get(k) : null;
        },
        setItem(k, v) {
            map.set(k, String(v));
        },
        removeItem(k) {
            map.delete(k);
        },
        dump() {
            return Object.fromEntries(map.entries());
        },
    };
}

test('fix-3013a: constantes canonicas de taxonomia, presets e MAX_LOOK_BYTES', () => {
    assert.equal(creator.MAX_LOOK_BYTES, 60000);
    assert.equal(creator.PRESETS_STORAGE_KEY, 'accio_creator_presets_v1');
    assert.equal(creator.MAX_SAVED_PRESETS, 8);
    assert.equal(creator.MAX_PRESET_BYTES, 12000);
    assert.deepEqual(creator.TAXONOMY_CATEGORIES, ['hairStyle', 'faceShape', 'preset']);
    assert.deepEqual(
        creator.TAXONOMY_CHIPS.map((c) => c.label),
        ['Todos', 'Feminino', 'Masculino', 'Vanilla', 'Mod'],
    );
    assert.deepEqual(Object.keys(creator.HEX_MODE_CONFIG).sort(), ['beard', 'brow', 'eye', 'hair']);
    assert.equal(creator.SLOT_BUDGET_LIMITS.hairStyle, 120);
});

test('fix-3013a: classificacao Vanilla/Mod e Feminino/Masculino/Unissex', () => {
    const sampleIds = [
        'Female_Hair_Long_01',
        'Male_Hair_Short_02',
        'Mod_Female_Hair_Curly',
        'Custom_Male_Hair_Braids',
        'Hair_Neutral_05',
    ];
    const catalog = creator.buildTaxonomyCatalog('hairStyle', sampleIds, 5);
    assert.equal(catalog.length, 5);

    assert.equal(catalog[0].origin, 'vanilla');
    assert.equal(catalog[0].presentation, 'female');

    assert.equal(catalog[1].origin, 'vanilla');
    assert.equal(catalog[1].presentation, 'male');

    assert.equal(catalog[2].origin, 'mod');
    assert.equal(catalog[2].presentation, 'female');

    assert.equal(catalog[3].origin, 'mod');
    assert.equal(catalog[3].presentation, 'male');

    assert.equal(catalog[4].origin, 'vanilla');
    assert.equal(catalog[4].presentation, 'unisex');

    // Fallback de hairStyle (52) marca indices > 50 como mod
    const fallbackHair = creator.buildTaxonomyCatalog('hairStyle', null, 52);
    assert.equal(fallbackHair.length, 52);
    assert.equal(fallbackHair[49].origin, 'vanilla');
    assert.equal(fallbackHair[50].origin, 'mod');
    assert.equal(fallbackHair[51].origin, 'mod');
});

test('fix-3013a: filtros por chips e combinacao apresentacao + origem', () => {
    const catalog = creator.buildTaxonomyCatalog('hairStyle', [
        'Female_Hair_01',
        'Male_Hair_02',
        'Mod_Female_Hair_03',
        'Mod_Male_Hair_04',
        'Neutral_Hair_05',
    ]);

    let filters = { presentation: 'all', origin: 'all', query: '' };
    assert.equal(creator.filterTaxonomyItems(catalog, filters).length, 5);

    // Feminino exclui masculino e mantem feminino + unissex
    filters = creator.toggleTaxonomyChip(filters, 'female');
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, filters).map((i) => i.index),
        [1, 3, 5],
    );

    // Combina Feminino + Mod
    filters = creator.toggleTaxonomyChip(filters, 'mod');
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, filters).map((i) => i.index),
        [3],
    );

    // Toggle off de Mod volta para Feminino
    filters = creator.toggleTaxonomyChip(filters, 'mod');
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, filters).map((i) => i.index),
        [1, 3, 5],
    );

    // Troca para Masculino e Vanilla
    filters = creator.toggleTaxonomyChip(filters, 'male');
    filters = creator.toggleTaxonomyChip(filters, 'vanilla');
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, filters).map((i) => i.index),
        [2, 5],
    );

    // Todos reseta apresentacao e origem
    filters = creator.toggleTaxonomyChip(filters, 'all');
    assert.equal(filters.presentation, 'all');
    assert.equal(filters.origin, 'all');
    assert.equal(creator.filterTaxonomyItems(catalog, filters).length, 5);
});

test('fix-3013a: busca textual por rotulo, indice, tag e consulta vazia sem erro', () => {
    const catalog = creator.buildTaxonomyCatalog('faceShape', [
        'Face_Oval_Fem',
        'Face_Angular_Masc',
        'Mod_Face_Elfica',
    ]);

    assert.equal(creator.filterTaxonomyItems(catalog, { query: '' }).length, 3);
    assert.equal(creator.filterTaxonomyItems(catalog, { query: '   ' }).length, 3);
    assert.equal(creator.filterTaxonomyItems(catalog, { query: null }).length, 3);

    // Busca por rotulo / tag
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, { query: 'oval' }).map((i) => i.index),
        [1],
    );
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, { query: 'mod' }).map((i) => i.index),
        [3],
    );
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, { query: '#2' }).map((i) => i.index),
        [2],
    );
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, { query: '03' }).map((i) => i.index),
        [3],
    );
    // Sem acento / caixa alta
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, { query: 'ELFICA' }).map((i) => i.index),
        [3],
    );
    // Sem resultado
    assert.deepEqual(
        creator.filterTaxonomyItems(catalog, { query: 'inexistente_xyz' }),
        [],
    );
});

test('fix-3013a: computeSlotBudget calcula estados ok, warn e over', () => {
    const normal = creator.computeSlotBudget({ hairStyle: 52, faceShape: 15, preset: 30 });
    assert.equal(normal.byCategory.hairStyle.label, '52 / 120 slots');
    assert.equal(normal.byCategory.hairStyle.status, 'ok');
    assert.equal(normal.byCategory.faceShape.label, '15 / 40 slots');
    assert.equal(normal.byCategory.preset.label, '30 / 60 slots');
    assert.equal(normal.total.label, '97 / 220 slots');
    assert.equal(normal.total.status, 'ok');

    const warn = creator.computeSlotBudget({ hairStyle: 108, faceShape: 35, preset: 55 });
    assert.equal(warn.byCategory.hairStyle.status, 'warn');
    assert.equal(warn.byCategory.faceShape.status, 'warn');
    assert.equal(warn.total.status, 'warn');

    const over = creator.computeSlotBudget({ hairStyle: 130, faceShape: 10, preset: 10 });
    assert.equal(over.byCategory.hairStyle.status, 'over');
});

test('fix-3013a: presets salvos respeitam HEX_MODE_CONFIG, limite 8, tamanho < 12KB e localStorage', () => {
    const storage = createMemoryStorage();
    assert.deepEqual(creator.loadSavedPresets(storage), []);

    // Salva preset com todas as cores livres de HEX_MODE_CONFIG (incluindo 'hair' em sobrancelha/barba)
    const firstPreset = creator.buildPresetSnapshot({
        id: 'p-1',
        name: 'Auror Bordô',
        dorm: 'witch',
        selections: { preset: 2, faceShape: 4, hairStyle: 12, eyeColour: 3 },
        hairHex: '#6f1f18',
        eyeHex: '#2e5d7a',
        browHex: 'hair',
        facialHairHex: 'hair',
        wardrobe: { outfit: 'Outfit_003_Basic', back: 'Back_004_Basic', hoodUp: true },
        voiceTone: 2,
        voicePitch: 4,
    });

    assert.equal(firstPreset.customColors.hairColour, '#6f1f18');
    assert.equal(firstPreset.customColors.eyeColour, '#2e5d7a');
    assert.equal(firstPreset.customColors.browColour, 'hair');
    assert.equal(firstPreset.customColors.facialHairColor, 'hair');
    assert.equal(firstPreset.wardrobe.hoodUp, true);

    let list = [];
    const save1 = creator.savePresetToList(list, firstPreset);
    assert.equal(save1.ok, true);
    assert.ok(save1.bytes < creator.MAX_PRESET_BYTES);
    list = save1.presets;
    assert.equal(creator.persistSavedPresets(list, storage), true);

    const loaded = creator.loadSavedPresets(storage);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, 'Auror Bordô');
    assert.equal(loaded[0].customColors.hairColour, '#6f1f18');
    assert.equal(loaded[0].customColors.browColour, 'hair');
    assert.match(creator.formatPresetSummary(loaded[0]), /Cabelo #12/);
    assert.match(creator.formatPresetSummary(loaded[0]), /4 cores livres/);

    // Limite maximo de 8 presets
    for (let i = 2; i <= 8; i++) {
        const res = creator.savePresetToList(
            list,
            creator.buildPresetSnapshot({ id: `p-${i}`, name: `Preset ${i}`, selections: { hairStyle: i } }),
        );
        assert.equal(res.ok, true);
        list = res.presets;
    }
    assert.equal(list.length, 8);

    const overflow = creator.savePresetToList(
        list,
        creator.buildPresetSnapshot({ id: 'p-9', name: 'Excedente', selections: { hairStyle: 9 } }),
    );
    assert.equal(overflow.ok, false);
    assert.match(overflow.reason, /Limite de 8 presets/);
    assert.equal(overflow.presets.length, 8);

    // Excluir preset
    const afterDel = creator.deletePresetFromList(list, 'p-4');
    assert.equal(afterDel.ok, true);
    assert.equal(afterDel.presets.length, 7);
    assert.equal(afterDel.presets.some((p) => p.id === 'p-4'), false);

    // Rejeitar preset >= 12KB
    const hugeSelections = {};
    for (let i = 0; i < 1200; i++) {
        hugeSelections[`campo_extra_${i}`] = 100 + i;
    }
    const oversized = {
        id: 'p-huge',
        name: 'Gigante',
        selections: hugeSelections,
        customColors: {},
    };
    const hugeCheck = creator.validatePresetPayload(oversized);
    assert.equal(hugeCheck.ok, false);
    assert.ok(hugeCheck.bytes >= creator.MAX_PRESET_BYTES);
    assert.match(hugeCheck.reason, /12 KB/);

    // JSON corrompido no localStorage nao quebra
    storage.setItem(creator.PRESETS_STORAGE_KEY, '{json-invalido');
    assert.deepEqual(creator.loadSavedPresets(storage), []);

    // Entrada oversized gravada manualmente e ignorada ao carregar
    storage.setItem(creator.PRESETS_STORAGE_KEY, JSON.stringify([firstPreset, oversized]));
    const filteredLoaded = creator.loadSavedPresets(storage);
    assert.equal(filteredLoaded.length, 1);
    assert.equal(filteredLoaded[0].id, 'p-1');
});

test('fix-3013a: invariantes de UI e preservacao de codigo em creator.html e creator.js', () => {
    const html = fs.readFileSync(CREATOR_HTML_PATH, 'utf8');
    const js = fs.readFileSync(CREATOR_JS_PATH, 'utf8');

    // ZERO text-overflow: ellipsis
    assert.equal(/text-overflow\s*:\s*ellipsis/i.test(html), false, 'creator.html nao pode conter text-overflow: ellipsis');
    assert.equal(/text-overflow\s*:\s*ellipsis/i.test(js), false, 'creator.js nao pode conter text-overflow: ellipsis');

    // ZERO backdrop-filter
    assert.equal(/backdrop-filter/i.test(html), false, 'creator.html nao pode conter backdrop-filter');
    assert.equal(/backdrop-filter/i.test(js), false, 'creator.js nao pode conter backdrop-filter');

    // ZERO emoji
    const emojiRe = /\p{Extended_Pictographic}/u;
    assert.equal(emojiRe.test(html), false, 'creator.html nao pode conter emoji');
    assert.equal(emojiRe.test(js), false, 'creator.js nao pode conter emoji');

    // Elementos obrigatorios da barra de taxonomia e presets
    for (const token of [
        'id="taxonomy-disclosure"',
        'id="taxonomy-budget-badge"',
        'id="inp-taxonomy-search"',
        'data-tax-chip="all"',
        'data-tax-chip="female"',
        'data-tax-chip="male"',
        'data-tax-chip="vanilla"',
        'data-tax-chip="mod"',
        'Todos',
        'Feminino',
        'Masculino',
        'Vanilla',
        'Mod',
        'id="presets-disclosure"',
        'id="btn-preset-save"',
        'Salvar Atual',
        'Presets Salvos',
        'id="presets-list"',
        '@media (max-width: 1366px), (max-height: 768px)',
    ]) {
        assert.equal(html.includes(token), true, `creator.html deve conter ${token}`);
    }

    // Logica existente preservada em creator.js
    for (const token of [
        'const HEX_MODE_CONFIG',
        'function applyUndo()',
        'function applySnapshot(',
        'const MAX_LOOK_BYTES = 60000;',
        "const PRESETS_STORAGE_KEY = 'accio_creator_presets_v1';",
        'const MAX_SAVED_PRESETS = 8;',
        'const MAX_PRESET_BYTES = 12000;',
    ]) {
        assert.equal(js.includes(token), true, `creator.js deve preservar ${token}`);
    }
});
