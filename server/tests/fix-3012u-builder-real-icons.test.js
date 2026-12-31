'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '../..');
const BUILDER_DIR = path.join(REPO_ROOT, 'server/resources/viccs-builder');
const CATALOG_PATH = path.join(REPO_ROOT, 'server/data/viccs-builder-catalog.json');
const MAP_PATH = path.join(BUILDER_DIR, 'ui/assets/prop-icon-map.json');
const HL_PROPS_DIR = path.join(BUILDER_DIR, 'ui/assets/hl-props');
const CATALOG_ART_PATH = path.join(BUILDER_DIR, 'ui/studio/catalog-art.js');
const APP_JS_PATH = path.join(BUILDER_DIR, 'ui/studio/app.js');
const STYLES_CSS_PATH = path.join(BUILDER_DIR, 'ui/studio/styles.css');
const MAPPER_SCRIPT_PATH = path.join(BUILDER_DIR, 'scripts/map-builder-icons.py');

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function loadCatalogArtModule(extraGlobals = {}) {
    const code = fs.readFileSync(CATALOG_ART_PATH, 'utf8');
    const context = {
        ...extraGlobals,
    };
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(code, context, { filename: 'catalog-art.js' });
    return context.ViccsBuilderCatalogArt;
}

test('fix-3012u: prop-icon-map.json existe em UTF-8 sem BOM e mapeia IDs reais do catálogo', () => {
    assert.ok(fs.existsSync(MAPPER_SCRIPT_PATH), 'map-builder-icons.py deve existir');
    assert.ok(fs.existsSync(MAP_PATH), 'prop-icon-map.json deve existir');

    const rawBytes = fs.readFileSync(MAP_PATH);
    assert.ok(
        !(rawBytes[0] === 0xef && rawBytes[1] === 0xbb && rawBytes[2] === 0xbf),
        'prop-icon-map.json NÃO pode ter BOM UTF-8',
    );

    const iconMap = JSON.parse(rawBytes.toString('utf8'));
    assert.equal(typeof iconMap, 'object');
    assert.ok(!Array.isArray(iconMap));

    const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    const catalogIds = new Set(catalog.items.map((it) => it.id));
    const entries = Object.entries(iconMap);

    assert.ok(entries.length > 0, 'Cobertura de ícones reais deve ser > 0');
    assert.ok(entries.length <= catalog.items.length, 'Mapa não deve exceder o catálogo');

    for (const [propId, rawFile] of entries) {
        assert.ok(catalogIds.has(propId), `propId desconhecido no mapa: ${propId}`);
        assert.match(rawFile, /^UI_T_[A-Za-z0-9_.\-]+\.png$/, `Nome de arquivo não está no padrão raw UI_T_*.png: ${rawFile}`);
    }
});

test('fix-3012u: todos os PNGs referenciados existem em ui/assets/hl-props/ sem órfãos e são PNG válidos', () => {
    const iconMap = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8'));
    const referenced = new Set(Object.values(iconMap));

    assert.ok(fs.existsSync(HL_PROPS_DIR), 'Diretório ui/assets/hl-props deve existir');
    const diskFiles = fs.readdirSync(HL_PROPS_DIR).filter((name) => {
        return fs.statSync(path.join(HL_PROPS_DIR, name)).isFile();
    });

    assert.ok(referenced.size > 0, 'Deve haver PNGs reais referenciados');

    for (const fname of referenced) {
        const full = path.join(HL_PROPS_DIR, fname);
        assert.ok(fs.existsSync(full), `PNG referenciado ausente em hl-props/: ${fname}`);
        const header = fs.readFileSync(full).subarray(0, 8);
        assert.ok(header.equals(PNG_MAGIC), `Arquivo não é um PNG válido: ${fname}`);
    }

    const orphans = diskFiles.filter((f) => !referenced.has(f));
    assert.deepEqual(orphans, [], `Não deve haver PNGs órfãos não referenciados em hl-props/: ${orphans.join(', ')}`);
});

test('fix-3012u: props icônicos do FModel possuem mapeamento real esperado', () => {
    const iconMap = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8'));
    const expectedSubsets = [
        ['sm_hw_sd_armchair_a', /^UI_T_ArmChair_01_/],
        ['sm_sanc_armilarysphere', /^UI_T_Sanc_ArmilarySphere_01\.png$/],
        ['sm_sanc_bookcase_dwiz', /^UI_T_Sanc_Bookcase_01_Dwiz\.png$/],
        ['sm_sanc_cabinet_potnr', /^UI_T_Sanc_Cabinet_01_Potnr\.png$/],
        ['sm_sanc_rug_large_mzoo', /^UI_T_Sanc_RugLarge_01_Mzoo\.png$/],
        ['sm_sanc_rug_med_dwiz', /^UI_T_Sanc_RugMedium_01_Dwiz\.png$/],
        ['sm_hw_crestplaque_b', /^UI_T_SM_HW_CrestPlaque_A\.png$/],
        ['sm_gobstones_2s', /^UI_T_Quest_ZenobiasGobstone\.png$/],
        ['bp_moonstone_l_c', /^UI_T_Moonstone\.png$/],
        ['bp_ashwinderegg_nest_c', /^UI_T_AshwinderEggs\.png$/],
        ['bp_horklump_c', /^UI_T_HorklumpJuice\.png$/],
        ['bp_lacewingfly_c', /^UI_T_LacewingFlies\.png$/],
        ['bp_leechforagable_c', /^UI_T_LeechJuice\.png$/],
        ['sm_hw_bed_grf_a', /^UI_T_TransfigureBed\d\.png$/],
    ];

    for (const [propId, rx] of expectedSubsets) {
        assert.ok(iconMap[propId], `Esperava ícone real para ${propId}`);
        assert.match(iconMap[propId], rx, `Ícone inesperado para ${propId}: ${iconMap[propId]}`);
    }
});

test('fix-3012u: catalog-art.js prioriza hl-props/ sobre PROP_KEYWORD_TEXTURES e mantém fallback limpo', async () => {
    const iconMap = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8'));
    const fetchCalls = [];
    const Art = loadCatalogArtModule({
        fetch: async (url) => {
            fetchCalls.push(url);
            return {
                ok: true,
                status: 200,
                json: async () => iconMap,
            };
        },
    });

    await Art.loadPropIconMap();
    assert.ok(fetchCalls.length >= 1, 'loadPropIconMap deve buscar prop-icon-map.json via fetch');

    // Itens que TAMBÉM casam com PROP_KEYWORD_TEXTURES (book, cauldron, moonstone) devem usar hl-props/ primeiro.
    const bookcaseArt = Art.resolvePropArt({
        id: 'sm_sanc_bookcase_dwiz',
        label: 'Bookcase Dwiz',
        category: 'Biblioteca & Estudo',
        model: '/Game/Environment/Sanctuary/SM_Sanc_Bookcase_Dwiz.SM_Sanc_Bookcase_Dwiz',
    });
    assert.equal(bookcaseArt.isNativeIcon, true);
    assert.equal(bookcaseArt.isHlPropIcon, true);
    assert.equal(
        bookcaseArt.src,
        'fw://resources/viccs-builder/ui/assets/hl-props/UI_T_Sanc_Bookcase_01_Dwiz.png',
    );

    const moonstoneArt = Art.resolvePropArt({
        id: 'bp_moonstone_l_c',
        label: 'Moonstone L',
        category: 'Recursos & Colheita',
        model: '/Game/Gameplay/Foraging/BP_Moonstone_L.BP_Moonstone_L_C',
    });
    assert.equal(moonstoneArt.isNativeIcon, true);
    assert.equal(moonstoneArt.isHlPropIcon, true);
    assert.match(moonstoneArt.src, /\/hl-props\/UI_T_Moonstone\.png$/);

    // Lookup por basename do model quando id difere
    const byModelArt = Art.resolvePropArt({
        id: 'alias_custom_id',
        label: 'Poltrona',
        category: 'Mobília · Cadeiras & Bancos',
        model: '/Game/Environment/Hogwarts/SM_HW_SD_ArmChair_A.SM_HW_SD_ArmChair_A',
    });
    assert.equal(byModelArt.isNativeIcon, true);
    assert.equal(byModelArt.isHlPropIcon, true);
    assert.match(byModelArt.src, /\/hl-props\/UI_T_ArmChair_01_/);

    // Item sem ícone real e sem keyword cai no fallback da categoria
    const fallbackArt = Art.resolvePropArt({
        id: 'sm_hw_dao_shrunkenheada',
        label: 'ShrunkenHeadA',
        category: 'Artes das Trevas & Curiosidades',
        model: '/Game/Environment/Hogwarts/SM_HW_DAO_ShrunkenHeadA.SM_HW_DAO_ShrunkenHeadA',
    });
    assert.equal(fallbackArt.isNativeIcon, false);
    assert.equal(fallbackArt.isHlPropIcon, false);
    assert.match(fallbackArt.src, /artes-trevas\.svg$/);
});

test('fix-3012u: loadPropIconMap lida com falha de fetch sem lançar exceção', async () => {
    const Art = loadCatalogArtModule({
        fetch: async () => {
            throw new Error('offline');
        },
    });
    const map = await Art.loadPropIconMap();
    assert.deepEqual({ ...map }, {});
});

test('fix-3012u: styles.css e app.js sem backdrop-filter, sem ellipsis e com renderização nítida', () => {
    const css = fs.readFileSync(STYLES_CSS_PATH, 'utf8');
    const appJs = fs.readFileSync(APP_JS_PATH, 'utf8');

    assert.equal(/backdrop-filter/i.test(css), false, 'styles.css NÃO pode conter backdrop-filter');
    assert.equal(/text-overflow\s*:\s*ellipsis/i.test(css), false, 'styles.css NÃO pode conter text-overflow: ellipsis');
    assert.match(css, /\.asset-thumb\s*\{[\s\S]*?object-fit\s*:\s*contain/, '.asset-thumb deve usar object-fit: contain');
    assert.match(css, /\.asset-thumb-wrap\.is-fallback/, 'styles.css deve estilizar fallback bordô/ouro');
    assert.match(css, /\.asset-thumb\.is-fallback-svg/, 'styles.css deve neutralizar SVG fallback fora da paleta');

    assert.match(appJs, /Art\.loadPropIconMap/, 'app.js deve carregar prop-icon-map.json no boot');
    assert.match(appJs, /is-hl-prop/, 'app.js deve marcar cards com ícone real hl-props');
    assert.match(appJs, /'HL Asset'/, 'app.js deve exibir badge HL Asset');
    assert.match(appJs, /'Categoria'/, 'app.js deve exibir badge Categoria');
});
