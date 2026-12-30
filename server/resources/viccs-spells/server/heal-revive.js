// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Heal & Field Revive Helper
// Arquivo: server/heal-revive.js
// Descrição: Permite que Episkey / poções / tratamentos reanimem
//            aliados desmaiados via `downedService.reviveByHelper`.
// ═══════════════════════════════════════════════════════════════

'use strict';

const REVIVE_SPELL_IDS = Object.freeze(new Set([
    'episkey',
    'rennervate',
    'vulnerasanentur',
]));

function isReviveSpell(spellId, spellMeta = null) {
    if (spellMeta?.canRevive === true) return true;
    const clean = String(spellId || spellMeta?.id || spellMeta?.name || '').trim().toLowerCase();
    return REVIVE_SPELL_IDS.has(clean);
}

function computeDistanceMeters(a, b) {
    if (!a || !b) return null;
    const dx = Number(a.x) - Number(b.x);
    const dy = Number(a.y) - Number(b.y);
    const dz = Number(a.z) - Number(b.z);
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz)) return null;
    // Coordenadas de Hogwarts Legacy estão em centímetros (Unreal units)
    return Math.sqrt(dx * dx + dy * dy + dz * dz) / 100;
}

function readPos(player) {
    if (!player || typeof player !== 'object') return null;
    try {
        return typeof player.getPosition === 'function' ? player.getPosition() : (player.position || player.pos || null);
    } catch (_) {
        return null;
    }
}

async function tryReviveDownedTarget({
    targetPlayer,
    helperPlayer = null,
    method = 'episkey',
    spellMeta = null,
    downedService = null,
    healthAmount = 35,
    rangeMeters = 10,
    requireRange = false,
} = {}) {
    if (!downedService || typeof downedService.reviveByHelper !== 'function') {
        return { handled: false, revived: false, reason: 'downed_service_unavailable' };
    }
    if (!targetPlayer || typeof targetPlayer !== 'object') {
        return { handled: false, revived: false, reason: 'invalid_target' };
    }

    const isDowned = typeof downedService.isDowned === 'function'
        ? downedService.isDowned(targetPlayer)
        : false;
    if (!isDowned) {
        return { handled: false, revived: false, reason: 'target_not_downed' };
    }

    if (requireRange && helperPlayer && helperPlayer !== targetPlayer) {
        const dist = computeDistanceMeters(readPos(helperPlayer), readPos(targetPlayer));
        if (dist !== null && dist > Number(rangeMeters || 10)) {
            return { handled: true, revived: false, reason: 'out_of_range', distanceMeters: dist };
        }
    }

    const finalHealth = Math.max(
        1,
        Number(healthAmount ?? spellMeta?.reviveHealth ?? spellMeta?.healAmount ?? 35) || 35,
    );
    const res = await Promise.resolve(downedService.reviveByHelper(targetPlayer, helperPlayer, method, {
        health: finalHealth,
    }));

    return {
        handled: true,
        revived: Boolean(res?.ok),
        reason: res?.ok ? 'revived' : String(res?.reason || 'revive_failed'),
        result: res,
    };
}

module.exports = {
    REVIVE_SPELL_IDS,
    isReviveSpell,
    tryReviveDownedTarget,
    computeDistanceMeters,
};
