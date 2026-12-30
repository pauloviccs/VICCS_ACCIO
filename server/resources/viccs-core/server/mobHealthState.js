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
} = {}) {
    const records = new Map();
    const safeTtlMs = Math.max(5_000, Math.trunc(Number(ttlMs) || 120_000));
    const safeMaxEntries = Math.max(16, Math.trunc(Number(maxEntries) || 512));
    const safeDefaultMaxHp = Math.max(1, Number(defaultMaxHp) || 100);
    let pruneTimer = null;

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
        const maxVal = Math.max(1, Number(maxHp) || Number(hp) || safeDefaultMaxHp);
        const curVal = hp !== undefined && Number.isFinite(Number(hp))
            ? Math.max(0, Math.min(maxVal, Number(hp)))
            : maxVal;
        const ratio = curVal / maxVal;
        const nextState = computeNextMobState(MOB_STATES.NORMAL, ratio, thresholds);
        const existing = records.get(key);
        const entry = {
            npcId: key,
            hp: curVal,
            maxHp: maxVal,
            state: nextState,
            pos: pos && Number.isFinite(Number(pos.x)) ? { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) } : (existing?.pos || null),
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
        if (!entry) {
            const initMax = Math.max(1, Number(meta.maxHp) || safeDefaultMaxHp);
            entry = {
                npcId: key,
                hp: initMax,
                maxHp: initMax,
                state: MOB_STATES.NORMAL,
                pos: null,
                templateName: meta.templateName || null,
                updatedAt: ts,
            };
            records.set(key, entry);
            evictIfNeeded();
        } else if (Number.isFinite(Number(meta.maxHp)) && Number(meta.maxHp) > 0) {
            entry.maxHp = Number(meta.maxHp);
        }

        if (meta.pos && Number.isFinite(Number(meta.pos.x))) {
            entry.pos = { x: Number(meta.pos.x), y: Number(meta.pos.y), z: Number(meta.pos.z) };
        }
        if (meta.templateName) {
            entry.templateName = String(meta.templateName);
        }

        const prevState = entry.state;
        entry.hp = Math.max(0, entry.hp - dmg);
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
        if (!entry) {
            const initMax = Math.max(1, Number(maxHp) || Number(hp) || safeDefaultMaxHp);
            entry = {
                npcId: key,
                hp: initMax,
                maxHp: initMax,
                state: MOB_STATES.NORMAL,
                pos: null,
                templateName: meta.templateName || null,
                updatedAt: ts,
            };
            records.set(key, entry);
            evictIfNeeded();
        } else if (Number.isFinite(Number(maxHp)) && Number(maxHp) > 0) {
            entry.maxHp = Number(maxHp);
        }

        const prevState = entry.state;
        entry.hp = Math.max(0, Math.min(entry.maxHp, Number(hp) || 0));
        entry.updatedAt = ts;
        if (meta.pos && Number.isFinite(Number(meta.pos.x))) {
            entry.pos = { x: Number(meta.pos.x), y: Number(meta.pos.y), z: Number(meta.pos.z) };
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
        const handler = (npcId, attackerId, amount, sourceNpcId) => {
            applyDamage(npcId, amount, { attackerId, sourceNpcId });
        };
        targetEvents.on('npcDamaged', handler);
        return () => {
            targetEvents.off?.('npcDamaged', handler);
        };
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

    return Object.freeze({
        MOB_STATES,
        DEFAULT_THRESHOLDS,
        registerNpc,
        applyDamage,
        setHealth,
        pruneExpired,
        attachEvents,
        startPruneTimer,
        stopPruneTimer,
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
