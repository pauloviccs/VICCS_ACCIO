// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Recipes, Moonstone & Anti-P2W Guards
// Arquivo: server/resources/viccs-housing/server/sanctuaryRecipes.js
// Regras:
//  - Starter locks básicos liberados no login.
//  - Receitas funcionais / Moonstone / alas / viveiros: APENAS Galeões
//    ou progressão de ofício (Marcenaria/aulas). Cristais são bloqueados.
//  - Cliente reaplica locks via Doors.setLock(lockId, locked) a cada
//    login via evento viccs:housing:syncRecipeLocks (não persiste no cliente).
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

const SYNC_LOCKS_EVENT = 'viccs:housing:syncRecipeLocks';
const DEFAULT_RECIPES_PATH = path.resolve(__dirname, '..', 'config', 'recipes.default.json');

const DEFAULT_MOONSTONE = Object.freeze({
    itemId: 'moonstone',
    altIds: Object.freeze(['ls_moonstone_ore', 'native:moonstone']),
    maxStack: 999,
    priceGalleons: 15,
    dailyCap: 200,
    crystalsAllowed: false,
});

const CRYSTALS_CURRENCIES = new Set(['crystals', 'crystal', 'cristal', 'cristais']);
const GALLEONS_CURRENCIES = new Set(['galleons', 'galleon', 'galeao', 'galeão', 'galeoes', 'galeões']);
const PROTECTED_PROGRESSION_RE = /(moonstone|ls_moonstone_ore|recipe|receita|transfiguration_|carpentry|marcenaria|functional|funcional|wing|ala|sanctuary_wing|vivarium|viveiro|biome|habitat|expansion|expans[aã]o|upgrade|bench|bancada|cauldron|caldeir[aã]o|planter|cultivo|station|esta[cç][aã]o)/i;
const CONVERSION_RE = /(crystal.*to.*galleon|crista[il].*para.*gale[aã]o|galleon.*conversion|convers[aã]o.*gale[aã]o)/i;

function makeError(code, message, extra = {}) {
    const err = new Error(message || code);
    err.code = code;
    Object.assign(err, extra);
    return err;
}

function normalizeCurrency(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return '';
    if (CRYSTALS_CURRENCIES.has(clean)) return 'crystals';
    if (GALLEONS_CURRENCIES.has(clean)) return 'galleons';
    return clean;
}

function resolveCharacterId(playerOrId) {
    if (typeof playerOrId === 'number' || typeof playerOrId === 'string') {
        const n = Math.trunc(Number(playerOrId));
        return Number.isSafeInteger(n) && n > 0 ? n : 0;
    }
    if (!playerOrId || typeof playerOrId !== 'object') return 0;
    const candidates = [
        playerOrId.characterId,
        playerOrId.charId,
        playerOrId.activeCharacter?.id,
        playerOrId.character?.id,
        playerOrId.id,
    ];
    for (const c of candidates) {
        const n = Math.trunc(Number(c));
        if (Number.isSafeInteger(n) && n > 0) return n;
    }
    return 0;
}

function dayKeyFromMs(tsMs) {
    const d = new Date(Number.isFinite(tsMs) ? tsMs : Date.now());
    return d.toISOString().slice(0, 10);
}

function uniqueStrings(list) {
    const out = [];
    const seen = new Set();
    for (const entry of Array.isArray(list) ? list : []) {
        const clean = String(entry || '').trim();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
    }
    return out;
}

function loadDefaultRecipesConfig(filePath = DEFAULT_RECIPES_PATH) {
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
}

function normalizeConfig(rawConfig) {
    const base = rawConfig && typeof rawConfig === 'object'
        ? rawConfig
        : loadDefaultRecipesConfig();

    const moon = {
        ...DEFAULT_MOONSTONE,
        ...(base.moonstone && typeof base.moonstone === 'object' ? base.moonstone : {}),
    };
    moon.altIds = uniqueStrings(moon.altIds || DEFAULT_MOONSTONE.altIds);
    moon.maxStack = Math.max(1, Math.min(999, Math.trunc(Number(moon.maxStack) || 999)));
    moon.priceGalleons = Math.max(1, Math.trunc(Number(moon.priceGalleons) || 15));
    moon.dailyCap = Math.max(1, Math.trunc(Number(moon.dailyCap) || 200));
    moon.crystalsAllowed = false;

    const shopUnlocks = Array.isArray(base.shopUnlocks)
        ? base.shopUnlocks.map((entry) => ({
            ...entry,
            id: String(entry.id || entry.lockId || '').trim(),
            lockId: String(entry.lockId || '').trim(),
            currency: 'galleons',
            crystalsAllowed: false,
            priceGalleons: Math.max(1, Math.trunc(Number(entry.priceGalleons) || 0)),
        })).filter((entry) => entry.id && entry.lockId)
        : [];

    const carpentryUnlocks = {};
    if (base.carpentryUnlocks && typeof base.carpentryUnlocks === 'object') {
        for (const [key, entry] of Object.entries(base.carpentryUnlocks)) {
            if (!entry || typeof entry !== 'object') continue;
            const recipeId = String(entry.recipeId || key).trim();
            const lockId = String(entry.lockId || '').trim();
            if (!recipeId || !lockId) continue;
            carpentryUnlocks[recipeId] = {
                ...entry,
                recipeId,
                itemId: String(entry.itemId || '').trim(),
                lockId,
                crystalsAllowed: false,
            };
        }
    }

    return {
        allowCrystalToGalleonConversion: false,
        starterLocks: uniqueStrings(base.starterLocks || []),
        shopUnlocks,
        carpentryUnlocks,
        moonstone: moon,
    };
}

/**
 * Bloqueia qualquer tentativa de usar Cristais para progressão funcional
 * (receitas funcionais, Moonstone, alas, viveiros) ou conversão em Galeões.
 *
 * Fail-closed: lança Error com `.code` caso violado; retorna `{ ok: true, allowCrystalToGalleonConversion: false }`.
 */
function guardNoCrystalProgression(item) {
    if (item === null || item === undefined) {
        return { ok: true, allowCrystalToGalleonConversion: false };
    }

    if (typeof item === 'string') {
        const text = item.trim();
        if (CONVERSION_RE.test(text)) {
            throw makeError(
                'crystal_conversion_forbidden',
                'Conversão de Cristais para Galeões é proibida (allowCrystalToGalleonConversion: false).',
                { allowCrystalToGalleonConversion: false },
            );
        }
        if (/crista[il]|crystal/i.test(text) && PROTECTED_PROGRESSION_RE.test(text)) {
            throw makeError(
                'crystals_forbidden_progression',
                'Cristais não podem ser usados em receitas funcionais, Moonstone, alas ou viveiros.',
                { allowCrystalToGalleonConversion: false },
            );
        }
        return { ok: true, allowCrystalToGalleonConversion: false };
    }

    if (typeof item !== 'object') {
        return { ok: true, allowCrystalToGalleonConversion: false };
    }

    if (item.allowCrystalToGalleonConversion === true) {
        throw makeError(
            'crystal_conversion_forbidden',
            'Conversão de Cristais para Galeões é proibida (allowCrystalToGalleonConversion: false).',
            { allowCrystalToGalleonConversion: false },
        );
    }

    const currency = normalizeCurrency(
        item.currency ?? item.paymentCurrency ?? item.costCurrency ?? '',
    );
    const hasCrystalPrice = Number(item.priceCrystals ?? item.crystalPrice ?? 0) > 0;
    const usesCrystals = currency === 'crystals' || hasCrystalPrice;

    const tagBlob = [
        item.id,
        item.itemId,
        item.lockId,
        item.recipeId,
        item.type,
        item.kind,
        item.category,
        item.origin,
        item.functionalTag,
        item.label,
        item.name,
        item.reason,
    ].filter(Boolean).join(' ');

    if (CONVERSION_RE.test(tagBlob)) {
        throw makeError(
            'crystal_conversion_forbidden',
            'Conversão de Cristais para Galeões é proibida (allowCrystalToGalleonConversion: false).',
            { allowCrystalToGalleonConversion: false },
        );
    }

    const explicitlyDisallowed = item.crystalsAllowed === false;
    const isCosmeticOnly = String(item.origin || '').trim().toLowerCase() === 'cosmetic'
        && String(item.functionalTag || '').trim().toLowerCase() === 'decor'
        && Number(item.advantageValue ?? 0) === 0
        && !PROTECTED_PROGRESSION_RE.test(tagBlob);

    if (usesCrystals && (explicitlyDisallowed || PROTECTED_PROGRESSION_RE.test(tagBlob) || !isCosmeticOnly)) {
        throw makeError(
            'crystals_forbidden_progression',
            'Cristais não podem ser usados para comprar receitas funcionais, Moonstone, alas ou viveiros. Utilize Galeões ou ofício.',
            { allowCrystalToGalleonConversion: false },
        );
    }

    return { ok: true, allowCrystalToGalleonConversion: false };
}

function createSanctuaryRecipes({
    config = null,
    repository = null,
    economy = null,
    logger = null,
    nowFn = () => Date.now(),
} = {}) {
    const cfg = normalizeConfig(config);

    // Armazenamento em memória usado quando o repositório não implementa persistência dedicada de locks/moonstone.
    const memoryUnlockedByChar = new Map(); // charId -> Set<lockId>
    const memoryMoonstoneDaily = new Map(); // `${charId}:${YYYY-MM-DD}` -> count

    const shopUnlockById = new Map();
    const shopUnlockByLockId = new Map();
    for (const entry of cfg.shopUnlocks) {
        shopUnlockById.set(entry.id, entry);
        shopUnlockByLockId.set(entry.lockId, entry);
    }

    const carpentryByRecipeId = new Map();
    const carpentryByItemId = new Map();
    for (const entry of Object.values(cfg.carpentryUnlocks)) {
        carpentryByRecipeId.set(entry.recipeId, entry);
        if (entry.itemId) carpentryByItemId.set(entry.itemId, entry);
    }

    function getAllKnownLockIds() {
        const all = [
            ...cfg.starterLocks,
            ...cfg.shopUnlocks.map((s) => s.lockId),
            ...Object.values(cfg.carpentryUnlocks).map((c) => c.lockId),
        ];
        return uniqueStrings(all);
    }

    function getMemorySet(charId) {
        if (!memoryUnlockedByChar.has(charId)) {
            memoryUnlockedByChar.set(charId, new Set());
        }
        return memoryUnlockedByChar.get(charId);
    }

    async function readPersistedLocks(charId) {
        if (!charId) return [];
        try {
            if (typeof repository?.getUnlockedRecipeLocks === 'function') {
                return uniqueStrings(await Promise.resolve(repository.getUnlockedRecipeLocks(charId)));
            }
            if (typeof repository?.listRecipeLocks === 'function') {
                return uniqueStrings(await Promise.resolve(repository.listRecipeLocks(charId)));
            }
        } catch (err) {
            logger?.warn?.(`[viccs-housing][recipes] Falha ao ler locks do personagem ${charId}: ${err?.message || err}`);
        }
        return Array.from(getMemorySet(charId));
    }

    async function saveUnlockedLock(charId, lockId, source = 'unknown') {
        const cleanLock = String(lockId || '').trim();
        if (!charId || !cleanLock) return false;
        getMemorySet(charId).add(cleanLock);
        try {
            if (typeof repository?.addUnlockedRecipeLock === 'function') {
                await Promise.resolve(repository.addUnlockedRecipeLock(charId, cleanLock, source));
            } else if (typeof repository?.unlockRecipeLock === 'function') {
                await Promise.resolve(repository.unlockRecipeLock({ characterId: charId, lockId: cleanLock, source }));
            }
        } catch (err) {
            logger?.warn?.(`[viccs-housing][recipes] Falha ao persistir lock ${cleanLock} para ${charId}: ${err?.message || err}`);
            return false;
        }
        return true;
    }

    async function readMoonstoneDailyCount(charId, dayKey) {
        const memKey = `${charId}:${dayKey}`;
        try {
            if (typeof repository?.getMoonstoneDailyPurchased === 'function') {
                const n = Number(await Promise.resolve(repository.getMoonstoneDailyPurchased(charId, dayKey)));
                if (Number.isFinite(n) && n >= 0) return Math.trunc(n);
            }
        } catch (err) {
            logger?.warn?.(`[viccs-housing][recipes] Falha ao ler dailyCap de Moonstone: ${err?.message || err}`);
        }
        return memoryMoonstoneDaily.get(memKey) || 0;
    }

    async function writeMoonstoneDailyCount(charId, dayKey, nextCount) {
        const memKey = `${charId}:${dayKey}`;
        memoryMoonstoneDaily.set(memKey, nextCount);
        try {
            if (typeof repository?.setMoonstoneDailyPurchased === 'function') {
                await Promise.resolve(repository.setMoonstoneDailyPurchased(charId, dayKey, nextCount));
            }
        } catch (err) {
            logger?.warn?.(`[viccs-housing][recipes] Falha ao gravar dailyCap de Moonstone: ${err?.message || err}`);
        }
    }

    /**
     * Une starterLocks + locks desbloqueados do personagem (loja/aulas/Marcenaria) + extraLocks.
     */
    async function getPlayerUnlockedLocks(characterId, extraLocks = []) {
        const charId = resolveCharacterId(characterId);
        const persisted = charId ? await readPersistedLocks(charId) : [];
        const extras = Array.isArray(extraLocks)
            ? extraLocks
            : (extraLocks instanceof Set ? Array.from(extraLocks) : []);
        return uniqueStrings([
            ...cfg.starterLocks,
            ...persisted,
            ...extras,
        ]);
    }

    /**
     * Monta e emite `viccs:housing:syncRecipeLocks` para o cliente reaplicar via
     * Doors.setLock(lockId, true/false) a cada login (não persiste no cliente!).
     */
    async function syncPlayerLocks(player, unlockedLocks = null) {
        const charId = resolveCharacterId(player);
        const resolvedUnlocked = Array.isArray(unlockedLocks) || unlockedLocks instanceof Set
            ? uniqueStrings([...cfg.starterLocks, ...(unlockedLocks instanceof Set ? Array.from(unlockedLocks) : unlockedLocks)])
            : await getPlayerUnlockedLocks(charId);

        const unlockedSet = new Set(resolvedUnlocked);
        const knownLocks = uniqueStrings([...getAllKnownLockIds(), ...resolvedUnlocked]);
        const locks = {};
        const lockedLocks = [];

        for (const lockId of knownLocks) {
            const isUnlocked = unlockedSet.has(lockId);
            // Doors.setLock(lockId, locked): false = liberado, true = bloqueado.
            locks[lockId] = !isUnlocked;
            if (!isUnlocked) lockedLocks.push(lockId);
        }

        const payload = {
            characterId: charId || null,
            locks,
            unlockedLocks: resolvedUnlocked,
            lockedLocks,
            persistent: false,
            syncedAt: nowFn(),
        };

        let emitted = false;
        if (player && typeof player.emit === 'function') {
            player.emit(SYNC_LOCKS_EVENT, JSON.stringify(payload));
            emitted = true;
        }

        return {
            ok: true,
            event: SYNC_LOCKS_EVENT,
            emitted,
            ...payload,
        };
    }

    /**
     * Desbloqueia uma receita vendável no `housing_shop` (exclusivamente Galeões).
     */
    async function unlockShopRecipe({
        player,
        recipeId,
        currency = 'galleons',
        balanceGalleons = undefined,
        debitGalleons = null,
        sync = true,
    } = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) {
            return { ok: false, code: 'no_character', message: 'Personagem inválido.' };
        }

        const key = String(recipeId || '').trim();
        const entry = shopUnlockById.get(key) || shopUnlockByLockId.get(key);
        if (!entry) {
            return { ok: false, code: 'recipe_not_found', message: 'Receita não encontrada na loja.' };
        }

        try {
            guardNoCrystalProgression({
                ...entry,
                type: 'recipe',
                currency,
                crystalsAllowed: false,
            });
        } catch (err) {
            return { ok: false, code: err.code || 'crystals_forbidden_progression', message: err.message };
        }

        const currentLocks = await getPlayerUnlockedLocks(charId);
        if (currentLocks.includes(entry.lockId)) {
            return {
                ok: true,
                alreadyUnlocked: true,
                recipeId: entry.id,
                lockId: entry.lockId,
                unlockedLocks: currentLocks,
            };
        }

        const cost = entry.priceGalleons;
        if (typeof balanceGalleons === 'number' && balanceGalleons < cost) {
            return {
                ok: false,
                code: 'insufficient_galleons',
                message: `Saldo insuficiente. Necessário ${cost} Galeões.`,
            };
        }

        const debitFn = typeof debitGalleons === 'function'
            ? debitGalleons
            : (typeof economy?.debitGalleons === 'function' ? economy.debitGalleons.bind(economy) : null);

        if (debitFn) {
            const deb = await Promise.resolve(debitFn(player, cost, {
                reason: `Desbloqueio receita Housing: ${entry.label}`,
                recipeId: entry.id,
                lockId: entry.lockId,
                currency: 'galleons',
            }));
            if (deb === false || deb?.ok === false) {
                return {
                    ok: false,
                    code: deb?.code || 'insufficient_galleons',
                    message: deb?.message || 'Não foi possível debitar Galeões.',
                };
            }
        }

        await saveUnlockedLock(charId, entry.lockId, `shop:${entry.id}`);
        const updatedLocks = await getPlayerUnlockedLocks(charId);
        if (sync && player?.emit) {
            await syncPlayerLocks(player, updatedLocks);
        }

        return {
            ok: true,
            recipeId: entry.id,
            lockId: entry.lockId,
            costGalleons: cost,
            currency: 'galleons',
            unlockedLocks: updatedLocks,
        };
    }

    /**
     * Desbloqueia o lock de conjuração associado a uma receita ou móvel de Marcenaria.
     */
    async function unlockCarpentryRecipe({
        player = null,
        characterId = null,
        recipeId = null,
        itemId = null,
        sync = true,
    } = {}) {
        const charId = resolveCharacterId(characterId || player);
        if (!charId) {
            return { ok: false, code: 'no_character', message: 'Personagem inválido.' };
        }

        const entry = (recipeId && carpentryByRecipeId.get(String(recipeId).trim()))
            || (itemId && carpentryByItemId.get(String(itemId).trim()))
            || null;

        if (!entry) {
            return { ok: false, code: 'carpentry_recipe_not_found', message: 'Receita de Marcenaria sem lock mapeado.' };
        }

        await saveUnlockedLock(charId, entry.lockId, `carpentry:${entry.recipeId}`);
        const updatedLocks = await getPlayerUnlockedLocks(charId);
        if (sync && player?.emit) {
            await syncPlayerLocks(player, updatedLocks);
        }

        return {
            ok: true,
            recipeId: entry.recipeId,
            itemId: entry.itemId,
            lockId: entry.lockId,
            source: 'carpentry',
            unlockedLocks: updatedLocks,
        };
    }

    /**
     * Compra de Moonstone exclusivamente em Galeões, respeitando:
     *  - quantity inteira em 1..999
     *  - dailyCap (padrão 200/dia)
     *  - maxStack: 999
     *  - crystalsAllowed: false
     */
    async function purchaseMoonstone({
        player,
        quantity,
        balanceGalleons = undefined,
        debitGalleons = null,
        creditGalleons = null,
        grantItem = null,
        currency = 'galleons',
        currentStack = 0,
        item = null,
    } = {}) {
        const charId = resolveCharacterId(player);
        if (!charId) {
            return { ok: false, code: 'no_character', message: 'Personagem inválido.' };
        }

        const moonCfg = cfg.moonstone;

        try {
            guardNoCrystalProgression({
                ...(item && typeof item === 'object' ? item : {}),
                itemId: moonCfg.itemId,
                type: 'moonstone',
                currency,
                crystalsAllowed: false,
            });
        } catch (err) {
            return {
                ok: false,
                code: err.code || 'crystals_forbidden_progression',
                message: err.message,
            };
        }

        const normalizedCurrency = normalizeCurrency(currency);
        if (normalizedCurrency !== 'galleons') {
            return {
                ok: false,
                code: 'invalid_currency',
                message: 'Moonstone pode ser comprada exclusivamente com Galeões.',
            };
        }

        const qty = Number(quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > moonCfg.maxStack) {
            return {
                ok: false,
                code: 'invalid_quantity',
                message: `Quantidade inválida. Informe um número inteiro entre 1 e ${moonCfg.maxStack}.`,
            };
        }

        const stackBefore = Math.max(0, Math.trunc(Number(currentStack) || 0));
        if (stackBefore + qty > moonCfg.maxStack) {
            return {
                ok: false,
                code: 'max_stack_exceeded',
                maxStack: moonCfg.maxStack,
                currentStack: stackBefore,
                availableSpace: Math.max(0, moonCfg.maxStack - stackBefore),
                message: `Limite máximo de pilha (${moonCfg.maxStack}) seria excedido.`,
            };
        }

        const dayKey = dayKeyFromMs(nowFn());
        const purchasedToday = await readMoonstoneDailyCount(charId, dayKey);
        const remainingDaily = Math.max(0, moonCfg.dailyCap - purchasedToday);
        if (purchasedToday + qty > moonCfg.dailyCap) {
            return {
                ok: false,
                code: 'daily_cap_exceeded',
                dailyCap: moonCfg.dailyCap,
                purchasedToday,
                remainingDaily,
                message: `Teto diário de Moonstone excedido (${purchasedToday}/${moonCfg.dailyCap}; restante hoje: ${remainingDaily}).`,
            };
        }

        const totalGalleons = qty * moonCfg.priceGalleons;
        if (typeof balanceGalleons === 'number' && balanceGalleons < totalGalleons) {
            return {
                ok: false,
                code: 'insufficient_galleons',
                requiredGalleons: totalGalleons,
                balanceGalleons,
                message: `Saldo insuficiente. Necessário ${totalGalleons} Galeões.`,
            };
        }

        const debitFn = typeof debitGalleons === 'function'
            ? debitGalleons
            : (typeof economy?.debitGalleons === 'function' ? economy.debitGalleons.bind(economy) : null);
        const creditFn = typeof creditGalleons === 'function'
            ? creditGalleons
            : (typeof economy?.creditGalleons === 'function' ? economy.creditGalleons.bind(economy) : null);

        let debited = false;
        if (debitFn) {
            const debRes = await Promise.resolve(debitFn(player, totalGalleons, {
                reason: `Compra de Moonstone x${qty}`,
                itemId: moonCfg.itemId,
                quantity: qty,
                currency: 'galleons',
                dayKey,
            }));
            if (debRes === false || debRes?.ok === false) {
                return {
                    ok: false,
                    code: debRes?.code || 'insufficient_galleons',
                    message: debRes?.message || 'Falha ao debitar Galeões para Moonstone.',
                };
            }
            debited = true;
        }

        if (typeof grantItem === 'function') {
            let grantRes = null;
            try {
                grantRes = await Promise.resolve(grantItem({
                    player,
                    characterId: charId,
                    itemId: moonCfg.itemId,
                    altIds: [...moonCfg.altIds],
                    quantity: qty,
                    maxStack: moonCfg.maxStack,
                    metadata: {
                        source: 'housing_shop_moonstone',
                        currency: 'galleons',
                        unitPriceGalleons: moonCfg.priceGalleons,
                    },
                }));
            } catch (err) {
                grantRes = { ok: false, code: err?.code || 'grant_failed', message: err?.message || 'Falha ao entregar Moonstone.' };
            }

            if (grantRes === false || grantRes?.ok === false) {
                let refunded = false;
                if (debited && creditFn) {
                    const rf = await Promise.resolve(creditFn(player, totalGalleons, {
                        reason: `Estorno falha entrega Moonstone x${qty}`,
                        itemId: moonCfg.itemId,
                        quantity: qty,
                    })).catch(() => ({ ok: false }));
                    refunded = rf === true || rf?.ok === true;
                }
                return {
                    ok: false,
                    code: grantRes?.code || 'grant_failed',
                    refunded,
                    message: grantRes?.message || 'Falha ao entregar Moonstone; compra cancelada.',
                };
            }
        }

        const nextDailyTotal = purchasedToday + qty;
        await writeMoonstoneDailyCount(charId, dayKey, nextDailyTotal);

        const nextBalance = typeof balanceGalleons === 'number'
            ? balanceGalleons - totalGalleons
            : undefined;

        return {
            ok: true,
            itemId: moonCfg.itemId,
            altIds: [...moonCfg.altIds],
            quantity: qty,
            unitPriceGalleons: moonCfg.priceGalleons,
            totalGalleons,
            currency: 'galleons',
            maxStack: moonCfg.maxStack,
            dailyCap: moonCfg.dailyCap,
            purchasedToday: nextDailyTotal,
            remainingDaily: Math.max(0, moonCfg.dailyCap - nextDailyTotal),
            dayKey,
            ...(nextBalance !== undefined ? { balanceGalleons: nextBalance } : {}),
        };
    }

    return Object.freeze({
        config: cfg,
        getPlayerUnlockedLocks,
        syncPlayerLocks,
        unlockShopRecipe,
        unlockCarpentryRecipe,
        purchaseMoonstone,
        guardNoCrystalProgression,
        getMoonstoneConfig: () => ({ ...cfg.moonstone, altIds: [...cfg.moonstone.altIds] }),
        listShopUnlocks: () => cfg.shopUnlocks.map((x) => ({ ...x })),
        listCarpentryUnlocks: () => Object.values(cfg.carpentryUnlocks).map((x) => ({ ...x })),
    });
}

module.exports = {
    SYNC_LOCKS_EVENT,
    DEFAULT_RECIPES_PATH,
    DEFAULT_MOONSTONE,
    loadDefaultRecipesConfig,
    guardNoCrystalProgression,
    createSanctuaryRecipes,
};
