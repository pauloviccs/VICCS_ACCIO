// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Serviço de Catálogo Único de Itens (viccs-items)
// Arquivo: server/catalog-service.js
// Descrição: Mescla catalog.default.json + overrides dinâmicos,
//            resolve IDs/aliases/native:, fornece regras de grid,
//            registra apenas owner='viccs-items' no hmp-inventory e
//            constrói ofertas dinâmicas para hmp-shops.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('node:fs');
const { validateItemInput, normalizeItemDef } = require('./item-schema');

const MAX_SHOP_OFFERS = 24;

function cloneItem(item) {
    return {
        ...item,
        effect: item.effect ? { ...item.effect } : null,
        aliases: [...(item.aliases || [])],
        nativePatterns: [...(item.nativePatterns || [])],
    };
}

function normalizeLookupKey(raw) {
    return String(raw ?? '').trim().toLowerCase();
}

function extractRawItems(input) {
    if (!input) return [];
    if (Array.isArray(input)) return input;
    if (typeof input === 'object') {
        if (Array.isArray(input.items)) return input.items;
        if (input.items && typeof input.items === 'object') {
            return Object.entries(input.items).map(([id, value]) => ({ id, ...value }));
        }
    }
    return [];
}

function extractRemovedIds(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return [];
    if (!Array.isArray(input.removedIds)) return [];
    return input.removedIds.map(normalizeLookupKey).filter(Boolean);
}

function createItemCatalogService({
    defaultCatalog = [],
    overridePath = null,
    logger = null,
    getInventoryApi = null,
    readFileSync = fs.readFileSync,
    writeFileSync = fs.writeFileSync,
} = {}) {
    const itemsById = new Map();
    const aliasToId = new Map();
    const patternEntries = [];
    const defaultIds = new Set();
    let dynamicOverrides = new Map();
    let removedDefaultIds = new Set();
    let lastLoadedAt = null;
    let lastError = null;
    let lastRegisteredCount = 0;

    function indexItem(item) {
        itemsById.set(item.id, item);
        aliasToId.set(item.id, item.id);
        for (const alias of item.aliases || []) {
            const key = normalizeLookupKey(alias);
            if (!key) continue;
            if (!itemsById.has(key) && !aliasToId.has(key)) {
                aliasToId.set(key, item.id);
            }
        }
        for (const pat of item.nativePatterns || []) {
            const cleanPat = normalizeLookupKey(pat);
            if (!cleanPat) continue;
            if (!cleanPat.includes('*')) {
                if (!itemsById.has(cleanPat) && !aliasToId.has(cleanPat)) {
                    aliasToId.set(cleanPat, item.id);
                }
            } else {
                const escaped = cleanPat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
                patternEntries.push({ regex: new RegExp(`^${escaped}$`, 'i'), id: item.id });
            }
        }
    }

    function rebuildIndex(overridePayload) {
        itemsById.clear();
        aliasToId.clear();
        patternEntries.length = 0;
        defaultIds.clear();

        const baseMap = new Map();
        const rawDefaults = extractRawItems(defaultCatalog);
        for (const raw of rawDefaults) {
            try {
                const norm = normalizeItemDef(raw);
                baseMap.set(norm.id, norm);
                defaultIds.add(norm.id);
            } catch (err) {
                logger?.warn?.(`[viccs-items] Item default ignorado: ${err instanceof Error ? err.message : String(err)}`);
            }
        }

        const nextOverrides = new Map();
        const nextRemoved = new Set(extractRemovedIds(overridePayload));
        const rawOverrides = extractRawItems(overridePayload);
        for (const raw of rawOverrides) {
            const rawId = normalizeLookupKey(raw?.id);
            if (!rawId) continue;
            const existingBase = baseMap.get(rawId) || {};
            const check = validateItemInput({
                ...existingBase,
                ...raw,
                id: rawId,
                crystalAllowed: raw?.crystalAllowed,
            });
            if (!check.ok) {
                logger?.warn?.(`[viccs-items] Override inválido ignorado (${rawId}): ${check.errors.join(' ')}`);
                continue;
            }
            const merged = normalizeItemDef(raw, existingBase);
            nextOverrides.set(merged.id, merged);
            nextRemoved.delete(merged.id);
        }

        dynamicOverrides = nextOverrides;
        removedDefaultIds = nextRemoved;

        for (const [id, item] of baseMap.entries()) {
            if (removedDefaultIds.has(id)) continue;
            const effective = dynamicOverrides.has(id) ? dynamicOverrides.get(id) : item;
            indexItem(effective);
        }
        for (const [id, item] of dynamicOverrides.entries()) {
            if (baseMap.has(id)) continue;
            indexItem(item);
        }

        // Segunda passada de aliases/patterns após todos os IDs canônicos estarem populados
        for (const item of itemsById.values()) {
            for (const alias of item.aliases || []) {
                const key = normalizeLookupKey(alias);
                if (!key || itemsById.has(key)) continue;
                aliasToId.set(key, item.id);
            }
            for (const pat of item.nativePatterns || []) {
                const cleanPat = normalizeLookupKey(pat);
                if (!cleanPat || cleanPat.includes('*') || itemsById.has(cleanPat)) continue;
                aliasToId.set(cleanPat, item.id);
            }
        }

        lastLoadedAt = new Date().toISOString();
    }

    function readOverrideFile() {
        if (!overridePath) return null;
        try {
            const raw = readFileSync(overridePath, 'utf8');
            if (!raw || !raw.trim()) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') {
                throw new TypeError('Override de catálogo deve ser objeto ou array JSON.');
            }
            lastError = null;
            return parsed;
        } catch (err) {
            if (err && (err.code === 'ENOENT' || /ENOENT/.test(String(err.message)))) {
                lastError = null;
                return null;
            }
            lastError = err instanceof Error ? err.message : String(err);
            logger?.warn?.(`[viccs-items] Falha ao ler override "${overridePath}": ${lastError}`);
            return null;
        }
    }

    function persistOverrides() {
        if (!overridePath) return false;
        const itemsMap = {};
        for (const [id, item] of dynamicOverrides.entries()) {
            itemsMap[id] = cloneItem(item);
        }
        const payload = {
            $schema: 'viccs-items-catalog-override',
            $version: '1.0.0',
            updatedAt: new Date().toISOString(),
            items: itemsMap,
            removedIds: [...removedDefaultIds],
        };
        try {
            const tmpPath = `${overridePath}.${process.pid}.${Date.now()}.tmp`;
            writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
            fs.renameSync(tmpPath, overridePath);
            lastError = null;
            return true;
        } catch (err) {
            try {
                writeFileSync(overridePath, JSON.stringify(payload, null, 2), 'utf8');
                lastError = null;
                return true;
            } catch (fallbackErr) {
                lastError = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
                logger?.error?.(`[viccs-items] Falha ao salvar override "${overridePath}": ${lastError}`);
                return false;
            }
        }
    }

    function resolve(idOrAlias) {
        const key = normalizeLookupKey(idOrAlias);
        if (!key) return null;

        if (itemsById.has(key)) return itemsById.get(key);
        if (aliasToId.has(key)) return itemsById.get(aliasToId.get(key)) || null;

        // Tenta com/sem prefixo native:
        if (key.startsWith('native:')) {
            const stripped = key.slice('native:'.length);
            if (itemsById.has(stripped)) return itemsById.get(stripped);
            if (aliasToId.has(stripped)) return itemsById.get(aliasToId.get(stripped)) || null;
        } else {
            const prefixed = `native:${key}`;
            if (itemsById.has(prefixed)) return itemsById.get(prefixed);
            if (aliasToId.has(prefixed)) return itemsById.get(aliasToId.get(prefixed)) || null;
        }

        // Tenta padrões wildcard (nativePatterns)
        for (const entry of patternEntries) {
            if (entry.regex.test(key)) {
                return itemsById.get(entry.id) || null;
            }
        }
        return null;
    }

    function get(idOrAlias) {
        const item = resolve(idOrAlias);
        return item ? cloneItem(item) : null;
    }

    function matchesFilters(item, filters = {}) {
        if (!filters || typeof filters !== 'object') return true;
        if (filters.category && item.category !== filters.category) return false;
        if (filters.stage && item.stage !== filters.stage) return false;
        if (filters.tier !== undefined && filters.tier !== null && filters.tier !== '') {
            if (item.tier !== Number(filters.tier)) return false;
        }
        if (filters.rarity && item.rarity !== filters.rarity) return false;
        if (filters.quality && item.quality !== filters.quality) return false;
        if (filters.kind && item.kind !== filters.kind) return false;
        if (filters.owner && item.owner !== filters.owner) return false;
        if (filters.recipeMaterial !== undefined && Boolean(item.recipeMaterial) !== Boolean(filters.recipeMaterial)) {
            return false;
        }
        if (filters.equipable !== undefined && Boolean(item.equipable) !== Boolean(filters.equipable)) {
            return false;
        }
        if (filters.consumable !== undefined && Boolean(item.consumable) !== Boolean(filters.consumable)) {
            return false;
        }
        return true;
    }

    function list(filters = {}) {
        const out = [];
        for (const item of itemsById.values()) {
            if (matchesFilters(item, filters)) {
                out.push(cloneItem(item));
            }
        }
        return out;
    }

    function search(query, filters = {}) {
        const q = normalizeLookupKey(query);
        const candidates = list(filters);
        if (!q) return candidates;
        return candidates.filter((item) => {
            if (item.id.includes(q)) return true;
            if (item.label.toLowerCase().includes(q)) return true;
            if (item.description && item.description.toLowerCase().includes(q)) return true;
            if (item.category.toLowerCase().includes(q)) return true;
            if ((item.aliases || []).some((a) => a.includes(q))) return true;
            return false;
        });
    }

    function label(idOrAlias, fallback = null) {
        const item = resolve(idOrAlias);
        if (item) return item.label;
        if (fallback !== null && fallback !== undefined) return String(fallback);
        return String(idOrAlias ?? '');
    }

    function price(idOrAlias) {
        const item = resolve(idOrAlias);
        if (!item) return null;
        return {
            id: item.id,
            buyPrice: item.buyPrice,
            sellPrice: item.sellPrice,
            currency: 'galleons',
            crystalAllowed: false,
        };
    }

    function gridRules() {
        const rules = {};
        for (const item of itemsById.values()) {
            const spec = {
                w: item.w,
                h: item.h,
                weightKg: item.weightKg,
                rotatable: Boolean(item.rotatable),
                category: item.category,
                rarity: item.rarity,
                stage: item.stage,
                tier: item.tier,
                quality: item.quality,
                label: item.label,
            };
            rules[item.id] = spec;
            for (const alias of item.aliases || []) {
                if (!rules[alias]) rules[alias] = spec;
            }
            for (const pat of item.nativePatterns || []) {
                if (!rules[pat]) rules[pat] = spec;
            }
        }
        return rules;
    }

    function toInventoryDefinition(item) {
        return {
            name: item.id,
            aliases: item.aliases,
            label: item.label,
            description: item.description,
            icon: item.icon,
            category: item.category,
            kind: item.kind === 'consumable' ? 'item' : item.kind,
            weight: item.weightKg,
            maxStack: item.maxStack,
            unique: item.maxStack === 1 && (item.kind === 'gear' || item.kind === 'tool'),
            usable: Boolean(item.consumable),
            consumable: Boolean(item.consumable),
            referenceValue: item.buyPrice > 0 ? item.buyPrice : undefined,
            resource: 'viccs-items',
        };
    }

    function registerWithInventory(invApi) {
        const api = invApi || (typeof getInventoryApi === 'function' ? getInventoryApi() : null);
        const registerFn = api?.items?.register;
        if (typeof registerFn !== 'function') {
            return { ok: false, registered: 0, skipped: itemsById.size, errors: ['hmp-inventory items.register indisponível.'] };
        }

        let registered = 0;
        let skipped = 0;
        const errors = [];

        for (const item of itemsById.values()) {
            // Protege ownership: somente itens de owner === 'viccs-items' são registrados aqui
            if (item.owner !== 'viccs-items') {
                skipped += 1;
                continue;
            }
            try {
                registerFn.call(api.items, toInventoryDefinition(item));
                registered += 1;
            } catch (err) {
                errors.push(`${item.id}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }

        lastRegisteredCount = registered;
        return { ok: errors.length === 0, registered, skipped, errors };
    }

    function upsert(rawDef, opts = {}) {
        const rawId = normalizeLookupKey(rawDef?.id);
        const existing = rawId ? itemsById.get(rawId) : null;
        const candidate = existing
            ? { ...existing, ...rawDef, id: rawId }
            : { owner: 'viccs-items', ...rawDef, id: rawId };

        const validation = validateItemInput(candidate);
        if (!validation.ok) {
            return { ok: false, errors: validation.errors };
        }

        const normalized = normalizeItemDef(candidate);
        dynamicOverrides.set(normalized.id, normalized);
        removedDefaultIds.delete(normalized.id);
        indexItem(normalized);

        if (opts.persist !== false) {
            persistOverrides();
        }
        if (opts.register !== false && normalized.owner === 'viccs-items') {
            registerWithInventory();
        }
        return { ok: true, item: cloneItem(normalized) };
    }

    function remove(id, opts = {}) {
        const key = normalizeLookupKey(id);
        if (!key || !itemsById.has(key)) {
            return { ok: false, error: `Item '${key}' não encontrado.` };
        }
        const existing = itemsById.get(key);
        if (existing.owner !== 'viccs-items' && opts.force !== true) {
            return { ok: false, error: `Item '${key}' pertence a '${existing.owner}' e não pode ser removido sem force=true.` };
        }

        dynamicOverrides.delete(key);
        if (defaultIds.has(key)) {
            removedDefaultIds.add(key);
        }
        itemsById.delete(key);

        if (opts.persist !== false) {
            persistOverrides();
        }
        // Recarrega índice completo para limpar aliases antigos
        rebuildIndex({
            items: [...dynamicOverrides.values()],
            removedIds: [...removedDefaultIds],
        });
        return { ok: true, removedId: key };
    }

    function reload() {
        const overridePayload = readOverrideFile();
        rebuildIndex(overridePayload);
        const invResult = registerWithInventory();
        return {
            ok: true,
            total: itemsById.size,
            overrides: dynamicOverrides.size,
            inventory: invResult,
            error: lastError,
        };
    }

    function buildDynamicShopOffers(itemIds = [], options = {}) {
        const buyMultiplier = Number.isFinite(Number(options.buyMultiplier)) && Number(options.buyMultiplier) > 0
            ? Number(options.buyMultiplier)
            : 1;
        const sellMultiplier = Number.isFinite(Number(options.sellMultiplier)) && Number(options.sellMultiplier) > 0
            ? Number(options.sellMultiplier)
            : 1;
        const defaultStock = options.stock === undefined ? null : options.stock;
        const defaultMaxQty = Number.isInteger(options.maxQuantity) && options.maxQuantity > 0
            ? options.maxQuantity
            : 10;

        const offers = [];
        const seen = new Set();
        for (const rawId of itemIds) {
            if (offers.length >= MAX_SHOP_OFFERS) break;
            const item = resolve(rawId);
            if (!item || seen.has(item.id)) continue;
            seen.add(item.id);
            const buyPrice = Math.max(0, Math.round(item.buyPrice * buyMultiplier));
            const sellPrice = Math.max(0, Math.round(item.sellPrice * sellMultiplier));
            const offerId = item.id.replace(/[^a-z0-9_-]/g, '_').slice(0, 48);
            offers.push({
                id: offerId,
                item: item.id,
                label: item.label,
                icon: item.icon,
                buyPrice,
                sellPrice,
                stock: defaultStock,
                maxQuantity: item.maxStack === 1 ? 1 : Math.min(defaultMaxQty, item.maxStack),
            });
        }
        return offers;
    }

    function getStats() {
        const byCategory = {};
        const byOwner = {};
        const byStage = {};
        for (const item of itemsById.values()) {
            byCategory[item.category] = (byCategory[item.category] || 0) + 1;
            byOwner[item.owner] = (byOwner[item.owner] || 0) + 1;
            byStage[item.stage] = (byStage[item.stage] || 0) + 1;
        }
        return {
            total: itemsById.size,
            defaults: defaultIds.size,
            overrides: dynamicOverrides.size,
            removed: removedDefaultIds.size,
            lastLoadedAt,
            lastError,
            lastRegisteredCount,
            byCategory,
            byOwner,
            byStage,
        };
    }

    // Boot inicial seguro (nunca quebra se overridePath estiver ausente ou inválido)
    rebuildIndex(readOverrideFile());

    return Object.freeze({
        list,
        get,
        resolve,
        label,
        price,
        gridRules,
        search,
        upsert,
        remove,
        reload,
        registerWithInventory,
        buildDynamicShopOffers,
        getStats,
    });
}

module.exports = {
    createItemCatalogService,
    MAX_SHOP_OFFERS,
};
