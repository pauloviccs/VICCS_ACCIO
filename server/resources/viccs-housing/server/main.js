// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Resource Entry Point
// Arquivo: server/main.js
// Instanced housing (VW 30000+houseId), server-authoritative
// layout, prop catalog (388+ real HL props), Hogsmeade shop,
// ACL, prestige score (sem Taca das Casas) e zero P2W.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const defaultConfig = require('../config/default.json');
const constants = require('../shared/constants');
const { createHousingCatalog } = require('./catalog');
const { createMysqlHousingRepository, createMemoryHousingRepository } = require('./database');
const permissions = require('./permissions');
const { createInstanceManager } = require('./instances');
const scoreEngine = require('./score');
const { createHousingService } = require('./service');
const { createHousingEconomy } = require('./economy');
const { createVillagesCatalog } = require('./villages');
const { createHousingMapBlips } = require('./map-blips');
const { registerHousingEvents } = require('./events');
const { registerHousingCommands } = require('./commands');
const { loadSanctuaryDefaults, resolveSanctuaryConfig, getTierQuota } = require('./sanctuaryConfig');
const { createSanctuaryDb, createMemorySanctuaryDb, SANCTUARY_LOCK_IDS } = require('./sanctuaryDb');
const { createSanctuaryService } = require('./sanctuaryService');
const { createSanctuaryAccess } = require('./sanctuaryAccess');
const { createSanctuaryRecipes } = require('./sanctuaryRecipes');
const sanctuaryScore = require('./sanctuaryScore');
const sanctuaryExpansions = require('./sanctuaryExpansions');

const logger = console;

function safeImport(name) {
    try {
        return Imports.get(name) || null;
    } catch (_) {
        return null;
    }
}

function loadMergedConfig() {
    const overridePath = path.resolve(process.cwd(), 'data', 'viccs-housing.json');
    try {
        if (fs.existsSync(overridePath)) {
            const raw = JSON.parse(fs.readFileSync(overridePath, 'utf8'));
            if (raw && typeof raw === 'object') {
                return {
                    ...defaultConfig,
                    ...raw,
                    featureToggles: { ...(defaultConfig.featureToggles || {}), ...(raw.featureToggles || {}) },
                    instancing: { ...(defaultConfig.instancing || {}), ...(raw.instancing || {}) },
                    hogsmeadeShop: { ...(defaultConfig.hogsmeadeShop || {}), ...(raw.hogsmeadeShop || {}) },
                    economy: { ...(defaultConfig.economy || {}), ...(raw.economy || {}) },
                    season: { ...(defaultConfig.season || {}), ...(raw.season || {}) },
                    commands: { ...(defaultConfig.commands || {}), ...(raw.commands || {}) },
                    map: { ...(defaultConfig.map || {}), ...(raw.map || {}) },
                };
            }
        }
    } catch (err) {
        logger.warn(`[viccs-housing] Falha ao ler override data/viccs-housing.json: ${err?.message || String(err)}`);
    }
    return defaultConfig;
}

const config = loadMergedConfig();
const catalog = createHousingCatalog();

let repository = null;
let instanceManager = null;
let housingService = null;
let housingEconomy = null;
let villagesCatalog = null;
let mapBlips = null;
let ready = false;

function buildNormalizedTiers() {
    const out = {};
    for (const [id, tier] of Object.entries(constants.HOUSING_TIERS || {})) {
        out[id] = {
            ...tier,
            id,
            name: tier.label,
            label: tier.label,
            rentPrice: tier.rentGalleons,
            buyPrice: tier.buyGalleons,
            rentGalleons: tier.rentGalleons,
            buyGalleons: tier.buyGalleons,
        };
    }
    return out;
}

async function openHub(player, opts = {}) {
    if (!player || !housingService) return { ok: false, code: 'housing_not_ready' };
    const payload = await housingService.getHubPayload(player, { houseId: opts?.houseId || null });
    player.emit?.('viccs:housing:hub:open', JSON.stringify(payload || {}));
    return { ok: true, payload };
}

async function openShop(player, opts = {}) {
    if (!player || !housingEconomy) return { ok: false, code: 'housing_not_ready' };
    const hub = await housingService.getHubPayload(player, { houseId: opts?.houseId || null });
    const shopItems = catalog.query({ shopOnly: true, limit: 250 });
    const cosmeticItems = catalog.query({ origin: 'cosmetic', limit: 100 });
    const resolvedHouseId = Number(opts?.houseId || hub?.house?.id || 0) || null;
    const [balanceGalleons, balanceCrystals, rawInventory] = await Promise.all([
        typeof housingEconomy.getPlayerGalleonsBalance === 'function'
            ? housingEconomy.getPlayerGalleonsBalance(player)
            : 0,
        typeof housingEconomy.getPlayerCrystalsBalance === 'function'
            ? housingEconomy.getPlayerCrystalsBalance(player)
            : 0,
        resolvedHouseId && typeof housingEconomy.listHouseInventory === 'function'
            ? housingEconomy.listHouseInventory(resolvedHouseId)
            : [],
    ]);
    const houseInventory = typeof housingEconomy.enrichHouseInventory === 'function'
        ? await housingEconomy.enrichHouseInventory(rawInventory)
        : rawInventory;
    const payload = {
        ok: true,
        shopLabel: 'Mercado de Mobílias · Hogsmeade',
        houseId: resolvedHouseId,
        balanceGalleons,
        balanceCrystals,
        items: Array.isArray(shopItems) ? shopItems : (shopItems?.items || []),
        cosmetics: Array.isArray(cosmeticItems) ? cosmeticItems : (cosmeticItems?.items || []),
        houseInventory,
        carpentryHooks: typeof housingEconomy.listCarpentryHooks === 'function' ? housingEconomy.listCarpentryHooks() : [],
        crystalPolicy: 'Cristais: apenas cosméticos',
    };
    player.emit?.('viccs:housing:shop:open', JSON.stringify(payload));
    return { ok: true, payload };
}

async function openDecorate(player, opts = {}) {
    if (!player || !housingService) return { ok: false, code: 'housing_not_ready' };
    const hub = await housingService.getHubPayload(player, { houseId: opts?.houseId || null });
    if (!hub?.house) {
        return { ok: false, code: 'no_house', message: 'Você ainda não possui uma moradia ativa.' };
    }
    player.emit?.('viccs:housing:decorate:open', JSON.stringify({
        ok: true,
        house: hub.house,
        tier: hub.tiers?.find((t) => t.id === hub.house.tierId) || hub.tiers?.[0] || null,
        layout: hub.layout || [],
        score: hub.score || { total: 0, breakdown: {} },
    }));
    return { ok: true };
}

async function openCatalog(player, opts = {}) {
    if (!player) return { ok: false, code: 'invalid_player' };
    const items = catalog.query({ limit: 250 });
    player.emit?.('viccs:housing:catalog:open', JSON.stringify({
        ok: true,
        items: Array.isArray(items) ? items : (items?.items || []),
        categories: catalog.getCategories(),
        sets: catalog.getSets(),
        ...opts,
    }));
    return { ok: true };
}

let sanctuaryConfig = resolveSanctuaryConfig(loadSanctuaryDefaults(), null);
let sanctuaryDb = null;
let sanctuaryService = null;
let sanctuaryAccess = null;
let sanctuaryRecipes = null;

function status() {
    const catSummary = catalog.summary();
    return {
        resource: constants.RESOURCE_NAME,
        version: constants.RESOURCE_VERSION,
        enabled: config?.featureToggles?.enabled !== false,
        ready,
        interiorMode: sanctuaryConfig?.interiorMode || 'legacy',
        sanctuaryAvailable: Boolean(sanctuaryService?.isAvailable?.()),
        sanctuaryLocksCount: SANCTUARY_LOCK_IDS.length,
        wallpaperFloorPromised: Boolean(sanctuaryConfig?.wallpaperFloorPromised),
        virtualWorldBase: Number(config?.instancing?.virtualWorldBase || constants.VIRTUAL_WORLD_BASE),
        storageKind: repository?.kind || 'none',
        catalogTotal: catSummary.total,
        shopItems: catSummary.shopEnabledCount,
        cosmeticItems: catSummary.byOrigin?.cosmetic || 0,
        expansionsCount: sanctuaryExpansions?.listCatalog?.()?.length || 0,
        activeInstances: instanceManager?.getActiveStats?.() || { activeHouses: 0, activeProps: 0, totalOccupants: 0 },
        villages: villagesCatalog?.summary?.() || null,
        mapBlipsCount: mapBlips?.getBlips?.()?.length || 0,
        houseCupIntegration: false,
    };
}

const sanctuaryApiBundle = {
    get config() { return sanctuaryConfig; },
    get db() { return sanctuaryDb; },
    get service() { return sanctuaryService; },
    get access() { return sanctuaryAccess; },
    get recipes() { return sanctuaryRecipes; },
    get score() { return sanctuaryScore; },
    get expansions() { return sanctuaryExpansions; },
    getTierQuota: (tierId) => getTierQuota(sanctuaryConfig, tierId),
    SANCTUARY_LOCK_IDS,
};

const housingApi = {
    get service() { return housingService; },
    get economy() { return housingEconomy; },
    get catalog() { return catalog; },
    get instances() { return instanceManager; },
    get villages() { return villagesCatalog; },
    get mapBlips() { return mapBlips; },
    get sanctuary() { return sanctuaryApiBundle; },
    openHub,
    openShop,
    openDecorate,
    openCatalog,
    status,
};

Exports.register('housing', housingApi);
Exports.register('catalog', catalog);
Exports.register('economy', { get: () => housingEconomy });
Exports.register('instances', { get: () => instanceManager });
Exports.register('villages', { get: () => villagesCatalog });
Exports.register('mapBlips', { get: () => mapBlips });
Exports.register('sanctuary', sanctuaryApiBundle);
Exports.register('openHub', openHub);
Exports.register('openShop', openShop);
Exports.register('openDecorate', openDecorate);
Exports.register('openCatalog', openCatalog);
Exports.register('status', status);

function createGalleonsCurrencyAdapter({ viccsEconomy, banking, inventory, currencyId = 'galleons' } = {}) {
    return {
        async balance(player) {
            if (!player) return 0;
            if (typeof viccsEconomy?.policy?.getSummary === 'function') {
                try {
                    const s = await viccsEconomy.policy.getSummary(player);
                    if (s && s.balance !== null && s.balance !== undefined && Number.isFinite(Number(s.balance))) {
                        return Math.max(0, Math.trunc(Number(s.balance)));
                    }
                } catch (_) {}
            }
            let bankBalance = 0;
            try {
                if (banking?.accounts?.personal) {
                    const acc = await banking.accounts.personal(player, currencyId);
                    if (acc) bankBalance = Math.max(0, Math.trunc(Number(acc.balance ?? 0)));
                }
            } catch (_) {}
            let cashBalance = 0;
            try {
                if (inventory?.inventory?.count) {
                    cashBalance = Math.max(0, Math.trunc(Number(await inventory.inventory.count(player, `native:${currencyId}`)) || 0));
                }
            } catch (_) {}
            return bankBalance + cashBalance;
        },
        async debit(player, amount, context = {}) {
            const needed = Math.max(0, Math.trunc(Number(amount) || 0));
            if (!player || needed <= 0) {
                return { ok: false, code: 'invalid_amount', message: 'Valor de débito inválido.' };
            }
            if (typeof viccsEconomy?.policy?.debitWithGuardrail === 'function') {
                const res = await viccsEconomy.policy.debitWithGuardrail(player, needed, {
                    currency: currencyId,
                    reference: context.reference,
                    memo: context.reason || 'Pagamento Housing',
                    resource: constants.RESOURCE_NAME,
                });
                if (res?.ok) return { ok: true, amount: needed, transaction: res.transaction || null };
                return {
                    ok: false,
                    code: res?.reason || 'insufficient_funds',
                    message: res?.error || res?.reason || 'Saldo insuficiente em Galeões.',
                };
            }
            if (banking?.accounts?.personal && banking?.transactions?.debit) {
                const acc = await banking.accounts.personal(player, currencyId);
                if (!acc || Number(acc.balance ?? 0) < needed) {
                    return { ok: false, code: 'insufficient_funds', message: 'Saldo insuficiente em Galeões.' };
                }
                await banking.transactions.debit(acc, needed, {
                    resource: constants.RESOURCE_NAME,
                    reference: context.reference,
                    memo: context.reason || 'Pagamento Housing',
                    actor: player,
                });
                return { ok: true, amount: needed };
            }
            return { ok: false, code: 'currency_provider_unavailable', message: 'Serviço bancário de Galeões indisponível.' };
        },
        async credit(player, amount, context = {}) {
            const cleanAmount = Math.max(0, Math.trunc(Number(amount) || 0));
            if (!player || cleanAmount <= 0) {
                return { ok: false, code: 'invalid_amount', message: 'Valor de crédito inválido.' };
            }
            if (typeof viccsEconomy?.policy?.creditWithGuardrail === 'function') {
                const res = await viccsEconomy.policy.creditWithGuardrail(player, cleanAmount, {
                    reference: context.reference,
                    memo: context.reason || 'Crédito Housing',
                    resource: constants.RESOURCE_NAME,
                    bypassCap: true,
                });
                if (res?.ok) return { ok: true, amount: cleanAmount, transaction: res.transaction || null };
                return { ok: false, code: res?.code || 'credit_failed', message: res?.reason || 'Falha ao creditar Galeões.' };
            }
            if (banking?.accounts?.personal && banking?.transactions?.credit) {
                const acc = await banking.accounts.personal(player, currencyId);
                if (!acc) return { ok: false, code: 'banking_unavailable', message: 'Conta bancária indisponível.' };
                await banking.transactions.credit(acc, cleanAmount, {
                    resource: constants.RESOURCE_NAME,
                    reference: context.reference,
                    memo: context.reason || 'Crédito Housing',
                    actor: player,
                });
                return { ok: true, amount: cleanAmount };
            }
            return { ok: false, code: 'currency_provider_unavailable', message: 'Serviço bancário de Galeões indisponível.' };
        },
    };
}

(async function init() {
    logger.log(`[viccs-housing] Inicializando v${constants.RESOURCE_VERSION} (VW base ${config?.instancing?.virtualWorldBase || 30000})...`);

    const hmpMysql = safeImport('hmp-mysql');
    const mysql = hmpMysql?.mysql || hmpMysql?.db || hmpMysql || null;
    const hmpBanking = safeImport('hmp-banking');
    const hmpInventory = safeImport('hmp-inventory');
    const viccsEconomy = safeImport('viccs-economy');
    const viccsCore = safeImport('viccs-core');
    const viccsUi = safeImport('viccs-ui');
    const viccsLifeskills = safeImport('viccs-lifeskills');

    if (mysql && typeof mysql.query === 'function') {
        const mysqlRepo = createMysqlHousingRepository({ mysql, logger });
        const ok = await mysqlRepo.init();
        repository = ok ? mysqlRepo : createMemoryHousingRepository();
        if (!ok) {
            logger.warn('[viccs-housing] Fallback para repositório em memória (MySQL indisponível).');
        }
        try {
            const sDb = createSanctuaryDb({ mysql, logger });
            const sOk = await sDb.initSchema();
            sanctuaryDb = sOk ? sDb : createMemorySanctuaryDb();
        } catch (err) {
            logger.warn(`[viccs-housing] Fallback de sanctuaryDb em memória: ${err?.message || String(err)}`);
            sanctuaryDb = createMemorySanctuaryDb();
        }
    } else {
        repository = createMemoryHousingRepository();
        sanctuaryDb = createMemorySanctuaryDb();
        logger.warn('[viccs-housing] hmp-mysql indisponível — usando repositório em memória.');
    }

    const sanctuaryDefaults = loadSanctuaryDefaults();
    sanctuaryConfig = resolveSanctuaryConfig(sanctuaryDefaults, config?.sanctuary || null);
    sanctuaryService = createSanctuaryService({
        db: sanctuaryDb,
        events: typeof Events !== 'undefined' ? Events : null,
        config: sanctuaryConfig,
        logger,
    });
    if (typeof sanctuaryService.attachEvents === 'function') {
        sanctuaryService.attachEvents();
    }

    const tiers = buildNormalizedTiers();
    instanceManager = createInstanceManager({
        worldObjectApi: typeof WorldObject !== 'undefined' ? WorldObject : null,
        logger,
        tiers,
        exteriorDefault: config?.instancing?.exteriorDefault || null,
        interiorAnchor: config?.instancing?.interiorAnchor || null,
        allowLegacyFallback: true,
    });

    const galleonsCurrencyAdapter = createGalleonsCurrencyAdapter({
        viccsEconomy,
        banking: hmpBanking,
        inventory: hmpInventory,
        currencyId: 'galleons',
    });

    sanctuaryAccess = createSanctuaryAccess({
        sanctuaryService,
        instanceManager,
        repository,
        config: sanctuaryConfig,
        exteriorDefault: config?.instancing?.exteriorDefault || null,
        logger,
    });
    sanctuaryRecipes = createSanctuaryRecipes({
        repository,
        economy: {
            debitGalleons: (player, amount, ctx) => galleonsCurrencyAdapter.debit(player, amount, ctx),
            refundGalleons: (player, amount, ctx) => galleonsCurrencyAdapter.credit(player, amount, ctx),
            getBalanceGalleons: (player) => galleonsCurrencyAdapter.balance(player),
        },
        logger,
    });

    if (typeof Events !== 'undefined' && typeof Events.on === 'function') {
        Events.on('playerJoin', async (player) => {
            try {
                const charId = Number(player?.characterId ?? player?.character_id ?? 0);
                if (sanctuaryRecipes && charId > 0) {
                    const unlocked = await sanctuaryRecipes.getPlayerUnlockedLocks(charId);
                    sanctuaryRecipes.syncPlayerLocks(player, unlocked);
                }
            } catch (_) {}
        });
        Events.on('playerDisconnect', async (player) => {
            try {
                if (sanctuaryAccess) await sanctuaryAccess.handleDisconnect(player);
            } catch (_) {}
        });
        Events.on('resourceStop', (resName) => {
            if (resName && resName !== constants.RESOURCE_NAME) return;
            try { sanctuaryService?.stop?.(); } catch (_) {}
        });
    }

    housingService = createHousingService({
        repository,
        catalog,
        instanceManager,
        sanctuaryAccess,
        sanctuaryService,
        getSanctuaryConfig: () => sanctuaryConfig,
        events: typeof Events !== 'undefined' ? Events : null,
        permissions,
        scoreEngine,
        config: {
            ...config,
            activeSeasonKey: config?.season?.activeSeasonKey || '2027-S1',
        },
        tiers,
        mysql,
        logger,
    });

    housingEconomy = createHousingEconomy({
        catalog,
        repository,
        currencyProvider: galleonsCurrencyAdapter,
        crystalsApi: viccsEconomy?.crystals || null,
        lifeskillsApi: viccsLifeskills || null,
        audit: viccsCore?.audit || null,
        config: {
            ...(config?.economy || {}),
            seasonKey: config?.season?.activeSeasonKey || '2027-S1',
        },
    });

    registerHousingEvents({
        housingService,
        housingEconomy,
        catalog,
        instanceManager,
        sanctuaryAccess,
        notify: viccsUi?.notify || null,
        logger,
    });

    const villagesOverridePath = path.resolve(process.cwd(), 'data', 'viccs-housing-villages.json');
    villagesCatalog = createVillagesCatalog({
        defaultPath: path.resolve(__dirname, '../config/villages.default.json'),
        overridePath: villagesOverridePath,
        logger,
    });
    villagesCatalog.load();

    mapBlips = createHousingMapBlips({
        getConfig: () => config,
        villagesCatalog,
        getBlipsApi: () => safeImport('hmp-blips'),
        events: typeof Events !== 'undefined' ? Events : null,
        logger,
    });

    // Hot-reload (5s) para overrides vindos do web_accio_adminDashboard (balance.manifest.json + aba Moradias)
    const dashboardOverridePath = path.resolve(process.cwd(), 'data', 'overrides', 'viccs-housing.json');
    registerHousingCommands({
        config,
        openHub,
        openShop,
        openDecorate,
        housingService,
        sanctuaryAccess,
        villagesCatalog,
        mapBlips,
        instanceManager,
        dashboardOverridePath,
        tiers,
        viccsCore,
        logger,
    });

    try { await mapBlips.syncAll(); } catch (_) {}

    let lastOverrideMtime = 0;
    let lastVillagesMtime = 0;
    function applyVillagesHotReload(force = false) {
        try {
            if (!fs.existsSync(villagesOverridePath)) return;
            const st = fs.statSync(villagesOverridePath);
            if (!force && st.mtimeMs <= lastVillagesMtime) return;
            lastVillagesMtime = st.mtimeMs;
            villagesCatalog?.load?.();
            if (mapBlips) void Promise.resolve(mapBlips.syncAll()).catch(() => {});
            logger.log('[viccs-housing] Hot-reload aplicado de data/viccs-housing-villages.json');
        } catch (err) {
            logger.warn(`[viccs-housing] Falha no hot-reload de vilarejos: ${err?.message || String(err)}`);
        }
    }
    function applyDashboardOverrides(force = false) {
        try {
            if (!fs.existsSync(dashboardOverridePath)) return;
            const st = fs.statSync(dashboardOverridePath);
            if (!force && st.mtimeMs <= lastOverrideMtime) return;
            lastOverrideMtime = st.mtimeMs;
            const ov = JSON.parse(fs.readFileSync(dashboardOverridePath, 'utf8'));
            if (!ov || typeof ov !== 'object') return;
            if (ov.featureToggles) Object.assign(config.featureToggles, ov.featureToggles);
            if (ov.economy) Object.assign(config.economy, ov.economy);
            if (ov.season) Object.assign(config.season, ov.season);
            if (ov.map) config.map = { ...(config.map || {}), ...ov.map };
            if (ov.instancing && typeof ov.instancing === 'object') {
                config.instancing = { ...(config.instancing || {}), ...ov.instancing };
                if (ov.instancing.interiorAnchor) {
                    config.instancing.interiorAnchor = { ...(config.instancing.interiorAnchor || {}), ...ov.instancing.interiorAnchor };
                }
                if (ov.instancing.exteriorDefault) {
                    config.instancing.exteriorDefault = { ...(config.instancing.exteriorDefault || {}), ...ov.instancing.exteriorDefault };
                }
            }
            if (ov.advantageCaps && scoreEngine.ADVANTAGE_CAPS) {
                config.advantageCaps = { ...(config.advantageCaps || {}), ...ov.advantageCaps };
            }
            if (ov.score) config.score = { ...(config.score || {}), ...ov.score };
            if (ov.sanctuary && typeof ov.sanctuary === 'object') {
                config.sanctuary = { ...(config.sanctuary || {}), ...ov.sanctuary };
                sanctuaryConfig = resolveSanctuaryConfig(sanctuaryDefaults, config.sanctuary);
                if (sanctuaryService && typeof sanctuaryService.updateConfig === 'function') {
                    sanctuaryService.updateConfig(sanctuaryConfig);
                }
            }
            if (ov.tiers && typeof ov.tiers === 'object') {
                for (const [tid, patch] of Object.entries(ov.tiers)) {
                    if (tiers[tid] && patch && typeof patch === 'object') {
                        Object.assign(tiers[tid], patch);
                        if (patch.rentGalleons !== undefined) tiers[tid].rentPrice = patch.rentGalleons;
                        if (patch.buyGalleons !== undefined) tiers[tid].buyPrice = patch.buyGalleons;
                        if (patch.interiorAnchor && typeof patch.interiorAnchor === 'object') {
                            tiers[tid].interiorAnchor = { ...(tiers[tid].interiorAnchor || {}), ...patch.interiorAnchor };
                        }
                    }
                }
            }
            if (instanceManager && typeof instanceManager.updateAnchors === 'function') {
                instanceManager.updateAnchors({
                    interiorAnchor: config.instancing?.interiorAnchor || null,
                    exteriorDefault: config.instancing?.exteriorDefault || null,
                    tiers,
                });
            }
            if (mapBlips) void Promise.resolve(mapBlips.syncAll()).catch(() => {});
            logger.log('[viccs-housing] Hot-reload aplicado de data/overrides/viccs-housing.json');
        } catch (err) {
            logger.warn(`[viccs-housing] Falha no hot-reload de overrides: ${err?.message || String(err)}`);
        }
    }
    applyDashboardOverrides(true);
    applyVillagesHotReload(true);
    const hotReloadTimer = setInterval(() => {
        applyDashboardOverrides(false);
        applyVillagesHotReload(false);
    }, 5000);
    if (typeof hotReloadTimer.unref === 'function') hotReloadTimer.unref();

    ready = true;
    const catSummary = catalog.summary();
    logger.log(`[viccs-housing] ✓ Pronto (${catSummary.total} props curados, ${catSummary.shopEnabledCount} na loja, repo=${repository.kind}, score=somente prestigio)`);
})();

