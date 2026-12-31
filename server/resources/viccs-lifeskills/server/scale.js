// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Escala e Cálculos Puros de Life Skills
// Arquivo: server/resources/viccs-lifeskills/server/scale.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills';

const SKILL_IDS = Object.freeze([
    'herbology',
    'potions',
    'mining',
    'blacksmithing',
    'woodcutting',
    'carpentry',
]);

const SKILL_META = Object.freeze({
    herbology: Object.freeze({
        id: 'herbology',
        label: 'Herbologia',
        chain: 'botanical',
        chainLabel: 'Botânica & Poções',
        type: 'gather',
        pairedSkill: 'potions',
        toolType: 'sickle',
        icon: `${ICON_BASE}/UI_T_HerbologyStationClassroom.png`,
        description: 'Colheita de ervas, fungos e reagentes botânicos em Hogwarts e arredores.',
    }),
    potions: Object.freeze({
        id: 'potions',
        label: 'Poções',
        chain: 'botanical',
        chainLabel: 'Botânica & Poções',
        type: 'craft',
        pairedSkill: 'herbology',
        toolType: 'cauldron',
        icon: `${ICON_BASE}/UI_T_Sanc_PotionStationMedium.png`,
        description: 'Preparo, destilação e fabricação de poções de cura, suporte e utilidade.',
    }),
    mining: Object.freeze({
        id: 'mining',
        label: 'Mineração',
        chain: 'metallurgy',
        chainLabel: 'Metalurgia',
        type: 'gather',
        pairedSkill: 'blacksmithing',
        toolType: 'pickaxe',
        icon: `${ICON_BASE}/UI_T_Moonstone.png`,
        description: 'Extração de minérios, pedra lunar e veios metálicos com picareta.',
    }),
    blacksmithing: Object.freeze({
        id: 'blacksmithing',
        label: 'Forja',
        chain: 'metallurgy',
        chainLabel: 'Metalurgia',
        type: 'craft',
        pairedSkill: 'mining',
        toolType: 'hammer',
        icon: `${ICON_BASE}/UI_T_RarefiedMoonStone.png`,
        description: 'Fundição de lingotes, fabricação e reparo de ferramentas metálicas.',
    }),
    woodcutting: Object.freeze({
        id: 'woodcutting',
        label: 'Corte de Madeira',
        chain: 'woodwork',
        chainLabel: 'Madeira & Mobiliário',
        type: 'gather',
        pairedSkill: 'carpentry',
        toolType: 'axe',
        icon: `${ICON_BASE}/UI_T_WoodResource.png`,
        description: 'Corte de troncos e extração de madeiras mágicas em nós mapeados.',
    }),
    carpentry: Object.freeze({
        id: 'carpentry',
        label: 'Marcenaria',
        chain: 'woodwork',
        chainLabel: 'Madeira & Mobiliário',
        type: 'craft',
        pairedSkill: 'woodcutting',
        toolType: 'saw',
        icon: `${ICON_BASE}/UI_T_Sanc_ChoppingStation.png`,
        description: 'Refino de tábuas e fabricação de componentes e mobiliário colocável.',
    }),
});

const QUALITIES = Object.freeze(['common', 'fine', 'superior', 'masterwork']);

const TOOL_TYPE_LABELS_PT = Object.freeze({
    axe: 'Machado',
    pickaxe: 'Picareta',
    sickle: 'Foice',
    cauldron: 'Caldeirão',
    hammer: 'Martelo',
    saw: 'Serra',
});

function formatSkillLabelPt(skillId) {
    const clean = String(skillId || '').trim().toLowerCase();
    if (!clean) return 'Ofício';
    return SKILL_META[clean]?.label || String(skillId).trim();
}

function formatToolLabelPt(spec) {
    const raw = String(spec || '').trim();
    if (!raw) return 'Ferramenta apropriada';
    const lower = raw.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(TOOL_TYPE_LABELS_PT, lower)) {
        return TOOL_TYPE_LABELS_PT[lower];
    }
    const match = lower.match(/^(?:ls_)?([a-z_]+?)(?:_t(\d+)|\*)?$/);
    if (match) {
        const baseType = match[1].replace(/_$/, '');
        if (Object.prototype.hasOwnProperty.call(TOOL_TYPE_LABELS_PT, baseType)) {
            const baseLabel = TOOL_TYPE_LABELS_PT[baseType];
            return match[2] ? `${baseLabel} (T${match[2]})` : baseLabel;
        }
    }
    for (const [toolKey, label] of Object.entries(TOOL_TYPE_LABELS_PT)) {
        if (lower.includes(toolKey)) {
            const tierMatch = lower.match(/_t(\d+)/);
            return tierMatch ? `${label} (T${tierMatch[1]})` : label;
        }
    }
    return raw;
}

/**
 * Calcula o custo de mana para iniciar uma coleta de ofício.
 * Respeita enable/disable, acréscimo por tier e desconto de talentos com clamp seguro.
 */
function computeGatherManaCost({
    skillId = '',
    tier = 1,
    config = {},
    talentModifiers = null,
} = {}) {
    const manaCfg = config?.mana;
    if (!manaCfg || manaCfg.enabled !== true) return 0;

    const cleanSkill = normalizeSkillId(skillId) || String(skillId || '').trim().toLowerCase();
    const baseTable = manaCfg.baseCostBySkill && typeof manaCfg.baseCostBySkill === 'object'
        ? manaCfg.baseCostBySkill
        : {};
    const rawBase = baseTable[cleanSkill];
    const base = Number.isFinite(Number(rawBase)) ? Math.max(0, Number(rawBase)) : 8;
    const rawStep = manaCfg.tierStepCost;
    const tierStep = Number.isFinite(Number(rawStep)) ? Math.max(0, Number(rawStep)) : 3;
    const tierNum = getTierNumber(tier);

    let cost = base + (Math.max(0, tierNum - 1) * tierStep);

    const allowTalentDiscount = manaCfg.talentDiscountEnabled !== false
        && config?.integration?.applyTalentModifiers !== false;
    if (allowTalentDiscount && talentModifiers && typeof talentModifiers === 'object') {
        const rawMult = Number(
            talentModifiers?.spells?.manaCostMult
            ?? talentModifiers?.flat?.['spells.manaCostMult'],
        );
        if (Number.isFinite(rawMult) && rawMult > 0) {
            const clampedMult = Math.max(0.55, Math.min(1.6, rawMult));
            cost *= clampedMult;
        }
    }

    return Math.max(1, Math.round(cost));
}

const DEFAULT_YEAR_CAPS = Object.freeze({
    1: 15,
    2: 22,
    3: 30,
    4: 38,
    5: 44,
    6: 50,
    7: 50,
});

const DEFAULT_PROFESSION_SKILL_MAP = Object.freeze({
    herbologist: 'herbology',
    potioneer: 'potions',
    healer: 'potions',
    wandmaker: 'carpentry',
    alchemist: 'potions',
    magizoologist: 'herbology',
});

function isValidSkillId(skillId) {
    return typeof skillId === 'string' && Object.prototype.hasOwnProperty.call(SKILL_META, skillId.trim().toLowerCase());
}

function normalizeSkillId(skillId) {
    const clean = String(skillId || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(SKILL_META, clean) ? clean : null;
}

function toFiniteNumber(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function toInt(value, fallback = 0) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) ? n : fallback;
}

/**
 * Curva suave de XP para níveis 1..50 (não replica a curva de 250 níveis).
 * Para nível >= maxLevel (50), retorna 0 pois a progressão migra para Aptitude.
 */
function xpRequiredForLevel(level, baseXp = 100) {
    const lv = Math.max(1, toInt(level, 1));
    if (lv >= 50) return 0;
    const base = Math.max(10, toFiniteNumber(baseXp, 100));
    return Math.round(base * Math.pow(lv, 1.35));
}

/**
 * Mapeia o nível de ofício para o tier correspondente (T1..T5):
 * 1..15 -> T1 | 16..24 -> T2 | 25..34 -> T3 | 35..44 -> T4 | 45..50 -> T5
 */
function getTierForLevel(level) {
    const lv = Math.max(1, toInt(level, 1));
    if (lv <= 15) return 'T1';
    if (lv <= 24) return 'T2';
    if (lv <= 34) return 'T3';
    if (lv <= 44) return 'T4';
    return 'T5';
}

function getTierNumber(tier) {
    if (typeof tier === 'number' && Number.isFinite(tier)) {
        return Math.max(1, Math.min(5, Math.trunc(tier)));
    }
    const match = String(tier || 'T1').trim().toUpperCase().match(/^T?([1-5])$/);
    return match ? Number(match[1]) : 1;
}

/**
 * Retorna o teto de nível permitido para o ano escolar informado (1..7).
 */
function getLevelCapForYear(academicYear, yearCaps = DEFAULT_YEAR_CAPS) {
    const rawYear = toInt(academicYear, 1);
    const year = Math.max(1, Math.min(7, rawYear));
    const table = yearCaps && typeof yearCaps === 'object' ? yearCaps : DEFAULT_YEAR_CAPS;
    const hit = table[String(year)] ?? table[year] ?? DEFAULT_YEAR_CAPS[year] ?? 15;
    return Math.max(1, Math.min(50, toInt(hit, DEFAULT_YEAR_CAPS[year] || 15)));
}

/**
 * Aplica XP de ofício respeitando:
 *  - teto por ano escolar (academicYear + yearCaps)
 *  - especialização de topo (níveis > specializationThresholdLevel exigem specialized === true)
 *  - progressão Aptitude após o nível máximo (50)
 */
function applyXp({
    level = 1,
    xp = 0,
    aptitudeLevel = 0,
    aptitudeXp = 0,
    amount = 0,
    academicYear = 1,
    specialized = false,
    config = {},
} = {}) {
    const scaleCfg = config?.scale || {};
    const maxLevel = Math.max(1, toInt(scaleCfg.maxLevel, 50));
    const specThreshold = Math.max(1, Math.min(maxLevel, toInt(scaleCfg.specializationThresholdLevel, 30)));
    const aptitudeXpPerLevel = Math.max(1, toInt(scaleCfg.aptitudeXpPerLevel, 1000));
    const enforceYearCaps = scaleCfg.enforceYearCaps !== false;
    const enforceSpecializations = scaleCfg.enforceSpecializations !== false;
    const baseXp = Math.max(10, toFiniteNumber(scaleCfg.baseXpPerLevel, 100));

    const yearCap = getLevelCapForYear(academicYear, config?.yearCaps || DEFAULT_YEAR_CAPS);
    const effectiveYearCap = enforceYearCaps ? Math.min(maxLevel, yearCap) : maxLevel;
    const specCap = (enforceSpecializations && !specialized) ? specThreshold : maxLevel;
    const effectiveCap = Math.max(1, Math.min(maxLevel, effectiveYearCap, specCap));

    const startLevel = Math.max(1, Math.min(maxLevel, toInt(level, 1)));
    let curLevel = startLevel;
    let curXp = Math.max(0, toInt(xp, 0));
    const startAptitudeLevel = Math.max(0, toInt(aptitudeLevel, 0));
    let curAptitudeLevel = startAptitudeLevel;
    let curAptitudeXp = Math.max(0, toInt(aptitudeXp, 0));

    const gain = Math.max(0, Math.round(toFiniteNumber(amount, 0)));
    let appliedXp = 0;
    let overflowToAptitude = 0;
    let capped = false;
    let cappedReason = null;

    if (curLevel >= maxLevel) {
        if (gain > 0) {
            curAptitudeXp += gain;
            overflowToAptitude = gain;
            appliedXp = gain;
            while (curAptitudeXp >= aptitudeXpPerLevel) {
                curAptitudeXp -= aptitudeXpPerLevel;
                curAptitudeLevel += 1;
            }
        }
        curXp = 0;
    } else if (curLevel >= effectiveCap) {
        // Já está no teto (ano escolar ou falta de especialização): não perde nem reduz nível existente.
        curXp = 0;
        capped = true;
        cappedReason = (enforceSpecializations && !specialized && effectiveYearCap > specThreshold)
            ? 'specialization_required'
            : 'year_cap';
    } else if (gain > 0) {
        curXp += gain;
        appliedXp = gain;

        while (curLevel < effectiveCap) {
            const needed = xpRequiredForLevel(curLevel, baseXp);
            if (needed <= 0 || curXp < needed) break;
            curXp -= needed;
            curLevel += 1;
        }

        if (curLevel >= maxLevel) {
            const leftover = curXp;
            curXp = 0;
            if (leftover > 0) {
                curAptitudeXp += leftover;
                overflowToAptitude = leftover;
                while (curAptitudeXp >= aptitudeXpPerLevel) {
                    curAptitudeXp -= aptitudeXpPerLevel;
                    curAptitudeLevel += 1;
                }
            }
        } else if (curLevel >= effectiveCap) {
            curXp = 0;
            capped = true;
            cappedReason = (enforceSpecializations && !specialized && effectiveYearCap > specThreshold)
                ? 'specialization_required'
                : 'year_cap';
        }
    }

    const levelsGained = Math.max(0, curLevel - startLevel);
    const aptitudeLevelsGained = Math.max(0, curAptitudeLevel - startAptitudeLevel);
    const nextLevelXp = curLevel >= maxLevel ? aptitudeXpPerLevel : xpRequiredForLevel(curLevel, baseXp);

    return {
        level: curLevel,
        xp: curXp,
        aptitudeLevel: curAptitudeLevel,
        aptitudeXp: curAptitudeXp,
        leveledUp: levelsGained > 0,
        levelsGained,
        aptitudeLevelsGained,
        aptitudeUp: aptitudeLevelsGained > 0,
        capped,
        cappedReason,
        effectiveCap,
        yearCap: effectiveYearCap,
        specCap,
        tier: getTierForLevel(curLevel),
        nextLevelXp,
        appliedXp,
        overflowToAptitude,
    };
}

/**
 * Calcula qualidade da fabricação/refino ('common' | 'fine' | 'superior' | 'masterwork')
 * retornando score numérico detalhado.
 */
function computeCraftQuality({
    skillLevel = 1,
    aptitudeLevel = 0,
    toolTier = 1,
    recipeTier = 1,
    stationTier = 1,
    rng = Math.random,
} = {}) {
    const lv = Math.max(1, toInt(skillLevel, 1));
    const apt = Math.max(0, toInt(aptitudeLevel, 0));
    const tTier = getTierNumber(toolTier);
    const rTier = getTierNumber(recipeTier);
    const sTier = getTierNumber(stationTier);

    const rawRoll = typeof rng === 'function' ? Number(rng()) : Math.random();
    const roll = Number.isFinite(rawRoll) ? Math.max(0, Math.min(1, rawRoll)) : 0.5;

    const skillScore = lv * 1.1;
    const aptitudeScore = Math.min(40, apt * 3.5);
    const tierAdvantage = ((tTier - rTier) * 10) + ((sTier - rTier) * 8);
    const luckScore = roll * 22;

    const score = Math.max(0, Math.min(100, Math.round((skillScore + aptitudeScore + tierAdvantage + luckScore) * 10) / 10));

    let quality = 'common';
    if (score >= 82) {
        quality = 'masterwork';
    } else if (score >= 60) {
        quality = 'superior';
    } else if (score >= 35) {
        quality = 'fine';
    }

    return {
        quality,
        score,
        roll: Math.round(roll * 1000) / 1000,
        breakdown: {
            skillScore: Math.round(skillScore * 10) / 10,
            aptitudeScore: Math.round(aptitudeScore * 10) / 10,
            tierAdvantage,
            luckScore: Math.round(luckScore * 10) / 10,
        },
    };
}

/**
 * Calcula o bônus passivo de profissão (lida de viccs-classes, sem duplicar estado).
 */
function getProfessionBonus(professionInput, skillId, config = {}) {
    const cleanSkill = normalizeSkillId(skillId);
    const rawProf = typeof professionInput === 'string'
        ? professionInput
        : (professionInput?.profession_id || professionInput?.professionId || professionInput?.id || '');
    const profId = String(rawProf || '').trim().toLowerCase();

    const map = config?.professionSkillMap && typeof config.professionSkillMap === 'object'
        ? config.professionSkillMap
        : DEFAULT_PROFESSION_SKILL_MAP;
    const bonuses = config?.professionBonuses && typeof config.professionBonuses === 'object'
        ? config.professionBonuses
        : {};

    const mappedSkill = profId ? normalizeSkillId(map[profId]) : null;
    const matched = Boolean(cleanSkill && mappedSkill && mappedSkill === cleanSkill);

    const xpBonusPct = matched ? Math.max(0, toFiniteNumber(bonuses.xpBonusPct, 15)) : 0;
    const yieldBonusPct = matched ? Math.max(0, toFiniteNumber(bonuses.yieldBonusPct, 10)) : 0;

    return {
        matched,
        professionId: profId || null,
        skillId: cleanSkill,
        mappedSkill,
        xpBonusPct,
        yieldBonusPct,
        xpMultiplier: 1 + (xpBonusPct / 100),
        yieldMultiplier: 1 + (yieldBonusPct / 100),
    };
}

module.exports = {
    SKILL_IDS,
    SKILL_META,
    TOOL_TYPE_LABELS_PT,
    QUALITIES,
    DEFAULT_YEAR_CAPS,
    DEFAULT_PROFESSION_SKILL_MAP,
    isValidSkillId,
    normalizeSkillId,
    formatSkillLabelPt,
    formatToolLabelPt,
    computeGatherManaCost,
    xpRequiredForLevel,
    getTierForLevel,
    getTierNumber,
    getLevelCapForYear,
    applyXp,
    computeCraftQuality,
    getProfessionBonus,
};
