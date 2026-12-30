// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Wearable Gear Link Service (Custom Shop Items ↔ Native HL Gear)
// Arquivo: server/gear-link-service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const GEAR_SLOTS = Object.freeze(['Head', 'Face', 'Neck', 'Hand', 'Outfit', 'Back']);

const WEARABLE_CATALOG = Object.freeze({
    diagon_school_robes: Object.freeze({
        sourceKey: 'diagon_school_robes',
        kind: 'gear',
        slot: 'Back',
        altSlot: 'Outfit',
        label: 'Túnica Escolar Simples',
        nativeGearId: 'Back_001_Basic',
        altNativeGearId: 'Outfit_001_Basic',
        icon: 'fw://resources/viccs-ui/ui/assets/hl/items/school-robe.png',
        category: 'Equipamentos',
    }),
});

const SLOT_BY_LOWER = new Map(GEAR_SLOTS.map((slot) => [slot.toLowerCase(), slot]));

function normalizeSlotName(rawSlot) {
    const clean = String(rawSlot || '').trim().toLowerCase();
    return SLOT_BY_LOWER.get(clean) || null;
}

function normalizeKey(value) {
    return String(value || '').trim().toLowerCase();
}

function extractInventoryArray(invOrPayload) {
    if (Array.isArray(invOrPayload)) return invOrPayload;
    if (!invOrPayload || typeof invOrPayload !== 'object') return [];
    const out = [];
    if (Array.isArray(invOrPayload.items)) {
        out.push(...invOrPayload.items);
        return out;
    }
    if (Array.isArray(invOrPayload.custom)) out.push(...invOrPayload.custom);
    if (Array.isArray(invOrPayload.native)) out.push(...invOrPayload.native);
    return out;
}

function resolveItemAmount(item) {
    if (!item || typeof item !== 'object') return 1;
    const raw = item.amount ?? item.qty ?? item.quantity ?? item.count;
    if (raw === undefined || raw === null || raw === '') return 1;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 1;
}

function resolveWearableSpec(item) {
    if (!item) return null;

    if (typeof item === 'string') {
        const key = normalizeKey(item);
        const entry = WEARABLE_CATALOG[key];
        if (!entry) return null;
        return {
            sourceKey: entry.sourceKey,
            itemId: entry.nativeGearId,
            nativeGearId: entry.nativeGearId,
            slot: entry.slot,
            altSlot: entry.altSlot || null,
            altNativeGearId: entry.altNativeGearId || null,
            label: entry.label,
            icon: entry.icon,
            category: entry.category,
            variation: null,
            source: 'custom',
        };
    }

    if (typeof item !== 'object') return null;

    const meta = item.metadata && typeof item.metadata === 'object' ? item.metadata : {};
    const candidates = [
        item.sourceKey,
        item.name,
        item.item,
        item.itemId,
        meta.sourceKey,
    ].map(normalizeKey).filter(Boolean);

    for (const candidate of candidates) {
        const catalogEntry = WEARABLE_CATALOG[candidate];
        if (catalogEntry) {
            const explicitSlot = normalizeSlotName(meta.equipSlot || item.equipSlot || item.slot);
            const useAlt = explicitSlot && catalogEntry.altSlot && explicitSlot === catalogEntry.altSlot;
            const slot = useAlt ? catalogEntry.altSlot : catalogEntry.slot;
            const nativeGearId = String(
                meta.nativeGearId
                || item.nativeGearId
                || (useAlt ? catalogEntry.altNativeGearId : catalogEntry.nativeGearId)
                || catalogEntry.nativeGearId
            ).trim();
            return {
                sourceKey: catalogEntry.sourceKey,
                itemId: nativeGearId,
                nativeGearId,
                slot,
                altSlot: catalogEntry.altSlot || null,
                altNativeGearId: catalogEntry.altNativeGearId || null,
                label: String(meta.gearLabel || item.gearLabel || item.label || catalogEntry.label).trim(),
                icon: String(item.icon || meta.icon || catalogEntry.icon).trim(),
                category: String(item.category || catalogEntry.category).trim(),
                variation: item.variation ? String(item.variation).trim() : (meta.variation ? String(meta.variation).trim() : null),
                source: item.source === 'native' ? 'native' : 'custom',
            };
        }
    }

    const kind = normalizeKey(item.kind || meta.kind);
    const equipSlot = normalizeSlotName(meta.equipSlot || item.equipSlot || (kind === 'gear' ? item.slot : null));
    if (!equipSlot) return null;
    if (kind !== 'gear' && meta.wearable !== true) return null;

    const sourceKey = String(item.sourceKey || item.name || item.item || item.itemId || '').trim();
    const nativeGearId = String(meta.nativeGearId || item.nativeGearId || item.itemId || sourceKey).trim();
    if (!sourceKey && !nativeGearId) return null;

    return {
        sourceKey: sourceKey || nativeGearId,
        itemId: nativeGearId || sourceKey,
        nativeGearId: nativeGearId || sourceKey,
        slot: equipSlot,
        altSlot: normalizeSlotName(meta.altSlot || item.altSlot) || null,
        altNativeGearId: meta.altNativeGearId ? String(meta.altNativeGearId).trim() : null,
        label: String(meta.gearLabel || item.gearLabel || item.label || sourceKey || nativeGearId).trim(),
        icon: String(item.icon || meta.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Gear.png').trim(),
        category: String(item.category || 'Equipamentos').trim(),
        variation: item.variation ? String(item.variation).trim() : (meta.variation ? String(meta.variation).trim() : null),
        source: item.source === 'native' ? 'native' : 'custom',
    };
}

function createEmptyBySlot() {
    const out = {};
    for (const slot of GEAR_SLOTS) out[slot] = [];
    return out;
}

function collectOwnedWearablesBySlot(invItems) {
    const bySlot = createEmptyBySlot();
    const seen = new Set();
    const list = extractInventoryArray(invItems);

    for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        if (resolveItemAmount(item) <= 0) continue;
        const spec = resolveWearableSpec(item);
        if (!spec || !bySlot[spec.slot]) continue;

        const dedupeKey = [
            spec.slot,
            normalizeKey(spec.sourceKey),
            normalizeKey(spec.nativeGearId),
            normalizeKey(spec.variation),
        ].join('|');
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        bySlot[spec.slot].push({
            itemId: spec.nativeGearId,
            nativeGearId: spec.nativeGearId,
            sourceKey: spec.sourceKey,
            name: spec.sourceKey,
            label: spec.label,
            icon: spec.icon,
            category: spec.category,
            slot: spec.slot,
            variation: spec.variation || null,
            source: spec.source,
            isCustomWearable: true,
            owned: true,
        });
    }

    return bySlot;
}

function sameGearEntry(a, b) {
    if (!a || !b) return false;
    const aSource = normalizeKey(a.sourceKey || a.name);
    const bSource = normalizeKey(b.sourceKey || b.name);
    if (aSource && bSource && aSource === bSource) return true;

    const aId = normalizeKey(a.nativeGearId || a.itemId);
    const bId = normalizeKey(b.nativeGearId || b.itemId);
    const aVar = normalizeKey(a.variation);
    const bVar = normalizeKey(b.variation);
    return Boolean(aId && bId && aId === bId && aVar === bVar);
}

function buildMergedEquipmentSnapshot(baseSnapshot = {}, invItems = [], equippedCustomMap = {}) {
    const base = baseSnapshot && typeof baseSnapshot === 'object' ? baseSnapshot : {};
    const slotOrder = [];
    for (const s of Array.isArray(base.slots) ? base.slots : []) {
        const clean = normalizeSlotName(s) || String(s || '').trim();
        if (clean && !slotOrder.includes(clean)) slotOrder.push(clean);
    }
    for (const s of GEAR_SLOTS) {
        if (!slotOrder.includes(s)) slotOrder.push(s);
    }

    const availableBySlot = {};
    for (const slot of slotOrder) {
        const rawList = Array.isArray(base.availableBySlot?.[slot]) ? base.availableBySlot[slot] : [];
        availableBySlot[slot] = rawList
            .filter((entry) => entry && typeof entry === 'object')
            .map((entry) => ({ ...entry }));
    }

    const ownedGearBySlot = collectOwnedWearablesBySlot(invItems);

    for (const slot of GEAR_SLOTS) {
        if (!availableBySlot[slot]) availableBySlot[slot] = [];
        const target = availableBySlot[slot];
        for (const wearable of ownedGearBySlot[slot] || []) {
            const idx = target.findIndex((existing) => sameGearEntry(existing, wearable));
            if (idx >= 0) {
                target[idx] = {
                    ...target[idx],
                    itemId: target[idx].itemId || wearable.nativeGearId,
                    nativeGearId: target[idx].nativeGearId || wearable.nativeGearId,
                    sourceKey: target[idx].sourceKey || wearable.sourceKey,
                    name: target[idx].name || wearable.sourceKey,
                    label: target[idx].label || wearable.label,
                    icon: target[idx].icon || wearable.icon,
                    category: target[idx].category || wearable.category,
                    isCustomWearable: true,
                    owned: true,
                };
            } else {
                target.push({ ...wearable });
            }
        }
    }

    const equipped = {};
    if (base.equipped && typeof base.equipped === 'object') {
        for (const [k, val] of Object.entries(base.equipped)) {
            if (val && typeof val === 'object') {
                equipped[k] = { ...val };
            } else if (typeof val === 'string' && val.trim()) {
                equipped[k] = { itemId: val.trim() };
            }
        }
    }

    if (equippedCustomMap && typeof equippedCustomMap === 'object') {
        for (const [rawSlot, rawEntry] of Object.entries(equippedCustomMap)) {
            const slot = normalizeSlotName(rawSlot);
            if (!slot || !rawEntry) continue;
            const entry = typeof rawEntry === 'string'
                ? resolveWearableSpec(rawEntry) || { itemId: rawEntry.trim(), nativeGearId: rawEntry.trim(), sourceKey: rawEntry.trim() }
                : rawEntry;
            const resolvedSpec = resolveWearableSpec(entry);
            const itemId = String(entry.nativeGearId || entry.itemId || resolvedSpec?.nativeGearId || '').trim();
            if (!itemId) continue;
            equipped[slot] = {
                ...(equipped[slot] && typeof equipped[slot] === 'object' ? equipped[slot] : {}),
                itemId,
                nativeGearId: itemId,
                ...(entry.sourceKey || resolvedSpec?.sourceKey ? { sourceKey: entry.sourceKey || resolvedSpec.sourceKey } : {}),
                ...(entry.label || resolvedSpec?.label ? { label: entry.label || resolvedSpec.label } : {}),
                ...(entry.icon || resolvedSpec?.icon ? { icon: entry.icon || resolvedSpec.icon } : {}),
                ...(entry.variation ? { variation: String(entry.variation).trim() } : {}),
            };
        }
    }

    // Enriquecer slots já equipados com metadados amigáveis do wearable possuído
    for (const slot of GEAR_SLOTS) {
        const cur = equipped[slot];
        if (!cur?.itemId) continue;
        const match = (ownedGearBySlot[slot] || []).find((w) => sameGearEntry(w, cur));
        if (match) {
            equipped[slot] = {
                ...cur,
                nativeGearId: cur.nativeGearId || match.nativeGearId,
                sourceKey: cur.sourceKey || match.sourceKey,
                label: cur.label || match.label,
                icon: cur.icon || match.icon,
            };
        }
    }

    return {
        ...base,
        slots: slotOrder,
        equipped,
        availableBySlot,
        ownedGearBySlot,
    };
}

function resolveNativeGearIdForHouse(spec, slot, charsApi) {
    if (!spec) return null;
    if (spec.sourceKey === 'diagon_school_robes' && typeof charsApi?.sync?.getHouseRobeItems === 'function') {
        try {
            const ids = charsApi.sync.getHouseRobeItems();
            if (Array.isArray(ids)) {
                const prefix = `${slot}_`.toLowerCase();
                const matched = ids.find((id) => String(id || '').trim().toLowerCase().startsWith(prefix) && /001/.test(String(id)));
                if (matched) return String(matched).trim();
            }
        } catch (_) {}
    }
    if (spec.slot === slot && spec.nativeGearId) return spec.nativeGearId;
    if (spec.altSlot === slot && spec.altNativeGearId) return spec.altNativeGearId;
    return spec.nativeGearId || (slot === 'Outfit' ? 'Outfit_001_Basic' : 'Back_001_Basic');
}

function readNativeAvailableForSlot(player, invPayload, slot, providedAvailableGear) {
    const out = [];
    if (Array.isArray(providedAvailableGear)) {
        out.push(...providedAvailableGear);
    } else if (providedAvailableGear && typeof providedAvailableGear === 'object' && Array.isArray(providedAvailableGear[slot])) {
        out.push(...providedAvailableGear[slot]);
    }
    try {
        if (typeof player?.gear?.available === 'function') {
            const list = player.gear.available(slot);
            if (Array.isArray(list)) out.push(...list);
        } else if (typeof player?.availableGear === 'function') {
            const list = player.availableGear(slot);
            if (Array.isArray(list)) out.push(...list);
        }
    } catch (_) {}

    if (invPayload && typeof invPayload === 'object') {
        const prefix = `${slot.toLowerCase()}_`;
        const slotLow = slot.toLowerCase();
        const candidateLists = [];
        if (Array.isArray(invPayload.native)) candidateLists.push(invPayload.native);
        if (Array.isArray(invPayload.items)) {
            candidateLists.push(invPayload.items.filter((r) => r && r.source === 'native'));
        }
        for (const list of candidateLists) {
            for (const row of list) {
                if (!row || typeof row !== 'object') continue;
                if (resolveItemAmount(row) <= 0) continue;
                const id = String(row.itemId || '').trim();
                const holder = String(row.holder || '').trim().toLowerCase();
                if (id && (id.toLowerCase().startsWith(prefix) || holder.startsWith(slotLow))) {
                    out.push(row);
                }
            }
        }
    }
    return out;
}

function applyGearPatch(player, patch) {
    return new Promise((resolve, reject) => {
        if (!player?.gear || typeof player.gear.apply !== 'function') {
            reject(new Error('API de vestimentas indisponível.'));
            return;
        }
        let settled = false;
        const finishOk = () => {
            if (settled) return;
            settled = true;
            resolve(true);
        };
        const finishErr = (err) => {
            if (settled) return;
            settled = true;
            reject(err instanceof Error ? err : new Error(String(err || 'Falha ao aplicar equipamento.')));
        };

        try {
            const ret = player.gear.apply(patch, (err) => {
                if (err) finishErr(err);
                else finishOk();
            });
            if (ret && typeof ret.then === 'function') {
                ret.then(finishOk, finishErr);
            } else if (player.gear.apply.length < 2) {
                finishOk();
            }
        } catch (err) {
            finishErr(err);
        }
    });
}

async function persistPlayerGear({ player, activeChar, invApi, charsApi, logger }) {
    if (invApi?.native?.save && activeChar?.id) {
        try {
            await Promise.resolve(invApi.native.save(player, activeChar));
        } catch (err) {
            logger?.warn?.(`Falha ao salvar inventário nativo após equipar: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    if (charsApi?.wardrobe?.syncGearSnapshot) {
        try {
            await Promise.resolve(charsApi.wardrobe.syncGearSnapshot(player, activeChar || null, { allowAllEmpty: true }));
        } catch (err) {
            logger?.warn?.(`Falha ao sincronizar snapshot de vestimentas: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
}

async function applyWearableItem(player, req = {}, deps = {}) {
    const { invApi = null, charsApi = null, logger = null, activeChar = null, availableGear = null } = deps || {};
    if (!player || player.connected === false) {
        return { ok: false, code: 'PLAYER_UNAVAILABLE', reason: 'Jogador indisponível.' };
    }
    if (!player.gear || typeof player.gear.apply !== 'function') {
        return { ok: false, code: 'GEAR_API_UNAVAILABLE', reason: 'API de vestimentas indisponível.' };
    }

    const slot = normalizeSlotName(req?.slot);
    if (!slot) {
        return { ok: false, code: 'INVALID_SLOT', reason: 'Espaço de equipamento inválido.' };
    }

    const rawItemId = req?.itemId;
    const isUnequip = rawItemId === null || rawItemId === undefined || String(rawItemId).trim() === '';
    if (isUnequip) {
        try {
            await applyGearPatch(player, { [slot]: null });
            await persistPlayerGear({ player, activeChar, invApi, charsApi, logger });
            return { ok: true, slot, itemId: null, unequipped: true };
        } catch (err) {
            return { ok: false, code: 'GEAR_APPLY_FAILED', reason: err instanceof Error ? err.message : String(err) };
        }
    }

    const requestedItemId = String(rawItemId).trim();
    const requestedSourceKey = req?.sourceKey ? String(req.sourceKey).trim() : '';
    const requestedVariation = req?.variation ? String(req.variation).trim() : null;

    let invPayload = null;
    if (typeof invApi?.inventory?.get === 'function') {
        try {
            invPayload = await invApi.inventory.get(player);
        } catch (err) {
            logger?.warn?.(`Falha ao ler inventário em applyWearableItem: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    const invItems = extractInventoryArray(invPayload);
    const ownedBySlot = collectOwnedWearablesBySlot(invItems);
    const ownedInSlot = ownedBySlot[slot] || [];
    const reqSpec = resolveWearableSpec(requestedSourceKey || requestedItemId);

    const matchedCustom = ownedInSlot.find((entry) => {
        if (requestedSourceKey && normalizeKey(entry.sourceKey) === normalizeKey(requestedSourceKey)) return true;
        if (normalizeKey(entry.sourceKey) === normalizeKey(requestedItemId)) return true;
        if (normalizeKey(entry.nativeGearId) === normalizeKey(requestedItemId)) return true;
        if (reqSpec && normalizeKey(entry.sourceKey) === normalizeKey(reqSpec.sourceKey)) return true;
        return false;
    }) || (reqSpec?.altSlot === slot ? (ownedBySlot[reqSpec.slot] || []).find((e) => normalizeKey(e.sourceKey) === normalizeKey(reqSpec.sourceKey)) : null);

    const nativeRows = readNativeAvailableForSlot(player, invPayload, slot, availableGear);
    const matchedNative = nativeRows.find((entry) => {
        if (!entry || typeof entry !== 'object') return false;
        const entryId = normalizeKey(entry.itemId || entry.id);
        if (!entryId) return false;
        const targetId = normalizeKey(requestedItemId);
        const specId = reqSpec ? normalizeKey(reqSpec.nativeGearId) : '';
        if (entryId !== targetId && (!specId || entryId !== specId)) return false;
        if (requestedVariation && entry.variation && normalizeKey(entry.variation) !== normalizeKey(requestedVariation)) return false;
        return true;
    }) || null;

    if (!matchedCustom && !matchedNative) {
        return {
            ok: false,
            code: 'GEAR_NOT_OWNED',
            slot,
            itemId: requestedItemId,
            reason: 'Você não possui este equipamento no inventário.',
        };
    }

    const resolvedGearId = matchedCustom
        ? resolveNativeGearIdForHouse(matchedCustom, slot, charsApi)
        : String(matchedNative.itemId || matchedNative.id || requestedItemId).trim();

    if (!resolvedGearId) {
        return {
            ok: false,
            code: 'GEAR_ID_UNRESOLVED',
            slot,
            itemId: requestedItemId,
            reason: 'Não foi possível identificar o modelo nativo deste equipamento.',
        };
    }

    const finalVariation = requestedVariation || matchedCustom?.variation || (matchedNative?.variation ? String(matchedNative.variation).trim() : null);
    const patchValue = finalVariation ? { itemId: resolvedGearId, variation: finalVariation } : resolvedGearId;

    try {
        await applyGearPatch(player, { [slot]: patchValue });
        await persistPlayerGear({ player, activeChar, invApi, charsApi, logger });
        return {
            ok: true,
            slot,
            itemId: resolvedGearId,
            nativeGearId: resolvedGearId,
            sourceKey: matchedCustom?.sourceKey || requestedSourceKey || null,
            label: matchedCustom?.label || reqSpec?.label || null,
            variation: finalVariation || null,
        };
    } catch (err) {
        return { ok: false, code: 'GEAR_APPLY_FAILED', reason: err instanceof Error ? err.message : String(err) };
    }
}

module.exports = {
    GEAR_SLOTS,
    WEARABLE_CATALOG,
    normalizeSlotName,
    resolveWearableSpec,
    collectOwnedWearablesBySlot,
    buildMergedEquipmentSnapshot,
    applyWearableItem,
};
