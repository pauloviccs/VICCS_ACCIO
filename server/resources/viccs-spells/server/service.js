// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells & 4-Slot Equipping Pure Logic
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const MAX_SPELL_SLOTS = 4;
const DEFAULT_SLOT_COUNT = MAX_SPELL_SLOTS;

const NON_EQUIPPABLE_SLOT_SPELLS = new Set(['Expulso', 'Protego', 'Stupefy', 'Revelio']);
const NON_EQUIPPABLE_SLOT_SPELLS_LOWER = new Set([...NON_EQUIPPABLE_SLOT_SPELLS].map((s) => s.toLowerCase()));
const NATIVE_SPELL_SHORTCUTS = Object.freeze({
    revelio: 'R',
    protego: 'Q',
    stupefy: 'LMB',
    expulso: 'Fixo',
});

function isNonEquippableSlotSpell(spellId) {
    const clean = extractSpellSlug(spellId).toLowerCase();
    return Boolean(clean && NON_EQUIPPABLE_SLOT_SPELLS_LOWER.has(clean));
}

function getNativeShortcutForSpell(spellId) {
    const clean = extractSpellSlug(spellId).toLowerCase();
    return clean ? (NATIVE_SPELL_SHORTCUTS[clean] || null) : null;
}

function clampSlotCount(slotCount = DEFAULT_SLOT_COUNT) {
    return Math.max(1, Math.min(MAX_SPELL_SLOTS, Number(slotCount) || MAX_SPELL_SLOTS));
}

const NATIVE_SPELL_SLOT_ALIASES = Object.freeze({
    bombarda: 'Expulso',
});

const NATIVE_WORLD_MECHANIC_EFFECT_TYPES = new Set([
    'light_toggle',
    'stealth_toggle',
    'pull_force',
    'levitate',
    'levitate_carry',
    'push_force',
    'slam_force',
    'flip_knock',
    'repair',
    'transform',
]);

function resolveNativeLoadoutSpellName(spellId) {
    const clean = String(spellId || '').trim();
    if (!clean) return null;
    const alias = NATIVE_SPELL_SLOT_ALIASES[clean.toLowerCase()];
    return alias || clean;
}

function requiresNativeDiamondMechanic(meta) {
    if (!meta || meta.nativeCastable === false) return false;
    if (meta.isToggle) return true;
    const effectType = String(meta.effectType || '').trim().toLowerCase();
    return NATIVE_WORLD_MECHANIC_EFFECT_TYPES.has(effectType);
}

function extractSpellSlug(rawId) {
    const raw = String(rawId || '').trim();
    if (!raw) return '';
    const spellsPath = /\/Spells\/([^/]+)\//i.exec(raw);
    if (spellsPath && spellsPath[1]) {
        return spellsPath[1].trim();
    }
    if (raw.includes('/') || raw.includes(':') || /^(?:DA|BP)_/i.test(raw)) {
        const cleaned = raw.replace(/^.*[/:]/, '').replace(/^(?:DA|BP)_/i, '').replace(/(?:SpellTool|Tool)$/i, '').trim();
        if (cleaned) return cleaned;
    }
    return raw;
}

function normalizeSpellId(rawId, catalog = []) {
    const raw = extractSpellSlug(rawId);
    if (!raw) return null;
    const lower = raw.toLowerCase();
    for (const entry of Array.isArray(catalog) ? catalog : []) {
        if (String(entry.id || '').toLowerCase() === lower) {
            return String(entry.id);
        }
    }
    return raw;
}

function round2(n) {
    const num = Number(n);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function parseMultiplier(raw, fallback = 1) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    const num = Number(raw);
    return Number.isFinite(num) ? Math.max(0, num) : fallback;
}

function mergeSpellBalanceConfig(catalog = [], balanceConfig = {}) {
    const globalCfg = balanceConfig?.global && typeof balanceConfig.global === 'object' ? balanceConfig.global : {};
    const spellsMap = balanceConfig?.spells && typeof balanceConfig.spells === 'object' ? balanceConfig.spells : {};
    const manaMult = parseMultiplier(globalCfg.manaMultiplier, 1);
    const cdMult = parseMultiplier(globalCfg.cooldownMultiplier, 1);
    const dmgMult = parseMultiplier(globalCfg.damageMultiplier, 1);

    const byLower = new Map();
    for (const [k, v] of Object.entries(spellsMap)) {
        if (v && typeof v === 'object') byLower.set(String(k).toLowerCase(), v);
    }

    return (Array.isArray(catalog) ? catalog : []).map((entry) => {
        const key = String(entry?.id || '').toLowerCase();
        const override = byLower.get(key) || {};
        const baseMana = override.manaCost !== undefined ? Number(override.manaCost) : Number(entry.manaCost || 0);
        const baseDrain = override.manaDrainPerSecond !== undefined ? Number(override.manaDrainPerSecond) : Number(entry.manaDrainPerSecond || 0);
        const baseCd = override.cooldownSeconds !== undefined ? Number(override.cooldownSeconds) : Number(entry.cooldownSeconds || 0);
        const baseDmg = override.damage !== undefined ? Number(override.damage) : Number(entry.damage || 0);
        const isToggle = override.isToggle !== undefined ? Boolean(override.isToggle) : Boolean(entry.isToggle);
        const cooldownOnDeactivate = override.cooldownOnDeactivate !== undefined
            ? Boolean(override.cooldownOnDeactivate)
            : (entry.cooldownOnDeactivate !== undefined ? Boolean(entry.cooldownOnDeactivate) : isToggle);

        const slugIcon = key === 'arrestomomentum' ? 'arresto_momentum' : key;
        const baseHeal = override.healAmount !== undefined ? Number(override.healAmount) : Number(entry.healAmount || 0);

        return {
            ...entry,
            enabled: override.enabled !== undefined ? Boolean(override.enabled) : entry.enabled !== false,
            isToggle,
            cooldownOnDeactivate,
            icon: entry.icon || `fw://resources/viccs-ui/ui/assets/hl/spells/${slugIcon}.png`,
            manaCost: round2(Math.max(0, baseMana * manaMult)),
            manaDrainPerSecond: round2(Math.max(0, baseDrain * manaMult)),
            cooldownSeconds: round2(Math.max(0, baseCd * cdMult)),
            damage: round2(Math.max(0, baseDmg * dmgMult)),
            healAmount: round2(Math.max(0, baseHeal)),
            objectDamage: override.objectDamage !== undefined ? round2(Math.max(0, Number(override.objectDamage) * dmgMult)) : (Number(entry.objectDamage) || 0),
            rangeMeters: override.rangeMeters !== undefined ? Math.max(0, Number(override.rangeMeters) || 0) : (Number(entry.rangeMeters) || 0),
            durationSeconds: override.durationSeconds !== undefined ? Math.max(0, Number(override.durationSeconds) || 0) : (Number(entry.durationSeconds) || 0),
            pvpDamageMultiplier: override.pvpDamageMultiplier !== undefined ? Math.max(0, Number(override.pvpDamageMultiplier) || 0) : (Number(entry.pvpDamageMultiplier) || 0),
        };
    });
}

function getSpellMeta(spellId, catalog = [], balanceConfig = null) {
    const normalized = normalizeSpellId(spellId, catalog);
    if (!normalized) return null;
    const found = (Array.isArray(catalog) ? catalog : []).find(
        (entry) => String(entry.id || '').toLowerCase() === normalized.toLowerCase(),
    );
    if (found) return { ...found, id: String(found.id) };

    const spellsMap = balanceConfig?.spells && typeof balanceConfig.spells === 'object' ? balanceConfig.spells : {};
    const balEntry = Object.entries(spellsMap).find(([k]) => String(k).toLowerCase() === normalized.toLowerCase())?.[1] || null;
    const globalCfg = balanceConfig?.global || {};
    const manaMult = parseMultiplier(globalCfg.manaMultiplier, 1);
    const cdMult = parseMultiplier(globalCfg.cooldownMultiplier, 1);
    const dmgMult = parseMultiplier(globalCfg.damageMultiplier, 1);
    const isToggle = Boolean(balEntry?.isToggle);

    const slugIcon = normalized.toLowerCase() === 'arrestomomentum' ? 'arresto_momentum' : normalized.toLowerCase();

    return {
        id: normalized,
        name: normalized,
        incantation: normalized,
        category: 'Arcana',
        description: 'Feitiço registrado no repertório do bruxo.',
        enabled: balEntry?.enabled !== false,
        isToggle,
        cooldownOnDeactivate: balEntry?.cooldownOnDeactivate !== undefined ? Boolean(balEntry.cooldownOnDeactivate) : isToggle,
        nativeCastable: false,
        manaCost: round2(Math.max(0, (balEntry?.manaCost !== undefined ? Number(balEntry.manaCost) : 5) * manaMult)),
        manaDrainPerSecond: round2(Math.max(0, (Number(balEntry?.manaDrainPerSecond) || 0) * manaMult)),
        cooldownSeconds: round2(Math.max(0, (balEntry?.cooldownSeconds !== undefined ? Number(balEntry.cooldownSeconds) : 2) * cdMult)),
        damage: round2(Math.max(0, (Number(balEntry?.damage) || 0) * dmgMult)),
        healAmount: round2(Math.max(0, Number(balEntry?.healAmount) || 0)),
        rangeMeters: Math.max(0, Number(balEntry?.rangeMeters) || 18),
        durationSeconds: Math.max(0, Number(balEntry?.durationSeconds) || 2),
        icon: `fw://resources/viccs-ui/ui/assets/hl/spells/${slugIcon}.png`,
    };
}

function createInitialSlots(starterConfig = {}, slotCount = DEFAULT_SLOT_COUNT, catalog = []) {
    const count = clampSlotCount(slotCount);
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
    const count = clampSlotCount(slotCount);
    if (!row || typeof row !== 'object') {
        const init = createInitialSlots(starterConfig, count, catalog);
        return init.map((id) => (id && learnedSet.has(id.toLowerCase()) ? id : null));
    }

    const slots = [];
    for (let i = 1; i <= count; i++) {
        const raw = row[`slot_${i}`] ?? (Array.isArray(row.slots) ? row.slots[i - 1] : null);
        const clean = normalizeSpellId(raw, catalog);
        slots.push(clean && learnedSet.has(clean.toLowerCase()) && !isNonEquippableSlotSpell(clean) ? clean : null);
    }
    return slots;
}

/**
 * Migração preguiçosa e idempotente do legado slot_5 para o teto rígido de 4 slots (1..4).
 * Nunca modifica a lista de feitiços aprendidos.
 */
function migrateLegacySlot5(slotRow = null, learnedList = [], starterConfig = {}, catalog = []) {
    const baseSlots = normalizeSlotsRow(slotRow, learnedList, starterConfig, MAX_SPELL_SLOTS, catalog);
    if (!slotRow || typeof slotRow !== 'object') {
        return {
            slots: baseSlots,
            migrated: false,
            action: 'none',
            spellId: null,
            targetSlot: null,
            reason: null,
            shouldNotify: false,
            logMessage: null,
        };
    }

    const rawSlot5 = slotRow.slot_5 ?? (Array.isArray(slotRow.slots) ? slotRow.slots[4] : null);
    if (rawSlot5 === null || rawSlot5 === undefined || String(rawSlot5).trim() === '') {
        return {
            slots: baseSlots,
            migrated: false,
            action: 'none',
            spellId: null,
            targetSlot: null,
            reason: null,
            shouldNotify: false,
            logMessage: null,
        };
    }

    const spell5 = normalizeSpellId(rawSlot5, catalog);
    if (spell5 && isNonEquippableSlotSpell(spell5)) {
        return {
            slots: baseSlots,
            migrated: true,
            action: 'dropped_non_equippable',
            spellId: spell5,
            targetSlot: null,
            reason: 'non_equippable',
            shouldNotify: false,
            logMessage: `slot_5 '${spell5}' é feitiço nativo de atalho fixo; limpo (slot_5 = NULL).`,
        };
    }
    const learnedSet = new Set((Array.isArray(learnedList) ? learnedList : []).map((s) => String(s || '').toLowerCase()));
    if (!spell5 || !learnedSet.has(spell5.toLowerCase())) {
        return {
            slots: baseSlots,
            migrated: true,
            action: 'dropped_unlearned',
            spellId: spell5 || String(rawSlot5).trim(),
            targetSlot: null,
            reason: 'unlearned',
            shouldNotify: false,
            logMessage: `slot_5 '${spell5 || String(rawSlot5).trim()}' não aprendido; limpo (slot_5 = NULL).`,
        };
    }

    const alreadyEquippedIdx = baseSlots.findIndex((s) => s && s.toLowerCase() === spell5.toLowerCase());
    if (alreadyEquippedIdx !== -1) {
        return {
            slots: baseSlots,
            migrated: true,
            action: 'dropped_duplicate',
            spellId: spell5,
            targetSlot: null,
            reason: 'duplicate',
            shouldNotify: false,
            logMessage: `slot_5 '${spell5}' duplicado (já em slot_${alreadyEquippedIdx + 1}); limpo (slot_5 = NULL).`,
        };
    }

    const freeIdx = baseSlots.findIndex((s) => !s);
    if (freeIdx !== -1) {
        const nextSlots = [...baseSlots];
        nextSlots[freeIdx] = spell5;
        return {
            slots: nextSlots,
            migrated: true,
            action: 'moved',
            spellId: spell5,
            targetSlot: freeIdx + 1,
            reason: 'moved_to_free_slot',
            shouldNotify: false,
            logMessage: `slot_5 '${spell5}' movido para slot_${freeIdx + 1} e slot_5 limpo (NULL).`,
        };
    }

    return {
        slots: baseSlots,
        migrated: true,
        action: 'unequipped_to_grimoire',
        spellId: spell5,
        targetSlot: null,
        reason: 'slots_full',
        shouldNotify: true,
        logMessage: `slot_5 '${spell5}' desequipado para o Grimório (slots 1–4 cheios) e slot_5 limpo (NULL).`,
    };
}

/**
 * Valida e aplica alteração de um slot (0..3) no servidor.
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
    const count = clampSlotCount(slotCount);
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
    if (cleanSpell && isNonEquippableSlotSpell(cleanSpell)) {
        const shortcut = getNativeShortcutForSpell(cleanSpell) || 'Fixo';
        return {
            ok: false,
            code: 'spell_not_equippable_in_slot',
            reason: `${cleanSpell} é um feitiço nativo de atalho fixo (${shortcut}) e não pode ser equipado nos espaços 1–4.`,
        };
    }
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
    activeSpells = null,
    catalog = [],
    balanceConfig = null,
    allowDuplicateSlots = false,
    shortcutKey = 'k',
} = {}) {
    const activeSet = new Set();
    if (activeSpell) activeSet.add(String(activeSpell).toLowerCase());
    if (activeSpells instanceof Map) {
        for (const k of activeSpells.keys()) activeSet.add(String(k).toLowerCase());
    } else if (Array.isArray(activeSpells)) {
        for (const k of activeSpells) activeSet.add(String(k).toLowerCase());
    }

    const cappedSlots = Array.from({ length: MAX_SPELL_SLOTS }, (_, idx) => {
        const raw = (Array.isArray(slots) ? slots[idx] : null) || null;
        return raw && !isNonEquippableSlotSpell(raw) ? raw : null;
    });
    const detailedSlots = cappedSlots.map((id, idx) => {
        if (!id) {
            return { slot: idx + 1, spellId: null, empty: true };
        }
        const meta = getSpellMeta(id, catalog, balanceConfig);
        const isActive = activeSet.has(meta.id.toLowerCase());
        const drainRate = Number(meta.manaDrainPerSecond) || 0;
        const isNative = meta.nativeCastable !== false;
        const slotExecutionMode = isNative ? 'native' : 'custom';
        return {
            slot: idx + 1,
            spellId: meta.id,
            name: meta.name,
            incantation: meta.incantation,
            category: meta.category,
            description: meta.description,
            manaCost: Number(meta.manaCost) || 0,
            manaDrainPerSecond: drainRate,
            cooldownSeconds: Number(meta.cooldownSeconds) || 0,
            cooldownOnDeactivate: Boolean(meta.cooldownOnDeactivate),
            damage: Number(meta.damage) || 0,
            healAmount: Number(meta.healAmount) || 0,
            nativeCastable: isNative,
            slotExecutionMode,
            equippable: !isNonEquippableSlotSpell(meta.id),
            nativeShortcut: getNativeShortcutForSpell(meta.id),
            effectType: meta.effectType || null,
            icon: meta.icon,
            isToggle: Boolean(meta.isToggle),
            active: isActive,
            draining: Boolean(isActive && drainRate > 0),
            empty: false,
        };
    });

    const learnedDetailed = learned.map((id) => {
        const meta = getSpellMeta(id, catalog, balanceConfig);
        const equippable = !isNonEquippableSlotSpell(meta.id);
        const nativeShortcut = getNativeShortcutForSpell(meta.id);
        const equippedSlotIdx = detailedSlots.findIndex((s) => s.spellId && s.spellId.toLowerCase() === meta.id.toLowerCase());
        return {
            ...meta,
            equippable,
            nativeShortcut,
            equippedSlot: equippable && equippedSlotIdx >= 0 ? equippedSlotIdx + 1 : null,
        };
    });

    return {
        learnedCount: learnedDetailed.length,
        learned: learnedDetailed,
        slots: detailedSlots,
        activeSpell: activeSpell || null,
        draining: detailedSlots.some((s) => s.draining),
        allowDuplicateSlots: Boolean(allowDuplicateSlots),
        shortcutKey: String(shortcutKey || 'k'),
    };
}

module.exports = {
    MAX_SPELL_SLOTS,
    DEFAULT_SLOT_COUNT,
    NON_EQUIPPABLE_SLOT_SPELLS,
    NATIVE_SPELL_SHORTCUTS,
    isNonEquippableSlotSpell,
    getNativeShortcutForSpell,
    clampSlotCount,
    NATIVE_SPELL_SLOT_ALIASES,
    round2,
    mergeSpellBalanceConfig,
    normalizeSpellId,
    resolveNativeLoadoutSpellName,
    requiresNativeDiamondMechanic,
    getSpellMeta,
    createInitialSlots,
    normalizeLearnedList,
    normalizeSlotsRow,
    migrateLegacySlot5,
    assignSpellSlot,
    buildSpellsPayload,
};

