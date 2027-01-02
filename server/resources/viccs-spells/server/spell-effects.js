// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Authoritative Spell Effects & Debuff Engine
// Arquivo: server/spell-effects.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const NATIVE_SERVER_EFFECT_SPELLS = Object.freeze(new Set([
    'AvadaKedavra',
    'Crucio',
    'Imperius',
    'Descendo',
    'Depulso',
    'ArrestoMomentum',
    'Transformation',
]));

const NATIVE_SERVER_EFFECT_SPELLS_LOWER = Object.freeze(
    new Set([...NATIVE_SERVER_EFFECT_SPELLS].map((s) => s.toLowerCase())),
);

const DEBUFF_CATALOG = Object.freeze({
    torture_curse: Object.freeze({
        label: 'Dor Atroz',
        theme: 'crimson',
        defaultDurationMs: 4000,
    }),
    control_curse: Object.freeze({
        label: 'Sob Imperius',
        theme: 'violet-gold',
        defaultDurationMs: 5000,
    }),
    bind_root: Object.freeze({
        label: 'Amarrado',
        theme: 'slate',
        defaultDurationMs: 3500,
    }),
    cursed_flame: Object.freeze({
        label: 'Chamas Malditas',
        theme: 'ember',
        defaultDurationMs: 4000,
    }),
    projectile_strike: Object.freeze({
        label: 'Impacto Arcano',
        theme: 'ember',
        defaultDurationMs: 1500,
    }),
    memory_wipe: Object.freeze({
        label: 'Memória Apagada',
        theme: 'silver-ice',
        defaultDurationMs: 4500,
    }),
    petrified: Object.freeze({
        label: 'Petrificado',
        theme: 'slate',
        defaultDurationMs: 3500,
    }),
    silence: Object.freeze({
        label: 'Silenciado',
        theme: 'slate',
        defaultDurationMs: 4500,
    }),
    shrink: Object.freeze({
        label: 'Encolhido',
        theme: 'silver-ice',
        defaultDurationMs: 6000,
    }),
    enlarge: Object.freeze({
        label: 'Aumentado',
        theme: 'violet-gold',
        defaultDurationMs: 6000,
    }),
    transform: Object.freeze({
        label: 'Transfigurado',
        theme: 'violet-gold',
        defaultDurationMs: 4000,
    }),
    slam_force: Object.freeze({
        label: 'Derrubado',
        theme: 'ember',
        defaultDurationMs: 1200,
    }),
    water_jet: Object.freeze({
        label: 'Encharcado',
        theme: 'silver-ice',
        defaultDurationMs: 2500,
    }),
    confuse: Object.freeze({
        label: 'Confuso',
        theme: 'violet-gold',
        defaultDurationMs: 4000,
    }),
    push_force: Object.freeze({
        label: 'Repelido',
        theme: 'silver-ice',
        defaultDurationMs: 1500,
    }),
    slow_freeze: Object.freeze({
        label: 'Desacelerado',
        theme: 'silver-ice',
        defaultDurationMs: 4500,
    }),
});

function isNativeServerEffectSpell(spellId) {
    const clean = String(spellId || '').trim().toLowerCase();
    return Boolean(clean && NATIVE_SERVER_EFFECT_SPELLS_LOWER.has(clean));
}

function defaultIconForSpell(spellId) {
    const key = String(spellId || '').trim().toLowerCase();
    const slug = key === 'arrestomomentum' ? 'arresto_momentum' : key;
    return `fw://resources/viccs-ui/ui/assets/hl/spells/${slug}.png`;
}

function computeSpellDamage({ gate, meta }) {
    if (!gate || !gate.allowed) return 0;
    // BUG A fix: nunca multiplicar por meta.pvpDamageMultiplier duas vezes
    // e nunca remultiplicar gate.overrideDamage.
    if (gate.overrideDamage !== undefined && gate.overrideDamage !== null) {
        const override = Number(gate.overrideDamage);
        return Number.isFinite(override) ? Math.max(0, Math.round(override)) : 0;
    }
    const baseDamage = Math.max(0, Number(meta?.damage) || 0);
    const mult = Number.isFinite(Number(gate.damageMultiplier)) ? Number(gate.damageMultiplier) : 1;
    return Math.max(0, Math.round(baseDamage * mult));
}

function applyShieldIfNeeded({ target, rawDmg, gate, needsApi, meta, notify }) {
    if (rawDmg <= 0) return { dmg: 0, shieldAbsorbed: 0 };
    // BUG B fix: pula absorção se pvp-gate já absorveu escudo ou forneceu overrideDamage.
    if (gate?.shieldAlreadyAbsorbed || (gate?.overrideDamage !== undefined && gate?.overrideDamage !== null)) {
        return { dmg: rawDmg, shieldAbsorbed: 0 };
    }
    let dmg = rawDmg;
    let shieldAbsorbed = 0;
    try {
        if (typeof needsApi?.absorbDamage === 'function') {
            const absorbRes = needsApi.absorbDamage(target, rawDmg);
            if (absorbRes && Number.isFinite(Number(absorbRes.remaining))) {
                dmg = Math.max(0, Math.round(Number(absorbRes.remaining)));
                shieldAbsorbed = Math.max(0, Math.round(Number(absorbRes.absorbed) || 0));
            }
        }
    } catch (_) {}
    if (shieldAbsorbed > 0) {
        try {
            notify?.(target, {
                title: 'Escudo Mágico',
                description: `Seu escudo absorveu ${shieldAbsorbed} de dano (${meta?.name || meta?.id || 'Feitiço'}).`,
                tone: 'inform',
                duration: 2400,
            });
        } catch (_) {}
    }
    return { dmg, shieldAbsorbed };
}

function createSpellEffects({
    getCharId = (player) => Number(player?.characterId || player?.id || 0),
    getEntryForPlayer = () => null,
    readHealth = () => null,
    readPos = (player) => {
        const pos = player?.position || null;
        if (pos && Number.isFinite(Number(pos.x))) {
            return {
                pos: { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) },
                yaw: Number(player?.rotation?.yaw) || 0,
                virtualWorld: Number(player?.virtualWorld ?? 0),
                areaId: player?.areaId || null,
            };
        }
        try {
            const loc = typeof player?.location === 'function' ? player.location() : null;
            if (loc && Number.isFinite(Number(loc.x))) {
                return {
                    pos: { x: Number(loc.x), y: Number(loc.y), z: Number(loc.z) },
                    yaw: Number.isFinite(Number(loc.yaw)) ? Number(loc.yaw) : 0,
                    virtualWorld: Number(player?.virtualWorld ?? 0),
                    areaId: loc.areaId || player?.areaId || null,
                };
            }
        } catch (_) {}
        return { pos: null, yaw: 0, virtualWorld: 0, areaId: null };
    },
    getAllPlayers = () => (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function'
        ? PlayerManager.getAll()
        : []),
    getPvpApi = () => null,
    getPvpGlobal = () => (typeof Pvp !== 'undefined' ? Pvp : null),
    getZonesApi = () => null,
    getNeedsApi = () => null,
    getDownedService = () => null,
    canApplyDamage = () => ({ allowed: true, damageMultiplier: 1 }),
    tryRevive = null,
    spawnFx = () => {},
    playSound = () => {},
    notify = () => {},
    onDispelToggles = () => {},
    events = (typeof Events !== 'undefined' ? Events : null),
    nowFn = () => Date.now(),
    setTimeoutFn = (fn, ms) => {
        const t = setTimeout(fn, ms);
        t?.unref?.();
        return t;
    },
    clearTimeoutFn = (t) => clearTimeout(t),
    setIntervalFn = (fn, ms) => {
        const t = setInterval(fn, ms);
        t?.unref?.();
        return t;
    },
    clearIntervalFn = (t) => clearInterval(t),
} = {}) {
    const debuffsByKey = new Map(); // charOrPlayerKey -> Map<debuffId, debuffRecord>
    const restoreTimersByKey = new Map(); // charOrPlayerKey -> Map<timerTag, timerHandle>
    const dotTimersByKey = new Map(); // charOrPlayerKey -> Map<dotTag, intervalHandle>

    function keyForPlayer(player) {
        const cid = Number(getCharId(player) || 0);
        if (cid > 0) return `char:${cid}`;
        const pid = Number(player?.id || 0);
        if (pid > 0) return `player:${pid}`;
        return null;
    }

    function getDebuffList(playerOrKey) {
        const key = typeof playerOrKey === 'string' ? playerOrKey : keyForPlayer(playerOrKey);
        if (!key) return [];
        const map = debuffsByKey.get(key);
        if (!map) return [];
        const now = nowFn();
        const out = [];
        for (const [id, rec] of map.entries()) {
            const remainingMs = Math.max(0, rec.expiresAt - now);
            if (remainingMs <= 0) {
                map.delete(id);
                continue;
            }
            out.push({
                id: rec.id,
                spellId: rec.spellId,
                label: rec.label,
                effectType: rec.effectType,
                icon: rec.icon,
                theme: rec.theme,
                durationMs: rec.durationMs,
                remainingMs,
                expiresAt: rec.expiresAt,
            });
        }
        return out;
    }

    function emitDebuffState(player, { clearAll = false } = {}) {
        const debuffs = clearAll ? [] : getDebuffList(player);
        try {
            player?.emit?.('viccs:spells:debuffState', JSON.stringify({
                debuffs,
                clearAll: Boolean(clearAll),
                timestamp: nowFn(),
            }));
        } catch (_) {}
        return debuffs;
    }

    function clearRestoreTimer(playerKey, tag) {
        const map = restoreTimersByKey.get(playerKey);
        if (!map) return;
        const handle = map.get(tag);
        if (handle) {
            clearTimeoutFn(handle);
            map.delete(tag);
        }
    }

    function scheduleRestore(player, tag, durationMs, fn) {
        const playerKey = keyForPlayer(player);
        if (!playerKey || durationMs <= 0) return;
        clearRestoreTimer(playerKey, tag);
        let map = restoreTimersByKey.get(playerKey);
        if (!map) {
            map = new Map();
            restoreTimersByKey.set(playerKey, map);
        }
        const handle = setTimeoutFn(() => {
            map.delete(tag);
            try { fn(); } catch (_) {}
        }, Math.max(50, Math.round(durationMs)));
        map.set(tag, handle);
    }

    function clearDot(player, dotTag) {
        const playerKey = keyForPlayer(player);
        if (!playerKey) return false;
        const map = dotTimersByKey.get(playerKey);
        if (!map) return false;
        const handle = map.get(dotTag);
        if (!handle) return false;
        clearIntervalFn(handle);
        map.delete(dotTag);
        return true;
    }

    function removeDebuff(player, debuffId) {
        const playerKey = keyForPlayer(player);
        if (!playerKey) return [];
        const map = debuffsByKey.get(playerKey);
        if (map && map.delete(debuffId)) {
            clearRestoreTimer(playerKey, `debuff:${debuffId}`);
            if (debuffId === 'cursed_flame') clearDot(player, 'cursed_flame');
            if (debuffId === 'torture_curse') clearDot(player, 'torture_curse');
            return emitDebuffState(player);
        }
        return getDebuffList(playerKey);
    }

    function applyDebuff(player, debuffId, { spellId, effectType, icon, durationMs, label, theme } = {}) {
        const playerKey = keyForPlayer(player);
        if (!playerKey) return [];
        const def = DEBUFF_CATALOG[debuffId] || { label: spellId || debuffId, theme: 'slate', defaultDurationMs: 3000 };
        const finalDurMs = Math.max(250, Math.round(Number(durationMs) || def.defaultDurationMs || 3000));
        const now = nowFn();
        let map = debuffsByKey.get(playerKey);
        if (!map) {
            map = new Map();
            debuffsByKey.set(playerKey, map);
        }
        map.set(debuffId, {
            id: debuffId,
            spellId: String(spellId || debuffId),
            label: String(label || def.label || debuffId),
            effectType: String(effectType || debuffId),
            icon: icon || defaultIconForSpell(spellId || debuffId),
            theme: String(theme || def.theme || 'slate'),
            durationMs: finalDurMs,
            expiresAt: now + finalDurMs,
        });
        scheduleRestore(player, `debuff:${debuffId}`, finalDurMs, () => {
            const currentMap = debuffsByKey.get(playerKey);
            if (!currentMap) return;
            const current = currentMap.get(debuffId);
            if (current && current.expiresAt <= nowFn()) {
                currentMap.delete(debuffId);
                emitDebuffState(player);
            }
        });
        return emitDebuffState(player);
    }

    function applySafeRagdoll(player, enabled) {
        try {
            if (typeof player?.setRagdoll === 'function') {
                player.setRagdoll(Boolean(enabled));
                return true;
            }
        } catch (_) {}
        return false;
    }

    function applySafeScale(player, scale) {
        try {
            if (typeof player?.setScale === 'function') {
                player.setScale(Number(scale));
                return true;
            }
        } catch (_) {}
        return false;
    }

    function applySafeCrouch(player, crouching) {
        try {
            if (typeof player?.setCrouching === 'function') {
                player.setCrouching(Boolean(crouching));
                return true;
            }
        } catch (_) {}
        return false;
    }

    function applyDirectHpDamage(target, amount, floorHp = 5) {
        const dmg = Math.max(0, Math.round(Number(amount) || 0));
        if (dmg <= 0) return 0;
        const snap = readHealth(target);
        if (snap && typeof target?.setHealth === 'function') {
            const nextHp = Math.max(floorHp, snap.hp - dmg);
            target.setHealth(nextHp);
            return Math.max(0, snap.hp - nextHp);
        }
        return 0;
    }

    function emitPvpDamage({ attacker, victim, amount, crit = false, spellId = null, pos = null }) {
        const dmg = Number(amount);
        if (!Number.isFinite(dmg) || dmg <= 0 || !attacker || !victim) return false;
        const attackerId = attacker.id ?? null;
        const victimId = victim.id ?? null;
        if (attackerId !== null && victimId !== null && String(attackerId) === String(victimId)) return false;
        if (attacker === victim) return false;
        const resolvedPos = pos || readPos(victim)?.pos || null;
        try {
            events?.emit?.('viccs:combat:pvpDamage', {
                attacker,
                victim,
                amount: dmg,
                crit: Boolean(crit),
                spellId: spellId || null,
                pos: resolvedPos ? { x: resolvedPos.x, y: resolvedPos.y, z: resolvedPos.z } : null,
            });
            return true;
        } catch (_) {
            return false;
        }
    }

    function startDotTicks({ caster, target, meta, dotTag, tickDamage, tickCount, intervalMs, gate }) {
        const playerKey = keyForPlayer(target);
        if (!playerKey || tickDamage <= 0 || tickCount <= 0) return;
        clearDot(target, dotTag);
        let map = dotTimersByKey.get(playerKey);
        if (!map) {
            map = new Map();
            dotTimersByKey.set(playerKey, map);
        }
        let ticksDone = 0;
        const floorHp = gate?.minHp !== undefined ? Number(gate.minHp) : 5;
        const handle = setIntervalFn(() => {
            if (!target || target.connected === false) {
                clearDot(target, dotTag);
                return;
            }
            ticksDone += 1;
            const appliedTick = applyDirectHpDamage(target, tickDamage, floorHp);
            if (appliedTick > 0) {
                emitPvpDamage({
                    attacker: caster,
                    victim: target,
                    amount: appliedTick,
                    crit: false,
                    spellId: meta.id,
                    pos: readPos(target)?.pos || null,
                });
            }
            try {
                target.emit?.('viccs:spells:targetEffect', JSON.stringify({
                    spellId: meta.id,
                    spellName: meta.name || meta.id,
                    effectType: meta.effectType || dotTag,
                    dotTick: ticksDone,
                    damage: tickDamage,
                    casterName: caster?.nickname || 'Bruxo',
                }));
            } catch (_) {}
            if (ticksDone >= tickCount) {
                clearDot(target, dotTag);
            }
        }, Math.max(100, Math.round(intervalMs)));
        map.set(dotTag, handle);
    }

    function clearAllDebuffs(player) {
        const playerKey = keyForPlayer(player);
        if (!playerKey) return [];
        const rMap = restoreTimersByKey.get(playerKey);
        if (rMap) {
            for (const handle of rMap.values()) clearTimeoutFn(handle);
            rMap.clear();
        }
        const dMap = dotTimersByKey.get(playerKey);
        if (dMap) {
            for (const handle of dMap.values()) clearIntervalFn(handle);
            dMap.clear();
        }
        debuffsByKey.delete(playerKey);
        const entry = getEntryForPlayer(player);
        if (entry) entry.silencedUntil = 0;
        applySafeRagdoll(player, false);
        applySafeScale(player, 1.0);
        applySafeCrouch(player, false);
        return emitDebuffState(player, { clearAll: true });
    }

    function clearCharacter(characterId) {
        const cid = Number(characterId);
        if (!cid) return;
        const key = `char:${cid}`;
        const rMap = restoreTimersByKey.get(key);
        if (rMap) {
            for (const handle of rMap.values()) clearTimeoutFn(handle);
            restoreTimersByKey.delete(key);
        }
        const dMap = dotTimersByKey.get(key);
        if (dMap) {
            for (const handle of dMap.values()) clearIntervalFn(handle);
            dotTimersByKey.delete(key);
        }
        debuffsByKey.delete(key);
    }

    function dispose() {
        for (const rMap of restoreTimersByKey.values()) {
            for (const handle of rMap.values()) clearTimeoutFn(handle);
        }
        restoreTimersByKey.clear();
        for (const dMap of dotTimersByKey.values()) {
            for (const handle of dMap.values()) clearIntervalFn(handle);
        }
        dotTimersByKey.clear();
        debuffsByKey.clear();
    }

    function findPlayersInRadius(caster, centerPos, radiusCm, casterInfo) {
        const hits = [];
        if (!centerPos) return hits;
        const maxR = Math.max(100, Number(radiusCm) || 1200);
        for (const candidate of getAllPlayers() || []) {
            if (!candidate || candidate.id === caster?.id || candidate.connected === false) continue;
            const cInfo = readPos(candidate);
            if (!cInfo?.pos) continue;
            if (cInfo.virtualWorld !== casterInfo.virtualWorld) continue;
            if (casterInfo.areaId && cInfo.areaId && String(casterInfo.areaId) !== String(cInfo.areaId)) continue;
            const dist = Math.hypot(
                cInfo.pos.x - centerPos.x,
                cInfo.pos.y - centerPos.y,
                cInfo.pos.z - centerPos.z,
            );
            if (dist <= maxR) {
                hits.push({ player: candidate, pos: cInfo.pos, distanceCm: dist });
            }
        }
        return hits;
    }

    function findAimedTarget(caster, origin, aimYawDeg, rangeMeters = 18) {
        if (!origin) return null;
        const rangeCm = Math.max(250, (Number(rangeMeters) || 18) * 100);
        const rad = (Number(aimYawDeg) || 0) * (Math.PI / 180);
        const fx = Math.cos(rad);
        const fy = Math.sin(rad);
        const casterInfo = readPos(caster);
        let best = null;
        let bestScore = Infinity;

        for (const candidate of getAllPlayers() || []) {
            if (!candidate || candidate.id === caster?.id || candidate.connected === false) continue;
            const cInfo = readPos(candidate);
            if (!cInfo?.pos) continue;
            if (cInfo.virtualWorld !== casterInfo.virtualWorld) continue;
            if (casterInfo.areaId && cInfo.areaId && String(casterInfo.areaId) !== String(cInfo.areaId)) continue;

            const dx = cInfo.pos.x - origin.x;
            const dy = cInfo.pos.y - origin.y;
            const dz = cInfo.pos.z - origin.z;
            const dist = Math.hypot(dx, dy, dz);
            if (dist > rangeCm || dist < 10) continue;
            const horiz = Math.hypot(dx, dy) || 1;
            const dot = (dx * fx + dy * fy) / horiz;
            if (dot < 0.82 && dist > 180) continue;
            const score = dist * (1.25 - dot);
            if (score < bestScore) {
                bestScore = score;
                best = { player: candidate, pos: cInfo.pos, distanceCm: dist };
            }
        }
        return best;
    }

    async function applyKnockback(target, aimYawDeg, distanceCm = 420) {
        const tInfo = readPos(target);
        if (!tInfo?.pos) return null;
        const rad = (Number(aimYawDeg) || 0) * (Math.PI / 180);
        const dest = {
            x: Math.round((tInfo.pos.x + Math.cos(rad) * distanceCm) * 100) / 100,
            y: Math.round((tInfo.pos.y + Math.sin(rad) * distanceCm) * 100) / 100,
            z: tInfo.pos.z,
        };
        const opts = { yaw: tInfo.yaw, snapToGround: true, groundSnapDistance: 2000 };
        if (typeof target?.teleport === 'function') {
            try {
                await Promise.resolve(target.teleport(dest.x, dest.y, dest.z, opts));
                return { dest, method: 'teleport', opts };
            } catch (_) {}
        }
        if (typeof target?.setPosition === 'function') {
            try {
                target.setPosition(dest.x, dest.y, dest.z);
                return { dest, method: 'setPosition', opts };
            } catch (_) {}
        }
        return null;
    }

    function evaluateTargetDamage(caster, target, meta) {
        const gate = canApplyDamage({
            attacker: caster,
            victim: target,
            spellMeta: meta,
            pvpApi: getPvpApi(),
            zonesApi: getZonesApi(),
        });
        const rawDmg = computeSpellDamage({ gate, meta });
        const { dmg, shieldAbsorbed } = applyShieldIfNeeded({
            target,
            rawDmg,
            gate,
            needsApi: getNeedsApi(),
            meta,
            notify,
        });
        return { gate, rawDmg, dmg, shieldAbsorbed };
    }

    function emitTargetEffect(target, meta, extra = {}) {
        try {
            target?.emit?.('viccs:spells:targetEffect', JSON.stringify({
                spellId: meta.id,
                spellName: meta.name || meta.id,
                effectType: meta.effectType || null,
                impactVfx: meta.impactVfx || null,
                impactSfx: meta.impactSfx || null,
                ...extra,
            }));
        } catch (_) {}
    }

    async function applyEffect(caster, meta, castContext = {}) {
        if (!caster || !meta?.id) return { applied: false, targetPoint: null };
        const isNativeTrigger = Boolean(castContext?.isNativeTrigger);
        const spellId = String(meta.id);
        const lowerId = spellId.toLowerCase();
        const effectType = String(meta.effectType || '');
        const cInfo = readPos(caster);
        const origin = (castContext?.origin && Number.isFinite(Number(castContext.origin.x)))
            ? { x: Number(castContext.origin.x), y: Number(castContext.origin.y), z: Number(castContext.origin.z) }
            : cInfo.pos;
        const aimYaw = Number.isFinite(Number(castContext?.aimYaw)) ? Number(castContext.aimYaw) : cInfo.yaw;
        const effectiveRangeMeters = lowerId === 'avadakedavra'
            ? Math.min(28, Number(meta.rangeMeters) || 28)
            : (Number(meta.rangeMeters) || 18);
        const rangeCm = Math.max(250, effectiveRangeMeters * 100);
        const rad = aimYaw * (Math.PI / 180);

        const muzzlePos = origin ? {
            x: origin.x + Math.cos(rad) * 60,
            y: origin.y + Math.sin(rad) * 60,
            z: origin.z + 135,
        } : null;

        const hitPos = (castContext?.hitPosition && Number.isFinite(Number(castContext.hitPosition.x)))
            ? { x: Number(castContext.hitPosition.x), y: Number(castContext.hitPosition.y), z: Number(castContext.hitPosition.z) }
            : (origin ? {
                x: origin.x + Math.cos(rad) * Math.min(rangeCm, 900),
                y: origin.y + Math.sin(rad) * Math.min(rangeCm, 900),
                z: origin.z + 115,
            } : null);

        // Não duplica VFX/SFX do próprio Hogwarts Legacy quando source === 'native'
        if (!isNativeTrigger) {
            if (muzzlePos && meta.muzzleVfx) spawnFx(meta.muzzleVfx, muzzlePos, cInfo, 2.0, 0.85);
            if (meta.castSfx) playSound(caster, muzzlePos || origin, meta.castSfx);
        }

        const aimed = origin ? findAimedTarget(caster, origin, aimYaw, effectiveRangeMeters) : null;

        // ─── ExpectoPatronum: cura própria (25) + escudo temporário (30) SEMPRE ao conjurar ───
        if (effectType === 'patronus_ward' || lowerId === 'expectopatronum') {
            const healAmt = Math.max(0, Number(meta.healAmount) || 25);
            const shieldAmt = 30;
            try {
                const snap = readHealth(caster);
                if (healAmt > 0 && snap && typeof caster?.setHealth === 'function') {
                    caster.setHealth(Math.min(snap.maxHp, snap.hp + healAmt));
                }
            } catch (_) {}
            const needsApi = getNeedsApi();
            let shieldApplied = false;
            try {
                if (typeof needsApi?.addShield === 'function') {
                    needsApi.addShield(caster, shieldAmt, 5000);
                    shieldApplied = true;
                } else if (typeof needsApi?.needs?.addShield === 'function') {
                    needsApi.needs.addShield(caster, shieldAmt, 5000);
                    shieldApplied = true;
                }
            } catch (_) {}
            try {
                caster.emit?.('viccs:spells:shieldGranted', JSON.stringify({
                    spellId: meta.id,
                    amount: shieldAmt,
                    durationMs: 5000,
                }));
            } catch (_) {}

            let targetDamage = 0;
            if (aimed?.player) {
                const { gate, dmg } = evaluateTargetDamage(caster, aimed.player, meta);
                targetDamage = dmg;
                if (gate.allowed && dmg > 0) {
                    applyDirectHpDamage(aimed.player, dmg, gate.minHp !== undefined ? Number(gate.minHp) : 5);
                    emitPvpDamage({
                        attacker: caster,
                        victim: aimed.player,
                        amount: dmg,
                        crit: false,
                        spellId: meta.id,
                        pos: aimed.pos,
                    });
                }
                await applyKnockback(aimed.player, aimYaw, 260);
                emitTargetEffect(aimed.player, meta, { damage: dmg, casterName: caster.nickname || 'Bruxo' });
            }
            const pPos = aimed?.pos || muzzlePos || hitPos;
            if (!isNativeTrigger && pPos && meta.impactVfx) spawnFx(meta.impactVfx, { ...pPos, z: pPos.z + 100 }, cInfo, 2.5, 1.0);
            return {
                applied: true,
                selfHeal: healAmt,
                shieldAmount: shieldAmt,
                shieldApplied,
                targetDamage,
                targetPoint: pPos,
            };
        }

        // ─── Episkey: cura 35 (alvo ou self) + tenta reviveByHelper ───
        if (effectType === 'heal' || lowerId === 'episkey') {
            const healAmt = Math.max(1, Number(meta.healAmount) || 35);
            const healTarget = aimed?.player || caster;
            if (typeof tryRevive === 'function') {
                const reviveRes = await tryRevive({
                    targetPlayer: healTarget,
                    helperPlayer: caster,
                    method: meta.id,
                    spellMeta: meta,
                    downedService: getDownedService(),
                    healthAmount: healAmt,
                });
                if (reviveRes?.handled && reviveRes?.revived) {
                    const hPosRev = aimed?.pos || muzzlePos;
                    if (!isNativeTrigger && hPosRev && meta.impactVfx) {
                        spawnFx(meta.impactVfx, { ...hPosRev, z: hPosRev.z + 110 }, cInfo, 2.5, 1.0);
                    }
                    return { applied: true, revived: true, healAmount: healAmt, targetPoint: hPosRev };
                }
            }
            try {
                const snap = readHealth(healTarget);
                if (snap && typeof healTarget?.setHealth === 'function') {
                    healTarget.setHealth(Math.min(snap.maxHp, snap.hp + healAmt));
                }
            } catch (_) {}
            const hPos = aimed?.pos || muzzlePos;
            if (!isNativeTrigger && hPos && meta.impactVfx) {
                spawnFx(meta.impactVfx, { ...hPos, z: hPos.z + 110 }, cInfo, 2.5, 1.0);
            }
            emitTargetEffect(healTarget, meta, { healAmount: healAmt, effectType: 'heal' });
            return { applied: true, revived: false, healAmount: healAmt, targetPoint: hPos };
        }

        // ─── Finite: dissipa toggles, DoTs, scale, ragdoll e debuffs ───
        if (effectType === 'dispel_cleanse' || lowerId === 'finite') {
            const cleanTarget = aimed?.player || caster;
            try { onDispelToggles(cleanTarget); } catch (_) {}
            clearAllDebuffs(cleanTarget);
            emitTargetEffect(cleanTarget, meta, { effectType: 'dispel_cleanse', clearDebuffs: true });
            const dPos = aimed?.pos || hitPos;
            if (!isNativeTrigger && dPos && meta.impactVfx) {
                spawnFx(meta.impactVfx, { ...dPos, z: dPos.z + 100 }, cInfo, 2.5, 1.0);
            }
            return { applied: true, clearedDebuffs: true, targetPoint: dPos };
        }

        // ─── FiendFyre: AoE 1200 cm atingindo múltiplos jogadores ───
        if (effectType === 'cursed_flame' || lowerId === 'fiendfyre') {
            const center = aimed?.pos || hitPos || origin;
            const victims = findPlayersInRadius(caster, center, 1200, cInfo);
            if (aimed?.player && !victims.some((v) => v.player.id === aimed.player.id)) {
                victims.push(aimed);
            }
            if (!isNativeTrigger && center && (meta.impactVfx || meta.muzzleVfx)) {
                spawnFx(meta.impactVfx || meta.muzzleVfx, { ...center, z: center.z + 100 }, cInfo, 2.8, 1.3);
            }
            if (!isNativeTrigger && center && meta.impactSfx) {
                playSound(caster, center, meta.impactSfx);
            }
            const affected = [];
            for (const v of victims) {
                const { gate, dmg } = evaluateTargetDamage(caster, v.player, { ...meta, damage: Number(meta.damage) || 65 });
                if (gate.allowed && dmg > 0) {
                    applyDirectHpDamage(v.player, dmg, gate.minHp !== undefined ? Number(gate.minHp) : 5);
                    emitPvpDamage({
                        attacker: caster,
                        victim: v.player,
                        amount: dmg,
                        crit: false,
                        spellId: meta.id,
                        pos: v.pos,
                    });
                    startDotTicks({
                        caster,
                        target: v.player,
                        meta,
                        dotTag: 'cursed_flame',
                        tickDamage: 18,
                        tickCount: 3,
                        intervalMs: 1000,
                        gate,
                    });
                }
                const debuffState = applyDebuff(v.player, 'cursed_flame', {
                    spellId: meta.id,
                    effectType: 'cursed_flame',
                    icon: meta.icon,
                    durationMs: 4000,
                });
                emitTargetEffect(v.player, meta, {
                    damage: dmg,
                    durationSeconds: 4,
                    casterName: caster.nickname || 'Bruxo',
                });
                affected.push({ playerId: v.player.id, damage: dmg, debuffState });
            }
            return { applied: true, aoeCount: affected.length, affected, targetPoint: center };
        }

        const impactPoint = aimed?.pos ? { ...aimed.pos, z: aimed.pos.z + 105 } : hitPos;
        if (!isNativeTrigger) {
            const impactVfxPath = meta.impactVfx || meta.muzzleVfx || null;
            if (impactPoint && impactVfxPath) spawnFx(impactVfxPath, impactPoint, cInfo, 2.5, 1.0);
            if (impactPoint && meta.impactSfx) playSound(caster, impactPoint, meta.impactSfx);
        }

        if (!aimed?.player) {
            return { applied: false, targetPoint: impactPoint };
        }

        const target = aimed.player;

        // ─── AvadaKedavra: morte instantânea até 2800 cm ───
        if (lowerId === 'avadakedavra') {
            const gate = canApplyDamage({
                attacker: caster,
                victim: target,
                spellMeta: { ...meta, damage: 9999 },
                pvpApi: getPvpApi(),
                zonesApi: getZonesApi(),
            });
            if (!gate.allowed) {
                return { applied: false, blockedReason: gate.reason, targetPoint: impactPoint };
            }
            try {
                if (typeof target.setHealth === 'function') target.setHealth(0);
            } catch (_) {}
            emitPvpDamage({
                attacker: caster,
                victim: target,
                amount: 9999,
                crit: true,
                spellId: meta.id,
                pos: aimed?.pos || impactPoint,
            });
            const pvpGlobal = getPvpGlobal();
            const pvpApi = getPvpApi();
            try {
                if (typeof pvpApi?.defeat === 'function') pvpApi.defeat(target, caster);
                else if (typeof pvpGlobal?.defeat === 'function') pvpGlobal.defeat(target, caster);
            } catch (_) {}
            const downed = getDownedService();
            try {
                if (typeof downed?.enterDowned === 'function') {
                    await Promise.resolve(downed.enterDowned(target, {
                        reason: 'avada_kedavra',
                        lethal: true,
                        attackerId: caster?.id ?? null,
                    }));
                }
            } catch (_) {}
            applySafeRagdoll(target, true);
            emitTargetEffect(target, meta, {
                damage: 9999,
                lethal: true,
                casterName: caster.nickname || 'Bruxo',
            });
            return { applied: true, lethal: true, floorHp: 0, damage: 9999, targetPoint: impactPoint };
        }

        // ─── Avaliação de dano para os demais feitiços ───
        const { gate, dmg, shieldAbsorbed } = evaluateTargetDamage(caster, target, meta);
        let appliedDamage = 0;
        let debuffState = [];
        let dotTotal = 0;
        let knockback = null;

        if (dmg > 0) {
            const floorHp = gate.minHp !== undefined ? Number(gate.minHp) : 5;
            appliedDamage = applyDirectHpDamage(target, dmg, floorHp);
            if (gate.allowed) {
                emitPvpDamage({
                    attacker: caster,
                    victim: target,
                    amount: appliedDamage > 0 ? appliedDamage : dmg,
                    crit: false,
                    spellId: meta.id,
                    pos: aimed?.pos || impactPoint,
                });
            }
        }

        // ─── Efeitos específicos por feitiço / effectType ───
        if (lowerId === 'crucio' || effectType === 'torture_curse') {
            if (gate.allowed) {
                startDotTicks({
                    caster,
                    target,
                    meta,
                    dotTag: 'torture_curse',
                    tickDamage: 25,
                    tickCount: 3,
                    intervalMs: 1000,
                    gate,
                });
                dotTotal = 75;
            }
            debuffState = applyDebuff(target, 'torture_curse', {
                spellId: meta.id,
                effectType: 'torture_curse',
                icon: meta.icon,
                durationMs: 4000,
                label: 'Dor Atroz',
            });
        } else if (lowerId === 'imperius' || effectType === 'control_curse') {
            debuffState = applyDebuff(target, 'control_curse', {
                spellId: meta.id,
                effectType: 'control_curse',
                icon: meta.icon,
                durationMs: 5000,
                label: 'Sob Imperius',
            });
        } else if (lowerId === 'incarcerous' || (effectType === 'bind_root' && lowerId !== 'petrificus')) {
            debuffState = applyDebuff(target, 'bind_root', {
                spellId: meta.id,
                effectType: 'bind_root',
                icon: meta.icon,
                durationMs: 3500,
                label: 'Amarrado',
            });
        } else if (lowerId === 'oppugno' || effectType === 'projectile_strike') {
            debuffState = applyDebuff(target, 'projectile_strike', {
                spellId: meta.id,
                effectType: 'projectile_strike',
                icon: meta.icon,
                durationMs: 1500,
                label: 'Impacto Arcano',
            });
        } else if (lowerId === 'obliviate' || effectType === 'memory_wipe') {
            debuffState = applyDebuff(target, 'memory_wipe', {
                spellId: meta.id,
                effectType: 'memory_wipe',
                icon: meta.icon,
                durationMs: 4500,
                label: 'Memória Apagada',
            });
        } else if (lowerId === 'petrificus') {
            applySafeRagdoll(target, true);
            scheduleRestore(target, 'ragdoll', 3500, () => applySafeRagdoll(target, false));
            debuffState = applyDebuff(target, 'petrified', {
                spellId: meta.id,
                effectType: 'petrified',
                icon: meta.icon,
                durationMs: 3500,
                label: 'Petrificado',
            });
        } else if (lowerId === 'silencio' || effectType === 'silence') {
            const targetEntry = getEntryForPlayer(target);
            if (targetEntry) {
                targetEntry.silencedUntil = Math.max(Number(targetEntry.silencedUntil) || 0, nowFn() + 4500);
            }
            debuffState = applyDebuff(target, 'silence', {
                spellId: meta.id,
                effectType: 'silence',
                icon: meta.icon,
                durationMs: 4500,
                label: 'Silenciado',
            });
        } else if (lowerId === 'reducio' || effectType === 'shrink') {
            applySafeScale(target, 0.65);
            scheduleRestore(target, 'scale', 6000, () => applySafeScale(target, 1.0));
            debuffState = applyDebuff(target, 'shrink', {
                spellId: meta.id,
                effectType: 'shrink',
                icon: meta.icon,
                durationMs: 6000,
                label: 'Encolhido',
            });
        } else if (lowerId === 'engorgio' || effectType === 'enlarge') {
            applySafeScale(target, 1.35);
            scheduleRestore(target, 'scale', 6000, () => applySafeScale(target, 1.0));
            debuffState = applyDebuff(target, 'enlarge', {
                spellId: meta.id,
                effectType: 'enlarge',
                icon: meta.icon,
                durationMs: 6000,
                label: 'Aumentado',
            });
        } else if (lowerId === 'transformation' || effectType === 'transform') {
            applySafeScale(target, 0.55);
            scheduleRestore(target, 'scale', 4000, () => applySafeScale(target, 1.0));
            debuffState = applyDebuff(target, 'transform', {
                spellId: meta.id,
                effectType: 'transform',
                icon: meta.icon,
                durationMs: 4000,
                label: 'Transfigurado',
            });
        } else if (lowerId === 'descendo' || effectType === 'slam_force') {
            applySafeRagdoll(target, true);
            scheduleRestore(target, 'ragdoll', 1200, () => applySafeRagdoll(target, false));
            debuffState = applyDebuff(target, 'slam_force', {
                spellId: meta.id,
                effectType: 'slam_force',
                icon: meta.icon,
                durationMs: 1200,
                label: 'Derrubado',
            });
        } else if (lowerId === 'aguamenti' || effectType === 'water_jet') {
            clearDot(target, 'cursed_flame');
            removeDebuff(target, 'cursed_flame');
            debuffState = applyDebuff(target, 'water_jet', {
                spellId: meta.id,
                effectType: 'water_jet',
                icon: meta.icon,
                durationMs: 2500,
                label: 'Encharcado',
            });
        } else if (lowerId === 'confundo' || effectType === 'confuse') {
            debuffState = applyDebuff(target, 'confuse', {
                spellId: meta.id,
                effectType: 'confuse',
                icon: meta.icon,
                durationMs: 4000,
                label: 'Confuso',
            });
        } else if (lowerId === 'depulso' || effectType === 'push_force') {
            knockback = await applyKnockback(target, aimYaw, 420);
            debuffState = applyDebuff(target, 'push_force', {
                spellId: meta.id,
                effectType: 'push_force',
                icon: meta.icon,
                durationMs: 1500,
                label: 'Repelido',
            });
        } else if (lowerId === 'arrestomomentum' || effectType === 'slow_freeze') {
            applySafeCrouch(target, true);
            scheduleRestore(target, 'crouch', 4500, () => applySafeCrouch(target, false));
            debuffState = applyDebuff(target, 'slow_freeze', {
                spellId: meta.id,
                effectType: 'slow_freeze',
                icon: meta.icon,
                durationMs: 4500,
                label: 'Desacelerado',
            });
        }

        const effectiveDurationSec = debuffState.length > 0
            ? Math.round((debuffState[0].durationMs / 1000) * 10) / 10
            : Math.min(6, Math.max(0, Number(meta.durationSeconds) || 0));

        emitTargetEffect(target, meta, {
            damage: dmg,
            durationSeconds: effectiveDurationSec,
            casterName: caster.nickname || 'Bruxo',
            debuffs: debuffState,
        });

        return {
            applied: true,
            targetId: target.id,
            damage: dmg,
            appliedDamage,
            shieldAbsorbed,
            dotTotal,
            knockback,
            debuffState,
            targetPoint: impactPoint,
        };
    }

    return Object.freeze({
        applyEffect,
        applyDebuff,
        removeDebuff,
        clearAllDebuffs,
        getDebuffList,
        clearCharacter,
        dispose,
        findAimedTarget,
        findPlayersInRadius,
        applyKnockback,
    });
}

module.exports = {
    NATIVE_SERVER_EFFECT_SPELLS,
    DEBUFF_CATALOG,
    isNativeServerEffectSpell,
    computeSpellDamage,
    applyShieldIfNeeded,
    createSpellEffects,
};
