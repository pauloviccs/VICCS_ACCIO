// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Cadeia Herbologia → Poções (Frente B)
// Arquivo: server/resources/viccs-lifeskills/server/chains/herbology-potions.js
// Descrição: Carrega o catálogo canônico da cadeia, expõe helpers
//            imutáveis e calcula bônus equilibrados de Poções/Wiggenweld
//            por tier (T1..T5) e qualidade (common..masterwork) com
//            tetos seguros para PvP justo.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

const DATA_PATH = path.resolve(__dirname, '../../config/chains/herbology-potions.json');
const HERBOLOGY_POTIONS_DATA = Object.freeze(JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')));

const QUALITY_TABLE = Object.freeze({
    common: Object.freeze({ multiplier: 1.0, label: 'Comum' }),
    fine: Object.freeze({ multiplier: 1.15, label: 'Refinada' }),
    superior: Object.freeze({ multiplier: 1.3, label: 'Superior' }),
    masterwork: Object.freeze({ multiplier: 1.5, label: 'Obra-Prima' }),
});

// Base balanceada por tier (antes do multiplicador de qualidade)
const WIGGENWELD_TIER_BASE = Object.freeze({
    1: Object.freeze({ healMultiplier: 0.50, reviveHealth: 35 }),
    2: Object.freeze({ healMultiplier: 0.60, reviveHealth: 45 }),
    3: Object.freeze({ healMultiplier: 0.72, reviveHealth: 56 }),
    4: Object.freeze({ healMultiplier: 0.85, reviveHealth: 68 }),
    5: Object.freeze({ healMultiplier: 0.95, reviveHealth: 78 }),
});

const PVP_SAFE_LIMITS = Object.freeze({
    baseHealMultiplier: 0.50,
    minHealMultiplier: 0.50,
    maxHealMultiplier: 1.00,
    minReviveHealth: 35,
    maxReviveHealth: 85,
    maxBuffPct: 45,
    maxDurationSec: 60,
});

const ALL_ITEMS = Object.freeze([
    ...(Array.isArray(HERBOLOGY_POTIONS_DATA.tools) ? HERBOLOGY_POTIONS_DATA.tools : []),
    ...(Array.isArray(HERBOLOGY_POTIONS_DATA.items) ? HERBOLOGY_POTIONS_DATA.items : []),
]);

const ITEM_BY_ID = new Map();
for (const entry of ALL_ITEMS) {
    if (!entry || typeof entry.id !== 'string') continue;
    ITEM_BY_ID.set(entry.id.toLowerCase(), entry);
    if (Array.isArray(entry.aliases)) {
        for (const alias of entry.aliases) {
            if (typeof alias === 'string' && alias.trim()) {
                ITEM_BY_ID.set(alias.trim().toLowerCase(), entry);
            }
        }
    }
}

function clamp(num, min, max) {
    return Math.max(min, Math.min(max, num));
}

function round2(num) {
    return Math.round(num * 100) / 100;
}

function normalizeQuality(rawQuality) {
    const clean = String(rawQuality || '').trim().toLowerCase();
    return QUALITY_TABLE[clean] ? clean : 'common';
}

function normalizeTier(rawTier) {
    const n = Math.trunc(Number(rawTier));
    if (!Number.isFinite(n) || n < 1) return 1;
    return clamp(n, 1, 5);
}

function parseItemInput(itemMetaOrId) {
    if (typeof itemMetaOrId === 'string') {
        const cleanId = itemMetaOrId.trim().toLowerCase();
        const def = ITEM_BY_ID.get(cleanId) || null;
        return {
            itemId: def ? def.id : cleanId,
            def,
            tier: def?.tier ?? inferTierFromId(cleanId),
            quality: def?.quality ?? 'common',
            metadata: {},
        };
    }
    if (itemMetaOrId && typeof itemMetaOrId === 'object') {
        const meta = itemMetaOrId.metadata && typeof itemMetaOrId.metadata === 'object'
            ? itemMetaOrId.metadata
            : itemMetaOrId;
        const rawId = String(itemMetaOrId.itemId || itemMetaOrId.id || meta.itemId || meta.id || '').trim().toLowerCase();
        const def = rawId ? (ITEM_BY_ID.get(rawId) || null) : null;
        const tier = normalizeTier(
            itemMetaOrId.tier ?? meta.tier ?? def?.tier ?? inferTierFromId(rawId),
        );
        const quality = normalizeQuality(
            itemMetaOrId.quality ?? meta.quality ?? def?.quality ?? 'common',
        );
        return {
            itemId: def ? def.id : rawId,
            def,
            tier,
            quality,
            metadata: meta,
        };
    }
    return { itemId: '', def: null, tier: 1, quality: 'common', metadata: {} };
}

function inferTierFromId(itemId) {
    const match = /_t([1-5])\b/i.exec(String(itemId || ''));
    return match ? Number(match[1]) : 1;
}

/**
 * Calcula bônus seguro de cura/reanimação de Poção Wiggenweld (ou Tônico Supremo)
 * escalando por tier (T1..T5) e qualidade (common..masterwork), com limites para PvP justo.
 */
function computeWiggenweldBonus(itemMetaOrId) {
    const parsed = parseItemInput(itemMetaOrId);
    const tier = normalizeTier(parsed.tier);
    const quality = normalizeQuality(parsed.quality);
    const qualityInfo = QUALITY_TABLE[quality];
    const base = WIGGENWELD_TIER_BASE[tier] || WIGGENWELD_TIER_BASE[1];

    const healMultiplier = round2(
        clamp(
            base.healMultiplier * qualityInfo.multiplier,
            PVP_SAFE_LIMITS.minHealMultiplier,
            PVP_SAFE_LIMITS.maxHealMultiplier,
        ),
    );
    const reviveHealth = Math.round(
        clamp(
            base.reviveHealth * qualityInfo.multiplier,
            PVP_SAFE_LIMITS.minReviveHealth,
            PVP_SAFE_LIMITS.maxReviveHealth,
        ),
    );
    const bonusPct = Math.round(((healMultiplier / PVP_SAFE_LIMITS.baseHealMultiplier) - 1) * 100);

    return {
        itemId: parsed.itemId || 'native:wiggenweld_potion',
        tier,
        quality,
        qualityLabel: qualityInfo.label,
        qualityMultiplier: qualityInfo.multiplier,
        healMultiplier,
        reviveHealth,
        bonusPct,
        pvpCapped: (base.healMultiplier * qualityInfo.multiplier) > PVP_SAFE_LIMITS.maxHealMultiplier
            || (base.reviveHealth * qualityInfo.multiplier) > PVP_SAFE_LIMITS.maxReviveHealth,
        crystalAllowed: false,
    };
}

/**
 * Resolve o efeito completo de qualquer poção da cadeia Herbologia → Poções.
 * Retorna `null` se o item não for uma poção conhecida.
 */
function resolvePotionEffect(itemMetaOrId) {
    const parsed = parseItemInput(itemMetaOrId);
    const cleanId = String(parsed.itemId || '').toLowerCase();
    const isNativeWiggenweld = cleanId === 'native:wiggenweld_potion'
        || cleanId === 'wiggenweld'
        || cleanId === 'wiggenweld_potion'
        || cleanId === 'healthpotion';

    if (isNativeWiggenweld) {
        const bonus = computeWiggenweldBonus({
            itemId: 'native:wiggenweld_potion',
            tier: parsed.tier,
            quality: parsed.quality,
        });
        return {
            itemId: 'native:wiggenweld_potion',
            label: 'Poção Wiggenweld',
            type: 'heal_revive',
            isWiggenweld: true,
            isPhoenixTonic: false,
            ...bonus,
            durationSec: 0,
            buffs: null,
        };
    }

    const def = parsed.def;
    if (!def || def.kind !== 'consumable' || !def.effect) {
        return null;
    }

    const tier = normalizeTier(parsed.tier);
    const quality = normalizeQuality(parsed.quality);
    const qualityInfo = QUALITY_TABLE[quality];
    const eff = def.effect;
    const isWiggenweld = eff.baseItem === 'wiggenweld';
    const isPhoenixTonic = eff.type === 'phoenix_tonic';

    const result = {
        itemId: def.id,
        label: def.label,
        type: String(eff.type || 'consumable'),
        tier,
        quality,
        qualityLabel: qualityInfo.label,
        qualityMultiplier: qualityInfo.multiplier,
        isWiggenweld,
        isPhoenixTonic,
        durationSec: eff.durationSec
            ? Math.round(clamp(Number(eff.durationSec) * Math.min(1.25, 0.85 + (qualityInfo.multiplier * 0.15)), 5, PVP_SAFE_LIMITS.maxDurationSec))
            : 0,
        healMultiplier: null,
        reviveHealth: null,
        bonusPct: Math.round((qualityInfo.multiplier - 1) * 100),
        buffs: null,
        crystalAllowed: false,
    };

    if (isWiggenweld) {
        const wBonus = computeWiggenweldBonus({ itemId: def.id, tier, quality });
        result.healMultiplier = wBonus.healMultiplier;
        result.reviveHealth = wBonus.reviveHealth;
        result.bonusPct = wBonus.bonusPct;
        result.pvpCapped = wBonus.pvpCapped;
    }

    const buffs = {};
    if (Number.isFinite(Number(eff.defenseBonusPct))) {
        buffs.defenseBonusPct = Math.round(clamp(Number(eff.defenseBonusPct) * qualityInfo.multiplier, 1, PVP_SAFE_LIMITS.maxBuffPct));
    }
    if (Number.isFinite(Number(eff.spellPowerPct))) {
        buffs.spellPowerPct = Math.round(clamp(Number(eff.spellPowerPct) * qualityInfo.multiplier, 1, PVP_SAFE_LIMITS.maxBuffPct));
    }
    if (eff.shieldBreak === true) {
        buffs.shieldBreak = true;
    }
    if (Number.isFinite(Number(eff.regenHpPerSec))) {
        buffs.regenHpPerSec = round2(clamp(Number(eff.regenHpPerSec) * qualityInfo.multiplier, 1, 10));
    }
    if (Number.isFinite(Number(eff.staminaRegenPct))) {
        buffs.staminaRegenPct = Math.round(clamp(Number(eff.staminaRegenPct) * qualityInfo.multiplier, 1, PVP_SAFE_LIMITS.maxBuffPct));
    }
    if (Object.keys(buffs).length > 0) {
        result.buffs = buffs;
    }

    return result;
}

function getStations(filter = {}) {
    const stations = Array.isArray(HERBOLOGY_POTIONS_DATA.stations) ? HERBOLOGY_POTIONS_DATA.stations : [];
    return stations.filter((st) => {
        if (filter.skillId && st.skillId !== filter.skillId) return false;
        if (filter.zone && st.zone !== filter.zone) return false;
        if (filter.kind && st.kind !== filter.kind) return false;
        return true;
    }).map((st) => ({ ...st, position: { ...st.position } }));
}

const HERB_PROGRESS_MS_BY_TIER = Object.freeze({
    1: 2000,
    2: 2400,
    3: 2800,
    4: 3200,
});

function getNodes(filter = {}) {
    const nodes = Array.isArray(HERBOLOGY_POTIONS_DATA.nodes) ? HERBOLOGY_POTIONS_DATA.nodes : [];
    return nodes.map((node) => {
        const tier = normalizeTier(node.tier ?? 1);
        return {
            ...node,
            skillId: node.skillId || 'herbology',
            radius: Number.isFinite(Number(node.radius)) && Number(node.radius) > 0 ? Number(node.radius) : 260,
            promptDistance: Number.isFinite(Number(node.promptDistance)) && Number(node.promptDistance) > 0 ? Number(node.promptDistance) : 220,
            progressMs: Number.isFinite(Number(node.progressMs)) && Number(node.progressMs) > 0
                ? Number(node.progressMs)
                : (HERB_PROGRESS_MS_BY_TIER[tier] || 2000),
            position: { ...node.position },
            drops: node.drops.map((d) => ({ ...d })),
        };
    }).filter((node) => {
        if (filter.skillId && node.skillId !== filter.skillId) return false;
        if (filter.zone && node.zone !== filter.zone) return false;
        if (filter.tier !== undefined && node.tier !== Number(filter.tier)) return false;
        return true;
    });
}

function getRecipes(filter = {}) {
    const recipes = Array.isArray(HERBOLOGY_POTIONS_DATA.recipes) ? HERBOLOGY_POTIONS_DATA.recipes : [];
    return recipes.filter((rec) => {
        if (filter.skillId && rec.skillId !== filter.skillId) return false;
        if (filter.kind && rec.kind !== filter.kind) return false;
        if (filter.process && rec.process !== filter.process) return false;
        if (filter.stationId && rec.stationId !== filter.stationId) return false;
        if (filter.tier !== undefined && rec.tier !== Number(filter.tier)) return false;
        return true;
    }).map((rec) => ({
        ...rec,
        inputs: rec.inputs.map((inp) => ({ ...inp })),
        output: { ...rec.output },
    }));
}

function getItems(filter = {}) {
    const list = filter.includeTools === false
        ? (Array.isArray(HERBOLOGY_POTIONS_DATA.items) ? HERBOLOGY_POTIONS_DATA.items : [])
        : ALL_ITEMS;
    return list.filter((item) => {
        if (filter.kind && item.kind !== filter.kind) return false;
        if (filter.stage && item.stage !== filter.stage) return false;
        if (filter.category && item.category !== filter.category) return false;
        if (filter.tier !== undefined && item.tier !== Number(filter.tier)) return false;
        return true;
    }).map((item) => ({ ...item }));
}

function getTools() {
    return (Array.isArray(HERBOLOGY_POTIONS_DATA.tools) ? HERBOLOGY_POTIONS_DATA.tools : [])
        .map((tool) => ({ ...tool }));
}

module.exports = {
    HERBOLOGY_POTIONS_DATA,
    QUALITY_TABLE,
    PVP_SAFE_LIMITS,
    computeWiggenweldBonus,
    resolvePotionEffect,
    getStations,
    getNodes,
    getRecipes,
    getItems,
    getTools,
};
