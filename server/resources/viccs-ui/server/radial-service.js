// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Menu Radial no TAB (Servidor Autoritativo)
// Arquivo: server/radial-service.js
//
// Regras fechadas:
//   - Zero estado duplicado: não guarda item, quantidade nem efeito.
//   - Única persistência própria: mapeamento slot livre (4..8) -> item
//     por personagem, validado ao vivo contra `inventoryGrid` a cada
//     abertura e a cada uso.
//   - Slots fixos: 1 = Varinha (contrato `wand`), 2 = Vassoura,
//     3 = Montaria (runtime nativo cliente em ArcaneMP 1.20.0).
//   - Slots livres: 4..8 = consumíveis/itens do inventário real.
//   - Log estruturado: [viccs-radial][use]
// ═══════════════════════════════════════════════════════════════

'use strict';

const { checkWandOwnership } = require('./wand-guard');

const RADIAL_TOTAL_SLOTS = 8;
const RADIAL_FREE_MIN_SLOT = 4;
const RADIAL_FREE_MAX_SLOT = 8;

const DEFAULT_WAND_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/apprentice-wand.png';
const DEFAULT_BROOM_ICON = 'fw://resources/viccs-ui/ui/assets/hl/brooms/moontrimmer.jpg';
const DEFAULT_MOUNT_ICON = 'fw://resources/viccs-ui/ui/assets/hl/collectibles/hippogriff-feather.png';

function createRadialService(deps = {}) {
    const getCoreApi = deps.getCoreApi || (() => null);
    const getDatabase = deps.getDatabase || (() => null);
    const getInventoryGrid = deps.getInventoryGrid || (() => null);
    const getWandApi = deps.getWandApi || (() => null);
    const getInventoryApi = deps.getInventoryApi || (() => null);
    const getQuestsApi = deps.getQuestsApi || (() => null);
    const getWandsApi = deps.getWandsApi || (() => null);
    const customHasWand = typeof deps.hasWand === 'function' ? deps.hasWand : null;
    const getNeedsApi = deps.getNeedsApi || (() => null);
    const notify = typeof deps.notify === 'function' ? deps.notify : () => {};
    const audioCue = typeof deps.audioCue === 'function' ? deps.audioCue : () => {};
    const onBindingsChanged = typeof deps.onBindingsChanged === 'function' ? deps.onBindingsChanged : null;
    const logger = deps.logger || { info() {}, warn() {}, debug() {} };
    const nowFn = typeof deps.now === 'function' ? deps.now : () => Date.now();

    function getActiveCharacterId(player) {
        try {
            const core = getCoreApi();
            const active = core?.characters?.active?.(player);
            const id = Number(active?.id || 0);
            if (Number.isSafeInteger(id) && id > 0) return id;
        } catch (_) {}
        const fallback = Number(player?.characterId || 0);
        return Number.isSafeInteger(fallback) && fallback > 0 ? fallback : 0;
    }

    function logUse({ player, slot, kind, item, accepted, reason, remaining }) {
        const pid = Number(player?.id ?? 0);
        const remStr = remaining === null || remaining === undefined ? '-' : String(remaining);
        logger.info?.(
            `[viccs-radial][use] player=#${pid} slot=${slot} kind=${kind || '-'} item=${item || '-'} accepted=${Boolean(accepted)} reason=${reason || 'ok'} remaining=${remStr}`,
        );
    }

    async function resolveWandOwnership(player, charId) {
        const wandApi = getWandApi();
        if (customHasWand) {
            const owned = Boolean(await customHasWand(player, charId));
            return { ok: owned, owned, source: owned ? 'custom_guard' : null, reason: owned ? 'ok' : 'wand_not_owned' };
        }
        if (typeof wandApi?.hasWand === 'function') {
            const owned = Boolean(await wandApi.hasWand(player, charId));
            return { ok: owned, owned, source: owned ? 'wand_api_guard' : null, reason: owned ? 'ok' : 'wand_not_owned' };
        }
        let questState = null;
        const questsApi = getQuestsApi();
        if (typeof questsApi?.getState === 'function') {
            try { questState = await questsApi.getState(player); } catch (_) { questState = null; }
        }
        return checkWandOwnership({
            characterId: charId,
            player,
            inventoryApi: getInventoryApi(),
            questState,
            wandsApi: getWandsApi(),
            logger,
        });
    }

    async function buildState(player, options = {}) {
        const charId = getActiveCharacterId(player);
        const invGrid = getInventoryGrid();
        const wandApi = getWandApi();
        const db = getDatabase();

        const gridState = options.gridState || (invGrid?.buildPlayerGridState
            ? await invGrid.buildPlayerGridState(player).catch(() => null)
            : null);

        const wandEquipped = Boolean(wandApi?.isEquipped?.(player));
        const wandManaLocked = Boolean(wandApi?.isManaLocked?.(player?.id ?? player));
        const wandOwnership = await resolveWandOwnership(player, charId);
        const wandOwned = Boolean(wandOwnership.ok);
        const equippedBroom = gridState?.brooms?.equippedItem || null;

        const bindings = (charId && db?.getRadialBindings)
            ? await db.getRadialBindings(charId).catch(() => [])
            : [];
        const bindingBySlot = new Map();
        for (const b of Array.isArray(bindings) ? bindings : []) {
            if (b && b.slotIndex >= RADIAL_FREE_MIN_SLOT && b.slotIndex <= RADIAL_FREE_MAX_SLOT) {
                bindingBySlot.set(b.slotIndex, b);
            }
        }

        const slots = [
            {
                slot: 1,
                kind: 'wand',
                fixed: true,
                label: 'Varinha',
                subtitle: !wandOwned
                    ? 'Adquira no Olivaras'
                    : (wandManaLocked ? 'Mana esgotada' : (wandEquipped ? 'Guardar varinha' : 'Sacar varinha')),
                icon: DEFAULT_WAND_ICON,
                equipped: wandEquipped,
                owned: wandOwned,
                manaLocked: wandManaLocked,
                available: wandOwned || wandEquipped,
                amount: null,
            },
            {
                slot: 2,
                kind: 'broom',
                fixed: true,
                label: equippedBroom?.label || 'Vassoura',
                subtitle: equippedBroom ? 'Montar / desmontar vassoura' : 'Nenhuma vassoura equipada',
                icon: equippedBroom?.icon || DEFAULT_BROOM_ICON,
                broomItemId: equippedBroom?.itemId || null,
                available: Boolean(equippedBroom),
                amount: null,
            },
            {
                slot: 3,
                kind: 'mount',
                fixed: true,
                label: 'Montaria',
                subtitle: 'Invocar / desmontar montaria',
                icon: DEFAULT_MOUNT_ICON,
                available: false, // Validado ao vivo no cliente via FlyingMount / GroundMount
                amount: null,
            },
        ];

        for (let slot = RADIAL_FREE_MIN_SLOT; slot <= RADIAL_FREE_MAX_SLOT; slot++) {
            const binding = bindingBySlot.get(slot) || null;
            if (!binding) {
                slots.push({
                    slot,
                    kind: 'empty',
                    fixed: false,
                    label: 'Slot vazio',
                    subtitle: 'Abra o Inventário (I) para equipar',
                    icon: null,
                    available: false,
                    amount: 0,
                    key: null,
                    itemId: null,
                });
                continue;
            }

            const resolved = invGrid?.resolveRadialItem
                ? await invGrid.resolveRadialItem(player, binding, { gridState }).catch(() => null)
                : null;

            if (!resolved || !resolved.available || resolved.amount <= 0) {
                // Fonte única: item acabou ou sumiu -> aparece vazio (zero estado fantasma), sem apagar binding silenciosamente?
                // Mostramos vazio "+" na UI e mantemos binding só até o jogador reabastecer ou remover; uso recusa com item_missing.
                slots.push({
                    slot,
                    kind: 'empty',
                    fixed: false,
                    label: 'Slot vazio',
                    subtitle: 'Item indisponível · Abra o Inventário (I)',
                    icon: null,
                    available: false,
                    amount: 0,
                    key: null,
                    itemId: null,
                    missingBinding: true,
                    boundItemId: binding.itemId || null,
                });
                continue;
            }

            slots.push({
                slot,
                kind: 'item',
                fixed: false,
                label: resolved.label,
                subtitle: resolved.usable ? 'Solte para usar' : 'Item não consumível',
                icon: resolved.icon || null,
                key: resolved.key,
                itemId: resolved.itemId,
                source: resolved.source,
                variation: resolved.variation || '',
                category: resolved.category,
                rarity: resolved.rarity || 'common',
                usable: Boolean(resolved.usable),
                available: true,
                amount: resolved.amount,
            });
        }

        return {
            characterId: charId,
            slots,
            bindings: bindings.map((b) => ({
                slot: b.slotIndex,
                key: b.key,
                itemId: b.itemId,
                source: b.source,
                variation: b.variation || '',
            })),
            updatedAt: nowFn(),
        };
    }

    async function emitState(player, options = {}) {
        if (!player || player.connected === false) return null;
        const state = await buildState(player, options);
        try {
            player.emit?.('viccs:radial:state', JSON.stringify(state));
        } catch (_) {}
        return state;
    }

    async function handleAssign(player, rawPayload) {
        if (!player || player.connected === false) {
            return { ok: false, reason: 'player_disconnected' };
        }
        const charId = getActiveCharacterId(player);
        if (!charId) {
            return { ok: false, reason: 'no_character', message: 'Nenhum personagem ativo.' };
        }
        const data = typeof rawPayload === 'string'
            ? (() => { try { return JSON.parse(rawPayload || '{}'); } catch (_) { return {}; } })()
            : (rawPayload || {});

        const slot = Math.trunc(Number(data.slot));
        if (!Number.isInteger(slot) || slot < RADIAL_FREE_MIN_SLOT || slot > RADIAL_FREE_MAX_SLOT) {
            return { ok: false, reason: 'invalid_slot', message: 'Apenas os espaços 4 a 8 podem ser equipados.' };
        }

        const db = getDatabase();
        const invGrid = getInventoryGrid();
        if (!db?.saveRadialBinding || !db?.clearRadialBinding) {
            return { ok: false, reason: 'db_unavailable', message: 'Persistência do radial indisponível.' };
        }

        const rawKey = String(data.key || '').trim();
        if (!rawKey && !data.itemId) {
            await db.clearRadialBinding(charId, slot);
            const state = await emitState(player);
            if (onBindingsChanged) await Promise.resolve(onBindingsChanged(player)).catch(() => {});
            audioCue(player, 'uiClick', 1.0);
            return { ok: true, slot, cleared: true, state };
        }

        const resolved = invGrid?.resolveRadialItem
            ? await invGrid.resolveRadialItem(player, {
                key: rawKey,
                itemId: data.itemId || null,
                source: data.source || null,
                variation: data.variation || '',
            })
            : null;

        if (!resolved || !resolved.available || resolved.amount <= 0) {
            return {
                ok: false,
                reason: 'item_missing',
                message: 'Você não possui este item no inventário para equipar no radial.',
            };
        }

        if (!resolved.usable) {
            return {
                ok: false,
                reason: 'item_not_usable',
                message: 'Apenas itens utilizáveis ou consumíveis podem ser equipados no radial.',
            };
        }

        await db.saveRadialBinding(charId, slot, {
            key: resolved.key,
            itemId: resolved.itemId,
            source: resolved.source,
            variation: resolved.variation || '',
        });

        audioCue(player, 'uiConfirm', 1.0);
        const state = await emitState(player);
        if (onBindingsChanged) await Promise.resolve(onBindingsChanged(player)).catch(() => {});
        return {
            ok: true,
            slot,
            itemId: resolved.itemId,
            key: resolved.key,
            label: resolved.label,
            state,
        };
    }

    async function handleClear(player, rawPayload) {
        const data = typeof rawPayload === 'string'
            ? (() => { try { return JSON.parse(rawPayload || '{}'); } catch (_) { return {}; } })()
            : (rawPayload || {});
        return handleAssign(player, { slot: data.slot, key: '', itemId: null });
    }

    async function handleUse(player, rawPayload) {
        if (!player || player.connected === false) {
            logUse({ player, slot: '-', kind: '-', item: '-', accepted: false, reason: 'player_disconnected', remaining: null });
            return { ok: false, reason: 'player_disconnected' };
        }
        const data = typeof rawPayload === 'string'
            ? (() => { try { return JSON.parse(rawPayload || '{}'); } catch (_) { return {}; } })()
            : (rawPayload || {});

        const slot = Math.trunc(Number(data.slot));
        if (!Number.isInteger(slot) || slot < 1 || slot > RADIAL_TOTAL_SLOTS) {
            logUse({ player, slot: data.slot ?? '-', kind: '-', item: '-', accepted: false, reason: 'invalid_slot', remaining: null });
            return { ok: false, reason: 'invalid_slot', message: 'Espaço radial inválido.' };
        }

        // Slot fixo 1: Varinha (autoridade única no contrato `wand` do viccs-ui + wand-guard)
        if (slot === 1) {
            const wandApi = getWandApi();
            const isEquipped = Boolean(wandApi?.isEquipped?.(player));
            const manaLocked = Boolean(wandApi?.isManaLocked?.(player?.id ?? player));
            if (!isEquipped) {
                const wandOwnership = await resolveWandOwnership(player, getActiveCharacterId(player));
                if (!wandOwnership.ok) {
                    logUse({ player, slot, kind: 'wand', item: 'wand', accepted: false, reason: 'WAND_NOT_OWNED', remaining: null });
                    notify(player, {
                        title: 'Varinha',
                        description: 'Você precisa adquirir sua varinha no Olivaras antes de equipá-la.',
                        tone: 'warning',
                        duration: 2800,
                    });
                    return {
                        ok: false,
                        slot,
                        kind: 'wand',
                        reason: 'WAND_NOT_OWNED',
                        detail: wandOwnership.reason,
                        message: 'Você precisa adquirir sua varinha no Olivaras antes de equipá-la.',
                    };
                }
            }
            if (!isEquipped && manaLocked) {
                logUse({ player, slot, kind: 'wand', item: 'wand', accepted: false, reason: 'WAND_MANA_LOCKED', remaining: null });
                return { ok: false, slot, kind: 'wand', reason: 'WAND_MANA_LOCKED', message: 'Sem mana para sacar a varinha.' };
            }
            logUse({ player, slot, kind: 'wand', item: 'wand', accepted: true, reason: 'delegate_wand_contract', remaining: null });
            return { ok: true, slot, kind: 'wand', action: 'wand:toggle', reason: 'ok', equipped: isEquipped };
        }

        // Slot fixo 2: Vassoura (executado pelo global nativo `Broom` no cliente)
        if (slot === 2) {
            logUse({ player, slot, kind: 'broom', item: 'broom', accepted: true, reason: 'delegate_native_broom', remaining: null });
            return { ok: true, slot, kind: 'broom', action: 'broom:toggle', reason: 'ok' };
        }

        // Slot fixo 3: Montaria (executado pelos globais nativos `FlyingMount`/`GroundMount` no cliente)
        if (slot === 3) {
            logUse({ player, slot, kind: 'mount', item: 'mount', accepted: true, reason: 'delegate_native_mount', remaining: null });
            return { ok: true, slot, kind: 'mount', action: 'mount:toggle', reason: 'ok' };
        }

        // Slots livres 4..8: itens/consumíveis do inventário real (`inventoryGrid`)
        const charId = getActiveCharacterId(player);
        if (!charId) {
            logUse({ player, slot, kind: 'item', item: '-', accepted: false, reason: 'no_character', remaining: null });
            return { ok: false, slot, kind: 'item', reason: 'no_character', message: 'Nenhum personagem ativo.' };
        }

        const db = getDatabase();
        const invGrid = getInventoryGrid();
        const bindings = db?.getRadialBindings ? await db.getRadialBindings(charId) : [];
        const binding = (Array.isArray(bindings) ? bindings : []).find((b) => b.slotIndex === slot) || null;
        if (!binding) {
            logUse({ player, slot, kind: 'item', item: '-', accepted: false, reason: 'empty_slot', remaining: 0 });
            return { ok: false, slot, kind: 'item', reason: 'empty_slot', message: 'Este espaço do radial está vazio.' };
        }

        if (!invGrid?.useConsumableForRadial || !invGrid?.resolveRadialItem) {
            logUse({ player, slot, kind: 'item', item: binding.itemId || binding.key, accepted: false, reason: 'inventory_contract_unavailable', remaining: null });
            return { ok: false, slot, kind: 'item', reason: 'inventory_contract_unavailable', message: 'Inventário indisponível no momento.' };
        }

        const preCheck = await invGrid.resolveRadialItem(player, binding);
        if (!preCheck || !preCheck.available || preCheck.amount <= 0) {
            logUse({ player, slot, kind: 'item', item: binding.itemId || binding.key, accepted: false, reason: 'item_missing', remaining: 0 });
            notify(player, {
                title: 'Radial (TAB)',
                description: 'Você não possui mais este item no inventário.',
                tone: 'warning',
                duration: 2400,
            });
            const state = await emitState(player, { gridState: preCheck?.state });
            return { ok: false, slot, kind: 'item', reason: 'item_missing', message: 'Você não possui mais este item no inventário.', remainingAmount: 0, state };
        }

        const useRes = await invGrid.useConsumableForRadial(player, binding);
        const remaining = useRes.remainingAmount !== undefined ? useRes.remainingAmount : null;
        logUse({
            player,
            slot,
            kind: 'item',
            item: useRes.itemId || preCheck.itemId || binding.key,
            accepted: Boolean(useRes.ok),
            reason: useRes.ok ? (useRes.code || 'ok') : (useRes.reason || useRes.code || 'use_refused'),
            remaining,
        });

        // Se o item declarou efeito de necessidade direto via contrato (opcional)
        if (useRes.ok && useRes.needsEffect && typeof getNeedsApi()?.applyEffect === 'function') {
            try { await getNeedsApi().applyEffect(player, useRes.needsEffect); } catch (_) {}
        }

        const nextState = await emitState(player, { gridState: useRes.state });
        if (!useRes.ok) {
            return {
                ok: false,
                slot,
                kind: 'item',
                reason: useRes.code || useRes.reason || 'use_refused',
                message: useRes.error || useRes.reason || 'Não foi possível usar este item.',
                remainingAmount: remaining,
                state: nextState,
            };
        }

        return {
            ok: true,
            slot,
            kind: 'item',
            code: useRes.code || 'ITEM_USED',
            itemId: useRes.itemId || preCheck.itemId,
            remainingAmount: remaining,
            healed: useRes.healed ?? null,
            state: nextState,
        };
    }

    return Object.freeze({
        RADIAL_TOTAL_SLOTS,
        RADIAL_FREE_MIN_SLOT,
        RADIAL_FREE_MAX_SLOT,
        buildState,
        emitState,
        handleAssign,
        handleClear,
        handleUse,
    });
}

module.exports = {
    createRadialService,
    RADIAL_TOTAL_SLOTS,
    RADIAL_FREE_MIN_SLOT,
    RADIAL_FREE_MAX_SLOT,
    DEFAULT_WAND_ICON,
    DEFAULT_BROOM_ICON,
    DEFAULT_MOUNT_ICON,
};

