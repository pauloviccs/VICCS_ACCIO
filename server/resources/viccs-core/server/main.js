// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Core Ecosystem
// Arquivo: server/main.js
// Descrição: Entry point autoritativo do viccs-core
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const {
    loadLayeredConfig,
    loadCentralLocations,
    safeImportWith,
    createEraGate,
    createRegistry,
} = require('./service');
const { createDatabase } = require('./database');
const { createEventsBridge } = require('./events');
const { registerCommands } = require('./commands');
const { createTicketBridge } = require('./ticketBridge');
const { createRoleBridge } = require('./roleBridge');
const { createEcosystemBridge } = require('./ecosystemBridge');
const { createNoclipBridge } = require('./noclipBridge');
const { createXpService } = require('./xpService');
const { createNativeAdoptionBridge } = require('./nativeAdoptionBridge');
const { createBalanceApi } = require('./balanceManifest');

const RESOURCE_NAME = 'viccs-core';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const logger = Hmp.logger.create(RESOURCE_NAME);

let config;
try {
    config = loadLayeredConfig(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.error(`Erro ao carregar configuração, usando defaults: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}

const registry = createRegistry();
const eraGate = createEraGate(config.canonEra, config.featureToggles?.enforceEraGate !== false);
const database = createDatabase({
    mysql: MySQL,
    logger,
    auditMaxReasonLength: config.audit?.maxReasonLength || 240,
});
const ticketBridge = createTicketBridge({ core: Core, config, logger });
const roleBridge = createRoleBridge({
    core: Core,
    mysql: MySQL,
    ticketBridge,
    config,
    events: Events,
    logger,
});

const eventsBridge = createEventsBridge({
    events: Events,
    logger,
    eraGate,
    config,
    getOnlineCount: () => (typeof PlayerManager !== 'undefined' ? PlayerManager.getAll().length : 0),
});

let ready = false;
let lastError = '';

function safeImport(resourceName) {
    return safeImportWith((name) => Imports.get(name), resourceName);
}

const ecosystem = createEcosystemBridge({
    core: Core,
    events: Events,
    safeImport,
    auditApi: {
        record: (entry) => (config.featureToggles?.auditEnabled === false ? null : database.recordAudit(entry)),
    },
    ticketBridge,
    config,
    logger,
});

const noclipBridge = createNoclipBridge({
    events: Events,
    safeImport,
    listPlayers: () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function' ? PlayerManager.getAll() : []),
    resolvePlayer: (id) => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function' ? PlayerManager.getById(id) : null),
    logger,
});

const nativeAdoptionBridge = createNativeAdoptionBridge({
    events: Events,
    config: config.nativeAdoption,
    enabled: config.featureToggles?.enabled !== false && config.featureToggles?.nativeAdoptionEnabled !== false,
    logger,
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        lastError,
        era: eraGate.getState(),
        tickCount: eventsBridge.getTickCount(),
        registeredResources: registry.count(),
        ticketBridgeConfigured: ticketBridge.isConfigured(),
        ecosystem: ecosystem.summary(),
        nativeAdoption: nativeAdoptionBridge.getStats(),
        uptimeMs: Date.now() - startedAt,
    };
}

const configApi = Object.freeze({
    load(resourceName, resourceDefaults, options = {}) {
        return loadLayeredConfig(resourceName, resourceDefaults, options);
    },
    getCoreConfig() {
        return { ...config };
    },
});

const locationsApi = Object.freeze({
    load(defaults = {}, options = {}) {
        return loadCentralLocations(defaults, options);
    },
});

const eraApi = Object.freeze({
    get: () => eraGate.getState(),
    isAvailable: (entry) => eraGate.isAvailable(entry),
    async set(patch, actor = { name: 'Sistema' }, reason = 'Atualização de Era') {
        const before = eraGate.getState();
        const next = eraGate.setEra(patch);
        await database.saveEra(next);
        if (config.featureToggles?.auditEnabled !== false) {
            await database.recordAudit({
                resource: RESOURCE_NAME,
                action: 'era.updated',
                actorCharacterId: actor?.characterId || null,
                actorName: actor?.name || 'Sistema',
                reason,
                before,
                after: next,
            });
        }
        Events.emit('viccs:core:eraChanged', { before, after: next, timestamp: Date.now() });
        return next;
    },
});

const auditApi = Object.freeze({
    async record(entry) {
        if (config.featureToggles?.auditEnabled === false) return null;
        return await database.recordAudit(entry);
    },
    async listRecent(limit = 20, resourceFilter = null) {
        return await database.listRecentAudit(limit, resourceFilter);
    },
});

const registryApi = Object.freeze({
    register: (name, meta) => registry.register(name, meta),
    unregister: (name) => registry.unregister(name),
    setReady: (name, isReady) => registry.setReady(name, isReady),
    snapshot: () => registry.snapshot(),
});

const authApi = Object.freeze({
    isTicketBridgeConfigured: () => ticketBridge.isConfigured(),
    getVerifiedSession: (player) => ticketBridge.getVerifiedSession(player),
    previewLinkCode: (player, code) => ticketBridge.previewLinkCode(player, code),
    consumeLinkCode: (player, code, options) => ticketBridge.consumeLinkCodeForPlayer(player, code, options),
    redeemLinkCode: (player, code, options) => ticketBridge.redeemLinkCodeForPlayer(player, code, options),
});

const ecosystemApi = Object.freeze({
    refresh: (onlyName) => ecosystem.refresh(onlyName),
    getApi: (name) => ecosystem.getApi(name),
    capabilities: () => ecosystem.capabilities(),
    getPlayerContext: (player) => ecosystem.getPlayerContext(player),
    getPlayerBookSnapshot: (player) => ecosystem.getPlayerBookSnapshot(player),
    openService: (player, target, payload) => ecosystem.openService(player, target, payload),
    summary: () => ecosystem.summary(),
});

const rolesApi = Object.freeze({
    isSupabaseConfigured: () => roleBridge.isSupabaseConfigured(),
    resolvePlayerDiscordId: (player) => roleBridge.resolvePlayerDiscordId(player),
    fetchSupabaseUserRole: (discordId) => roleBridge.fetchSupabaseUserRole(discordId),
    syncPlayerRole: (player, opts) => roleBridge.syncPlayerRole(player, opts),
    setPlayerRole: (opts) => roleBridge.setPlayerRole(opts),
    getPlayerRoleInfo: (player) => roleBridge.getPlayerRoleInfo(player),
    listRoleOptions: () => roleBridge.listRoleOptions(),
});

const noclipApi = Object.freeze({
    enter: (player, source, options) => noclipBridge.enter(player, source, options),
    exit: (player, source, options) => noclipBridge.exit(player, source, options),
    confirmLanded: (player) => noclipBridge.confirmLanded(player),
    clearPlayer: (playerOrId, options) => noclipBridge.clearPlayer(playerOrId, options),
    isActive: (playerOrId) => noclipBridge.isActive(playerOrId),
    getSources: (playerOrId) => noclipBridge.getSources(playerOrId),
    listHiddenPlayerIds: () => noclipBridge.listHiddenPlayerIds(),
});

Exports.register('status', status);
Exports.register('registry', registryApi);
Exports.register('era', eraApi);
Exports.register('audit', auditApi);
Exports.register('config', configApi);
Exports.register('locations', locationsApi);
Exports.register('safeImport', safeImport);
Exports.register('auth', authApi);
Exports.register('ecosystem', ecosystemApi);
Exports.register('bridge', ecosystemApi);
Exports.register('roles', rolesApi);
const xpService = createXpService({
    database,
    events: Events,
    getProgressionApi: () => ecosystem.getApi('hmp-progression'),
    getPlayerByCharId: (charId) => {
        try {
            const list = typeof Player?.all === 'function' ? Player.all() : [];
            for (const p of list) {
                const active = Core?.characters?.active?.(p);
                if (Number(active?.id || 0) === Number(charId)) return p;
            }
        } catch (_) {}
        return null;
    },
    getActiveCharacterId: (player) => Number(Core?.characters?.active?.(player)?.id || 0),
    logger,
});

const xpApi = Object.freeze({
    get: (target) => xpService.get(target),
    grant: (opts) => xpService.grant(opts),
    history: (target, limit) => xpService.history(target, limit),
    getConfig: () => xpService.getConfig(),
    reloadConfig: () => xpService.reloadConfig(),
    computeLevel: (total) => xpService.computeLevel(total),
    xpRequiredForNextLevel: (lvl) => xpService.xpRequiredForNextLevel(lvl),
});

const balanceApi = createBalanceApi({ logger });

Exports.register('noclip', noclipApi);
Exports.register('xp', xpApi);
Exports.register('balance', balanceApi);

ticketBridge.registerWithCore();
ecosystem.registerListeners();
noclipBridge.registerListeners();
nativeAdoptionBridge.registerListeners();
Events.on('hmp:session:ready', (session) => {
    if (session?.player) void roleBridge.syncPlayerRole(session.player, { force: true });
});
Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player;
    if (player) void roleBridge.syncPlayerRole(player, { force: true });
});
Events.on('playerDisconnect', (player) => {
    ticketBridge.clearPlayer(player);
    roleBridge.clearPlayer(player);
    nativeAdoptionBridge.clearPlayer(player);
});

registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 20,
    enabled: config.featureToggles?.enabled !== false,
    ready: false,
    statusProvider: status,
});

eventsBridge.register();
registerCommands({
    hmp: Hmp,
    core: Core,
    registry,
    eraGate,
    database,
    config,
    events: Events,
    logger,
});

Events.on('resourceStop', (name) => {
    if (!name || name === RESOURCE_NAME) {
        noclipBridge.cleanupAll();
        nativeAdoptionBridge.cleanupAll();
        eventsBridge.stopTick();
        ready = false;
        registry.setReady(RESOURCE_NAME, false);
        logger.info('viccs-core encerrado');
        return;
    }
    registry.unregister(name);
});

Events.on('resourceStart', async (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (config.featureToggles?.enabled === false) {
        logger.warn('viccs-core desabilitado via featureToggles.enabled = false');
        return;
    }

    try {
        await database.init();
        const persistedEra = await database.loadOrSeedEra(eraGate.getState());
        eraGate.setEra(persistedEra);
        eventsBridge.startTick();
        ready = true;
        registry.setReady(RESOURCE_NAME, true);
        logger.info(`Inicializado com sucesso (Era: ${persistedEra.eraId} / ${persistedEra.academicYear})`);
    } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        ready = false;
        logger.error(`Falha na inicialização: ${lastError}`);
        throw error;
    }
});

