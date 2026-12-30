// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Tool Durability & Equip Service (Frente D)
// Arquivo: server/resources/viccs-items/server/toolDurabilityService.js
// Descricao: Slot de ferramenta separado dos 6 slots HL (`Head..Back`),
//            persistido em `core.metadata.setCharacter(charId,
//            'viccs:equippedTools', ...)`. Desgaste seguro via
//            remove+re-add preservando `metadata.instanceId`.
//            Regra anti-perda: ferramentas rare/arcane/legendary
//            NUNCA quebram definitivamente (`broken: true`).
// ═══════════════════════════════════════════════════════════════

'use strict';

const EQUIPPED_TOOLS_METADATA_KEY = 'viccs:equippedTools';
const DEFAULT_TOOL_SLOT = 'main';
const NON_DESTRUCTIBLE_RARITIES = new Set(['rare', 'arcane', 'legendary']);
const RESERVED_HL_GEAR_SLOTS = new Set(['head', 'face', 'neck', 'hand', 'outfit', 'back']);
const TOOL_SLOT_REGEX = /^[a-z][a-z0-9_-]{0,23}$/i;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const RARITY_REPAIR_FACTOR = Object.freeze({
    common: 1.0,
    uncommon: 1.25,
    rare: 1.6,
    arcane: 2.0,
    legendary: 2.6,
});

function toFiniteNumber(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function toPositiveInt(value, fallback = 1) {
    const n = Math.trunc(toFiniteNumber(value) ?? NaN);
    return Number.isFinite(n) && n > 0 ? n : fallback;
}

function normalizeRarity(raw) {
    const clean = String(raw || 'common').trim().toLowerCase();
    return RARITY_REPAIR_FACTOR[clean] !== undefined ? clean : 'common';
}

function normalizeToolSlot(rawSlot) {
    const clean = String(rawSlot ?? DEFAULT_TOOL_SLOT).trim().toLowerCase();
    if (!TOOL_SLOT_REGEX.test(clean)) return null;
    // Garante isolamento total dos 6 slots HL (`Head..Back`)
    if (RESERVED_HL_GEAR_SLOTS.has(clean)) return null;
    return clean;
}

function sanitizePlainObject(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
        if (UNSAFE_KEYS.has(k)) continue;
        out[k] = v;
    }
    return out;
}

function normalizeRepairMaterial(raw) {
    if (!raw) return null;
    if (typeof raw === 'string') {
        const itemId = raw.trim();
        return itemId ? { itemId, amount: 1 } : null;
    }
    if (typeof raw === 'object' && !Array.isArray(raw)) {
        const itemId = String(raw.itemId || raw.item || raw.name || '').trim();
        if (!itemId) return null;
        const amount = toPositiveInt(raw.amount ?? raw.qty ?? raw.count, 1);
        return { itemId, amount };
    }
    return null;
}

function computeRepairQuote(itemDef = {}, metadata = {}, options = {}) {
    const def = itemDef && typeof itemDef === 'object' ? itemDef : {};
    const meta = metadata && typeof metadata === 'object' ? metadata : {};
    const rarity = normalizeRarity(def.rarity || meta.rarity || 'common');
    const maxDurability = toPositiveInt(meta.maxDurability ?? def.durabilityMax ?? 100, 100);
    const rawDur = toFiniteNumber(meta.durability);
    const durability = rawDur === null ? maxDurability : Math.max(0, Math.min(maxDurability, Math.trunc(rawDur)));
    const missingDurability = Math.max(0, maxDurability - durability);
    const isBroken = meta.broken === true || durability <= 0;

    if (missingDurability === 0 && !isBroken) {
        return {
            needsRepair: false,
            rarity,
            durability,
            maxDurability,
            missingDurability: 0,
            ratio: 0,
            multiplier: 1,
            galleons: 0,
            repairMaterial: null,
        };
    }

    const ratio = Math.max(0, Math.min(1, missingDurability / maxDurability));
    const rawMult = toFiniteNumber(options.repairGalleonMultiplier ?? def.repairGalleonMultiplier ?? meta.repairGalleonMultiplier);
    const multiplier = rawMult !== null && rawMult >= 0 ? rawMult : 1;

    const buyPrice = toFiniteNumber(def.buyPrice);
    const rarityFactor = RARITY_REPAIR_FACTOR[rarity] || 1.0;
    const baseCost = buyPrice !== null && buyPrice > 0
        ? Math.max(2, Math.ceil(buyPrice * 0.35 * Math.max(0.1, ratio)))
        : Math.max(1, Math.ceil(missingDurability * 0.12 * rarityFactor));

    const galleons = multiplier === 0 ? 0 : Math.max(1, Math.round(baseCost * multiplier));
    const repairMaterial = normalizeRepairMaterial(meta.repairMaterial || def.repairMaterial || null);

    return {
        needsRepair: true,
        rarity,
        durability,
        maxDurability,
        missingDurability,
        ratio: Math.round(ratio * 1000) / 1000,
        multiplier,
        galleons,
        repairMaterial,
    };
}

function isToolRow(row, itemDef) {
    const meta = row?.metadata && typeof row.metadata === 'object' ? row.metadata : {};
    const kinds = [itemDef?.kind, row?.kind, meta.kind]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
    if (kinds.includes('tool')) return true;

    const equipSlots = [itemDef?.equipSlot, row?.equipSlot, meta.equipSlot]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
    return equipSlots.includes('tool');
}

function getCustomRows(invView) {
    if (!invView || typeof invView !== 'object') return [];
    if (Array.isArray(invView.custom)) return invView.custom;
    if (Array.isArray(invView.items)) {
        return invView.items.filter((row) => row && row.source !== 'native');
    }
    return [];
}

function findRowByIdentifier(rows, identifier) {
    if (identifier === null || identifier === undefined || identifier === '') return null;
    if (typeof identifier === 'number' && Number.isInteger(identifier)) {
        return rows.find((r) => r && Number(r.slot) === identifier) || null;
    }
    const text = String(identifier).trim();
    if (!text) return null;

    // 1. Prioridade absoluta para metadata.instanceId
    const byInstance = rows.find((r) => r?.metadata?.instanceId && String(r.metadata.instanceId) === text);
    if (byInstance) return byInstance;

    // 2. Slot numerico como string
    if (/^\d+$/.test(text)) {
        const slotNum = Number(text);
        const bySlot = rows.find((r) => r && Number(r.slot) === slotNum);
        if (bySlot) return bySlot;
    }

    // 3. Fallback por name/itemId (se existir)
    return rows.find((r) => r && String(r.name || r.itemId || '') === text) || null;
}

function createToolDurabilityService({
    getCoreApi = null,
    getInventoryApi = null,
    getEconomyApi = null,
    getCatalogApi = null,
    events = null,
    logger = null,
    now = () => Date.now(),
    getRepairGalleonMultiplier = null,
} = {}) {
    function logWarn(msg) {
        if (logger && typeof logger.warn === 'function') {
            try { logger.warn(`[tool-durability] ${msg}`); } catch (_) {}
        }
    }

    function emitEvent(name, payload) {
        if (!events || typeof events.emit !== 'function') return;
        try {
            events.emit(name, payload);
        } catch (err) {
            logWarn(`Falha ao emitir '${name}': ${err?.message || String(err)}`);
        }
    }

    function resolveCore() {
        try { return typeof getCoreApi === 'function' ? getCoreApi() : null; } catch (_) { return null; }
    }

    function resolveInventory() {
        try { return typeof getInventoryApi === 'function' ? getInventoryApi() : null; } catch (_) { return null; }
    }

    function resolveEconomy() {
        try { return typeof getEconomyApi === 'function' ? getEconomyApi() : null; } catch (_) { return null; }
    }

    function resolveCatalog() {
        try { return typeof getCatalogApi === 'function' ? getCatalogApi() : null; } catch (_) { return null; }
    }

    function resolveItemDef(itemId, invApi = null) {
        const key = String(itemId || '').trim();
        if (!key) return null;
        const catalog = resolveCatalog();
        if (catalog) {
            try {
                if (typeof catalog.get === 'function') {
                    const hit = catalog.get(key);
                    if (hit) return hit;
                }
                if (typeof catalog.resolve === 'function') {
                    const hit = catalog.resolve(key);
                    if (hit) return hit;
                }
            } catch (_) {}
        }
        if (invApi?.items && typeof invApi.items.get === 'function') {
            try { return invApi.items.get(key) || null; } catch (_) { return null; }
        }
        return null;
    }

    function resolveCharacterId(core, player) {
        if (typeof player === 'number' && Number.isInteger(player) && player > 0) return player;
        try {
            const active = core?.characters?.active?.(player);
            if (active && Number.isInteger(Number(active.id)) && Number(active.id) > 0) {
                return Number(active.id);
            }
        } catch (_) {}
        return 0;
    }

    async function readEquippedMap(core, charId) {
        if (!core?.metadata?.getCharacter || !charId) return {};
        try {
            const raw = await core.metadata.getCharacter(charId, EQUIPPED_TOOLS_METADATA_KEY);
            return sanitizePlainObject(raw);
        } catch (err) {
            logWarn(`Falha ao ler ${EQUIPPED_TOOLS_METADATA_KEY} (${charId}): ${err?.message || String(err)}`);
            return {};
        }
    }

    async function writeEquippedMap(core, charId, map) {
        if (!core?.metadata?.setCharacter || !charId) return false;
        const clean = sanitizePlainObject(map);
        await core.metadata.setCharacter(charId, EQUIPPED_TOOLS_METADATA_KEY, clean);
        return true;
    }

    function findMatchingRowForEquippedEntry(rows, entry) {
        if (!entry || typeof entry !== 'object') return null;
        if (entry.instanceId) {
            const byInst = rows.find((r) => r?.metadata?.instanceId && String(r.metadata.instanceId) === String(entry.instanceId));
            if (byInst) return byInst;
        }
        if (entry.slot !== undefined && entry.slot !== null && entry.itemId) {
            const bySlotAndItem = rows.find(
                (r) => Number(r.slot) === Number(entry.slot) && String(r.name || r.itemId || '') === String(entry.itemId),
            );
            if (bySlotAndItem) return bySlotAndItem;
        }
        if (!entry.instanceId && entry.itemId) {
            return rows.find((r) => String(r.name || r.itemId || '') === String(entry.itemId)) || null;
        }
        return null;
    }

    function buildDurabilityMeta(row, itemDef, overrides = {}) {
        const currentMeta = sanitizePlainObject(row?.metadata);
        const maxDurability = toPositiveInt(
            overrides.maxDurability ?? currentMeta.maxDurability ?? itemDef?.durabilityMax ?? 100,
            100,
        );
        const rawDur = overrides.durability !== undefined
            ? toFiniteNumber(overrides.durability)
            : toFiniteNumber(currentMeta.durability);
        const durability = rawDur === null ? maxDurability : Math.max(0, Math.min(maxDurability, Math.trunc(rawDur)));
        const wearPerUse = toPositiveInt(currentMeta.wearPerUse ?? itemDef?.wearPerUse ?? 1, 1);

        const next = {
            ...currentMeta,
            ...(currentMeta.instanceId !== undefined ? { instanceId: currentMeta.instanceId } : {}),
            ...(currentMeta.tier !== undefined ? { tier: currentMeta.tier } : (itemDef?.tier !== undefined ? { tier: itemDef.tier } : {})),
            ...(currentMeta.quality !== undefined ? { quality: currentMeta.quality } : (itemDef?.quality !== undefined ? { quality: itemDef.quality } : {})),
            durability,
            maxDurability,
            wearPerUse,
            broken: overrides.broken !== undefined ? Boolean(overrides.broken) : (durability <= 0),
        };
        return next;
    }

    async function replaceSingleRowMetadata(invApi, player, row, nextMetadata) {
        const oldMetadata = sanitizePlainObject(row.metadata);
        const originalSlot = Number(row.slot);
        const itemName = String(row.name || row.itemId || '').trim();

        const removed = await invApi.inventory.remove(player, itemName, 1, { metadata: oldMetadata });
        if (Number(removed) !== 1) {
            throw new Error(`Falha ao remover unidade para atualizar durabilidade (${itemName}).`);
        }

        try {
            const added = await invApi.inventory.add(player, itemName, 1, { metadata: nextMetadata });
            if (Number(added) !== 1) {
                throw new Error(`Falha ao readicionar ferramenta atualizada (${itemName}).`);
            }
        } catch (addErr) {
            // Rollback imediato para nao perder o item do jogador
            try {
                await invApi.inventory.add(player, itemName, 1, { metadata: oldMetadata });
            } catch (rbErr) {
                logWarn(`ERRO CRITICO rollback ferramenta '${itemName}': ${rbErr?.message || String(rbErr)}`);
            }
            throw addErr;
        }

        // Tenta preservar o slot original caso o add tenha usado outro slot
        let finalSlot = originalSlot;
        try {
            const refreshed = await invApi.inventory.get(player);
            const rows = getCustomRows(refreshed);
            const instId = nextMetadata.instanceId;
            const placed = instId
                ? rows.find((r) => r?.metadata?.instanceId && String(r.metadata.instanceId) === String(instId))
                : rows.find((r) => String(r.name || r.itemId || '') === itemName && Number(r.metadata?.durability) === Number(nextMetadata.durability));
            if (placed) {
                finalSlot = Number(placed.slot);
                if (finalSlot !== originalSlot && typeof invApi.inventory.move === 'function') {
                    const slotOccupied = rows.some((r) => Number(r.slot) === originalSlot);
                    if (!slotOccupied) {
                        const moved = await invApi.inventory.move(player, finalSlot, originalSlot);
                        if (moved) finalSlot = originalSlot;
                    }
                }
            }
        } catch (_) {}

        return finalSlot;
    }

    async function equipTool(player, instanceIdOrSlot, toolSlot = DEFAULT_TOOL_SLOT) {
        const slotKey = normalizeToolSlot(toolSlot);
        if (!slotKey) {
            return { ok: false, code: 'INVALID_TOOL_SLOT', reason: 'Slot de ferramenta invalido ou reservado para gear HL.' };
        }
        const core = resolveCore();
        const invApi = resolveInventory();
        if (!core?.metadata?.setCharacter || !invApi?.inventory?.get) {
            return { ok: false, code: 'API_UNAVAILABLE', reason: 'Core ou inventario indisponivel.' };
        }
        const charId = resolveCharacterId(core, player);
        if (!charId) {
            return { ok: false, code: 'NO_ACTIVE_CHARACTER', reason: 'Personagem ativo nao encontrado.' };
        }

        const invView = await invApi.inventory.get(player);
        const rows = getCustomRows(invView);
        const row = findRowByIdentifier(rows, instanceIdOrSlot);
        if (!row) {
            return { ok: false, code: 'TOOL_NOT_OWNED', reason: 'Ferramenta nao encontrada no inventario.' };
        }
        const itemId = String(row.name || row.itemId || '').trim();
        const itemDef = resolveItemDef(itemId, invApi);
        if (!isToolRow(row, itemDef)) {
            return { ok: false, code: 'NOT_A_TOOL', reason: 'Este item nao e uma ferramenta equipavel.' };
        }

        const meta = buildDurabilityMeta(row, itemDef);
        const entry = {
            instanceId: meta.instanceId ?? null,
            itemId,
            slot: Number(row.slot),
            equippedAt: now(),
        };

        const map = await readEquippedMap(core, charId);
        map[slotKey] = entry;
        await writeEquippedMap(core, charId, map);

        emitEvent('viccs:tools:equipped', {
            player,
            characterId: charId,
            toolSlot: slotKey,
            ...entry,
            broken: meta.broken,
            durability: meta.durability,
            maxDurability: meta.maxDurability,
        });

        return {
            ok: true,
            toolSlot: slotKey,
            equipped: { ...entry },
            durability: meta.durability,
            maxDurability: meta.maxDurability,
            broken: meta.broken,
        };
    }

    async function unequipTool(player, toolSlot = DEFAULT_TOOL_SLOT) {
        const slotKey = normalizeToolSlot(toolSlot);
        if (!slotKey) {
            return { ok: false, code: 'INVALID_TOOL_SLOT', reason: 'Slot de ferramenta invalido.' };
        }
        const core = resolveCore();
        if (!core?.metadata?.setCharacter) {
            return { ok: false, code: 'API_UNAVAILABLE', reason: 'Core metadata indisponivel.' };
        }
        const charId = resolveCharacterId(core, player);
        if (!charId) {
            return { ok: false, code: 'NO_ACTIVE_CHARACTER', reason: 'Personagem ativo nao encontrado.' };
        }

        const map = await readEquippedMap(core, charId);
        const existed = Object.prototype.hasOwnProperty.call(map, slotKey);
        if (existed) {
            const previous = map[slotKey];
            delete map[slotKey];
            await writeEquippedMap(core, charId, map);
            emitEvent('viccs:tools:unequipped', {
                player,
                characterId: charId,
                toolSlot: slotKey,
                previous,
            });
        }
        return { ok: true, toolSlot: slotKey, removed: existed };
    }

    async function getEquippedTools(player) {
        const core = resolveCore();
        const invApi = resolveInventory();
        if (!core?.metadata?.getCharacter) return {};
        const charId = resolveCharacterId(core, player);
        if (!charId) return {};

        const map = await readEquippedMap(core, charId);
        const keys = Object.keys(map);
        if (keys.length === 0) return {};

        let rows = null;
        if (invApi?.inventory?.get) {
            try {
                const invView = await invApi.inventory.get(player);
                rows = getCustomRows(invView);
            } catch (err) {
                logWarn(`Falha ao cruzar ferramentas equipadas com inventario: ${err?.message || String(err)}`);
            }
        }

        const result = {};
        let dirty = false;

        for (const slotKey of keys) {
            const entry = map[slotKey];
            if (!entry || typeof entry !== 'object') {
                delete map[slotKey];
                dirty = true;
                continue;
            }
            if (rows !== null) {
                const row = findMatchingRowForEquippedEntry(rows, entry);
                if (!row) {
                    // Limpa referencia fantasma automaticamente
                    delete map[slotKey];
                    dirty = true;
                    continue;
                }
                const itemId = String(row.name || row.itemId || entry.itemId || '').trim();
                const itemDef = resolveItemDef(itemId, invApi);
                const meta = buildDurabilityMeta(row, itemDef);
                if (Number(row.slot) !== Number(entry.slot)) {
                    entry.slot = Number(row.slot);
                    dirty = true;
                }
                result[slotKey] = {
                    toolSlot: slotKey,
                    instanceId: meta.instanceId ?? entry.instanceId ?? null,
                    itemId,
                    slot: Number(row.slot),
                    equippedAt: entry.equippedAt ?? null,
                    label: String(itemDef?.label || row.label || itemId),
                    rarity: normalizeRarity(itemDef?.rarity || meta.rarity || row.rarity),
                    tier: meta.tier ?? itemDef?.tier ?? 1,
                    quality: meta.quality ?? itemDef?.quality ?? 'common',
                    durability: meta.durability,
                    maxDurability: meta.maxDurability,
                    wearPerUse: meta.wearPerUse,
                    broken: meta.broken,
                    metadata: meta,
                };
            } else {
                result[slotKey] = { toolSlot: slotKey, ...entry };
            }
        }

        if (dirty && core.metadata.setCharacter) {
            await writeEquippedMap(core, charId, map).catch(() => {});
        }
        return result;
    }

    async function getEquippedTool(player, toolSlot = DEFAULT_TOOL_SLOT) {
        const slotKey = normalizeToolSlot(toolSlot);
        if (!slotKey) return null;
        const all = await getEquippedTools(player);
        return all[slotKey] || null;
    }

    async function wearTool(player, toolSlotOrInstanceId = DEFAULT_TOOL_SLOT, amount = 1) {
        const core = resolveCore();
        const invApi = resolveInventory();
        if (!core || !invApi?.inventory?.get || !invApi?.inventory?.remove || !invApi?.inventory?.add) {
            return { ok: false, code: 'API_UNAVAILABLE', reason: 'Core ou inventario indisponivel.' };
        }
        const charId = resolveCharacterId(core, player);
        if (!charId) {
            return { ok: false, code: 'NO_ACTIVE_CHARACTER', reason: 'Personagem ativo nao encontrado.' };
        }
        const units = toPositiveInt(amount, 0);
        if (units <= 0) {
            return { ok: false, code: 'INVALID_AMOUNT', reason: 'Quantidade de desgaste invalida.' };
        }

        const invView = await invApi.inventory.get(player);
        const rows = getCustomRows(invView);
        const map = await readEquippedMap(core, charId);

        let equippedSlotKey = null;
        let row = null;
        const asToolSlot = typeof toolSlotOrInstanceId === 'string' ? normalizeToolSlot(toolSlotOrInstanceId) : null;
        if (asToolSlot && map[asToolSlot]) {
            row = findMatchingRowForEquippedEntry(rows, map[asToolSlot]);
            if (row) equippedSlotKey = asToolSlot;
        }
        if (!row) {
            row = findRowByIdentifier(rows, toolSlotOrInstanceId);
            if (row) {
                for (const [k, entry] of Object.entries(map)) {
                    if (findMatchingRowForEquippedEntry([row], entry)) {
                        equippedSlotKey = k;
                        break;
                    }
                }
            }
        }
        if (!row) {
            return { ok: false, code: 'TOOL_NOT_FOUND', reason: 'Ferramenta nao encontrada.' };
        }

        const itemId = String(row.name || row.itemId || '').trim();
        const itemDef = resolveItemDef(itemId, invApi);
        const currentMeta = buildDurabilityMeta(row, itemDef);
        const rarity = normalizeRarity(itemDef?.rarity || currentMeta.rarity || row.rarity);
        const isProtected = NON_DESTRUCTIBLE_RARITIES.has(rarity)
            || currentMeta.neverBreak === true
            || itemDef?.neverBreak === true;

        if (currentMeta.broken || currentMeta.durability <= 0) {
            return {
                ok: false,
                code: 'TOOL_BROKEN',
                itemId,
                instanceId: currentMeta.instanceId ?? null,
                slot: Number(row.slot),
                rarity,
                durability: 0,
                maxDurability: currentMeta.maxDurability,
                broken: true,
                protected: isProtected,
            };
        }

        const wearApplied = Math.max(1, units * currentMeta.wearPerUse);
        const nextDurability = Math.max(0, currentMeta.durability - wearApplied);
        const nextBroken = nextDurability === 0;
        const allowBreakOnZero = Boolean(currentMeta.breakOnZero ?? itemDef?.breakOnZero ?? false);
        const shouldDestroy = nextBroken && !isProtected && allowBreakOnZero;

        const nextMeta = buildDurabilityMeta(row, itemDef, {
            durability: nextDurability,
            maxDurability: currentMeta.maxDurability,
            broken: nextBroken,
        });

        let finalSlot = Number(row.slot);

        if (shouldDestroy) {
            await invApi.inventory.remove(player, itemId, 1, { metadata: sanitizePlainObject(row.metadata) });
            if (equippedSlotKey && map[equippedSlotKey]) {
                delete map[equippedSlotKey];
                await writeEquippedMap(core, charId, map).catch(() => {});
            }
            emitEvent('viccs:tools:broken', {
                player,
                characterId: charId,
                toolSlot: equippedSlotKey,
                itemId,
                instanceId: currentMeta.instanceId ?? null,
                rarity,
                broken: true,
                destroyed: true,
                protected: false,
            });
            return {
                ok: true,
                itemId,
                instanceId: currentMeta.instanceId ?? null,
                slot: finalSlot,
                rarity,
                durability: 0,
                maxDurability: currentMeta.maxDurability,
                wearApplied,
                broken: true,
                destroyed: true,
                protected: false,
                metadata: nextMeta,
            };
        }

        try {
            finalSlot = await replaceSingleRowMetadata(invApi, player, row, nextMeta);
        } catch (err) {
            return { ok: false, code: 'WEAR_PERSIST_FAILED', reason: err?.message || String(err) };
        }

        if (equippedSlotKey && map[equippedSlotKey] && finalSlot !== Number(map[equippedSlotKey].slot)) {
            map[equippedSlotKey].slot = finalSlot;
            await writeEquippedMap(core, charId, map).catch(() => {});
        }

        emitEvent('viccs:tools:worn', {
            player,
            characterId: charId,
            toolSlot: equippedSlotKey,
            itemId,
            instanceId: nextMeta.instanceId ?? null,
            rarity,
            durability: nextDurability,
            maxDurability: nextMeta.maxDurability,
            wearApplied,
            broken: nextBroken,
        });

        if (nextBroken) {
            emitEvent('viccs:tools:broken', {
                player,
                characterId: charId,
                toolSlot: equippedSlotKey,
                itemId,
                instanceId: nextMeta.instanceId ?? null,
                rarity,
                broken: true,
                destroyed: false,
                protected: isProtected,
            });
        }

        return {
            ok: true,
            itemId,
            instanceId: nextMeta.instanceId ?? null,
            slot: finalSlot,
            rarity,
            durability: nextDurability,
            maxDurability: nextMeta.maxDurability,
            wearApplied,
            broken: nextBroken,
            destroyed: false,
            protected: isProtected,
            metadata: nextMeta,
        };
    }

    async function repairTool(player, instanceIdOrSlot, options = {}) {
        const core = resolveCore();
        const invApi = resolveInventory();
        const economyApi = resolveEconomy();
        if (!core || !invApi?.inventory?.get || !invApi?.inventory?.remove || !invApi?.inventory?.add) {
            return { ok: false, code: 'API_UNAVAILABLE', reason: 'Core ou inventario indisponivel.' };
        }
        const charId = resolveCharacterId(core, player);
        if (!charId) {
            return { ok: false, code: 'NO_ACTIVE_CHARACTER', reason: 'Personagem ativo nao encontrado.' };
        }

        const invView = await invApi.inventory.get(player);
        const rows = getCustomRows(invView);
        const map = await readEquippedMap(core, charId);

        let equippedSlotKey = null;
        let row = findRowByIdentifier(rows, instanceIdOrSlot);
        if (!row && typeof instanceIdOrSlot === 'string') {
            const asToolSlot = normalizeToolSlot(instanceIdOrSlot);
            if (asToolSlot && map[asToolSlot]) {
                row = findMatchingRowForEquippedEntry(rows, map[asToolSlot]);
                if (row) equippedSlotKey = asToolSlot;
            }
        }
        if (!row) {
            return { ok: false, code: 'TOOL_NOT_FOUND', reason: 'Ferramenta nao encontrada no inventario.' };
        }
        if (!equippedSlotKey) {
            for (const [k, entry] of Object.entries(map)) {
                if (findMatchingRowForEquippedEntry([row], entry)) {
                    equippedSlotKey = k;
                    break;
                }
            }
        }

        const itemId = String(row.name || row.itemId || '').trim();
        const itemDef = resolveItemDef(itemId, invApi);
        const currentMeta = buildDurabilityMeta(row, itemDef);

        const dynamicMultiplier = options.repairGalleonMultiplier !== undefined
            ? options.repairGalleonMultiplier
            : (typeof getRepairGalleonMultiplier === 'function' ? getRepairGalleonMultiplier() : undefined);

        const quote = computeRepairQuote(itemDef, currentMeta, {
            repairGalleonMultiplier: dynamicMultiplier,
        });

        if (!quote.needsRepair) {
            return { ok: false, code: 'REPAIR_NOT_NEEDED', itemId, quote };
        }

        // 1. Verifica material de reparo ANTES de cobrar Galeoes
        if (quote.repairMaterial) {
            const { itemId: matId, amount: matQty } = quote.repairMaterial;
            let available = 0;
            try {
                if (typeof invApi.inventory.count === 'function') {
                    available = Number(await invApi.inventory.count(player, matId)) || 0;
                } else {
                    available = rows
                        .filter((r) => String(r.name || r.itemId || '') === matId)
                        .reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
                }
            } catch (_) {
                available = 0;
            }
            if (available < matQty) {
                return {
                    ok: false,
                    code: 'INSUFFICIENT_MATERIAL',
                    itemId,
                    required: { ...quote.repairMaterial },
                    available,
                    quote,
                };
            }
        }

        // 2. Debita Galeoes via debitWithGuardrail (idempotente por ref)
        const ref = String(
            options.ref
            || options.reference
            || `tool-repair:${charId}:${currentMeta.instanceId || itemId}:${currentMeta.durability}:${now()}`,
        );

        let debited = false;
        if (quote.galleons > 0) {
            if (!economyApi?.policy?.debitWithGuardrail) {
                return { ok: false, code: 'ECONOMY_UNAVAILABLE', reason: 'API de economia (debitWithGuardrail) indisponivel.', quote };
            }
            const debitRes = await economyApi.policy.debitWithGuardrail(player, quote.galleons, {
                ref,
                reference: ref,
                reason: `Reparo de ferramenta: ${itemDef?.label || itemId}`,
                category: 'tool_repair',
                sink: 'tool_repair',
                itemId,
                instanceId: currentMeta.instanceId ?? null,
            });
            if (!debitRes || debitRes.ok !== true) {
                return {
                    ok: false,
                    code: debitRes?.code || 'INSUFFICIENT_FUNDS',
                    reason: debitRes?.reason || 'Galeoes insuficientes para reparar.',
                    quote,
                };
            }
            debited = true;
        }

        // 3. Consome material de reparo (se exigido)
        let materialConsumed = false;
        if (quote.repairMaterial) {
            const { itemId: matId, amount: matQty } = quote.repairMaterial;
            try {
                const removed = Number(await invApi.inventory.remove(player, matId, matQty)) || 0;
                if (removed !== matQty) {
                    throw new Error(`Material insuficiente removido (${removed}/${matQty})`);
                }
                materialConsumed = true;
            } catch (err) {
                if (debited && economyApi?.policy?.creditWithGuardrail) {
                    await economyApi.policy.creditWithGuardrail(player, quote.galleons, {
                        reference: `${ref}:refund`,
                        memo: `Estorno falha de material em reparo: ${itemId}`,
                        bypassCap: true,
                    }).catch(() => {});
                }
                return {
                    ok: false,
                    code: 'MATERIAL_CONSUME_FAILED',
                    reason: err?.message || String(err),
                    quote,
                };
            }
        }

        // 4. Restaura durabilidade preservando metadata.instanceId
        const nextMeta = buildDurabilityMeta(row, itemDef, {
            durability: quote.maxDurability,
            maxDurability: quote.maxDurability,
            broken: false,
        });

        let finalSlot = Number(row.slot);
        try {
            finalSlot = await replaceSingleRowMetadata(invApi, player, row, nextMeta);
        } catch (err) {
            // Rollback completo: devolve material e estorna Galeões se a persistência final falhar
            if (quote.repairMaterial && materialConsumed && typeof invApi?.inventory?.add === 'function') {
                await Promise.resolve(invApi.inventory.add(player, quote.repairMaterial.itemId, quote.repairMaterial.amount)).catch(() => {});
            }
            if (debited && quote.galleons > 0 && typeof economyApi?.policy?.creditWithGuardrail === 'function') {
                await economyApi.policy.creditWithGuardrail(player, quote.galleons, {
                    reference: `${ref}:rollback:persist`,
                    memo: `Estorno falha ao persistir reparo: ${itemId}`,
                    bypassCap: true,
                }).catch(() => {});
            }
            return {
                ok: false,
                code: 'REPAIR_PERSIST_FAILED',
                reason: err?.message || String(err),
                quote,
            };
        }

        if (equippedSlotKey && map[equippedSlotKey] && finalSlot !== Number(map[equippedSlotKey].slot)) {
            map[equippedSlotKey].slot = finalSlot;
            await writeEquippedMap(core, charId, map).catch(() => {});
        }

        emitEvent('viccs:tools:repaired', {
            player,
            characterId: charId,
            toolSlot: equippedSlotKey,
            itemId,
            instanceId: nextMeta.instanceId ?? null,
            galleonsSpent: quote.galleons,
            materialConsumed: quote.repairMaterial ? { ...quote.repairMaterial } : null,
            durability: quote.maxDurability,
            maxDurability: quote.maxDurability,
            ref,
        });

        return {
            ok: true,
            itemId,
            instanceId: nextMeta.instanceId ?? null,
            slot: finalSlot,
            galleonsSpent: quote.galleons,
            materialConsumed: quote.repairMaterial ? { ...quote.repairMaterial } : null,
            durability: quote.maxDurability,
            maxDurability: quote.maxDurability,
            broken: false,
            ref,
            quote,
            metadata: nextMeta,
        };
    }

    return Object.freeze({
        EQUIPPED_TOOLS_METADATA_KEY,
        DEFAULT_TOOL_SLOT,
        NON_DESTRUCTIBLE_RARITIES,
        computeRepairQuote,
        equipTool,
        unequipTool,
        getEquippedTools,
        getEquippedTool,
        wearTool,
        repairTool,
    });
}

module.exports = {
    EQUIPPED_TOOLS_METADATA_KEY,
    DEFAULT_TOOL_SLOT,
    NON_DESTRUCTIBLE_RARITIES,
    RESERVED_HL_GEAR_SLOTS,
    computeRepairQuote,
    createToolDurabilityService,
};
