// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Server Entry Point)
// Arquivo: server/main.js
// Descrição: Boot, Spatial Grid, Zone Manager, Procedural Engine,
//            Modifiers e Exports públicos do ecossistema VICCS.
// ═══════════════════════════════════════════════════════════════

'use strict';

const path = require('node:path');
const defaultConfig = require('../config/default.json');
const { createDatabase } = require('./database');
const { createZoneManager } = require('./zone-manager');
const { createModifiersController } = require('./modifiers');
const { createProceduralEngine } = require('./procedural-engine');
const { registerServerEvents } = require('./events');
const { registerCommands } = require('./commands');

const RESOURCE_NAME = 'viccs-zones';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();
const MANIFEST_PATH = path.resolve(__dirname, '..', 'config', 'balance.manifest.json');

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const ViccsCore = Imports.get('viccs-core');
const logger = Hmp.logger.create(RESOURCE_NAME);

let config;
try {
    if (ViccsCore.balance?.loadManifest && ViccsCore.balance?.loadWithManifest) {
        const manifest = ViccsCore.balance.loadManifest(MANIFEST_PATH);
        config = ViccsCore.balance.loadWithManifest({ manifest, defaultConfig }).effective;
    } else {
        config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
    }
} catch (error) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}

let ready = false;
let lastError = '';
let zoneTickTimer = null;
let proceduralTickTimer = null;

function getOptApi(name) {
    return ViccsCore.ecosystem?.getApi ? ViccsCore.ecosystem.getApi(name) : ViccsCore.safeImport(name);
}

function resolveOnlinePlayer(playerOrId) {
    if (playerOrId && typeof playerOrId === 'object' && 'id' in playerOrId) {
        return playerOrId;
    }
    const id = Number(playerOrId);
    if (!Number.isSafeInteger(id) || id <= 0 || typeof PlayerManager === 'undefined') return null;
    if (typeof PlayerManager.getById === 'function') {
        const direct = PlayerManager.getById(id);
        if (direct) return direct;
    }
    if (typeof PlayerManager.getAll === 'function') {
        const all = PlayerManager.getAll();
        if (Array.isArray(all)) return all.find((p) => Number(p?.id) === id) || null;
    }
    return null;
}

function listOnlinePlayers() {
    if (typeof PlayerManager === 'undefined' || typeof PlayerManager.getAll !== 'function') return [];
    const list = PlayerManager.getAll();
    return Array.isArray(list) ? list.filter((p) => p && p.connected !== false) : [];
}

async function hasDashboardAccess(player, { syncRemote = true } = {}) {
    if (!player || config.featureToggles?.enabled === false) {
        return { allowed: false, roleKey: 'user', roleLabel: null, actorName: null };
    }
    const session = Core.sessions?.get ? Core.sessions.get(player) : null;
    if (!session) {
        return { allowed: false, roleKey: 'user', roleLabel: null, actorName: null };
    }

    const actorName = Core.characters?.active?.(player)?.name || player.nickname || `Staff #${player.id}`;
    const allowedRoles = Array.isArray(config.access?.allowedRoles) && config.access.allowedRoles.length
        ? config.access.allowedRoles.map((r) => String(r).toLowerCase())
        : ['admin', 'super_admin'];

    if (config.access?.allowHmpAdminBootstrap !== false) {
        try {
            const hmpAdmin = getOptApi('hmp-admin');
            if (hmpAdmin?.permissions?.isBootstrapped?.(player)) {
                return { allowed: true, roleKey: 'super_admin', isBootstrapped: true, roleLabel: 'Super Admin (Bootstrap)', actorName };
            }
        } catch (_) {}
    }

    const checkLocalRoles = async () => {
        try {
            if (ViccsCore?.roles?.getPlayerRoleInfo) {
                const roleInfo = await ViccsCore.roles.getPlayerRoleInfo(player);
                const roleKey = String(roleInfo?.roleKey || '').toLowerCase();
                if (roleKey && allowedRoles.includes(roleKey)) {
                    return { allowed: true, roleKey, isBootstrapped: false, roleLabel: roleInfo.roleLabel || roleKey, actorName };
                }
            }
        } catch (_) {}

        try {
            const groups = Core.groups?.effective ? await Core.groups.effective(player) : [];
            for (const g of (Array.isArray(groups) ? groups : [])) {
                const key = String(g?.key || g?.name || g || '').toLowerCase();
                if (allowedRoles.includes(key)) {
                    return { allowed: true, roleKey: key, isBootstrapped: false, roleLabel: g?.label || key, actorName };
                }
            }
        } catch (_) {}

        return null;
    };

    const firstPass = await checkLocalRoles();
    if (firstPass) return firstPass;

    if (syncRemote && ViccsCore?.roles?.syncPlayerRole) {
        await ViccsCore.roles.syncPlayerRole(player, { force: false }).catch(() => null);
        const secondPass = await checkLocalRoles();
        if (secondPass) return secondPass;
    }

    return { allowed: false, roleKey: 'user', isBootstrapped: false, roleLabel: null, actorName };
}

const database = createDatabase({ mysql: MySQL, logger });
const zoneManager = createZoneManager({
    config,
    events: Events,
    database,
    logger,
    coreApi: Core,
});
const modifiers = createModifiersController({
    resourceName: RESOURCE_NAME,
    config,
    zoneManager,
    events: Events,
    getOptApi,
    resolveOnlinePlayer,
    logger,
});
const proceduralEngine = createProceduralEngine({
    resourceName: RESOURCE_NAME,
    config,
    zoneManager,
    events: Events,
    getOptApi,
    resolveOnlinePlayer,
    logger,
});

const eventsApi = registerServerEvents({
    resourceName: RESOURCE_NAME,
    events: Events,
    hmp: Hmp,
    zoneManager,
    proceduralEngine,
    hasDashboardAccess,
    resolveOnlinePlayer,
    getOptApi,
    logger,
});

registerCommands({
    hmp: Hmp,
    events: Events,
    config,
    zoneManager,
    eventsApi,
    hasDashboardAccess,
    logger,
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        lastError,
        zonesCount: zoneManager.listZones().length,
        grid: zoneManager.grid.stats(),
        uptimeMs: Date.now() - startedAt,
    };
}

const zonesExport = Object.freeze({
    openDashboard: (playerOrId, zoneId = null) => {
        const p = resolveOnlinePlayer(playerOrId);
        return p ? eventsApi.openDashboardForPlayer(p, zoneId) : false;
    },
    createZone: (zoneId, definition, actorName) => zoneManager.createZone(zoneId, definition, actorName),
    updateZone: (zoneId, patch, actorName) => zoneManager.updateZone(zoneId, patch, actorName),
    removeZone: (zoneId, actorName) => zoneManager.removeZone(zoneId, actorName),
    getZone: (zoneId) => zoneManager.getZone(zoneId),
    listZones: () => zoneManager.listZones(),
    isPointInside: (zoneId, point, virtualWorld, floorId) => zoneManager.isPointInside(zoneId, point, virtualWorld, floorId),
    isPlayerInside: (playerOrId, zoneId) => zoneManager.isPlayerInside(playerOrId, zoneId),
    getPlayerZones: (playerOrId) => zoneManager.getPlayerZones(playerOrId),
    triggerZoneBanner: (playerOrId, zoneId, opts = { bypassCooldown: true }) => {
        const p = resolveOnlinePlayer(playerOrId);
        return p ? zoneManager.triggerZoneBanner(p, zoneId, opts) : false;
    },
    getPlayerModifiers: (playerOrId) => {
        const pid = typeof playerOrId === 'object' ? playerOrId?.id : playerOrId;
        return modifiers.getPlayerModifiers(pid);
    },
    getPvpConfig: () => modifiers.getPvpConfig(),
    applyPvpMode: () => modifiers.applyPvpMode(),
    status,
});

Exports.register('zones', zonesExport);
Exports.register('openDashboard', zonesExport.openDashboard);
Exports.register('createZone', zonesExport.createZone);
Exports.register('updateZone', zonesExport.updateZone);
Exports.register('removeZone', zonesExport.removeZone);
Exports.register('getZone', zonesExport.getZone);
Exports.register('listZones', zonesExport.listZones);
Exports.register('isPointInside', zonesExport.isPointInside);
Exports.register('isPlayerInside', zonesExport.isPlayerInside);
Exports.register('getPlayerZones', zonesExport.getPlayerZones);
Exports.register('triggerZoneBanner', zonesExport.triggerZoneBanner);
Exports.register('status', status);

ViccsCore.registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 30,
    enabled: config.featureToggles?.enabled !== false,
    ready: false,
    statusProvider: status,
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (zoneTickTimer) clearInterval(zoneTickTimer);
    if (proceduralTickTimer) clearInterval(proceduralTickTimer);
    zoneTickTimer = null;
    proceduralTickTimer = null;
    modifiers.stop();
    eventsApi.cleanup?.();
    proceduralEngine.cleanup();
    ready = false;
    ViccsCore.registry.setReady(RESOURCE_NAME, false);
    logger.info('viccs-zones encerrado');
});

Events.on('resourceStart', async (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (config.featureToggles?.enabled === false) {
        logger.warn('viccs-zones desabilitado via featureToggles.enabled = false');
        return;
    }

    try {
        await database.init();
        const dbZones = await database.listZones();
        zoneManager.loadInitialZones(config.zones || {}, dbZones);
        modifiers.register();

        const tickMs = Math.max(100, Math.min(1000, Number(config.engine?.tickIntervalMs) || 200));
        const procMs = Math.max(500, Math.min(10000, Number(config.engine?.proceduralTickMs) || 2000));

        if (zoneTickTimer) clearInterval(zoneTickTimer);
        if (proceduralTickTimer) clearInterval(proceduralTickTimer);

        zoneTickTimer = setInterval(() => {
            zoneManager.tickPlayers(listOnlinePlayers());
        }, tickMs);

        proceduralTickTimer = setInterval(() => {
            void proceduralEngine.tickProcedural(listOnlinePlayers()).catch((err) => {
                logger.warn(`Erro no ciclo procedural: ${err instanceof Error ? err.message : String(err)}`);
            });
        }, procMs);

        ready = true;
        ViccsCore.registry.setReady(RESOURCE_NAME, true);
        logger.info(`Inicializado com sucesso (${zoneManager.listZones().length} zona(s), tick=${tickMs}ms, proc=${procMs}ms)`);
    } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        ready = false;
        logger.error(`Falha na inicialização: ${lastError}`);
    }
});

