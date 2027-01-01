// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Catalog Service
// Arquivo: server/catalog.js
// Descrição: Carrega, indexa, filtra e valida o catálogo curado
//            de mobília e props do viccs-housing.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const {
    HOUSING_CATEGORIES,
    HOUSE_SETS,
    FUNCTIONAL_TAGS,
    RARITIES,
    ORIGINS,
} = require('../shared/constants.js');

const DEFAULT_CATALOG_PATH = path.resolve(__dirname, '..', 'config', 'housing-catalog.json');
const RESOURCES_ROOT = path.resolve(__dirname, '..', '..');

const CATEGORY_BY_ID = new Map(HOUSING_CATEGORIES.map((c) => [c.id, c]));
const CATEGORY_BY_LABEL = new Map(HOUSING_CATEGORIES.map((c) => [c.label.toLowerCase(), c]));

function normalizeText(value) {
    return String(value || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

function freezeItem(raw) {
    const item = { ...raw };
    // Enforce fairness invariant even on overrideItems
    if (item.origin === 'cosmetic') {
        item.priceGalleons = 0;
        item.advantageValue = 0;
        item.functionalTag = 'decor';
        item.advantageLabel = 'Somente prestígio visual';
    } else if (item.priceCrystals == null) {
        item.priceCrystals = 0;
    }
    return Object.freeze(item);
}

function resolveFwIconAbsolutePath(iconUri) {
    const uri = String(iconUri || '').trim();
    const match = uri.match(/^fw:\/\/resources\/([^/]+)\/(.+)$/i);
    if (!match) return null;
    const resourceName = match[1];
    const relPath = match[2];
    const resolved = path.resolve(RESOURCES_ROOT, resourceName, relPath);
    // Prevent path traversal outside server/resources
    if (!resolved.startsWith(RESOURCES_ROOT + path.sep)) return null;
    return resolved;
}

function matchesCategoryFilter(itemCategory, filterValue) {
    if (!filterValue || filterValue === 'all') return true;
    const norm = normalizeText(filterValue);
    if (normalizeText(itemCategory) === norm) return true;
    const byId = CATEGORY_BY_ID.get(String(filterValue).trim());
    if (byId && normalizeText(itemCategory) === normalizeText(byId.label)) return true;
    const byLabel = CATEGORY_BY_LABEL.get(String(filterValue).trim().toLowerCase());
    if (byLabel && normalizeText(itemCategory) === normalizeText(byLabel.label)) return true;
    return false;
}

function createHousingCatalog({ catalogPath = DEFAULT_CATALOG_PATH, overrideItems = null } = {}) {
    let rawItems = [];

    if (Array.isArray(overrideItems)) {
        rawItems = overrideItems;
    } else {
        const content = fs.readFileSync(catalogPath, 'utf8');
        const parsed = JSON.parse(content);
        rawItems = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.items) ? parsed.items : []);
    }

    const items = rawItems.map(freezeItem);
    const byId = new Map();
    const byModel = new Map();
    const byBuilderId = new Map();

    for (const item of items) {
        if (!item.id) continue;
        byId.set(String(item.id), item);
        if (item.model) {
            byModel.set(String(item.model).toLowerCase(), item);
        }
        if (item.builderCatalogId) {
            byBuilderId.set(String(item.builderCatalogId), item);
        }
    }

    function getAll() {
        return items.slice();
    }

    function getById(id) {
        if (!id) return null;
        const key = String(id).trim();
        return byId.get(key) || byBuilderId.get(key) || null;
    }

    function getByModel(model) {
        if (!model) return null;
        return byModel.get(String(model).trim().toLowerCase()) || null;
    }

    function query({
        q = '',
        category = '',
        rarity = '',
        origin = '',
        functionalTag = '',
        shopOnly = false,
        offset = 0,
        limit = 50,
    } = {}) {
        const normQ = normalizeText(q);
        const normRarity = String(rarity || '').trim().toLowerCase();
        const normOrigin = String(origin || '').trim().toLowerCase();
        const normFunc = String(functionalTag || '').trim().toLowerCase();
        const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
        const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));

        const filtered = items.filter((item) => {
            if (shopOnly && !item.shopEnabled) return false;
            if (category && !matchesCategoryFilter(item.category, category)) return false;
            if (normRarity && normRarity !== 'all' && String(item.rarity || '').toLowerCase() !== normRarity) return false;
            if (normOrigin && normOrigin !== 'all' && String(item.origin || '').toLowerCase() !== normOrigin) return false;
            if (normFunc && normFunc !== 'all' && String(item.functionalTag || '').toLowerCase() !== normFunc) return false;
            if (normQ) {
                const hay = normalizeText(`${item.id} ${item.label} ${item.category} ${item.description} ${item.setId} ${item.functionalTag} ${item.advantageLabel}`);
                if (!hay.includes(normQ)) return false;
            }
            return true;
        });

        const paged = filtered.slice(safeOffset, safeOffset + safeLimit);
        return {
            total: filtered.length,
            offset: safeOffset,
            limit: safeLimit,
            items: paged,
        };
    }

    function getCategories() {
        const counts = new Map();
        for (const item of items) {
            counts.set(item.category, (counts.get(item.category) || 0) + 1);
        }
        return HOUSING_CATEGORIES.map((cat) => ({
            ...cat,
            count: counts.get(cat.label) || 0,
        }));
    }

    function getSets() {
        const counts = new Map();
        const itemIdsBySet = new Map();
        for (const item of items) {
            const setId = item.setId || 'hogsmeade_cottage';
            counts.set(setId, (counts.get(setId) || 0) + 1);
            if (!itemIdsBySet.has(setId)) itemIdsBySet.set(setId, []);
            itemIdsBySet.get(setId).push(item.id);
        }
        return Object.values(HOUSE_SETS).map((setDef) => ({
            ...setDef,
            count: counts.get(setDef.id) || 0,
            itemIds: itemIdsBySet.get(setDef.id) || [],
        }));
    }

    function getSellBackPrice(itemOrId) {
        const item = typeof itemOrId === 'string' ? getById(itemOrId) : itemOrId;
        if (!item) return 0;
        if (item.origin === 'cosmetic') return 0;
        const price = Math.max(0, Number(item.priceGalleons) || 0);
        const ratio = Number.isFinite(Number(item.sellBackRatio)) ? Number(item.sellBackRatio) : 0.5;
        return Math.floor(price * Math.max(0, Math.min(1, ratio)));
    }

    function validateAssetPaths() {
        const missing = [];
        const invalidUri = [];
        const checked = new Set();
        let validCount = 0;

        for (const item of items) {
            const icon = String(item.icon || '').trim();
            if (!icon) {
                invalidUri.push({ id: item.id, icon });
                continue;
            }
            const abs = resolveFwIconAbsolutePath(icon);
            if (!abs) {
                invalidUri.push({ id: item.id, icon });
                continue;
            }
            if (checked.has(abs)) {
                validCount++;
                continue;
            }
            if (fs.existsSync(abs)) {
                checked.add(abs);
                validCount++;
            } else {
                missing.push({ id: item.id, icon, absolutePath: abs });
            }
        }

        // Also validate category icons
        for (const cat of HOUSING_CATEGORIES) {
            const abs = resolveFwIconAbsolutePath(cat.icon);
            if (!abs) {
                invalidUri.push({ id: `category:${cat.id}`, icon: cat.icon });
            } else if (!fs.existsSync(abs)) {
                missing.push({ id: `category:${cat.id}`, icon: cat.icon, absolutePath: abs });
            }
        }

        return {
            ok: missing.length === 0 && invalidUri.length === 0,
            totalItems: items.length,
            uniqueFilesChecked: checked.size,
            validCount,
            missing,
            invalidUri,
        };
    }

    function summary() {
        const byOrigin = Object.fromEntries(ORIGINS.map((o) => [o, 0]));
        const byRarity = Object.fromEntries(Object.keys(RARITIES).map((r) => [r, 0]));
        const byFunctionalTag = Object.fromEntries(Object.keys(FUNCTIONAL_TAGS).map((t) => [t, 0]));
        const byCategory = {};
        let shopEnabledCount = 0;
        let withRecipeCount = 0;

        for (const item of items) {
            if (item.origin in byOrigin) byOrigin[item.origin]++;
            if (item.rarity in byRarity) byRarity[item.rarity]++;
            if (item.functionalTag in byFunctionalTag) byFunctionalTag[item.functionalTag]++;
            byCategory[item.category] = (byCategory[item.category] || 0) + 1;
            if (item.shopEnabled) shopEnabledCount++;
            if (item.craftingRecipeId) withRecipeCount++;
        }

        return {
            total: items.length,
            shopEnabledCount,
            withRecipeCount,
            categoriesCount: Object.keys(byCategory).length,
            byOrigin,
            byRarity,
            byFunctionalTag,
            byCategory,
        };
    }

    return Object.freeze({
        getAll,
        getById,
        getByModel,
        query,
        getCategories,
        getSets,
        getSellBackPrice,
        validateAssetPaths,
        summary,
    });
}

module.exports = {
    DEFAULT_CATALOG_PATH,
    createHousingCatalog,
};
