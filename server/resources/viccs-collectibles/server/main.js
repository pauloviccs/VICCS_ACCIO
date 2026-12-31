// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Colecionáveis, Desafios e Baús Idempotentes
// Arquivo: server/main.js
// Descrição: Boot, listeners server-side reais (viccs-zones,
//            hmp-loot, hmp-beasts), bloqueio de mutações vindas
//            do cliente e export público `collectibles`.
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const { createDatabase } = require('./database');
const { buildCatalog } = require('./catalog');
const { createCollectiblesService } = require('./service');

const RESOURCE_NAME = 'viccs-collectibles';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();
const MANIFEST_PATH = (typeof __dirname === 'string' && __dirname)
    ? `${__dirname}/../config/balance.manifest.json`
    : 'config/balance.manifest.json';

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const ViccsCore = Imports.get('viccs-core');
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

let ready = false;
let lastError = '';
let unsubscribeLootTaken = null;
let overrideWatcher = null;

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

function resolveCharacterId(target) {
    if (typeof target === 'number' || typeof target === 'string') {
        const n = Math.trunc(Number(target));
        return Number.isSafeInteger(n) && n > 0 ? n : 0;
    }
    if (target && typeof target === 'object') {
        try {
            const active = Core?.characters?.active?.(target);
            const activeId = Math.trunc(Number(active?.id || 0));
            if (activeId > 0) return activeId;
        } catch (_) {}
        const direct = Math.trunc(Number(target.characterId || 0));
        if (direct > 0) return direct;
    }
    return 0;
}

const database = createDatabase({ mysql: MySQL, logger });

function getCatalog() {
    return buildCatalog({
        getOptApi,
        config,
    });
}

const service = createCollectiblesService({
    database,
    catalogProvider: getCatalog,
    config,
    getXpApi: () => ViccsCore.xp,
    resolveCharacterId,
    resolveOnlinePlayer,
    events: Events,
    notify: (player, payload) => getOptApi('viccs-ui')?.notify?.(player, payload),
    logger,
});

function subscribeToHmpLoot() {
    if (unsubscribeLootTaken) {
        try { unsubscribeLootTaken(); } catch (_) {}
        unsubscribeLootTaken = null;
    }
    const hmpLoot = getOptApi('hmp-loot');
    if (typeof hmpLoot?.lootables?.onTaken === 'function') {
        unsubscribeLootTaken = hmpLoot.lootables.onTaken((take) => {
            if (!take) return;
            const lootDef = hmpLoot.lootables.get?.(take.key);
            const sourceKind = lootDef?.kind || 'chest';
            void service.handleChestTaken({
                player: take.player || null,
                characterId: take.characterId || resolveCharacterId(take.player),
                chestKey: take.key,
                sourceKind,
                items: take.items || [],
            }).catch((err) => {
                logger.warn(`Erro ao processar hmp-loot onTaken (${take?.key}): ${err instanceof Error ? err.message : String(err)}`);
            });
        });
        logger.info('Inscrito em hmp-loot.lootables.onTaken');
    } else {
        logger.warn('hmp-loot.lootables.onTaken indisponível no momento; aguardando apenas hmp:loot:spotTaken.');
    }
}

Events.on('viccs:zones:resourceHarvested', (payload) => {
    void service.handleResourceHarvest(payload).catch((err) => {
        logger.warn(`Erro em viccs:zones:resourceHarvested: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('viccs:zones:proceduralMobKilled', (payload) => {
    void service.handleMobKilled(payload).catch((err) => {
        logger.warn(`Erro em viccs:zones:proceduralMobKilled: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('hmp:loot:spotTaken', (take) => {
    if (!take?.spotId) return;
    const isChestLike = String(take.kind || '').toLowerCase().includes('chest')
        || String(take.family || '').toLowerCase() === 'chests';
    const chestKey = isChestLike ? String(take.spotId) : `spot:${String(take.spotId)}`;
    void service.handleChestTaken({
        player: take.player || null,
        characterId: take.characterId || resolveCharacterId(take.player),
        chestKey,
        sourceKind: isChestLike ? 'chest_spot' : String(take.family || 'spot'),
        items: take.items || [],
    }).catch((err) => {
        logger.warn(`Erro em hmp:loot:spotTaken (${take.spotId}): ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('hmp:beasts:captured', (payload) => {
    void service.handleBeastCaptured(payload).catch((err) => {
        logger.warn(`Erro em hmp:beasts:captured: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('hmp:progression:fieldGuideUpdated', (payload) => {
    void service.handleFieldGuideUpdated(payload).catch((err) => {
        logger.warn(`Erro em hmp:progression:fieldGuideUpdated: ${err instanceof Error ? err.message : String(err)}`);
    });
});

Events.on('playerDisconnect', (player) => {
    const charId = resolveCharacterId(player);
    if (charId > 0) service.clearPlayer(charId);
});

// Leitura permitida ao cliente (somente snapshot calculado pelo servidor)
const readLimiter = Hmp.rateLimit.create({ limit: 6, windowMs: 1000 });
Events.onClient('viccs:collectibles:requestSnapshot', (player) => {
    if (!player || player.connected === false || !readLimiter.allow(player.id)) return;
    void service.getProgress(player).then((snap) => {
        try { player.emit('viccs:collectibles:snapshot', JSON.stringify(snap)); } catch (_) {}
    }).catch((err) => {
        logger.warn(`Erro ao enviar snapshot de colecionáveis: ${err instanceof Error ? err.message : String(err)}`);
    });
});

// Qualquer tentativa de progresso vindo do cliente é rejeitada (100% server-authoritative)
for (const forbiddenEvent of [
    'viccs:collectibles:claim',
    'viccs:collectibles:unlock',
    'viccs:collectibles:reportProgress',
    'viccs:collectibles:chestOpened',
]) {
    Events.onClient(forbiddenEvent, (player) => {
        const res = service.rejectClientMutation(player, forbiddenEvent);
        try { player?.emit?.('viccs:collectibles:rejected', JSON.stringify(res)); } catch (_) {}
    });
}

function status() {
    const catalog = getCatalog();
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config.featureToggles?.enabled !== false,
        ready,
        lastError,
        categories: catalog.categories.map((c) => ({ id: c.id, total: c.entries.length })),
        challengesCount: catalog.challenges.length,
        lootSubscribed: Boolean(unsubscribeLootTaken),
        uptimeMs: Date.now() - startedAt,
    };
}

const collectiblesExport = Object.freeze({
    getProgress: (target) => service.getProgress(target),
    buildBookPayload: (target) => service.buildBookPayload(target),
    getCatalog: () => getCatalog(),
    status,
});

function registerBookPage() {
    const viccsUi = getOptApi('viccs-ui');
    if (typeof viccsUi?.book?.registerPageProvider !== 'function') return false;
    viccsUi.book.registerPageProvider({
        id: 'collectibles',
        resource: RESOURCE_NAME,
        title: 'Guia de Colecionáveis',
        eyebrow: 'GUIA DE CAMPO • ACCIO',
        order: 34,
        hubDestination: {
            id: 'collectibles',
            label: 'Guia de Colecionáveis',
            description: 'Páginas de Revelio e Accio, espécies, recursos e progresso',
            icon: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Collections.png',
            group: 'collections',
            order: 54,
            action: { type: 'page', target: 'collectibles' },
        },
        resolve: async (player) => {
            const collectiblesView = await service.buildBookPayload(player);
            const done = collectiblesView?.overall?.done ?? 0;
            const total = collectiblesView?.overall?.total ?? 0;
            const pct = collectiblesView?.overall?.pct ?? 0;
            return {
                id: 'collectibles',
                providerId: `${RESOURCE_NAME}:collectibles`,
                title: 'Guia de Colecionáveis',
                eyebrow: 'GUIA DE CAMPO • ACCIO',
                status: `${done}/${total} registros (${pct}%)`,
                collectiblesView,
            };
        },
    });
    return true;
}

Exports.register('collectibles', collectiblesExport);
Exports.register('status', status);

ViccsCore.registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 54,
    enabled: config.featureToggles?.enabled !== false,
    ready: false,
    statusProvider: status,
});

function reloadConfig() {
    config = loadEffectiveConfig();
    service.setConfig(config);
    return config;
}

function startOverrideWatcher() {
    if (overrideWatcher || !balanceManifest || !ViccsCore.balance?.createOverrideWatcher) return;
    overrideWatcher = ViccsCore.balance.createOverrideWatcher({
        overridesDir: ViccsCore.balance.resolveOverridesDir(),
        overrideFile: balanceManifest.overrideFile,
        intervalMs: 5000,
        manifest: balanceManifest,
        onReload: () => {
            const next = reloadConfig();
            logger.info(`Hot-reload ${balanceManifest.overrideFile} aplicado (chestOpened=${next.xp?.chestOpened}, mobDefeated=${next.xp?.mobDefeated})`);
            try {
                Events.emit('viccs:collectibles:configReloaded', { xp: next.xp, antiFarm: next.antiFarm, timestamp: Date.now() });
            } catch (_) {}
        },
    });
    overrideWatcher.start();
}

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    if (overrideWatcher) {
        overrideWatcher.stop();
        overrideWatcher = null;
    }
    if (unsubscribeLootTaken) {
        try { unsubscribeLootTaken(); } catch (_) {}
        unsubscribeLootTaken = null;
    }
    try {
        getOptApi('viccs-ui')?.book?.unregisterPageProvider?.('collectibles', RESOURCE_NAME);
    } catch (_) {}
    ready = false;
    ViccsCore.registry.setReady(RESOURCE_NAME, false);
    logger.info('viccs-collectibles encerrado');
});

Events.on('resourceStart', async (name) => {
    if (name === 'viccs-ui') {
        registerBookPage();
        return;
    }
    if (name && name !== RESOURCE_NAME) return;
    if (config.featureToggles?.enabled === false) {
        logger.warn('viccs-collectibles desabilitado via featureToggles.enabled = false');
        return;
    }

    try {
        await database.init();
        subscribeToHmpLoot();
        registerBookPage();
        startOverrideWatcher();
        ready = true;
        ViccsCore.registry.setReady(RESOURCE_NAME, true);
        const cat = getCatalog();
        logger.info(`Inicializado com sucesso (${cat.categories.length} categorias, ${cat.challenges.length} desafios)`);
    } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        ready = false;
        logger.error(`Falha na inicialização: ${lastError}`);
        throw error;
    }
});
