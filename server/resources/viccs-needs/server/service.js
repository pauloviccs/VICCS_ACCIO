// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character Needs & Mana Pure Domain Logic
// Arquivo: server/service.js
// ═══════════════════════════════════════════════════════════════

'use strict';

/**
 * Limita um valor numérico entre min e max com 2 casas decimais.
 */
function clampStat(value, min = 0, max = 100) {
    const num = Number(value);
    if (!Number.isFinite(num)) return max;
    const clamped = Math.max(min, Math.min(max, num));
    return Math.round(clamped * 100) / 100;
}

/**
 * Cria estado inicial padrão de necessidades para personagem recém-criado/carregado.
 */
function createDefaultNeedsState(characterId, vitalsConfig = {}) {
    const hungerMax = Math.max(10, Number(vitalsConfig.hungerMax) || 100);
    const thirstMax = Math.max(10, Number(vitalsConfig.thirstMax) || 100);
    const manaMax = Math.max(10, Number(vitalsConfig.manaMax) || 100);
    return {
        characterId: Number(characterId),
        hunger: hungerMax,
        hungerMax,
        thirst: thirstMax,
        thirstMax,
        mana: manaMax,
        manaMax,
        updatedAt: Date.now(),
    };
}

/**
 * Normaliza linha vinda do banco de dados para o estado em memória.
 */
function normalizeNeedsRow(characterId, row = null, vitalsConfig = {}) {
    const defaults = createDefaultNeedsState(characterId, vitalsConfig);
    if (!row || typeof row !== 'object') return defaults;
    const maxMana = clampStat(row.max_mana ?? row.manaMax ?? defaults.manaMax, 10, 1000);
    return {
        characterId: Number(characterId),
        hunger: clampStat(row.hunger ?? defaults.hunger, 0, defaults.hungerMax),
        hungerMax: defaults.hungerMax,
        thirst: clampStat(row.thirst ?? defaults.thirst, 0, defaults.thirstMax),
        thirstMax: defaults.thirstMax,
        mana: clampStat(row.mana ?? maxMana, 0, maxMana),
        manaMax: maxMana,
        updatedAt: row.updated_at ? new Date(row.updated_at).getTime() || Date.now() : Date.now(),
    };
}

/**
 * Aplica decaimento periódico de fome/sede e regeneração de mana.
 */
function applyNeedsTick(state, vitalsConfig = {}, { decayNeeds = true, regenMana = true } = {}) {
    if (!state) return null;
    const hungerMax = Math.max(10, Number(vitalsConfig.hungerMax ?? state.hungerMax) || 100);
    const thirstMax = Math.max(10, Number(vitalsConfig.thirstMax ?? state.thirstMax) || 100);
    const manaMax = Math.max(10, Number(state.manaMax ?? vitalsConfig.manaMax) || 100);

    const hungerDrop = decayNeeds ? Math.max(0, Number(vitalsConfig.hungerDecayPerTick) || 0) : 0;
    const thirstDrop = decayNeeds ? Math.max(0, Number(vitalsConfig.thirstDecayPerTick) || 0) : 0;
    const manaGain = regenMana ? Math.max(0, Number(vitalsConfig.manaRegenPerTick) || 0) : 0;

    return {
        ...state,
        hungerMax,
        thirstMax,
        manaMax,
        hunger: clampStat(state.hunger - hungerDrop, 0, hungerMax),
        thirst: clampStat(state.thirst - thirstDrop, 0, thirstMax),
        mana: clampStat(state.mana + manaGain, 0, manaMax),
        updatedAt: Date.now(),
    };
}

/**
 * Aplica efeitos cruzados configuráveis de um alimento ou bebida sem ultrapassar limites.
 */
function applyConsumableEffects(state, itemDef = {}, vitalsConfig = {}) {
    if (!state || !itemDef || typeof itemDef !== 'object') {
        return { ok: false, reason: 'Item inválido para consumo.' };
    }

    const hungerMax = Math.max(10, Number(vitalsConfig.hungerMax ?? state.hungerMax) || 100);
    const thirstMax = Math.max(10, Number(vitalsConfig.thirstMax ?? state.thirstMax) || 100);
    const manaMax = Math.max(10, Number(state.manaMax ?? vitalsConfig.manaMax) || 100);

    const next = {
        ...state,
        hunger: clampStat(state.hunger + (Number(itemDef.hungerDelta) || 0), 0, hungerMax),
        thirst: clampStat(state.thirst + (Number(itemDef.thirstDelta) || 0), 0, thirstMax),
        mana: clampStat(state.mana + (Number(itemDef.manaDelta) || 0), 0, manaMax),
        updatedAt: Date.now(),
    };

    return {
        ok: true,
        state: next,
        deltas: {
            hunger: Math.round((next.hunger - state.hunger) * 100) / 100,
            thirst: Math.round((next.thirst - state.thirst) * 100) / 100,
            mana: Math.round((next.mana - state.mana) * 100) / 100,
        },
    };
}

/**
 * Avalia estados críticos de fome, sede e mana baixa para sinais discretos na HUD.
 */
function evaluateNeedsWarnings(state, vitalsConfig = {}) {
    if (!state) {
        return { hungerCritical: false, thirstCritical: false, manaLow: false };
    }
    const criticalHunger = Number(vitalsConfig.criticalHungerThreshold ?? 20);
    const criticalThirst = Number(vitalsConfig.criticalThirstThreshold ?? 20);
    const lowMana = Number(vitalsConfig.lowManaThreshold ?? 15);
    return {
        hungerCritical: Number(state.hunger) <= criticalHunger,
        thirstCritical: Number(state.thirst) <= criticalThirst,
        manaLow: Number(state.mana) <= lowMana,
    };
}

/**
 * Tenta consumir mana no servidor antes ou durante uma conjuração.
 */
function tryConsumeMana(state, cost = 0) {
    if (!state) return { ok: false, reason: 'Estado mágico indisponível.' };
    const cleanCost = Math.max(0, Number(cost) || 0);
    if (cleanCost <= 0) return { ok: true, state, spent: 0 };
    if (Number(state.mana) < cleanCost) {
        return {
            ok: false,
            reason: 'Mana insuficiente no momento.',
            needed: cleanCost,
            available: Number(state.mana),
        };
    }
    return {
        ok: true,
        spent: cleanCost,
        state: {
            ...state,
            mana: clampStat(state.mana - cleanCost, 0, state.manaMax),
            updatedAt: Date.now(),
        },
    };
}

function buildNeedsHudPayload(state, vitalsSnapshot = null, vitalsConfig = {}) {
    if (!state) return null;
    const warnings = evaluateNeedsWarnings(state, vitalsConfig);
    return {
        hunger: Math.round(state.hunger),
        hungerMax: Math.round(state.hungerMax),
        thirst: Math.round(state.thirst),
        thirstMax: Math.round(state.thirstMax),
        mana: Math.round(state.mana),
        manaMax: Math.round(state.manaMax),
        health: vitalsSnapshot && Number.isFinite(Number(vitalsSnapshot.hp)) ? Number(vitalsSnapshot.hp) : null,
        maxHealth: vitalsSnapshot && Number.isFinite(Number(vitalsSnapshot.max)) ? Number(vitalsSnapshot.max) : null,
        warnings,
    };
}

module.exports = {
    clampStat,
    createDefaultNeedsState,
    normalizeNeedsRow,
    applyNeedsTick,
    applyConsumableEffects,
    evaluateNeedsWarnings,
    tryConsumeMana,
    buildNeedsHudPayload,
};

