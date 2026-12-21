// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Authoritative Spatial Grid Inventory Service
// Arquivo: server/inventory-grid-service.js
// Descrição: Coordena configuração balanceável, persistência de
//            posições (x, y, rotated), registro do Expansor de Mochila
//            Mágica e eventos em tempo real de consumo com VFX/SFX.
// ═══════════════════════════════════════════════════════════════

'use strict';

const GridEngine = require('../ui/inventory/grid-engine');
const { HL_COLLECTIBLES, buildCollectibleGridRules } = require('./hl-collectibles');

const BROOM_ID_PATTERN = /^(?:native:)?(?:mount_)?broom[a-z0-9_]*$/i;

function isBroomItem(item) {
    if (!item || typeof item !== 'object') return false;
    const kind = String(item.kind || '').trim().toLowerCase();
    if (kind === 'mount') return true;
    const holder = String(item.holder || '').trim().toLowerCase();
    if (holder === 'broomstorage') return true;
    const itemId = String(item.itemId || '').trim().toLowerCase();
    const name = String(item.name || '').trim().toLowerCase();
    return BROOM_ID_PATTERN.test(itemId) || BROOM_ID_PATTERN.test(name) || name === 'moontrimmer';
}

function buildBroomSummary(items = []) {
    const ownedMap = new Map();
    const duplicateKeys = [];
    const equippedKeys = [];

    for (const item of Array.isArray(items) ? items : []) {
        if (!isBroomItem(item)) continue;
        const itemId = String(item.itemId || '').trim();
        const name = String(item.name || '').trim();
        const variation = String(item.variation || '').trim();
        const holder = String(item.holder || '').trim();
        const key = item.source === 'native'
            ? `n:${(itemId || name).toLowerCase()}:${variation.toLowerCase()}`
            : `c:${name.toLowerCase()}:${item.slot ?? ''}`;

        if (ownedMap.has(key)) {
            if (!duplicateKeys.includes(key)) duplicateKeys.push(key);
            const prev = ownedMap.get(key);
            if (item.equipped === true && !prev.equipped) {
                prev.equipped = true;
                if (!equippedKeys.includes(key)) equippedKeys.push(key);
            }
            continue;
        }

        const entry = {
            key,
            source: item.source === 'native' ? 'native' : 'custom',
            itemId: itemId || null,
            name: name || itemId || 'broom',
            label: String(item.label || itemId || name || 'Vassoura'),
            holder: holder || null,
            variation: variation || null,
            amount: Math.max(1, Number(item.amount ?? item.count ?? 1) || 1),
            icon: String(item.icon || ''),
            equipped: item.equipped === true,
        };
        ownedMap.set(key, entry);
        if (entry.equipped) equippedKeys.push(key);
    }

    const owned = [...ownedMap.values()];
    const hasConflict = equippedKeys.length > 1;
    const equippedKey = equippedKeys.length ? equippedKeys[0] : null;
    const equippedItem = equippedKey ? ownedMap.get(equippedKey) : null;

    return {
        owned,
        count: owned.length,
        equippedKey,
        equippedItem,
        hasConflict,
        duplicateKeys,
        capability: {
            canEquipServerSide: false,
            knownStorageHolder: 'BroomStorage',
            unknownEquippedHolder: true,
            missingContract: 'hmp-inventory.native.move(player, itemId, { fromHolder, toHolder }) + equipped mount holder name + adoptNative for BroomStorage',
            reason: 'A troca de vassoura ativa depende do menu nativo do jogo até o host/hmp-inventory expor o contrato de holder equipado e adoção de BroomStorage.',
        },
    };
}

function deepMergeConfig(base, override) {
    if (!override || typeof override !== 'object') return { ...base };
    const collectibleRules = buildCollectibleGridRules();
    return {
        ...base,
        ...override,
        grid: { ...(base.grid || {}), ...(override.grid || {}) },
        weight: { ...(base.weight || {}), ...(override.weight || {}) },
        expanderItem: { ...(base.expanderItem || {}), ...(override.expanderItem || {}) },
        consumeDefaults: { ...(base.consumeDefaults || {}), ...(override.consumeDefaults || {}) },
        categoryAliases: { ...(base.categoryAliases || {}), ...(override.categoryAliases || {}) },
        items: { ...collectibleRules, ...(base.items || {}), ...(override.items || {}) },
        categories: Array.isArray(override.categories) && override.categories.length
            ? [...override.categories]
            : [...(base.categories || GridEngine.DEFAULT_CATEGORIES)],
    };
}

function createInventoryGridService({
    resourceName = 'viccs-ui',
    defaultConfig = {},
    loadConfigOverride = null,
    getDatabase,
    getInventoryApi,
    getCoreApi,
    notify,
    audioCue,
    logger,
} = {}) {
    let config = deepMergeConfig({}, defaultConfig);
    try {
        if (typeof loadConfigOverride === 'function') {
            const custom = loadConfigOverride();
            if (custom && typeof custom === 'object') {
                config = deepMergeConfig(config, custom);
            }
        }
    } catch (error) {
        logger?.warn?.(`[viccs-ui] Fallback na config de inventário: ${error instanceof Error ? error.message : String(error)}`);
    }

    function getGridBounds(bonusRows = 0) {
        const cols = Math.max(6, Math.min(12, Math.trunc(Number(config.grid?.cols) || 10)));
        const baseRows = Math.max(3, Math.min(12, Math.trunc(Number(config.grid?.baseRows) || 5)));
        const maxRows = Math.max(baseRows, Math.min(16, Math.trunc(Number(config.grid?.maxRows) || 10)));
        const safeBonus = Math.max(0, Math.min(maxRows - baseRows, Math.trunc(Number(bonusRows) || 0)));
        const rows = baseRows + safeBonus;
        const step = Math.max(1, Math.trunc(Number(config.grid?.expanderRowStep) || 1));
        const maxExpansions = Math.floor((maxRows - baseRows) / step);
        const appliedExpansions = Math.floor(safeBonus / step);
        return {
            cols,
            baseRows,
            maxRows,
            bonusRows: safeBonus,
            rows,
            expanderRowStep: step,
            appliedExpansions,
            maxExpansions,
            safeCols: Math.max(2, Math.trunc(Number(config.grid?.safeCols) || 4)),
        };
    }

    function buildItemSpecsMap(items = []) {
        const specs = {};
        for (const item of items) {
            const key = GridEngine.itemInstanceKey(item);
            if (!key) continue;
            specs[key] = GridEngine.resolveItemSpec(item, config);
        }
        return specs;
    }

    async function buildPlayerGridState(player, options = {}) {
        const coreApi = getCoreApi?.();
        const invApi = getInventoryApi?.();
        const db = getDatabase?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        const charName = String(activeChar?.name || player?.nickname || 'Bruxo(a)');

        let invData = { items: [], custom: [], native: [], usedSlots: 0, weight: 0, container: { slots: 36, maxWeight: 60 } };
        if (options.invData) {
            invData = options.invData;
        } else if (invApi?.inventory?.get && player) {
            try {
                invData = await invApi.inventory.get(player);
            } catch (_) { }
        }

        const stored = charId && db?.getInventoryLayout
            ? await db.getInventoryLayout(charId)
            : { characterId: charId, bonusRows: 0, bonusWeightKg: 0, placements: {}, safePins: [] };

        const bounds = getGridBounds(stored?.bonusRows || 0);
        const items = Array.isArray(invData?.items) ? invData.items : [];
        const reconciled = GridEngine.reconcilePlacements(items, stored?.placements || {}, bounds.cols, bounds.rows, config);

        // Persiste caso itens novos tenham recebido posição automática
        if (charId && db?.saveInventoryLayout && JSON.stringify(reconciled.placements) !== JSON.stringify(stored?.placements || {})) {
            await db.saveInventoryLayout(charId, { placements: reconciled.placements }).catch(() => { });
        }

        const weight = GridEngine.computeWeightSummary(items, config, stored?.bonusWeightKg || 0);
        const itemSpecs = buildItemSpecsMap(items);
        const brooms = buildBroomSummary(items);
        const totalCells = bounds.cols * bounds.rows;
        let occupiedCells = 0;
        for (const p of Object.values(reconciled.placements)) {
            const d = GridEngine.getEffectiveDimensions(p, p.rotated);
            occupiedCells += d.width * d.height;
        }

        return {
            characterId: charId,
            characterName: charName,
            house: String(player?.house || 'gryffindor').toLowerCase(),
            grid: {
                ...bounds,
                renderRows: Math.max(bounds.rows, reconciled.effectiveRows),
                totalCells,
                occupiedCells,
            },
            weight,
            categories: [...(config.categories || GridEngine.DEFAULT_CATEGORIES)],
            placements: reconciled.placements,
            itemSpecs,
            brooms,
            safePins: Array.isArray(stored?.safePins) ? stored.safePins : [],
            items,
            expanderConfig: {
                name: String(config.expanderItem?.name || 'magic_bag_expander'),
                label: String(config.expanderItem?.label || 'Expansor de Mochila Mágica'),
                rowBonus: bounds.expanderRowStep,
                weightBonusKg: Number(config.weight?.expanderBonusKg ?? config.expanderItem?.weightBonusKg ?? 10),
            },
        };
    }

    async function emitGridState(player, options = {}) {
        if (!player || player.connected === false) return null;
        const state = await buildPlayerGridState(player, options);
        try {
            player.emit('viccs:inventory:grid:state', JSON.stringify(state));
        } catch (_) { }
        return state;
    }

    async function handleGridAction(player, rawPayload) {
        if (!player || player.connected === false) return { ok: false, error: 'Jogador desconectado.' };
        let payload = rawPayload || {};
        if (typeof rawPayload === 'string') {
            try { payload = JSON.parse(rawPayload || '{}'); } catch (_) { payload = {}; }
        }
        const action = String(payload?.action || 'request').trim().toLowerCase();
        const coreApi = getCoreApi?.();
        const activeChar = coreApi?.characters?.active?.(player) || null;
        const charId = Number(activeChar?.id || 0);
        const db = getDatabase?.();

        if (!charId) {
            return { ok: false, error: 'Nenhum personagem ativo selecionado.' };
        }

        const currentState = await buildPlayerGridState(player);
        if (action === 'request') {
            await emitGridState(player);
            return { ok: true, state: currentState };
        }

        if (action === 'place') {
            const key = String(payload.key || '').trim();
            const existingPlacement = currentState.placements?.[key];
            const matchedItem = currentState.items.find((it) => GridEngine.itemInstanceKey(it) === key);
            if (!existingPlacement || !matchedItem) {
                return { ok: false, error: 'Item não encontrado na mochila.' };
            }
            const spec = GridEngine.resolveItemSpec(matchedItem, config);
            const nextRotated = spec.rotatable ? Boolean(payload.rotated) : false;
            const dim = GridEngine.getEffectiveDimensions(spec, nextRotated);
            const nx = Math.trunc(Number(payload.x));
            const ny = Math.trunc(Number(payload.y));
            const maxRows = Math.max(currentState.grid.rows, currentState.grid.renderRows);

            if (!GridEngine.canPlaceItem(currentState.placements, currentState.grid.cols, maxRows, {
                x: nx,
                y: ny,
                width: dim.width,
                height: dim.height,
            }, key)) {
                await emitGridState(player);
                return { ok: false, error: 'Espaço inválido ou ocupado na grade da mochila.' };
            }

            const nextPlacements = {
                ...currentState.placements,
                [key]: {
                    key,
                    x: nx,
                    y: ny,
                    w: spec.w,
                    h: spec.h,
                    rotated: nextRotated,
                },
            };
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { placements: nextPlacements });
            }
            audioCue?.(player, 'uiClick', 1.0);
            const nextState = await emitGridState(player);
            return { ok: true, state: nextState };
        }

        if (action === 'rotate') {
            const key = String(payload.key || '').trim();
            const matchedItem = currentState.items.find((it) => GridEngine.itemInstanceKey(it) === key);
            const spec = matchedItem ? GridEngine.resolveItemSpec(matchedItem, config) : null;
            const maxRows = Math.max(currentState.grid.rows, currentState.grid.renderRows);
            const rotatedRes = GridEngine.rotatePlacement(currentState.placements, key, currentState.grid.cols, maxRows, spec);
            if (!rotatedRes.ok) {
                return { ok: false, error: rotatedRes.reason || 'Não foi possível rotacionar o item.' };
            }
            const nextPlacements = {
                ...currentState.placements,
                [key]: rotatedRes.placement,
            };
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { placements: nextPlacements });
            }
            audioCue?.(player, 'uiClick', 1.0);
            const nextState = await emitGridState(player);
            return { ok: true, state: nextState };
        }

        if (action === 'organize') {
            const packed = GridEngine.autoPackItems(
                currentState.items,
                currentState.grid.cols,
                currentState.grid.rows,
                config,
            );
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { placements: packed.placements });
            }
            audioCue?.(player, 'parchmentOpen', 1.4);
            const nextState = await emitGridState(player);
            return { ok: true, state: nextState };
        }

        if (action === 'safe') {
            const key = String(payload.key || '').trim();
            const wantSafe = Boolean(payload.safe);
            const curPins = [...(currentState.safePins || [])];
            const nextPins = wantSafe
                ? [key, ...curPins.filter((x) => x !== key)].slice(0, 4)
                : curPins.filter((x) => x !== key);
            if (db?.saveInventoryLayout) {
                await db.saveInventoryLayout(charId, { safePins: nextPins });
            }
            audioCue?.(player, 'uiClick', 1.0);
            const nextState = await emitGridState(player);
            return { ok: true, state: nextState };
        }

        return { ok: false, error: 'Ação de inventário desconhecida.' };
    }

    function registerExpanderItem() {
        const invApi = getInventoryApi?.();
        const db = getDatabase?.();
        const expCfg = config.expanderItem || {};
        const itemName = String(expCfg.name || 'magic_bag_expander').trim();
        if (!invApi?.items?.register) return false;

        try {
            if (typeof invApi.items.get === 'function' && invApi.items.get(itemName)) {
                return true;
            }
            invApi.items.register({
                name: itemName,
                label: String(expCfg.label || 'Expansor de Mochila Mágica'),
                description: String(expCfg.description || 'Expande permanentemente a capacidade da sua mochila mágica.'),
                icon: String(expCfg.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/magic-bag-expander.png'),
                category: String(expCfg.category || 'Equipamentos'),
                kind: 'item',
                weight: Number(expCfg.weightKg ?? 0.45),
                maxStack: Math.max(1, Math.trunc(Number(expCfg.maxStack) || 5)),
                referenceValue: Math.max(10, Number(expCfg.referenceValue) || 180),
                usable: true,
                consumable: true,
                resource: resourceName,
                async use(ctx) {
                    const p = ctx?.player;
                    const charId = Number(ctx?.character?.id || getCoreApi?.()?.characters?.active?.(p)?.id || 0);
                    if (!p || !charId || !db?.getInventoryLayout) {
                        ctx.cancelled = true;
                        ctx.consume = false;
                        return;
                    }
                    const layout = await db.getInventoryLayout(charId);
                    const bounds = getGridBounds(layout?.bonusRows || 0);
                    const maxBonusRows = Math.max(0, bounds.maxRows - bounds.baseRows);
                    if ((layout?.bonusRows || 0) >= maxBonusRows) {
                        ctx.cancelled = true;
                        ctx.consume = false;
                        notify?.(p, {
                            title: expCfg.label || 'Expansor de Mochila Mágica',
                            description: `Sua mochila já atingiu a expansão arcana máxima (${bounds.maxRows} linhas / ${bounds.cols * bounds.maxRows} espaços).`,
                            tone: 'warning',
                            duration: 3600,
                        });
                        return;
                    }

                    const stepRows = bounds.expanderRowStep;
                    const weightStep = Number(config.weight?.expanderBonusKg ?? expCfg.weightBonusKg ?? 10);
                    const nextBonusRows = Math.min(maxBonusRows, (layout?.bonusRows || 0) + stepRows);
                    const maxBonusWeight = Math.max(0, (Number(config.weight?.maxCapKg) || 85) - (Number(config.weight?.baseMaxKg) || 35));
                    const nextBonusWeight = Math.min(maxBonusWeight, (Number(layout?.bonusWeightKg) || 0) + weightStep);

                    await db.saveInventoryLayout(charId, {
                        bonusRows: nextBonusRows,
                        bonusWeightKg: nextBonusWeight,
                    });
                    ctx.consume = true;

                    const afterBounds = getGridBounds(nextBonusRows);
                    try {
                        p.emit('viccs:inventory:expanded', JSON.stringify({
                            bonusRows: nextBonusRows,
                            bonusWeightKg: nextBonusWeight,
                            rows: afterBounds.rows,
                            cols: afterBounds.cols,
                        }));
                    } catch (_) { }

                    notify?.(p, {
                        title: 'Mochila Expandida!',
                        description: `Extensão Indetectável aplicada: agora ${afterBounds.cols * afterBounds.rows} espaços e +${weightStep.toFixed(0)} kg de carga.`,
                        tone: 'success',
                        duration: 4200,
                    });
                },
            });
            return true;
        } catch (error) {
            logger?.warn?.(`[viccs-ui] Falha ao registrar '${itemName}': ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    function registerCollectibleItems() {
        const invApi = getInventoryApi?.();
        if (!invApi?.items?.register) return 0;
        let registered = 0;
        for (const entry of HL_COLLECTIBLES) {
            try {
                if (typeof invApi.items.get === 'function' && invApi.items.get(entry.name)) {
                    continue;
                }
                invApi.items.register({
                    name: entry.name,
                    label: entry.label,
                    description: entry.description,
                    icon: entry.icon,
                    category: entry.category,
                    kind: 'item',
                    weight: Number(entry.weightKg) || 0.2,
                    maxStack: Math.max(1, Math.trunc(Number(entry.maxStack) || 99)),
                    referenceValue: Math.max(1, Math.trunc(Number(entry.referenceValue) || 25)),
                    usable: false,
                    consumable: false,
                    resource: resourceName,
                });
                registered += 1;
            } catch (error) {
                logger?.warn?.(`[viccs-ui] Coletável '${entry.name}' ignorado no registro: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return registered;
    }

    async function handleItemUsed(context) {
        const player = context?.player;
        if (!player || player.connected === false) return;
        const invApi = getInventoryApi?.();
        let invData = null;
        if (invApi?.inventory?.get) {
            try { invData = await invApi.inventory.get(player); } catch (_) { }
        }

        const item = context?.item || {};
        const key = context?.source === 'native'
            ? `n:${String(context.itemId || item.nativeId || item.name || '').trim()}:${String(context.variation || '').trim()}`
            : `c:${String(item.name || '').trim()}:${context.slot ?? ''}`;
        const spec = GridEngine.resolveItemSpec(item, config);
        const expName = String(config.expanderItem?.name || 'magic_bag_expander').toLowerCase();
        const isExpander = String(item.name || '').toLowerCase() === expName;

        const matchingRow = Array.isArray(invData?.items)
            ? invData.items.find((r) => GridEngine.itemInstanceKey(r) === key)
            : null;
        const remainingAmount = matchingRow ? Math.max(0, Number(matchingRow.amount) || 0) : 0;

        let floatingText = '-1';
        if (isExpander) {
            floatingText = `+${getGridBounds().expanderRowStep * 10} Espaços`;
        } else if (spec.category === 'Consumíveis' || spec.category === 'Poções') {
            floatingText = 'Consumido';
        }

        try {
            player.emit('viccs:inventory:consumed', JSON.stringify({
                key,
                itemName: String(item.name || ''),
                label: spec.label,
                deltaAmount: context?.consume ? 1 : 0,
                consumed: Boolean(context?.consume),
                remainingAmount,
                floatingText,
                rarity: spec.rarity,
                vfx: spec.useVfx,
                sfx: spec.useSfx,
                isExpander,
                timestamp: Date.now(),
            }));
        } catch (_) { }

        try {
            player.emit('viccs:inventory:consumeFx', JSON.stringify({
                itemName: String(item.name || ''),
                label: spec.label,
                sfx: spec.useSfx,
                vfx: spec.useVfx,
                isExpander,
            }));
        } catch (_) { }

        await emitGridState(player, { invData });
    }

    return Object.freeze({
        getConfig: () => config,
        getGridBounds,
        registerExpanderItem,
        registerCollectibleItems,
        buildPlayerGridState,
        emitGridState,
        handleGridAction,
        handleItemUsed,
    });
}

module.exports = {
    createInventoryGridService,
    deepMergeConfig,
    isBroomItem,
    buildBroomSummary,
};

