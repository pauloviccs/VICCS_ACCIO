// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Registro Único de Itens, Mundo e Ferramentas
// Arquivo: server/main.js
// Prioridade: 21 (logo após viccs-core em 20; zero ciclos)
// Exports: catalog, registry, worldNodes, tools, status
// ═══════════════════════════════════════════════════════════════

'use strict';

const path = require('node:path');
const defaultConfig = require('../config/default.json');
const defaultCatalog = require('../config/catalog.default.json');
const defaultNodesConfig = require('../config/world-nodes.default.json');
const { createItemCatalogService } = require('./catalog-service');
const { createWorldInteractionService } = require('./worldInteractionService');
const { createToolDurabilityService } = require('./toolDurabilityService');

const RESOURCE_NAME = 'viccs-items';
const RESOURCE_VERSION = '1.0.0';
const startedAt = Date.now();

const Hmp = Imports.get('hmp-lib');
const Inventory = Imports.get('hmp-inventory');
const ViccsCore = Imports.get('viccs-core');
const logger = Hmp.logger.create(RESOURCE_NAME);

let ready = false;
let lastError = '';
let config;

try {
    config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
} catch (error) {
    logger.warn(`Fallback de config em ${RESOURCE_NAME}: ${error instanceof Error ? error.message : String(error)}`);
    config = defaultConfig;
}

const overridesDir = ViccsCore.balance?.resolveOverridesDir
    ? ViccsCore.balance.resolveOverridesDir()
    : path.resolve(process.cwd(), 'data', 'overrides');
const catalogOverridePath = path.join(overridesDir, 'viccs-items-catalog.json');
const worldNodesOverridePath = path.join(overridesDir, 'viccs-world-nodes.json');

function getOptApi(name) {
    try {
        return ViccsCore?.safeImport ? ViccsCore.safeImport(name) : Imports.get(name);
    } catch (_) {
        return null;
    }
}

const catalogService = createItemCatalogService({
    defaultCatalog,
    overridePath: catalogOverridePath,
    logger,
    getInventoryApi: () => Inventory,
});

const tools = createToolDurabilityService({
    getCoreApi: () => getOptApi('hmp-core'),
    getInventoryApi: () => Inventory,
    getEconomyApi: () => getOptApi('viccs-economy'),
    getCatalogApi: () => catalogApi,
    events: Events,
    logger,
    getRepairGalleonMultiplier: () => Number(config?.tools?.repairGalleonMultiplier ?? 1),
});

function resolveRequiredToolLabel(requiredTool) {
    const toolId = String(requiredTool || '').trim();
    if (!toolId) return null;
    const def = catalogApi.get(toolId);
    const baseLabel = String(def?.label || catalogApi.label(toolId, toolId) || toolId).trim();
    const tierNum = Number(def?.tier);
    if (Number.isFinite(tierNum) && tierNum >= 1 && !/\(T\d+\)/i.test(baseLabel)) {
        return `${baseLabel} (T${Math.trunc(tierNum)})`;
    }
    return baseLabel;
}

function matchesRequiredTool(itemId, toolType, tier, requiredTool) {
    const req = String(requiredTool || '').trim().toLowerCase();
    if (!req) return true;
    const eqId = String(itemId || '').trim().toLowerCase();
    const eqType = String(toolType || '').trim().toLowerCase();
    const eqTier = Number(tier ?? 1) || 1;
    let matches = eqId === req;
    if (!matches && req.endsWith('*')) {
        matches = eqId.startsWith(req.slice(0, -1));
    }
    if (!matches) {
        const tierMatch = req.match(/^([a-z0-9_]+?)_t(\d+)$/);
        if (tierMatch) {
            const reqPrefix = `${tierMatch[1]}_t`;
            const reqTier = Number(tierMatch[2]) || 1;
            const eqTierMatch = eqId.match(/^([a-z0-9_]+?)_t(\d+)$/);
            if (eqId.startsWith(reqPrefix) && eqTierMatch && Number(eqTierMatch[2]) >= reqTier) {
                matches = true;
            }
        }
    }
    if (!matches && eqType && req === eqType) {
        matches = true;
    }
    if (!matches && eqType && req.includes(eqType) && eqTier >= 1) {
        const tierMatch = req.match(/_t(\d+)$/);
        if (!tierMatch || eqTier >= (Number(tierMatch[1]) || 1)) {
            matches = true;
        }
    }
    return matches;
}

function isInventoryToolRow(row, def) {
    const meta = row?.metadata && typeof row.metadata === 'object' ? row.metadata : {};
    const kinds = [def?.kind, row?.kind, meta.kind]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
    if (kinds.includes('tool')) return true;
    const equipSlots = [def?.equipSlot, row?.equipSlot, meta.equipSlot]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
    return equipSlots.includes('tool');
}

function getInventoryCustomRows(invView) {
    if (!invView || typeof invView !== 'object') return [];
    if (Array.isArray(invView.custom)) return invView.custom;
    if (Array.isArray(invView.items)) {
        return invView.items.filter((row) => row && row.source !== 'native');
    }
    return [];
}

async function tryAutoEquipCompatibleTool(player, requiredTool) {
    if (!Inventory?.inventory?.get || typeof tools?.equipTool !== 'function') {
        return { foundMatching: false, tool: null };
    }
    let invView;
    try {
        invView = await Inventory.inventory.get(player);
    } catch (_) {
        return { foundMatching: false, tool: null };
    }
    const rows = getInventoryCustomRows(invView);
    const candidates = [];
    let foundMatchingBroken = false;

    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const itemId = String(row.name || row.itemId || '').trim();
        if (!itemId) continue;
        const def = catalogApi.get(itemId);
        if (!isInventoryToolRow(row, def)) continue;
        const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
        const toolType = meta.toolType || def?.toolType || '';
        const tier = Number(meta.tier ?? def?.tier ?? 1) || 1;
        if (!matchesRequiredTool(itemId, toolType, tier, requiredTool)) continue;

        const maxDur = Number(meta.maxDurability ?? def?.durabilityMax ?? 100);
        const rawDur = meta.durability;
        const dur = (rawDur === undefined || rawDur === null || rawDur === '')
            ? (Number.isFinite(maxDur) && maxDur > 0 ? maxDur : 100)
            : Number(rawDur);
        const broken = meta.broken === true || (Number.isFinite(dur) && dur <= 0);
        if (broken) {
            foundMatchingBroken = true;
            continue;
        }
        candidates.push({ row, itemId, tier, durability: Number.isFinite(dur) ? dur : 0, slot: Number(row.slot) || 0 });
    }

    if (candidates.length === 0) {
        return { foundMatching: foundMatchingBroken, tool: null };
    }

    candidates.sort((a, b) => {
        if (b.tier !== a.tier) return b.tier - a.tier;
        if (b.durability !== a.durability) return b.durability - a.durability;
        return a.slot - b.slot;
    });

    for (const cand of candidates) {
        const identifier = cand.row.metadata?.instanceId || cand.row.slot;
        try {
            const eqRes = await tools.equipTool(player, identifier, 'main');
            if (eqRes?.ok) {
                const refreshed = await tools.getEquippedTool(player, 'main');
                if (refreshed && !refreshed.broken && Number(refreshed.durability) > 0) {
                    logger.info?.(`Auto-equipada ferramenta compatível '${refreshed.itemId}' para '${requiredTool}'.`);
                    return { foundMatching: true, tool: refreshed, autoEquipped: true };
                }
            }
        } catch (err) {
            logger.warn?.(`Falha ao auto-equipar ferramenta '${cand.itemId}': ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    return { foundMatching: true, tool: null };
}

const worldNodes = createWorldInteractionService({
    defaultNodesConfig,
    overridePath: worldNodesOverridePath,
    resource: RESOURCE_NAME,
    getInteractApi: () => getOptApi('hmp-interact'),
    events: Events,
    logger,
    resolveToolLabel: resolveRequiredToolLabel,
    // Mantém Alt+F consistente com o Olho Mágico (nunca F direto)
    checkRequiredTool: async ({ player, requiredTool }) => {
        const reqLabel = resolveRequiredToolLabel(requiredTool);
        const eq = await tools.getEquippedTool(player, 'main');
        const req = String(requiredTool || '').trim().toLowerCase();
        if (!req) {
            return { ok: true, tool: eq || null };
        }

        let equippedBroken = false;
        if (eq) {
            const eqType = eq.toolType || eq.metadata?.toolType || '';
            const eqTier = eq.tier ?? eq.metadata?.tier ?? 1;
            if (matchesRequiredTool(eq.itemId, eqType, eqTier, req)) {
                if (!eq.broken && Number(eq.durability) > 0) {
                    return { ok: true, tool: eq };
                }
                equippedBroken = true;
            }
        }

        // Fallback seguro: auto-equipa ferramenta compatível do inventário
        const autoRes = await tryAutoEquipCompatibleTool(player, req);
        if (autoRes.tool) {
            return { ok: true, tool: autoRes.tool, autoEquipped: true };
        }

        if (equippedBroken || autoRes.foundMatching) {
            return {
                ok: false,
                reason: 'tool_broken',
                requiredTool,
                requiredToolLabel: reqLabel,
            };
        }

        return {
            ok: false,
            reason: 'missing_tool',
            requiredTool,
            requiredToolLabel: reqLabel,
        };
    },
});

const catalogApi = Object.freeze({
    list: (filters) => catalogService.list(filters),
    get: (idOrAlias) => catalogService.get(idOrAlias),
    resolve: (idOrAlias) => catalogService.resolve(idOrAlias),
    label: (idOrAlias, fallback) => catalogService.label(idOrAlias, fallback),
    price: (idOrAlias) => catalogService.price(idOrAlias),
    gridRules: () => catalogService.gridRules(),
    search: (query, filters) => catalogService.search(query, filters),
    buildDynamicShopOffers: (itemIds, options) => catalogService.buildDynamicShopOffers(itemIds, options),
});

const registryApi = Object.freeze({
    upsert: (rawDef, opts) => {
        const res = catalogService.upsert(rawDef, opts);
        if (res?.ok) {
            Events.emit('viccs:items:catalogReloaded', {
                action: 'upsert',
                itemId: res.item?.id || null,
                count: catalogService.getStats().total,
                timestamp: Date.now(),
            });
        }
        return res;
    },
    remove: (id) => {
        const res = catalogService.remove(id);
        if (res?.ok) {
            Events.emit('viccs:items:catalogReloaded', {
                action: 'remove',
                itemId: String(id || '').toLowerCase(),
                count: catalogService.getStats().total,
                timestamp: Date.now(),
            });
        }
        return res;
    },
    reload: () => {
        const res = catalogService.reload();
        if (Inventory) catalogService.registerWithInventory(Inventory);
        Events.emit('viccs:items:catalogReloaded', {
            action: 'reload',
            count: catalogService.getStats().total,
            timestamp: Date.now(),
        });
        return res;
    },
    registerWithInventory: (invApi = Inventory) => catalogService.registerWithInventory(invApi),
    getBalanceConfig: () => ({ ...config }),
});

function status() {
    return {
        resource: RESOURCE_NAME,
        version: RESOURCE_VERSION,
        ready,
        lastError,
        catalog: catalogService.getStats(),
        worldNodes: worldNodes.getStats(),
        uptimeMs: Date.now() - startedAt,
    };
}

Exports.register('catalog', catalogApi);
Exports.register('registry', registryApi);
Exports.register('worldNodes', worldNodes);
Exports.register('tools', tools);
Exports.register('status', status);

const balanceWatcher = ViccsCore.balance?.createOverrideWatcher
    ? ViccsCore.balance.createOverrideWatcher({
        overridesDir,
        overrideFile: 'viccs-items.json',
        intervalMs: 5000,
        allowlist: ['viccs-items.json'],
        onReload: () => {
            try {
                config = ViccsCore.config.load(RESOURCE_NAME, defaultConfig);
                logger.info('Hot-reload viccs-items.json aplicado.');
                Events.emit('viccs:items:balanceReloaded', { config, timestamp: Date.now() });
            } catch (err) {
                logger.warn(`Erro no hot-reload viccs-items.json: ${err instanceof Error ? err.message : String(err)}`);
            }
        },
    })
    : null;

const catalogWatcher = ViccsCore.balance?.createOverrideWatcher
    ? ViccsCore.balance.createOverrideWatcher({
        overridesDir,
        overrideFile: 'viccs-items-catalog.json',
        intervalMs: 5000,
        allowlist: ['viccs-items-catalog.json'],
        onReload: () => {
            try {
                catalogService.reload();
                if (Inventory) catalogService.registerWithInventory(Inventory);
                const stats = catalogService.getStats();
                logger.info(`Hot-reload viccs-items-catalog.json aplicado (total=${stats.total}, overrides=${stats.overrides ?? 0}).`);
                Events.emit('viccs:items:catalogReloaded', {
                    action: 'watch',
                    count: stats.total,
                    timestamp: Date.now(),
                });
            } catch (err) {
                logger.warn(`Erro no hot-reload viccs-items-catalog.json: ${err instanceof Error ? err.message : String(err)}`);
            }
        },
    })
    : null;

const worldNodesWatcher = ViccsCore.balance?.createOverrideWatcher
    ? ViccsCore.balance.createOverrideWatcher({
        overridesDir,
        overrideFile: 'viccs-world-nodes.json',
        intervalMs: 5000,
        allowlist: ['viccs-world-nodes.json'],
        onReload: () => {
            try {
                worldNodes.reload();
                logger.info(`Hot-reload viccs-world-nodes.json aplicado (nos=${worldNodes.list().length}).`);
            } catch (err) {
                logger.warn(`Erro no hot-reload viccs-world-nodes.json: ${err instanceof Error ? err.message : String(err)}`);
            }
        },
    })
    : null;

ViccsCore.registry.register(RESOURCE_NAME, {
    version: RESOURCE_VERSION,
    priority: 21,
    enabled: true,
    ready: false,
    statusProvider: status,
});

Events.on('resourceStop', (name) => {
    if (!name || name === RESOURCE_NAME) {
        balanceWatcher?.stop?.();
        catalogWatcher?.stop?.();
        worldNodesWatcher?.stop?.();
        worldNodes.stop();
        ready = false;
        ViccsCore.registry.setReady(RESOURCE_NAME, false);
        logger.info('viccs-items encerrado');
    }
});

Events.on('resourceStart', (name) => {
    if (name === 'hmp-inventory') {
        catalogService.reload();
        if (Inventory) catalogService.registerWithInventory(Inventory);
        return;
    }
    if (name === 'hmp-interact') {
        worldNodes.registerAll();
        return;
    }
    if (name && name !== RESOURCE_NAME) return;

    try {
        catalogService.reload();
        if (Inventory) catalogService.registerWithInventory(Inventory);
        worldNodes.registerAll();
        balanceWatcher?.start?.();
        catalogWatcher?.start?.();
        worldNodesWatcher?.start?.();
        ready = true;
        ViccsCore.registry.setReady(RESOURCE_NAME, true);
        const stats = catalogService.getStats();
        logger.info(`viccs-items pronto (${stats.total} itens unificados, Alt+F em nós/estações, watcher 5s ativo).`);
    } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        ready = false;
        logger.error(`Falha na inicialização: ${lastError}`);
        throw error;
    }
});
