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
const BROOM_STORAGE_HOLDER = 'BroomStorage';
const BROOM_ACTIVE_HOLDER = 'ActiveBroom';
const BROOM_MOVE_TIMEOUT_MS = 8000;
const BROOM_REVISION_TIMEOUT_MS = 5000;

function isActiveBroomHolder(holder) {
    return String(holder || '').trim().toLowerCase() === 'activebroom';
}

function isStorageBroomHolder(holder) {
    return String(holder || '').trim().toLowerCase() === 'broomstorage';
}

function isBroomItem(item) {
    if (!item || typeof item !== 'object') return false;
    const kind = String(item.kind || '').trim().toLowerCase();
    if (kind === 'mount') return true;
    const holder = String(item.holder || '').trim().toLowerCase();
    if (holder === 'broomstorage' || holder === 'activebroom') return true;
    const itemId = String(item.itemId || '').trim().toLowerCase();
    const name = String(item.name || '').trim().toLowerCase();
    return BROOM_ID_PATTERN.test(itemId) || BROOM_ID_PATTERN.test(name) || name === 'moontrimmer';
}

function isBroomRowEquipped(item) {
    return isActiveBroomHolder(item?.holder) || item?.equipped === true;
}

function buildBroomSummary(items = [], options = {}) {
    const canEquipServerSide = options?.canEquipServerSide === true;
    const ownedMap = new Map();
    const duplicateKeys = [];
    const equippedKeys = [];

    for (const item of Array.isArray(items) ? items : []) {
        if (!isBroomItem(item)) continue;
        const itemId = String(item.itemId || '').trim();
        const name = String(item.name || '').trim();
        const variation = String(item.variation || '').trim();
        const holder = String(item.holder || '').trim();
        const activeHolder = isActiveBroomHolder(holder);
        const storedHolder = isStorageBroomHolder(holder);
        const rowEquipped = isBroomRowEquipped(item);
        const key = item.source === 'native' || (!item.source && itemId)
            ? `n:${(itemId || name).toLowerCase()}:${variation.toLowerCase()}`
            : `c:${name.toLowerCase()}:${item.slot ?? ''}`;

        if (ownedMap.has(key)) {
            if (!duplicateKeys.includes(key)) duplicateKeys.push(key);
            const prev = ownedMap.get(key);
            if (activeHolder && !prev.isActiveHolder) {
                prev.holder = holder;
                prev.isActiveHolder = true;
                prev.isStoredHolder = false;
                prev.equipped = true;
                if (!equippedKeys.includes(key)) equippedKeys.unshift(key);
            } else if (rowEquipped && !prev.equipped) {
                prev.equipped = true;
                if (!equippedKeys.includes(key)) equippedKeys.push(key);
            }
            if (item.unique === true) prev.unique = true;
            continue;
        }

        const entry = {
            key,
            source: item.source === 'native' || (!item.source && itemId) ? 'native' : 'custom',
            itemId: itemId || null,
            name: name || itemId || 'broom',
            label: String(item.label || itemId || name || 'Vassoura'),
            holder: holder || null,
            isActiveHolder: activeHolder,
            isStoredHolder: storedHolder,
            variation: variation || null,
            unique: item.unique === true,
            amount: Math.max(1, Number(item.amount ?? item.count ?? 1) || 1),
            icon: String(item.icon || ''),
            equipped: rowEquipped,
        };
        ownedMap.set(key, entry);
        if (entry.equipped) {
            if (activeHolder) equippedKeys.unshift(key);
            else equippedKeys.push(key);
        }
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
            canEquipServerSide,
            knownStorageHolder: BROOM_STORAGE_HOLDER,
            knownEquippedHolder: BROOM_ACTIVE_HOLDER,
            unknownEquippedHolder: false,
            missingContract: canEquipServerSide
                ? null
                : 'player.inventory.move(itemId, { fromHolder: "BroomStorage", toHolder: "ActiveBroom", count: 1 }, callback)',
            reason: canEquipServerSide
                ? 'Troca autoritativa pelo servidor entre BroomStorage e ActiveBroom via player.inventory.move(). Se estiver montado, desmonte antes de trocar.'
                : 'Este host não expõe player.inventory.move(); a troca de vassoura ativa depende do menu nativo do jogo.',
        },
    };
}

function parseBroomKeyParts(rawKey) {
    const k = String(rawKey || '').trim();
    if (!k.toLowerCase().startsWith('n:')) return { itemId: '', variation: '' };
    const rest = k.slice(2);
    const sep = rest.indexOf(':');
    if (sep < 0) return { itemId: rest.trim(), variation: '' };
    return {
        itemId: rest.slice(0, sep).trim(),
        variation: rest.slice(sep + 1).trim(),
    };
}

function mapBroomMoveError(err) {
    const code = err && typeof err === 'object' && typeof err.code === 'string' && err.code.trim()
        ? err.code.trim()
        : 'BROOM_MOVE_FAILED';
    const rawMsg = err instanceof Error ? err.message : String(err?.message || err || '');
    const map = {
        INVALID_HOLDER: 'O host recusou a movimentação entre BroomStorage e ActiveBroom.',
        AMBIGUOUS_ITEM: 'Mais de uma vassoura idêntica encontrada; especifique a variação.',
        PLAYER_DISCONNECTED: 'Jogador desconectado durante a troca de vassoura.',
        NATIVE_APPLY_FAILED: 'O jogo recusou a troca de vassoura (desmonte antes de trocar).',
        NATIVE_APPLY_TIMEOUT: 'Tempo esgotado aguardando confirmação do jogo.',
        STALE_REVISION: 'O inventário mudou durante a troca; tente novamente.',
        REVISION_MISMATCH: 'O inventário mudou durante a troca; tente novamente.',
        BROOM_MOVE_TIMEOUT: 'Tempo esgotado aguardando o servidor confirmar a vassoura.',
    };
    return {
        code,
        message: map[code] || (rawMsg ? `Falha ao trocar vassoura: ${rawMsg}` : 'Não foi possível trocar a vassoura agora.'),
    };
}

function invokePlayerInventoryMove(player, itemId, moveOptions, timeoutMs = BROOM_MOVE_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
        if (!player?.inventory || typeof player.inventory.move !== 'function') {
            const err = new Error('player.inventory.move indisponível.');
            err.code = 'BROOM_MOVE_UNAVAILABLE';
            reject(err);
            return;
        }
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            const err = new Error('Timeout em player.inventory.move.');
            err.code = 'BROOM_MOVE_TIMEOUT';
            reject(err);
        }, timeoutMs);

        const done = (error, result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) reject(error);
            else resolve(result || {});
        };

        try {
            const ret = player.inventory.move(itemId, moveOptions, (error, result) => done(error, result));
            if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                Promise.resolve(ret).then(
                    (res) => done(null, res),
                    (err) => done(err, null),
                );
            }
        } catch (syncErr) {
            done(syncErr, null);
        }
    });
}

async function waitForInventoryRevisionSafe(player, revision, timeoutMs = BROOM_REVISION_TIMEOUT_MS) {
    const rev = Number(revision);
    if (!Number.isSafeInteger(rev) || rev <= 0) return null;
    if (typeof player?.inventory?.waitForRevision !== 'function') return null;
    let timer = null;
    try {
        return await Promise.race([
            Promise.resolve(player.inventory.waitForRevision(rev)),
            new Promise((resolve) => {
                timer = setTimeout(() => resolve(null), timeoutMs);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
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
    const broomMoveInFlight = new Set();
    let broomActionSeq = 0;

    function nextBroomActionResult(payload) {
        broomActionSeq += 1;
        return {
            seq: broomActionSeq,
            timestamp: Date.now(),
            ...payload,
        };
    }

    function canMoveBrooms(player) {
        return Boolean(player?.inventory && typeof player.inventory.move === 'function');
    }

    function readAuthoritativeBroomRows(player, fallbackItems = []) {
        if (typeof player?.inventory?.list === 'function') {
            try {
                const raw = player.inventory.list();
                if (Array.isArray(raw)) {
                    return raw.filter((row) => row && typeof row === 'object' && isBroomItem(row));
                }
            } catch (_) { }
        }
        return (Array.isArray(fallbackItems) ? fallbackItems : [])
            .filter((row) => row && typeof row === 'object' && row.source === 'native' && isBroomItem(row));
    }

    function findMatchingBroomRows(rows, { itemId, variation, key }, holderFilterFn) {
        const keyParts = parseBroomKeyParts(key);
        const wantedId = String(itemId || keyParts.itemId || '').trim().toLowerCase();
        const wantedVar = String(variation ?? keyParts.variation ?? '').trim().toLowerCase();
        if (!wantedId) return [];
        return rows.filter((row) => {
            if (!holderFilterFn(row.holder)) return false;
            const rowId = String(row.itemId || '').trim().toLowerCase();
            if (rowId !== wantedId) return false;
            if (wantedVar) {
                return String(row.variation || '').trim().toLowerCase() === wantedVar;
            }
            return true;
        });
    }

    async function handleBroomHolderAction(player, payload, currentState, { activeChar, action }) {
        const isEquip = action === 'broom:equip';
        const key = String(payload?.key || '').trim();
        const rawItemId = String(payload?.itemId || '').trim();
        const rawVariation = payload?.variation !== undefined && payload?.variation !== null
            ? String(payload.variation).trim()
            : '';

        if (!canMoveBrooms(player)) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: rawItemId || parseBroomKeyParts(key).itemId || null,
                code: 'BROOM_MOVE_UNAVAILABLE',
                message: 'Este host não expõe player.inventory.move(); troque a vassoura pelo menu nativo do jogo.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: nextState };
        }

        const pid = player.id;
        if (broomMoveInFlight.has(pid)) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: rawItemId || parseBroomKeyParts(key).itemId || null,
                code: 'BROOM_MOVE_IN_FLIGHT',
                message: 'Já existe uma troca de vassoura em andamento. Aguarde a confirmação.',
            });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: currentState };
        }

        const rows = readAuthoritativeBroomRows(player, currentState.items);
        const query = { itemId: rawItemId, variation: rawVariation, key };

        if (isEquip) {
            const alreadyActive = findMatchingBroomRows(rows, query, isActiveBroomHolder);
            if (alreadyActive.length > 0) {
                const chosen = alreadyActive[0];
                const lastAction = nextBroomActionResult({
                    ok: true,
                    action,
                    key,
                    itemId: String(chosen.itemId || rawItemId),
                    code: 'ALREADY_EQUIPPED',
                    alreadyEquipped: true,
                    message: 'Esta vassoura já está equipada em ActiveBroom.',
                });
                const nextState = await emitGridState(player, { lastAction });
                return { ok: true, alreadyEquipped: true, state: nextState };
            }
        } else {
            const activeMatches = findMatchingBroomRows(rows, query, isActiveBroomHolder);
            if (activeMatches.length === 0) {
                const storedMatches = findMatchingBroomRows(rows, query, isStorageBroomHolder);
                if (storedMatches.length > 0) {
                    const lastAction = nextBroomActionResult({
                        ok: true,
                        action,
                        key,
                        itemId: String(storedMatches[0].itemId || rawItemId),
                        code: 'ALREADY_STORED',
                        alreadyStored: true,
                        message: 'Esta vassoura já está guardada em BroomStorage.',
                    });
                    const nextState = await emitGridState(player, { lastAction });
                    return { ok: true, alreadyStored: true, state: nextState };
                }
            }
        }

        const sourceMatches = findMatchingBroomRows(
            rows,
            query,
            isEquip ? isStorageBroomHolder : isActiveBroomHolder,
        );

        if (sourceMatches.length === 0) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: rawItemId || parseBroomKeyParts(key).itemId || null,
                code: isEquip ? 'BROOM_NOT_STORED' : 'BROOM_NOT_EQUIPPED',
                message: isEquip
                    ? 'Vassoura não encontrada em BroomStorage.'
                    : 'Vassoura não está equipada em ActiveBroom.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: nextState };
        }

        if (sourceMatches.length > 1) {
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: String(sourceMatches[0].itemId || rawItemId),
                code: 'AMBIGUOUS_ITEM',
                message: 'Mais de uma vassoura correspondente encontrada; especifique variação.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: lastAction.code, error: lastAction.message, state: nextState };
        }

        const targetRow = sourceMatches[0];
        const canonicalItemId = String(targetRow.itemId || '').trim();
        const moveOptions = {
            fromHolder: isEquip ? BROOM_STORAGE_HOLDER : BROOM_ACTIVE_HOLDER,
            toHolder: isEquip ? BROOM_ACTIVE_HOLDER : BROOM_STORAGE_HOLDER,
            count: 1,
        };
        if (targetRow.variation) {
            moveOptions.variation = String(targetRow.variation).trim();
        }
        if (targetRow.unique === true) {
            moveOptions.unique = true;
        }

        broomMoveInFlight.add(pid);
        try {
            const result = await invokePlayerInventoryMove(player, canonicalItemId, moveOptions);
            await waitForInventoryRevisionSafe(player, result?.revision);
            const invApi = getInventoryApi?.();
            if (invApi?.native?.save && activeChar?.id) {
                await Promise.resolve(invApi.native.save(player, activeChar)).catch(() => { });
            }
            audioCue?.(player, 'uiConfirm', 1.1);
            const lastAction = nextBroomActionResult({
                ok: true,
                action,
                key,
                itemId: canonicalItemId,
                fromHolder: moveOptions.fromHolder,
                toHolder: moveOptions.toHolder,
                revision: result?.revision ?? null,
                code: isEquip ? 'BROOM_EQUIPPED' : 'BROOM_STORED',
                message: isEquip
                    ? 'Vassoura equipada em ActiveBroom!'
                    : 'Vassoura guardada em BroomStorage.',
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: true, state: nextState, result };
        } catch (err) {
            const mapped = mapBroomMoveError(err);
            logger?.warn?.(`[viccs-ui] broom move recusado player=#${pid} item=${canonicalItemId} ${moveOptions.fromHolder}->${moveOptions.toHolder} (${mapped.code}: ${mapped.message})`);
            audioCue?.(player, 'denied', 1.1);
            const lastAction = nextBroomActionResult({
                ok: false,
                action,
                key,
                itemId: canonicalItemId,
                code: mapped.code,
                message: mapped.message,
            });
            const nextState = await emitGridState(player, { lastAction });
            return { ok: false, code: mapped.code, error: mapped.message, state: nextState };
        } finally {
            broomMoveInFlight.delete(pid);
        }
    }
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
        const brooms = buildBroomSummary(items, { canEquipServerSide: canMoveBrooms(player) });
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
            lastAction: options.lastAction || null,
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

        if (action === 'broom:equip' || action === 'broom:unequip') {
            return handleBroomHolderAction(player, payload, currentState, { activeChar, action });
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
    isActiveBroomHolder,
    isStorageBroomHolder,
    isBroomRowEquipped,
    buildBroomSummary,
    BROOM_STORAGE_HOLDER,
    BROOM_ACTIVE_HOLDER,
};

