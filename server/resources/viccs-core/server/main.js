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
const { createRestartControl } = require('./restartControl');
const { createDownedService, createMysqlDownedRepository } = require('./downedService');
const { createMobHealthStateTracker } = require('./mobHealthState');
const { createDamageNumberService } = require('./damageNumberService');
const { createCalendarService } = require('./calendarService');
const { createPostureService } = require('./posture-service');

const RESOURCE_NAME = 'viccs-core';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const logger = Hmp.logger.create(RESOURCE_NAME);

const fs = require('fs');
const path = require('path');

let config;
try {
    config = loadLayeredConfig(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.error(`Erro ao carregar configuração, usando defaults: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}

// loadLayeredConfig() retorna antes de ler data/viccs-core.json quando existe balance.manifest.json.
// Mescla explicitamente identity (ticketBridge) e featureToggles de data/viccs-core.json (sem expor no Dashboard).
(function mergeRuntimeCoreSecrets() {
    const candidates = [
        path.resolve(process.cwd(), 'data', `${RESOURCE_NAME}.json`),
        path.resolve(__dirname, '..', '..', '..', 'data', `${RESOURCE_NAME}.json`),
    ];
    let loadedFile = null;
    for (const candidate of candidates) {
        try {
            if (!fs.existsSync(candidate)) continue;
            const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
            if (parsed.identity && typeof parsed.identity === 'object' && !Array.isArray(parsed.identity)) {
                config = { ...config, identity: { ...(config.identity || {}), ...parsed.identity } };
            }
            if (parsed.featureToggles && typeof parsed.featureToggles === 'object' && !Array.isArray(parsed.featureToggles)) {
                config = { ...config, featureToggles: { ...(config.featureToggles || {}), ...parsed.featureToggles } };
            }
            loadedFile = candidate;
            break;
        } catch (err) {
            logger.warn(`Falha ao ler override ${candidate}: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    const id = config.identity || {};
    const hasUrl = Boolean(String(process.env.VICCS_SUPABASE_URL || id.supabaseUrl || '').trim());
    const hasKey = Boolean(String(process.env.VICCS_SUPABASE_SERVICE_KEY || id.supabaseServiceKey || '').trim());
    logger.info(
        `Identity carregada (override=${loadedFile ? path.basename(loadedFile) : 'none'}, `
        + `ticketValidation=${Boolean(id.supabaseTicketValidation)}, hasUrl=${hasUrl}, hasKey=${hasKey})`,
    );
})();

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
    onOutcome: (out) => {
        if (!out || !out.player) return;
        if (out.outcome === 'adopted') {
            Events.emit('viccs:loot:collected', {
                player: out.player,
                source: 'native',
                adoptionId: out.adoptionId,
                items: [{ itemId: out.itemId, count: out.count }],
                revision: out.revision,
                sequence: out.sequence,
                reason: out.reason,
                ts: out.ts,
            });
            return;
        }
        if (out.outcome === 'rejected' || out.outcome === 'error') {
            Events.emit('viccs:loot:collectFailed', {
                player: out.player,
                source: 'native',
                itemId: out.itemId,
                holder: out.holder,
                count: out.count,
                reason: out.reason,
                detail: out.detail,
                errorCode: out.errorCode,
                ts: out.ts,
            });
        }
    },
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
            const list = (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function')
                ? PlayerManager.getAll()
                : (typeof Player?.all === 'function' ? Player.all() : []);
            for (const p of list) {
                if (!p || p.connected === false) continue;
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

const xpOverrideWatcher = balanceApi.createOverrideWatcher({
    overridesDir: balanceApi.resolveOverridesDir(),
    overrideFile: 'viccs-xp.json',
    intervalMs: 5000,
    allowlist: ['viccs-xp.json'],
    onReload: () => {
        try {
            const updated = xpService.reloadConfig();
            logger.info(`Hot-reload viccs-xp.json aplicado (baseLevelXp=${updated.curve.baseLevelXp}, maxLevel=${updated.curve.maxLevel})`);
            Events.emit('viccs:core:xpConfigReloaded', { config: updated, timestamp: Date.now() });
        } catch (err) {
            logger.warn(`Erro no hot-reload viccs-xp.json: ${err instanceof Error ? err.message : String(err)}`);
        }
    },
});

const restartControl = createRestartControl({
    overridesDir: balanceApi.resolveOverridesDir(),
    events: Events,
    getOptApi: (name) => (ecosystem?.getApi ? ecosystem.getApi(name) : safeImport(name)),
    listPlayers: () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function' ? PlayerManager.getAll() : []),
    logger,
});

const downedService = createDownedService({
    pvpGlobal: typeof Pvp !== 'undefined' ? Pvp : null,
    locations: loadCentralLocations({}),
    repository: createMysqlDownedRepository({ mysql: MySQL, logger }),
    inventoryService: {
        purgeUnsafeItems: (...args) => ecosystem.getApi('viccs-ui')?.inventoryGrid?.purgeUnsafeItems?.(...args),
        dropUnsafeItemsToGround: (...args) => ecosystem.getApi('viccs-ui')?.inventoryGrid?.dropUnsafeItemsToGround?.(...args),
    },
    getRoleInfo: (player) => roleBridge.getPlayerRoleInfo(player),
    getCharacterId: (player) => Number(Core?.characters?.active?.(player)?.id || 0),
    getPlayerByCharId: (charId) => {
        try {
            const list = typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function'
                ? PlayerManager.getAll()
                : [];
            for (const p of list) {
                if (p && p.connected !== false && Number(Core?.characters?.active?.(p)?.id || 0) === Number(charId)) {
                    return p;
                }
            }
        } catch (_) {}
        return null;
    },
    resolvePlayer: (id) => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function'
        ? PlayerManager.getById(Number(id)) || null
        : null),
    events: Events,
    notify: (player, payload) => {
        try { ecosystem.getApi('viccs-ui')?.notify?.(player, payload); } catch (_) { }
    },
    logger,
});

function resolveNpcObject(npcId) {
    const id = Number(npcId);
    const hasId = Number.isFinite(id) || Boolean(String(npcId ?? '').trim());
    if (!hasId) return null;
    const lookupKey = Number.isFinite(id) ? id : npcId;
    // ArcaneMP v1.20.3: wrapper oficial `new NPC(id)` (não spawna) expõe .position/.health/.maxHealth/.alive.
    try {
        if (typeof NPC === 'function' && Number.isFinite(id) && id > 0) {
            const wrapped = new NPC(id);
            if (wrapped) return wrapped;
        }
    } catch (_) {}
    try {
        const hmpNpcs = ecosystem.getApi('hmp-npcs');
        if (typeof hmpNpcs?.get === 'function') {
            const snap = hmpNpcs.get(lookupKey);
            if (snap) return snap;
        }
    } catch (_) {}
    try {
        if (typeof NpcManager !== 'undefined' && typeof NpcManager.getById === 'function') {
            const npc = NpcManager.getById(lookupKey);
            if (npc) return npc;
        }
    } catch (_) {}
    try {
        if (typeof NPC !== 'undefined' && typeof NPC.getById === 'function') {
            const npc = NPC.getById(lookupKey);
            if (npc) return npc;
        }
    } catch (_) {}
    try {
        if (typeof World !== 'undefined' && typeof World.getEntity === 'function') {
            const ent = World.getEntity(lookupKey);
            if (ent) return ent;
        }
    } catch (_) {}
    return null;
}

function resolveNpcPos(npcId) {
    try {
        const npc = resolveNpcObject(npcId);
        if (!npc) return null;
        const pos = typeof npc.getPosition === 'function' ? npc.getPosition() : npc.position;
        if (!pos) return null;
        const x = Number(pos.x);
        const y = Number(pos.y);
        const z = Number(pos.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        return { x, y, z };
    } catch (_) {
        return null;
    }
}

function resolveNpcMaxHp(npcId) {
    try {
        const npc = resolveNpcObject(npcId);
        if (npc) {
            const raw = typeof npc.getMaxHealth === 'function'
                ? npc.getMaxHealth()
                : (npc.maxHealth ?? npc.maxHp ?? null);
            const val = Number(raw);
            if (Number.isFinite(val) && val > 0) return val;
        }
        const hmpNpcs = ecosystem.getApi('hmp-npcs');
        const snap = typeof hmpNpcs?.get === 'function' ? hmpNpcs.get(Number(npcId)) : null;
        const snapMax = Number(snap?.maxHealth ?? snap?.maxHp ?? 0);
        return Number.isFinite(snapMax) && snapMax > 0 ? snapMax : null;
    } catch (_) {
        return null;
    }
}

function resolveNpcHealth(npcId) {
    try {
        const npc = resolveNpcObject(npcId);
        let hp = npc ? (typeof npc.getHealth === 'function' ? npc.getHealth() : (npc.health ?? npc.hp ?? null)) : null;
        let maxHp = npc ? (typeof npc.getMaxHealth === 'function' ? npc.getMaxHealth() : (npc.maxHealth ?? npc.maxHp ?? null)) : null;
        if ((!(Number(hp) > 0) && npc?.alive !== false) || !(Number(maxHp) > 0)) {
            const hmpNpcs = ecosystem.getApi('hmp-npcs');
            const snap = typeof hmpNpcs?.get === 'function' ? hmpNpcs.get(Number(npcId)) : null;
            if (snap) {
                if (!(Number(hp) > 0) && snap.health !== undefined) hp = snap.health;
                if (!(Number(maxHp) > 0) && snap.maxHealth !== undefined) maxHp = snap.maxHealth;
            }
        }
        const hpNum = Number(hp);
        const maxNum = Number(maxHp);
        const hasHp = hp !== null && hp !== undefined && Number.isFinite(hpNum) && hpNum >= 0;
        const hasMax = maxHp !== null && maxHp !== undefined && Number.isFinite(maxNum) && maxNum > 0;
        return (hasHp || hasMax) ? { hp: hasHp ? hpNum : null, maxHp: hasMax ? maxNum : null } : null;
    } catch (_) {
        return null;
    }
}

function resolvePlayerPosForCore(playerOrId) {
    try {
        const p = typeof playerOrId === 'object'
            ? playerOrId
            : (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function'
                ? PlayerManager.getById(Number(playerOrId))
                : null);
        const raw = p && (typeof p.getPosition === 'function' ? p.getPosition() : p.position);
        if (!raw) return null;
        const x = Number(raw.x), y = Number(raw.y), z = Number(raw.z);
        return (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) ? { x, y, z } : null;
    } catch (_) {
        return null;
    }
}

function resolvePlayerHealthForCore(playerOrId) {
    try {
        const p = typeof playerOrId === 'object'
            ? playerOrId
            : (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function'
                ? PlayerManager.getById(Number(playerOrId))
                : null);
        if (!p) return null;
        const hpRaw = typeof p.getHealth === 'function' ? p.getHealth() : (p.health ?? p.hp ?? null);
        const maxRaw = typeof p.getMaxHealth === 'function' ? p.getMaxHealth() : (p.maxHealth ?? p.maxHp ?? null);
        const hp = Number(hpRaw);
        const maxHp = Number(maxRaw);
        const hasHp = hpRaw !== null && hpRaw !== undefined && Number.isFinite(hp) && hp >= 0;
        const hasMax = maxRaw !== null && maxRaw !== undefined && Number.isFinite(maxHp) && maxHp > 0;
        return (hasHp || hasMax) ? { hp: hasHp ? hp : null, maxHp: hasMax ? maxHp : null } : null;
    } catch (_) {
        return null;
    }
}

const mobHealthState = createMobHealthStateTracker({
    events: Events,
    resolveNpcPos,
    resolveNpcMaxHp,
    resolveNpcHealth,
    resolvePlayerPos: resolvePlayerPosForCore,
    resolvePlayerMaxHp,
    resolvePlayerHealth: resolvePlayerHealthForCore,
    listPlayers: () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function' ? PlayerManager.getAll() : []),
    logger,
});

let detachMobHealthEvents = null;

function stopMobHealthState() {
    if (typeof detachMobHealthEvents === 'function') {
        try { detachMobHealthEvents(); } catch (_) {}
        detachMobHealthEvents = null;
    }
    try {
        if (typeof mobHealthState?.stop === 'function') {
            mobHealthState.stop();
        } else if (typeof mobHealthState?.stopPruneTimer === 'function') {
            mobHealthState.stopPruneTimer();
        }
    } catch (err) {
        logger.warn(`Erro ao encerrar mobHealthState: ${err instanceof Error ? err.message : String(err)}`);
    }
}

function resolvePlayerMaxHp(playerOrId) {
    try {
        const p = typeof playerOrId === 'object'
            ? playerOrId
            : (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function'
                ? PlayerManager.getById(Number(playerOrId))
                : null);
        if (!p) return null;
        const raw = typeof p.getMaxHealth === 'function'
            ? p.getMaxHealth()
            : (p.maxHealth ?? p.maxHp ?? null);
        const val = Number(raw);
        return Number.isFinite(val) && val > 0 ? val : null;
    } catch (_) {
        return null;
    }
}

const damageNumberService = createDamageNumberService({
    events: Events,
    resolveNpcPos: (npcId) => resolveNpcPos(npcId),
    resolveNpcMaxHp: (npcId) => resolveNpcMaxHp(npcId),
    resolvePlayerPos: (player) => {
        try {
            const p = typeof player === 'object' ? player : (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function' ? PlayerManager.getById(Number(player)) : null);
            const raw = p && (typeof p.getPosition === 'function' ? p.getPosition() : p.position);
            if (!raw) return null;
            const x = Number(raw.x), y = Number(raw.y), z = Number(raw.z);
            return (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) ? { x, y, z } : null;
        } catch (_) {
            return null;
        }
    },
    resolvePlayerMaxHp: (playerOrId) => resolvePlayerMaxHp(playerOrId),
    listPlayers: () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function' ? PlayerManager.getAll() : []),
    resolvePlayer: (id) => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function' ? PlayerManager.getById(Number(id)) || null : null),
    logger,
});

const calendarService = createCalendarService({
    world: safeImport('hmp-world'),
    nativeWorld: typeof World !== 'undefined' ? World : null,
    worldState: safeImport('hmp-worldstate'),
    events: Events,
    logger,
    overridesDir: balanceApi.resolveOverridesDir(),
});

const postureService = createPostureService({
    logger,
});

Exports.register('noclip', noclipApi);
Exports.register('xp', xpApi);
Exports.register('balance', balanceApi);
Exports.register('restartControl', restartControl);
Exports.register('downed', downedService);
Exports.register('mobHealthState', mobHealthState);
Exports.register('damageNumbers', damageNumberService);
Exports.register('calendar', calendarService);
Exports.register('posture', postureService);

ticketBridge.registerWithCore();
ecosystem.registerListeners();
noclipBridge.registerListeners();
nativeAdoptionBridge.registerListeners();
Events.on('hmp:session:ready', (session) => {
    if (session?.player) void roleBridge.syncPlayerRole(session.player, { force: true });
});
Events.on('hmp:character:loaded', (payload) => {
    const player = payload?.session?.player;
    if (player) {
        void roleBridge.syncPlayerRole(player, { force: true });
        try {
            downedService.applyPlayerDefaults(player);
            void downedService.handleLogin(player).catch((err) => {
                logger.warn(`Erro em downedService.handleLogin: ${err instanceof Error ? err.message : String(err)}`);
            });
        } catch (_) { }
    }
});
Events.on('playerDisconnect', (player) => {
    ticketBridge.clearPlayer(player);
    roleBridge.clearPlayer(player);
    nativeAdoptionBridge.clearPlayer(player);
    damageNumberService.clearPlayer(player);
    mobHealthState.removePlayer?.(player);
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
        xpOverrideWatcher.stop();
        restartControl.stop();
        downedService.stop();
        damageNumberService.stop();
        calendarService.stop();
        stopMobHealthState();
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
        xpOverrideWatcher.start();
        restartControl.start();
        try {
            await downedService.init();
            downedService.registerEvents();
            downedService.startTimer();
        } catch (err) {
            logger.warn(`downedService iniciou em modo degradado: ${err instanceof Error ? err.message : String(err)}`);
        }
        try {
            if (typeof detachMobHealthEvents === 'function') {
                try { detachMobHealthEvents(); } catch (_) {}
                detachMobHealthEvents = null;
            }
            const disposeMobHealth = mobHealthState.attachEvents(Events);
            if (typeof disposeMobHealth === 'function') {
                detachMobHealthEvents = disposeMobHealth;
            }
            mobHealthState.startPruneTimer();
        } catch (err) {
            logger.warn(`mobHealthState iniciou em modo degradado: ${err instanceof Error ? err.message : String(err)}`);
        }
        try {
            damageNumberService.attachEvents(Events);
        } catch (err) {
            logger.warn(`damageNumberService iniciou em modo degradado: ${err instanceof Error ? err.message : String(err)}`);
        }
        try {
            calendarService.start();
        } catch (err) {
            logger.warn(`calendarService iniciou em modo degradado: ${err instanceof Error ? err.message : String(err)}`);
        }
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

