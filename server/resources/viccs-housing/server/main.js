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
    const balanceGalleons = typeof housingEconomy.getPlayerGalleonsBalance === 'function'
        ? await housingEconomy.getPlayerGalleonsBalance(player)
        : 0;
    const houseInventory = resolvedHouseId && typeof housingEconomy.listHouseInventory === 'function'
        ? await housingEconomy.listHouseInventory(resolvedHouseId)
        : [];
    const payload = {
        ok: true,
        shopLabel: 'Mercado de Mobílias · Hogsmeade',
        houseId: resolvedHouseId,
        balanceGalleons,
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

function status() {
    const catSummary = catalog.summary();
    return {
        resource: constants.RESOURCE_NAME,
        version: constants.RESOURCE_VERSION,
        enabled: config?.featureToggles?.enabled !== false,
        ready,
        virtualWorldBase: Number(config?.instancing?.virtualWorldBase || constants.VIRTUAL_WORLD_BASE),
        storageKind: repository?.kind || 'none',
        catalogTotal: catSummary.total,
        shopItems: catSummary.shopEnabledCount,
        cosmeticItems: catSummary.byOrigin?.cosmetic || 0,
        activeInstances: instanceManager?.getActiveStats?.() || { activeHouses: 0, activeProps: 0, totalOccupants: 0 },
        villages: villagesCatalog?.summary?.() || null,
        mapBlipsCount: mapBlips?.getBlips?.()?.length || 0,
        houseCupIntegration: false,
    };
}

const housingApi = {
    get service() { return housingService; },
    get economy() { return housingEconomy; },
    get catalog() { return catalog; },
    get instances() { return instanceManager; },
    get villages() { return villagesCatalog; },
    get mapBlips() { return mapBlips; },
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
Exports.register('openHub', openHub);
Exports.register('openShop', openShop);
Exports.register('openDecorate', openDecorate);
Exports.register('openCatalog', openCatalog);
Exports.register('status', status);

(async function init() {
    logger.log(`[viccs-housing] Inicializando v${constants.RESOURCE_VERSION} (VW base ${config?.instancing?.virtualWorldBase || 30000})...`);

    const hmpMysql = safeImport('hmp-mysql');
    const mysql = hmpMysql?.mysql || hmpMysql?.db || hmpMysql || null;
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
    } else {
        repository = createMemoryHousingRepository();
        logger.warn('[viccs-housing] hmp-mysql indisponível — usando repositório em memória.');
    }

    const tiers = buildNormalizedTiers();
    instanceManager = createInstanceManager({
        worldObjectApi: typeof WorldObject !== 'undefined' ? WorldObject : null,
        logger,
        tiers,
        exteriorDefault: config?.instancing?.exteriorDefault || null,
        interiorAnchor: config?.instancing?.interiorAnchor || null,
    });

    housingService = createHousingService({
        repository,
        catalog,
        instanceManager,
        permissions,
        scoreEngine,
        config: {
            ...config,
            activeSeasonKey: config?.season?.activeSeasonKey || '2027-S1',
        },
        tiers,
        logger,
    });

    housingEconomy = createHousingEconomy({
        catalog,
        repository,
        currencyProvider: viccsEconomy?.policy?.currencyProvider || null,
        crystalsApi: viccsEconomy?.crystals || null,
        lifeskillsApi: viccsLifeskills || null,
        audit: viccsCore?.audit || null,
        config: config?.economy || {},
    });

    registerHousingEvents({
        housingService,
        housingEconomy,
        catalog,
        instanceManager,
        notify: viccsUi?.notify || null,
        logger,
    });

    villagesCatalog = createVillagesCatalog({
        defaultPath: path.resolve(__dirname, '../config/villages.default.json'),
        overridePath: path.resolve(process.cwd(), 'data', 'viccs-housing-villages.json'),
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

    registerHousingCommands({
        config,
        openHub,
        openShop,
        openDecorate,
        villagesCatalog,
        mapBlips,
        viccsCore,
        logger,
    });

    try { await mapBlips.syncAll(); } catch (_) {}

    // Hot-reload (5s) para overrides vindos do web_accio_adminDashboard (balance.manifest.json)
    const dashboardOverridePath = path.resolve(process.cwd(), 'data', 'overrides', 'viccs-housing.json');
    let lastOverrideMtime = 0;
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
            if (ov.advantageCaps && scoreEngine.ADVANTAGE_CAPS) {
                config.advantageCaps = { ...(config.advantageCaps || {}), ...ov.advantageCaps };
            }
            if (ov.score) config.score = { ...(config.score || {}), ...ov.score };
            if (ov.tiers && typeof ov.tiers === 'object') {
                for (const [tid, patch] of Object.entries(ov.tiers)) {
                    if (tiers[tid] && patch && typeof patch === 'object') {
                        Object.assign(tiers[tid], patch);
                        if (patch.rentGalleons !== undefined) tiers[tid].rentPrice = patch.rentGalleons;
                        if (patch.buyGalleons !== undefined) tiers[tid].buyPrice = patch.buyGalleons;
                    }
                }
            }
            if (mapBlips) void Promise.resolve(mapBlips.syncAll()).catch(() => {});
            logger.log('[viccs-housing] Hot-reload aplicado de data/overrides/viccs-housing.json');
        } catch (err) {
            logger.warn(`[viccs-housing] Falha no hot-reload de overrides: ${err?.message || String(err)}`);
        }
    }
    applyDashboardOverrides(true);
    const hotReloadTimer = setInterval(() => applyDashboardOverrides(false), 5000);
    if (typeof hotReloadTimer.unref === 'function') hotReloadTimer.unref();

    ready = true;
    const catSummary = catalog.summary();
    logger.log(`[viccs-housing] ✓ Pronto (${catSummary.total} props curados, ${catSummary.shopEnabledCount} na loja, repo=${repository.kind}, score=somente prestigio)`);
})();

