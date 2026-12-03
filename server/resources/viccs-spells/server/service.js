// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells & 5-Slot Equipping Pure Logic
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_SLOT_COUNT = 5;

function normalizeSpellId(rawId, catalog = []) {
    const raw = String(rawId || '').trim();
    if (!raw) return null;
    const lower = raw.toLowerCase();
    for (const entry of Array.isArray(catalog) ? catalog : []) {
        if (String(entry.id || '').toLowerCase() === lower) {
            return String(entry.id);
        }
    }
    return raw;
}

function getSpellMeta(spellId, catalog = []) {
    const normalized = normalizeSpellId(spellId, catalog);
    if (!normalized) return null;
    const found = (Array.isArray(catalog) ? catalog : []).find(
        (entry) => String(entry.id || '').toLowerCase() === normalized.toLowerCase(),
    );
    if (found) return { ...found, id: String(found.id) };
    return {
        id: normalized,
        name: normalized,
        incantation: normalized,
        category: 'Arcana',
        description: 'Feitiço registrado no repertório do bruxo.',
        manaCost: 5,
        cooldownSeconds: 2,
        icon: 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png',
    };
}

function createInitialSlots(starterConfig = {}, slotCount = DEFAULT_SLOT_COUNT, catalog = []) {
    const count = Math.max(1, Math.min(5, Number(slotCount) || DEFAULT_SLOT_COUNT));
    const configured = Array.isArray(starterConfig?.initialSlots) ? starterConfig.initialSlots : ['Lumos'];
    const slots = [];
    for (let i = 0; i < count; i++) {
        slots.push(normalizeSpellId(configured[i], catalog));
    }
    return slots;
}

function normalizeLearnedList(rows = [], starterConfig = {}, catalog = []) {
    const set = new Set();
    for (const s of Array.isArray(starterConfig?.initialSpells) ? starterConfig.initialSpells : ['Lumos']) {
        const clean = normalizeSpellId(s, catalog);
        if (clean) set.add(clean);
    }
    for (const row of Array.isArray(rows) ? rows : []) {
        const clean = normalizeSpellId(row?.spell_id ?? row, catalog);
        if (clean) set.add(clean);
    }
    return [...set];
}

function normalizeSlotsRow(row = null, learnedList = [], starterConfig = {}, slotCount = DEFAULT_SLOT_COUNT, catalog = []) {
    const learnedSet = new Set(learnedList.map((s) => s.toLowerCase()));
    const count = Math.max(1, Math.min(5, Number(slotCount) || DEFAULT_SLOT_COUNT));
    if (!row || typeof row !== 'object') {
        const init = createInitialSlots(starterConfig, count, catalog);
        return init.map((id) => (id && learnedSet.has(id.toLowerCase()) ? id : null));
    }

    const slots = [];
    for (let i = 1; i <= count; i++) {
        const raw = row[`slot_${i}`] ?? (Array.isArray(row.slots) ? row.slots[i - 1] : null);
        const clean = normalizeSpellId(raw, catalog);
        slots.push(clean && learnedSet.has(clean.toLowerCase()) ? clean : null);
    }
    return slots;
}

/**
 * Valida e aplica alteração de um slot (0..4) no servidor.
 */
function assignSpellSlot({
    slots = [],
    learned = [],
    slotIndex,
    spellId,
    allowDuplicateSlots = false,
    catalog = [],
    slotCount = DEFAULT_SLOT_COUNT,
} = {}) {
    const count = Math.max(1, Math.min(5, Number(slotCount) || DEFAULT_SLOT_COUNT));
    const idx = Number(slotIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= count) {
        return { ok: false, reason: `Espaço de magia inválido (use 1 a ${count}).` };
    }

    const next = Array.from({ length: count }, (_, i) => normalizeSpellId(slots[i], catalog));
    if (spellId === null || spellId === undefined || String(spellId).trim() === '') {
        next[idx] = null;
        return { ok: true, slots: next, assigned: null, slotIndex: idx };
    }

    const cleanSpell = normalizeSpellId(spellId, catalog);
    const learnedSet = new Set((Array.isArray(learned) ? learned : []).map((s) => String(s || '').toLowerCase()));
    if (!cleanSpell || !learnedSet.has(cleanSpell.toLowerCase())) {
        return {
            ok: false,
            reason: 'Você ainda não aprendeu este feitiço. Somente magias aprendidas podem ser equipadas.',
        };
    }

    if (!allowDuplicateSlots) {
        const duplicateAt = next.findIndex((existing, i) => i !== idx && existing && existing.toLowerCase() === cleanSpell.toLowerCase());
        if (duplicateAt !== -1) {
            return {
                ok: false,
                reason: `${cleanSpell} já está equipado no espaço ${duplicateAt + 1}. Remova-o antes ou escolha outro espaço.`,
            };
        }
    }

    next[idx] = cleanSpell;
    return { ok: true, slots: next, assigned: cleanSpell, slotIndex: idx };
}

function buildSpellsPayload({
    learned = [],
    slots = [],
    activeSpell = null,
    catalog = [],
    allowDuplicateSlots = false,
    shortcutKey = 'k',
} = {}) {
    const detailedSlots = slots.map((id, idx) => {
        if (!id) {
            return { slot: idx + 1, spellId: null, empty: true };
        }
        const meta = getSpellMeta(id, catalog);
        return {
            slot: idx + 1,
            spellId: meta.id,
            name: meta.name,
            incantation: meta.incantation,
            category: meta.category,
            description: meta.description,
            manaCost: Number(meta.manaCost) || 0,
            cooldownSeconds: Number(meta.cooldownSeconds) || 0,
            icon: meta.icon,
            isToggle: Boolean(meta.isToggle),
            active: Boolean(activeSpell && String(activeSpell).toLowerCase() === meta.id.toLowerCase()),
            empty: false,
        };
    });

    const learnedDetailed = learned.map((id) => {
        const meta = getSpellMeta(id, catalog);
        const equippedSlotIdx = detailedSlots.findIndex((s) => s.spellId && s.spellId.toLowerCase() === meta.id.toLowerCase());
        return {
            ...meta,
            equippedSlot: equippedSlotIdx >= 0 ? equippedSlotIdx + 1 : null,
        };
    });

    return {
        learnedCount: learnedDetailed.length,
        learned: learnedDetailed,
        slots: detailedSlots,
        activeSpell: activeSpell || null,
        allowDuplicateSlots: Boolean(allowDuplicateSlots),
        shortcutKey: String(shortcutKey || 'k'),
    };
}

module.exports = {
    DEFAULT_SLOT_COUNT,
    normalizeSpellId,
    getSpellMeta,
    createInitialSlots,
    normalizeLearnedList,
    normalizeSlotsRow,
    assignSpellSlot,
    buildSpellsPayload,
};

