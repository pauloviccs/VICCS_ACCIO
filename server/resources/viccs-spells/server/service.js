// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells & 5-Slot Equipping Pure Logic
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_SLOT_COUNT = 5;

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

function mergeSpellBalanceConfig(catalog = [], balanceConfig = {}) {
    const globalCfg = balanceConfig?.global && typeof balanceConfig.global === 'object' ? balanceConfig.global : {};
    const spellsMap = balanceConfig?.spells && typeof balanceConfig.spells === 'object' ? balanceConfig.spells : {};
    const manaMult = Math.max(0, Number(globalCfg.manaMultiplier ?? 1) || 1);
    const cdMult = Math.max(0, Number(globalCfg.cooldownMultiplier ?? 1) || 1);
    const dmgMult = Math.max(0, Number(globalCfg.damageMultiplier ?? 1) || 1);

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
    const manaMult = Math.max(0, Number(globalCfg.manaMultiplier ?? 1) || 1);
    const cdMult = Math.max(0, Number(globalCfg.cooldownMultiplier ?? 1) || 1);
    const dmgMult = Math.max(0, Number(globalCfg.damageMultiplier ?? 1) || 1);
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

    const detailedSlots = slots.map((id, idx) => {
        if (!id) {
            return { slot: idx + 1, spellId: null, empty: true };
        }
        const meta = getSpellMeta(id, catalog, balanceConfig);
        const isActive = activeSet.has(meta.id.toLowerCase());
        const drainRate = Number(meta.manaDrainPerSecond) || 0;
        const isNative = meta.nativeCastable !== false;
        const isExtraSlot = idx >= 4;
        const nativeDiamondOnly = Boolean(isNative && meta.isToggle);
        const nativeMechanicMissingInSlot5 = Boolean(isExtraSlot && requiresNativeDiamondMechanic(meta));
        const slotExecutionMode = !isNative ? 'custom' : (isExtraSlot ? 'scripted_fallback' : 'native');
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
            nativeDiamondOnly,
            nativeMechanicMissingInSlot5,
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
        draining: detailedSlots.some((s) => s.draining),
        allowDuplicateSlots: Boolean(allowDuplicateSlots),
        shortcutKey: String(shortcutKey || 'k'),
    };
}

module.exports = {
    DEFAULT_SLOT_COUNT,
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
    assignSpellSlot,
    buildSpellsPayload,
};

