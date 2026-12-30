// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Guard Server-Side de Posse da Varinha
// Arquivo: server/resources/viccs-ui/server/wand-guard.js
//
// Regra (Fase 1): o jogador só pode sacar/equipar varinha se possuir
// `diagon_apprentice_wand` no inventário OU `ollivanders_completed_at`
// comprovado. Fail-closed: se nenhuma fonte comprovar posse (inclusive
// quando a API estiver indisponível), a posse é negada.
// ═══════════════════════════════════════════════════════════════

'use strict';

const WAND_ITEM_ID = 'diagon_apprentice_wand';

function countItemInInventoryPayload(payload, targetItemId = WAND_ITEM_ID) {
    if (!payload || typeof payload !== 'object') return 0;
    const target = String(targetItemId || WAND_ITEM_ID).trim().toLowerCase();
    let total = 0;

    const scanList = (list) => {
        if (!Array.isArray(list)) return;
        for (const entry of list) {
            if (!entry || typeof entry !== 'object') continue;
            const id = String(entry.name || entry.item || entry.itemId || '').trim().toLowerCase();
            if (id !== target) continue;
            const qty = Number(entry.quantity ?? entry.amount ?? entry.count ?? 1);
            if (Number.isFinite(qty) && qty > 0) total += qty;
        }
    };

    if (Array.isArray(payload)) {
        scanList(payload);
    } else {
        scanList(payload.items);
        scanList(payload.custom);
        scanList(payload.native);
    }

    return total;
}

async function checkWandOwnership({
    characterId = null,
    character = null,
    player = null,
    inventoryApi = null,
    questState = null,
    wandsApi = null,
    itemId = WAND_ITEM_ID,
    logger = null,
} = {}) {
    const targetItem = String(itemId || WAND_ITEM_ID).trim() || WAND_ITEM_ID;
    const targetLower = targetItem.toLowerCase();
    const cid = Number(characterId ?? character?.id ?? player?.characterId ?? 0) || 0;
    let checkedAnySource = false;

    if (character?.ollivanders_completed_at || character?.wand?.ollivanders_completed_at) {
        return { ok: true, owned: true, source: 'character_ollivanders', reason: 'ok' };
    }

    if (questState && typeof questState === 'object') {
        checkedAnySource = true;
        if (
            questState.ollivanders_completed_at
            || questState.wand?.ollivanders_completed_at
            || questState.canonicalWand?.ollivanders_completed_at
            || questState.wandCompleted === true
        ) {
            return { ok: true, owned: true, source: 'quest_state_ollivanders', reason: 'ok' };
        }
        const steps = questState.materialsEvaluation?.steps;
        if (Array.isArray(steps)) {
            const wandStep = steps.find(
                (s) => String(s?.item || '').trim().toLowerCase() === targetLower,
            );
            if (wandStep && (wandStep.completed === true || Number(wandStep.ownedQty) >= 1)) {
                return { ok: true, owned: true, source: 'quest_state_material', reason: 'ok' };
            }
        }
    }

    if (inventoryApi?.inventory && player) {
        if (typeof inventoryApi.inventory.has === 'function') {
            checkedAnySource = true;
            try {
                if (await inventoryApi.inventory.has(player, targetItem, 1)) {
                    return { ok: true, owned: true, source: 'inventory_api_has', reason: 'ok' };
                }
            } catch (err) {
                logger?.warn?.(`[wand-guard] erro em inventoryApi.inventory.has: ${err instanceof Error ? err.message : String(err)}`);
            }
        } else if (typeof inventoryApi.inventory.get === 'function') {
            checkedAnySource = true;
            try {
                const payload = await inventoryApi.inventory.get(player);
                if (countItemInInventoryPayload(payload, targetItem) >= 1) {
                    return { ok: true, owned: true, source: 'inventory_api_get', reason: 'ok' };
                }
            } catch (err) {
                logger?.warn?.(`[wand-guard] erro em inventoryApi.inventory.get: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }

    if (player?.inventory) {
        if (typeof player.inventory.has === 'function') {
            checkedAnySource = true;
            try {
                if (await player.inventory.has(targetItem, 1)) {
                    return { ok: true, owned: true, source: 'player_inventory_has', reason: 'ok' };
                }
            } catch (err) {
                logger?.warn?.(`[wand-guard] erro em player.inventory.has: ${err instanceof Error ? err.message : String(err)}`);
            }
        } else if (typeof player.inventory.list === 'function') {
            checkedAnySource = true;
            try {
                const rows = await player.inventory.list();
                if (countItemInInventoryPayload(rows, targetItem) >= 1) {
                    return { ok: true, owned: true, source: 'player_inventory_list', reason: 'ok' };
                }
            } catch (err) {
                logger?.warn?.(`[wand-guard] erro em player.inventory.list: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }

    if (wandsApi && typeof wandsApi.get === 'function' && cid > 0) {
        checkedAnySource = true;
        try {
            const wandRow = await wandsApi.get(cid);
            if (wandRow?.ollivanders_completed_at) {
                return { ok: true, owned: true, source: 'wands_api', reason: 'ok' };
            }
        } catch (err) {
            logger?.warn?.(`[wand-guard] erro em wandsApi.get: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    return {
        ok: false,
        owned: false,
        source: null,
        reason: checkedAnySource ? 'wand_not_owned' : 'api_unavailable',
    };
}

async function hasWand(options = {}) {
    const result = await checkWandOwnership(options);
    return Boolean(result.ok);
}

module.exports = {
    WAND_ITEM_ID,
    countItemInInventoryPayload,
    checkWandOwnership,
    hasWand,
};
