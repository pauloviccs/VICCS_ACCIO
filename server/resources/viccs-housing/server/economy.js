// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Economy, Hogsmeade NPC Shop & Chest Service
// Arquivo: server/resources/viccs-housing/server/economy.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let crystalsHelpers = null;
try {
    crystalsHelpers = require('../../viccs-economy/server/crystals.js');
} catch (_) {
    crystalsHelpers = null;
}

const GALLEON_CONVERSION_FALLBACK_RE = /(galleon|galeao|galeoes|galeões|convert.*currency|troca.*moeda)/i;
const PROGRESSION_FALLBACK_RE = /(?:^|[^a-z0-9])(xp|exp(?:eriencia|eriência)?|talent(?:_point|s|o|os)?|ponto[_\s-]*de[_\s-]*talento|skill[_\s-]*point|level(?:[_\s-]*(?:up|boost|skip))?|n[ií]vel|respec|redefinir[_\s-]*talento|progression[_\s-]*boost|progress[aã]o)(?:$|[^a-z0-9])/i;

function assertNoGalleonConversionSafe(itemSku, reason = '') {
    if (typeof crystalsHelpers?.assertNoGalleonConversion === 'function') {
        return crystalsHelpers.assertNoGalleonConversion(itemSku, reason);
    }
    const combined = `${String(itemSku || '')} ${String(reason || '')}`.trim();
    if (GALLEON_CONVERSION_FALLBACK_RE.test(combined)) {
        const err = new Error('Cristais não podem ser convertidos em Galeões do roleplay.');
        err.code = 'ERR_CRISTAL_NO_GALLEON_CONVERSION';
        throw err;
    }
}

function assertNoProgressionPurchaseSafe(context) {
    if (typeof crystalsHelpers?.assertNoProgressionPurchase === 'function') {
        return crystalsHelpers.assertNoProgressionPurchase(context);
    }
    const combined = typeof context === 'string'
        ? context
        : Object.values(context || {}).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ');
    if (combined && PROGRESSION_FALLBACK_RE.test(combined)) {
        const err = new Error('Cristais nunca podem comprar XP, pontos de talento, talentos, níveis, respec ou boosts de progressão.');
        err.code = 'ERR_CRISTAL_NO_PROGRESSION_PURCHASE';
        throw err;
    }
}

const SHOP_ID = 'hogsmeade_furniture_market';
const SHOP_LABEL = 'Mercado de Mobílias · Hogsmeade';

const CARPENTRY_FURNITURE_IDS = Object.freeze([
    'ls_wooden_bench_t1',
    'ls_study_chair_t2',
    'ls_herb_shelf_t3',
    'ls_master_workbench_t4',
]);

const FALLBACK_CARPENTRY_FURNITURE = Object.freeze([
    {
        id: 'ls_wooden_bench_t1',
        label: 'Banco de Madeira',
        description: 'Banco rústico de freixo para dois lugares. Pode ser posicionado no mundo via Housing.',
        tier: 1,
        rarity: 'common',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Biome_Bench_01.png',
        housingCatalogId: 'sm_hw_woodenbench_a_2p',
        housingPropModel: '/Game/Gameplay/Stations/Bench/Props/SM_HW_WoodenBench_A_2P.SM_HW_WoodenBench_A_2P',
        buyPrice: 55,
        sellPrice: 22,
        recipeId: 'rec_carp_wooden_bench_t1',
        inputs: [{ itemId: 'ls_ash_plank', amount: 4 }],
        requiredLevel: 1,
        requiresSpecialization: false,
    },
    {
        id: 'ls_study_chair_t2',
        label: 'Poltrona de Estudo',
        description: 'Poltrona confortável de carvalho com acabamento de couro. Pode ser colocada via Housing.',
        tier: 2,
        rarity: 'uncommon',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_ArmChair_01_Potnr.png',
        housingCatalogId: 'sm_armchair_leather',
        housingPropModel: '/Game/Gameplay/Stations/Chair/Props/SM_ArmChair_Leather.SM_ArmChair_Leather',
        buyPrice: 120,
        sellPrice: 48,
        recipeId: 'rec_carp_study_chair_t2',
        inputs: [{ itemId: 'ls_oak_plank', amount: 4 }, { itemId: 'ls_varnished_handle', amount: 2 }],
        requiredLevel: 12,
        requiresSpecialization: false,
    },
    {
        id: 'ls_herb_shelf_t3',
        label: 'Estante de Ervas e Caldeirões',
        description: 'Prateleira de parede em madeira de teixo ideal para exibir ingredientes e frascos.',
        tier: 3,
        rarity: 'rare',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Sanc_BooksAndCauldronsShelve_Wall.png',
        housingCatalogId: 'sm_sanc_wallpieceshelves_01',
        housingPropModel: '/Game/Gameplay/Sanctuary/Meshes/Props/SM_Sanc_WallPieceShelves_01.SM_Sanc_WallPieceShelves_01',
        buyPrice: 280,
        sellPrice: 112,
        recipeId: 'rec_carp_herb_shelf_t3',
        inputs: [{ itemId: 'ls_yew_plank', amount: 5 }, { itemId: 'ls_oak_plank', amount: 2 }, { itemId: 'ls_varnished_handle', amount: 2 }],
        requiredLevel: 22,
        requiresSpecialization: false,
    },
    {
        id: 'ls_master_workbench_t4',
        label: 'Bancada Nobre de Artesão',
        description: 'Bancada esculpida em sabugueiro antigo e teixo. Peça-prima da especialização T4 de Marcenaria.',
        tier: 4,
        rarity: 'arcane',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Sanc_MaterialRefiner.png',
        housingCatalogId: 'sm_pctable_playersstation',
        housingPropModel: '/Game/Gameplay/Sanctuary/Meshes/Props/SM_PCTable_PlayersStation.SM_PCTable_PlayersStation',
        buyPrice: 620,
        sellPrice: 248,
        recipeId: 'rec_carp_master_workbench_t4',
        inputs: [{ itemId: 'ls_elder_plank', amount: 6 }, { itemId: 'ls_yew_plank', amount: 4 }, { itemId: 'ls_varnished_handle', amount: 4 }],
        requiredLevel: 31,
        requiresSpecialization: true,
    },
]);

const DEFAULT_TIER_POLICIES = Object.freeze({
    starter: { id: 'cottage_entry', order: 1, label: 'Casa de Entrada', maxProps: 60, maxStorageSlots: 40, maxStorageBonus: 20, rentPrice: 250, buyPrice: 1800, rentDurationDays: 7 },
    mid: { id: 'hogsmeade_home', order: 2, label: 'Casa em Hogsmeade', maxProps: 120, maxStorageSlots: 70, maxStorageBonus: 40, rentPrice: 650, buyPrice: 5500, rentDurationDays: 7 },
    estate: { id: 'manor_prestige', order: 3, label: 'Mansão de Prestígio', maxProps: 220, maxStorageSlots: 100, maxStorageBonus: 60, rentPrice: 1600, buyPrice: 15000, rentDurationDays: 7 },
});

const TIER_ALIASES = Object.freeze({
    '1': 'starter',
    tier_1: 'starter',
    t1: 'starter',
    cottage: 'starter',
    cottage_entry: 'starter',
    entry: 'starter',
    starter: 'starter',
    '2': 'mid',
    tier_2: 'mid',
    t2: 'mid',
    house: 'mid',
    hogsmeade: 'mid',
    hogsmeade_home: 'mid',
    mid: 'mid',
    '3': 'estate',
    tier_3: 'estate',
    t3: 'estate',
    manor: 'estate',
    manor_prestige: 'estate',
    mansion: 'estate',
    estate: 'estate',
});

const DEFAULT_ECONOMY_CONFIG = Object.freeze({
    maxBuyQuantity: 20,
    maxSellQuantity: 20,
    sellBackRatio: 0.5,
    rentDurationDays: 7,
    blockedChestItemIds: ['galleons', 'native:galleons', 'gringottes_vault_key'],
    blockedChestCategories: ['quest', 'quests', 'currency', 'moedas', 'missão', 'missões'],
});

const GALLEONS_KEYS = new Set(['galleons', 'galleon', 'galeao', 'galeão', 'galeoes', 'galeões']);
const CRYSTALS_KEYS = new Set(['crystals', 'crystal', 'cristal', 'cristais']);

function normalizeCurrency(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return '';
    if (GALLEONS_KEYS.has(clean)) return 'galleons';
    if (CRYSTALS_KEYS.has(clean)) return 'crystals';
    return clean;
}

function toPosInt(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return 0;
    return n;
}

function toNonNegInt(value, fallback = 0) {
    if (value === undefined || value === null || value === '' || typeof value === 'boolean') return fallback;
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n) || n < 0) return fallback;
    return n;
}

function parseTimestampMs(val) {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    if (val instanceof Date) return Number.isNaN(val.getTime()) ? 0 : val.getTime();
    const s = String(val).trim();
    if (/^\d+$/.test(s)) return Number(s);
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)
        ? `${s.replace(' ', 'T')}Z`
        : s;
    const parsed = Date.parse(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
}

function makeError(code, message) {
    const err = new Error(message || code);
    err.code = code;
    return err;
}

function sanitizeIdempotencyKey(raw, prefix, charId) {
    if (typeof raw === 'string' && raw.trim().length >= 4) {
        return raw.trim().slice(0, 128);
    }
    const rand = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : crypto.randomBytes(12).toString('hex');
    return `${prefix}:${charId || 0}:${rand}`.slice(0, 128);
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
    for (const c of candidates) {
        const n = Math.trunc(Number(c));
        if (Number.isSafeInteger(n) && n > 0) return n;
    }
    return 0;
}

function resolveDiscordId(player) {
    if (!player || typeof player !== 'object') return '';
    return String(player.discordId || player.account?.discordId || '').trim();
}

/**
 * Política Anti-P2W INEGOCIÁVEL de Housing:
 * - item.origin === 'cosmetic' → apenas 'crystals' (e valida advantageValue === 0 && functionalTag === 'decor')
 * - item.origin !== 'cosmetic' → apenas 'galleons' ('crystals' lança code: 'crystals_forbidden')
 */
function assertHousingCurrencyPolicy(item, currency) {
    if (!item || typeof item !== 'object') {
        throw makeError('invalid_item', 'Item inválido para operação econômica.');
    }
    const normalized = normalizeCurrency(currency);
    const origin = String(item.origin || 'shop').trim().toLowerCase();

    if (origin === 'cosmetic') {
        const advantageValue = Number(item.advantageValue ?? 0);
        const functionalTag = String(item.functionalTag || '').trim().toLowerCase();
        if (!Number.isFinite(advantageValue) || advantageValue !== 0 || functionalTag !== 'decor') {
            throw makeError(
                'cosmetic_advantage_forbidden',
                'Itens cosméticos de Housing não podem conceder bônus funcional (advantageValue deve ser 0 e functionalTag "decor").',
            );
        }
        assertNoGalleonConversionSafe(item.id || item.itemId || '', item.label || item.name || '');
        assertNoProgressionPurchaseSafe({
            itemSku: item.id || item.itemId || '',
            category: functionalTag,
            reason: item.label || item.name || '',
            metadata: { origin, functionalTag, advantageValue },
        });
        if (normalized !== 'crystals') {
            throw makeError(
                'cosmetic_requires_crystals',
                'Itens cosméticos de Housing são adquiridos exclusivamente com Cristais.',
            );
        }
        return { ok: true, currency: 'crystals', origin };
    }

    if (normalized === 'crystals') {
        throw makeError(
            'crystals_forbidden',
            'Cristais não podem ser usados para comprar móveis funcionais, materiais ou residências. Utilize Galeões.',
        );
    }

    if (normalized !== 'galleons') {
        throw makeError(
            'invalid_currency',
            `Moeda inválida para Housing: '${String(currency || '')}'. Utilize Galeões.`,
        );
    }

    return { ok: true, currency: 'galleons', origin };
}

/**
 * Bloqueia venda de cosméticos por Galeões (evita lavagem Cristais → Galeões).
 */
function assertSellBackAllowed(item) {
    if (!item || typeof item !== 'object') {
        throw makeError('invalid_item', 'Item inválido para venda.');
    }
    if (String(item.origin || '').trim().toLowerCase() === 'cosmetic') {
        throw makeError(
            'cosmetic_no_galleon_sellback',
            'Itens cosméticos comprados com Cristais nunca podem ser vendidos por Galeões.',
        );
    }
    return { ok: true };
}

/**
 * Valida se um item da mochila pode entrar no baú doméstico.
 */
function checkHouseChestItemAllowed(item, config = {}) {
    if (!item || typeof item !== 'object') {
        return { allowed: false, code: 'invalid_item', message: 'Item inválido.' };
    }
    const itemId = String(item.itemId || item.name || item.key || '').trim().toLowerCase();
    const itemName = String(item.name || '').trim().toLowerCase();
    const category = String(item.category || item.metadata?.category || '').trim().toLowerCase();
    const blockedIds = new Set(
        (Array.isArray(config.blockedChestItemIds) ? config.blockedChestItemIds : DEFAULT_ECONOMY_CONFIG.blockedChestItemIds)
            .map((v) => String(v || '').trim().toLowerCase()),
    );
    const blockedCats = new Set(
        (Array.isArray(config.blockedChestCategories) ? config.blockedChestCategories : DEFAULT_ECONOMY_CONFIG.blockedChestCategories)
            .map((v) => String(v || '').trim().toLowerCase()),
    );

    if (
        item.soulbound === true
        || item.metadata?.soulbound === true
        || item.metadata?.vaultKey === true
        || itemId === 'gringottes_vault_key'
        || itemName === 'gringottes_vault_key'
    ) {
        return {
            allowed: false,
            code: 'blocked_soulbound',
            message: 'Itens vinculados ao personagem (soulbound) não podem ser guardados no baú doméstico.',
        };
    }

    if (
        blockedIds.has(itemId)
        || blockedIds.has(itemName)
        || blockedIds.has(`native:${itemId}`)
        || itemId === 'galleons'
        || itemId === 'native:galleons'
        || itemName === 'galleons'
        || itemName === 'native:galleons'
        || category === 'currency'
        || category === 'moedas'
    ) {
        return {
            allowed: false,
            code: 'blocked_currency',
            message: 'Galeões não podem ser guardados em slots do baú doméstico.',
        };
    }

    if (
        blockedCats.has(category)
        || item.isQuest === true
        || item.quest === true
        || item.metadata?.quest === true
        || item.metadata?.isQuest === true
    ) {
        return {
            allowed: false,
            code: 'blocked_quest_item',
            message: 'Itens de missão não podem ser guardados no baú doméstico.',
        };
    }

    return { allowed: true, code: 'ok', message: '' };
}

function loadCarpentryFurnitureDefinitions() {
    const candidates = [
        typeof __dirname === 'string' && __dirname
            ? path.resolve(__dirname, '../../viccs-lifeskills/config/chains/woodcutting-carpentry.json')
            : null,
        path.resolve(process.cwd(), 'server/resources/viccs-lifeskills/config/chains/woodcutting-carpentry.json'),
        path.resolve(process.cwd(), 'resources/viccs-lifeskills/config/chains/woodcutting-carpentry.json'),
    ].filter(Boolean);

    for (const filePath of candidates) {
        try {
            if (!fs.existsSync(filePath)) continue;
            const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
            const parsed = JSON.parse(raw);
            const items = Array.isArray(parsed?.items) ? parsed.items : [];
            const recipes = Array.isArray(parsed?.recipes) ? parsed.recipes : [];
            const recipeByOutput = new Map();
            for (const rec of recipes) {
                const out = Array.isArray(rec?.outputs) ? rec.outputs[0] : null;
                if (out?.itemId) recipeByOutput.set(String(out.itemId), rec);
            }
            const idSet = new Set(CARPENTRY_FURNITURE_IDS);
            const found = items
                .filter((it) => idSet.has(String(it?.id || '')))
                .map((it) => {
                    const rec = recipeByOutput.get(String(it.id));
                    return {
                        id: String(it.id),
                        label: String(it.label || it.id),
                        description: String(it.description || ''),
                        tier: toNonNegInt(it.tier, 1),
                        rarity: String(it.rarity || 'common'),
                        icon: String(it.icon || it.image || ''),
                        housingCatalogId: String(it.housingCatalogId || ''),
                        housingPropModel: String(it.housingPropModel || ''),
                        buyPrice: toNonNegInt(it.buyPrice, 0),
                        sellPrice: toNonNegInt(it.sellPrice, 0),
                        recipeId: rec ? String(rec.id) : null,
                        inputs: Array.isArray(rec?.inputs) ? rec.inputs : [],
                        requiredLevel: toNonNegInt(rec?.requiredLevel, 1),
                        requiresSpecialization: Boolean(it.requiresSpecialization || rec?.requiresSpecialization),
                    };
                });
            if (found.length === CARPENTRY_FURNITURE_IDS.length) {
                return found;
            }
        } catch (_) {
            // Fallback embutido abaixo.
        }
    }
    return FALLBACK_CARPENTRY_FURNITURE.map((x) => ({ ...x, inputs: x.inputs.map((i) => ({ ...i })) }));
}

function createHousingEconomy({
    catalog = null,
    repository = null,
    currencyProvider = null,
    crystalsApi = null,
    lifeskillsApi = null,
    inventoryBridge = null,
    audit = null,
    config = {},
    logger = null,
    nowFn = () => Date.now(),
} = {}) {
    if (!repository) {
        throw new Error('createHousingEconomy requer um repositório (repository).');
    }

    const cfg = {
        ...DEFAULT_ECONOMY_CONFIG,
        ...(config && typeof config === 'object' ? config : {}),
    };

    const charLocks = new Map();
    const carpentryDefs = loadCarpentryFurnitureDefinitions();
    const carpentryMap = new Map(carpentryDefs.map((d) => [d.id, d]));

    async function withCharLock(charId, fn) {
        const cid = Math.trunc(Number(charId) || 0);
        if (!cid) return fn();
        const prev = charLocks.get(cid) || Promise.resolve();
        let release;
        const next = new Promise((resolve) => { release = resolve; });
        const chained = prev.then(() => next);
        charLocks.set(cid, chained);
        await prev;
        try {
            return await fn();
        } finally {
            release();
            if (charLocks.get(cid) === chained) {
                charLocks.delete(cid);
            }
        }
    }

    function lookupCatalogItem(itemId) {
        const cleanId = String(itemId || '').trim();
        if (!cleanId) return null;
        if (catalog) {
            if (typeof catalog.getById === 'function') {
            const hit = catalog.getById(cleanId);
            if (hit) return hit;
        }
        if (typeof catalog.getItem === 'function') {
                const hit = catalog.getItem(cleanId);
                if (hit) return hit;
            }
            if (typeof catalog.findItem === 'function') {
                const hit = catalog.findItem(cleanId);
                if (hit) return hit;
            }
            if (typeof catalog.get === 'function') {
                const hit = catalog.get(cleanId);
                if (hit) return hit;
            }
            if (Array.isArray(catalog.items)) {
                const hit = catalog.items.find((i) => String(i?.id || i?.itemId || '') === cleanId);
                if (hit) return hit;
            }
        }
        return null;
    }

    function getItemPrice(item, currency) {
        if (currency === 'crystals') {
            return toNonNegInt(item.priceCrystals ?? item.crystalPrice ?? item.price, 0);
        }
        return toNonNegInt(item.priceGalleons ?? item.buyPrice ?? item.price, 0);
    }

    function getSellBackPrice(item) {
        if (typeof catalog?.getSellBackPrice === 'function') {
            return toNonNegInt(catalog.getSellBackPrice(item), 0);
        }
        const base = toNonNegInt(item.priceGalleons ?? item.buyPrice ?? item.price, 0);
        const ratio = Math.max(0, Math.min(1, Number(cfg.sellBackRatio) || 0.5));
        return Math.floor(base * ratio);
    }

    function resolveTierPolicy(tierId) {
        const raw = String(tierId || '').trim().toLowerCase();
        const canonical = TIER_ALIASES[raw] || raw;
        const fromCatalog = typeof catalog?.getTier === 'function'
            ? (catalog.getTier(raw) || catalog.getTier(canonical))
            : null;
        const fromConfig = cfg.tiers && typeof cfg.tiers === 'object'
            ? (cfg.tiers[raw] || cfg.tiers[canonical])
            : null;
        const base = DEFAULT_TIER_POLICIES[canonical] || DEFAULT_TIER_POLICIES.starter;
        if (!fromCatalog && !fromConfig && !DEFAULT_TIER_POLICIES[canonical]) {
            return null;
        }
        const merged = {
            ...base,
            ...(fromCatalog || {}),
            ...(fromConfig || {}),
        };
        return {
            id: String(merged.id || canonical),
            order: toNonNegInt(merged.order, base.order),
            label: String(merged.label || base.label),
            maxStorageSlots: toNonNegInt(merged.maxStorageSlots ?? merged.storageSlots, base.maxStorageSlots),
            maxStorageBonus: toNonNegInt(merged.maxStorageBonus, base.maxStorageBonus),
            rentPrice: toNonNegInt(merged.rentPrice ?? merged.rentPriceGalleons, base.rentPrice),
            buyPrice: toNonNegInt(merged.buyPrice ?? merged.buyPriceGalleons, base.buyPrice),
            rentDurationDays: Math.max(1, toNonNegInt(merged.rentDurationDays, cfg.rentDurationDays || 7)),
        };
    }

    async function readOpIntent(key) {
        if (typeof repository.getOpIntent === 'function') return repository.getOpIntent(key);
        if (typeof repository.getOp === 'function') return repository.getOp(key);
        return null;
    }

    async function createOpIntent(data) {
        if (typeof repository.createOpIntent === 'function') {
            return repository.createOpIntent(data);
        }
        if (typeof repository.createOp === 'function') {
            return repository.createOp(data);
        }
        return null;
    }

    async function updateOpStatus(key, patch) {
        if (typeof repository.updateOpStatus === 'function') {
            return repository.updateOpStatus(key, patch);
        }
        return null;
    }

    async function readHouse(houseId) {
        if (typeof repository.getHouseById === 'function') return repository.getHouseById(houseId);
        if (typeof repository.getHouse === 'function') return repository.getHouse(houseId);
        return null;
    }

    function isOwner(house, charId) {
        if (!house) return true;
        const owner = Math.trunc(Number(house.ownerCharacterId ?? house.owner_character_id ?? house.characterId ?? 0));
        if (!owner) return true;
        return owner === charId;
    }

    async function recordAudit(action, charId, player, reason, after) {
        if (typeof audit?.record !== 'function') return;
        try {
            await Promise.resolve(audit.record({
                resource: 'viccs-housing',
                action,
                actorCharacterId: charId || null,
                actorName: String(player?.nickname || player?.name || `char:${charId}`),
                reason,
                after,
            }));
        } catch (err) {
            logger?.warn?.(`[viccs-housing] Falha ao registrar auditoria (${action}): ${err?.message || err}`);
        }
    }

    async function debitGalleons(player, amount, context) {
        if (!currencyProvider || typeof currencyProvider.debit !== 'function') {
            return { ok: false, code: 'currency_provider_unavailable', message: 'Serviço de Galeões indisponível.' };
        }
        try {
            const res = await Promise.resolve(currencyProvider.debit(player, amount, context));
            if (res === true || res?.ok === true) return { ok: true };
            return {
                ok: false,
                code: res?.code || res?.reason || 'insufficient_funds',
                message: res?.message || 'Saldo insuficiente em Galeões.',
            };
        } catch (err) {
            return {
                ok: false,
                code: err?.code || 'debit_error',
                message: err?.message || 'Falha ao debitar Galeões.',
            };
        }
    }

    async function creditGalleons(player, amount, context) {
        if (!currencyProvider || typeof currencyProvider.credit !== 'function') {
            return { ok: false, code: 'currency_provider_unavailable', message: 'Serviço de Galeões indisponível.' };
        }
        try {
            const res = await Promise.resolve(currencyProvider.credit(player, amount, context));
            if (res === true || res?.ok === true) return { ok: true };
            return { ok: false, code: res?.code || 'credit_failed', message: res?.message || 'Falha ao creditar Galeões.' };
        } catch (err) {
            return { ok: false, code: err?.code || 'credit_error', message: err?.message || 'Falha ao creditar Galeões.' };
        }
    }

    async function computeHouseStorageLimit(house, placedItemsOverride = null) {
        const policy = resolveTierPolicy(house?.tierId || house?.tier || 'starter') || DEFAULT_TIER_POLICIES.starter;
        let placed = placedItemsOverride;
        if (!Array.isArray(placed) && house?.id) {
            const listPropsFn = typeof repository.listLayoutItems === 'function'
                ? repository.listLayoutItems.bind(repository)
                : (typeof repository.listHouseProps === 'function' ? repository.listHouseProps.bind(repository) : null);
            if (listPropsFn) {
                placed = await Promise.resolve(listPropsFn(house.id)).catch(() => []);
            }
        }
        if (!Array.isArray(placed) && house?.id && typeof repository.listPlacedFurniture === 'function') {
            placed = await repository.listPlacedFurniture(house.id).catch(() => []);
        }
        let rawBonus = 0;
        if (Array.isArray(placed)) {
            for (const entry of placed) {
                const def = lookupCatalogItem(entry?.propId || entry?.itemId || entry?.catalogId);
                const bonus = toNonNegInt(
                    entry?.storageBonus ?? entry?.metadata?.storageBonus ?? def?.storageBonus ?? 0,
                    0,
                );
                if (bonus > 0) rawBonus += bonus;
            }
        }
        const chestBonus = Math.min(policy.maxStorageBonus, rawBonus);
        return {
            tierId: policy.id,
            baseSlots: policy.maxStorageSlots,
            rawChestBonus: rawBonus,
            chestBonus,
            maxStorageBonus: policy.maxStorageBonus,
            totalSlots: policy.maxStorageSlots + chestBonus,
        };
    }

    function replayExistingOp(existing, charId, opType) {
        if (!existing) return null;
        if (existing.characterId && Number(existing.characterId) !== Number(charId)) {
            return { ok: false, code: 'forbidden_idempotency_key', message: 'Chave de idempotência pertence a outro personagem.' };
        }
        const payload = existing.payload && typeof existing.payload === 'object' ? existing.payload : {};
        if (existing.status === 'committed') {
            return { ok: true, idempotent: true, opType: existing.opType || opType, ...payload };
        }
        if (existing.status === 'rolled_back' || existing.status === 'failed' || existing.status === 'needs_reconcile') {
            return {
                ok: false,
                idempotent: true,
                opType: existing.opType || opType,
                code: existing.errorCode || payload.code || 'op_rolled_back',
                message: payload.message || 'Operação anterior falhou ou foi estornada.',
            };
        }
        return {
            ok: false,
            idempotent: true,
            code: 'op_in_progress',
            message: 'Operação com esta chave já está em andamento.',
        };
    }

    // ─── Compra na Loja NPC em Hogsmeade ───
    async function buyShopItem(player, params = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) return { ok: false, code: 'no_character', message: 'Personagem inválido.' };

        const houseId = String(params.houseId || '').trim();
        const itemId = String(params.itemId || '').trim();
        const qty = toPosInt(params.quantity ?? 1);
        const maxQty = Math.max(1, toNonNegInt(cfg.maxBuyQuantity, 20));

        if (!houseId) return { ok: false, code: 'invalid_house', message: 'Residência inválida.' };
        if (!itemId) return { ok: false, code: 'invalid_item', message: 'Item inválido.' };
        if (qty <= 0 || qty > maxQty) {
            return { ok: false, code: 'invalid_quantity', message: `Quantidade deve ser entre 1 e ${maxQty}.` };
        }

        const item = lookupCatalogItem(itemId);
        if (!item) return { ok: false, code: 'item_not_found', message: 'Móvel não encontrado no catálogo.' };

        const chosenCurrency = normalizeCurrency(
            params.currency || (String(item.origin || '').toLowerCase() === 'cosmetic' ? 'crystals' : 'galleons'),
        );

        try {
            assertHousingCurrencyPolicy(item, chosenCurrency);
        } catch (err) {
            return { ok: false, code: err.code || 'currency_policy_violation', message: err.message };
        }

        const unitPrice = getItemPrice(item, chosenCurrency);
        if (unitPrice <= 0) {
            return { ok: false, code: 'item_not_for_sale', message: 'Este móvel não está disponível para compra.' };
        }
        const total = unitPrice * qty;
        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'hbuy', charId);

        return withCharLock(charId, async () => {
            const existing = await readOpIntent(idempotencyKey);
            const replay = replayExistingOp(existing, charId, 'shop_buy');
            if (replay) return replay;

            const house = await readHouse(houseId);
            if (!isOwner(house, charId)) {
                return { ok: false, code: 'forbidden', message: 'Você não é o proprietário desta residência.' };
            }

            await createOpIntent({
                idempotencyKey,
                characterId: charId,
                houseId,
                opType: 'shop_buy',
                status: 'pending',
                payload: { step: 'init', houseId, itemId: item.id || itemId, quantity: qty, currency: chosenCurrency, total },
            });

            // Fase 1: Débito autoritativo
            if (chosenCurrency === 'galleons') {
                const deb = await debitGalleons(player, total, {
                    reason: `Compra Hogsmeade: ${item.label || item.id} x${qty}`,
                    reference: idempotencyKey,
                    direction: 'buy',
                    shop: { id: SHOP_ID, label: SHOP_LABEL },
                    offer: { id: item.id || itemId },
                });
                if (!deb.ok) {
                    await updateOpStatus(idempotencyKey, {
                        status: 'rolled_back',
                        errorCode: deb.code,
                        payload: { step: 'debit_failed', message: deb.message, houseId, itemId, quantity: qty, currency: chosenCurrency, total },
                    });
                    return { ok: false, code: deb.code, message: deb.message };
                }
            } else {
                const hasSpendForPlayer = typeof crystalsApi?.spendForPlayer === 'function';
                const hasSpendAuth = typeof crystalsApi?.spendAuthoritative === 'function';
                if (!crystalsApi || (!hasSpendForPlayer && !hasSpendAuth)) {
                    await updateOpStatus(idempotencyKey, {
                        status: 'rolled_back',
                        errorCode: 'crystals_service_unavailable',
                        payload: { step: 'crystals_unavailable', message: 'Serviço de Cristais indisponível.' },
                    });
                    return { ok: false, code: 'crystals_service_unavailable', message: 'Serviço de Cristais indisponível.' };
                }
                const spendParams = {
                    discordId: resolveDiscordId(player),
                    characterId: charId,
                    amount: total,
                    idempotencyKey,
                    itemSku: `housing_cosmetic:${item.id || itemId}`,
                    category: 'decor',
                    reason: `Cosmético Housing: ${item.label || item.id} x${qty}`,
                    metadata: {
                        origin: 'cosmetic',
                        functionalTag: 'decor',
                        advantageValue: 0,
                        houseId,
                        itemId: item.id || itemId,
                        quantity: qty,
                    },
                };
                const spendRes = hasSpendForPlayer
                    ? await Promise.resolve(crystalsApi.spendForPlayer(player, spendParams))
                    : await Promise.resolve(crystalsApi.spendAuthoritative(spendParams));
                if (!spendRes || spendRes.ok !== true) {
                    const code = spendRes?.code || 'crystals_spend_failed';
                    const message = spendRes?.reason || spendRes?.message || 'Não foi possível debitar Cristais.';
                    await updateOpStatus(idempotencyKey, {
                        status: 'rolled_back',
                        errorCode: code,
                        payload: { step: 'crystals_failed', message, houseId, itemId, quantity: qty, currency: chosenCurrency, total },
                    });
                    return { ok: false, code, message };
                }
            }

            await updateOpStatus(idempotencyKey, {
                status: 'pending',
                payload: { step: 'debited', houseId, itemId: item.id || itemId, quantity: qty, currency: chosenCurrency, total },
            });

            // Fase 2: Crédito no estoque doméstico com rollback garantido
            let invResult = null;
            try {
                invResult = await Promise.resolve(repository.addHouseInventoryItem({
                    houseId,
                    characterId: charId,
                    ownerCharacterId: charId,
                    itemId: item.id || itemId,
                    quantity: qty,
                    origin: item.origin || 'shop',
                    currency: chosenCurrency,
                    metadata: {
                        label: item.label || item.name || itemId,
                        functionalTag: item.functionalTag || 'decor',
                        advantageValue: Number(item.advantageValue ?? 0),
                        rarity: item.rarity || 'common',
                        purchasedAt: nowFn(),
                        purchasedWith: chosenCurrency,
                    },
                }));
                if (invResult && invResult.ok === false) {
                    throw makeError(invResult.code || 'inventory_credit_failed', invResult.message || 'Falha ao entregar móvel no armazém.');
                }
            } catch (err) {
                let refunded = false;
                if (chosenCurrency === 'galleons') {
                    const rf = await creditGalleons(player, total, {
                        reason: `Estorno compra Hogsmeade: ${item.id || itemId}`,
                        reference: `${idempotencyKey}:rf`,
                        direction: 'buy',
                        shop: { id: SHOP_ID, label: SHOP_LABEL },
                        offer: { id: item.id || itemId },
                    });
                    refunded = rf.ok;
                } else if (typeof crystalsApi?.creditIdempotent === 'function') {
                    const resolvedDiscordId = (typeof crystalsApi.resolvePlayerDiscordId === 'function'
                        ? crystalsApi.resolvePlayerDiscordId(player)
                        : '') || resolveDiscordId(player);
                    const rf = await Promise.resolve(crystalsApi.creditIdempotent({
                        discordId: resolvedDiscordId,
                        amount: total,
                        idempotencyKey: `${idempotencyKey}:rf`,
                        entryType: 'refund',
                        reason: `Estorno falha entrega cosmético Housing: ${item.id || itemId}`,
                        metadata: { houseId, itemId: item.id || itemId, quantity: qty },
                    })).catch(() => ({ ok: false }));
                    refunded = Boolean(rf?.ok);
                } else if (typeof crystalsApi?.refundAuthoritative === 'function') {
                    const rf = await Promise.resolve(crystalsApi.refundAuthoritative({
                        discordId: resolveDiscordId(player),
                        characterId: charId,
                        amount: total,
                        idempotencyKey: `${idempotencyKey}:rf`,
                        reason: `Estorno falha entrega cosmético Housing: ${item.id || itemId}`,
                    })).catch(() => ({ ok: false }));
                    refunded = Boolean(rf?.ok);
                }

                const finalStatus = refunded ? 'rolled_back' : 'needs_reconcile';
                const errCode = err?.code || 'inventory_credit_failed';
                await updateOpStatus(idempotencyKey, {
                    status: finalStatus,
                    errorCode: errCode,
                    payload: {
                        step: 'inventory_credit_failed',
                        refunded,
                        houseId,
                        itemId: item.id || itemId,
                        quantity: qty,
                        currency: chosenCurrency,
                        total,
                        message: refunded
                            ? 'Falha ao guardar no armazém da residência; o pagamento foi estornado.'
                            : 'Falha ao guardar no armazém da residência; operação marcada para reconciliação.',
                    },
                });
                await recordAudit('housing.shop_buy_rollback', charId, player, errCode, {
                    houseId, itemId: item.id || itemId, qty, total, currency: chosenCurrency, refunded, idempotencyKey,
                });
                return {
                    ok: false,
                    code: errCode,
                    refunded,
                    needsReconcile: !refunded,
                    message: refunded
                        ? 'Falha ao entregar o móvel; seu pagamento foi estornado.'
                        : 'Falha ao entregar o móvel; estorno encaminhado para reconciliação.',
                };
            }

            const committedPayload = {
                houseId,
                itemId: item.id || itemId,
                label: item.label || item.name || itemId,
                quantity: qty,
                currency: chosenCurrency,
                unitPrice,
                total,
                origin: item.origin || 'shop',
                idempotencyKey,
                delivery: 'house_storage',
            };
            await updateOpStatus(idempotencyKey, { status: 'committed', errorCode: null, payload: committedPayload });
            await recordAudit('housing.shop_buy', charId, player, `Compra Hogsmeade ${item.id || itemId}`, committedPayload);

            const [balanceGalleons, balanceCrystals, houseInventory] = await Promise.all([
                getPlayerGalleonsBalance(player),
                getPlayerCrystalsBalance(player),
                listHouseInventory(houseId),
            ]);

            return {
                ok: true,
                idempotent: false,
                opType: 'shop_buy',
                ...committedPayload,
                inventoryResult: invResult,
                balanceGalleons,
                balanceCrystals,
                houseInventory,
            };
        });
    }

    // ─── Venda de volta (50% Galeões, proíbe cosméticos) ───
    async function sellBackItem(player, params = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) return { ok: false, code: 'no_character', message: 'Personagem inválido.' };

        const houseId = String(params.houseId || '').trim();
        const itemId = String(params.itemId || '').trim();
        const qty = toPosInt(params.quantity ?? 1);
        const maxQty = Math.max(1, toNonNegInt(cfg.maxSellQuantity, 20));

        if (!houseId) return { ok: false, code: 'invalid_house', message: 'Residência inválida.' };
        if (!itemId) return { ok: false, code: 'invalid_item', message: 'Item inválido.' };
        if (qty <= 0 || qty > maxQty) {
            return { ok: false, code: 'invalid_quantity', message: `Quantidade deve ser entre 1 e ${maxQty}.` };
        }

        const item = lookupCatalogItem(itemId);
        if (!item) return { ok: false, code: 'item_not_found', message: 'Móvel não encontrado no catálogo.' };

        try {
            assertSellBackAllowed(item);
        } catch (err) {
            return { ok: false, code: err.code || 'cosmetic_no_galleon_sellback', message: err.message };
        }

        const unitPrice = getSellBackPrice(item);
        if (unitPrice <= 0) {
            return { ok: false, code: 'item_not_sellable', message: 'Este móvel não tem valor de recompra em Galeões.' };
        }
        const total = unitPrice * qty;
        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'hsell', charId);

        return withCharLock(charId, async () => {
            const existing = await readOpIntent(idempotencyKey);
            const replay = replayExistingOp(existing, charId, 'shop_sell');
            if (replay) return replay;

            const house = await readHouse(houseId);
            if (!isOwner(house, charId)) {
                return { ok: false, code: 'forbidden', message: 'Apenas o proprietário pode vender móveis desta residência.' };
            }

            await createOpIntent({
                idempotencyKey,
                characterId: charId,
                houseId,
                opType: 'shop_sell',
                status: 'pending',
                payload: { step: 'init', houseId, itemId: item.id || itemId, quantity: qty, total },
            });

            // Fase 1: Remove do estoque doméstico
            if (typeof repository.removeHouseInventoryItem !== 'function') {
                await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: 'repo_missing_remove' });
                return { ok: false, code: 'repo_missing_remove', message: 'Remoção de estoque doméstico indisponível.' };
            }

            let removedRes = null;
            try {
                removedRes = await Promise.resolve(repository.removeHouseInventoryItem({
                    houseId,
                    characterId: charId,
                    itemId: item.id || itemId,
                    quantity: qty,
                }));
                if (!removedRes || removedRes.ok === false) {
                    const code = removedRes?.code || 'insufficient_stock';
                    const message = removedRes?.message || 'Você não possui quantidade suficiente deste móvel no armazém.';
                    await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: code, payload: { message } });
                    return { ok: false, code, message };
                }
            } catch (err) {
                const code = err?.code || 'insufficient_stock';
                const message = err?.message || 'Não foi possível retirar o móvel do armazém.';
                await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: code, payload: { message } });
                return { ok: false, code, message };
            }

            // Fase 2: Crédito em Galeões com rollback garantido
            const cred = await creditGalleons(player, total, {
                reason: `Venda Hogsmeade: ${item.label || item.id} x${qty}`,
                reference: idempotencyKey,
                direction: 'sell',
                shop: { id: SHOP_ID, label: SHOP_LABEL },
                offer: { id: item.id || itemId },
            });
            if (!cred.ok) {
                await Promise.resolve(repository.addHouseInventoryItem({
                    houseId,
                    characterId: charId,
                    ownerCharacterId: charId,
                    itemId: item.id || itemId,
                    quantity: qty,
                    origin: item.origin || 'shop',
                })).catch((err) => logger?.error?.(`[viccs-housing] Rollback de venda falhou: ${err?.message || err}`));

                await updateOpStatus(idempotencyKey, {
                    status: 'rolled_back',
                    errorCode: cred.code,
                    payload: { step: 'credit_failed', refunded: true, message: cred.message },
                });
                return { ok: false, code: cred.code, refunded: true, message: 'Falha ao pagar em Galeões; móvel devolvido ao armazém.' };
            }

            const committedPayload = {
                houseId,
                itemId: item.id || itemId,
                label: item.label || item.name || itemId,
                quantity: qty,
                currency: 'galleons',
                unitPrice,
                total,
                idempotencyKey,
            };
            await updateOpStatus(idempotencyKey, { status: 'committed', errorCode: null, payload: committedPayload });
            await recordAudit('housing.shop_sell', charId, player, `Venda Hogsmeade ${item.id || itemId}`, committedPayload);

            const [balanceGalleons, balanceCrystals, houseInventory] = await Promise.all([
                getPlayerGalleonsBalance(player),
                getPlayerCrystalsBalance(player),
                listHouseInventory(houseId),
            ]);

            return {
                ok: true,
                idempotent: false,
                opType: 'shop_sell',
                ...committedPayload,
                balanceGalleons,
                balanceCrystals,
                houseInventory,
            };
        });
    }

    // ─── Aluguel / Compra / Upgrade de Tier (exclusivo Galeões) ───
    async function purchaseOrRentTier(player, params = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) return { ok: false, code: 'no_character', message: 'Personagem inválido.' };

        const rawHouseId = params.houseId !== null && params.houseId !== undefined ? String(params.houseId).trim() : '';
        let houseId = (rawHouseId && rawHouseId !== '0' && rawHouseId !== 'null') ? rawHouseId : '';
        const mode = String(params.mode || 'rent').trim().toLowerCase();
        const currency = normalizeCurrency(params.currency || 'galleons');

        if (currency === 'crystals') {
            return {
                ok: false,
                code: 'crystals_forbidden',
                message: 'Residências, aluguéis e upgrades de tier são exclusivos em Galeões.',
            };
        }
        if (currency !== 'galleons') {
            return { ok: false, code: 'invalid_currency', message: 'Moeda inválida. Utilize Galeões.' };
        }
        if (mode !== 'rent' && mode !== 'buy') {
            return { ok: false, code: 'invalid_mode', message: "Modo inválido. Utilize 'rent' ou 'buy'." };
        }

        const targetTier = resolveTierPolicy(params.tierId);
        if (!targetTier) return { ok: false, code: 'tier_not_found', message: 'Tier de residência não encontrado.' };

        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, `htier_${mode}`, charId);

        return withCharLock(charId, async () => {
            const existing = await readOpIntent(idempotencyKey);
            const replay = replayExistingOp(existing, charId, `tier_${mode}`);
            if (replay) return replay;

            let house = houseId ? await readHouse(houseId) : null;
            if (!house && !houseId && typeof repository.getHouseByOwner === 'function') {
                house = await Promise.resolve(repository.getHouseByOwner(charId));
                if (house?.id) houseId = String(house.id);
            }
            if (houseId && !house) {
                return { ok: false, code: 'house_not_found', message: 'Residência não encontrada.' };
            }
            if (house && !isOwner(house, charId)) {
                return { ok: false, code: 'forbidden', message: 'Você não é o proprietário desta residência.' };
            }

            const currentTier = house ? resolveTierPolicy(house.tierId || house.tier || 'starter') : null;
            const currentOwned = Boolean(house && (house.mode === 'buy' || house.ownershipType === 'owned'));

            if (currentTier && targetTier.order < currentTier.order) {
                return { ok: false, code: 'downgrade_forbidden', message: 'Não é permitido fazer downgrade de tier da residência.' };
            }
            if (currentTier && mode === 'buy' && currentOwned && targetTier.order === currentTier.order) {
                return { ok: false, code: 'already_owned', message: 'Você já é proprietário deste tier de residência.' };
            }
            if (currentTier && mode === 'rent' && currentOwned && targetTier.order === currentTier.order) {
                return { ok: false, code: 'already_owned', message: 'Esta residência já é sua; não há aluguel a renovar.' };
            }

            let total = 0;
            if (mode === 'rent') {
                total = targetTier.rentPrice;
            } else if (currentTier && currentOwned && targetTier.order > currentTier.order) {
                total = Math.max(0, targetTier.buyPrice - currentTier.buyPrice);
            } else {
                total = targetTier.buyPrice;
            }

            if (total <= 0) {
                return { ok: false, code: 'invalid_tier_price', message: 'Preço de tier inválido.' };
            }

            await createOpIntent({
                idempotencyKey,
                characterId: charId,
                houseId: houseId || 0,
                opType: `tier_${mode}`,
                status: 'pending',
                payload: { step: 'init', houseId: houseId || null, tierId: targetTier.id, mode, total },
            });

            // Fase 1: Débito em Galeões
            const deb = await debitGalleons(player, total, {
                reason: mode === 'rent'
                    ? `Aluguel/Renovação residência ${targetTier.label}`
                    : `Aquisição/Upgrade residência ${targetTier.label}`,
                reference: idempotencyKey,
                direction: 'buy',
                shop: { id: SHOP_ID, label: SHOP_LABEL },
                offer: { id: `tier:${targetTier.id}:${mode}` },
            });
            if (!deb.ok) {
                await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: deb.code, payload: { message: deb.message } });
                return { ok: false, code: deb.code, message: deb.message };
            }

            const nowMs = nowFn();
            const durationMs = targetTier.rentDurationDays * 86400000;
            const prevExpiry = parseTimestampMs(house?.rentExpiresAt);
            const rentBase = (mode === 'rent' && currentTier?.id === targetTier.id && prevExpiry > nowMs)
                ? prevExpiry
                : nowMs;
            const rentExpiresAt = mode === 'rent' ? rentBase + durationMs : null;
            const ownershipType = mode === 'rent' ? 'rented' : 'owned';

            // Fase 2: Cria primeira casa se necessário OU atualiza tier/aluguel com estorno garantido se falhar
            let savedHouse = house;
            try {
                if (!savedHouse) {
                    const createData = {
                        ownerCharacterId: charId,
                        ownerHouse: String(player?.house || player?.hogwartsHouse || '').trim().toLowerCase(),
                        tierId: targetTier.id,
                        mode,
                        rentExpiresAt: rentExpiresAt ? new Date(rentExpiresAt) : null,
                        title: `${targetTier.label} de ${String(player?.characterName || player?.name || `Bruxo #${charId}`).trim().slice(0, 64)}`,
                        locked: false,
                        seasonKey: String(cfg.seasonKey || '2027-S1'),
                    };
                    if (typeof repository.ensureHouse === 'function') {
                        const ensured = await Promise.resolve(repository.ensureHouse(createData));
                        savedHouse = ensured?.house || ensured;
                    } else if (typeof repository.createHouse === 'function') {
                        savedHouse = await Promise.resolve(repository.createHouse(createData));
                    } else {
                        throw makeError('repo_missing_create', 'Não foi possível criar a primeira moradia.');
                    }
                    if (!savedHouse?.id) {
                        throw makeError('house_create_failed', 'Falha ao registrar a primeira moradia.');
                    }
                    houseId = String(savedHouse.id);
                } else if (typeof repository.updateHouseTier === 'function') {
                    const updRes = await Promise.resolve(repository.updateHouseTier({
                        houseId,
                        characterId: charId,
                        tierId: targetTier.id,
                        ownershipType,
                        rentExpiresAt,
                        maxStorageSlots: targetTier.maxStorageSlots,
                        lastPaymentGalleons: total,
                        paidAt: nowMs,
                    }));
                    if (updRes && updRes.ok === false) {
                        throw makeError(updRes.code || 'tier_update_failed', updRes.message || 'Falha ao atualizar residência.');
                    }
                    savedHouse = updRes?.house || await readHouse(houseId) || savedHouse;
                } else if (typeof repository.updateHouse === 'function') {
                    const updRes = await Promise.resolve(repository.updateHouse(houseId, {
                        tierId: targetTier.id,
                        mode,
                        rentExpiresAt: rentExpiresAt ? new Date(rentExpiresAt) : null,
                    }));
                    if (updRes && updRes.ok === false) {
                        throw makeError(updRes.code || 'tier_update_failed', updRes.message || 'Falha ao atualizar residência.');
                    }
                    savedHouse = updRes?.house || updRes || await readHouse(houseId) || savedHouse;
                }
            } catch (err) {
                const rf = await creditGalleons(player, total, {
                    reason: `Estorno falha upgrade/aluguel ${targetTier.id}`,
                    reference: `${idempotencyKey}:rf`,
                    direction: 'buy',
                    shop: { id: SHOP_ID, label: SHOP_LABEL },
                });
                await updateOpStatus(idempotencyKey, {
                    status: rf.ok ? 'rolled_back' : 'needs_reconcile',
                    errorCode: err?.code || 'tier_update_failed',
                    payload: { refunded: rf.ok, message: err?.message || 'Falha ao atualizar residência.' },
                });
                return {
                    ok: false,
                    code: err?.code || 'tier_update_failed',
                    refunded: rf.ok,
                    message: rf.ok
                        ? 'Falha ao atualizar residência; Galeões estornados.'
                        : 'Falha ao atualizar residência; encaminhado para reconciliação.',
                };
            }

            const committedPayload = {
                houseId: savedHouse?.id ?? houseId,
                house: savedHouse || null,
                tierId: targetTier.id,
                tierLabel: targetTier.label,
                mode,
                currency: 'galleons',
                total,
                ownershipType,
                rentExpiresAt,
                maxStorageSlots: targetTier.maxStorageSlots,
                idempotencyKey,
            };
            await updateOpStatus(idempotencyKey, { status: 'committed', errorCode: null, payload: committedPayload });
            await recordAudit(`housing.tier_${mode}`, charId, player, `${mode} tier ${targetTier.id}`, committedPayload);

            const [balanceGalleons, balanceCrystals] = await Promise.all([
                getPlayerGalleonsBalance(player),
                getPlayerCrystalsBalance(player),
            ]);

            return {
                ok: true,
                idempotent: false,
                opType: `tier_${mode}`,
                ...committedPayload,
                balanceGalleons,
                balanceCrystals,
            };
        });
    }

    // ─── Baú Doméstico 2 Fases (padrão Gringottes com teto próprio) ───
    async function depositToHouseChest(player, params = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) return { ok: false, code: 'no_character', message: 'Personagem inválido.' };

        const houseId = String(params.houseId || '').trim();
        const itemKey = String(params.itemKey || params.key || params.itemId || '').trim();
        const qty = toPosInt(params.quantity ?? 1);
        if (!houseId) return { ok: false, code: 'invalid_house', message: 'Residência inválida.' };
        if (!itemKey) return { ok: false, code: 'invalid_item_key', message: 'Item inválido para depósito.' };
        if (qty <= 0) return { ok: false, code: 'invalid_quantity', message: 'Quantidade deve ser um inteiro positivo.' };

        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'hdep', charId);

        return withCharLock(charId, async () => {
            const existing = await readOpIntent(idempotencyKey);
            const replay = replayExistingOp(existing, charId, 'chest_deposit');
            if (replay) return replay;

            const house = await readHouse(houseId);
            if (!isOwner(house, charId)) {
                return { ok: false, code: 'forbidden', message: 'Você não tem permissão para depositar neste baú.' };
            }

            let itemObj = params.item && typeof params.item === 'object'
                ? params.item
                : {
                    key: itemKey,
                    itemId: params.itemId || itemKey,
                    name: params.name || params.itemId || itemKey,
                    category: params.category || params.metadata?.category || '',
                    soulbound: params.soulbound === true || params.metadata?.soulbound === true,
                    metadata: params.metadata && typeof params.metadata === 'object' ? params.metadata : {},
                };

            if (typeof inventoryBridge?.inspectItem === 'function') {
                const inspected = await Promise.resolve(inventoryBridge.inspectItem(player, itemKey)).catch(() => null);
                if (inspected && typeof inspected === 'object') itemObj = inspected;
            }

            const allowed = checkHouseChestItemAllowed(itemObj, cfg);
            if (!allowed.allowed) {
                return { ok: false, code: allowed.code, message: allowed.message };
            }

            const storage = await computeHouseStorageLimit(house, params.placedItems);
            const listChestFn = typeof repository.listStorageItems === 'function'
                ? repository.listStorageItems.bind(repository)
                : (typeof repository.listHouseChestItems === 'function' ? repository.listHouseChestItems.bind(repository) : null);
            const chestItems = listChestFn
                ? await Promise.resolve(listChestFn(houseId)).catch(() => [])
                : [];
            const alreadyInChest = Array.isArray(chestItems)
                && chestItems.some((c) => String(c?.itemKey || c?.key || '') === itemKey);
            const usedSlots = Array.isArray(chestItems) ? chestItems.length : 0;

            if (!alreadyInChest && usedSlots >= storage.totalSlots) {
                return {
                    ok: false,
                    code: 'chest_full',
                    usedSlots,
                    totalSlots: storage.totalSlots,
                    message: `Baú doméstico cheio (${usedSlots}/${storage.totalSlots} slots). Coloque mais baús ou faça upgrade de tier.`,
                };
            }

            await createOpIntent({
                idempotencyKey,
                characterId: charId,
                houseId,
                opType: 'chest_deposit',
                status: 'pending',
                payload: { step: 'init', houseId, itemKey, quantity: qty },
            });

            // Fase 1: Retira da mochila (quando bridge presente)
            if (typeof inventoryBridge?.removeItem === 'function') {
                const rem = await Promise.resolve(inventoryBridge.removeItem(player, itemKey, qty, itemObj));
                if (!rem || rem.ok === false) {
                    const code = rem?.code || 'bag_remove_failed';
                    const message = rem?.message || 'Não foi possível retirar o item da mochila.';
                    await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: code, payload: { message } });
                    return { ok: false, code, message };
                }
            }

            await updateOpStatus(idempotencyKey, {
                status: 'pending',
                payload: { step: 'removed_from_bag', houseId, itemKey, quantity: qty },
            });

            // Fase 2: Grava no baú doméstico com rollback garantido
            try {
                const addChestFn = typeof repository.upsertStorageItemAdd === 'function'
                    ? repository.upsertStorageItemAdd.bind(repository)
                    : (typeof repository.addHouseChestItem === 'function' ? repository.addHouseChestItem.bind(repository) : null);
                if (!addChestFn) {
                    throw makeError('chest_repo_unavailable', 'Repositório do baú doméstico indisponível.');
                }
                const addRes = await Promise.resolve(addChestFn({
                    houseId,
                    characterId: charId,
                    itemKey,
                    itemId: itemObj.itemId || params.itemId || itemKey,
                    source: itemObj.source || params.source || 'custom',
                    variation: itemObj.variation || params.variation || '',
                    quantity: qty,
                    metadata: itemObj.metadata || params.metadata || {},
                }));
                if (addRes && addRes.ok === false) {
                    throw makeError(addRes.code || 'chest_add_failed', addRes.message || 'Falha ao guardar item no baú doméstico.');
                }
            } catch (err) {
                let refunded = true;
                if (typeof inventoryBridge?.addItem === 'function') {
                    const rf = await Promise.resolve(inventoryBridge.addItem(player, itemKey, qty, itemObj)).catch(() => ({ ok: false }));
                    refunded = Boolean(rf?.ok);
                }
                await updateOpStatus(idempotencyKey, {
                    status: refunded ? 'rolled_back' : 'needs_reconcile',
                    errorCode: err?.code || 'chest_add_failed',
                    payload: { refunded, message: err?.message || 'Falha ao gravar no baú doméstico.' },
                });
                return {
                    ok: false,
                    code: err?.code || 'chest_add_failed',
                    refunded,
                    message: refunded
                        ? 'Falha ao guardar no baú; item devolvido à mochila.'
                        : 'Falha crítica ao guardar no baú; marcado para reconciliação.',
                };
            }

            const committedPayload = {
                houseId,
                itemKey,
                itemId: itemObj.itemId || params.itemId || itemKey,
                quantity: qty,
                usedSlots: alreadyInChest ? usedSlots : usedSlots + 1,
                totalSlots: storage.totalSlots,
                idempotencyKey,
            };
            await updateOpStatus(idempotencyKey, { status: 'committed', errorCode: null, payload: committedPayload });
            await recordAudit('housing.chest_deposit', charId, player, `Depósito baú ${itemKey} x${qty}`, committedPayload);

            return { ok: true, idempotent: false, opType: 'chest_deposit', ...committedPayload };
        });
    }

    async function withdrawFromHouseChest(player, params = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) return { ok: false, code: 'no_character', message: 'Personagem inválido.' };

        const houseId = String(params.houseId || '').trim();
        const itemKey = String(params.itemKey || params.key || params.itemId || '').trim();
        const qty = toPosInt(params.quantity ?? 1);
        if (!houseId) return { ok: false, code: 'invalid_house', message: 'Residência inválida.' };
        if (!itemKey) return { ok: false, code: 'invalid_item_key', message: 'Item inválido para saque.' };
        if (qty <= 0) return { ok: false, code: 'invalid_quantity', message: 'Quantidade deve ser um inteiro positivo.' };

        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'hwd', charId);

        return withCharLock(charId, async () => {
            const existing = await readOpIntent(idempotencyKey);
            const replay = replayExistingOp(existing, charId, 'chest_withdraw');
            if (replay) return replay;

            const house = await readHouse(houseId);
            if (!isOwner(house, charId)) {
                return { ok: false, code: 'forbidden', message: 'Você não tem permissão para retirar deste baú.' };
            }

            await createOpIntent({
                idempotencyKey,
                characterId: charId,
                houseId,
                opType: 'chest_withdraw',
                status: 'pending',
                payload: { step: 'init', houseId, itemKey, quantity: qty },
            });

            // Fase 1: Debita do baú doméstico
            let removed = null;
            try {
                const remChestFn = typeof repository.debitStorageItem === 'function'
                    ? repository.debitStorageItem.bind(repository)
                    : (typeof repository.removeHouseChestItem === 'function' ? repository.removeHouseChestItem.bind(repository) : null);
                if (!remChestFn) {
                    throw makeError('chest_repo_unavailable', 'Repositório do baú doméstico indisponível.');
                }
                removed = await Promise.resolve(remChestFn({
                    houseId,
                    characterId: charId,
                    itemKey,
                    quantity: qty,
                }));
                if (!removed || removed.ok === false) {
                    const code = removed?.code || 'chest_insufficient_stock';
                    const message = removed?.message || 'Item ou quantidade indisponível no baú doméstico.';
                    await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: code, payload: { message } });
                    return { ok: false, code, message };
                }
            } catch (err) {
                const code = err?.code || 'chest_remove_failed';
                await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: code, payload: { message: err?.message } });
                return { ok: false, code, message: err?.message || 'Falha ao retirar item do baú.' };
            }

            await updateOpStatus(idempotencyKey, {
                status: 'pending',
                payload: { step: 'debited_from_chest', houseId, itemKey, quantity: qty },
            });

            // Fase 2: Entrega na mochila com rollback garantido
            const itemMeta = removed.item || {};
            if (typeof inventoryBridge?.addItem === 'function') {
                const give = await Promise.resolve(inventoryBridge.addItem(player, itemKey, qty, itemMeta)).catch(() => ({ ok: false, code: 'bag_full' }));
                if (!give || give.ok === false) {
                    const addChestFn = typeof repository.upsertStorageItemAdd === 'function'
                        ? repository.upsertStorageItemAdd.bind(repository)
                        : (typeof repository.addHouseChestItem === 'function' ? repository.addHouseChestItem.bind(repository) : null);
                    if (addChestFn) {
                        await Promise.resolve(addChestFn({
                            houseId,
                            characterId: charId,
                            itemKey,
                            itemId: itemMeta.itemId || itemKey,
                            source: itemMeta.source || 'custom',
                            variation: itemMeta.variation || '',
                            quantity: qty,
                            metadata: itemMeta.metadata || {},
                        })).catch((err) => logger?.error?.(`[viccs-housing] Rollback de saque do baú falhou: ${err?.message || err}`));
                    }

                    const code = give?.code || 'bag_add_failed';
                    await updateOpStatus(idempotencyKey, {
                        status: 'rolled_back',
                        errorCode: code,
                        payload: { refunded: true, message: give?.message || 'Mochila cheia; item devolvido ao baú.' },
                    });
                    return { ok: false, code, refunded: true, message: 'Não foi possível entregar na mochila; item devolvido ao baú.' };
                }
            }

            const committedPayload = { houseId, itemKey, quantity: qty, idempotencyKey };
            await updateOpStatus(idempotencyKey, { status: 'committed', errorCode: null, payload: committedPayload });
            await recordAudit('housing.chest_withdraw', charId, player, `Saque baú ${itemKey} x${qty}`, committedPayload);

            return { ok: true, idempotent: false, opType: 'chest_withdraw', ...committedPayload };
        });
    }

    // ─── Hook Life Skill Marcenaria (4 móveis ls_*) ───
    function isLifeskillsReady() {
        return Boolean(
            lifeskillsApi
            && (
                typeof lifeskillsApi.consumeCraftedFurniture === 'function'
                || typeof lifeskillsApi.claimFurniture === 'function'
            ),
        );
    }

    function listCarpentryHooks() {
        const ready = isLifeskillsReady();
        return carpentryDefs.map((def) => ({
            itemId: def.id,
            id: def.id,
            label: def.label,
            description: def.description,
            tier: def.tier,
            rarity: def.rarity,
            icon: def.icon,
            housingCatalogId: def.housingCatalogId,
            housingPropModel: def.housingPropModel,
            recipeId: def.recipeId,
            inputs: def.inputs.map((i) => ({ ...i })),
            requiredLevel: def.requiredLevel,
            requiresSpecialization: def.requiresSpecialization,
            sellPrice: def.sellPrice,
            priceGalleons: def.buyPrice,
            origin: 'crafting',
            currency: 'galleons',
            functionalTag: 'decor',
            advantageValue: 0,
            integrationAvailable: ready,
            status: ready ? 'ready' : 'coming_soon',
            statusLabel: ready ? 'Pronto na Oficina' : 'Em breve / Craft na oficina',
        }));
    }

    async function importCraftedFurniture(player, params = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) return { ok: false, code: 'no_character', message: 'Personagem inválido.' };

        const houseId = String(params.houseId || '').trim();
        const itemId = String(params.itemId || '').trim();
        const qty = toPosInt(params.quantity ?? 1);
        if (!houseId) return { ok: false, code: 'invalid_house', message: 'Residência inválida.' };
        if (qty <= 0) return { ok: false, code: 'invalid_quantity', message: 'Quantidade inválida.' };

        const def = carpentryMap.get(itemId);
        if (!def) {
            return { ok: false, code: 'unknown_carpentry_item', message: 'Móvel não pertence ao hook de Marcenaria (ls_*).' };
        }

        if (!isLifeskillsReady()) {
            return {
                ok: false,
                code: 'lifeskills_unavailable',
                status: 'coming_soon',
                itemId,
                message: 'Em breve / Craft na oficina: a integração direta com viccs-lifeskills ainda não está ativa.',
            };
        }

        const idempotencyKey = sanitizeIdempotencyKey(params.idempotencyKey, 'hcarp', charId);

        return withCharLock(charId, async () => {
            const existing = await readOpIntent(idempotencyKey);
            const replay = replayExistingOp(existing, charId, 'carpentry_import');
            if (replay) return replay;

            const house = await readHouse(houseId);
            if (!isOwner(house, charId)) {
                return { ok: false, code: 'forbidden', message: 'Você não é o proprietário desta residência.' };
            }

            await createOpIntent({
                idempotencyKey,
                characterId: charId,
                houseId,
                opType: 'carpentry_import',
                status: 'pending',
                payload: { step: 'init', houseId, itemId, quantity: qty },
            });

            const consumeFn = lifeskillsApi.consumeCraftedFurniture || lifeskillsApi.claimFurniture;
            const consumeRes = await Promise.resolve(consumeFn.call(lifeskillsApi, player, { itemId, quantity: qty, idempotencyKey }));
            if (!consumeRes || consumeRes.ok !== true) {
                const code = consumeRes?.code || 'carpentry_consume_failed';
                const message = consumeRes?.message || 'Você não possui esta peça fabricada na oficina de Marcenaria.';
                await updateOpStatus(idempotencyKey, { status: 'rolled_back', errorCode: code, payload: { message } });
                return { ok: false, code, message };
            }

            try {
                const addRes = await Promise.resolve(repository.addHouseInventoryItem({
                    houseId,
                    characterId: charId,
                    ownerCharacterId: charId,
                    itemId: def.id,
                    quantity: qty,
                    origin: 'crafting',
                    currency: 'galleons',
                    metadata: {
                        label: def.label,
                        housingCatalogId: def.housingCatalogId,
                        housingPropModel: def.housingPropModel,
                        recipeId: def.recipeId,
                        tier: def.tier,
                        rarity: def.rarity,
                        importedAt: nowFn(),
                    },
                }));
                if (addRes && addRes.ok === false) {
                    throw makeError(addRes.code || 'inventory_credit_failed', addRes.message || 'Falha ao entregar peça no armazém.');
                }
            } catch (err) {
                let refunded = false;
                if (typeof lifeskillsApi.restoreCraftedFurniture === 'function') {
                    const rf = await Promise.resolve(lifeskillsApi.restoreCraftedFurniture(player, {
                        itemId,
                        quantity: qty,
                        idempotencyKey: `${idempotencyKey}:rf`,
                    })).catch(() => ({ ok: false }));
                    refunded = Boolean(rf?.ok);
                }
                await updateOpStatus(idempotencyKey, {
                    status: refunded ? 'rolled_back' : 'needs_reconcile',
                    errorCode: err?.code || 'inventory_credit_failed',
                    payload: { refunded, message: err?.message },
                });
                return {
                    ok: false,
                    code: err?.code || 'inventory_credit_failed',
                    refunded,
                    message: refunded
                        ? 'Falha ao entregar peça no armazém; móvel devolvido à oficina.'
                        : 'Falha ao entregar peça no armazém; marcado para reconciliação.',
                };
            }

            const committedPayload = {
                houseId,
                itemId: def.id,
                label: def.label,
                quantity: qty,
                origin: 'crafting',
                housingCatalogId: def.housingCatalogId,
                idempotencyKey,
            };
            await updateOpStatus(idempotencyKey, { status: 'committed', errorCode: null, payload: committedPayload });
            await recordAudit('housing.carpentry_import', charId, player, `Import Marcenaria ${def.id}`, committedPayload);

            return { ok: true, idempotent: false, opType: 'carpentry_import', ...committedPayload };
        });
    }

    async function getPlayerGalleonsBalance(player) {
        if (!player || !currencyProvider || typeof currencyProvider.balance !== 'function') return 0;
        try {
            const val = await Promise.resolve(currencyProvider.balance(player));
            return Math.max(0, Math.trunc(Number(val) || 0));
        } catch (_) {
            return 0;
        }
    }

    async function getPlayerCrystalsBalance(player) {
        if (!player || !crystalsApi) return 0;
        try {
            if (typeof crystalsApi.getPlayerWallet === 'function') {
                const res = await Promise.resolve(crystalsApi.getPlayerWallet(player));
                const raw = res?.wallet?.balance
                    ?? res?.wallet?.crystal_balance
                    ?? res?.wallet?.availableBalance
                    ?? res?.wallet?.available
                    ?? res?.balance
                    ?? 0;
                return Math.max(0, Math.trunc(Number(raw) || 0));
            }
            if (Number.isFinite(Number(crystalsApi.balance))) {
                return Math.max(0, Math.trunc(Number(crystalsApi.balance) || 0));
            }
        } catch (_) {
            // Best-effort
        }
        return 0;
    }

    function enrichInventoryRow(row) {
        if (!row || typeof row !== 'object') return null;
        const itemId = String(row.itemId || row.item_id || row.id || '').trim();
        if (!itemId) return null;
        const def = lookupCatalogItem(itemId) || carpentryMap.get(itemId) || null;
        const origin = String(def?.origin || row.origin || (carpentryMap.has(itemId) ? 'crafting' : 'shop')).toLowerCase();
        const isCosmetic = origin === 'cosmetic';
        const sellBackPrice = isCosmetic ? 0 : (def ? getSellBackPrice(def) : 0);
        return {
            ...row,
            id: itemId,
            itemId,
            quantity: Math.max(0, Math.trunc(Number(row.quantity) || 0)),
            label: String(def?.label || def?.name || row.label || itemId),
            description: String(def?.description || row.description || ''),
            icon: String(def?.icon || row.icon || ''),
            origin,
            rarity: String(def?.rarity || row.rarity || 'common'),
            functionalTag: String(def?.functionalTag || row.functionalTag || 'decor'),
            advantageLabel: String(def?.advantageLabel || row.advantageLabel || ''),
            priceGalleons: toNonNegInt(def?.priceGalleons ?? def?.buyPrice ?? row.priceGalleons, 0),
            priceCrystals: toNonNegInt(def?.priceCrystals ?? row.priceCrystals, 0),
            sellBackPrice,
        };
    }

    async function enrichHouseInventory(rows) {
        if (!Array.isArray(rows)) return [];
        return rows.map(enrichInventoryRow).filter(Boolean);
    }

    async function listHouseInventory(houseId) {
        if (!houseId || !repository || typeof repository.listHouseInventory !== 'function') return [];
        try {
            const rows = await Promise.resolve(repository.listHouseInventory(houseId));
            return Array.isArray(rows) ? rows.map(enrichInventoryRow).filter(Boolean) : [];
        } catch (_) {
            return [];
        }
    }

    return Object.freeze({
        assertHousingCurrencyPolicy,
        assertSellBackAllowed,
        checkHouseChestItemAllowed: (item) => checkHouseChestItemAllowed(item, cfg),
        computeHouseStorageLimit,
        resolveTierPolicy,
        getSellBackPrice,
        getPlayerGalleonsBalance,
        getPlayerCrystalsBalance,
        enrichHouseInventory,
        listHouseInventory,
        buyShopItem,
        sellBackItem,
        purchaseOrRentTier,
        depositToHouseChest,
        withdrawFromHouseChest,
        listCarpentryHooks,
        importCraftedFurniture,
    });
}

module.exports = {
    SHOP_ID,
    SHOP_LABEL,
    CARPENTRY_FURNITURE_IDS,
    DEFAULT_TIER_POLICIES,
    DEFAULT_ECONOMY_CONFIG,
    assertHousingCurrencyPolicy,
    assertSellBackAllowed,
    checkHouseChestItemAllowed,
    loadCarpentryFurnitureDefinitions,
    createHousingEconomy,
};
