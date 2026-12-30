// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spell PvP Gate Helper
// Arquivo: server/pvp-gate.js
// Descrição: Fecha bypass de PvP em feitiços custom consultando
//            `viccs-zones` (`pvpAllowed`) e `hmp-pvp.policy.evaluate`.
// ═══════════════════════════════════════════════════════════════

'use strict';

function readZoneRules(zonesApi, player) {
    if (!zonesApi || !player) return null;
    const pid = player.id;
    try {
        if (typeof zonesApi.getPlayerModifiers === 'function') {
            return zonesApi.getPlayerModifiers(pid) || null;
        }
        if (typeof zonesApi.buildEffectivePlayerRules === 'function') {
            return zonesApi.buildEffectivePlayerRules(pid) || null;
        }
    } catch (_) {}
    return null;
}

function canApplySpellDamage({
    attacker = null,
    victim = null,
    spellMeta = null,
    pvpApi = null,
    zonesApi = null,
    hitOverrides = null,
} = {}) {
    if (!victim || typeof victim !== 'object') {
        return { allowed: false, reason: 'invalid_victim', damageMultiplier: 0 };
    }
    if (!attacker || typeof attacker !== 'object') {
        return { allowed: false, reason: 'invalid_attacker', damageMultiplier: 0 };
    }

    const attackerId = Number(attacker.id ?? 0);
    const victimId = Number(victim.id ?? 0);
    if (attackerId > 0 && attackerId === victimId && spellMeta?.allowSelfDamage !== true) {
        return { allowed: false, reason: 'self_damage_blocked', damageMultiplier: 0 };
    }

    // 1. Regras de zona (segurança/santuário) têm prioridade
    const attackerRules = readZoneRules(zonesApi, attacker);
    const victimRules = readZoneRules(zonesApi, victim);
    if (attackerRules?.pvpAllowed === false) {
        return { allowed: false, reason: 'attacker_in_safe_zone', damageMultiplier: 0 };
    }
    if (victimRules?.pvpAllowed === false) {
        return { allowed: false, reason: 'victim_in_safe_zone', damageMultiplier: 0 };
    }

    // 2. Política global hmp-pvp
    const baseDamage = Math.max(0, Number(spellMeta?.damage ?? hitOverrides?.damage ?? 0) || 0);
    const baseMultiplier = spellMeta?.pvpDamageMultiplier !== undefined
        ? Math.max(0, Number(spellMeta.pvpDamageMultiplier) || 0)
        : 1;

    if (typeof pvpApi?.policy?.evaluate === 'function') {
        const hit = {
            casterId: attackerId,
            victimId,
            spellId: Number(spellMeta?.numericId ?? 0) || 0,
            spell: String(spellMeta?.id || spellMeta?.name || 'custom_spell'),
            damage: baseDamage,
            duration: Math.max(0, Number(spellMeta?.durationSeconds ?? 0) || 0),
            ...(hitOverrides && typeof hitOverrides === 'object' ? hitOverrides : {}),
        };

        let decision;
        try {
            decision = pvpApi.policy.evaluate(hit);
        } catch (_) {
            return { allowed: false, reason: 'pvp_policy_error', damageMultiplier: 0 };
        }

        if (decision === false) {
            return { allowed: false, reason: 'pvp_policy_denied', damageMultiplier: 0, rawDecision: decision };
        }
        if (typeof decision === 'number' && Number.isFinite(decision)) {
            if (decision <= 0) {
                return { allowed: false, reason: 'pvp_policy_zero_damage', damageMultiplier: 0, overrideDamage: 0, rawDecision: decision };
            }
            const mult = baseDamage > 0 ? decision / baseDamage : baseMultiplier;
            return {
                allowed: true,
                reason: 'pvp_policy_modified',
                damageMultiplier: mult,
                overrideDamage: decision,
                rawDecision: decision,
            };
        }
        if (decision && typeof decision === 'object') {
            if (decision.allow === false) {
                return { allowed: false, reason: 'pvp_policy_denied', damageMultiplier: 0, rawDecision: decision };
            }
            const overrideDmg = typeof decision.damage === 'number' && Number.isFinite(decision.damage)
                ? Math.max(0, decision.damage)
                : undefined;
            const mult = overrideDmg !== undefined && baseDamage > 0
                ? overrideDmg / baseDamage
                : baseMultiplier;
            return {
                allowed: true,
                reason: 'pvp_policy_allowed',
                damageMultiplier: mult,
                overrideDamage: overrideDmg,
                minHp: typeof decision.minHp === 'number' && Number.isFinite(decision.minHp) ? decision.minHp : undefined,
                duration: typeof decision.duration === 'number' && Number.isFinite(decision.duration) ? decision.duration : undefined,
                rawDecision: decision,
            };
        }
    }

    return {
        allowed: true,
        reason: 'allowed',
        damageMultiplier: baseMultiplier,
    };
}

module.exports = {
    canApplySpellDamage,
};
