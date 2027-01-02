'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const constants = require('../shared/constants.js');
const { createHousingCatalog } = require('../server/catalog.js');
const { PROP_CATALOG } = require('../../viccs-builder/shared/constants.js');
const woodcuttingChain = require('../../viccs-lifeskills/config/chains/woodcutting-carpentry.json');

test('shared constants satisfy closed contracts', () => {
    assert.equal(constants.RESOURCE_NAME, 'viccs-housing');
    assert.equal(constants.RESOURCE_VERSION, '1.0.0');
    assert.equal(constants.VIRTUAL_WORLD_BASE, 30000);
    assert.equal(constants.getHouseVirtualWorld(7), 30007);

    // Tiers
    assert.deepEqual(Object.keys(constants.HOUSING_TIERS), [
        'cottage_entry',
        'hogsmeade_home',
        'manor_prestige',
    ]);
    assert.equal(constants.HOUSING_TIERS.cottage_entry.maxProps, 60);
    assert.equal(constants.HOUSING_TIERS.hogsmeade_home.maxProps, 120);
    assert.equal(constants.HOUSING_TIERS.manor_prestige.maxProps, 220);
    assert.equal(constants.HOUSING_TIERS.cottage_entry.rentGalleons, 1500);
    assert.equal(constants.HOUSING_TIERS.cottage_entry.buyGalleons, 18000);
    assert.equal(constants.HOUSING_TIERS.hogsmeade_home.rentGalleons, 4500);
    assert.equal(constants.HOUSING_TIERS.hogsmeade_home.buyGalleons, 55000);
    assert.equal(constants.HOUSING_TIERS.manor_prestige.rentGalleons, 12000);
    assert.equal(constants.HOUSING_TIERS.manor_prestige.buyGalleons, 150000);

    // Categories, tags, rarities, ACL, score rules
    assert.equal(constants.HOUSING_CATEGORIES.length, 15);
    assert.deepEqual(Object.keys(constants.FUNCTIONAL_TAGS), ['bed', 'study', 'crafting', 'storage', 'social', 'decor']);
    assert.deepEqual(Object.keys(constants.RARITIES), ['common', 'uncommon', 'rare', 'collectible', 'cosmetic']);
    assert.deepEqual(Object.keys(constants.HOUSE_ACL_ROLES), ['owner', 'decorator', 'visitor']);
    assert.ok(constants.SCORE_RULES.rarity);
    assert.ok(constants.SCORE_RULES.setBonus);
    assert.ok(constants.SCORE_RULES.harmony);
    assert.ok(constants.SCORE_RULES.functional);
    assert.ok(constants.SCORE_RULES.antiSpam);

    // Advantage caps
    assert.equal(constants.ADVANTAGE_CAPS.bedManaRegenBonusPct, 15);
    assert.equal(constants.ADVANTAGE_CAPS.studyXpBonusPct, 8);
    assert.equal(constants.ADVANTAGE_CAPS.craftingSpeedBonusPct, 10);
    assert.equal(constants.ADVANTAGE_CAPS.storageBonusSlots, 40);
    assert.equal(constants.ADVANTAGE_CAPS.socialNeedsDecayReductionPct, 12);

    // Excluded areas
    assert.equal(constants.isExcludedHousingArea('gryffindor_commonroom'), true);
    assert.equal(constants.isExcludedHousingArea('hogwarts_dormitory_1'), true);
    assert.equal(constants.isExcludedHousingArea('Hogwarts'), true);
    assert.equal(constants.isExcludedHousingArea('hogsmeade_cottage_01'), false);
});

test('catalog contains only real models from PROP_CATALOG or woodcutting-carpentry.json', () => {
    const catalog = createHousingCatalog();
    const all = catalog.getAll();
    assert.ok(all.length >= 350, `Expected rich curated catalog, got ${all.length}`);

    const realModels = new Set(PROP_CATALOG.map((p) => p.model.toLowerCase()));
    for (const item of woodcuttingChain.items || []) {
        if (item.housingPropModel) realModels.add(item.housingPropModel.toLowerCase());
    }

    const seenIds = new Set();
    const seenModels = new Set();

    for (const item of all) {
        assert.ok(item.id, 'item must have id');
        assert.ok(!seenIds.has(item.id), `duplicate id: ${item.id}`);
        seenIds.add(item.id);

        assert.ok(item.model, `item ${item.id} must have model`);
        const modelKey = item.model.toLowerCase();
        assert.ok(!seenModels.has(modelKey), `duplicate model: ${item.model}`);
        seenModels.add(modelKey);
        assert.ok(realModels.has(modelKey), `fake/unknown model for ${item.id}: ${item.model}`);

        // Required schema fields
        for (const field of [
            'id', 'label', 'model', 'category', 'rarity', 'origin',
            'priceGalleons', 'priceCrystals', 'sellBackRatio',
            'functionalTag', 'advantageLabel', 'advantageValue',
            'setId', 'score', 'visualCost', 'costScore', 'icon',
            'shopEnabled', 'craftingRecipeId', 'stackable', 'description',
        ]) {
            assert.ok(field in item, `item ${item.id} missing field ${field}`);
        }

        // Strict Crystal / Cosmetic fairness invariants
        if (item.origin === 'cosmetic') {
            assert.equal(item.priceGalleons, 0, `cosmetic ${item.id} must cost 0 galleons`);
            assert.ok(item.priceCrystals > 0, `cosmetic ${item.id} must cost >0 crystals`);
            assert.equal(item.advantageValue, 0, `cosmetic ${item.id} must give 0 functional advantage`);
            assert.equal(item.functionalTag, 'decor', `cosmetic ${item.id} must be decor`);
        } else {
            assert.equal(item.priceCrystals, 0, `non-cosmetic ${item.id} must cost 0 crystals`);
        }
    }
});

test('catalog includes all 4 canonical carpentry items with real recipe IDs', () => {
    const catalog = createHousingCatalog();
    const expected = [
        ['ls_wooden_bench_t1', 'rec_carp_wooden_bench_t1'],
        ['ls_study_chair_t2', 'rec_carp_study_chair_t2'],
        ['ls_herb_shelf_t3', 'rec_carp_herb_shelf_t3'],
        ['ls_master_workbench_t4', 'rec_carp_master_workbench_t4'],
    ];

    const recipeIds = new Set((woodcuttingChain.recipes || []).map((r) => r.id));

    for (const [itemId, recipeId] of expected) {
        const item = catalog.getById(itemId);
        assert.ok(item, `missing carpentry item ${itemId}`);
        assert.equal(item.origin, 'crafting');
        assert.equal(item.rarity, 'rare');
        assert.equal(item.craftingRecipeId, recipeId);
        assert.ok(recipeIds.has(recipeId), `recipeId ${recipeId} not found in woodcutting-carpentry.json`);
        assert.equal(item.shopEnabled, false);
        assert.equal(item.priceCrystals, 0);
        // Must resolve via getByModel and builderCatalogId alias as well
        assert.equal(catalog.getByModel(item.model)?.id, itemId);
        assert.equal(catalog.getById(item.builderCatalogId)?.id, itemId);
    }
});

test('all catalog and category icon assets exist on disk', () => {
    const catalog = createHousingCatalog();
    const result = catalog.validateAssetPaths();
    assert.equal(result.ok, true, JSON.stringify({ missing: result.missing.slice(0, 5), invalidUri: result.invalidUri.slice(0, 5) }));
    assert.equal(result.missing.length, 0);
    assert.equal(result.invalidUri.length, 0);
});

test('query, categories, sets, sell-back and summary APIs work properly', () => {
    const catalog = createHousingCatalog();

    const shopPage = catalog.query({ origin: 'shop', shopOnly: true, offset: 0, limit: 15 });
    assert.equal(shopPage.items.length, 15);
    assert.ok(shopPage.total >= 200);
    assert.ok(shopPage.items.every((i) => i.origin === 'shop' && i.shopEnabled === true));

    const search = catalog.query({ q: 'cama', category: 'camas', limit: 20 });
    assert.ok(search.total >= 10);
    assert.ok(search.items.every((i) => i.category === 'Camas'));

    const cosmetics = catalog.query({ origin: 'cosmetic', limit: 50 });
    assert.ok(cosmetics.total >= 10);
    assert.ok(cosmetics.items.every((i) => i.priceCrystals > 0 && i.advantageValue === 0));

    const cats = catalog.getCategories();
    assert.equal(cats.length, 15);
    assert.ok(cats.every((c) => c.count > 0), `every category should have items: ${JSON.stringify(cats.filter((c) => c.count === 0))}`);

    const sets = catalog.getSets();
    assert.ok(sets.length >= 10);
    assert.ok(sets.find((s) => s.id === 'carpentry_artisan')?.count >= 4);

    // Sell back price
    const firstShop = shopPage.items[0];
    assert.equal(catalog.getSellBackPrice(firstShop), Math.floor(firstShop.priceGalleons * 0.5));
    assert.equal(catalog.getSellBackPrice(firstShop.id), Math.floor(firstShop.priceGalleons * 0.5));
    assert.equal(catalog.getSellBackPrice(cosmetics.items[0]), 0);
    assert.equal(catalog.getSellBackPrice('nonexistent_id'), 0);

    const sum = catalog.summary();
    assert.equal(sum.total, catalog.getAll().length);
    assert.equal(sum.categoriesCount, 15);
    assert.equal(sum.withRecipeCount, 4);
    assert.equal(sum.byOrigin.shop + sum.byOrigin.crafting + sum.byOrigin.trade + sum.byOrigin.cosmetic, sum.total);
});

test('overrideItems enforces cosmetic fairness invariant', () => {
    const custom = createHousingCatalog({
        overrideItems: [
            {
                id: 'test_cosmetic',
                label: 'Ornamento Teste',
                model: '/Game/Test/SM_Test.SM_Test',
                category: 'Decoração',
                rarity: 'cosmetic',
                origin: 'cosmetic',
                priceGalleons: 999,
                priceCrystals: 120,
                sellBackRatio: 0,
                functionalTag: 'bed',
                advantageLabel: 'Fake',
                advantageValue: 50,
                setId: 'sanctuary_noble',
                score: 10,
                visualCost: 'leve',
                costScore: 20,
                icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Collections_Conjurations.png',
                shopEnabled: true,
                craftingRecipeId: null,
                stackable: false,
                description: 'Teste.',
            },
        ],
    });
    const item = custom.getById('test_cosmetic');
    assert.equal(item.priceGalleons, 0);
    assert.equal(item.advantageValue, 0);
    assert.equal(item.functionalTag, 'decor');
    assert.equal(custom.getSellBackPrice('test_cosmetic'), 0);
});
