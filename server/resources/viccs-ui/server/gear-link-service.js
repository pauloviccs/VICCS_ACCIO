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

    const prefix = `${slot.toLowerCase()}_`;
    const slotLow = slot.toLowerCase();
    const candidateLists = [];
    if (typeof player?.inventory?.list === 'function') {
        try {
            const nativeList = player.inventory.list();
            if (Array.isArray(nativeList)) candidateLists.push(nativeList);
        } catch (_) {}
    }
    if (invPayload && typeof invPayload === 'object') {
        if (Array.isArray(invPayload.native)) candidateLists.push(invPayload.native);
        if (Array.isArray(invPayload.items)) {
            candidateLists.push(invPayload.items.filter((r) => r && r.source === 'native'));
        }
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
    return out;
}

const GEAR_APPLY_TIMEOUT_MS = 2500;
const GEAR_CONFIRM_RETRIES = 3;
const GEAR_CONFIRM_DELAY_MS = 120;

function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

function extractSlotEntry(rawSlotVal) {
    if (!rawSlotVal) return { itemId: null, variation: null };
    if (typeof rawSlotVal === 'string') {
        const clean = rawSlotVal.trim();
        return { itemId: clean || null, variation: null };
    }
    if (typeof rawSlotVal === 'object') {
        const clean = String(rawSlotVal.itemId || rawSlotVal.id || '').trim();
        const variation = rawSlotVal.variation ? String(rawSlotVal.variation).trim() : null;
        return { itemId: clean || null, variation: variation || null };
    }
    return { itemId: null, variation: null };
}

function readEquippedGear(player) {
    const g = player?.gear;
    if (!g || !('equipped' in g)) return null;
    try {
        const raw = typeof g.equipped === 'function' ? g.equipped() : g.equipped;
        return raw && typeof raw === 'object' ? raw : null;
    } catch (_) {
        return null;
    }
}

function getEquippedSlotEntry(equipped, slot) {
    if (!equipped || typeof equipped !== 'object') return null;
    if (Object.prototype.hasOwnProperty.call(equipped, slot)) {
        return extractSlotEntry(equipped[slot]);
    }
    const target = normalizeSlotName(slot);
    if (!target) return null;
    for (const [key, val] of Object.entries(equipped)) {
        if (normalizeSlotName(key) === target) {
            return extractSlotEntry(val);
        }
    }
    return { itemId: null, variation: null };
}

function normalizePatchExpectation(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === '') {
        return { itemId: null, variation: null };
    }
    if (typeof rawVal === 'string') {
        const clean = rawVal.trim();
        return { itemId: clean || null, variation: null };
    }
    if (typeof rawVal === 'object') {
        const clean = String(rawVal.itemId || rawVal.id || '').trim();
        const variation = rawVal.variation ? String(rawVal.variation).trim() : null;
        return { itemId: clean || null, variation: variation || null };
    }
    return { itemId: null, variation: null };
}

function matchesExpectedSlot(equipped, slot, expectedItemId, expectedVariation = null) {
    if (!equipped || typeof equipped !== 'object') return false;
    const entry = getEquippedSlotEntry(equipped, slot);
    if (expectedItemId === null || expectedItemId === undefined || String(expectedItemId).trim() === '') {
        return !entry || !entry.itemId;
    }
    if (!entry || !entry.itemId) return false;
    if (normalizeKey(entry.itemId) !== normalizeKey(expectedItemId)) return false;
    if (expectedVariation && entry.variation && normalizeKey(entry.variation) !== normalizeKey(expectedVariation)) {
        return false;
    }
    return true;
}

function matchesExpectedPatch(equipped, patch) {
    if (!equipped || typeof equipped !== 'object' || !patch || typeof patch !== 'object') return false;
    const entries = Object.entries(patch);
    if (!entries.length) return false;
    return entries.every(([slot, rawExpected]) => {
        const expected = normalizePatchExpectation(rawExpected);
        return matchesExpectedSlot(equipped, slot, expected.itemId, expected.variation);
    });
}

async function waitForConfirmedGearSlot(player, slot, expectedItemId, expectedVariation = null, options = {}) {
    const retries = Number.isInteger(options.retries) && options.retries >= 0 ? options.retries : GEAR_CONFIRM_RETRIES;
    const delayMs = Number.isFinite(options.delayMs) && options.delayMs >= 0 ? options.delayMs : GEAR_CONFIRM_DELAY_MS;
    let equipped = readEquippedGear(player);
    let slotEntry = getEquippedSlotEntry(equipped, slot);
    if (matchesExpectedSlot(equipped, slot, expectedItemId, expectedVariation)) {
        return { confirmed: true, equipped, slotEntry };
    }
    for (let attempt = 0; attempt < retries; attempt += 1) {
        if (delayMs > 0) await sleep(delayMs);
        equipped = readEquippedGear(player);
        slotEntry = getEquippedSlotEntry(equipped, slot);
        if (matchesExpectedSlot(equipped, slot, expectedItemId, expectedVariation)) {
            return { confirmed: true, equipped, slotEntry };
        }
    }
    return { confirmed: false, equipped, slotEntry };
}

function isRejectionResult(res) {
    return res === false || Boolean(res && typeof res === 'object' && res.ok === false);
}

function buildResultError(res, fallbackMessage) {
    if (res && typeof res === 'object') {
        const msg = res.message || res.reason || res.error || res.code || fallbackMessage;
        const err = new Error(String(msg));
        if (res.code) err.code = String(res.code);
        return err;
    }
    return new Error(fallbackMessage);
}

function invokeGearOperation(callFn, { timeoutMs = GEAR_APPLY_TIMEOUT_MS, errorMessage = 'Falha ao aplicar equipamento.', onTimeoutVerify = null } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        let timer = null;

        const clearTimer = () => {
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
        };

        const finishOk = (res) => {
            if (settled) return;
            if (isRejectionResult(res)) {
                finishErr(buildResultError(res, errorMessage));
                return;
            }
            settled = true;
            clearTimer();
            resolve(res ?? true);
        };

        const finishErr = (err) => {
            if (settled) return;
            settled = true;
            clearTimer();
            reject(err instanceof Error ? err : new Error(String(err || errorMessage)));
        };

        timer = setTimeout(() => {
            if (settled) return;
            if (typeof onTimeoutVerify === 'function') {
                try {
                    const verified = onTimeoutVerify();
                    if (verified) {
                        settled = true;
                        clearTimer();
                        resolve({ confirmedByTimeoutCheck: true });
                        return;
                    }
                } catch (_) {}
            }
            const timeoutErr = new Error('Tempo esgotado ao aguardar confirmação do equipamento.');
            timeoutErr.code = 'GEAR_APPLY_TIMEOUT';
            timeoutErr.timedOut = true;
            finishErr(timeoutErr);
        }, timeoutMs);

        const done = (err, res) => {
            if (err) finishErr(err);
            else finishOk(res);
        };

        try {
            const ret = callFn(done);
            if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                Promise.resolve(ret).then(
                    (res) => finishOk(res),
                    (err) => finishErr(err),
                );
            }
        } catch (err) {
            finishErr(err);
        }
    });
}

function applyGearPatch(player, patch, options = {}) {
    if (!player?.gear || typeof player.gear.apply !== 'function') {
        return Promise.reject(new Error('API de vestimentas indisponível.'));
    }
    const timeoutMs = Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0
        ? Number(options.timeoutMs)
        : GEAR_APPLY_TIMEOUT_MS;

    return invokeGearOperation(
        (done) => player.gear.apply(patch, done),
        {
            timeoutMs,
            errorMessage: 'Falha ao aplicar equipamento.',
            onTimeoutVerify: () => matchesExpectedPatch(readEquippedGear(player), patch),
        },
    );
}

function applyGearEquipFallback(player, itemId, slot, variation = null, options = {}) {
    if (!player?.gear || typeof player.gear.equip !== 'function') {
        return Promise.reject(new Error('Fallback gear.equip indisponível.'));
    }
    const timeoutMs = Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0
        ? Number(options.timeoutMs)
        : GEAR_APPLY_TIMEOUT_MS;
    const equipOpts = variation ? { variation: String(variation) } : {};

    return invokeGearOperation(
        (done) => player.gear.equip(itemId, equipOpts, done),
        {
            timeoutMs,
            errorMessage: 'Falha ao equipar item.',
            onTimeoutVerify: () => matchesExpectedSlot(readEquippedGear(player), slot, itemId, variation),
        },
    );
}

function applyGearUnequipFallback(player, slot, options = {}) {
    if (!player?.gear || typeof player.gear.unequip !== 'function') {
        return Promise.reject(new Error('Fallback gear.unequip indisponível.'));
    }
    const timeoutMs = Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0
        ? Number(options.timeoutMs)
        : GEAR_APPLY_TIMEOUT_MS;

    return invokeGearOperation(
        (done) => player.gear.unequip(slot, done),
        {
            timeoutMs,
            errorMessage: 'Falha ao desequipar item.',
            onTimeoutVerify: () => matchesExpectedSlot(readEquippedGear(player), slot, null, null),
        },
    );
}

function readPlayerNativeRows(player, invPayload) {
    if (typeof player?.inventory?.list === 'function') {
        try {
            const list = player.inventory.list();
            if (Array.isArray(list)) return list;
        } catch (_) {}
    }
    if (invPayload && typeof invPayload === 'object') {
        if (Array.isArray(invPayload.native)) return invPayload.native;
        if (Array.isArray(invPayload.items)) {
            return invPayload.items.filter((row) => row && row.source === 'native');
        }
    }
    return [];
}

function hasNativeGearInRows(rows, nativeGearId, variation = null) {
    const targetId = normalizeKey(nativeGearId);
    if (!targetId || !Array.isArray(rows)) return false;
    const targetVar = normalizeKey(variation);
    return rows.some((row) => {
        if (!row || typeof row !== 'object') return false;
        if (resolveItemAmount(row) <= 0) return false;
        const rowId = normalizeKey(row.itemId || row.id);
        if (rowId !== targetId) return false;
        if (targetVar && row.variation && normalizeKey(row.variation) !== targetVar) return false;
        return true;
    });
}

async function ensureNativeGearGranted(player, nativeGearId, variation = null, options = {}) {
    const { logger = null, timeoutMs = GEAR_APPLY_TIMEOUT_MS } = options;
    if (typeof player?.inventory?.give !== 'function') {
        return { ok: false, reason: 'player.inventory.give indisponível.' };
    }
    const itemOpts = variation ? { variation: String(variation) } : {};
    try {
        const giveRes = await invokeGearOperation(
            (done) => player.inventory.give(nativeGearId, 1, itemOpts, done),
            {
                timeoutMs,
                errorMessage: 'Não foi possível conceder o equipamento nativo.',
                onTimeoutVerify: () => hasNativeGearInRows(readPlayerNativeRows(player, null), nativeGearId, variation),
            },
        );
        const rev = Number(giveRes?.revision);
        if (Number.isSafeInteger(rev) && rev > 0 && typeof player.inventory?.waitForRevision === 'function') {
            try {
                await Promise.resolve(player.inventory.waitForRevision(rev));
            } catch (_) {}
        }
        return { ok: true, result: giveRes };
    } catch (err) {
        logger?.warn?.(`[viccs-ui][equip] Falha ao conceder gear nativo ${nativeGearId}: ${err instanceof Error ? err.message : String(err)}`);
        return { ok: false, reason: err instanceof Error ? err.message : String(err) };
    }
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
            await Promise.resolve(charsApi.wardrobe.syncGearSnapshot(player, activeChar || null, { force: true, allowAllEmpty: true }));
        } catch (err) {
            logger?.warn?.(`Falha ao sincronizar snapshot de vestimentas: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
}

async function applyWearableItem(player, req = {}, deps = {}) {
    const { invApi = null, charsApi = null, logger = null, activeChar = null, availableGear = null } = deps || {};
    if (!player || player.connected === false) {
        return { ok: false, code: 'PLAYER_UNAVAILABLE', message: 'Jogador indisponível.', reason: 'Jogador indisponível.' };
    }
    const canApply = typeof player?.gear?.apply === 'function';
    const canEquip = typeof player?.gear?.equip === 'function';
    const canUnequip = typeof player?.gear?.unequip === 'function';
    if (!player.gear || (!canApply && !canEquip && !canUnequip)) {
        return { ok: false, code: 'GEAR_API_UNAVAILABLE', message: 'API de vestimentas indisponível.', reason: 'API de vestimentas indisponível.' };
    }

    const slot = normalizeSlotName(req?.slot);
    if (!slot) {
        return { ok: false, code: 'INVALID_SLOT', message: 'Espaço de equipamento inválido.', reason: 'Espaço de equipamento inválido.' };
    }

    const rawItemId = req?.itemId;
    const isUnequip = rawItemId === null || rawItemId === undefined || String(rawItemId).trim() === '';
    if (isUnequip) {
        if (!canApply && !canUnequip) {
            return { ok: false, unequipped: true, slot, itemId: null, code: 'GEAR_API_UNAVAILABLE', message: 'API de desequipar indisponível.', reason: 'API de desequipar indisponível.' };
        }
        let applyErr = null;
        if (canApply) {
            try {
                await applyGearPatch(player, { [slot]: null });
            } catch (err) {
                applyErr = err;
            }
        }
        let confirmRes = await waitForConfirmedGearSlot(player, slot, null, null);
        if (!confirmRes.confirmed && canUnequip) {
            try {
                await applyGearUnequipFallback(player, slot);
                applyErr = null;
            } catch (err) {
                if (!applyErr) applyErr = err;
            }
            confirmRes = await waitForConfirmedGearSlot(player, slot, null, null);
        }
        if (confirmRes.confirmed) {
            await persistPlayerGear({ player, activeChar, invApi, charsApi, logger });
            return {
                ok: true,
                unequipped: true,
                slot,
                itemId: null,
                nativeGearId: null,
                sourceKey: null,
                label: null,
                variation: null,
                equipped: confirmRes.slotEntry || null,
                code: null,
                message: 'Equipamento removido.',
            };
        }
        const msg = 'O jogo não confirmou a troca deste equipamento.';
        return {
            ok: false,
            unequipped: true,
            slot,
            itemId: null,
            nativeGearId: null,
            sourceKey: null,
            label: null,
            variation: null,
            equipped: confirmRes.slotEntry || null,
            code: 'GEAR_APPLY_NOT_CONFIRMED',
            message: msg,
            reason: applyErr ? `${msg} (${applyErr instanceof Error ? applyErr.message : String(applyErr)})` : msg,
        };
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
        const msg = 'Você não possui este equipamento no inventário.';
        return {
            ok: false,
            unequipped: false,
            slot,
            itemId: requestedItemId,
            nativeGearId: null,
            sourceKey: requestedSourceKey || null,
            label: reqSpec?.label || null,
            variation: requestedVariation || null,
            equipped: getEquippedSlotEntry(readEquippedGear(player), slot),
            code: 'GEAR_NOT_OWNED',
            message: msg,
            reason: msg,
        };
    }

    const hasExactNativeMatch = Boolean(
        matchedNative
        && normalizeKey(matchedNative.itemId || matchedNative.id) === normalizeKey(requestedItemId)
    );
    const selectedCustom = requestedSourceKey
        ? (matchedCustom || null)
        : (hasExactNativeMatch ? null : (matchedCustom || null));
    const selectedNative = selectedCustom ? null : (matchedNative || null);

    const resolvedGearId = selectedCustom
        ? resolveNativeGearIdForHouse(selectedCustom, slot, charsApi)
        : String(selectedNative.itemId || selectedNative.id || requestedItemId).trim();

    if (!resolvedGearId) {
        const msg = 'Não foi possível identificar o modelo nativo deste equipamento.';
        return {
            ok: false,
            unequipped: false,
            slot,
            itemId: requestedItemId,
            nativeGearId: null,
            sourceKey: selectedCustom?.sourceKey || requestedSourceKey || null,
            label: selectedCustom?.label || reqSpec?.label || null,
            variation: requestedVariation || null,
            equipped: getEquippedSlotEntry(readEquippedGear(player), slot),
            code: 'GEAR_ID_UNRESOLVED',
            message: msg,
            reason: msg,
        };
    }

    const finalVariation = requestedVariation || selectedCustom?.variation || (selectedNative?.variation ? String(selectedNative.variation).trim() : null);

    let hasNativeOwned = hasNativeGearInRows(readPlayerNativeRows(player, invPayload), resolvedGearId, finalVariation);
    if (selectedCustom && !hasNativeOwned) {
        const grantRes = await ensureNativeGearGranted(player, resolvedGearId, finalVariation, { logger });
        if (grantRes.ok) {
            const refreshedRows = readPlayerNativeRows(player, null);
            hasNativeOwned = refreshedRows.length ? hasNativeGearInRows(refreshedRows, resolvedGearId, finalVariation) : true;
        }
    }

    if (!canApply && !canEquip) {
        const msg = 'API de vestimentas indisponível.';
        return {
            ok: false,
            unequipped: false,
            slot,
            itemId: resolvedGearId,
            nativeGearId: resolvedGearId,
            sourceKey: selectedCustom?.sourceKey || requestedSourceKey || null,
            label: selectedCustom?.label || reqSpec?.label || null,
            variation: finalVariation || null,
            equipped: getEquippedSlotEntry(readEquippedGear(player), slot),
            code: 'GEAR_API_UNAVAILABLE',
            message: msg,
            reason: msg,
        };
    }

    const patchValue = finalVariation ? { itemId: resolvedGearId, variation: finalVariation } : resolvedGearId;

    let applyErr = null;
    if (canApply) {
        try {
            await applyGearPatch(player, { [slot]: patchValue });
        } catch (err) {
            applyErr = err;
        }
    }

    let confirmRes = await waitForConfirmedGearSlot(player, slot, resolvedGearId, finalVariation);
    if (!confirmRes.confirmed && canEquip) {
        try {
            await applyGearEquipFallback(player, resolvedGearId, slot, finalVariation);
            applyErr = null;
        } catch (err) {
            if (!applyErr) applyErr = err;
        }
        confirmRes = await waitForConfirmedGearSlot(player, slot, resolvedGearId, finalVariation);
    }

    if (confirmRes.confirmed) {
        await persistPlayerGear({ player, activeChar, invApi, charsApi, logger });
        return {
            ok: true,
            unequipped: false,
            slot,
            itemId: resolvedGearId,
            nativeGearId: resolvedGearId,
            sourceKey: selectedCustom?.sourceKey || requestedSourceKey || null,
            label: selectedCustom?.label || reqSpec?.label || null,
            variation: finalVariation || null,
            equipped: confirmRes.slotEntry || { itemId: resolvedGearId, ...(finalVariation ? { variation: finalVariation } : {}) },
            code: null,
            message: 'Equipamento atualizado no personagem.',
        };
    }

    if (selectedCustom && !hasNativeOwned) {
        const msg = 'Este equipamento ainda não está disponível no inventário nativo do jogo.';
        return {
            ok: false,
            unequipped: false,
            slot,
            itemId: resolvedGearId,
            nativeGearId: resolvedGearId,
            sourceKey: selectedCustom.sourceKey || requestedSourceKey || null,
            label: selectedCustom.label || reqSpec?.label || null,
            variation: finalVariation || null,
            equipped: confirmRes.slotEntry || null,
            code: 'GEAR_NOT_OWNED_NATIVE',
            message: msg,
            reason: msg,
        };
    }

    const msg = 'O jogo não confirmou a troca deste equipamento.';
    return {
        ok: false,
        unequipped: false,
        slot,
        itemId: resolvedGearId,
        nativeGearId: resolvedGearId,
        sourceKey: selectedCustom?.sourceKey || requestedSourceKey || null,
        label: selectedCustom?.label || reqSpec?.label || null,
        variation: finalVariation || null,
        equipped: confirmRes.slotEntry || null,
        code: 'GEAR_APPLY_NOT_CONFIRMED',
        message: msg,
        reason: applyErr ? `${msg} (${applyErr instanceof Error ? applyErr.message : String(applyErr)})` : msg,
    };
}

module.exports = {
    GEAR_SLOTS,
    WEARABLE_CATALOG,
    normalizeSlotName,
    resolveWearableSpec,
    collectOwnedWearablesBySlot,
    buildMergedEquipmentSnapshot,
    readEquippedGear,
    applyGearPatch,
    applyWearableItem,
};
