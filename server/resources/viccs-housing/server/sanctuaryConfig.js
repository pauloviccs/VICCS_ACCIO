// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Configuração & Clamps da Sala Precisa (Sanctuary)
// Arquivo: server/resources/viccs-housing/server/sanctuaryConfig.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SANCTUARY_DEFAULT_PATH = path.resolve(__dirname, '..', 'config', 'sanctuary.default.json');
const SANCTUARY_INTERIOR_MODES = Object.freeze(['legacy', 'sanctuary']);
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SANCTUARY_LIMITS = Object.freeze({
    saveDebounceMs: Object.freeze({ min: 500, max: 15000 }),
    minScale: Object.freeze({ min: 0.2, max: 1 }),
    maxScale: Object.freeze({ min: 1, max: 3 }),
    maxObjects: Object.freeze({ min: 10, max: 8192 }),
    maxWings: Object.freeze({ min: 0, max: 3 }),
    maxVivariums: Object.freeze({ min: 0, max: 4 }),
    marketFeePercent: Object.freeze({ min: 0, max: 25 }),
    moonstonePriceGalleons: Object.freeze({ min: 0, max: 1000 }),
    moonstoneDailyCap: Object.freeze({ min: 0, max: 5000 }),
    moonstoneMaxStack: Object.freeze({ min: 1, max: 9999 }),
    expansionPrice: Object.freeze({ min: 0, max: 1000000 }),
});

const FALLBACK_TIERS = Object.freeze({
    cottage_entry: Object.freeze({ maxObjects: 120, maxWings: 1, maxVivariums: 1 }),
    hogsmeade_home: Object.freeze({ maxObjects: 300, maxWings: 2, maxVivariums: 2 }),
    manor_prestige: Object.freeze({ maxObjects: 600, maxWings: 3, maxVivariums: 4 }),
});

function isPlainObject(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function clampNumber(rawValue, fallback, min, max) {
    const num = (rawValue === null || rawValue === '' || typeof rawValue === 'boolean')
        ? NaN
        : Number(rawValue);
    if (!Number.isFinite(num)) return fallback;
    if (num < min) return min;
    if (num > max) return max;
    return Object.is(num, -0) ? 0 : num;
}

function clampInt(rawValue, fallback, min, max) {
    const num = clampNumber(rawValue, fallback, min, max);
    const rounded = Math.round(num);
    if (rounded < min) return min;
    if (rounded > max) return max;
    return Object.is(rounded, -0) ? 0 : rounded;
}

function resolveBoolean(overrideVal, baseVal, hardFallback) {
    if (typeof overrideVal === 'boolean') return overrideVal;
    if (typeof baseVal === 'boolean') return baseVal;
    return hardFallback;
}

function resolveInteriorMode(overrideVal, baseVal) {
    if (typeof overrideVal === 'string' && SANCTUARY_INTERIOR_MODES.includes(overrideVal)) {
        return overrideVal;
    }
    if (typeof baseVal === 'string' && SANCTUARY_INTERIOR_MODES.includes(baseVal)) {
        return baseVal;
    }
    return 'sanctuary';
}

function resolveTierEntry(baseTier, overrideTier, fallbackTier) {
    const fb = isPlainObject(fallbackTier) ? fallbackTier : FALLBACK_TIERS.cottage_entry;
    const base = isPlainObject(baseTier) ? baseTier : {};
    const ov = isPlainObject(overrideTier) ? overrideTier : {};

    const defaultMaxObjects = clampInt(base.maxObjects, fb.maxObjects, SANCTUARY_LIMITS.maxObjects.min, SANCTUARY_LIMITS.maxObjects.max);
    const defaultMaxWings = clampInt(base.maxWings, fb.maxWings, SANCTUARY_LIMITS.maxWings.min, SANCTUARY_LIMITS.maxWings.max);
    const defaultMaxVivariums = clampInt(base.maxVivariums, fb.maxVivariums, SANCTUARY_LIMITS.maxVivariums.min, SANCTUARY_LIMITS.maxVivariums.max);

    return {
        maxObjects: clampInt(ov.maxObjects, defaultMaxObjects, SANCTUARY_LIMITS.maxObjects.min, SANCTUARY_LIMITS.maxObjects.max),
        maxWings: clampInt(ov.maxWings, defaultMaxWings, SANCTUARY_LIMITS.maxWings.min, SANCTUARY_LIMITS.maxWings.max),
        maxVivariums: clampInt(ov.maxVivariums, defaultMaxVivariums, SANCTUARY_LIMITS.maxVivariums.min, SANCTUARY_LIMITS.maxVivariums.max),
    };
}

function loadSanctuaryDefaults(filePath = SANCTUARY_DEFAULT_PATH) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) {
        throw new TypeError(`Sanctuary default config inválido em "${filePath}": esperado objeto JSON.`);
    }
    return parsed;
}

/**
 * Mescla defaults e override da Sala Precisa com clamps defensivos.
 * Não muta os objetos de entrada e mantém `wallpaperFloorPromised` como `false`
 * salvo se explicitamente definido como boolean `true`.
 *
 * @param {object} [defaults]
 * @param {object} [override]
 * @returns {object}
 */
function resolveSanctuaryConfig(defaults = {}, override = {}) {
    const base = isPlainObject(defaults) ? defaults : {};
    const ov = isPlainObject(override) ? override : {};

    const baseSaveDebounce = clampInt(base.saveDebounceMs, 2000, SANCTUARY_LIMITS.saveDebounceMs.min, SANCTUARY_LIMITS.saveDebounceMs.max);
    const baseMinScale = clampNumber(base.minScale, 0.5, SANCTUARY_LIMITS.minScale.min, SANCTUARY_LIMITS.minScale.max);
    const baseMaxScale = clampNumber(base.maxScale, 2.0, SANCTUARY_LIMITS.maxScale.min, SANCTUARY_LIMITS.maxScale.max);

    const baseTiers = isPlainObject(base.tiers) ? base.tiers : {};
    const ovTiers = isPlainObject(ov.tiers) ? ov.tiers : {};
    const tierIds = new Set([
        ...Object.keys(FALLBACK_TIERS),
        ...Object.keys(baseTiers),
        ...Object.keys(ovTiers),
    ]);
    const tiers = {};
    for (const tierId of tierIds) {
        if (!tierId || UNSAFE_KEYS.has(tierId)) continue;
        tiers[tierId] = resolveTierEntry(baseTiers[tierId], ovTiers[tierId], FALLBACK_TIERS[tierId]);
    }

    const baseMarket = isPlainObject(base.market) ? base.market : {};
    const ovMarket = isPlainObject(ov.market) ? ov.market : {};
    const defaultFeePercent = clampNumber(
        baseMarket.feePercent,
        5,
        SANCTUARY_LIMITS.marketFeePercent.min,
        SANCTUARY_LIMITS.marketFeePercent.max,
    );

    const baseMoonstone = isPlainObject(base.moonstone) ? base.moonstone : {};
    const ovMoonstone = isPlainObject(ov.moonstone) ? ov.moonstone : {};
    const defaultPriceGalleons = clampInt(
        baseMoonstone.priceGalleons,
        15,
        SANCTUARY_LIMITS.moonstonePriceGalleons.min,
        SANCTUARY_LIMITS.moonstonePriceGalleons.max,
    );
    const defaultDailyCap = clampInt(
        baseMoonstone.dailyCap,
        200,
        SANCTUARY_LIMITS.moonstoneDailyCap.min,
        SANCTUARY_LIMITS.moonstoneDailyCap.max,
    );
    const defaultMaxStack = clampInt(
        baseMoonstone.maxStack,
        999,
        SANCTUARY_LIMITS.moonstoneMaxStack.min,
        SANCTUARY_LIMITS.moonstoneMaxStack.max,
    );

    const basePrices = isPlainObject(base.expansionPrices) ? base.expansionPrices : {};
    const ovPrices = isPlainObject(ov.expansionPrices) ? ov.expansionPrices : {};
    const priceKeys = new Set([
        ...Object.keys(basePrices),
        ...Object.keys(ovPrices),
    ]);
    const expansionPrices = {};
    for (const key of priceKeys) {
        if (!key || UNSAFE_KEYS.has(key)) continue;
        const basePrice = clampInt(basePrices[key], 0, SANCTUARY_LIMITS.expansionPrice.min, SANCTUARY_LIMITS.expansionPrice.max);
        expansionPrices[key] = clampInt(ovPrices[key], basePrice, SANCTUARY_LIMITS.expansionPrice.min, SANCTUARY_LIMITS.expansionPrice.max);
    }

    const wallpaperFloorPromised = typeof ov.wallpaperFloorPromised === 'boolean'
        ? ov.wallpaperFloorPromised
        : (base.wallpaperFloorPromised === true);

    return {
        interiorMode: resolveInteriorMode(ov.interiorMode, base.interiorMode),
        saveDebounceMs: clampInt(ov.saveDebounceMs, baseSaveDebounce, SANCTUARY_LIMITS.saveDebounceMs.min, SANCTUARY_LIMITS.saveDebounceMs.max),
        minScale: clampNumber(ov.minScale, baseMinScale, SANCTUARY_LIMITS.minScale.min, SANCTUARY_LIMITS.minScale.max),
        maxScale: clampNumber(ov.maxScale, baseMaxScale, SANCTUARY_LIMITS.maxScale.min, SANCTUARY_LIMITS.maxScale.max),
        expansionsFollowHouseOnSale: resolveBoolean(ov.expansionsFollowHouseOnSale, base.expansionsFollowHouseOnSale, false),
        wallpaperFloorPromised,
        tiers,
        market: {
            feePercent: clampNumber(ovMarket.feePercent, defaultFeePercent, SANCTUARY_LIMITS.marketFeePercent.min, SANCTUARY_LIMITS.marketFeePercent.max),
            allowDirectTradeBeforeApply: resolveBoolean(ovMarket.allowDirectTradeBeforeApply, baseMarket.allowDirectTradeBeforeApply, true),
            allowMarketAfterApply: resolveBoolean(ovMarket.allowMarketAfterApply, baseMarket.allowMarketAfterApply, false),
        },
        moonstone: {
            priceGalleons: clampInt(ovMoonstone.priceGalleons, defaultPriceGalleons, SANCTUARY_LIMITS.moonstonePriceGalleons.min, SANCTUARY_LIMITS.moonstonePriceGalleons.max),
            dailyCap: clampInt(ovMoonstone.dailyCap, defaultDailyCap, SANCTUARY_LIMITS.moonstoneDailyCap.min, SANCTUARY_LIMITS.moonstoneDailyCap.max),
            maxStack: clampInt(ovMoonstone.maxStack, defaultMaxStack, SANCTUARY_LIMITS.moonstoneMaxStack.min, SANCTUARY_LIMITS.moonstoneMaxStack.max),
        },
        expansionPrices,
    };
}

/**
 * Retorna uma cópia defensiva da cota de Sala Precisa para o tier informado.
 * Caso o tier seja desconhecido ou ausente, faz fallback seguro para `cottage_entry`.
 *
 * @param {object} cfg
 * @param {string} tierId
 * @returns {{ maxObjects: number, maxWings: number, maxVivariums: number }}
 */
function getTierQuota(cfg, tierId) {
    const tiers = isPlainObject(cfg) && isPlainObject(cfg.tiers) ? cfg.tiers : {};
    const validKey = typeof tierId === 'string' && tierId.trim() && !UNSAFE_KEYS.has(tierId)
        ? tierId.trim()
        : '';

    const source = (validKey && Object.prototype.hasOwnProperty.call(tiers, validKey) && isPlainObject(tiers[validKey]))
        ? tiers[validKey]
        : (Object.prototype.hasOwnProperty.call(tiers, 'cottage_entry') && isPlainObject(tiers.cottage_entry)
            ? tiers.cottage_entry
            : FALLBACK_TIERS.cottage_entry);

    return resolveTierEntry(source, null, FALLBACK_TIERS[validKey] || FALLBACK_TIERS.cottage_entry);
}

module.exports = {
    SANCTUARY_DEFAULT_PATH,
    SANCTUARY_INTERIOR_MODES,
    SANCTUARY_LIMITS,
    loadSanctuaryDefaults,
    resolveSanctuaryConfig,
    getTierQuota,
};
