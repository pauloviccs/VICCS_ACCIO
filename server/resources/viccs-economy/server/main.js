// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Centralized Realistic Wizarding Economy
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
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
    createSyncedShopCurrencyProvider,
    createDailyMintStore,
    createDebitWithGuardrailExecutor,
} = require('./service');
const {
    resolveServerDiscordId,
    createCrystalsService,
} = require('./crystals');
const {
    createMysqlGringottesRepository,
    createMemoryGringottesRepository,
} = require('./gringottes-db');
const {
    createGringottesVaultService,
    defaultResolveItemMeta,
} = require('./gringottes-vault');
const {
    createMysqlMarketRepository,
    createMemoryMarketRepository,
} = require('./market-db');
const {
    createMarketService,
} = require('./market-service');

const RESOURCE_NAME = 'viccs-economy';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();
const MANIFEST_PATH = (typeof __dirname === 'string' && __dirname)
    ? `${__dirname}/../config/balance.manifest.json`
    : 'config/balance.manifest.json';

const Hmp = Imports.get('hmp-lib');
const Core = Imports.get('hmp-core');
const Banking = Imports.get('hmp-banking');
const Shops = Imports.get('hmp-shops');
const ViccsCore = Imports.get('viccs-core');
const ViccsUi = Imports.get('viccs-ui');
const MySQL = ViccsCore.safeImport ? ViccsCore.safeImport('hmp-mysql') : Imports.get('hmp-mysql');
const Inventory = ViccsCore.safeImport ? ViccsCore.safeImport('hmp-inventory') : null;
const logger = Hmp.logger.create(RESOURCE_NAME);

let balanceManifest = null;
try {
    if (ViccsCore.balance?.loadManifest) {
        balanceManifest = ViccsCore.balance.loadManifest(MANIFEST_PATH);
    }
} catch (error) {
    logger.warn(`Manifesto indisponível em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
}

function loadEffectiveConfig() {
    try {
        if (balanceManifest && ViccsCore.balance?.loadWithManifest) {
            return ViccsCore.balance.loadWithManifest({
                manifest: balanceManifest,
                defaultConfig,
            }).effective;
        }
        return ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
    } catch (error) {
        logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
        return defaultConfig;
    }
}

let config = loadEffectiveConfig();

const dailyMintStore = createDailyMintStore({ mysql: MySQL, logger });
const disposers = [];
let overrideWatcher = null;
let ready = false;
let auditedTransactions = 0;

function getDailyMintedForChar(characterId) {
    return dailyMintStore.getSync(characterId);
}

function addDailyMintedForChar(characterId, amount) {
    return dailyMintStore.record(characterId, amount);
}

function reloadConfig() {
    config = loadEffectiveConfig();
    return config;
}

function startOverrideWatcher() {
    if (overrideWatcher || !ViccsCore.balance?.createOverrideWatcher) return;
    const overrideFile = balanceManifest?.overrideFile || 'viccs-economy.json';
    overrideWatcher = ViccsCore.balance.createOverrideWatcher({
        overridesDir: ViccsCore.balance.resolveOverridesDir(),
        overrideFile,
        intervalMs: 5000,
        ...(balanceManifest ? { manifest: balanceManifest } : { allowlist: [overrideFile] }),
        onReload: () => {
            const next = reloadConfig();
            logger.info(`Hot-reload ${overrideFile} aplicado.`);
            try {
                Events.emit('viccs:economy:configReloaded', {
                    config: JSON.parse(JSON.stringify(next)),
                    timestamp: Date.now(),
                });
            } catch (_) {}
            if (typeof gringottesVault?.onConfigReloaded === 'function') {
                void gringottesVault.onConfigReloaded().catch(() => {});
            }
        },
    });
    overrideWatcher.start();
}

function stopOverrideWatcher() {
    if (!overrideWatcher) return;
    try { overrideWatcher.stop(); } catch (_) {}
    overrideWatcher = null;
}

const debitWithGuardrail = createDebitWithGuardrailExecutor({
    resource: RESOURCE_NAME,
    getConfig: () => config,
    core: Core,
    banking: Banking,
    inventory: Inventory,
    audit: ViccsCore?.audit,
    events: Events,
    logger,
});

function registerTreasuryOrganization() {
    if (config.featureToggles?.registerTreasuryOrganization === false) return;
    const fiscal = config.fiscal || {};
    const orgId = String(fiscal.treasuryOrgId || 'treasury').trim();
    if (!orgId || !Banking?.organizations?.register) return;
    try {
        const dispose = Banking.organizations.register({
            id: orgId,
            resource: RESOURCE_NAME,
            label: String(fiscal.treasuryLabel || 'Tesouro Ministerial (Gringotts)'),
            currency: String(config.currency?.id || 'galleons'),
            rules: [
                {
                    group: 'admin',
                    minimumGrade: 2,
                    permissions: ['view', 'deposit', 'withdraw', 'transfer', 'manage'],
                },
            ],
        });
        if (typeof dispose === 'function') disposers.push(dispose);
    } catch (err) {
        logger.debug?.(`Conta organizacional '${orgId}' já registrada ou ignorada: ${err instanceof Error ? err.message : String(err)}`);
    }
}

const GRINGOTTES_ITEM_LABELS = Object.freeze({
    diagon_apprentice_wand: 'Varinha de Aprendiz',
    diagon_pewter_cauldron: 'Caldeirão de Estanho',
    diagon_spellbook_y1: 'Livro de Feitiços (1º Ano)',
    diagon_school_robes: 'Vestes Escolares',
    spring_water_flask: 'Cantil de Água',
    cauldron_cake: 'Bolo de Caldeirão',
    pumpkin_juice: 'Suco de Abóbora',
    chocolate_frog: 'Sapo de Chocolate',
    cornish_pasty: 'Pastel da Cornualha',
    butterbeer: 'Cerveja Amanteigada',
    'native:horklump_juice': 'Suco de Horklump',
    'native:wiggenweld_potion': 'Poção Wiggenweld',
    'native:edurus_potion': 'Poção Edurus',
    'native:broommoontrimmer': 'Vassoura Moontrimmer',
    'native:broomlicketyswift': 'Vassoura Lickety Swift',
    'native:broombrightspark': 'Vassoura Brightspark',
    'native:broomsilverarrow': 'Vassoura Silver Arrow',
});

const GRINGOTTES_SALARY_LABELS = Object.freeze({
    student_stipend: 'Bolsa Estudantil',
    shop_apprentice: 'Aprendiz de Loja',
    prefect: 'Monitor de Casa',
    auror_trainee: 'Auror em Treinamento',
    shop_keeper: 'Comerciante',
    healer: 'Curandeiro',
    professor: 'Professor de Hogwarts',
});

const GRINGOTTES_BRANCH_NOTICE = 'Depósitos em espécie, saques e transferências são realizados nos guichês físicos de Gringotts, no Beco Diagonal.';

function normalizeGringottesTransaction(tx, accountId) {
    if (!tx || typeof tx !== 'object') return null;
    const txType = String(tx.type || '').trim().toLowerCase();
    const toAcc = tx.toAccountId !== null && tx.toAccountId !== undefined ? Number(tx.toAccountId) : null;
    const incoming = (accountId !== null && toAcc === Number(accountId))
        || txType === 'credit'
        || txType === 'deposit';
    const rawAmount = Number(tx.amount ?? 0);
    return {
        id: tx.id ?? null,
        reference: String(tx.reference || ''),
        type: txType || (incoming ? 'credit' : 'debit'),
        direction: incoming ? 'in' : 'out',
        amount: Number.isFinite(rawAmount) ? Math.max(0, Math.round(rawAmount)) : 0,
        memo: String(tx.memo || '').trim(),
        status: String(tx.status || 'completed').trim().toLowerCase(),
        resource: String(tx.resource || '').trim(),
        createdAt: tx.createdAt || tx.completedAt || null,
    };
}

function buildGringottesPriceTable(economyCfg, summary) {
    const sicklesPerG = Number(economyCfg?.currency?.subunits?.sicklesPerGalleon || 17);
    const knutsPerS = Number(economyCfg?.currency?.subunits?.knutsPerSickle || 29);

    const groups = [
        { category: 'Materiais (1º Ano)', ids: ['diagon_apprentice_wand', 'diagon_pewter_cauldron', 'diagon_spellbook_y1', 'diagon_school_robes'] },
        { category: 'Alimentação & Bebidas', ids: ['spring_water_flask', 'cauldron_cake', 'pumpkin_juice', 'chocolate_frog', 'cornish_pasty', 'butterbeer'] },
        { category: 'Poções & Insumos', ids: ['native:horklump_juice', 'native:wiggenweld_potion', 'native:edurus_potion'] },
        { category: 'Vassouras', ids: ['native:broommoontrimmer', 'native:broomlicketyswift', 'native:broombrightspark', 'native:broomsilverarrow'] },
    ];

    const items = [];
    for (const group of groups) {
        for (const itemId of group.ids) {
            const entry = getItemPriceEntry(economyCfg, itemId);
            if (entry.buyPrice === null && entry.sellPrice === null) continue;
            items.push({
                id: itemId,
                category: group.category,
                label: GRINGOTTES_ITEM_LABELS[itemId] || itemId,
                buyPrice: entry.buyPrice,
                sellPrice: entry.sellPrice,
            });
        }
    }

    const salaries = Object.entries(GRINGOTTES_SALARY_LABELS)
        .map(([key, label]) => ({
            id: key,
            label,
            amount: toPositiveInt(economyCfg?.salaries?.[key], 0),
        }))
        .filter((s) => s.amount > 0);

    return {
        exchange: {
            sicklesPerGalleon: sicklesPerG,
            knutsPerSickle: knutsPerS,
            knutsPerGalleon: sicklesPerG * knutsPerS,
        },
        onboarding: {
            q1Stipend: summary.q1Stipend,
            q3StudentBag: summary.q3StudentBag,
            starterMaterialsCost: summary.starterMaterialsCost,
            expectedNetAfterOnboarding: summary.expectedNetAfterOnboarding,
        },
        items,
        salaries,
        fiscal: {
            commercialTaxPercent: Number(economyCfg?.fiscal?.commercialTaxPercent) || 0,
            transferFeePercent: Number(economyCfg?.fiscal?.transferFeePercent) || 0,
            transferFeeMinAmount: toPositiveInt(economyCfg?.fiscal?.transferFeeMinAmount, 50),
            dailyMintCap: summary.dailyMintCap,
            suspiciousCreditThreshold: toPositiveInt(economyCfg?.fiscal?.suspiciousCreditThreshold, 150),
        },
    };
}

async function resolveGringottesSnapshot(player) {
    let acc = null;
    let balance = null;
    let accountNumber = 'N/D';
    let transactions = [];
    let historyAvailable = false;
    const currencyId = config.currency?.id || 'galleons';

    try {
        if (Banking?.accounts?.personal) {
            acc = await Banking.accounts.personal(player, currencyId);
            if (acc) {
                balance = Number(acc.balance ?? 0);
                accountNumber = String(acc.number || 'Pessoal');
            }
        }
    } catch (_) {}

    if (acc && typeof Banking?.transactions?.history === 'function') {
        try {
            const rawHistory = await Banking.transactions.history(acc, 8);
            historyAvailable = true;
            if (Array.isArray(rawHistory)) {
                transactions = rawHistory
                    .map((tx) => normalizeGringottesTransaction(tx, acc.id ?? null))
                    .filter(Boolean)
                    .slice(0, 8);
            }
        } catch (_) {
            transactions = [];
        }
    }

    const summary = buildEconomySummary(config, balance);
    const sicklesPerG = Number(config.currency?.subunits?.sicklesPerGalleon || 17);
    const knutsPerS = Number(config.currency?.subunits?.knutsPerSickle || 29);

    return {
        acc,
        balance,
        accountNumber,
        summary,
        gringottes: {
            accountNumber,
            accountStatus: acc ? String(acc.status || 'active') : 'unavailable',
            verified: Boolean(acc && String(acc.status || 'active') === 'active'),
            currencyId: String(currencyId),
            currencyLabel: String(config.currency?.pluralLabel || 'Galeões'),
            balance,
            sicklesPerGalleon: sicklesPerG,
            knutsPerSickle: knutsPerS,
            transactions,
            historyAvailable,
            transactionsNote: !acc
                ? 'Cofre pessoal indisponível no momento. Clique em Atualizar Saldo para tentar novamente.'
                : (transactions.length === 0
                    ? (historyAvailable
                        ? 'Nenhuma movimentação registrada recentemente neste cofre.'
                        : 'Consulta de extrato ainda não está disponível neste servidor.')
                    : ''),
            summary,
            priceTable: buildGringottesPriceTable(config, summary),
            actionsEnabled: {
                refresh: true,
                deposit: false,
                withdraw: false,
                transfer: false,
            },
            branchNotice: GRINGOTTES_BRANCH_NOTICE,
        },
    };
}

function registerBookProvider() {
    if (config.featureToggles?.registerBookPage === false || !ViccsUi?.book?.registerPageProvider) return;
    ViccsUi.book.registerPageProvider({
        resource: RESOURCE_NAME,
        id: 'economy',
        title: 'Gringotts & Economia',
        eyebrow: 'Tesouro Bruxo · Valores Oficiais',
        order: 35,
        async resolve(player) {
            const char = Core.characters?.active?.(player);
            if (!char?.id) return null;

            const { balance, accountNumber, summary, gringottes } = await resolveGringottesSnapshot(player);
            const vaultSummary = await gringottesVault.buildBookSummary(player).catch(() => null);
            const sicklesPerG = gringottes.sicklesPerGalleon;
            const knutsPerS = gringottes.knutsPerSickle;

            return {
                title: 'Cofre de Gringotts & Tabela Econômica',
                eyebrow: `Conta ${accountNumber} · Padrão ACCIO`,
                statusText: balance !== null
                    ? `Saldo disponível no cofre pessoal: ${formatGalleons(balance, config.currency)}.`
                    : 'Saldo bancário sincronizado com Gringotts e comércio do Beco Diagonal.',
                clausesTitle: 'Referências Oficiais de Poder de Compra',
                clauses: [
                    `Câmbio Canônico: 1 Galeão = ${sicklesPerG} Sicles = ${sicklesPerG * knutsPerS} Nuques.`,
                    `Bolsa de Ingresso (Carta + Gringotts): ${summary.q1Stipend} + ${summary.q3StudentBag} Galeões (Materiais do 1º Ano custam ${summary.starterMaterialsCost} Galeões).`,
                    `Alimentação & Bebidas: Água (${getItemPriceEntry(config, 'spring_water_flask').buyPrice} G), Bolo/Suco (${getItemPriceEntry(config, 'pumpkin_juice').buyPrice} G), Pastel (${getItemPriceEntry(config, 'cornish_pasty').buyPrice} G), Cerveja Amanteigada (${getItemPriceEntry(config, 'butterbeer').buyPrice} G).`,
                    `Poções Básicas: Wiggenweld (${getItemPriceEntry(config, 'native:wiggenweld_potion').buyPrice} G), Edurus (${getItemPriceEntry(config, 'native:edurus_potion').buyPrice} G).`,
                    `Tributos & Proteção Anti-Inflação: Taxa comercial base ${summary.commercialTaxPercent}% · Teto diário sistêmico ${summary.dailyMintCap} G.`,
                ],
                stats: [
                    { label: 'Saldo em Cofre', value: balance !== null ? formatGalleons(balance, config.currency) : '—' },
                    { label: 'Bolsa Carta (Q1)', value: formatGalleons(summary.q1Stipend, config.currency) },
                    { label: 'Bolsa Gringotts (Q3)', value: formatGalleons(summary.q3StudentBag, config.currency) },
                    { label: 'Materiais Beco', value: formatGalleons(summary.starterMaterialsCost, config.currency) },
                ],
                gringottes: {
                    ...gringottes,
                    ...(vaultSummary ? { vault: vaultSummary } : {}),
                },
                actions: [],
            };
        },
        async onAction(player, payload = {}) {
            const char = Core.characters?.active?.(player);
            if (!char?.id) {
                return { ok: false, message: 'Selecione um personagem para consultar o cofre de Gringotts.' };
            }
            const actionId = String(payload?.actionId || '').trim().toLowerCase();
            if (actionId === 'refresh') {
                const { balance } = await resolveGringottesSnapshot(player);
                if (balance !== null) {
                    return {
                        ok: true,
                        message: `Cofre atualizado — Saldo disponível: ${formatGalleons(balance, config.currency)}.`,
                    };
                }
                return {
                    ok: false,
                    message: 'Não foi possível consultar o cofre de Gringotts neste instante.',
                };
            }
            if (actionId === 'deposit' || actionId === 'withdraw' || actionId === 'transfer') {
                const labels = {
                    deposit: 'depositar galeões',
                    withdraw: 'sacar galeões',
                    transfer: 'realizar transferências',
                };
                return {
                    ok: false,
                    message: `Para ${labels[actionId]}, compareça a um guichê físico de Gringotts no Beco Diagonal.`,
                };
            }
            return {
                ok: false,
                message: 'Ação bancária indisponível no Livro do Aluno.',
            };
        },
    });
}

function registerSyncedShopCurrency() {
    if (!Shops?.currencies?.register || !Banking?.accounts?.personal) return;
    try {
        const provider = createSyncedShopCurrencyProvider({
            resource: RESOURCE_NAME,
            currencyId: String(config.currency?.id || 'galleons'),
            label: String(config.currency?.pluralLabel || 'Galeões'),
            symbol: String(config.currency?.symbol || 'G '),
            banking: Banking,
            inventory: Inventory,
            events: Events,
            logger,
        });
        const dispose = Shops.currencies.register(provider);
        if (typeof dispose === 'function') disposers.push(dispose);
        logger.info('Moeda de lojas sincronizada com cofre pessoal de Gringotts (hmp-banking + fallback espécie).');
    } catch (err) {
        logger.warn(`Não foi possível sincronizar moeda das lojas com Gringotts: ${err instanceof Error ? err.message : String(err)}`);
    }
}

function registerTelemetryHooks() {
    Events.on('hmp:banking:transaction', (payload) => {
        if (!ready || config.featureToggles?.enabled === false) return;
        auditedTransactions += 1;
        const tx = payload?.transaction || payload || {};
        const amount = Number(tx.amount || 0);
        const type = String(tx.type || '').toLowerCase();
        const charId = Number(tx.actorCharacterId || payload?.characterId || 0);
        if (type === 'credit' && charId > 0) {
            void addDailyMintedForChar(charId, amount);
        }
        const threshold = toPositiveInt(config.fiscal?.suspiciousCreditThreshold, 150);
        if (config.featureToggles?.auditHighValueCredits !== false && amount >= threshold && ViccsCore.audit?.record) {
            void ViccsCore.audit.record({
                resource: RESOURCE_NAME,
                action: 'economy.high_value_transaction',
                actorCharacterId: charId || null,
                actorName: String(tx.resource || 'banking'),
                targetCharacterId: charId || null,
                reason: `Movimentação de alto valor detectada (${amount} G, tipo=${type || 'n/a'})`,
                after: {
                    reference: tx.reference || null,
                    amount,
                    type,
                    resource: tx.resource || null,
                },
            }).catch(() => {});
        }
    });

    const onShopTx = (payload) => {
        if (!ready || config.featureToggles?.enabled === false) return;
        auditedTransactions += 1;
        const total = Number(payload?.transaction?.totalPrice || 0);
        const threshold = toPositiveInt(config.fiscal?.suspiciousCreditThreshold, 150);
        if (config.featureToggles?.auditHighValueCredits !== false && total >= threshold && ViccsCore.audit?.record) {
            void ViccsCore.audit.record({
                resource: RESOURCE_NAME,
                action: 'economy.high_value_shop_purchase',
                actorCharacterId: Number(payload?.transaction?.characterId || 0) || null,
                actorName: String(payload?.player?.nickname || 'Comércio'),
                reason: `Transação comercial de alto valor em '${payload?.transaction?.shopId || 'shop'}' (${total} G)`,
                after: payload?.transaction || null,
            }).catch(() => {});
        }
    };
    Events.on('hmp:shops:transaction', onShopTx);
    Events.on('hmp:shop:purchased', onShopTx);
    Events.on('hmp:shop:sold', onShopTx);
}

const catalogApi = Object.freeze({
    getConfig: () => JSON.parse(JSON.stringify(config)),
    getItemPrice: (itemId, fallback) => getItemPriceEntry(config, itemId, fallback),
    getQuestRewards: () => ({
        quest1Galleons: toPositiveInt(config.quests?.q1InstructionsStipendGalleons, 40),
        quest3Galleons: toPositiveInt(config.quests?.q3GringottsBagGalleons, 35),
    }),
    getSalary: (roleKey) => toPositiveInt(config.salaries?.[String(roleKey || '').trim()], 0),
    format: (amount) => formatGalleons(amount, config.currency),
    applyToQuestConfig: (questConfig) => applyEconomyToQuestConfig(questConfig, config),
    applyToNeedsConfig: (needsConfig) => applyEconomyToNeedsConfig(needsConfig, config),
});

const policyApi = Object.freeze({
    computeTransferFee: (amount) => computeTransferFee(amount, config.fiscal),
    computeStationFee: (baseFee) => computeStationFee(baseFee, config),
    computeRepairCost: (missingDurability, maxDurability, basePrice) => computeRepairCost(missingDurability, maxDurability, basePrice, config),
    computeNpcTaxedPrice: (basePrice) => computeNpcTaxedPrice(basePrice, config),
    evaluateDebitGuardrail: (amount, opts) => evaluateDebitGuardrail(amount, opts),
    evaluateMintGuardrail: (characterId, amount) => evaluateMintGuardrail(amount, getDailyMintedForChar(characterId), config.fiscal),
    debitWithGuardrail: (player, amount, opts = {}) => debitWithGuardrail(player, amount, opts),
    async getSummary(player) {
        let balance = null;
        if (player && Banking?.accounts?.personal) {
            try {
                const acc = await Banking.accounts.personal(player, config.currency?.id || 'galleons');
                if (acc) balance = Number(acc.balance ?? 0);
            } catch (_) {}
        }
        return buildEconomySummary(config, balance);
    },
    async creditWithGuardrail(player, amount, opts = {}) {
        const cleanAmount = toPositiveInt(amount, 0);
        if (!player || cleanAmount <= 0 || !Banking?.accounts?.personal || !Banking?.transactions?.credit) {
            return { ok: false, reason: 'Banco ou valor indisponível.' };
        }
        const char = Core.characters?.active?.(player);
        const charId = Number(char?.id || opts.characterId || 0);
        const currentDaily = charId > 0 ? await dailyMintStore.get(charId) : 0;
        const verdict = evaluateMintGuardrail(cleanAmount, currentDaily, config.fiscal);
        if (config.featureToggles?.enforceMintGuardrails !== false && !verdict.withinDailyCap && !opts.bypassCap) {
            return { ok: false, reason: 'Teto diário de emissão econômica atingido para este personagem.', verdict };
        }
        const ref = String(opts.reference || `viccs-economy:${charId || player.id}:${Date.now()}`);
        const existingTx = Banking.transactions.get ? await Banking.transactions.get(ref) : null;
        if (existingTx) {
            return { ok: true, idempotent: true, amount: cleanAmount, transaction: existingTx };
        }
        const account = await Banking.accounts.personal(player, config.currency?.id || 'galleons');
        const tx = await Banking.transactions.credit(account, cleanAmount, {
            resource: String(opts.resource || RESOURCE_NAME),
            reference: ref,
            memo: String(opts.memo || 'Crédito econômico autorizado'),
            actor: player,
        });
        if (charId > 0) await addDailyMintedForChar(charId, cleanAmount);
        return { ok: true, amount: cleanAmount, transaction: tx, verdict };
    },
});

function status() {
    const summary = buildEconomySummary(config, null);
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        currency: summary.currencyId,
        q1Stipend: summary.q1Stipend,
        q3StudentBag: summary.q3StudentBag,
        starterMaterialsCost: summary.starterMaterialsCost,
        trackedDailyMints: dailyMintStore.size(),
        dailyMintPersisted: dailyMintStore.isDbReady(),
        hotReloadActive: Boolean(overrideWatcher?.isRunning?.()),
        auditedTransactions,
        uptimeMs: Date.now() - startedAt,
    };
}

const coreIdentityCfg = (() => {
    try {
        return ViccsCore?.config?.load?.('viccs-core', {})?.identity || {};
    } catch (_) {
        return {};
    }
})();

const crystalsService = createCrystalsService({
    supabaseUrl: process.env.VICCS_SUPABASE_URL || coreIdentityCfg.supabaseUrl || '',
    serviceKey: process.env.VICCS_SUPABASE_SERVICE_KEY || coreIdentityCfg.supabaseServiceKey || '',
    timeoutMs: coreIdentityCfg.timeoutMs || 6000,
    logger,
    audit: ViccsCore?.audit,
});

const crystalsApi = Object.freeze({
    isConfigured: () => crystalsService.isConfigured(),
    resolvePlayerDiscordId: (player) => resolveServerDiscordId(player, ViccsCore),
    async getPlayerWallet(player, opts = {}) {
        const discordId = resolveServerDiscordId(player, ViccsCore);
        if (!discordId) {
            return { ok: false, code: 'discord_unlinked', reason: 'Jogador sem identidade Discord vinculada na sessão.' };
        }
        return crystalsService.getWalletSummary(discordId, opts);
    },
    async spendForPlayer(player, params = {}) {
        const discordId = resolveServerDiscordId(player, ViccsCore);
        if (!discordId) {
            return { ok: false, code: 'discord_unlinked', reason: 'Jogador sem identidade Discord vinculada na sessão.' };
        }
        const char = Core.characters?.active?.(player);
        return crystalsService.spendAuthoritative({
            ...params,
            discordId,
            characterId: params.characterId || char?.id || null,
        });
    },
    async creditIdempotent(params = {}) {
        return crystalsService.creditIdempotent(params);
    },
});

const gringottesRepo = (MySQL && typeof MySQL.query === 'function')
    ? createMysqlGringottesRepository({ mysql: MySQL, logger })
    : createMemoryGringottesRepository();

function sendGringottesNotify(player, opts = {}) {
    try {
        if (typeof ViccsUi?.notify?.send === 'function') {
            ViccsUi.notify.send(player, opts);
        } else if (typeof ViccsUi?.notify === 'function') {
            ViccsUi.notify(player, opts);
        }
    } catch (_) {}
}

function getAllConnectedPlayers() {
    try {
        if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function') {
            return PlayerManager.getAll();
        }
        if (typeof Core?.players?.all === 'function') {
            return Core.players.all();
        }
    } catch (_) {}
    return [];
}

function resolveItemMeta(itemId, source = 'custom') {
    const rawId = String(itemId || '').trim();
    if (!rawId) return null;
    const stripped = rawId.replace(/^native:/i, '').trim();
    const candidates = source === 'native' || /^native:/i.test(rawId)
        ? [rawId, `native:${stripped}`, stripped]
        : [rawId, stripped];

    // 1. Catálogo vivo de viccs-items (fonte única da verdade)
    try {
        const itemsApi = ViccsCore?.ecosystem?.getApi?.('viccs-items')
            || (ViccsCore?.safeImport ? ViccsCore.safeImport('viccs-items') : null)
            || Imports.get('viccs-items');
        const getter = typeof itemsApi?.catalog?.get === 'function'
            ? (k) => itemsApi.catalog.get(k)
            : (typeof itemsApi?.catalog?.resolve === 'function' ? (k) => itemsApi.catalog.resolve(k) : null);
        if (getter) {
            for (const cand of candidates) {
                const entry = getter(cand);
                if (entry && typeof entry === 'object') {
                    const label = String(entry.label || entry.title || '').trim() || null;
                    const name = String(entry.name || entry.label || cand).trim() || null;
                    const category = String(entry.category || '').trim() || null;
                    const icon = String(entry.icon || entry.image || '').trim() || null;
                    if (label || category || icon) {
                        return { label, name, category, icon };
                    }
                }
            }
        }
    } catch (_) {}

    // 2. Registro de itens do hmp-inventory
    try {
        const inv = Inventory || (ViccsCore?.safeImport ? ViccsCore.safeImport('hmp-inventory') : null);
        if (typeof inv?.items?.get === 'function') {
            for (const cand of candidates) {
                const def = inv.items.get(cand);
                if (def && typeof def === 'object') {
                    const label = String(def.label || '').trim() || null;
                    const name = String(def.name || def.label || cand).trim() || null;
                    const category = String(def.category || '').trim() || null;
                    const icon = String(def.icon || def.image || '').trim() || null;
                    if (label || category || icon) {
                        return { label, name, category, icon };
                    }
                }
            }
        }
    } catch (_) {}

    // 3. Fallback seguro do catálogo em disco (viccs-items/config/catalog.default.json)
    const fallbackCatalog = defaultResolveItemMeta(rawId, source, ViccsCore);
    if (fallbackCatalog) return fallbackCatalog;

    // 4. Fallback local de labels da economia (GRINGOTTES_ITEM_LABELS)
    for (const cand of candidates) {
        const label = GRINGOTTES_ITEM_LABELS[cand] || GRINGOTTES_ITEM_LABELS[cand.toLowerCase()];
        if (label) {
            return { label, name: cand, category: null, icon: null };
        }
    }
    return null;
}

const gringottesVault = createGringottesVaultService({
    repo: gringottesRepo,
    getConfig: () => config,
    core: Core,
    viccsCore: ViccsCore,
    viccsUi: ViccsUi,
    crystals: crystalsApi,
    inventoryBridge: () => ViccsUi?.inventoryGrid?.vaultBridge || ViccsUi?.inventoryGrid || null,
    resolveItemMeta,
    notify: sendGringottesNotify,
    events: Events,
    logger,
    getConnectedPlayers: getAllConnectedPlayers,
});

const marketRepo = (MySQL && typeof MySQL.query === 'function')
    ? createMysqlMarketRepository({ mysql: MySQL, logger })
    : createMemoryMarketRepository();

const marketBankingAdapter = createSyncedShopCurrencyProvider({
    resource: RESOURCE_NAME,
    currencyId: String(config.currency?.id || 'galleons'),
    label: String(config.currency?.pluralLabel || 'Galeões'),
    symbol: String(config.currency?.symbol || 'G '),
    banking: Banking,
    inventory: Inventory,
    events: Events,
    logger,
});

const marketService = createMarketService({
    repo: marketRepo,
    getConfig: () => config,
    getNpcPrice: (itemId) => getItemPriceEntry(config, itemId),
    core: Core,
    viccsCore: ViccsCore,
    viccsUi: ViccsUi,
    banking: marketBankingAdapter,
    inventoryBridge: () => ViccsUi?.inventoryGrid?.vaultBridge || ViccsUi?.inventoryGrid || null,
    resolveItemMeta,
    notify: sendGringottesNotify,
    events: Events,
    logger,
    getConnectedPlayers: getAllConnectedPlayers,
});

function parseClientPayload(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(String(raw));
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
        return {};
    }
}

function emitPlayerJson(player, eventName, payload) {
    if (!player || player.connected === false || typeof player.emit !== 'function') return;
    try {
        player.emit(eventName, JSON.stringify(payload));
    } catch (_) {}
}

function registerGringottesVaultKeyItem() {
    const inv = Inventory || (ViccsCore.safeImport ? ViccsCore.safeImport('hmp-inventory') : null) || Imports.get('hmp-inventory');
    const registerFn = inv?.items?.register;
    if (typeof registerFn !== 'function') {
        logger.warn('[gringottes] hmp-inventory items.register indisponível; chave gringottes_vault_key não registrada.');
        return false;
    }
    try {
        registerFn.call(inv.items, {
            name: 'gringottes_vault_key',
            aliases: ['chave_cofre_gringottes'],
            label: 'Chave do Cofre de Gringottes',
            description: 'Chave pessoal vinculada ao seu personagem. Exigida para abrir e movimentar seu cofre em Gringottes.',
            icon: 'fw://resources/viccs-ui/ui/assets/hl/items/UI_T_Quest_KeyOfAdmittance.png',
            category: 'Missão & Cartas',
            kind: 'item',
            weight: 0.05,
            maxStack: 1,
            unique: true,
            usable: false,
            consumable: false,
            soulbound: true,
            droppable: false,
            deletable: false,
            tradable: false,
            sellable: false,
            resource: RESOURCE_NAME,
        });
        logger.info('[gringottes] Item soulbound gringottes_vault_key registrado em hmp-inventory.');
        return true;
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/already owned|já existe|already registered|already exists|duplicate/i.test(msg)) {
            return true;
        }
        logger.warn(`[gringottes] Falha ao registrar gringottes_vault_key em hmp-inventory: ${msg}`);
        return false;
    }
}

function registerGringottesHandlers() {
    Events.on('viccs:characters:deleted', (payload) => {
        const charId = Number(payload?.characterId || 0);
        if (charId > 0) {
            void gringottesVault.handleCharacterDeleted(charId).catch((err) => {
                logger.warn(`[gringottes] Falha ao remover cofre de char deletado #${charId}: ${err instanceof Error ? err.message : String(err)}`);
            });
            void marketService.handleCharacterDeleted(charId).catch((err) => {
                logger.warn(`[market] Falha ao limpar dados de mercado de char deletado #${charId}: ${err instanceof Error ? err.message : String(err)}`);
            });
        }
    });

    Events.on('viccs:xp:changed', (payload) => {
        if (!ready) return;
        const charId = Number(payload?.characterId || 0);
        if (!charId) return;
        void gringottesVault.onPlayerLevelChanged(
            payload?.player || null,
            charId,
            payload?.levelBefore,
            payload?.levelAfter,
        ).catch(() => {});
    });

    const handleOpen = async (player, raw, forceInteractive = false, openOverlay = forceInteractive, opts = {}) => {
        const payload = parseClientPayload(raw);
        const fromNpc = opts?.fromNpc === true;
        const cfg = gringottesVault.getConfig();
        const dist = gringottesVault.checkNpcDistance(player);
        const readOnly = forceInteractive ? (!fromNpc && !dist.ok) : (payload.readOnly === true || (!fromNpc && !dist.ok));
        const res = await gringottesVault.getState(player, { readOnly, fromNpc });
        const requireKey = cfg.requireVaultKey !== false;

        if (openOverlay) {
            if (!res.ok) {
                if (res.message) {
                    sendGringottesNotify(player, {
                        title: cfg.access.npcName || 'Gringotts',
                        description: res.message,
                        tone: 'warning',
                        duration: 4500,
                    });
                }
                return;
            }
            if (requireKey && (!res.state?.opened || !res.state?.hasKey)) {
                const msg = !res.state?.opened
                    ? 'Você ainda não possui um cofre aberto nem uma Chave do Cofre. Fale com o banqueiro de Gringottes para emitir sua chave.'
                    : 'Você precisa portar sua Chave do Cofre de Gringottes na mochila para abrir o armazenamento.';
                sendGringottesNotify(player, {
                    title: 'Gringotts',
                    description: msg,
                    tone: 'warning',
                    duration: 4500,
                });
                logger.info(`[gringottes-diag] open_denied char=#${res.state?.characterId || 0} opened=${Boolean(res.state?.opened)} hasKey=${Boolean(res.state?.hasKey)} nearNpc=${Boolean(res.state?.nearNpc)}`);
                return;
            }
            emitPlayerJson(player, 'viccs:gringottes:open', res);
        } else {
            if (res.ok && requireKey && res.state?.opened && !res.state?.hasKey) {
                const msg = 'Você precisa portar sua Chave do Cofre de Gringottes na mochila para acessar o armazenamento.';
                emitPlayerJson(player, 'viccs:gringottes:result', {
                    action: 'getState',
                    ok: false,
                    code: 'vault_key_required',
                    message: msg,
                });
                emitPlayerJson(player, 'viccs:gringottes:close', {});
                sendGringottesNotify(player, { title: 'Gringotts', description: msg, tone: 'warning', duration: 4500 });
                return;
            }
            emitPlayerJson(player, 'viccs:gringottes:state', res);
        }
        if (forceInteractive && !dist.ok && res.ok) {
            sendGringottesNotify(player, {
                title: cfg.access.npcName || 'Ragnok',
                description: dist.message,
                tone: 'warning',
                duration: 4000,
            });
        }
    };

    if (typeof Events.onClient === 'function') {
        Events.onClient('viccs:gringottes:open', (player, raw) => { void handleOpen(player, raw, false, true); });
        Events.onClient('viccs:gringottes:interact', (player, raw) => { void handleOpen(player, raw, true, true); });
        Events.onClient('viccs:gringottes:getState', (player, raw) => { void handleOpen(player, raw, false, false); });

        Events.onClient('viccs:gringottes:openAccount', async (player, raw) => {
            const payload = parseClientPayload(raw);
            // Segurança: nunca aceita characterId nem distanceOverride vindos do cliente.
            const res = await gringottesVault.openAccount(player, { npcId: payload.npcId });
            emitPlayerJson(player, 'viccs:gringottes:result', { action: 'openAccount', ...res });
            if (res.state) emitPlayerJson(player, 'viccs:gringottes:state', { ok: true, state: res.state });
        });

        Events.onClient('viccs:gringottes:deposit', async (player, raw) => {
            const payload = parseClientPayload(raw);
            const res = await gringottesVault.deposit(player, {
                key: payload.key || payload.itemKey,
                quantity: payload.quantity,
                idempotencyKey: payload.idempotencyKey,
            });
            emitPlayerJson(player, 'viccs:gringottes:result', { action: 'deposit', ...res });
            if (res.state) emitPlayerJson(player, 'viccs:gringottes:state', { ok: true, state: res.state });
        });

        Events.onClient('viccs:gringottes:withdraw', async (player, raw) => {
            const payload = parseClientPayload(raw);
            const res = await gringottesVault.withdraw(player, {
                itemKey: payload.itemKey || payload.key,
                quantity: payload.quantity,
                idempotencyKey: payload.idempotencyKey,
            });
            emitPlayerJson(player, 'viccs:gringottes:result', { action: 'withdraw', ...res });
            if (res.state) emitPlayerJson(player, 'viccs:gringottes:state', { ok: true, state: res.state });
        });

        Events.onClient('viccs:gringottes:buyExpansion', async (player, raw) => {
            const payload = parseClientPayload(raw);
            const res = await gringottesVault.buyExpansion(player, {
                idempotencyKey: payload.idempotencyKey,
            });
            emitPlayerJson(player, 'viccs:gringottes:result', { action: 'buyExpansion', ...res });
            if (res.state) emitPlayerJson(player, 'viccs:gringottes:state', { ok: true, state: res.state });
        });

        Events.onClient('viccs:gringottes:close', (player) => {
            gringottesVault.closeNpcSession?.(player);
        });
    }

    if (typeof ViccsUi?.eye?.registerTargetProvider === 'function') {
        try {
            const dispose = ViccsUi.eye.registerTargetProvider({
                resource: RESOURCE_NAME,
                id: 'viccs_gringotts_counter',
                resolveTargets(player) {
                    const cfg = gringottesVault.getConfig();
                    if (!cfg.enabled) return [];
                    const dist = gringottesVault.checkNpcDistance(player);
                    if (!dist.ok) return [];
                    return [{
                        id: cfg.access.npcId,
                        label: `${cfg.access.npcName} — Cofre de Gringotts`,
                        subtitle: 'Abrir conta ou acessar seu cofre pessoal',
                        position: cfg.access.position,
                        distanceCm: dist.distanceCm,
                        actions: [
                            { id: 'open_vault', label: 'Falar com Ragnok' },
                        ],
                    }];
                },
                async execute(player) {
                    await handleOpen(player, {}, true);
                    return { ok: true };
                },
            });
            if (typeof dispose === 'function') disposers.push(dispose);
        } catch (err) {
            logger.warn(`[gringottes] Não foi possível registrar interação de Ragnok no Olho Mágico: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
}

function registerMarketHandlers() {
    if (typeof Events.onClient !== 'function') return;

    const resolveReadOnlyForClient = (player, payload) => {
        const hasNpcSess = marketService.checkNpcSessionAccess(player).ok;
        if (!hasNpcSess) return true;
        return payload?.readOnly === true || payload?.fromEsc === true;
    };

    // Segurança: nunca aceita characterId, fromNpc ou distanceOverride vindos do cliente.
    Events.onClient('viccs:market:open', async (player, raw) => {
        const payload = parseClientPayload(raw);
        const readOnly = resolveReadOnlyForClient(player, payload);
        const res = await marketService.getState(player, {
            readOnly,
            search: payload.search,
            category: payload.category,
            sort: payload.sort,
        });
        emitPlayerJson(player, 'viccs:market:open', res);
    });

    Events.onClient('viccs:market:getState', async (player, raw) => {
        const payload = parseClientPayload(raw);
        const readOnly = resolveReadOnlyForClient(player, payload);
        const res = await marketService.getState(player, {
            readOnly,
            search: payload.search,
            category: payload.category,
            sort: payload.sort,
        });
        emitPlayerJson(player, 'viccs:market:state', res);
    });

    Events.onClient('viccs:market:createListing', async (player, raw) => {
        const payload = parseClientPayload(raw);
        const res = await marketService.createListing(player, {
            key: payload.key || payload.itemKey,
            quantity: payload.quantity,
            unitPrice: payload.unitPrice,
            currency: payload.currency,
            idempotencyKey: payload.idempotencyKey,
        });
        emitPlayerJson(player, 'viccs:market:result', { action: 'createListing', ...res });
        if (res.state) emitPlayerJson(player, 'viccs:market:state', { ok: true, state: res.state });
    });

    Events.onClient('viccs:market:buyListing', async (player, raw) => {
        const payload = parseClientPayload(raw);
        const res = await marketService.buyListing(player, {
            listingId: payload.listingId,
            quantity: payload.quantity,
            expectedUnitPrice: payload.expectedUnitPrice,
            currency: payload.currency,
            idempotencyKey: payload.idempotencyKey,
        });
        emitPlayerJson(player, 'viccs:market:result', { action: 'buyListing', ...res });
        if (res.state) emitPlayerJson(player, 'viccs:market:state', { ok: true, state: res.state });
    });

    Events.onClient('viccs:market:cancelListing', async (player, raw) => {
        const payload = parseClientPayload(raw);
        const res = await marketService.cancelListing(player, {
            listingId: payload.listingId,
        });
        emitPlayerJson(player, 'viccs:market:result', { action: 'cancelListing', ...res });
        if (res.state) emitPlayerJson(player, 'viccs:market:state', { ok: true, state: res.state });
    });

    Events.onClient('viccs:market:claimDelivery', async (player, raw) => {
        const payload = parseClientPayload(raw);
        const res = await marketService.claimDelivery(player, {
            deliveryId: payload.deliveryId,
        });
        emitPlayerJson(player, 'viccs:market:result', { action: 'claimDelivery', ...res });
        if (res.state) emitPlayerJson(player, 'viccs:market:state', { ok: true, state: res.state });
    });

    Events.onClient('viccs:market:priceDiscovery', async (player, raw) => {
        const payload = parseClientPayload(raw);
        const res = await marketService.getPriceDiscovery(payload.itemId);
        emitPlayerJson(player, 'viccs:market:priceDiscovery', res);
    });

    Events.onClient('viccs:market:close', (player) => {
        marketService.closeNpcSession?.(player);
    });
}

Exports.register('catalog', catalogApi);
Exports.register('policy', policyApi);
Exports.register('crystals', crystalsApi);
Exports.register('gringottes', gringottesVault);
Exports.register('market', marketService);
Exports.register('status', status);

Events.on('resourceStart', async (name) => {
    if (name && name !== RESOURCE_NAME) return;
    registerGringottesVaultKeyItem();
    await dailyMintStore.init();
    await gringottesRepo.init();
    await marketRepo.init();
    startOverrideWatcher();
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    stopOverrideWatcher();
    while (disposers.length) {
        const fn = disposers.pop();
        try { fn(); } catch (_) {}
    }
});

try {
    registerTreasuryOrganization();
    registerSyncedShopCurrency();
    registerBookProvider();
    registerTelemetryHooks();
    registerGringottesVaultKeyItem();
    registerGringottesHandlers();
    registerMarketHandlers();
    ready = true;
    ViccsCore.registry?.register?.(RESOURCE_NAME, { version: RESOURCE_VERSION, priority: 35, status });
    Events.emit('viccs:economy:ready', {
        version: RESOURCE_VERSION,
        summary: buildEconomySummary(config, null),
    });
    const sum = buildEconomySummary(config, null);
    logger.info(`Inicializado com economia realista (Q1=${sum.q1Stipend}G, Q3=${sum.q3StudentBag}G, Materiais=${sum.starterMaterialsCost}G, Teto=${sum.dailyMintCap}G)`);
} catch (error) {
    logger.error(`Falha na inicialização: ${error instanceof Error ? error.message : String(error)}`);
}

