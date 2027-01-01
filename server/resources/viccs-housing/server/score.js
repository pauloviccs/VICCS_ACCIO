// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Prestige Score & Ranking
// Arquivo: server/score.js
// REGRA ABSOLUTA: Score puramente de prestígio.
//                 ZERO integração ou envio para hmp-houses / Taça das Casas.
// ═══════════════════════════════════════════════════════════════

'use strict';

const RANKING_LABEL = 'Ranking de Prestígio · Sem Taça das Casas';

const HOUSE_ORDER = Object.freeze(['gryffindor', 'ravenclaw', 'slytherin', 'hufflepuff']);

const HOUSE_LABELS = Object.freeze({
    gryffindor: 'Grifinória',
    ravenclaw: 'Corvinal',
    slytherin: 'Sonserina',
    hufflepuff: 'Lufa-Lufa',
});

const ADVANTAGE_CAPS = Object.freeze({
    bed: Object.freeze({
        type: 'bed',
        label: 'Descanso Reparador',
        stat: 'bedManaRegenBonusPct',
        maxPct: 15,
        durationMinutes: 30,
        cooldownMinutes: 60,
    }),
    study: Object.freeze({
        type: 'study',
        label: 'Foco Acadêmico',
        stat: 'studyXpBonusPct',
        maxPct: 8,
        durationMinutes: 30,
        cooldownMinutes: 60,
    }),
    crafting: Object.freeze({
        type: 'crafting',
        label: 'Bancada Alquímica',
        stat: 'craftingSpeedBonusPct',
        maxPct: 10,
        durationMinutes: 30,
        cooldownMinutes: 60,
    }),
    storage: Object.freeze({
        type: 'storage',
        label: 'Baú Doméstico',
        stat: 'storageBonusSlots',
        maxSlots: 40,
        durationMinutes: 0,
        cooldownMinutes: 0,
    }),
    social: Object.freeze({
        type: 'social',
        label: 'Acolhimento Social',
        stat: 'socialNeedsDecayReductionPct',
        maxPct: 12,
        durationMinutes: 20,
        cooldownMinutes: 45,
    }),
});

const DEFAULT_SCORE_RULES = Object.freeze({
    maxFreeDuplicates: 2,
    rarityWeights: Object.freeze({
        common: 10,
        uncommon: 24,
        rare: 48,
        collectible: 75,
        cosmetic: 30,
        epic: 90,
        legendary: 150,
    }),
    setBonusPerExtraPiece: 40,
    setBonusCompleteAt: 3,
    setBonusCompleteBonus: 95,
    harmonyTargetCategories: 5,
    harmonyMaxPts: 360,
    functionalPointsPerType: 120,
    rarityPctTarget: 600,
    setBonusPctTarget: 300,
    functionalPctTarget: 480,
});

function resolveCatalogEntry(catalog, propId) {
    if (!catalog || !propId) return null;
    if (typeof catalog.getById === 'function') return catalog.getById(propId) || null;
    if (typeof catalog.get === 'function') return catalog.get(propId) || null;
    if (catalog instanceof Map) return catalog.get(propId) || null;
    if (Array.isArray(catalog)) return catalog.find((e) => (e?.id || e?.propId) === propId) || null;
    if (catalog.byId && typeof catalog.byId === 'object') return catalog.byId[propId] || null;
    return catalog[propId] || null;
}

function clampPct(value) {
    const n = Math.round(Number(value) || 0);
    return Math.max(0, Math.min(100, n));
}

function duplicateMultiplier(occurrenceIndex, maxFreeDuplicates) {
    // occurrenceIndex é 1-based (1 = primeira cópia, 2 = segunda, 3+ = spam progressivo)
    if (occurrenceIndex <= maxFreeDuplicates) return 1.0;
    const excess = occurrenceIndex - maxFreeDuplicates;
    if (excess === 1) return 0.55;
    if (excess === 2) return 0.30;
    if (excess === 3) return 0.15;
    return 0.05;
}

function normalizeFuncType(entry) {
    if (entry?.origin === 'cosmetic' || Number(entry?.priceCrystals || 0) > 0) return null;
    const raw = String(entry?.functionalTag ?? entry?.functionalType ?? entry?.functionType ?? entry?.funcType ?? '').trim().toLowerCase();
    if (!raw) return null;
    return ADVANTAGE_CAPS[raw] ? raw : null;
}

function computeHouseScore(layoutItems = [], catalog = null, rules = {}) {
    const cfg = {
        ...DEFAULT_SCORE_RULES,
        ...rules,
        rarityWeights: { ...DEFAULT_SCORE_RULES.rarityWeights, ...(rules?.rarityWeights || {}) },
    };

    const items = Array.isArray(layoutItems) ? layoutItems : [];
    const propCounts = new Map();
    const setCounts = new Map();
    const categories = new Set();
    const functionalTypes = new Set();

    let rarityPts = 0;
    let spamPenaltyWeight = 0;
    let duplicateExcessCount = 0;

    for (const item of items) {
        const propId = String(item?.propId || item?.prop_id || '').trim();
        if (!propId) continue;

        const nextCount = (propCounts.get(propId) || 0) + 1;
        propCounts.set(propId, nextCount);

        const mult = duplicateMultiplier(nextCount, cfg.maxFreeDuplicates);
        if (nextCount > cfg.maxFreeDuplicates) {
            duplicateExcessCount += 1;
            spamPenaltyWeight += (1 - mult);
        }

        const entry = resolveCatalogEntry(catalog, propId);
        const rarityKey = String(entry?.rarity || 'common').trim().toLowerCase();
        const baseWeight = Number(entry?.score ?? entry?.scorePoints ?? cfg.rarityWeights[rarityKey] ?? cfg.rarityWeights.common);
        rarityPts += baseWeight * mult;

        const setKey = String(entry?.setId || entry?.set || '').trim().toLowerCase();
        if (setKey && nextCount <= cfg.maxFreeDuplicates) {
            setCounts.set(setKey, (setCounts.get(setKey) || 0) + 1);
        }

        const category = String(entry?.category || '').trim().toLowerCase();
        if (category) categories.add(category);

        const funcType = normalizeFuncType(entry);
        if (funcType) functionalTypes.add(funcType);
    }

    // Bônus de conjuntos (somente peças não-spam)
    let setBonusPts = 0;
    for (const count of setCounts.values()) {
        if (count >= 2) {
            setBonusPts += (count - 1) * cfg.setBonusPerExtraPiece;
        }
        if (count >= cfg.setBonusCompleteAt) {
            setBonusPts += cfg.setBonusCompleteBonus;
        }
    }

    // Harmonia baseada em variedade de categorias + baixa repetição
    const varietyRatio = Math.min(1, categories.size / Math.max(1, cfg.harmonyTargetCategories));
    const uniqueRatio = items.length > 0 ? Math.min(1, propCounts.size / items.length) : 0;
    const harmonyPts = Math.round(cfg.harmonyMaxPts * (varietyRatio * 0.65 + uniqueRatio * 0.35));

    // Funcionalidade com teto de 1 buff por função (sem empilhamento infinito)
    const activeBuffs = [...functionalTypes].map((funcType) => {
        const cap = ADVANTAGE_CAPS[funcType];
        return {
            type: cap.type,
            label: cap.label,
            stat: cap.stat,
            value: cap.maxPct ?? cap.maxSlots ?? 0,
            maxCap: cap.maxPct ?? cap.maxSlots ?? 0,
            durationMinutes: cap.durationMinutes || 0,
            cooldownMinutes: cap.cooldownMinutes || 0,
            capped: true,
        };
    });
    const functionalPts = functionalTypes.size * cfg.functionalPointsPerType;

    // Anti-spam: 100% quando não há excesso de duplicatas (>2 do mesmo propId)
    const antiSpamPenaltyRatio = items.length > 0
        ? Math.min(0.65, spamPenaltyWeight / Math.max(2, items.length))
        : 0;
    const antiSpamPct = clampPct((1 - antiSpamPenaltyRatio) * 100);
    const antiSpamVerified = antiSpamPct >= 80;
    const finalMultiplier = 1 - (antiSpamPenaltyRatio * 0.6);

    const total = Math.max(0, Math.round((rarityPts + setBonusPts + harmonyPts + functionalPts) * finalMultiplier));

    return {
        total,
        houseCupSent: false,
        breakdown: {
            rarity: clampPct((rarityPts / Math.max(1, cfg.rarityPctTarget)) * 100),
            setBonus: clampPct((setBonusPts / Math.max(1, cfg.setBonusPctTarget)) * 100),
            harmony: clampPct((harmonyPts / Math.max(1, cfg.harmonyMaxPts)) * 100),
            functional: clampPct((functionalPts / Math.max(1, cfg.functionalPctTarget)) * 100),
            antiSpamPct,
            antiSpamVerified,
            raw: {
                rarityPts: Math.round(rarityPts),
                setBonusPts: Math.round(setBonusPts),
                harmonyPts,
                functionalPts,
                duplicateExcessCount,
                totalItems: items.length,
                uniqueProps: propCounts.size,
            },
        },
        activeBuffs,
    };
}

function computeHouseRanking(houses = []) {
    const totals = new Map();
    for (const h of HOUSE_ORDER) {
        totals.set(h, { house: h, label: HOUSE_LABELS[h], points: 0, houseCount: 0 });
    }

    for (const row of Array.isArray(houses) ? houses : []) {
        const key = String(row?.ownerHouse ?? row?.owner_house ?? '').trim().toLowerCase();
        if (!totals.has(key)) continue;
        const bucket = totals.get(key);
        const pts = Math.max(0, Math.round(Number(row?.scoreTotal ?? row?.score_total ?? 0)));
        bucket.points += pts;
        bucket.houseCount += 1;
    }

    const sorted = [...totals.values()].sort((a, b) => (b.points - a.points) || a.house.localeCompare(b.house));
    const maxPoints = Math.max(1, ...sorted.map((x) => x.points));

    return {
        label: RANKING_LABEL,
        sendsToHouseCup: false,
        houses: sorted.map((item) => ({
            ...item,
            averagePoints: item.houseCount > 0 ? Math.round(item.points / item.houseCount) : 0,
            sharePct: item.points > 0 ? clampPct((item.points / maxPoints) * 100) : 0,
        })),
    };
}

module.exports = {
    RANKING_LABEL,
    HOUSE_ORDER,
    HOUSE_LABELS,
    ADVANTAGE_CAPS,
    DEFAULT_SCORE_RULES,
    computeHouseScore,
    computeHouseRanking,
};
