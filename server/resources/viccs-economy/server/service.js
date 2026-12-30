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

const CRYSTAL_CURRENCY_KEYS = new Set(['crystal', 'crystals', 'cristal', 'cristais']);

function evaluateDebitGuardrail(amount, opts = {}) {
    const currency = String(opts.currency || 'galleons').trim().toLowerCase();
    if (
        CRYSTAL_CURRENCY_KEYS.has(currency)
        && (opts.crystalAllowed === false || opts.forProgression === true || opts.forMaterial === true || opts.crystalAllowed !== true)
    ) {
        const raw = Number(amount);
        return {
            ok: false,
            amount: Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0,
            currency,
            reason: 'crystals_forbidden',
            error: 'Cristais não podem ser usados para compras de progressão ou materiais.',
        };
    }

    const num = (amount === null || amount === undefined || amount === '' || typeof amount === 'boolean')
        ? NaN
        : Number(amount);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
        return {
            ok: false,
            amount: 0,
            currency,
            reason: 'invalid_amount',
            error: 'O valor de débito deve ser um inteiro positivo finito.',
        };
    }

    const maxSingleDebit = opts.maxSingleDebit !== undefined && opts.maxSingleDebit !== null
        ? toPositiveInt(opts.maxSingleDebit, 0)
        : 0;
    if (maxSingleDebit > 0 && num > maxSingleDebit) {
        return {
            ok: false,
            amount: num,
            currency,
            maxSingleDebit,
            reason: 'exceeds_max_single_debit',
            error: `Valor de débito (${num}) excede o limite por operação (${maxSingleDebit}).`,
        };
    }

    return {
        ok: true,
        amount: num,
        currency,
        reason: 'ok',
        ...(maxSingleDebit > 0 ? { maxSingleDebit } : {}),
    };
}

function computeStationFee(baseFee, config = {}) {
    const base = toPositiveInt(baseFee, 0);
    if (base <= 0) return 0;
    const fiscal = config?.fiscal || {};
    const lifeSkill = config?.lifeSkill || {};
    const rawMult = lifeSkill.stationFeeMultiplier ?? fiscal.stationFeeMultiplier ?? config?.stationFeeMultiplier;
    const mult = rawMult !== undefined && rawMult !== null && Number.isFinite(Number(rawMult))
        ? Math.max(0, Math.min(10, Number(rawMult)))
        : 1;
    const rawTaxPct = lifeSkill.stationFeeTaxPercent ?? fiscal.stationFeeTaxPercent ?? 0;
    const taxPct = Number.isFinite(Number(rawTaxPct))
        ? Math.max(0, Math.min(50, Number(rawTaxPct)))
        : 0;
    const scaled = base * mult;
    const taxed = taxPct > 0 ? scaled * (1 + taxPct / 100) : scaled;
    return Math.max(0, Math.round(taxed));
}

function computeRepairCost(missingDurability, maxDurability, basePrice, config = {}) {
    const maxDur = Number(maxDurability);
    const missing = Number(missingDurability);
    const base = toPositiveInt(basePrice, 0);
    if (!Number.isFinite(maxDur) || maxDur <= 0 || !Number.isFinite(missing) || missing <= 0 || base <= 0) {
        return 0;
    }
    const ratio = Math.min(1, missing / maxDur);
    const fiscal = config?.fiscal || {};
    const lifeSkill = config?.lifeSkill || {};
    const rawMult = lifeSkill.repairCostMultiplier ?? fiscal.repairCostMultiplier ?? config?.repairCostMultiplier;
    const mult = rawMult !== undefined && rawMult !== null && Number.isFinite(Number(rawMult))
        ? Math.max(0, Math.min(10, Number(rawMult)))
        : 1;
    if (mult <= 0) return 0;
    return Math.max(1, Math.round(base * ratio * mult));
}

function computeNpcTaxedPrice(basePrice, config = {}) {
    const base = toPositiveInt(basePrice, 0);
    if (base <= 0) return 0;
    const fiscal = config?.fiscal || {};
    if (fiscal.applyCommercialTaxInNpcShops !== true) {
        return base;
    }
    const rawPct = Number(fiscal.commercialTaxPercent);
    const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(50, rawPct)) : 0;
    if (pct <= 0) return base;
    return Math.max(0, Math.round(base * (1 + pct / 100)));
}

const DAILY_MINT_TABLE_SQL = `CREATE TABLE IF NOT EXISTS viccs_economy_daily_mint (
    character_id BIGINT NOT NULL,
    day_key VARCHAR(10) NOT NULL,
    minted INT NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL,
    PRIMARY KEY (character_id, day_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

function createDailyMintStore({ mysql = null, logger = null, nowFn = () => Date.now() } = {}) {
    const cache = new Map();
    let dbReady = false;
    let initPromise = null;

    function getDayKey() {
        return new Date(nowFn()).toISOString().slice(0, 10);
    }

    function canQuery() {
        return Boolean(mysql && typeof mysql.query === 'function');
    }

    async function init() {
        if (initPromise) return initPromise;
        initPromise = (async () => {
            if (!canQuery()) {
                dbReady = false;
                return false;
            }
            try {
                await mysql.query(DAILY_MINT_TABLE_SQL);
                const day = getDayKey();
                const rows = await mysql.query(
                    'SELECT character_id, day_key, minted FROM viccs_economy_daily_mint WHERE day_key = ?',
                    [day],
                );
                if (Array.isArray(rows)) {
                    for (const row of rows) {
                        const cid = Number(row?.character_id || 0);
                        if (!cid) continue;
                        const minted = toPositiveInt(row?.minted, 0);
                        cache.set(cid, { day: String(row?.day_key || day), amount: minted });
                    }
                }
                dbReady = true;
                return true;
            } catch (err) {
                dbReady = false;
                logger?.warn?.(`[viccs-economy] Persistência MySQL de dailyMint indisponível (usando memória): ${err instanceof Error ? err.message : String(err)}`);
                return false;
            }
        })();
        return initPromise;
    }

    function getSync(characterId) {
        const cid = Number(characterId || 0);
        if (!cid) return 0;
        const day = getDayKey();
        const entry = cache.get(cid);
        if (!entry || entry.day !== day) return 0;
        return entry.amount;
    }

    async function get(characterId) {
        const cid = Number(characterId || 0);
        if (!cid) return 0;
        const day = getDayKey();
        const cached = cache.get(cid);
        if (cached && cached.day === day) return cached.amount;
        if (dbReady && canQuery()) {
            try {
                const reader = typeof mysql.single === 'function' ? mysql.single.bind(mysql) : null;
                let row = null;
                if (reader) {
                    row = await reader(
                        'SELECT minted FROM viccs_economy_daily_mint WHERE character_id = ? AND day_key = ?',
                        [cid, day],
                    );
                } else {
                    const rows = await mysql.query(
                        'SELECT minted FROM viccs_economy_daily_mint WHERE character_id = ? AND day_key = ?',
                        [cid, day],
                    );
                    row = Array.isArray(rows) ? (rows[0] || null) : null;
                }
                const minted = toPositiveInt(row?.minted, 0);
                cache.set(cid, { day, amount: minted });
                return minted;
            } catch (err) {
                logger?.warn?.(`[viccs-economy] Falha ao ler dailyMint no MySQL: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return 0;
    }

    async function record(characterId, amount) {
        const cid = Number(characterId || 0);
        const val = toPositiveInt(amount, 0);
        if (!cid || val <= 0) return getSync(cid);
        const day = getDayKey();
        const cur = getSync(cid);
        const nextTotal = cur + val;
        cache.set(cid, { day, amount: nextTotal });

        if (dbReady && canQuery()) {
            try {
                await mysql.query(
                    `INSERT INTO viccs_economy_daily_mint (character_id, day_key, minted, updated_at)
                     VALUES (?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                         minted = minted + VALUES(minted),
                         updated_at = VALUES(updated_at)`,
                    [cid, day, val, nowFn()],
                );
            } catch (err) {
                logger?.warn?.(`[viccs-economy] Falha ao persistir dailyMint no MySQL: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        return nextTotal;
    }

    return Object.freeze({
        init,
        getSync,
        get,
        record,
        isDbReady: () => dbReady,
        size: () => cache.size,
    });
}

function createDebitWithGuardrailExecutor(deps = {}) {
    const {
        resource = 'viccs-economy',
        getConfig = () => ({}),
        core = null,
        banking = null,
        inventory = null,
        audit = null,
        events = null,
        logger = null,
    } = deps;

    function isInsufficientBankFundsError(error) {
        const code = String(error?.code || '').trim();
        const msg = String(error?.message || '').toLowerCase();
        return code === 'HMP_BANK_FUNDS' || msg.includes('insufficient funds');
    }

    async function readPocketCash(player, cashItem) {
        if (!inventory?.inventory?.count) return 0;
        try {
            const count = await inventory.inventory.count(player, cashItem);
            return Math.max(0, Math.trunc(Number(count) || 0));
        } catch (_) {
            return 0;
        }
    }

    return async function debitWithGuardrail(player, amount, opts = {}) {
        const cfg = getConfig() || {};
        const currencyId = String(opts.currency || cfg.currency?.id || 'galleons').trim().toLowerCase();
        const verdict = evaluateDebitGuardrail(amount, {
            ...opts,
            currency: currencyId,
        });
        if (!verdict.ok) {
            return { ok: false, reason: verdict.reason, error: verdict.error, verdict };
        }
        if (!player) {
            return { ok: false, reason: 'invalid_player', error: 'Jogador inválido para débito.' };
        }

        const char = core?.characters?.active?.(player);
        const charId = Number(char?.id || opts.characterId || 0);
        const ref = String(opts.reference || opts.ref || `${resource}:debit:${charId || player.id}:${Date.now()}`).trim();
        const bankRef = ref.length <= 64 ? ref : compactShopBankReference('debd', ref);

        if (banking?.transactions?.get) {
            const existingTx = await banking.transactions.get(ref)
                || (bankRef !== ref ? await banking.transactions.get(bankRef) : null);
            if (existingTx) {
                return {
                    ok: true,
                    idempotent: true,
                    amount: verdict.amount,
                    currency: currencyId,
                    reference: ref,
                    transaction: existingTx,
                    verdict,
                };
            }
        }

        const cashItem = String(opts.cashItem || 'native:galleons');
        const allowCashFallback = opts.allowCashFallback !== false
            && currencyId === 'galleons'
            && Boolean(inventory?.inventory?.count && inventory?.inventory?.remove);

        let account = null;
        if (banking?.accounts?.personal) {
            account = await banking.accounts.personal(player, currencyId).catch(() => null);
        }
        const bankBalance = Math.max(0, Math.trunc(Number(account?.balance || 0)));
        const cashBalance = allowCashFallback ? await readPocketCash(player, cashItem) : 0;
        const needed = verdict.amount;

        if (!account && !allowCashFallback) {
            return { ok: false, reason: 'banking_unavailable', error: 'Conta bancária indisponível.' };
        }
        if ((bankBalance + cashBalance) < needed) {
            return {
                ok: false,
                reason: 'insufficient_funds',
                error: 'Saldo insuficiente para completar o débito.',
                required: needed,
                available: bankBalance + cashBalance,
                bankBalance,
                cashBalance,
            };
        }

        const bankTake = account ? Math.min(bankBalance, needed) : 0;
        const cashTake = needed - bankTake;
        if (cashTake > cashBalance) {
            return {
                ok: false,
                reason: 'insufficient_funds',
                required: needed,
                available: bankBalance + cashBalance,
                bankBalance,
                cashBalance,
            };
        }
        if (bankTake > 0 && !banking?.transactions?.debit) {
            return { ok: false, reason: 'banking_unavailable', error: 'Operação de débito bancário indisponível.' };
        }

        let tx = null;
        if (bankTake > 0) {
            try {
                tx = await banking.transactions.debit(account, bankTake, {
                    resource: String(opts.resource || resource),
                    actor: player,
                    reference: bankRef,
                    memo: String(opts.memo || opts.reason || `Débito: ${opts.sink || opts.category || 'economia'}`).slice(0, 120),
                    metadata: {
                        originalReference: ref,
                        sink: opts.sink || null,
                        category: opts.category || null,
                        reason: opts.reason || null,
                    },
                });
            } catch (error) {
                if (isInsufficientBankFundsError(error)) {
                    return {
                        ok: false,
                        reason: 'insufficient_funds',
                        required: needed,
                        available: bankBalance + cashBalance,
                    };
                }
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
                if (removed > 0 && inventory?.inventory?.add) {
                    await inventory.inventory.add(player, cashItem, removed).catch(() => {});
                }
                if (bankTake > 0 && banking?.transactions?.credit) {
                    await banking.transactions.credit(account, bankTake, {
                        resource: String(opts.resource || resource),
                        actor: player,
                        reference: compactShopBankReference('debrf', ref),
                        memo: 'Estorno de falha de caixa em débito econômico',
                    }).catch((err) => logger?.warn?.(`Falha ao estornar bankTake no debitWithGuardrail: ${err?.message || err}`));
                }
                return {
                    ok: false,
                    reason: 'cash_debit_failed',
                    error: 'Falha ao debitar Galeões em espécie; operação estornada.',
                    required: needed,
                };
            }
        }

        try {
            events?.emit?.('hmp:banking:changed', {
                player,
                playerId: player?.id,
                account,
            });
        } catch (_) {}

        const threshold = toPositiveInt(cfg.fiscal?.suspiciousCreditThreshold, 150);
        const shouldAudit = Boolean(opts.auditAlways === true || needed >= threshold);
        if (shouldAudit && audit?.record) {
            await Promise.resolve(audit.record({
                resource: String(opts.resource || resource),
                action: 'economy.debit',
                actorCharacterId: charId || null,
                actorName: String(player?.nickname || opts.actorName || resource),
                targetCharacterId: charId || null,
                reason: String(opts.reason || opts.memo || opts.sink || 'Débito econômico autorizado'),
                after: {
                    reference: ref,
                    amount: needed,
                    currency: currencyId,
                    sink: opts.sink || null,
                    category: opts.category || null,
                    reason: opts.reason || null,
                    bankDebited: bankTake,
                    cashDebited: cashTake,
                },
            })).catch((err) => logger?.warn?.(`Falha ao registrar auditoria de débito: ${err?.message || err}`));
        }

        return {
            ok: true,
            amount: needed,
            currency: currencyId,
            reference: ref,
            bankDebited: bankTake,
            cashDebited: cashTake,
            transaction: tx,
            audited: shouldAudit,
            verdict,
        };
    };
}

module.exports = {
    toPositiveInt,
    formatGalleons,
    getItemPriceEntry,
    applyEconomyToQuestConfig,
    applyEconomyToNeedsConfig,
    computeTransferFee,
    evaluateMintGuardrail,
    evaluateDebitGuardrail,
    computeStationFee,
    computeRepairCost,
    computeNpcTaxedPrice,
    buildEconomySummary,
    compactShopBankReference,
    createSyncedShopCurrencyProvider,
    createDailyMintStore,
    createDebitWithGuardrailExecutor,
    DAILY_MINT_TABLE_SQL,
};

