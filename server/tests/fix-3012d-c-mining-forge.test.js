// ═══════════════════════════════════════════════════════════════
// Fix 3012d — Frente C: Cadeia Mineração -> Forja (Life Skill v1)
// Valida itens, ferramentas, estações, nós, receitas, assets HL
// raw em disco, schema viccs-items, fluxo coleta -> fundição ->
// forja de ferramenta e reparo em estação.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    MINING_FORGE_DATA,
    getStations,
    getNodes,
    getRecipes,
    getItems,
    canRepairAtStation,
} = require('../resources/viccs-lifeskills/server/chains/mining-blacksmithing');

const { validateItemInput } = require('../resources/viccs-items/server/item-schema');

const ICON_DIR = path.resolve(__dirname, '../resources/viccs-ui/ui/assets/hl/lifeskills');
const ICON_PREFIX = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

const ALLOWED_ICONS = new Set([
    'UI_T_Moonstone.png',
    'UI_T_RarefiedMoonStone.png',
    'UI_T_Category_Resources.png',
    'UI_T_Category_Recipes.png',
    'UI_T_Category_Final.png',
    'UI_T_Sanc_IdentificationStation_01.png',
    'UI_T_Spider_Fang_Refined.png',
    'UI_T_Sanc_MaterialRefiner.png',
    'UI_T_Quest_DAD_Goblin_Byproduct.png',
    'UI_T_MoonstonePowder.png',
    'ls_gen_pickaxe.png',
    'ls_gen_axe.png',
    'ls_gen_sickle.png',
    'ls_gen_ingot.png',
    'ls_gen_stone.png',
    'ls_gen_plank.png',
    'ls_gen_handle.png',
]);

function assertValidIcon(iconUrl, contextLabel) {
    assert.equal(typeof iconUrl, 'string', `${contextLabel}: icon deve ser string`);
    assert.ok(iconUrl.startsWith(ICON_PREFIX), `${contextLabel}: icon fora de ${ICON_PREFIX}: ${iconUrl}`);
    const fileName = iconUrl.slice(ICON_PREFIX.length);
    assert.ok(ALLOWED_ICONS.has(fileName), `${contextLabel}: icon nao esta na lista HL permitida: ${fileName}`);
    assert.ok(fs.existsSync(path.join(ICON_DIR, fileName)), `${contextLabel}: PNG ausente no disco: ${fileName}`);
}

test('ferramentas ls_pickaxe_t1..t4 seguem contrato de raridade, durabilidade, neverBreak e schema', () => {
    const tools = MINING_FORGE_DATA.tools;
    const byId = new Map(tools.map((t) => [t.id, t]));

    assert.equal(tools.length, 4);

    assert.equal(byId.get('ls_pickaxe_t1').rarity, 'common');
    assert.equal(byId.get('ls_pickaxe_t1').durabilityMax, 65);
    assert.equal(byId.get('ls_pickaxe_t1').neverBreak, false);

    assert.equal(byId.get('ls_pickaxe_t2').rarity, 'uncommon');
    assert.equal(byId.get('ls_pickaxe_t2').durabilityMax, 95);
    assert.equal(byId.get('ls_pickaxe_t2').neverBreak, false);

    assert.equal(byId.get('ls_pickaxe_t3').rarity, 'rare');
    assert.equal(byId.get('ls_pickaxe_t3').durabilityMax, 150);
    assert.equal(byId.get('ls_pickaxe_t3').neverBreak, true);

    assert.equal(byId.get('ls_pickaxe_t4').rarity, 'arcane');
    assert.equal(byId.get('ls_pickaxe_t4').durabilityMax, 220);
    assert.equal(byId.get('ls_pickaxe_t4').neverBreak, true);

    const catalog = require('../resources/viccs-items/config/catalog.default.json');
    const itemIds = new Set([...getItems().map((i) => i.id), ...catalog.items.map((i) => i.id)]);
    for (const tool of tools) {
        assert.equal(tool.equipSlot, 'Tool');
        assert.equal(tool.kind, 'tool');
        assert.equal(tool.crystalAllowed, false);
        assert.ok(tool.repairMaterial && itemIds.has(tool.repairMaterial), `${tool.id}: repairMaterial invalido`);
        assertValidIcon(tool.icon, tool.id);
        const validation = validateItemInput(tool);
        assert.equal(validation.ok, true, `${tool.id} falhou schema: ${validation.errors.join('; ')}`);
    }
});

test('todos os itens brutos, refinados e finais estao presentes, sem Cristais e validos no schema viccs-items', () => {
    const items = getItems();
    const byId = new Map(items.map((i) => [i.id, i]));

    const expectedRaw = [
        'ls_rough_stone',
        'ls_iron_ore',
        'ls_silver_ore',
        'ls_goblin_iron_ore',
        'ls_moonstone_ore',
    ];
    const expectedRefined = [
        'ls_cut_stone',
        'ls_iron_ingot',
        'ls_silver_ingot',
        'ls_goblin_steel_ingot',
        'ls_moonsteel_ingot',
    ];
    const expectedFinal = [
        'ls_iron_clasp',
        'ls_silver_amulet_base',
        'ls_moonsteel_blade_core',
    ];

    for (const id of expectedRaw) {
        assert.ok(byId.has(id), `raw ausente: ${id}`);
        assert.equal(byId.get(id).stage, 'raw', `${id} deveria ser stage raw`);
    }
    for (const id of expectedRefined) {
        assert.ok(byId.has(id), `refined ausente: ${id}`);
        assert.equal(byId.get(id).stage, 'refined', `${id} deveria ser stage refined`);
    }
    for (const id of expectedFinal) {
        assert.ok(byId.has(id), `final ausente: ${id}`);
        assert.equal(byId.get(id).stage, 'final', `${id} deveria ser stage final`);
    }

    assert.equal(byId.get('ls_goblin_iron_ore').tier, 4);
    assert.equal(byId.get('ls_goblin_steel_ingot').tier, 4);
    assert.equal(byId.get('ls_moonstone_ore').tier, 5);
    assert.equal(byId.get('ls_moonsteel_ingot').tier, 5);
    assert.equal(byId.get('ls_silver_amulet_base').tier, 3);
    assert.equal(byId.get('ls_moonsteel_blade_core').tier, 5);

    for (const item of items) {
        assert.equal(item.crystalAllowed, false, `${item.id}: crystalAllowed deve ser false`);
        assertValidIcon(item.icon, item.id);
        const validation = validateItemInput(item);
        assert.equal(validation.ok, true, `${item.id} falhou schema: ${validation.errors.join('; ')}`);
    }

    // getItems() nao deve duplicar IDs
    assert.equal(items.length, byId.size);
    // Todos os itens finais/materiais tem precos inteiros em Galeoes
    for (const item of items) {
        assert.ok(Number.isInteger(item.buyPrice) && item.buyPrice >= 0);
        assert.ok(Number.isInteger(item.sellPrice) && item.sellPrice >= 0);
    }
});

test('estacoes seguem taxas Hogwarts 0 G / Hogsmeade > 0 G, alt+f e coords reais', () => {
    const stations = getStations();
    const byId = new Map(stations.map((s) => [s.id, s]));

    assert.equal(stations.length, 5);

    const expected = [
        ['hogwarts_quarry_smelter', 'hogwarts', 0, 1, 2, { x: 366710, y: -461610, z: -82610 }],
        ['hogwarts_basic_anvil', 'hogwarts', 0, 1, 2, { x: 366750, y: -461650, z: -82610 }],
        ['hogsmeade_master_furnace', 'hogsmeade', 8, 3, 5, { x: 389380, y: -512620, z: -83231.8 }],
        ['hogsmeade_master_forge', 'hogsmeade', 14, 3, 5, { x: 389450, y: -512590, z: -83231.8 }],
        ['hogsmeade_repair_anvil', 'hogsmeade', 5, 1, 5, null],
    ];

    for (const [id, location, fee, tierMin, tierMax, pos] of expected) {
        const s = byId.get(id);
        assert.ok(s, `estacao ausente: ${id}`);
        assert.equal(s.location, location);
        assert.equal(s.feeGalleons, fee);
        assert.equal(s.tierMin, tierMin);
        assert.equal(s.tierMax, tierMax);
        assert.equal(s.interactionKey, 'alt+f');
        assert.equal(s.standalonePrompt, false);
        assert.equal(s.crystalAllowed, false);
        if (pos) assert.deepEqual(s.position, pos);
        assertValidIcon(s.icon, id);
    }

    assert.ok(getStations({ location: 'hogwarts' }).every((s) => s.feeGalleons === 0));
    assert.ok(getStations({ location: 'hogsmeade' }).every((s) => s.feeGalleons > 0));
});

test('nos de mineracao exigem Picareta, alt+f, respawnSec, xp e drops validos', () => {
    const nodes = getNodes();
    const itemById = new Map(getItems().map((i) => [i.id, i]));

    assert.equal(nodes.length, 4);

    for (const node of nodes) {
        assert.equal(node.skillId, 'mining');
        assert.equal(node.interactionKey, 'alt+f');
        assert.equal(node.standalonePrompt, false);
        assert.equal(node.crystalAllowed, false);
        assert.ok(Number.isInteger(node.respawnSec) && node.respawnSec > 0);
        assert.ok(Number.isInteger(node.xp) && node.xp > 0);
        assert.ok(node.requiredTool && node.requiredTool.startsWith('ls_pickaxe_'), `${node.id}: exige Picareta`);
        assert.ok(itemById.has(node.requiredTool), `${node.id}: ferramenta inexistente`);
        assert.ok(Array.isArray(node.drops) && node.drops.length > 0);
        for (const drop of node.drops) {
            assert.ok(itemById.has(drop.itemId), `${node.id}: drop invalido ${drop.itemId}`);
        }
        assertValidIcon(node.icon, node.id);
    }
});

test('receitas de fundicao e forja cobrem todos os materiais/ferramentas sem referencias quebradas', () => {
    const recipes = getRecipes();
    const catalog = require('../resources/viccs-items/config/catalog.default.json');
    const itemIds = new Set([...getItems().map((i) => i.id), ...catalog.items.map((i) => i.id)]);
    const stationById = new Map(getStations().map((s) => [s.id, s]));

    const refineRecipes = getRecipes({ skillId: 'mining', action: 'refine' });
    const craftRecipes = getRecipes({ skillId: 'blacksmithing', action: 'craft' });

    assert.ok(refineRecipes.length >= 5);
    assert.ok(craftRecipes.length >= 10);

    for (const recipe of recipes) {
        assert.equal(recipe.crystalAllowed, false);
        assert.ok(Number.isInteger(recipe.xp) && recipe.xp > 0);
        assert.ok(Array.isArray(recipe.inputs) && recipe.inputs.length > 0);
        assert.ok(Array.isArray(recipe.outputs) && recipe.outputs.length > 0);
        assertValidIcon(recipe.icon, recipe.id);

        for (const inp of recipe.inputs) {
            assert.ok(itemIds.has(inp.itemId), `${recipe.id}: input inexistente ${inp.itemId}`);
            assert.ok(Number.isInteger(inp.qty) && inp.qty > 0);
        }
        for (const out of recipe.outputs) {
            assert.ok(itemIds.has(out.itemId), `${recipe.id}: output inexistente ${out.itemId}`);
            assert.ok(Number.isInteger(out.qty) && out.qty > 0);
        }

        const primaryStation = stationById.get(recipe.stationId);
        assert.ok(primaryStation, `${recipe.id}: stationId invalido ${recipe.stationId}`);
        assert.ok(
            recipe.tier >= primaryStation.tierMin && recipe.tier <= primaryStation.tierMax,
            `${recipe.id}: tier ${recipe.tier} fora do intervalo da estacao ${primaryStation.id}`,
        );
        if (recipe.tier <= 2) {
            assert.equal(primaryStation.location, 'hogwarts');
            assert.equal(primaryStation.feeGalleons, 0);
        } else {
            assert.equal(primaryStation.location, 'hogsmeade');
            assert.ok(primaryStation.feeGalleons > 0);
        }
    }
});

test('cadeia completa simulada: coleta -> fundicao -> forja de ferramenta -> reparo em estacao', () => {
    const bag = new Map();
    const add = (itemId, qty) => bag.set(itemId, (bag.get(itemId) || 0) + qty);
    const take = (itemId, qty) => {
        const cur = bag.get(itemId) || 0;
        assert.ok(cur >= qty, `estoque insuficiente de ${itemId}: tem ${cur}, precisa ${qty}`);
        bag.set(itemId, cur - qty);
    };
    const runRecipe = (recipeId) => {
        const [recipe] = getRecipes().filter((r) => r.id === recipeId);
        assert.ok(recipe, `receita nao encontrada: ${recipeId}`);
        for (const inp of recipe.inputs) take(inp.itemId, inp.qty);
        for (const out of recipe.outputs) add(out.itemId, out.qty);
        return recipe;
    };

    // 1. Coleta (nós de Pedra Bruta e Minério de Ferro com Picareta T1)
    const stoneNode = getNodes({ requiredTool: 'ls_pickaxe_t1' }).find((n) => n.id === 'node_mining_quarry_stone');
    const ironNode = getNodes({ requiredTool: 'ls_pickaxe_t1' }).find((n) => n.id === 'node_mining_iron_vein');
    assert.ok(stoneNode && ironNode);
    add('ls_rough_stone', 2);
    add('ls_iron_ore', 15); // 5 lingotes de ferro (4 forja + 1 reparo)

    // 2. Fundição (Hogwarts 0 G)
    const cutRecipe = runRecipe('refine_cut_stone');
    assert.equal(cutRecipe.stationId, 'hogwarts_quarry_smelter');
    for (let i = 0; i < 5; i++) runRecipe('refine_iron_ingot');
    assert.equal(bag.get('ls_cut_stone'), 1);
    assert.equal(bag.get('ls_iron_ingot'), 5);

    // 3. Forja da Picareta T2 (Hogwarts 0 G)
    const forgeRecipe = runRecipe('craft_pickaxe_t2');
    assert.equal(forgeRecipe.stationId, 'hogwarts_basic_anvil');
    assert.equal(bag.get('ls_pickaxe_t2'), 1);
    assert.equal(bag.get('ls_iron_ingot'), 1);

    // 4. Reparo em estação (Hogsmeade 5 G + material)
    const denyAtBasic = canRepairAtStation('hogwarts_basic_anvil', 'ls_pickaxe_t2');
    assert.equal(denyAtBasic.ok, false);
    assert.equal(denyAtBasic.reason, 'station_does_not_support_repair');

    const denyNonTool = canRepairAtStation('hogsmeade_repair_anvil', 'ls_rough_stone');
    assert.equal(denyNonTool.ok, false);
    assert.equal(denyNonTool.reason, 'item_not_repairable');

    const denyCrystal = canRepairAtStation('hogsmeade_repair_anvil', {
        id: 'fake_tool',
        kind: 'tool',
        tier: 1,
        durabilityMax: 50,
        repairMaterial: 'ls_iron_ingot',
        crystalAllowed: true,
    });
    assert.equal(denyCrystal.ok, false);
    assert.equal(denyCrystal.reason, 'crystal_forbidden');

    const quoteT2 = canRepairAtStation('hogsmeade_repair_anvil', 'ls_pickaxe_t2');
    assert.equal(quoteT2.ok, true);
    assert.equal(quoteT2.feeGalleons, 5);
    assert.equal(quoteT2.repairMaterial, 'ls_iron_ingot');
    assert.equal(quoteT2.neverBreak, false);
    assert.equal(quoteT2.crystalAllowed, false);
    take(quoteT2.repairMaterial, 1);
    assert.equal(bag.get('ls_iron_ingot'), 0);

    const quoteT4 = canRepairAtStation('hogsmeade_repair_anvil', 'ls_pickaxe_t4');
    assert.equal(quoteT4.ok, true);
    assert.equal(quoteT4.repairMaterial, 'ls_moonsteel_ingot');
    assert.equal(quoteT4.neverBreak, true);
});
