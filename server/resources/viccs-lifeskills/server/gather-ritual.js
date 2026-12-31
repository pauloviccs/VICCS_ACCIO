// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Ritual de Coleta T1–T5 (Fonte Única Server-Authoritative)
// Arquivo: server/resources/viccs-lifeskills/server/gather-ritual.js
//
// Define progressão diegética de coleta por Tier/Nível:
//   - T1–T2: Foco na Mão ('hand')
//   - T3–T4: Foco Flutuante ('orbit')
//   - T5 / Mestre: Aura / Maestria de Varinha ('wand_only', coleta em área)
// Sempre preparado para Degrau 1 (equipProp em 'WandSocket') quando /Game/... existir.
// Cristais estritamente proibidos (crystalAllowed: false).
// ═══════════════════════════════════════════════════════════════

'use strict';

const CHAIN_RITUAL_PROFILES = Object.freeze({
    herbology: Object.freeze({
        skillId: 'herbology',
        color: '#3ecf8e',
        accent: '#e8c468',
        spell: 'lumos_diffindo',
        toolIcon: 'ls_gen_sickle.png',
    }),
    mining: Object.freeze({
        skillId: 'mining',
        color: '#f0a43b',
        accent: '#ffe6a8',
        spell: 'diffindo',
        toolIcon: 'ls_gen_pickaxe.png',
    }),
    woodcutting: Object.freeze({
        skillId: 'woodcutting',
        color: '#d9b15f',
        accent: '#82d4a6',
        spell: 'diffindo_accio',
        toolIcon: 'ls_gen_axe.png',
    }),
});

const EQUIP_PROP_READY = Object.freeze({
    supported: true,
    socket: 'WandSocket',
    meshPath: null,
});

function toClampInt(value, min, max, fallback) {
    const n = Math.trunc(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function tierFromSkillLevel(level) {
    const lv = toClampInt(level, 1, 100, 1);
    if (lv >= 45) return 5;
    if (lv >= 35) return 4;
    if (lv >= 25) return 3;
    if (lv >= 16) return 2;
    return 1;
}

function normalizeGatherSkillId(rawSkillId) {
    const clean = String(rawSkillId || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(CHAIN_RITUAL_PROFILES, clean)) {
        return clean;
    }
    return 'herbology';
}

function parseToolTier(tool, explicitToolTier) {
    const candidate = explicitToolTier ?? tool?.tier ?? tool?.metadata?.tier;
    if (typeof candidate === 'string') {
        const match = candidate.trim().toUpperCase().match(/^T?([1-5])$/);
        if (match) return Number(match[1]);
    }
    if (candidate !== undefined && candidate !== null && Number.isFinite(Number(candidate))) {
        return toClampInt(candidate, 1, 5, 1);
    }
    const idStr = String(tool?.itemId || tool?.id || '').trim().toLowerCase();
    const idMatch = idStr.match(/_t([1-5])$/);
    if (idMatch) return Number(idMatch[1]);
    return 1;
}

function resolveRitualSpec({ skillId = 'herbology', tool = null, skillLevel = 1, toolTier = undefined } = {}) {
    const resolvedSkill = normalizeGatherSkillId(skillId);
    const profile = CHAIN_RITUAL_PROFILES[resolvedSkill];
    const resolvedLevel = toClampInt(skillLevel, 1, 100, 1);
    const resolvedToolTier = parseToolTier(tool, toolTier);
    const levelTier = tierFromSkillLevel(resolvedLevel);
    const isMaster = resolvedLevel >= 45;
    const tier = (isMaster || resolvedToolTier >= 5)
        ? 5
        : Math.max(1, Math.min(4, Math.max(levelTier, resolvedToolTier)));

    let spec;
    if (tier <= 2) {
        spec = {
            mode: 'hand',
            rangeCm: 320,
            maxAreaNodes: 1,
            areaRadiusCm: 0,
            yieldMult: 1.0,
            progressMult: 1.0,
            showToolIcon: true,
            doubleHalo: false,
            label: 'Foco na Mão',
        };
    } else if (tier <= 4) {
        spec = {
            mode: 'orbit',
            rangeCm: 650,
            maxAreaNodes: 1,
            areaRadiusCm: 0,
            yieldMult: tier === 4 ? 1.3 : 1.2,
            progressMult: tier === 4 ? 0.75 : 0.82,
            showToolIcon: true,
            doubleHalo: false,
            label: 'Foco Flutuante',
        };
    } else {
        spec = {
            mode: 'wand_only',
            rangeCm: 950,
            maxAreaNodes: isMaster ? 3 : 2,
            areaRadiusCm: 450,
            yieldMult: isMaster ? 1.5 : 1.4,
            progressMult: 0.65,
            showToolIcon: false,
            doubleHalo: true,
            label: isMaster ? 'Maestria de Varinha' : 'Aura de Varinha',
        };
    }

    return {
        skillId: resolvedSkill,
        tier,
        skillLevel: resolvedLevel,
        toolTier: resolvedToolTier,
        isMaster,
        ...spec,
        color: profile.color,
        accent: profile.accent,
        spell: profile.spell,
        toolIcon: profile.toolIcon,
        profile: { ...profile },
        fallbackStep: 2,
        equipPropReady: { ...EQUIP_PROP_READY },
        crystalAllowed: false,
    };
}

module.exports = {
    CHAIN_RITUAL_PROFILES,
    EQUIP_PROP_READY,
    resolveRitualSpec,
};
