'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GridEngine = require('../resources/viccs-ui/ui/inventory/grid-engine');
const {
    createInventoryGridService,
    deepMergeConfig,
} = require('../resources/viccs-ui/server/inventory-grid-service');
const defaultGridConfig = require('../resources/viccs-ui/config/inventory-grid.default.json');

const UI_DIR = path.resolve(__dirname, '../resources/viccs-ui/ui/inventory');

test('itemInstanceKey prioriza metadata.instanceId e preserva fallback legado c:<name>:<slot>', () => {
    assert.equal(
        GridEngine.itemInstanceKey({
            source: 'custom',
            name: 'iron_pickaxe',
            slot: 4,
            metadata: { instanceId: 'tool-001', durability: 42, maxDurability: 100 },
        }),
        'c:iron_pickaxe:id:tool-001',
    );

    // Fallback exato quando metadata.instanceId não existe ou está vazio
    assert.equal(
        GridEngine.itemInstanceKey({
            source: 'custom',
            name: 'spider_fang',
            slot: 7,
        }),
        'c:spider_fang:7',
    );
    assert.equal(
        GridEngine.itemInstanceKey({
            source: 'custom',
            name: 'spider_fang',
            slot: 7,
            metadata: { instanceId: '   ' },
        }),
        'c:spider_fang:7',
    );

    // Native continua idêntico
    assert.equal(
        GridEngine.itemInstanceKey({
            source: 'native',
            itemId: 'WoundCleaning',
            variation: 'Gold',
        }),
        'n:WoundCleaning:Gold',
    );
});

test('DEFAULT_CATEGORIES inclui Materiais e Ferramentas sem quebrar categorias/aliases legados', () => {
    assert.ok(GridEngine.DEFAULT_CATEGORIES.includes('Materiais'));
    assert.ok(GridEngine.DEFAULT_CATEGORIES.includes('Ferramentas'));

    assert.equal(GridEngine.normalizeCategoryName('Ingredientes & Outros'), 'Ingredientes & Outros');
    assert.equal(GridEngine.normalizeCategoryName('Equipamentos'), 'Equipamentos');
    assert.equal(GridEngine.normalizeCategoryName('materiais'), 'Materiais');
    assert.equal(GridEngine.normalizeCategoryName('ferramentas'), 'Ferramentas');

    // Config antiga com alias explícito continua respeitada
    assert.equal(
        GridEngine.normalizeCategoryName('tool', defaultGridConfig),
        'Equipamentos',
    );

    const merged = deepMergeConfig(defaultGridConfig, {});
    assert.ok(merged.categories.includes('Materiais'));
    assert.ok(merged.categories.includes('Ferramentas'));
    assert.ok(merged.categories.includes('Ingredientes & Outros'));
    assert.ok(merged.categories.includes('Equipamentos'));
});

test('resolveItemSpec inclui stage, tier, quality, maxStack, durability, maxDurability e broken', () => {
    const rawMat = GridEngine.resolveItemSpec({
        source: 'custom',
        name: 'moonstone_ore',
        label: 'Minério de Pedra da Lua',
        category: 'Materiais',
        stage: 'raw',
        tier: 2,
        quality: 'fine',
        rarity: 'uncommon',
        maxStack: 200,
        weightKg: 0.6,
    });
    assert.equal(rawMat.stage, 'raw');
    assert.equal(rawMat.tier, 2);
    assert.equal(rawMat.quality, 'fine');
    assert.equal(rawMat.rarity, 'uncommon');
    assert.equal(rawMat.maxStack, 200);
    assert.equal(rawMat.durability, null);
    assert.equal(rawMat.maxDurability, null);
    assert.equal(rawMat.broken, false);

    // Durabilidade 0 não deve ser tratada como falsy
    const brokenTool = GridEngine.resolveItemSpec({
        source: 'custom',
        name: 'arcane_sickle',
        label: 'Foice Arcana',
        category: 'Ferramentas',
        rarity: 'legendary',
        tier: 5,
        quality: 'masterwork',
        metadata: {
            instanceId: 'sickle-99',
            durability: 0,
            maxDurability: 120,
            broken: true,
        },
    });
    assert.equal(brokenTool.rarity, 'legendary');
    assert.equal(brokenTool.tier, 5);
    assert.equal(brokenTool.quality, 'masterwork');
    assert.equal(brokenTool.durability, 0);
    assert.equal(brokenTool.maxDurability, 120);
    assert.equal(brokenTool.broken, true);

    // Item simples sem metadados de material/ferramenta
    const plain = GridEngine.resolveItemSpec({
        source: 'custom',
        name: 'unknown_trinket',
        label: 'Amuleto Simples',
    });
    assert.equal(plain.stage, 'none');
    assert.equal(plain.tier, null);
    assert.equal(plain.quality, null);
    assert.equal(plain.durability, null);
    assert.equal(plain.maxDurability, null);
    assert.equal(plain.broken, false);
});

test('filterItemsByStage e sortInventoryItems são puros e ordenam corretamente', () => {
    const items = [
        { source: 'custom', name: 'herb_raw', label: 'Ditamno Bruto', category: 'Materiais', stage: 'raw', tier: 1, quality: 'common', rarity: 'common', weightKg: 0.2, amount: 5 },
        { source: 'custom', name: 'essence_ref', label: 'Essência Refinada', category: 'Materiais', stage: 'refined', tier: 3, quality: 'superior', rarity: 'rare', weightKg: 0.5, amount: 2 },
        { source: 'custom', name: 'elixir_final', label: 'Elixir Supremo', category: 'Poções', stage: 'final', tier: 5, quality: 'masterwork', rarity: 'legendary', weightKg: 0.3, amount: 1 },
        { source: 'custom', name: 'iron_bar', label: 'Barra de Ferro', category: 'Materiais', stage: 'refined', tier: 2, quality: 'fine', rarity: 'uncommon', weightKg: 2.0, amount: 3 },
    ];
    const snapshot = items.map((i) => i.name);

    assert.equal(GridEngine.filterItemsByStage(items, 'all').length, 4);
    assert.deepEqual(GridEngine.filterItemsByStage(items, 'raw').map((i) => i.name), ['herb_raw']);
    assert.deepEqual(GridEngine.filterItemsByStage(items, 'refined').map((i) => i.name), ['essence_ref', 'iron_bar']);
    assert.deepEqual(GridEngine.filterItemsByStage(items, 'final').map((i) => i.name), ['elixir_final']);

    assert.deepEqual(GridEngine.sortInventoryItems(items, 'default').map((i) => i.name), snapshot);
    assert.deepEqual(
        GridEngine.sortInventoryItems(items, 'category').map((i) => i.name),
        ['iron_bar', 'herb_raw', 'essence_ref', 'elixir_final'],
    );
    assert.deepEqual(
        GridEngine.sortInventoryItems(items, 'name').map((i) => i.name),
        ['iron_bar', 'herb_raw', 'elixir_final', 'essence_ref'],
    );
    // Peso total desc: iron_bar (6.0), herb_raw (1.0), essence_ref (1.0), elixir_final (0.3)
    assert.deepEqual(
        GridEngine.sortInventoryItems(items, 'weight').map((i) => i.name),
        ['iron_bar', 'herb_raw', 'essence_ref', 'elixir_final'],
    );
    // Raridade desc: legendary -> rare -> uncommon -> common
    assert.deepEqual(
        GridEngine.sortInventoryItems(items, 'rarity').map((i) => i.name),
        ['elixir_final', 'essence_ref', 'iron_bar', 'herb_raw'],
    );

    // Pureza: array original intacto
    assert.deepEqual(items.map((i) => i.name), snapshot);
});

test('inventory-grid-service enriquece materiais e ferramentas via getItemsCatalog sem perder campos', async () => {
    const catalogMap = new Map([
        ['raw_oak_log', {
            id: 'raw_oak_log',
            label: 'Tora de Carvalho',
            icon: 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png',
            category: 'Materiais',
            weightKg: 1.5,
            rarity: 'common',
            stage: 'raw',
            tier: 1,
            quality: 'common',
            maxStack: 100,
            buyPrice: 12,
            sellPrice: 5,
        }],
        ['refined_silver_ingot', {
            id: 'refined_silver_ingot',
            label: 'Lingote de Prata Refinado',
            icon: 'fw://resources/viccs-ui/ui/assets/hl/items/moonstone.png',
            category: 'Materiais',
            weightKg: 0.9,
            rarity: 'rare',
            stage: 'refined',
            tier: 3,
            quality: 'superior',
            maxStack: 50,
            buyPrice: 64,
            sellPrice: 28,
        }],
        ['master_cauldron_tool', {
            id: 'master_cauldron_tool',
            label: 'Caldeirão de Mestre',
            icon: 'fw://resources/viccs-ui/ui/assets/hl/items/pewter-cauldron.png',
            category: 'Ferramentas',
            weightKg: 2.8,
            rarity: 'legendary',
            stage: 'final',
            tier: 5,
            quality: 'masterwork',
            maxStack: 1,
            durabilityMax: 100,
            buyPrice: 500,
            sellPrice: 220,
        }],
    ]);

    const svc = createInventoryGridService({
        defaultConfig: defaultGridConfig,
        getItemsCatalog: () => ({
            get: (id) => catalogMap.get(String(id)) || null,
            resolve: (id) => catalogMap.get(String(id)) || null,
        }),
        getCoreApi: () => ({ characters: { active: () => ({ id: 42, name: 'Testadora' }) } }),
        getInventoryApi: () => ({
            inventory: {
                get: async () => ({
                    items: [
                        { source: 'custom', slot: 1, name: 'raw_oak_log', amount: 4, customFlag: 'keep-me' },
                        { source: 'custom', slot: 2, name: 'refined_silver_ingot', amount: 2, metadata: { quality: 'masterwork' } },
                        {
                            source: 'custom',
                            slot: 3,
                            name: 'master_cauldron_tool',
                            amount: 1,
                            metadata: { instanceId: 'cauldron-abc', durability: 0, maxDurability: 100 },
                        },
                    ],
                }),
            },
        }),
        getDatabase: () => ({
            getInventoryLayout: async () => ({ characterId: 42, bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] }),
            saveInventoryLayout: async () => {},
            getRadialBindings: async () => [],
        }),
    });

    const state = await svc.buildPlayerGridState({ id: 7, house: 'slytherin' });

    const oak = state.items.find((i) => i.name === 'raw_oak_log');
    assert.equal(oak.label, 'Tora de Carvalho');
    assert.equal(oak.category, 'Materiais');
    assert.equal(oak.stage, 'raw');
    assert.equal(oak.tier, 1);
    assert.equal(oak.buyPrice, 12);
    assert.equal(oak.sellPrice, 5);
    assert.equal(oak.customFlag, 'keep-me');
    assert.equal(state.itemSpecs['c:raw_oak_log:1'].stage, 'raw');
    assert.equal(state.itemSpecs['c:raw_oak_log:1'].maxStack, 100);
    assert.equal(state.itemSpecs['c:raw_oak_log:1'].buyPrice, 12);

    const ingot = state.items.find((i) => i.name === 'refined_silver_ingot');
    assert.equal(ingot.stage, 'refined');
    assert.equal(ingot.tier, 3);
    assert.equal(ingot.quality, 'masterwork'); // metadata da instância prevalece
    assert.equal(state.itemSpecs['c:refined_silver_ingot:2'].quality, 'masterwork');

    const toolKey = 'c:master_cauldron_tool:id:cauldron-abc';
    const tool = state.items.find((i) => i.name === 'master_cauldron_tool');
    assert.equal(tool.instanceId, 'cauldron-abc');
    assert.equal(tool.durability, 0);
    assert.equal(tool.maxDurability, 100);
    assert.equal(tool.broken, true);
    assert.equal(state.itemSpecs[toolKey].durability, 0);
    assert.equal(state.itemSpecs[toolKey].maxDurability, 100);
    assert.equal(state.itemSpecs[toolKey].broken, true);
    assert.equal(state.itemSpecs[toolKey].rarity, 'legendary');
    assert.equal(state.itemSpecs[toolKey].tier, 5);
    assert.ok(state.placements[toolKey], 'ferramenta com instanceId deve ter placement próprio');
});

test('fallback sem getItemsCatalog e compatibilidade de placements antigos após restart', async () => {
    const legacyPlacements = {
        'c:spider_fang:0': { key: 'c:spider_fang:0', x: 5, y: 2, w: 1, h: 1, rotated: false },
        'n:WoundCleaning:': { key: 'n:WoundCleaning:', x: 8, y: 3, w: 1, h: 1, rotated: false },
    };

    const svc = createInventoryGridService({
        defaultConfig: defaultGridConfig,
        getItemsCatalog: null,
        getCoreApi: () => ({ characters: { active: () => ({ id: 99, name: 'Veterano' }) } }),
        getInventoryApi: () => ({
            inventory: {
                get: async () => ({
                    items: [
                        { source: 'custom', slot: 0, name: 'spider_fang', label: 'Presa de Aranha', amount: 3 },
                        { source: 'native', itemId: 'WoundCleaning', variation: '', holder: 'HealthPotionStorage', amount: 2 },
                        { source: 'custom', slot: 4, name: 'herb_sickle', label: 'Foice de Ervas', amount: 1, metadata: { instanceId: 'sickle-1', durability: 35, maxDurability: 50 } },
                    ],
                }),
            },
        }),
        getDatabase: () => ({
            getInventoryLayout: async () => ({ characterId: 99, bonusRows: 0, bonusWeightKg: 0, placements: legacyPlacements, safePins: ['c:spider_fang:0'] }),
            saveInventoryLayout: async () => {},
            getRadialBindings: async () => [],
        }),
    });

    const state = await svc.buildPlayerGridState({ id: 12, house: 'gryffindor' });

    // Placements antigos preservados exatamente nas mesmas coordenadas
    assert.equal(state.placements['c:spider_fang:0'].x, 5);
    assert.equal(state.placements['c:spider_fang:0'].y, 2);
    assert.equal(state.placements['n:WoundCleaning:'].x, 8);
    assert.equal(state.placements['n:WoundCleaning:'].y, 3);
    assert.deepEqual(state.safePins, ['c:spider_fang:0']);

    // Wiggenweld continua marcada como usável no fallback
    const wig = state.items.find((i) => i.itemId === 'WoundCleaning');
    assert.equal(wig.usable, true);

    // Nova instância com instanceId recebe placement separado sem sobrescrever antigos
    const sickleKey = 'c:herb_sickle:id:sickle-1';
    assert.ok(state.placements[sickleKey]);
    assert.equal(state.itemSpecs[sickleKey].durability, 35);
    assert.equal(state.itemSpecs[sickleKey].maxDurability, 50);
    assert.equal(state.itemSpecs[sickleKey].broken, false);
});

test('higiene visual da UI de inventário (sem backdrop-filter, classes e controles presentes)', () => {
    const html = fs.readFileSync(path.join(UI_DIR, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(UI_DIR, 'styles.css'), 'utf8');
    const js = fs.readFileSync(path.join(UI_DIR, 'app.js'), 'utf8');

    assert.equal(/backdrop-filter/i.test(css), false, 'styles.css não pode usar backdrop-filter');
    assert.ok(html.includes('id="inv-stage-pills"'));
    assert.ok(html.includes('id="inv-sort-select"'));
    assert.ok(css.includes('.rarity-common'));
    assert.ok(css.includes('.rarity-legendary'));
    assert.ok(css.includes('.tile-tier-badge'));
    assert.ok(css.includes('.tile-durability-track'));
    assert.ok(css.includes('.tile-broken-badge'));
    assert.ok(js.includes('QUEBRADA'));
    assert.ok(js.includes('sortInventoryItems'));
});
