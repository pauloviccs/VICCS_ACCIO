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
    const shieldMax = Math.max(0, Number(vitalsConfig.shieldMax ?? 40));
    const initialShield = vitalsConfig.shieldEnabled !== false ? shieldMax : 0;
    return {
        characterId: Number(characterId),
        hunger: hungerMax,
        hungerMax,
        thirst: thirstMax,
        thirstMax,
        mana: manaMax,
        manaMax,
        shield: initialShield,
        shieldMax,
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
    const maxShield = Math.max(0, Number(vitalsConfig.shieldMax ?? defaults.shieldMax ?? 40));
    return {
        characterId: Number(characterId),
        hunger: clampStat(row.hunger ?? defaults.hunger, 0, defaults.hungerMax),
        hungerMax: defaults.hungerMax,
        thirst: clampStat(row.thirst ?? defaults.thirst, 0, defaults.thirstMax),
        thirstMax: defaults.thirstMax,
        mana: clampStat(row.mana ?? maxMana, 0, maxMana),
        manaMax: maxMana,
        shield: maxShield > 0 ? clampStat(row.shield ?? 0, 0, maxShield) : 0,
        shieldMax: maxShield,
        updatedAt: row.updated_at ? new Date(row.updated_at).getTime() || Date.now() : Date.now(),
    };
}

/**
 * Calcula multiplicador de regeneração de mana conforme nível de fome e sede.
 */
function computeManaRegenMultiplier(state, vitalsConfig = {}) {
    if (!state || vitalsConfig.manaRegenPenaltyEnabled !== true) return 1;
    const hungerMax = Math.max(10, Number(vitalsConfig.hungerMax ?? state.hungerMax) || 100);
    const thirstMax = Math.max(10, Number(vitalsConfig.thirstMax ?? state.thirstMax) || 100);
    const hungerPct = Math.max(0, Math.min(100, (Number(state.hunger || 0) / hungerMax) * 100));
    const thirstPct = Math.max(0, Math.min(100, (Number(state.thirst || 0) / thirstMax) * 100));

    const threshold = Math.max(5, Math.min(100, Number(vitalsConfig.manaRegenPenaltyThreshold ?? 80)));
    const minMult = Math.max(0.05, Math.min(1, Number(vitalsConfig.manaRegenMinMultiplier ?? 0.15)));
    const effectiveSatiety = (Math.min(hungerPct, thirstPct) * 0.7) + (((hungerPct + thirstPct) / 2) * 0.3);
    if (effectiveSatiety >= threshold) return 1;

    const ratio = Math.max(0, Math.min(1, effectiveSatiety / threshold));
    return Math.round((minMult + ((1 - minMult) * ratio)) * 100) / 100;
}

/**
 * Calcula perda de vida periódica quando fome ou sede chegam a zero.
 */
function computeStarvationHealthDelta(state, vitalsConfig = {}) {
    if (!state || vitalsConfig.starvationEnabled === false) {
        return { damage: 0, starving: false, dehydrated: false };
    }
    const starving = Number(state.hunger) <= 0;
    const dehydrated = Number(state.thirst) <= 0;
    let damage = 0;
    if (starving) damage += Math.max(0, Number(vitalsConfig.starvationDamagePerTick ?? 5));
    if (dehydrated) damage += Math.max(0, Number(vitalsConfig.dehydrationDamagePerTick ?? 6));
    return {
        damage: Math.round(damage * 100) / 100,
        starving,
        dehydrated,
    };
}

/**
 * Resolve snapshot de vida no contrato real do ArcaneMPServer 1.19.3:
 * Player não expõe player.health nem player.getHealth(); a leitura autoritativa
 * vem de Pvp.getVitals(player.id) (ou hmp-pvp.vitals(player.id)).
 */
function resolvePlayerHealthSnapshot(player, { pvpVitals = null, nativeVitals = null } = {}) {
    const pickVitals = (raw, source) => {
        if (!raw || typeof raw !== 'object') return null;
        const hp = Number(raw.hp);
        if (!Number.isFinite(hp)) return null;
        const rawMax = Number(raw.max);
        const playerMax = Number(player?.maxHealth);
        const max = (Number.isFinite(rawMax) && rawMax > 0)
            ? rawMax
            : ((Number.isFinite(playerMax) && playerMax > 0) ? playerMax : 200);
        const ageMs = Number.isFinite(Number(raw.ageMs)) ? Math.max(0, Number(raw.ageMs)) : null;
        return {
            hp: Math.max(0, Math.round(hp * 100) / 100),
            max: Math.max(1, Math.round(max * 100) / 100),
            ageMs,
            source,
        };
    };

    const fromHmp = pickVitals(pvpVitals, 'pvp_vitals');
    if (fromHmp) return fromHmp;

    const fromNative = pickVitals(nativeVitals, 'native_vitals');
    if (fromNative) return fromNative;

    try {
        const legacyHp = Number(player?.health ?? player?.getHealth?.());
        if (Number.isFinite(legacyHp)) {
            const playerMax = Number(player?.maxHealth);
            const max = (Number.isFinite(playerMax) && playerMax > 0) ? playerMax : 200;
            return {
                hp: Math.max(0, Math.round(legacyHp * 100) / 100),
                max: Math.max(1, Math.round(max * 100) / 100),
                ageMs: 0,
                source: 'legacy_player',
            };
        }
    } catch (_) { }
    return null;
}

/**
 * Verifica proteção contra dano no contrato real do ArcaneMPServer 1.19.3:
 * Player expõe o método isInvulnerable(), não a propriedade invulnerable.
 */
function isPlayerInvulnerableState(player, adminGodActive = false) {
    if (!player) return false;
    if (adminGodActive === true) return true;
    try {
        if (typeof player.isInvulnerable === 'function') {
            return player.isInvulnerable() === true;
        }
        return player.invulnerable === true;
    } catch (_) {
        return false;
    }
}

/**
 * Evita repetir o mesmo passo de dano quando Pvp.getVitals ainda não recebeu
 * o relatório atualizado após player.setHealth(nextHp), mantendo liveness com TTL.
 */
function resolveEffectiveStarvationHp(hpSnap, prevSet = null, now = Date.now(), staleWindowMs = 30000) {
    if (!hpSnap || !Number.isFinite(Number(hpSnap.hp))) return null;
    const currentHp = Math.max(0, Number(hpSnap.hp));
    if (
        prevSet
        && Number.isFinite(Number(prevSet.hp))
        && Number.isFinite(Number(prevSet.at))
        && (hpSnap.source === 'pvp_vitals' || hpSnap.source === 'native_vitals')
        && hpSnap.ageMs !== null
    ) {
        const reportedAt = now - Math.max(0, Number(hpSnap.ageMs));
        if (reportedAt < prevSet.at && (now - prevSet.at) < staleWindowMs) {
            return Math.min(currentHp, Math.max(0, Number(prevSet.hp)));
        }
    }
    return currentHp;
}

/**
 * Avalia o estado de fome/sede zeradas com período de graça e aviso prévio
 * antes do primeiro tick de dano real na vida.
 */
function evaluateStarvationStep(state, tracker = null, vitalsConfig = {}, now = Date.now()) {
    const { damage, starving, dehydrated } = computeStarvationHealthDelta(state, vitalsConfig);
    if (!starving && !dehydrated) {
        return {
            active: false,
            phase: null,
            damage: 0,
            shouldDamage: false,
            shouldNotify: false,
            starving: false,
            dehydrated: false,
            graceRemainingMs: 0,
            causes: [],
            nextTracker: null,
        };
    }

    const graceMs = Math.max(0, Number(vitalsConfig.starvationGraceMs ?? 16000));
    const notifyCooldownMs = Math.max(5000, Number(vitalsConfig.starvationNotifyCooldownMs ?? 24000));
    const causes = [];
    if (starving) causes.push('fome zerada');
    if (dehydrated) causes.push('sede zerada');
    const axesKey = `${starving ? 'h' : ''}${dehydrated ? 't' : ''}`;

    const nextTracker = (tracker && Number.isFinite(Number(tracker.startedAt)))
        ? {
            startedAt: Number(tracker.startedAt),
            graceNotified: Boolean(tracker.graceNotified),
            lastAxesKey: String(tracker.lastAxesKey || ''),
            damageStarted: Boolean(tracker.damageStarted),
            lastAlertAt: Number(tracker.lastAlertAt || 0),
        }
        : {
            startedAt: now,
            graceNotified: false,
            lastAxesKey: '',
            damageStarted: false,
            lastAlertAt: 0,
        };

    const elapsedMs = Math.max(0, now - nextTracker.startedAt);
    if (elapsedMs < graceMs) {
        const shouldNotify = !nextTracker.graceNotified || nextTracker.lastAxesKey !== axesKey;
        if (shouldNotify) {
            nextTracker.graceNotified = true;
            nextTracker.lastAxesKey = axesKey;
            nextTracker.lastAlertAt = now;
        }
        return {
            active: true,
            phase: 'grace',
            damage: 0,
            shouldDamage: false,
            shouldNotify,
            starving,
            dehydrated,
            graceRemainingMs: Math.max(0, graceMs - elapsedMs),
            causes,
            nextTracker,
        };
    }

    const shouldNotify = !nextTracker.damageStarted
        || nextTracker.lastAxesKey !== axesKey
        || (now - nextTracker.lastAlertAt) >= notifyCooldownMs;
    if (shouldNotify) {
        nextTracker.damageStarted = true;
        nextTracker.lastAxesKey = axesKey;
        nextTracker.lastAlertAt = now;
    }
    return {
        active: true,
        phase: 'damage',
        damage,
        shouldDamage: damage > 0,
        shouldNotify,
        starving,
        dehydrated,
        graceRemainingMs: 0,
        causes,
        nextTracker,
    };
}

/**
 * Absorve dano recebido usando o Escudo Mágico ("sobrevida") antes da vida real.
 */
function absorbDamageWithShield(state, damageAmount = 0) {
    if (!state) return { ok: false, state: null, absorbed: 0, remaining: Math.max(0, Number(damageAmount) || 0), shieldRemaining: 0 };
    const incoming = Math.max(0, Number(damageAmount) || 0);
    const curShield = Math.max(0, Number(state.shield) || 0);
    if (incoming <= 0 || curShield <= 0) {
        return { ok: true, state, absorbed: 0, remaining: incoming, shieldRemaining: curShield };
    }
    const absorbed = Math.round(Math.min(curShield, incoming) * 100) / 100;
    const remaining = Math.max(0, Math.round((incoming - absorbed) * 100) / 100);
    const nextShield = clampStat(curShield - absorbed, 0, Math.max(curShield, Number(state.shieldMax) || 40));
    return {
        ok: true,
        absorbed,
        remaining,
        shieldRemaining: nextShield,
        state: {
            ...state,
            shield: nextShield,
            updatedAt: Date.now(),
        },
    };
}

/**
 * Aplica decaimento periódico de fome/sede e regeneração de mana.
 */
function applyNeedsTick(state, vitalsConfig = {}, { decayNeeds = true, regenMana = true, zoneManaMultiplier = 1 } = {}) {
    if (!state) return null;
    const hungerMax = Math.max(10, Number(vitalsConfig.hungerMax ?? state.hungerMax) || 100);
    const thirstMax = Math.max(10, Number(vitalsConfig.thirstMax ?? state.thirstMax) || 100);
    const manaMax = Math.max(10, Number(state.manaMax ?? vitalsConfig.manaMax) || 100);
    const shieldMax = Math.max(0, Number(vitalsConfig.shieldMax ?? state.shieldMax ?? 40));

    const hungerDrop = decayNeeds ? Math.max(0, Number(vitalsConfig.hungerDecayPerTick) || 0) : 0;
    const thirstDrop = decayNeeds ? Math.max(0, Number(vitalsConfig.thirstDecayPerTick) || 0) : 0;
    const nextHunger = clampStat(state.hunger - hungerDrop, 0, hungerMax);
    const nextThirst = clampStat(state.thirst - thirstDrop, 0, thirstMax);

    const needsMultiplier = computeManaRegenMultiplier({ hunger: nextHunger, thirst: nextThirst, hungerMax, thirstMax }, vitalsConfig);
    const zoneMult = Math.max(0.1, Number(zoneManaMultiplier) || 1);
    const baseManaGain = regenMana ? Math.max(0, Number(vitalsConfig.manaRegenPerTick) || 0) : 0;
    const manaGain = baseManaGain * needsMultiplier * zoneMult;

    let nextShield = clampStat(state.shield ?? 0, 0, shieldMax);
    if (vitalsConfig.shieldEnabled !== false && shieldMax > 0) {
        const hPct = (nextHunger / hungerMax) * 100;
        const tPct = (nextThirst / thirstMax) * 100;
        const fullH = Number(vitalsConfig.shieldFullThresholdHunger ?? 98);
        const fullT = Number(vitalsConfig.shieldFullThresholdThirst ?? 98);
        const sustainH = Number(vitalsConfig.shieldSustainThresholdHunger ?? 75);
        const sustainT = Number(vitalsConfig.shieldSustainThresholdThirst ?? 75);

        if (hPct >= fullH && tPct >= fullT) {
            if (regenMana || decayNeeds) {
                const shieldGain = Math.max(0, Number(vitalsConfig.shieldGainPerTick ?? 4));
                nextShield = clampStat(nextShield + shieldGain, 0, shieldMax);
            }
        } else if (decayNeeds && (hPct < sustainH || tPct < sustainT) && nextShield > 0) {
            const shieldDecay = Math.max(0, Number(vitalsConfig.shieldDecayPerTick ?? 2));
            nextShield = clampStat(nextShield - shieldDecay, 0, shieldMax);
        }
    } else {
        nextShield = 0;
    }

    return {
        ...state,
        hungerMax,
        thirstMax,
        manaMax,
        shieldMax,
        hunger: nextHunger,
        thirst: nextThirst,
        mana: clampStat(state.mana + manaGain, 0, manaMax),
        shield: nextShield,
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
        return {
            hungerCritical: false,
            thirstCritical: false,
            manaLow: false,
            manaRegenDebuff: false,
            starving: false,
            dehydrated: false,
            shieldActive: false,
        };
    }
    const criticalHunger = Number(vitalsConfig.criticalHungerThreshold ?? 20);
    const criticalThirst = Number(vitalsConfig.criticalThirstThreshold ?? 20);
    const lowMana = Number(vitalsConfig.lowManaThreshold ?? 15);
    const manaMult = computeManaRegenMultiplier(state, vitalsConfig);
    return {
        hungerCritical: Number(state.hunger) <= criticalHunger,
        thirstCritical: Number(state.thirst) <= criticalThirst,
        manaLow: Number(state.mana) <= lowMana,
        manaRegenDebuff: manaMult < 0.99,
        starving: Number(state.hunger) <= 0,
        dehydrated: Number(state.thirst) <= 0,
        shieldActive: Number(state.shield || 0) > 0,
    };
}

/**
 * Tenta consumir mana no servidor antes ou durante uma conjuração.
 */
function tryConsumeMana(state, cost = 0) {
    if (!state) return { ok: false, reason: 'Estado mágico indisponível.' };
    const cleanCost = Math.max(0, Number(cost) || 0);
    if (cleanCost <= 0) {
        return { ok: true, state, spent: 0, remaining: Number(state.mana), depleted: Number(state.mana) <= 0.01 };
    }
    if (Number(state.mana) < cleanCost) {
        return {
            ok: false,
            reason: 'Mana insuficiente no momento.',
            needed: cleanCost,
            available: Number(state.mana),
            remaining: Number(state.mana),
            depleted: Number(state.mana) <= 0.01,
        };
    }
    const nextMana = clampStat(state.mana - cleanCost, 0, state.manaMax);
    return {
        ok: true,
        spent: cleanCost,
        remaining: nextMana,
        depleted: nextMana <= 0.01,
        state: {
            ...state,
            mana: nextMana,
            updatedAt: Date.now(),
        },
    };
}

/**
 * Drena mana continuamente (ex.: Lumos) até o limite disponível; sinaliza depleted quando zera.
 */
function tryDrainMana(state, amount = 0) {
    if (!state) return { ok: false, reason: 'Estado mágico indisponível.', spent: 0, remaining: 0, depleted: true };
    const cleanAmount = Math.max(0, Number(amount) || 0);
    const current = Number(state.mana) || 0;
    if (current <= 0.01) {
        return {
            ok: false,
            reason: 'Mana esgotada.',
            spent: 0,
            remaining: 0,
            depleted: true,
            state: { ...state, mana: 0, updatedAt: Date.now() },
        };
    }
    if (cleanAmount <= 0) {
        return { ok: true, state, spent: 0, remaining: current, depleted: false };
    }
    const spent = Math.min(current, cleanAmount);
    const nextMana = clampStat(current - spent, 0, state.manaMax);
    const depleted = nextMana <= 0.01;
    const finalMana = depleted ? 0 : nextMana;
    return {
        ok: !depleted || spent > 0,
        spent: Math.round(spent * 100) / 100,
        remaining: finalMana,
        depleted,
        state: {
            ...state,
            mana: finalMana,
            updatedAt: Date.now(),
        },
    };
}

/**
 * Reembolsa mana no servidor (ex.: fizzle ou falha de conjuração) sem ultrapassar manaMax.
 */
function tryRefundMana(state, amount = 0) {
    if (!state) return { ok: false, reason: 'Estado mágico indisponível.', refunded: 0, remaining: 0 };
    const cleanAmount = Math.max(0, Number(amount) || 0);
    const manaMax = Math.max(10, Number(state.manaMax) || 100);
    const prevMana = clampStat(state.mana ?? 0, 0, manaMax);
    if (cleanAmount <= 0) {
        return {
            ok: true,
            state,
            refunded: 0,
            previous: prevMana,
            remaining: prevMana,
        };
    }
    const nextMana = clampStat(prevMana + cleanAmount, 0, manaMax);
    const refunded = Math.round((nextMana - prevMana) * 100) / 100;
    return {
        ok: true,
        refunded,
        previous: prevMana,
        remaining: nextMana,
        state: {
            ...state,
            mana: nextMana,
            updatedAt: Date.now(),
        },
    };
}

function buildNeedsHudPayload(state, vitalsSnapshot = null, vitalsConfig = {}) {
    if (!state) return null;
    const warnings = evaluateNeedsWarnings(state, vitalsConfig);
    const shieldMax = Math.max(0, Number(vitalsConfig.shieldMax ?? state.shieldMax ?? 40));
    const shield = Math.round(Math.max(0, Number(state.shield || 0)) * 100) / 100;
    const manaRegenMultiplier = computeManaRegenMultiplier(state, vitalsConfig);
    return {
        hunger: Math.round(state.hunger),
        hungerMax: Math.round(state.hungerMax),
        thirst: Math.round(state.thirst),
        thirstMax: Math.round(state.thirstMax),
        mana: Math.round(state.mana),
        manaExact: Math.round(Number(state.mana) * 100) / 100,
        manaMax: Math.round(state.manaMax),
        manaRegenMultiplier,
        shield: Math.round(shield),
        shieldExact: shield,
        shieldMax: Math.round(shieldMax),
        shieldActive: shield > 0,
        health: vitalsSnapshot && Number.isFinite(Number(vitalsSnapshot.hp)) ? Number(vitalsSnapshot.hp) : null,
        maxHealth: vitalsSnapshot && Number.isFinite(Number(vitalsSnapshot.max)) ? Number(vitalsSnapshot.max) : null,
        warnings,
    };
}

module.exports = {
    clampStat,
    createDefaultNeedsState,
    normalizeNeedsRow,
    computeManaRegenMultiplier,
    computeStarvationHealthDelta,
    resolvePlayerHealthSnapshot,
    isPlayerInvulnerableState,
    resolveEffectiveStarvationHp,
    evaluateStarvationStep,
    absorbDamageWithShield,
    applyNeedsTick,
    applyConsumableEffects,
    evaluateNeedsWarnings,
    tryConsumeMana,
    tryDrainMana,
    tryRefundMana,
    buildNeedsHudPayload,
};

