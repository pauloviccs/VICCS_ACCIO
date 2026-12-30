// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Mob Health State Transitions (Opção A, no HP bar)
// Arquivo: server/mobHealthState.js
// Descrição: Rastreia HP de NPCs/mobs via `npcDamaged` com
//            histerese para evitar flicker e emissão APENAS em
//            transições de estado (`normal`/`wounded`/`critical`/`dead`).
// ═══════════════════════════════════════════════════════════════

'use strict';

const MOB_STATES = Object.freeze({
    NORMAL: 'normal',
    WOUNDED: 'wounded',
    CRITICAL: 'critical',
    DEAD: 'dead',
});

// Limiares com histerese explícita:
// - normal -> wounded (< 35%), volta p/ normal só >= 40%
// - wounded -> critical (< 15%), volta p/ wounded só >= 20%
// - qualquer -> dead (<= 0%)
const DEFAULT_THRESHOLDS = Object.freeze({
    woundedEnter: 0.35,
    woundedExit: 0.40,
    criticalEnter: 0.15,
    criticalExit: 0.20,
});

function computeNextMobState(prevState, ratio, thresholds = DEFAULT_THRESHOLDS) {
    const r = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 1;
    const wEnter = Number(thresholds?.woundedEnter ?? DEFAULT_THRESHOLDS.woundedEnter);
    const wExit = Number(thresholds?.woundedExit ?? DEFAULT_THRESHOLDS.woundedExit);
    const cEnter = Number(thresholds?.criticalEnter ?? DEFAULT_THRESHOLDS.criticalEnter);
    const cExit = Number(thresholds?.criticalExit ?? DEFAULT_THRESHOLDS.criticalExit);

    if (r <= 0) return MOB_STATES.DEAD;
    if (prevState === MOB_STATES.DEAD) return MOB_STATES.DEAD;

    if (prevState === MOB_STATES.CRITICAL) {
        if (r < cExit) return MOB_STATES.CRITICAL;
        if (r < wEnter) return MOB_STATES.WOUNDED;
        return r < wExit ? MOB_STATES.WOUNDED : MOB_STATES.NORMAL;
    }

    if (prevState === MOB_STATES.WOUNDED) {
        if (r < cEnter) return MOB_STATES.CRITICAL;
        if (r >= wExit) return MOB_STATES.NORMAL;
        return MOB_STATES.WOUNDED;
    }

    // prevState === NORMAL (or initial)
    if (r < cEnter) return MOB_STATES.CRITICAL;
    if (r < wEnter) return MOB_STATES.WOUNDED;
    return MOB_STATES.NORMAL;
}

function createMobHealthStateTracker({
    events = null,
    ttlMs = 120_000,
    maxEntries = 512,
    defaultMaxHp = 100,
    thresholds = DEFAULT_THRESHOLDS,
    now = () => Date.now(),
    onTransition = null,
    resolveNpcPos = null,
    resolveNpcMaxHp = null,
    resolveNpcHealth = null,
} = {}) {
    const records = new Map();
    const attachedDisposers = new Map();
    const safeTtlMs = Math.max(5_000, Math.trunc(Number(ttlMs) || 120_000));
    const safeMaxEntries = Math.max(16, Math.trunc(Number(maxEntries) || 512));
    const safeDefaultMaxHp = Math.max(1, Number(defaultMaxHp) || 100);
    let posResolver = typeof resolveNpcPos === 'function' ? resolveNpcPos : null;
    let maxHpResolver = typeof resolveNpcMaxHp === 'function' ? resolveNpcMaxHp : null;
    let healthResolver = typeof resolveNpcHealth === 'function' ? resolveNpcHealth : null;
    let pruneTimer = null;

    function normalizePos(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        const z = Number(raw.z);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        return { x, y, z };
    }

    function safeResolvePos(npcId) {
        if (typeof posResolver !== 'function') return null;
        try {
            return normalizePos(posResolver(npcId));
        } catch (_) {
            return null;
        }
    }

    function safeResolveMaxHp(npcId) {
        if (typeof maxHpResolver !== 'function') return null;
        try {
            const val = Number(maxHpResolver(npcId));
            return Number.isFinite(val) && val > 0 ? val : null;
        } catch (_) {
            return null;
        }
    }

    function safeResolveHealth(npcId) {
        if (typeof healthResolver !== 'function') return null;
        try {
            const raw = healthResolver(npcId);
            if (raw === null || raw === undefined) return null;
            if (typeof raw === 'number' || typeof raw === 'string') {
                const hp = Number(raw);
                return Number.isFinite(hp) && hp >= 0 ? { hp, maxHp: null } : null;
            }
            if (typeof raw === 'object') {
                const hpRaw = raw.hp ?? raw.health ?? raw.current;
                const maxRaw = raw.maxHp ?? raw.maxHealth ?? raw.max;
                const hp = Number(hpRaw);
                const maxHp = Number(maxRaw);
                const hasHp = hpRaw !== null && hpRaw !== undefined && hpRaw !== '' && typeof hpRaw !== 'boolean' && Number.isFinite(hp) && hp >= 0;
                const hasMax = maxRaw !== null && maxRaw !== undefined && maxRaw !== '' && typeof maxRaw !== 'boolean' && Number.isFinite(maxHp) && maxHp > 0;
                if (!hasHp && !hasMax) return null;
                return { hp: hasHp ? hp : null, maxHp: hasMax ? maxHp : null };
            }
            return null;
        } catch (_) {
            return null;
        }
    }

    function evictIfNeeded() {
        while (records.size > safeMaxEntries) {
            let oldestKey = null;
            let oldestTs = Infinity;
            for (const [key, entry] of records.entries()) {
                if (entry.updatedAt < oldestTs) {
                    oldestTs = entry.updatedAt;
                    oldestKey = key;
                }
            }
            if (oldestKey === null) break;
            records.delete(oldestKey);
        }
    }

    function emitTransition(entry, prevState, attackerId, sourceNpcId) {
        const livePos = safeResolvePos(entry.npcId);
        if (livePos) entry.pos = livePos;
        const payload = {
            npcId: entry.npcId,
            prevState,
            state: entry.state,
            ratio: entry.maxHp > 0 ? Math.max(0, Math.min(1, entry.hp / entry.maxHp)) : 0,
            hp: entry.hp,
            maxHp: entry.maxHp,
            pos: entry.pos ? { ...entry.pos } : null,
            templateName: entry.templateName || null,
            attackerId: attackerId ?? null,
            sourceNpcId: sourceNpcId ?? null,
            timestamp: entry.updatedAt,
        };
        if (typeof onTransition === 'function') {
            try { onTransition(payload); } catch (_) {}
        }
        events?.emit?.('viccs:mob:stateChanged', payload);
        return payload;
    }

    function normalizeNpcId(rawId) {
        const id = String(rawId ?? '').trim();
        return id || '';
    }

    function registerNpc(npcId, { hp, maxHp, pos = null, templateName = null } = {}) {
        const key = normalizeNpcId(npcId);
        if (!key) return null;
        const ts = now();
        const explicitMax = Number.isFinite(Number(maxHp)) && Number(maxHp) > 0 ? Number(maxHp) : null;
        const resolvedMax = explicitMax === null ? safeResolveMaxHp(key) : null;
        const maxVal = Math.max(1, explicitMax || resolvedMax || (Number.isFinite(Number(hp)) && Number(hp) > 0 ? Number(hp) : safeDefaultMaxHp));
        const maxHpFromDefault = explicitMax === null && resolvedMax === null && !(Number.isFinite(Number(hp)) && Number(hp) > 0);
        const curVal = hp !== undefined && Number.isFinite(Number(hp))
            ? Math.max(0, Math.min(maxVal, Number(hp)))
            : maxVal;
        const ratio = curVal / maxVal;
        const nextState = computeNextMobState(MOB_STATES.NORMAL, ratio, thresholds);
        const existing = records.get(key);
        const normalizedPos = normalizePos(pos) || safeResolvePos(key) || existing?.pos || null;
        const entry = {
            npcId: key,
            hp: curVal,
            maxHp: maxVal,
            maxHpFromDefault,
            state: nextState,
            pos: normalizedPos,
            templateName: templateName || existing?.templateName || null,
            updatedAt: ts,
        };
        records.set(key, entry);
        evictIfNeeded();
        if (existing && existing.state !== entry.state) {
            emitTransition(entry, existing.state, null, null);
        }
        return { ...entry, pos: entry.pos ? { ...entry.pos } : null };
    }

    function applyDamage(npcId, amount, meta = {}) {
        const key = normalizeNpcId(npcId);
        if (!key) return { tracked: false, transitioned: false };
        const dmg = Math.max(0, Number(amount) || 0);
        const ts = now();

        let entry = records.get(key);
        const metaMax = Number.isFinite(Number(meta.maxHp)) && Number(meta.maxHp) > 0 ? Number(meta.maxHp) : null;
        const resolvedHealth = safeResolveHealth(key);
        const resolvedMax = metaMax === null ? (resolvedHealth?.maxHp ?? safeResolveMaxHp(key)) : null;
        const metaPos = normalizePos(meta.pos);

        if (!entry) {
            const initMax = Math.max(1, metaMax || resolvedMax || safeDefaultMaxHp);
            entry = {
                npcId: key,
                hp: initMax,
                maxHp: initMax,
                maxHpFromDefault: metaMax === null && resolvedMax === null,
                state: MOB_STATES.NORMAL,
                pos: metaPos || safeResolvePos(key) || null,
                templateName: meta.templateName || null,
                updatedAt: ts,
            };
            records.set(key, entry);
            evictIfNeeded();
        } else if (metaMax !== null) {
            entry.maxHp = metaMax;
            entry.maxHpFromDefault = false;
        } else if (entry.maxHpFromDefault && resolvedMax !== null) {
            const dmgTaken = Math.max(0, entry.maxHp - entry.hp);
            entry.maxHp = resolvedMax;
            entry.hp = Math.max(0, resolvedMax - dmgTaken);
            entry.maxHpFromDefault = false;
        } else if (resolvedHealth?.maxHp !== null && resolvedHealth?.maxHp !== undefined && resolvedHealth.maxHp > 0 && resolvedHealth.maxHp !== entry.maxHp) {
            entry.maxHp = resolvedHealth.maxHp;
            entry.maxHpFromDefault = false;
        }

        if (metaPos) {
            entry.pos = metaPos;
        } else {
            const livePos = safeResolvePos(key);
            if (livePos) entry.pos = livePos;
        }
        if (meta.templateName) {
            entry.templateName = String(meta.templateName);
        }

        const prevState = entry.state;
        const afterDmg = Math.max(0, entry.hp - dmg);
        // Cobre unattributed HP loss quando o wrapper real (new NPC(id)) já está abaixo da estimativa
        if (resolvedHealth && resolvedHealth.hp !== null && resolvedHealth.hp <= entry.maxHp && resolvedHealth.hp < afterDmg) {
            entry.hp = Math.max(0, resolvedHealth.hp);
        } else {
            entry.hp = afterDmg;
        }
        entry.updatedAt = ts;

        const ratio = entry.maxHp > 0 ? entry.hp / entry.maxHp : 0;
        const nextState = computeNextMobState(prevState, ratio, thresholds);
        entry.state = nextState;

        if (nextState !== prevState) {
            const transition = emitTransition(entry, prevState, meta.attackerId ?? null, meta.sourceNpcId ?? null);
            return { tracked: true, transitioned: true, transition, state: nextState, ratio };
        }
        return { tracked: true, transitioned: false, state: nextState, ratio };
    }

    function setHealth(npcId, hp, maxHp = undefined, meta = {}) {
        const key = normalizeNpcId(npcId);
        if (!key) return { tracked: false, transitioned: false };
        const ts = now();

        let entry = records.get(key);
        const explicitMax = Number.isFinite(Number(maxHp)) && Number(maxHp) > 0 ? Number(maxHp) : null;
        if (!entry) {
            const resolvedMax = explicitMax === null ? safeResolveMaxHp(key) : null;
            const initMax = Math.max(1, explicitMax || resolvedMax || Number(hp) || safeDefaultMaxHp);
            entry = {
                npcId: key,
                hp: initMax,
                maxHp: initMax,
                maxHpFromDefault: explicitMax === null && resolvedMax === null,
                state: MOB_STATES.NORMAL,
                pos: null,
                templateName: meta.templateName || null,
                updatedAt: ts,
            };
            records.set(key, entry);
            evictIfNeeded();
        } else if (explicitMax !== null) {
            entry.maxHp = explicitMax;
            entry.maxHpFromDefault = false;
        }

        const prevState = entry.state;
        entry.hp = Math.max(0, Math.min(entry.maxHp, Number(hp) || 0));
        entry.updatedAt = ts;
        const metaPos = normalizePos(meta.pos);
        if (metaPos) {
            entry.pos = metaPos;
        } else if (!entry.pos) {
            const livePos = safeResolvePos(key);
            if (livePos) entry.pos = livePos;
        }

        const ratio = entry.maxHp > 0 ? entry.hp / entry.maxHp : 0;
        const nextState = meta.allowRevive && prevState === MOB_STATES.DEAD && ratio > 0
            ? computeNextMobState(MOB_STATES.NORMAL, ratio, thresholds)
            : computeNextMobState(prevState, ratio, thresholds);
        entry.state = nextState;

        if (nextState !== prevState) {
            const transition = emitTransition(entry, prevState, meta.attackerId ?? null, meta.sourceNpcId ?? null);
            return { tracked: true, transitioned: true, transition, state: nextState, ratio };
        }
        return { tracked: true, transitioned: false, state: nextState, ratio };
    }

    function markDead(npcId, meta = {}) {
        const key = normalizeNpcId(npcId);
        if (!key) return { tracked: false, removed: false, transitioned: false };
        const entry = records.get(key);
        if (!entry) return { tracked: false, removed: false, transitioned: false };

        const prevState = entry.state;
        entry.hp = 0;
        entry.state = MOB_STATES.DEAD;
        entry.updatedAt = now();

        let transition = null;
        const transitioned = prevState !== MOB_STATES.DEAD;
        if (transitioned) {
            transition = emitTransition(entry, prevState, meta.attackerId ?? null, meta.sourceNpcId ?? null);
        }
        records.delete(key);
        return {
            tracked: true,
            removed: true,
            transitioned,
            transition,
            state: MOB_STATES.DEAD,
            ratio: 0,
        };
    }

    function syncActiveMobs() {
        let synced = 0;
        let transitioned = 0;
        let removed = 0;
        for (const key of [...records.keys()]) {
            const entry = records.get(key);
            if (!entry) continue;
            const resolvedHealth = safeResolveHealth(key);
            const livePos = safeResolvePos(key);
            if (livePos) entry.pos = livePos;
            if (!resolvedHealth) continue;

            const nextMax = resolvedHealth.maxHp ?? safeResolveMaxHp(key) ?? undefined;
            if (resolvedHealth.hp !== null) {
                synced += 1;
                if (resolvedHealth.hp <= 0) {
                    const res = markDead(key);
                    if (res.transitioned) transitioned += 1;
                    if (res.removed) removed += 1;
                    continue;
                }
                const res = setHealth(key, resolvedHealth.hp, nextMax);
                if (res.transitioned) transitioned += 1;
            } else if (nextMax !== undefined && entry.maxHp !== nextMax) {
                const res = setHealth(key, entry.hp, nextMax);
                synced += 1;
                if (res.transitioned) transitioned += 1;
            }
        }
        return { synced, transitioned, removed };
    }

    function pruneExpired() {
        const cutoff = now() - safeTtlMs;
        let removed = 0;
        for (const [key, entry] of records.entries()) {
            if (entry.updatedAt <= cutoff) {
                records.delete(key);
                removed += 1;
            }
        }
        return removed;
    }

    function attachEvents(targetEvents = events) {
        if (!targetEvents || typeof targetEvents.on !== 'function') return () => {};
        const prevDispose = attachedDisposers.get(targetEvents);
        if (prevDispose) {
            try { prevDispose(); } catch (_) {}
        }
        const damageHandler = (npcId, attackerId, amount, sourceNpcId) => {
            applyDamage(npcId, amount, { attackerId, sourceNpcId });
        };
        const diedHandler = (npcId, killer, sourceNpcId) => {
            const attackerId = killer && typeof killer === 'object' ? (killer.id ?? null) : (killer ?? null);
            markDead(npcId, { attackerId, sourceNpcId: sourceNpcId ?? null });
        };
        targetEvents.on('npcDamaged', damageHandler);
        targetEvents.on('npcDied', diedHandler);
        let disposed = false;
        const dispose = () => {
            if (disposed) return;
            disposed = true;
            try {
                targetEvents.off?.('npcDamaged', damageHandler);
                targetEvents.off?.('npcDied', diedHandler);
            } finally {
                if (attachedDisposers.get(targetEvents) === dispose) {
                    attachedDisposers.delete(targetEvents);
                }
            }
        };
        attachedDisposers.set(targetEvents, dispose);
        return dispose;
    }

    function startPruneTimer(intervalMs = 30_000) {
        if (pruneTimer) return;
        const safeInterval = Math.max(5_000, Math.trunc(Number(intervalMs) || 30_000));
        pruneTimer = setInterval(pruneExpired, safeInterval);
        if (typeof pruneTimer.unref === 'function') pruneTimer.unref();
    }

    function stopPruneTimer() {
        if (pruneTimer) {
            clearInterval(pruneTimer);
            pruneTimer = null;
        }
    }

    function stop() {
        stopPruneTimer();
        const disposers = [...attachedDisposers.values()];
        attachedDisposers.clear();
        for (const dispose of disposers) {
            try { dispose(); } catch (_) {}
        }
    }

    function setResolvers({ resolveNpcPos: nextPos, resolveNpcMaxHp: nextMaxHp, resolveNpcHealth: nextHealth } = {}) {
        if (nextPos !== undefined) {
            posResolver = typeof nextPos === 'function' ? nextPos : null;
        }
        if (nextMaxHp !== undefined) {
            maxHpResolver = typeof nextMaxHp === 'function' ? nextMaxHp : null;
        }
        if (nextHealth !== undefined) {
            healthResolver = typeof nextHealth === 'function' ? nextHealth : null;
        }
    }

    return Object.freeze({
        MOB_STATES,
        DEFAULT_THRESHOLDS,
        registerNpc,
        applyDamage,
        setHealth,
        markDead,
        syncActiveMobs,
        pruneExpired,
        attachEvents,
        startPruneTimer,
        stopPruneTimer,
        stop,
        setResolvers,
        remove: (npcId) => records.delete(normalizeNpcId(npcId)),
        clear: () => records.clear(),
        size: () => records.size,
        getState: (npcId) => {
            const entry = records.get(normalizeNpcId(npcId));
            return entry ? entry.state : null;
        },
        getEntry: (npcId) => {
            const entry = records.get(normalizeNpcId(npcId));
            return entry ? { ...entry, pos: entry.pos ? { ...entry.pos } : null } : null;
        },
        getVisibleGlyphs: () => {
            const out = [];
            for (const entry of records.values()) {
                if (entry.state === MOB_STATES.WOUNDED || entry.state === MOB_STATES.CRITICAL) {
                    const livePos = safeResolvePos(entry.npcId);
                    if (livePos) entry.pos = livePos;
                    out.push({
                        npcId: entry.npcId,
                        state: entry.state,
                        pos: entry.pos ? { ...entry.pos } : null,
                        updatedAt: entry.updatedAt,
                    });
                }
            }
            return out;
        },
    });
}

module.exports = {
    createMobHealthStateTracker,
    computeNextMobState,
    MOB_STATES,
    DEFAULT_THRESHOLDS,
};
