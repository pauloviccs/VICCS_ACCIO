// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Central Economy Pure Domain Service
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function toPositiveInt(value, fallback = 0) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function formatGalleons(amount, currencyCfg = {}) {
    const val = toPositiveInt(amount, 0);
    const unit = val === 1 ? (currencyCfg.label || 'Galeão') : (currencyCfg.pluralLabel || 'Galeões');
    return `${val} ${unit}`;
}

function getItemPriceEntry(economyCfg, itemId, fallback = {}) {
    const key = String(itemId || '').trim();
    const table = economyCfg?.items || {};
    const hit = table[key] || table[key.toLowerCase()] || null;
    if (!hit || typeof hit !== 'object') {
        return {
            buyPrice: fallback.buyPrice !== undefined ? toPositiveInt(fallback.buyPrice, 1) : null,
            sellPrice: fallback.sellPrice !== undefined ? toPositiveInt(fallback.sellPrice, 0) : null,
        };
    }
    return {
        buyPrice: hit.buyPrice !== undefined ? toPositiveInt(hit.buyPrice, 1) : null,
        sellPrice: hit.sellPrice !== undefined ? toPositiveInt(hit.sellPrice, 0) : null,
    };
}

function applyEconomyToQuestConfig(questConfig, economyCfg) {
    if (!questConfig || typeof questConfig !== 'object' || !economyCfg || typeof economyCfg !== 'object') {
        return questConfig;
    }
    const next = JSON.parse(JSON.stringify(questConfig));
    const q1 = toPositiveInt(economyCfg.quests?.q1InstructionsStipendGalleons, next.rewards?.quest1Galleons ?? 40);
    const q3 = toPositiveInt(economyCfg.quests?.q3GringottsBagGalleons, next.rewards?.quest3Galleons ?? 35);
    next.rewards = {
        ...(next.rewards || {}),
        quest1Galleons: q1,
        quest3Galleons: q3,
    };

    if (Array.isArray(next.items?.materials)) {
        next.items.materials = next.items.materials.map((mat) => {
            const priced = getItemPriceEntry(economyCfg, mat?.item, mat);
            return {
                ...mat,
                ...(priced.buyPrice !== null ? { buyPrice: priced.buyPrice } : {}),
                ...(priced.sellPrice !== null ? { sellPrice: priced.sellPrice } : {}),
            };
        });
    }

    if (Array.isArray(next.diagonShops)) {
        next.diagonShops = next.diagonShops.map((shop) => ({
            ...shop,
            offers: Array.isArray(shop.offers)
                ? shop.offers.map((offer) => {
                    const priced = getItemPriceEntry(economyCfg, offer?.item, offer);
                    return {
                        ...offer,
                        ...(priced.buyPrice !== null ? { buyPrice: priced.buyPrice } : {}),
                        ...(priced.sellPrice !== null ? { sellPrice: priced.sellPrice } : {}),
                    };
                })
                : [],
        }));
    }

    return next;
}

function applyEconomyToNeedsConfig(needsConfig, economyCfg) {
    if (!needsConfig || typeof needsConfig !== 'object' || !economyCfg || typeof economyCfg !== 'object') {
        return needsConfig;
    }
    const next = JSON.parse(JSON.stringify(needsConfig));
    if (Array.isArray(next.consumables)) {
        next.consumables = next.consumables.map((item) => {
            const priced = getItemPriceEntry(economyCfg, item?.name, { buyPrice: item?.referenceValue });
            return {
                ...item,
                ...(priced.buyPrice !== null ? { referenceValue: priced.buyPrice } : {}),
            };
        });
    }
    return next;
}

function computeTransferFee(amount, fiscalCfg = {}) {
    const cleanAmount = toPositiveInt(amount, 0);
    const minThreshold = toPositiveInt(fiscalCfg.transferFeeMinAmount, 50);
    const pct = Math.max(0, Math.min(25, Number(fiscalCfg.transferFeePercent) || 0));
    if (cleanAmount < minThreshold || pct <= 0) {
        return { grossAmount: cleanAmount, feeAmount: 0, netAmount: cleanAmount };
    }
    const fee = Math.max(1, Math.round((cleanAmount * pct) / 100));
    return {
        grossAmount: cleanAmount,
        feeAmount: fee,
        netAmount: Math.max(0, cleanAmount - fee),
    };
}

function evaluateMintGuardrail(amount, dailyMintedSoFar, fiscalCfg = {}) {
    const requested = toPositiveInt(amount, 0);
    const current = toPositiveInt(dailyMintedSoFar, 0);
    const cap = toPositiveInt(fiscalCfg.dailySystemMintCapPerChar, 120);
    const threshold = toPositiveInt(fiscalCfg.suspiciousCreditThreshold, 150);

    const projected = current + requested;
    const withinDailyCap = cap === 0 || projected <= cap;
    const suspicious = requested >= threshold || (cap > 0 && projected > cap);

    return {
        requested,
        dailyMintedSoFar: current,
        projectedTotal: projected,
        dailyCap: cap,
        withinDailyCap,
        suspicious,
    };
}

function buildEconomySummary(economyCfg, balance = null) {
    const q1 = toPositiveInt(economyCfg?.quests?.q1InstructionsStipendGalleons, 40);
    const q3 = toPositiveInt(economyCfg?.quests?.q3GringottsBagGalleons, 35);
    const materialsTotal = ['diagon_apprentice_wand', 'diagon_pewter_cauldron', 'diagon_spellbook_y1', 'diagon_school_robes']
        .reduce((acc, id) => acc + (getItemPriceEntry(economyCfg, id, { buyPrice: 0 }).buyPrice || 0), 0);

    return {
        currencyId: economyCfg?.currency?.id || 'galleons',
        currencyLabel: economyCfg?.currency?.pluralLabel || 'Galeões',
        balance: balance !== null && balance !== undefined ? Number(balance) : null,
        q1Stipend: q1,
        q3StudentBag: q3,
        starterMaterialsCost: materialsTotal,
        expectedNetAfterOnboarding: Math.max(0, (q1 - materialsTotal) + q3),
        commercialTaxPercent: Number(economyCfg?.fiscal?.commercialTaxPercent) || 0,
        transferFeePercent: Number(economyCfg?.fiscal?.transferFeePercent) || 0,
        dailyMintCap: toPositiveInt(economyCfg?.fiscal?.dailySystemMintCapPerChar, 120),
    };
}

function compactShopBankReference(prefix, rawRef) {
    const cleanPrefix = String(prefix || 'shop').replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 12) || 'shop';
    const raw = String(rawRef || Date.now().toString(36)).trim();
    const sanitized = raw.replace(/[^A-Za-z0-9_.:-]/g, '_');
    const candidate = `${cleanPrefix}:${sanitized}`;
    if (candidate.length <= 64) return candidate;
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i += 1) {
        hash ^= raw.charCodeAt(i);
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    const suffix = hash.toString(36);
    const keepLen = Math.max(8, 64 - cleanPrefix.length - suffix.length - 2);
    return `${cleanPrefix}:${sanitized.slice(0, keepLen)}:${suffix}`;
}

function createSyncedShopCurrencyProvider(deps = {}) {
    const {
        resource = 'viccs-economy',
        currencyId = 'galleons',
        label = 'Galeões',
        symbol = 'G ',
        cashItem = 'native:galleons',
        banking = null,
        inventory = null,
        events = null,
        logger = null,
    } = deps;

    async function readPocketCash(player) {
        if (!inventory?.inventory?.count) return 0;
        try {
            const count = await inventory.inventory.count(player, cashItem);
            return Math.max(0, Math.trunc(Number(count) || 0));
        } catch (_) {
            return 0;
        }
    }

    async function readPersonalAccount(player) {
        if (!banking?.accounts?.personal) return null;
        return await banking.accounts.personal(player, currencyId);
    }

    function isInsufficientBankFundsError(error) {
        const code = String(error?.code || '').trim();
        const msg = String(error?.message || '').toLowerCase();
        return code === 'HMP_BANK_FUNDS' || msg.includes('insufficient funds');
    }

    function emitBalanceSync(player, account = null) {
        try {
            events?.emit?.('hmp:banking:changed', {
                player,
                playerId: player?.id,
                account,
            });
        } catch (_) {}
    }

    return Object.freeze({
        id: currencyId,
        resource,
        replace: true,
        label,
        symbol,
        async balance(player) {
            const [account, cash] = await Promise.all([
                readPersonalAccount(player).catch(() => null),
                readPocketCash(player),
            ]);
            const bankBalance = Math.max(0, Math.trunc(Number(account?.balance || 0)));
            return bankBalance + cash;
        },
        async debit(player, amount, context = {}) {
            const needed = toPositiveInt(amount, 0);
            if (needed <= 0) return true;

            const account = await readPersonalAccount(player);
            const bankBalance = Math.max(0, Math.trunc(Number(account?.balance || 0)));
            const cashBalance = await readPocketCash(player);
            if ((bankBalance + cashBalance) < needed) return false;

            const bankTake = account ? Math.min(bankBalance, needed) : 0;
            const cashTake = needed - bankTake;
            if (cashTake > cashBalance) return false;
            if (bankTake > 0 && !banking?.transactions?.debit) return false;

            if (bankTake > 0) {
                try {
                    const shopLabel = String(context?.shop?.label || context?.shop?.id || 'Comércio Beco').slice(0, 64);
                    await banking.transactions.debit(account, bankTake, {
                        resource,
                        actor: player,
                        reference: compactShopBankReference('shopd', context?.reference),
                        memo: `Compra: ${shopLabel}`,
                        metadata: {
                            shopReference: context?.reference || null,
                            shopId: context?.shop?.id || null,
                            offerId: context?.offer?.id || null,
                        },
                    });
                } catch (error) {
                    if (isInsufficientBankFundsError(error)) return false;
                    throw error;
                }
            }

            if (cashTake > 0) {
                let removed = 0;
                try {
                    removed = Number(await inventory.inventory.remove(player, cashItem, cashTake)) || 0;
                } catch (_) {
                    removed = 0;
                }
                if (removed !== cashTake) {
                    if (removed > 0) {
                        await inventory.inventory.add(player, cashItem, removed).catch(() => {});
                    }
                    if (bankTake > 0 && banking?.transactions?.credit) {
                        await banking.transactions.credit(account, bankTake, {
                            resource,
                            actor: player,
                            reference: compactShopBankReference('shoprf', context?.reference),
                            memo: 'Estorno de falha de caixa em loja',
                        }).catch((err) => logger?.warn?.(`Falha ao estornar bankTake em loja: ${err?.message || err}`));
                    }
                    return false;
                }
            }

            emitBalanceSync(player, account);
            return true;
        },
        async credit(player, amount, context = {}) {
            const value = toPositiveInt(amount, 0);
            if (value <= 0) return true;

            const account = await readPersonalAccount(player);
            if (account && banking?.transactions?.credit) {
                const shopLabel = String(context?.shop?.label || context?.shop?.id || 'Comércio Beco').slice(0, 64);
                const isRefund = context?.direction === 'buy';
                await banking.transactions.credit(account, value, {
                    resource,
                    actor: player,
                    reference: compactShopBankReference(isRefund ? 'shopr' : 'shopc', context?.reference),
                    memo: isRefund ? `Estorno: ${shopLabel}` : `Venda: ${shopLabel}`,
                    metadata: {
                        shopReference: context?.reference || null,
                        shopId: context?.shop?.id || null,
                        offerId: context?.offer?.id || null,
                    },
                });
                emitBalanceSync(player, account);
                return true;
            }

            if (inventory?.inventory?.add) {
                return (await inventory.inventory.add(player, cashItem, value)) === value;
            }
            return false;
        },
    });
}

module.exports = {
    toPositiveInt,
    formatGalleons,
    getItemPriceEntry,
    applyEconomyToQuestConfig,
    applyEconomyToNeedsConfig,
    computeTransferFee,
    evaluateMintGuardrail,
    buildEconomySummary,
    compactShopBankReference,
    createSyncedShopCurrencyProvider,
};

