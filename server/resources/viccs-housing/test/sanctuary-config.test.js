'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { loadManifest, resolveManifestConfig } = require('../../viccs-core/server/balanceManifest.js');
const {
    SANCTUARY_DEFAULT_PATH,
    loadSanctuaryDefaults,
    resolveSanctuaryConfig,
    getTierQuota,
} = require('../server/sanctuaryConfig.js');

const MANIFEST_PATH = path.resolve(__dirname, '..', 'config', 'balance.manifest.json');

test('sanctuary.default.json matches closed Wave 14o contract', () => {
    const defaults = loadSanctuaryDefaults(SANCTUARY_DEFAULT_PATH);

    assert.equal(defaults.interiorMode, 'sanctuary');
    assert.equal(defaults.saveDebounceMs, 2000);
    assert.equal(defaults.minScale, 0.5);
    assert.equal(defaults.maxScale, 2.0);
    assert.equal(defaults.expansionsFollowHouseOnSale, false);
    assert.equal(defaults.wallpaperFloorPromised, false);

    assert.deepEqual(defaults.tiers, {
        cottage_entry: { maxObjects: 120, maxWings: 1, maxVivariums: 1 },
        hogsmeade_home: { maxObjects: 300, maxWings: 2, maxVivariums: 2 },
        manor_prestige: { maxObjects: 600, maxWings: 3, maxVivariums: 4 },
    });

    assert.deepEqual(defaults.market, {
        feePercent: 5,
        allowDirectTradeBeforeApply: true,
        allowMarketAfterApply: false,
    });

    assert.deepEqual(defaults.moonstone, {
        priceGalleons: 15,
        dailyCap: 200,
        maxStack: 999,
    });

    assert.deepEqual(defaults.expansionPrices, {
        ala_1: 4000,
        ala_2: 12000,
        ala_3: 28000,
        vivarium_forest: 9000,
        vivarium_grasslands: 11000,
        vivarium_coastal: 15000,
        vivarium_swamp: 18000,
        dressing_01: 1500,
        dressing_02: 2000,
        dressing_03: 2500,
        dressing_04: 3000,
        lighting_unlock: 3500,
        preset_study: 6500,
        preset_herbology: 14500,
        preset_creatures: 22000,
    });
});

test('resolveSanctuaryConfig applies defensive clamps, enum fallback and preserves wallpaperFloorPromised=false', () => {
    const defaults = loadSanctuaryDefaults();

    // Baseline unchanged
    const baseCfg = resolveSanctuaryConfig(defaults, {});
    assert.equal(baseCfg.interiorMode, 'sanctuary');
    assert.equal(baseCfg.wallpaperFloorPromised, false);
    assert.equal(baseCfg.saveDebounceMs, 2000);
    assert.equal(baseCfg.minScale, 0.5);
    assert.equal(baseCfg.maxScale, 2.0);
    assert.equal(baseCfg.market.feePercent, 5);

    // Lower clamps + invalid enum + non-boolean wallpaperFloorPromised
    const low = resolveSanctuaryConfig(defaults, {
        interiorMode: 'invalid_mode',
        saveDebounceMs: 50,
        minScale: 0.01,
        maxScale: 0.4,
        wallpaperFloorPromised: 'yes',
        tiers: {
            cottage_entry: { maxObjects: 1, maxWings: -2, maxVivariums: -1 },
        },
        market: { feePercent: -10 },
        moonstone: { priceGalleons: -5, dailyCap: -100, maxStack: 0 },
        expansionPrices: { ala_1: -999 },
    });
    assert.equal(low.interiorMode, 'sanctuary');
    assert.equal(low.saveDebounceMs, 500);
    assert.equal(low.minScale, 0.2);
    assert.equal(low.maxScale, 1);
    assert.equal(low.wallpaperFloorPromised, false);
    assert.deepEqual(low.tiers.cottage_entry, { maxObjects: 10, maxWings: 0, maxVivariums: 0 });
    assert.equal(low.market.feePercent, 0);
    assert.equal(low.moonstone.priceGalleons, 0);
    assert.equal(low.moonstone.dailyCap, 0);
    assert.equal(low.moonstone.maxStack, 1);
    assert.equal(low.expansionPrices.ala_1, 0);

    // Upper clamps + explicit legacy mode + explicit wallpaperFloorPromised=true
    const high = resolveSanctuaryConfig(defaults, {
        interiorMode: 'legacy',
        saveDebounceMs: 999999,
        minScale: 2.5,
        maxScale: 9.9,
        expansionsFollowHouseOnSale: true,
        wallpaperFloorPromised: true,
        tiers: {
            manor_prestige: { maxObjects: 50000, maxWings: 99, maxVivariums: 42 },
        },
        market: { feePercent: 80, allowDirectTradeBeforeApply: false, allowMarketAfterApply: true },
        moonstone: { priceGalleons: 5000, dailyCap: 99999, maxStack: 99999 },
        expansionPrices: { ala_3: 9999999 },
    });
    assert.equal(high.interiorMode, 'legacy');
    assert.equal(high.saveDebounceMs, 15000);
    assert.equal(high.minScale, 1);
    assert.equal(high.maxScale, 3);
    assert.equal(high.expansionsFollowHouseOnSale, true);
    assert.equal(high.wallpaperFloorPromised, true);
    assert.deepEqual(high.tiers.manor_prestige, { maxObjects: 8192, maxWings: 3, maxVivariums: 4 });
    assert.deepEqual(high.market, {
        feePercent: 25,
        allowDirectTradeBeforeApply: false,
        allowMarketAfterApply: true,
    });
    assert.equal(high.moonstone.priceGalleons, 1000);
    assert.equal(high.moonstone.dailyCap, 5000);
    assert.equal(high.moonstone.maxStack, 9999);
    assert.equal(high.expansionPrices.ala_3, 1000000);

    // Ensure defaults were not mutated
    assert.equal(defaults.interiorMode, 'sanctuary');
    assert.equal(defaults.tiers.manor_prestige.maxObjects, 600);
});

test('getTierQuota returns defensive copies and falls back safely for unknown tiers', () => {
    const cfg = resolveSanctuaryConfig(loadSanctuaryDefaults(), {});

    const cottage = getTierQuota(cfg, 'cottage_entry');
    assert.deepEqual(cottage, { maxObjects: 120, maxWings: 1, maxVivariums: 1 });
    assert.deepEqual(getTierQuota(cfg, 'hogsmeade_home'), { maxObjects: 300, maxWings: 2, maxVivariums: 2 });
    assert.deepEqual(getTierQuota(cfg, 'manor_prestige'), { maxObjects: 600, maxWings: 3, maxVivariums: 4 });

    // Mutation safety
    cottage.maxObjects = 9999;
    assert.equal(getTierQuota(cfg, 'cottage_entry').maxObjects, 120);

    // Unknown/unsafe tier fallback
    assert.deepEqual(getTierQuota(cfg, 'tier_inexistente'), { maxObjects: 120, maxWings: 1, maxVivariums: 1 });
    assert.deepEqual(getTierQuota(cfg, '__proto__'), { maxObjects: 120, maxWings: 1, maxVivariums: 1 });
    assert.deepEqual(getTierQuota(null, null), { maxObjects: 120, maxWings: 1, maxVivariums: 1 });
});

test('balance.manifest.json validates via viccs-core loadManifest and keeps legacy + sanctuary fields', () => {
    const manifest = loadManifest(MANIFEST_PATH);

    assert.equal(manifest.$schema, 'viccs-balance-manifest');
    assert.equal(manifest.resource, 'viccs-housing');
    assert.equal(manifest.overrideFile, 'viccs-housing.json');

    const byPath = new Map(manifest.fields.map((f) => [f.path, f]));

    // Ensure existing fields remained intact
    for (const legacyPath of [
        'featureToggles.enabled',
        'season.activeSeasonKey',
        'tiers.cottage_entry.maxProps',
        'tiers.hogsmeade_home.buyGalleons',
        'tiers.manor_prestige.maxStorageSlots',
        'economy.sellBackRatio',
        'map.enabled',
        'map.shopIcon',
    ]) {
        assert.ok(byPath.has(legacyPath), `legacy field missing: ${legacyPath}`);
    }

    // Ensure all required Sanctuary fields exist with expected categories
    const requiredSanctuaryPaths = [
        'sanctuary.interiorMode',
        'sanctuary.saveDebounceMs',
        'sanctuary.minScale',
        'sanctuary.maxScale',
        'sanctuary.expansionsFollowHouseOnSale',
        'sanctuary.tiers.cottage_entry.maxObjects',
        'sanctuary.tiers.hogsmeade_home.maxObjects',
        'sanctuary.tiers.manor_prestige.maxObjects',
        'sanctuary.tiers.cottage_entry.maxWings',
        'sanctuary.tiers.hogsmeade_home.maxWings',
        'sanctuary.tiers.manor_prestige.maxWings',
        'sanctuary.tiers.cottage_entry.maxVivariums',
        'sanctuary.tiers.hogsmeade_home.maxVivariums',
        'sanctuary.tiers.manor_prestige.maxVivariums',
        'sanctuary.moonstone.priceGalleons',
        'sanctuary.moonstone.dailyCap',
        'sanctuary.market.feePercent',
    ];
    for (const p of requiredSanctuaryPaths) {
        const f = byPath.get(p);
        assert.ok(f, `sanctuary field missing: ${p}`);
        assert.equal(f.category, 'Sala Precisa', `unexpected category for ${p}`);
    }

    const requiredExpansionPaths = [
        'sanctuary.expansionPrices.ala_1',
        'sanctuary.expansionPrices.ala_2',
        'sanctuary.expansionPrices.ala_3',
        'sanctuary.expansionPrices.vivarium_forest',
        'sanctuary.expansionPrices.vivarium_grasslands',
        'sanctuary.expansionPrices.vivarium_coastal',
        'sanctuary.expansionPrices.vivarium_swamp',
        'sanctuary.expansionPrices.lighting_unlock',
    ];
    for (const p of requiredExpansionPaths) {
        const f = byPath.get(p);
        assert.ok(f, `expansion field missing: ${p}`);
        assert.equal(f.category, 'Expansões', `unexpected category for ${p}`);
    }

    // Enum contract for interiorMode
    const modeField = byPath.get('sanctuary.interiorMode');
    assert.equal(modeField.type, 'enum');
    assert.deepEqual(modeField.options.map((o) => o.value), ['legacy', 'sanctuary']);
    assert.equal(modeField.default, 'sanctuary');

    // Verify 3-way resolution + enum/clamp via balanceManifest
    const defaults = loadSanctuaryDefaults();
    const resolved = resolveManifestConfig({
        manifest,
        defaultConfig: { sanctuary: defaults },
        overrideData: {
            sanctuary: {
                interiorMode: 'legacy',
                saveDebounceMs: 100,
                tiers: { manor_prestige: { maxObjects: 99999 } },
                market: { feePercent: 40 },
            },
        },
    });
    assert.equal(resolved.effective.sanctuary.interiorMode, 'legacy');
    assert.equal(resolved.effective.sanctuary.saveDebounceMs, 500);
    assert.equal(resolved.effective.sanctuary.tiers.manor_prestige.maxObjects, 8192);
    assert.equal(resolved.effective.sanctuary.market.feePercent, 25);

    const invalidEnum = resolveManifestConfig({
        manifest,
        defaultConfig: { sanctuary: defaults },
        overrideData: { sanctuary: { interiorMode: 'broken' } },
    });
    assert.equal(invalidEnum.effective.sanctuary.interiorMode, 'sanctuary');
    assert.ok(invalidEnum.clamped.some((c) => c.path === 'sanctuary.interiorMode'));
});
