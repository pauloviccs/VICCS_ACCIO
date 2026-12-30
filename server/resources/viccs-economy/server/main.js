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

            let balance = null;
            let accountNumber = 'N/D';
            try {
                if (Banking?.accounts?.personal) {
                    const acc = await Banking.accounts.personal(player, config.currency?.id || 'galleons');
                    if (acc) {
                        balance = Number(acc.balance ?? 0);
                        accountNumber = String(acc.number || 'Pessoal');
                    }
                }
            } catch (_) {}

            const summary = buildEconomySummary(config, balance);
            const sicklesPerG = Number(config.currency?.subunits?.sicklesPerGalleon || 17);
            const knutsPerS = Number(config.currency?.subunits?.knutsPerSickle || 29);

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
                actions: [],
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

Exports.register('catalog', catalogApi);
Exports.register('policy', policyApi);
Exports.register('crystals', crystalsApi);
Exports.register('status', status);

Events.on('resourceStart', async (name) => {
    if (name && name !== RESOURCE_NAME) return;
    await dailyMintStore.init();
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

