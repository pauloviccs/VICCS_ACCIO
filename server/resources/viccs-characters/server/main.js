// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Characters Extension Entry Point
// Arquivo: server/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const defaultConfig = require('../config/default.json');
const balanceManifest = require('../config/balance.manifest.json');
const { resolveWandHandle, normalizeIngameWandModel, resolveHeightPreset } = require('./service');
const {
    loadWardrobeConfig,
    filterWardrobeCatalog,
    sanitizeCreatorWardrobeSelection,
} = require('./wardrobeService');
const { createDatabase } = require('./database');
const { createSupabaseBridge } = require('./supabaseBridge');
const { createHandlers } = require('./handlers');
const { registerCommands } = require('./commands');

const RESOURCE_NAME = 'viccs-characters';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const Houses = Imports.get('hmp-houses');
const ViccsCore = Imports.get('viccs-core');
const ViccsUI = Imports.get('viccs-ui');
const logger = Hmp.logger.create(RESOURCE_NAME);

let config;
try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function safeAssignPlain(target, source) {
    const out = target && typeof target === 'object' && !Array.isArray(target) ? { ...target } : {};
    if (!source || typeof source !== 'object' || Array.isArray(source)) return out;
    for (const [key, value] of Object.entries(source)) {
        if (UNSAFE_KEYS.has(key)) continue;
        if (
            value
            && typeof value === 'object'
            && !Array.isArray(value)
            && out[key]
            && typeof out[key] === 'object'
            && !Array.isArray(out[key])
        ) {
            out[key] = safeAssignPlain(out[key], value);
        } else if (Array.isArray(value)) {
            out[key] = value.slice();
        } else {
            out[key] = value;
        }
    }
    return out;
}

function loadRuntimeDataOverride() {
    const candidates = [
        path.resolve(process.cwd(), 'data', `${RESOURCE_NAME}.json`),
        path.resolve(__dirname, '..', '..', '..', 'data', `${RESOURCE_NAME}.json`),
    ];
    let loadedFile = null;
    let parsed = null;
    for (const candidate of candidates) {
        try {
            if (!fs.existsSync(candidate)) continue;
            const raw = fs.readFileSync(candidate, 'utf8');
            const obj = JSON.parse(raw);
            if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                loadedFile = candidate;
                parsed = obj;
                break;
            }
        } catch (error) {
            logger.warn(`Falha ao ler override ${candidate}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    const nextConfig = { ...(config || {}) };
    if (parsed) {
        if (parsed.featureToggles && typeof parsed.featureToggles === 'object' && !Array.isArray(parsed.featureToggles)) {
            nextConfig.featureToggles = safeAssignPlain(nextConfig.featureToggles, parsed.featureToggles);
        }
        if (parsed.supabase && typeof parsed.supabase === 'object' && !Array.isArray(parsed.supabase)) {
            nextConfig.supabase = safeAssignPlain(nextConfig.supabase, parsed.supabase);
        }
        if (parsed.whitelist && typeof parsed.whitelist === 'object' && !Array.isArray(parsed.whitelist)) {
            nextConfig.whitelist = safeAssignPlain(nextConfig.whitelist, parsed.whitelist);
        }
    }

    const envUrl = String(process.env.VICCS_SUPABASE_URL || '').trim();
    const envKey = String(process.env.VICCS_SUPABASE_SERVICE_KEY || '').trim();
    if (envUrl || envKey) {
        nextConfig.supabase = safeAssignPlain(nextConfig.supabase, {
            ...(envUrl ? { url: envUrl } : {}),
            ...(envKey ? { serviceRoleKey: envKey } : {}),
        });
    }

    config = nextConfig;
    const toggles = config.featureToggles || {};
    const supa = config.supabase || {};
    logger.info(
        `Config de segurança carregada (override=${loadedFile ? path.basename(loadedFile) : 'none'}, `
        + `supabaseSync=${Boolean(toggles.supabaseSync)}, `
        + `requireCreationCode=${toggles.requireCreationCode !== false}, `
        + `requireWhitelistVerification=${toggles.requireWhitelistVerification === true}, `
        + `allowAssertedDiscordInDev=${Boolean(toggles.allowAssertedDiscordInDev)}, `
        + `hasUrl=${Boolean(supa.url)}, hasKey=${Boolean(supa.serviceRoleKey)})`,
    );
}

loadRuntimeDataOverride();

let balanceWatcher = null;

function mergeCreatorBackdropOverride(overrideData = null) {
    const baseBackdrop = defaultConfig.creatorBackdrop && typeof defaultConfig.creatorBackdrop === 'object'
        ? defaultConfig.creatorBackdrop
        : {};
    if (!ViccsCore.balance?.resolveManifestConfig) {
        return config.creatorBackdrop;
    }
    try {
        const resolved = ViccsCore.balance.resolveManifestConfig({
            manifest: balanceManifest,
            defaultConfig: { creatorBackdrop: baseBackdrop },
            overrideData: overrideData && typeof overrideData === 'object' ? overrideData : null,
            logger,
        });
        if (resolved?.effective?.creatorBackdrop && typeof resolved.effective.creatorBackdrop === 'object') {
            // Merge SOMENTE em creatorBackdrop — nunca sobrescreve credenciais/toggles de supabase, webhooks ou featureToggles.
            config.creatorBackdrop = resolved.effective.creatorBackdrop;
        }
    } catch (error) {
        logger.warn(`Erro ao aplicar override em creatorBackdrop de ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    }
    return config.creatorBackdrop;
}

function loadInitialBackdropOverride() {
    if (!ViccsCore.balance?.loadWithManifest) return;
    try {
        const loaded = ViccsCore.balance.loadWithManifest({
            manifest: balanceManifest,
            defaultConfig: { creatorBackdrop: config.creatorBackdrop || defaultConfig.creatorBackdrop || {} },
        });
        if (loaded?.effective?.creatorBackdrop && typeof loaded.effective.creatorBackdrop === 'object') {
            // Merge SOMENTE em creatorBackdrop — preserva integralmente config.supabase e demais campos.
            config.creatorBackdrop = loaded.effective.creatorBackdrop;
        }
    } catch (error) {
        logger.warn(`Fallback de balance override em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function startBalanceWatcher() {
    if (balanceWatcher || !ViccsCore.balance?.createOverrideWatcher || !ViccsCore.balance?.resolveOverridesDir) return;
    balanceWatcher = ViccsCore.balance.createOverrideWatcher({
        overridesDir: ViccsCore.balance.resolveOverridesDir(),
        overrideFile: balanceManifest.overrideFile,
        intervalMs: 5000,
        manifest: balanceManifest,
        onReload: ({ exists, data }) => {
            const next = mergeCreatorBackdropOverride(exists ? data : null);
            logger.info(`Hot-reload ${balanceManifest.overrideFile} aplicado em creatorBackdrop (areaId=${next?.areaId}, regionId=${next?.regionId || ''}, x=${next?.x}, y=${next?.y}, z=${next?.z}, yaw=${next?.yaw})`);
        },
    });
    balanceWatcher.start();
}

function stopBalanceWatcher() {
    if (!balanceWatcher) return;
    try { balanceWatcher.stop(); } catch (_) {}
    balanceWatcher = null;
}

loadInitialBackdropOverride();

const wardrobeConfig = loadWardrobeConfig({ configLoader: ViccsCore.config.load });
const filteredWardrobe = filterWardrobeCatalog(wardrobeConfig);

const database = createDatabase({ mysql: MySQL, logger });
const supabaseBridge = createSupabaseBridge({ config, logger });
const handlers = createHandlers({
    hmp: Hmp,
    core: Core,
    houses: Houses,
    viccsCore: ViccsCore,
    viccsUi: ViccsUI,
    database,
    supabaseBridge,
    config,
    wardrobeCatalog: filteredWardrobe,
    events: Events,
    logger,
});

let ready = false;
let lastError = '';

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        lastError,
        supabaseConfigured: supabaseBridge.isConfigured(),
        wandFamilies: Array.isArray(config.wandHandles) ? config.wandHandles.length : 0,
        uptimeMs: Date.now() - startedAt,
    };
}

const profilesApi = Object.freeze({
    get: (characterId) => database.getProfile(characterId),
    upsert: (characterId, data) => database.upsertProfile(characterId, data),
    openSheet: (player, tab = 'sheet') => handlers.openSheetForPlayer(player, tab),
    openLinkModal: (player) => handlers.openLinkModal(player),
});

const wandsApi = Object.freeze({
    get: (characterId) => database.getWand(characterId),
    listHandles: () => (config.wandHandles || []).slice(),
    resolveHandle: (handleId) => resolveWandHandle(handleId, config.wandHandles),
    set: (characterId, wand) => database.upsertWand(characterId, wand),
    async saveIngameModel(characterId, model = {}) {
        const current = await database.getWand(characterId);
        const clean = normalizeIngameWandModel(model, current || config.defaults?.defaultWand || {});
        return await database.saveIngameWandModel(characterId, {
            ...clean,
            fallbackHandleId: config.defaults?.defaultWand?.handleId || 'imperial-brown-gold',
        });
    },
    async applyStyleToPlayer(player, styleId) {
        const cleanStyle = String(styleId || '').trim();
        if (!player || !cleanStyle || typeof player.wand?.setStyle !== 'function') return false;
        try {
            const ret = player.wand.setStyle(cleanStyle, () => {});
            if (ret && typeof ret.then === 'function') await ret;
            return true;
        } catch (_) {
            return false;
        }
    },
});

const syncApi = Object.freeze({
    isConfigured: () => supabaseBridge.isConfigured(),
    isCreationCodeRequired: () => handlers.isCreationCodeRequired(),
    checkCanCreate: (player) => handlers.checkCanCreate(player),
    prepareCreate: (player) => handlers.prepareCreationForPlayer(player),
    verifyCreatorCode: (player, code) => handlers.verifyCreatorCodeForPlayer(player, code),
    syncPlayer: async (player) => {
        const session = Core.sessions.get(player);
        const character = Core.characters.active(player);
        if (!session || !character) return null;
        return await handlers.ensureCharacterData(session, character);
    },
    reapplyHouseRobes: (player, options = {}) => handlers.applyHouseRobesForPlayer(player, options?.house || null, options),
    getHouseRobeItems: () => [
        config.houseRobes?.outfitItemId || 'Outfit_001_Basic',
        config.houseRobes?.unaffiliatedOutfitItemId || 'Outfit_003_Basic',
        config.houseRobes?.backItemId || 'Back_001_Basic',
    ],
    syncStatusesNow: (source = 'api') => handlers.syncApplicationStatusesAndWebhooks({ source }),
    updateApplicationStatus: (params) => handlers.setApplicationStatusByAdmin(params),
    resetCreation: (targetPlayer, options = {}) => handlers.resetCreationForPlayer(targetPlayer, options),
});

const wardrobeApi = Object.freeze({
    getCatalog: () => ({
        initialStats: { ...filteredWardrobe.initialStats },
        defaults: { ...filteredWardrobe.defaults },
        categories: filteredWardrobe.categories,
    }),
    getInitialStats: () => ({ ...filteredWardrobe.initialStats }),
    sanitizeSelection: (raw) => sanitizeCreatorWardrobeSelection(raw, filteredWardrobe),
    syncGearSnapshot: (player, character = null, options = {}) => handlers.syncPlayerGearAndLookSnapshot(player, character, options),
    captureStealthAppearance: (player, options = {}) => handlers.captureStealthAppearance(player, options),
    restoreStealthAppearance: (player, options = {}) => handlers.restoreStealthAppearance(player, options),
});

const heightsApi = Object.freeze({
    getConfig: () => handlers.getHeightConfig(),
    resolve: (rawPresetOrScale) => resolveHeightPreset(rawPresetOrScale, config.heightPresets),
    getPreset: (characterId) => handlers.readCharacterHeightPreset(characterId),
    setPreset: (player, presetOrScale) => handlers.setCharacterHeightPreset(player, presetOrScale),
    applyToPlayer: (player, presetOrScale) => handlers.applyHeightScaleToPlayer(player, presetOrScale),
    openPicker: (player, options = {}) => handlers.openHeightPickerForPlayer(player, options),
});

Exports.register('profiles', profilesApi);
Exports.register('wands', wandsApi);
Exports.register('sync', syncApi);
Exports.register('wardrobe', wardrobeApi);
Exports.register('heights', heightsApi);
Exports.register('status', status);

ViccsCore.registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 30,
    enabled: config.featureToggles?.enabled !== false,
    ready: false,
    statusProvider: status,
});

handlers.registerEvents();
registerCommands({
    hmp: Hmp,
    core: Core,
    viccsCore: ViccsCore,
    handlers,
    config,
    events: Events,
    logger,
});

Events.on('resourceStop', (name) => {
    if (!name || name === RESOURCE_NAME) {
        stopBalanceWatcher();
        try {
            handlers.cleanupAllCreatorBackdrops('resourceStop');
        } catch (err) {
            logger.warn(`Erro ao restaurar creatorBackdrops no resourceStop: ${err instanceof Error ? err.message : String(err)}`);
        }
        ready = false;
        ViccsCore.registry.setReady(RESOURCE_NAME, false);
    }
});

Events.on('resourceStart', async (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (config.featureToggles?.enabled === false) {
        logger.warn('viccs-characters desabilitado via featureToggles.enabled = false');
        return;
    }

    try {
        await database.init();
        startBalanceWatcher();
        ready = true;
        ViccsCore.registry.setReady(RESOURCE_NAME, true);
        logger.info(`Inicializado com sucesso (${config.wandHandles?.length || 0} familias de varinha)`);
    } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        ready = false;
        logger.error(`Falha na inicialização: ${lastError}`);
        throw error;
    }
});

