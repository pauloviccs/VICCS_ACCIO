// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Expansion Deeds & Market Guardrails
// Arquivo: server/resources/viccs-housing/server/sanctuaryExpansions.js
// Descrição: Catálogo de escrituras sobre os 13 locks nativos,
//            compra em Galeões (Cristais proibidos em progressão),
//            elegibilidade para Mercado Global (5% escrow) / troca
//            apenas antes de aplicar, e aplicação atômica/idempotente
//            com estorno automático em caso de falha pós-consumo.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

const DEED_ITEM_PREFIX = 'housing_deed:';
const DEFAULT_EXPANSIONS_PATH = path.resolve(__dirname, '..', 'config', 'expansions.default.json');
const MARKET_ESCROW_FEE_PERCENT = 5;

const WING_LOCK_RANKS = Object.freeze({
    Nurture_SancExpansion01: 1,
    Nurture_SancExpansion02: 2,
    Nurture_SancExpansion03: 3,
    DEV_Nurture_SancExpansion03Available: 3,
});

const WING_LOCKS = Object.freeze(Object.keys(WING_LOCK_RANKS));

const VIVARIUM_LOCKS = Object.freeze([
    'Nurture_BiomeUnlock_Forest',
    'Nurture_BiomeUnlock_Grasslands',
    'Nurture_BiomeUnlock_Coastal',
    'Nurture_BiomeUnlock_Swamp',
]);

const COSMETIC_LOCKS = Object.freeze([
    'Nurture_SancInitialDressing01',
    'Nurture_SancInitialDressing02',
    'Nurture_SancInitialDressing03',
    'Nurture_SancInitialDressing04',
    'SanctuaryLightingAvailable',
]);

const NATIVE_LOCKS = Object.freeze([
    ...WING_LOCKS,
    ...VIVARIUM_LOCKS,
    ...COSMETIC_LOCKS,
]);

const WING_LOCK_SET = new Set(WING_LOCKS);
const VIVARIUM_LOCK_SET = new Set(VIVARIUM_LOCKS);

const DEFAULT_TIER_QUOTAS = Object.freeze({
    cottage_entry: Object.freeze({ maxWings: 1, maxVivariums: 1 }),
    hogsmeade_home: Object.freeze({ maxWings: 2, maxVivariums: 2 }),
    manor_prestige: Object.freeze({ maxWings: 3, maxVivariums: 4 }),
});

const GALLEONS_KEYS = new Set(['galleons', 'galleon', 'galeao', 'galeão', 'galeoes', 'galeões']);
const CRYSTALS_KEYS = new Set(['crystals', 'crystal', 'cristal', 'cristais']);

let cachedDefaultCatalog = null;

function cloneJson(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function loadDefaultCatalog() {
    if (!cachedDefaultCatalog) {
        const raw = fs.readFileSync(DEFAULT_EXPANSIONS_PATH, 'utf8').replace(/^\uFEFF/, '');
        cachedDefaultCatalog = JSON.parse(raw);
    }
    return cachedDefaultCatalog;
}

function normalizeCurrency(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return '';
    if (GALLEONS_KEYS.has(clean)) return 'galleons';
    if (CRYSTALS_KEYS.has(clean)) return 'crystals';
    return clean;
}

function normalizeLockState(currentLocks) {
    const out = {};
    if (!currentLocks) return out;
    if (currentLocks instanceof Set || Array.isArray(currentLocks)) {
        for (const lock of currentLocks) {
            if (typeof lock === 'string' && lock.trim()) {
                out[lock.trim()] = true;
            }
        }
        return out;
    }
    if (typeof currentLocks === 'object') {
        for (const [key, val] of Object.entries(currentLocks)) {
            if (val === true || val === 1) {
                out[key] = true;
            }
        }
    }
    return out;
}

function resolveCharacterId(player) {
    if (!player || typeof player !== 'object') return 0;
    const candidates = [
        player.characterId,
        player.charId,
        player.activeCharacter?.id,
        player.character?.id,
        player.id,
    ];
    for (const candidate of candidates) {
        const n = Math.trunc(Number(candidate));
        if (Number.isSafeInteger(n) && n > 0) return n;
    }
    return 0;
}

function resolveHouseOwnerId(house) {
    if (!house || typeof house !== 'object') return 0;
    const candidates = [
        house.ownerCharacterId,
        house.owner_character_id,
        house.ownerId,
    ];
    for (const candidate of candidates) {
        const n = Math.trunc(Number(candidate));
        if (Number.isSafeInteger(n) && n > 0) return n;
    }
    return 0;
}

function extractExpansionId(itemOrId) {
    if (typeof itemOrId === 'string') {
        const trimmed = itemOrId.trim();
        return trimmed.startsWith(DEED_ITEM_PREFIX)
            ? trimmed.slice(DEED_ITEM_PREFIX.length)
            : trimmed;
    }
    if (!itemOrId || typeof itemOrId !== 'object') return '';
    if (typeof itemOrId.expansionId === 'string' && itemOrId.expansionId.trim()) {
        return itemOrId.expansionId.trim();
    }
    if (typeof itemOrId.metadata?.expansionId === 'string' && itemOrId.metadata.expansionId.trim()) {
        return itemOrId.metadata.expansionId.trim();
    }
    const rawItemId = String(itemOrId.itemId || itemOrId.id || '').trim();
    if (rawItemId.startsWith(DEED_ITEM_PREFIX)) {
        return rawItemId.slice(DEED_ITEM_PREFIX.length);
    }
    return rawItemId;
}

function entryHasWingLock(entry) {
    return Array.isArray(entry?.locks) && entry.locks.some((lock) => WING_LOCK_SET.has(lock));
}

function entryHasVivariumLock(entry) {
    return Array.isArray(entry?.locks) && entry.locks.some((lock) => VIVARIUM_LOCK_SET.has(lock));
}

function isProgressionExpansion(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (entry.category === 'wing' || entry.category === 'vivarium') return true;
    if (entry.crystalsAllowed === false) return true;
    return entryHasWingLock(entry) || entryHasVivariumLock(entry);
}

function getEntryWingRank(entry) {
    let rank = Number.isFinite(Number(entry?.wingRank)) ? Math.floor(Number(entry.wingRank)) : 0;
    if (Array.isArray(entry?.locks)) {
        for (const lock of entry.locks) {
            const lockRank = WING_LOCK_RANKS[lock] || 0;
            if (lockRank > rank) rank = lockRank;
        }
    }
    return rank;
}

function countOpenWingRanks(lockMap) {
    const ranks = new Set();
    for (const [lock, isOpen] of Object.entries(lockMap)) {
        if (!isOpen) continue;
        const rank = WING_LOCK_RANKS[lock];
        if (rank) ranks.add(rank);
    }
    return ranks.size;
}

function countOpenVivariums(lockMap) {
    let count = 0;
    for (const lock of VIVARIUM_LOCKS) {
        if (lockMap[lock] === true) count += 1;
    }
    return count;
}

function applyPriceOverride(entry, priceOverride) {
    const next = cloneJson(entry);
    if (typeof priceOverride === 'number' && Number.isFinite(priceOverride) && priceOverride >= 0) {
        next.priceGalleons = Math.floor(priceOverride);
    } else if (priceOverride && typeof priceOverride === 'object') {
        if (Number.isFinite(Number(priceOverride.priceGalleons)) && Number(priceOverride.priceGalleons) >= 0) {
            next.priceGalleons = Math.floor(Number(priceOverride.priceGalleons));
        }
        if (
            !isProgressionExpansion(next)
            && Number.isFinite(Number(priceOverride.priceCrystals))
            && Number(priceOverride.priceCrystals) >= 0
        ) {
            next.priceCrystals = Math.floor(Number(priceOverride.priceCrystals));
        }
    }

    next.itemId = `${DEED_ITEM_PREFIX}${next.id}`;
    next.locks = Array.isArray(next.locks) ? next.locks.slice() : [];
    next.requires = Array.isArray(next.requires) ? next.requires.slice() : [];
    next.tradableBeforeApply = next.tradableBeforeApply !== false;
    next.boundAfterApply = true;

    if (isProgressionExpansion(next)) {
        next.crystalsAllowed = false;
        next.currency = 'galleons';
        delete next.priceCrystals;
    }

    if (entryHasVivariumLock(next) || next.category === 'vivarium') {
        next.maxBeastsPerVivarium = 12;
        next.maxSpeciesPerVivarium = 4;
        next.starterBeastsCount = 0;
        next.grantsBeasts = false;
    }

    return next;
}

function getSourceExpansions(config) {
    if (Array.isArray(config?.expansions)) {
        return config.expansions;
    }
    const defaults = loadDefaultCatalog();
    return Array.isArray(defaults?.expansions) ? defaults.expansions : [];
}

/**
 * Lista escrituras disponíveis aplicando overrides de config.expansionPrices.
 */
function listCatalog({ sellerAction = null, config = null } = {}) {
    const rawItems = getSourceExpansions(config);
    const priceOverrides = config && typeof config.expansionPrices === 'object' && config.expansionPrices
        ? config.expansionPrices
        : {};
    const wantedAction = sellerAction ? String(sellerAction).trim() : null;

    const result = [];
    for (const raw of rawItems) {
        if (!raw || typeof raw !== 'object' || !raw.id) continue;
        const entry = applyPriceOverride(raw, priceOverrides[raw.id]);
        if (wantedAction && entry.sellerAction !== wantedAction) continue;
        result.push(entry);
    }
    return result;
}

function findExpansion(expansionId, config = null) {
    const cleanId = extractExpansionId(expansionId);
    if (!cleanId) return null;
    const all = listCatalog({ config });
    return all.find((entry) => entry.id === cleanId) || null;
}

function resolveTierQuota(tierQuota, house, config) {
    if (tierQuota && typeof tierQuota === 'object') {
        return {
            maxWings: Number.isFinite(Number(tierQuota.maxWings)) ? Math.floor(Number(tierQuota.maxWings)) : Infinity,
            maxVivariums: Number.isFinite(Number(tierQuota.maxVivariums)) ? Math.floor(Number(tierQuota.maxVivariums)) : Infinity,
        };
    }
    if (house?.tierQuota && typeof house.tierQuota === 'object') {
        return resolveTierQuota(house.tierQuota, null, config);
    }
    const tierId = String(house?.tierId || '').trim();
    const fromConfig = config?.defaults?.tierQuotas?.[tierId] || config?.tierQuotas?.[tierId];
    if (fromConfig && typeof fromConfig === 'object') {
        return resolveTierQuota(fromConfig, null, null);
    }
    const fallback = DEFAULT_TIER_QUOTAS[tierId];
    if (fallback) {
        return { maxWings: fallback.maxWings, maxVivariums: fallback.maxVivariums };
    }
    return { maxWings: Infinity, maxVivariums: Infinity };
}

function buildDeedItem(entry) {
    const isVivarium = entry.category === 'vivarium' || entryHasVivariumLock(entry);
    const metadata = {
        expansionId: entry.id,
        category: entry.category,
        sellerAction: entry.sellerAction,
        locks: [...entry.locks],
        requires: [...entry.requires],
        tradableBeforeApply: true,
        boundAfterApply: true,
        applied: false,
        grantsBeasts: false,
        starterBeastsCount: 0,
    };
    if (isVivarium) {
        metadata.maxBeastsPerVivarium = 12;
        metadata.maxSpeciesPerVivarium = 4;
        if (entry.biome) metadata.biome = entry.biome;
    }

    const item = {
        itemId: `${DEED_ITEM_PREFIX}${entry.id}`,
        expansionId: entry.id,
        category: entry.category,
        label: entry.label,
        icon: entry.icon,
        locks: [...entry.locks],
        requires: [...entry.requires],
        tradable: true,
        applied: false,
        boundAfterApply: true,
        grantsBeasts: false,
        starterBeastsCount: 0,
        metadata,
    };
    if (isVivarium) {
        item.maxBeastsPerVivarium = 12;
        item.maxSpeciesPerVivarium = 4;
        if (entry.biome) item.biome = entry.biome;
    }
    return item;
}

/**
 * Compra uma escritura de expansão em Galeões (ou Cristais apenas para cosméticos puros).
 */
async function buyExpansionDeed({
    player = null,
    expansionId = '',
    sellerAction = null,
    currency = 'galleons',
    balanceGalleons = undefined,
    debitGalleons = null,
    debitCrystals = null,
    refundGalleons = null,
    refundCrystals = null,
    grantItem = null,
    config = null,
} = {}) {
    const entry = findExpansion(expansionId, config);
    if (!entry) {
        return { ok: false, reason: 'expansion_not_found' };
    }

    const normalizedCurrency = normalizeCurrency(currency);
    const progression = isProgressionExpansion(entry);

    if (normalizedCurrency === 'crystals' && (progression || entry.crystalsAllowed !== true)) {
        return {
            ok: false,
            reason: 'crystals_forbidden_for_progression',
            expansionId: entry.id,
            currency: 'crystals',
        };
    }

    if (normalizedCurrency !== 'galleons' && normalizedCurrency !== 'crystals') {
        return {
            ok: false,
            reason: 'invalid_currency',
            expansionId: entry.id,
            currency: normalizedCurrency || String(currency || ''),
        };
    }

    if (sellerAction !== null && sellerAction !== undefined && String(sellerAction).trim() !== entry.sellerAction) {
        return {
            ok: false,
            reason: 'seller_action_mismatch',
            expansionId: entry.id,
            expectedSellerAction: entry.sellerAction,
            gotSellerAction: String(sellerAction).trim(),
        };
    }

    const price = normalizedCurrency === 'crystals'
        ? Math.floor(Number(entry.priceCrystals))
        : Math.floor(Number(entry.priceGalleons));

    if (!Number.isFinite(price) || price <= 0) {
        return { ok: false, reason: 'invalid_price', expansionId: entry.id };
    }

    if (normalizedCurrency === 'galleons') {
        if (balanceGalleons !== undefined && balanceGalleons !== null) {
            const bal = Number(balanceGalleons);
            if (!Number.isFinite(bal) || bal < price) {
                return {
                    ok: false,
                    reason: 'insufficient_galleons',
                    expansionId: entry.id,
                    price,
                    balance: bal,
                };
            }
        }
        if (typeof debitGalleons !== 'function') {
            return { ok: false, reason: 'debit_handler_missing', expansionId: entry.id };
        }
        const debitRes = await debitGalleons(price, {
            player,
            expansionId: entry.id,
            itemId: entry.itemId,
            currency: 'galleons',
            sellerAction: entry.sellerAction,
        });
        if (debitRes === false || (debitRes && debitRes.ok === false)) {
            return {
                ok: false,
                reason: debitRes?.reason || 'debit_failed',
                expansionId: entry.id,
            };
        }
    } else {
        if (typeof debitCrystals !== 'function') {
            return { ok: false, reason: 'crystals_debit_handler_missing', expansionId: entry.id };
        }
        const debitRes = await debitCrystals(price, {
            player,
            expansionId: entry.id,
            itemId: entry.itemId,
            currency: 'crystals',
            sellerAction: entry.sellerAction,
        });
        if (debitRes === false || (debitRes && debitRes.ok === false)) {
            return {
                ok: false,
                reason: debitRes?.reason || 'crystals_debit_failed',
                expansionId: entry.id,
            };
        }
    }

    const item = buildDeedItem(entry);
    if (typeof grantItem === 'function') {
        let grantRes;
        try {
            grantRes = await grantItem(cloneJson(item), { player, expansionId: entry.id });
        } catch (err) {
            grantRes = { ok: false, reason: err?.code || 'grant_failed', error: err?.message || String(err) };
        }
        if (grantRes === false || (grantRes && grantRes.ok === false)) {
            const refundFn = normalizedCurrency === 'crystals' ? refundCrystals : refundGalleons;
            let refunded = false;
            if (typeof refundFn === 'function') {
                try {
                    await refundFn(price, {
                        player,
                        expansionId: entry.id,
                        itemId: entry.itemId,
                        reason: 'grant_failed',
                    });
                    refunded = true;
                } catch (_) {
                    refunded = false;
                }
            }
            return {
                ok: false,
                reason: grantRes?.reason || 'grant_failed',
                expansionId: entry.id,
                refunded,
            };
        }
    }

    return {
        ok: true,
        expansionId: entry.id,
        itemId: item.itemId,
        sellerAction: entry.sellerAction,
        currency: normalizedCurrency,
        pricePaid: price,
        tradable: true,
        applied: false,
        boundAfterApply: true,
        grantsBeasts: false,
        starterBeastsCount: 0,
        item,
    };
}

/**
 * Permite listar no Mercado Global (5% escrow) e troca direta apenas antes de aplicar.
 */
function canListOnMarket({ item = null, applied = undefined } = {}) {
    const isApplied = applied === true
        || item?.applied === true
        || item?.metadata?.applied === true
        || item?.bound === true
        || item?.metadata?.bound === true;

    if (isApplied) {
        return {
            ok: false,
            allowed: false,
            marketAllowed: false,
            directTradeAllowed: false,
            escrowFeePercent: MARKET_ESCROW_FEE_PERCENT,
            boundAfterApply: true,
            reason: 'deed_already_applied_bound',
        };
    }

    if (!item || typeof item !== 'object') {
        return {
            ok: false,
            allowed: false,
            marketAllowed: false,
            directTradeAllowed: false,
            escrowFeePercent: MARKET_ESCROW_FEE_PERCENT,
            boundAfterApply: true,
            reason: 'invalid_deed_item',
        };
    }

    if (item.tradable === false || item.metadata?.nonTradable === true || item.metadata?.tradableBeforeApply === false) {
        return {
            ok: false,
            allowed: false,
            marketAllowed: false,
            directTradeAllowed: false,
            escrowFeePercent: MARKET_ESCROW_FEE_PERCENT,
            boundAfterApply: true,
            reason: 'deed_not_tradable',
        };
    }

    const expansionId = extractExpansionId(item);
    if (!expansionId || !findExpansion(expansionId)) {
        return {
            ok: false,
            allowed: false,
            marketAllowed: false,
            directTradeAllowed: false,
            escrowFeePercent: MARKET_ESCROW_FEE_PERCENT,
            boundAfterApply: true,
            reason: 'unknown_deed_item',
        };
    }

    return {
        ok: true,
        allowed: true,
        marketAllowed: true,
        directTradeAllowed: true,
        escrowFeePercent: MARKET_ESCROW_FEE_PERCENT,
        boundAfterApply: true,
        expansionId,
        itemId: `${DEED_ITEM_PREFIX}${expansionId}`,
        reason: 'ok',
    };
}

/**
 * Aplicação atômica e idempotente de uma escritura na casa do proprietário.
 * Se qualquer etapa após o consumo falhar, executa refundItem (estorno garantido).
 */
async function applyExpansionDeed({
    player = null,
    house = null,
    opId = '',
    item = null,
    currentLocks = null,
    tierQuota = null,
    sanctuaryService = null,
    db = null,
    consumeItem = null,
    refundItem = null,
    config = null,
} = {}) {
    const cleanOpId = typeof opId === 'string' ? opId.trim() : '';
    if (!cleanOpId) {
        return { ok: false, reason: 'invalid_op_id', refunded: false };
    }

    if (typeof db?.getExpansionOp === 'function') {
        const existingOp = await db.getExpansionOp(cleanOpId);
        if (existingOp) {
            return {
                ok: false,
                idempotent: true,
                reason: 'already_applied',
                opId: cleanOpId,
                op: existingOp,
                refunded: false,
            };
        }
    }

    const charId = resolveCharacterId(player);
    const ownerId = resolveHouseOwnerId(house);
    if (!house || !house.id || !charId || !ownerId || charId !== ownerId) {
        return {
            ok: false,
            reason: 'not_house_owner',
            opId: cleanOpId,
            refunded: false,
        };
    }

    if (!item || typeof item !== 'object') {
        return {
            ok: false,
            reason: 'invalid_deed_item',
            opId: cleanOpId,
            refunded: false,
        };
    }

    if (item.applied === true || item.metadata?.applied === true || item.bound === true || item.metadata?.bound === true) {
        return {
            ok: false,
            reason: 'deed_already_applied',
            opId: cleanOpId,
            refunded: false,
        };
    }

    const entry = findExpansion(item, config);
    if (!entry) {
        return {
            ok: false,
            reason: 'expansion_not_found',
            opId: cleanOpId,
            refunded: false,
        };
    }

    const lockState = normalizeLockState(currentLocks !== null ? currentLocks : house.locks);

    // Pré-requisitos em cadeia
    const missingRequires = entry.requires.filter((reqLock) => lockState[reqLock] !== true);
    if (missingRequires.length > 0) {
        return {
            ok: false,
            reason: 'prerequisite_missing',
            opId: cleanOpId,
            expansionId: entry.id,
            missingRequires,
            refunded: false,
        };
    }

    // Pelo menos um lock ainda fechado
    const locksToOpen = entry.locks.filter((lockName) => lockState[lockName] !== true);
    if (locksToOpen.length === 0) {
        return {
            ok: false,
            reason: 'lock_already_open',
            opId: cleanOpId,
            expansionId: entry.id,
            refunded: false,
        };
    }

    // Teto por tier (alas e viveiros)
    const quota = resolveTierQuota(tierQuota, house, config);
    const projectedLocks = { ...lockState };
    for (const lockName of entry.locks) {
        projectedLocks[lockName] = true;
    }

    if (entryHasWingLock(entry) && Number.isFinite(quota.maxWings)) {
        const requiredWingRank = getEntryWingRank(entry);
        const projectedWings = countOpenWingRanks(projectedLocks);
        if (requiredWingRank > quota.maxWings || projectedWings > quota.maxWings) {
            return {
                ok: false,
                reason: 'tier_wing_quota_exceeded',
                opId: cleanOpId,
                expansionId: entry.id,
                maxWings: quota.maxWings,
                requiredWingRank,
                projectedWings,
                refunded: false,
            };
        }
    }

    if (entryHasVivariumLock(entry) && Number.isFinite(quota.maxVivariums)) {
        const projectedVivariums = countOpenVivariums(projectedLocks);
        if (projectedVivariums > quota.maxVivariums) {
            return {
                ok: false,
                reason: 'tier_vivarium_quota_exceeded',
                opId: cleanOpId,
                expansionId: entry.id,
                maxVivariums: quota.maxVivariums,
                projectedVivariums,
                refunded: false,
            };
        }
    }

    if (typeof consumeItem !== 'function') {
        return { ok: false, reason: 'consume_handler_missing', opId: cleanOpId, refunded: false };
    }
    if (typeof refundItem !== 'function') {
        return { ok: false, reason: 'refund_handler_missing', opId: cleanOpId, refunded: false };
    }
    if (typeof db?.recordExpansionOp !== 'function') {
        return { ok: false, reason: 'db_record_handler_missing', opId: cleanOpId, refunded: false };
    }
    if (typeof sanctuaryService?.applyLocksAndReload !== 'function') {
        return { ok: false, reason: 'sanctuary_service_unavailable', opId: cleanOpId, refunded: false };
    }

    // Constrói patch contendo apenas os locks da escritura (preserva layout e não concede criaturas).
    const patch = {};
    for (const lockName of entry.locks) {
        patch[lockName] = true;
    }
    const reasonTag = `expansion:${entry.id}`;

    // Etapa 1: consumir escritura do inventário
    let consumeRes;
    try {
        consumeRes = await consumeItem({
            player,
            house,
            item,
            opId: cleanOpId,
            expansionId: entry.id,
        });
    } catch (err) {
        return {
            ok: false,
            reason: err?.code || 'consume_failed',
            message: err?.message || String(err),
            opId: cleanOpId,
            expansionId: entry.id,
            refunded: false,
        };
    }

    if (consumeRes === false || (consumeRes && consumeRes.ok === false)) {
        return {
            ok: false,
            reason: consumeRes?.reason || 'consume_failed',
            opId: cleanOpId,
            expansionId: entry.id,
            refunded: false,
        };
    }

    // Etapas 2 e 3: registrar opId e aplicar locks no santuário.
    // Qualquer falha após o consumo aciona refundItem (estorno).
    let opRecorded = false;
    try {
        const opPayload = {
            opId: cleanOpId,
            houseId: house.id,
            characterId: charId,
            expansionId: entry.id,
            itemId: entry.itemId,
            locks: [...entry.locks],
            lockKeys: [...entry.locks],
            patch: { ...patch },
            reason: reasonTag,
            status: 'applied',
            boundAfterApply: true,
            grantsBeasts: false,
            starterBeastsCount: 0,
        };
        const recordRes = await db.recordExpansionOp(opPayload);
        if (recordRes === false || (recordRes && recordRes.ok === false)) {
            const err = new Error(recordRes?.reason || 'record_op_failed');
            err.code = recordRes?.reason || 'record_op_failed';
            throw err;
        }
        opRecorded = true;

        const applyRes = await sanctuaryService.applyLocksAndReload(house.id, patch, null, reasonTag);
        if (applyRes === false || (applyRes && applyRes.ok === false)) {
            const err = new Error(applyRes?.reason || 'apply_locks_failed');
            err.code = applyRes?.reason || 'apply_locks_failed';
            throw err;
        }

        const isVivarium = entry.category === 'vivarium' || entryHasVivariumLock(entry);
        return {
            ok: true,
            opId: cleanOpId,
            houseId: house.id,
            expansionId: entry.id,
            itemId: entry.itemId,
            locksApplied: Object.keys(patch),
            patch,
            reason: reasonTag,
            applied: true,
            tradable: false,
            boundAfterApply: true,
            preserveLayout: true,
            grantsBeasts: false,
            starterBeastsCount: 0,
            ...(isVivarium ? { maxBeastsPerVivarium: 12, maxSpeciesPerVivarium: 4 } : {}),
            applyResult: applyRes,
        };
    } catch (err) {
        const failReason = err?.code || 'apply_failed';
        let refunded = false;
        let refundError = null;
        try {
            await refundItem({
                player,
                house,
                item,
                opId: cleanOpId,
                expansionId: entry.id,
                reason: failReason,
            });
            refunded = true;
        } catch (rfErr) {
            refundError = rfErr?.message || String(rfErr);
        }

        if (opRecorded) {
            if (typeof db.deleteExpansionOp === 'function') {
                try {
                    await db.deleteExpansionOp(cleanOpId);
                } catch (_) {
                    // noop
                }
            } else if (typeof db.rollbackExpansionOp === 'function') {
                try {
                    await db.rollbackExpansionOp(cleanOpId, { reason: failReason, refunded });
                } catch (_) {
                    // noop
                }
            }
        }

        const out = {
            ok: false,
            reason: failReason,
            message: err?.message || String(err),
            opId: cleanOpId,
            expansionId: entry.id,
            refunded,
        };
        if (refundError) out.refundError = refundError;
        return out;
    }
}

module.exports = {
    DEED_ITEM_PREFIX,
    DEFAULT_EXPANSIONS_PATH,
    MARKET_ESCROW_FEE_PERCENT,
    NATIVE_LOCKS,
    WING_LOCKS,
    VIVARIUM_LOCKS,
    COSMETIC_LOCKS,
    DEFAULT_TIER_QUOTAS,
    listCatalog,
    buyExpansionDeed,
    canListOnMarket,
    applyExpansionDeed,
};
