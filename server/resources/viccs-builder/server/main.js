// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Server Entry Point
// Arquivo: server/main.js
// Descrição: Inicializa o viccs-builder (Build Mode de props com
//            Gizmo 3D, NPCs interativos com loop e Diálogos).
// ═══════════════════════════════════════════════════════════════

'use strict';

const defaultConfig = require('../config/default.json');
const { RESOURCE_NAME, RESOURCE_VERSION } = require('../shared/constants');
const { BuilderSpatialIndex } = require('../shared/spatial-index');
const { createAccessChecker } = (() => {
    const mod = require('./access');
    return { createAccessChecker: (deps) => (player) => mod.checkBuilderAccess(player, deps) };
})();
const { createDatabase } = require('./database');
const { createWorldStreamer } = require('./world-streamer');
const { createPropService } = require('./props');
const { createNpcService } = require('./npcs');
const { createRewardService } = require('./rewards');
const { createDialogueService } = require('./dialogues');
const { createShopService } = require('./shops');
const { createCatalogService } = require('./catalogs');
const { createColliderSyncManager } = require('./colliders');
const { createEventHandlers } = require('./events');
const { registerCommands } = require('./commands');

const startedAt = Date.now();
let ready = false;
let streamerTimer = null;
let pendingShopSyncTimer = null;
const SHOP_ITEM_PROVIDERS = new Set(['hmp-inventory', 'viccs-items', 'viccs-quests']);
const startedShopItemProviders = new Set();

function areShopItemProvidersReady() {
    const itemsReady = startedShopItemProviders.has('viccs-items') || Boolean(safeImport('viccs-items')?.status?.()?.ready);
    const questsReady = startedShopItemProviders.has('viccs-quests') || Boolean(safeImport('viccs-quests')?.status?.()?.ready);
    const invReady = Boolean(safeImport('hmp-inventory')?.items?.get);
    return invReady && itemsReady && questsReady;
}

function clearPendingShopSyncTimer() {
    if (pendingShopSyncTimer) {
        clearTimeout(pendingShopSyncTimer);
        pendingShopSyncTimer = null;
    }
}

function schedulePendingShopSyncFlush() {
    if (pendingShopSyncTimer || !shopService?.getPendingSyncCount?.()) return;
    pendingShopSyncTimer = setTimeout(() => {
        pendingShopSyncTimer = null;
        if (shopService?.getPendingSyncCount?.() > 0) {
            shopService.syncPendingToHmpShops({ deferMissingItems: false });
        }
    }, 15000);
    if (typeof pendingShopSyncTimer.unref === 'function') pendingShopSyncTimer.unref();
}

const Hmp = Imports.get('hmp-lib');
const MySQL = Imports.get('hmp-mysql');
const Core = Imports.get('hmp-core');
const Interact = Imports.get('hmp-interact');
const HmpNpcs = Imports.get('hmp-npcs');
const ViccsCore = Imports.get('viccs-core');
const ViccsUi = Imports.get('viccs-ui');
const logger = Hmp.logger.create(RESOURCE_NAME);

function safeImport(name) {
    try {
        if (typeof ViccsCore?.ecosystem?.getApi === 'function') return ViccsCore.ecosystem.getApi(name);
        if (typeof ViccsCore?.safeImport === 'function') return ViccsCore.safeImport(name);
        return Imports.get(name);
    } catch (_) {
        return null;
    }
}

let config;
try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (err) {
    logger.warn(`[viccs-builder] Fallback de config: ${err instanceof Error ? err.message : String(err)}`);
    config = defaultConfig;
}

const spatialIndex = new BuilderSpatialIndex({
    cellSizeCm: Number(config?.streaming?.cellSizeCm) || 10000,
});

const database = createDatabase({ mysql: MySQL, logger, spatialIndex });
try {
    const hmpAudio = safeImport('hmp-audio');
    if (hmpAudio?.dialogue?.set) {
        hmpAudio.dialogue.set({ resource: RESOURCE_NAME }, { characters: true, npcs: true });
    }
} catch (_) { }

const listOnlinePlayers = () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function' ? PlayerManager.getAll() : []);

const worldObjectApi = typeof WorldObject !== 'undefined' ? WorldObject : null;
const levelObjectsApi = typeof LevelObjects !== 'undefined' ? LevelObjects : null;
const characterApi = typeof Character !== 'undefined' ? Character : null;
const beastApi = typeof Beast !== 'undefined' ? Beast : null;
const nativeNpcApi = typeof NPC !== 'undefined' ? NPC : null;
const colliderApi = typeof Collider !== 'undefined' ? Collider : null;

const colliderSync = createColliderSyncManager({
    colliderApi,
    streamRangeCm: Number(config?.streaming?.defaultStreamRangeCm) || 45000,
    logger,
});

let propService;
let npcService;
let dialogueService;
let shopService;
let eventHandlers;

const worldStreamer = createWorldStreamer({
    spatialIndex,
    config,
    listPlayers: listOnlinePlayers,
    onActivateItem: (item) => {
        if (item.kind === 'prop' && propService) return propService.activateProp(item.id);
        if (item.kind === 'npc' && npcService) return npcService.activateNpc(item.id);
        return false;
    },
    onHibernateItem: (item) => {
        if (item.kind === 'prop' && propService) return propService.hibernateProp(item.id);
        if (item.kind === 'npc' && npcService) return npcService.hibernateNpc(item.id);
        return true;
    },
    logger,
});

propService = createPropService({
    config,
    database,
    spatialIndex,
    worldStreamer,
    worldObjectApi,
    levelObjectsApi,
    colliderSync,
    viccsCore: ViccsCore,
    logger,
});

const economyApi = safeImport('viccs-economy');
const bankingApi = safeImport('hmp-banking');
const spellsApi = safeImport('viccs-spells');
const housesApi = safeImport('hmp-houses');
const adminApi = safeImport('hmp-admin');

const catalogService = createCatalogService({
    getInventoryApi: () => safeImport('hmp-inventory'),
    getSpellsApi: () => safeImport('viccs-spells') || spellsApi,
    getCoreApi: () => Core,
    getViccsCore: () => ViccsCore,
    getShopsApi: () => safeImport('hmp-shops'),
    getAudioApi: () => safeImport('hmp-audio'),
    getQuestsApi: () => safeImport('viccs-quests'),
});

async function triggerNpcLocationBehavior(player, npc, behaviorId, extraOpts = {}) {
    const cleanBehavior = String(behaviorId || '').trim();
    if (!cleanBehavior) return false;
    const questsApi = safeImport('viccs-quests');
    const triggerFn = typeof questsApi?.triggerLocationInteraction === 'function'
        ? questsApi.triggerLocationInteraction
        : questsApi?.quests?.triggerLocationInteraction;
    if (typeof triggerFn === 'function') {
        const res = await triggerFn(player, cleanBehavior, {
            anchor: npc?.position || extraOpts?.npcPosition || null,
            npcId: npc?.npcId || null,
            testMode: Boolean(extraOpts?.testMode),
        });
        if (!res?.ok && res?.notified !== true && ViccsUi?.notify) {
            ViccsUi.notify(player, {
                title: npc?.name || 'Interação',
                message: res?.message || res?.reason || res?.error || 'Comportamento indisponível no momento.',
                tone: 'warning',
            });
        }
        return true;
    }
    if (cleanBehavior.startsWith('shop:')) {
        const fallbackShopId = cleanBehavior.slice(5).trim();
        if (fallbackShopId) {
            const res = await shopService.openShopForPlayer(player, fallbackShopId, npc);
            if (!res.ok && ViccsUi?.notify) {
                ViccsUi.notify(player, { title: npc.name, message: res.error || 'Loja indisponível.', tone: 'warning' });
            }
            return true;
        }
    }
    if (ViccsUi?.notify) {
        ViccsUi.notify(player, {
            title: npc.name || 'Interação',
            message: 'Serviço de experiências (viccs-quests) indisponível no momento.',
            tone: 'warning',
        });
    }
    return true;
}

const rewardService = createRewardService({
    config,
    economyApi,
    bankingApi,
    spellsApi,
    housesApi,
    coreApi: Core,
    getInventoryApi: () => safeImport('hmp-inventory'),
    viccsUiApi: ViccsUi,
    viccsCore: ViccsCore,
    logger,
});

const { sanitizeAudioCue, sanitizeVfxPath, dispatchWorldAudioFx } = require('../shared/validation');

function emitWorldFxForPlayer(player, npcId, vfxOrFx = null, explicitPos = null) {
    if (!player || player.connected === false || !vfxOrFx) return;
    const isObj = typeof vfxOrFx === 'object' && vfxOrFx !== null;
    const rawCue = isObj ? (vfxOrFx.cue ? String(vfxOrFx.cue) : null) : null;
    const vfx = isObj
        ? (vfxOrFx.vfx ? String(vfxOrFx.vfx) : null)
        : String(vfxOrFx);
    if (!rawCue && !vfx) return;

    const npc = npcId ? npcService?.getNpc?.(npcId) : null;
    const targetPos = (isObj ? vfxOrFx.position : null) || explicitPos || npc?.position || player.position || null;
    const positional = isObj && vfxOrFx.positional !== undefined
        ? Boolean(vfxOrFx.positional)
        : Boolean(npc?.position || explicitPos);

    dispatchWorldAudioFx({
        player,
        cue: sanitizeAudioCue(rawCue),
        vfx: vfx ? sanitizeVfxPath(vfx) : null,
        position: targetPos,
        positional,
        preferServerAudio: true,
        audioApi: safeImport('hmp-audio'),
        viccsUiApi: ViccsUi,
        resourceName: RESOURCE_NAME,
        ownerId: 'fx',
    });
}

shopService = createShopService({
    config,
    database,
    getShopsApi: () => safeImport('hmp-shops'),
    getInventoryApi: () => safeImport('hmp-inventory'),
    getCoreApi: () => Core,
    getAudioApi: () => safeImport('hmp-audio'),
    getViccsUiApi: () => ViccsUi,
    getCalendarApi: () => ViccsCore?.calendar || safeImport('viccs-core')?.calendar || null,
    viccsCore: ViccsCore,
    onNpcReaction: (npcId, animIdOrPath) => npcService?.triggerDialogueNodeAnimation(npcId, animIdOrPath),
    logger,
});

dialogueService = createDialogueService({
    config,
    database,
    rewardService,
    coreApi: Core,
    economyApi,
    spellsApi,
    getInventoryApi: () => safeImport('hmp-inventory'),
    viccsUiApi: ViccsUi,
    viccsCore: ViccsCore,
    onNodeAnimation: (npcId, animIdOrPath) => npcService?.triggerDialogueNodeAnimation(npcId, animIdOrPath),
    onNodeVfx: emitWorldFxForPlayer,
    onNodeFx: emitWorldFxForPlayer,
    onOpenShop: async (player, npcId, explicitShopId = null, opts = {}) => {
        const npc = npcId ? npcService?.getNpc?.(npcId) : null;
        const targetShopId = explicitShopId || npc?.links?.shopId || null;
        if (!targetShopId) {
            ViccsUi?.notify?.(player, { title: npc?.name || 'Loja', message: 'Este NPC ainda não possui uma loja vinculada.', tone: 'warning' });
            return { ok: false };
        }
        const res = await shopService.openShopForPlayer(player, targetShopId, npc, opts);
        if (!res.ok && ViccsUi?.notify) {
            ViccsUi.notify(player, { title: npc?.name || 'Loja', message: res.error || 'Loja indisponível.', tone: 'warning' });
        }
        return res;
    },
    onTriggerLocationBehavior: async (player, npcId, behaviorId, opts = {}) => {
        const npc = npcId ? npcService?.getNpc?.(npcId) : null;
        return triggerNpcLocationBehavior(
            player,
            npc || { npcId, name: 'Interação', position: opts?.npcPosition || null },
            behaviorId,
            opts,
        );
    },
    logger,
});

npcService = createNpcService({
    config,
    database,
    spatialIndex,
    worldStreamer,
    characterApi,
    beastApi,
    hmpNpcsApi: HmpNpcs,
    nativeNpcApi,
    interactApi: Interact,
    colliderSync,
    onPublicNametagsChanged: () => eventHandlers?.broadcastPublicNpcNametags?.(),
    coreApi: Core,
    viccsCore: ViccsCore,
    listPlayers: listOnlinePlayers,
    onInteractNpc: async (player, npc) => {
        const triggerOptInInteractAnim = () => {
            const anim = String(npc?.interaction?.interactAnim || 'none').trim();
            if (anim && anim.toLowerCase() !== 'none') {
                npcService?.triggerDialogueNodeAnimation?.(npc.npcId, anim);
            }
        };
        const mode = String(npc?.interaction?.primaryAction || 'auto');
        const behaviorId = String(npc?.links?.locationBehaviorId || '').trim();
        if (mode === 'location_behavior') {
            if (behaviorId) {
                triggerOptInInteractAnim();
                await triggerNpcLocationBehavior(player, npc, behaviorId);
                return;
            }
            if (ViccsUi?.notify) {
                ViccsUi.notify(player, {
                    title: npc.name || 'NPC',
                    message: 'Nenhum comportamento de viccs-locations está vinculado a este NPC.',
                    tone: 'warning',
                });
            }
            return;
        }
        if (mode === 'shop' && npc.links?.shopId) {
            const res = await shopService.openShopForPlayer(player, npc.links.shopId, npc);
            if (!res.ok && ViccsUi?.notify) {
                ViccsUi.notify(player, { title: npc.name, message: res.error || 'Loja indisponível.', tone: 'warning' });
            }
            return;
        }
        if ((mode === 'dialogue' || mode === 'dialogue_then_shop') && npc.links?.dialogueId) {
            const res = await dialogueService.openDialogue(player, npc);
            if (!res.ok && ViccsUi?.notify) {
                ViccsUi.notify(player, { title: npc.name, message: res.error || 'Indisponível.', tone: 'warning' });
            }
            return;
        }
        if (mode === 'auto' && npc.links?.dialogueId) {
            const res = await dialogueService.openDialogue(player, npc);
            if (!res.ok && ViccsUi?.notify) {
                ViccsUi.notify(player, { title: npc.name, message: res.error || 'Indisponível.', tone: 'warning' });
            }
            return;
        }
        if (mode === 'auto' && behaviorId) {
            triggerOptInInteractAnim();
            await triggerNpcLocationBehavior(player, npc, behaviorId);
            return;
        }
        if (npc.links?.shopId) {
            const res = await shopService.openShopForPlayer(player, npc.links.shopId, npc);
            if (!res.ok && ViccsUi?.notify) {
                ViccsUi.notify(player, { title: npc.name, message: res.error || 'Loja indisponível.', tone: 'warning' });
            }
            return;
        }
        if (behaviorId) {
            triggerOptInInteractAnim();
            await triggerNpcLocationBehavior(player, npc, behaviorId);
            return;
        }
        const greetCue = npc?.audio?.onOpenCue || config?.dialogue?.defaultAudioOnOpen || 'UI_Notification_General';
        triggerOptInInteractAnim();
        emitWorldFxForPlayer(player, npc.npcId, {
            cue: greetCue,
            vfx: npc?.vfx?.onOpenVfx || null,
            position: npc.position,
            positional: true,
        });
        if (ViccsUi?.notify) {
            ViccsUi.notify(player, { title: npc.name, message: npc.title || 'Saudações!', tone: 'info' });
        }
    },
    logger,
});

const checkAccess = createAccessChecker({
    config,
    core: Core,
    viccsCore: ViccsCore,
    adminApi,
});

eventHandlers = createEventHandlers({
    events: Events,
    hmp: Hmp,
    config,
    checkAccess,
    propService,
    npcService,
    dialogueService,
    shopService,
    catalogService,
    spatialIndex,
    worldStreamer,
    database,
    colliderSync,
    listPlayers: listOnlinePlayers,
    viccsCore: ViccsCore,
    viccsUiApi: ViccsUi,
    emitWorldFx: emitWorldFxForPlayer,
    logger,
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        enabled: config?.featureToggles?.enabled !== false,
        ready,
        dependencies: {
            mysql: database.isReady(),
            worldObject: Boolean(worldObjectApi?.create),
            levelObjects: Boolean(levelObjectsApi?.hide),
            character: Boolean(characterApi?.create),
            beast: Boolean(beastApi?.create),
            interact: Boolean(Interact?.register),
            hmpNpcs: Boolean(HmpNpcs?.spawn),
            collider: Boolean(colliderApi?.create),
        },
        stats: {
            ...propService.stats(),
            ...npcService.stats(),
            ...colliderSync.stats(),
            ...dialogueService.stats(),
            ...shopService.stats(),
            ...spatialIndex.stats(),
            ...worldStreamer.stats(),
            openStudios: eventHandlers.openCount(),
            uptimeMs: Date.now() - startedAt,
        },
    };
}

const builderApi = Object.freeze({
    openStudio: eventHandlers.openStudio,
    grantAuthorizedSession: eventHandlers.grantAuthorizedSession,
    listProps: propService.listAllProps,
    getProp: propService.getProp,
    listNpcs: npcService.listAllNpcs,
    getNpc: npcService.getNpc,
    listShops: shopService.listShops,
    openDialogue: (player, npcOrId, dialogueId) => {
        const npc = typeof npcOrId === 'string' ? npcService.getNpc(npcOrId) : npcOrId;
        return dialogueService.openDialogue(player, npc || { npcId: 'api', name: 'NPC', position: player?.position }, { dialogueId });
    },
    openShop: (player, shopId, npcOrId = null) => {
        const npc = typeof npcOrId === 'string' ? npcService.getNpc(npcOrId) : npcOrId;
        return shopService.openShopForPlayer(player, shopId, npc);
    },
    status,
});

Exports.register('builder', builderApi);
Exports.register('openStudio', builderApi.openStudio);
Exports.register('grantAuthorizedSession', builderApi.grantAuthorizedSession);
Exports.register('listProps', builderApi.listProps);
Exports.register('getProp', builderApi.getProp);
Exports.register('listNpcs', builderApi.listNpcs);
Exports.register('getNpc', builderApi.getNpc);
Exports.register('openDialogue', builderApi.openDialogue);
Exports.register('openShop', builderApi.openShop);
Exports.register('listShops', builderApi.listShops);
Exports.register('status', status);

Events.on('playerConnect', (player) => {
    try { eventHandlers?.broadcastPublicNpcNametags?.(player); } catch (_) { }
});
Events.on('viccs:core:noclipChanged', (raw) => {
    try {
        const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const p = d?.player || (d?.playerId !== undefined && typeof PlayerManager !== 'undefined' ? PlayerManager.getById?.(d.playerId) : null);
        if (p) colliderSync.setPlayerNoclipPass(p, Boolean(d?.active));
    } catch (_) { }
});
Events.on('playerDisconnect', (player) => eventHandlers.handleDisconnect(player));
Events.on('playerDeath', (player) => eventHandlers.handleDeath(player));
Events.on('viccs:admin:permissions', () => {
    void eventHandlers.revalidateStudios(listOnlinePlayers);
});

Events.on('resourceStart', (name) => {
    if (!name) return;
    if (SHOP_ITEM_PROVIDERS.has(name)) {
        startedShopItemProviders.add(name);
    }
    if (!ready) return;
    if (name === 'hmp-shops') {
        const providersReady = areShopItemProvidersReady();
        shopService.syncAllToHmpShops({ deferMissingItems: !providersReady });
        if (!providersReady) {
            schedulePendingShopSyncFlush();
        } else {
            clearPendingShopSyncTimer();
        }
        return;
    }
    if (SHOP_ITEM_PROVIDERS.has(name) && shopService.getPendingSyncCount() > 0) {
        const providersReady = areShopItemProvidersReady();
        const synced = shopService.syncPendingToHmpShops({ deferMissingItems: !providersReady });
        if (synced > 0) {
            logger.info(`[viccs-builder] ${synced} loja(s) pendente(s) sincronizada(s) após start de '${name}'.`);
        }
        if (providersReady || shopService.getPendingSyncCount() === 0) {
            clearPendingShopSyncTimer();
        } else {
            schedulePendingShopSyncFlush();
        }
    }
});

Events.on('resourceStop', (name) => {
    if (name && name !== RESOURCE_NAME) return;
    clearPendingShopSyncTimer();
    if (streamerTimer) {
        clearInterval(streamerTimer);
        streamerTimer = null;
    }
    dialogueService.stopJanitor();
    shopService.destroyAllRuntime();
    npcService.destroyAllRuntime();
    propService.destroyAllRuntime();
    colliderSync.destroyAll();
    worldStreamer.clearAll();
});

(async function bootstrap() {
    try {
        const catalogLoaded = propService.loadCatalog();
        await database.init();
        const providersReady = areShopItemProvidersReady();
        const [pCount, nCount, dCount, sCount] = await Promise.all([
            propService.hydrateFromDb(),
            npcService.hydrateFromDb(),
            dialogueService.hydrateFromDb(),
            shopService.hydrateFromDb({ deferMissingItems: !providersReady }),
        ]);
        if (shopService.getPendingSyncCount() > 0) {
            logger.info(`[viccs-builder] ${shopService.getPendingSyncCount()} loja(s) aguardando registro de itens (viccs-items/viccs-quests).`);
            schedulePendingShopSyncFlush();
        }

        eventHandlers.register();
        registerCommands({
            hmp: Hmp,
            events: Events,
            config,
            checkAccess,
            openStudio: eventHandlers.openStudio,
            propService,
            npcService,
            dialogueService,
            shopService,
            database,
            logger,
        });

        const tickMs = Math.max(250, Number(config?.streaming?.tickMs) || 1000);
        streamerTimer = setInterval(() => worldStreamer.tick(Date.now()), tickMs);
        npcService.startAnimationScheduler();
        dialogueService.startJanitor();
        eventHandlers.broadcastPublicNpcNametags();

        ready = true;
        ViccsCore.registry?.register?.(RESOURCE_NAME, { version: RESOURCE_VERSION, priority: 45, status });
        logger.info(`[viccs-builder] Inicializado (${catalogLoaded} props no catálogo, ${pCount} props, ${nCount} NPCs, ${dCount} diálogos, ${sCount} lojas persistidas)`);
    } catch (err) {
        logger.error(`[viccs-builder] Falha na inicialização: ${err instanceof Error ? err.message : String(err)}`);
    }
})();

