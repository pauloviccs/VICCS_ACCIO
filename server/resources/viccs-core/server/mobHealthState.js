// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Mob & Player Health State Transitions (Opção A, no HP bar)
// Arquivo: server/mobHealthState.js
// Descrição: Rastreia HP de NPCs/mobs (`npcDamaged`) e jogadores
//            em PvP (`playerDamaged`, `viccs:combat:pvpDamage`,
//            `playerDied`, `viccs:admin:playerRevived`/`playerHealed`)
//            com histerese para evitar flicker e emissão APENAS em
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
    dedupeWindowMs = 40,
    now = () => Date.now(),
    onTransition = null,
    onPositionRefresh = null,
    listPlayers = null,
    playerPosSyncIntervalMs = 250,
    resolveNpcPos = null,
    resolveNpcMaxHp = null,
    resolveNpcHealth = null,
    resolvePlayerPos = null,
    resolvePlayerMaxHp = null,
    resolvePlayerHealth = null,
} = {}) {
    const records = new Map();
    const playerRecords = new Map();
    const playerDedupeBuckets = new Map();
    const attachedDisposers = new Map();
    const safeTtlMs = Math.max(5_000, Math.trunc(Number(ttlMs) || 120_000));
    const safeMaxEntries = Math.max(16, Math.trunc(Number(maxEntries) || 512));
    const safeDefaultMaxHp = Math.max(1, Number(defaultMaxHp) || 100);
    const safeDedupeWindowMs = Math.max(0, Math.trunc(Number(dedupeWindowMs) || 40));
    const safePlayerPosSyncIntervalMs = Math.max(100, Math.trunc(Number(playerPosSyncIntervalMs) || 250));
    let posResolver = typeof resolveNpcPos === 'function' ? resolveNpcPos : null;
    let maxHpResolver = typeof resolveNpcMaxHp === 'function' ? resolveNpcMaxHp : null;
    let healthResolver = typeof resolveNpcHealth === 'function' ? resolveNpcHealth : null;
    let playerPosResolver = typeof resolvePlayerPos === 'function' ? resolvePlayerPos : null;
    let playerMaxHpResolver = typeof resolvePlayerMaxHp === 'function' ? resolvePlayerMaxHp : null;
    let playerHealthResolver = typeof resolvePlayerHealth === 'function' ? resolvePlayerHealth : null;
    let pruneTimer = null;
    let playerPosSyncTimer = null;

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

    function parseHealthSnapshot(raw) {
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
    }

    function safeResolveHealth(npcId) {
        if (typeof healthResolver !== 'function') return null;
        try {
            return parseHealthSnapshot(healthResolver(npcId));
        } catch (_) {
            return null;
        }
    }

    function normalizePlayerId(rawId) {
        if (rawId === null || rawId === undefined) return '';
        if (typeof rawId === 'object') {
            if (typeof rawId.getId === 'function') {
                try {
                    const id = String(rawId.getId() ?? '').trim();
                    if (id) return id;
                } catch (_) {}
            }
            const direct = rawId.playerId ?? rawId.id ?? null;
            return direct !== null && direct !== undefined ? String(direct).trim() : '';
        }
        return String(rawId).trim();
    }

    function readInlinePlayerPos(playerObj) {
        if (!playerObj || typeof playerObj !== 'object') return null;
        try {
            const raw = typeof playerObj.getPosition === 'function' ? playerObj.getPosition() : playerObj.position;
            return normalizePos(raw);
        } catch (_) {
            return null;
        }
    }

    function readInlinePlayerHealth(playerObj) {
        if (!playerObj || typeof playerObj !== 'object') return null;
        try {
            const hpRaw = typeof playerObj.getHealth === 'function'
                ? playerObj.getHealth()
                : (playerObj.health ?? playerObj.hp ?? null);
            const maxRaw = typeof playerObj.getMaxHealth === 'function'
                ? playerObj.getMaxHealth()
                : (playerObj.maxHealth ?? playerObj.maxHp ?? null);
            return parseHealthSnapshot({ hp: hpRaw, maxHp: maxRaw });
        } catch (_) {
            return null;
        }
    }

    function safeResolvePlayerPos(playerId, playerObj = null) {
        const inline = readInlinePlayerPos(playerObj);
        if (inline) return inline;
        if (typeof playerPosResolver !== 'function') return null;
        try {
            return normalizePos(playerPosResolver(playerId));
        } catch (_) {
            return null;
        }
    }

    function safeResolvePlayerMaxHp(playerId, playerObj = null) {
        const inline = readInlinePlayerHealth(playerObj);
        if (inline?.maxHp) return inline.maxHp;
        if (typeof playerMaxHpResolver !== 'function') return null;
        try {
            const val = Number(playerMaxHpResolver(playerId));
            return Number.isFinite(val) && val > 0 ? val : null;
        } catch (_) {
            return null;
        }
    }

    function safeResolvePlayerHealth(playerId, playerObj = null) {
        if (typeof playerHealthResolver === 'function') {
            try {
                const resolved = parseHealthSnapshot(playerHealthResolver(playerId));
                if (resolved) return resolved;
            } catch (_) {}
        }
        return readInlinePlayerHealth(playerObj);
    }

    function evictMapIfNeeded(map) {
        while (map.size > safeMaxEntries) {
            let oldestKey = null;
            let oldestTs = Infinity;
            for (const [key, entry] of map.entries()) {
                if (entry.updatedAt < oldestTs) {
                    oldestTs = entry.updatedAt;
                    oldestKey = key;
                }
            }
            if (oldestKey === null) break;
            map.delete(oldestKey);
        }
    }

    function evictIfNeeded() {
        evictMapIfNeeded(records);
    }

    function emitTransition(entry, prevState, attackerId, sourceNpcId) {
        const livePos = safeResolvePos(entry.npcId);
        if (livePos) entry.pos = livePos;
        const payload = {
            npcId: entry.npcId,
            targetType: 'npc',
            targetId: entry.npcId,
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

    function emitPlayerTransition(entry, prevState, attackerId, sourceNpcId, viewerId = null) {
        const livePos = safeResolvePlayerPos(entry.targetId);
        if (livePos) entry.pos = livePos;
        const payload = {
            npcId: `player:${entry.targetId}`,
            targetType: 'player',
            targetId: entry.targetId,
            prevState,
            state: entry.state,
            ratio: entry.maxHp > 0 ? Math.max(0, Math.min(1, entry.hp / entry.maxHp)) : 0,
            hp: entry.hp,
            maxHp: entry.maxHp,
            pos: entry.pos ? { ...entry.pos } : null,
            templateName: null,
            attackerId: attackerId ?? null,
            sourceNpcId: sourceNpcId ?? null,
            timestamp: entry.updatedAt,
        };
        if (viewerId !== null && viewerId !== undefined && viewerId !== '') {
            payload.isSelf = normalizePlayerId(viewerId) === entry.targetId;
        }
        if (typeof onTransition === 'function') {
            try { onTransition(payload); } catch (_) {}
        }
        events?.emit?.('viccs:mob:stateChanged', payload);
        return payload;
    }

    function hasActivePlayerGlyphs() {
        for (const entry of playerRecords.values()) {
            if (entry.state === MOB_STATES.WOUNDED || entry.state === MOB_STATES.CRITICAL) {
                return true;
            }
        }
        return false;
    }

    function buildGlyphForEntry(entry, { isPlayer = false, viewerId = null } = {}) {
        const glyph = {
            npcId: isPlayer ? `player:${entry.targetId}` : entry.npcId,
            targetType: isPlayer ? 'player' : 'npc',
            targetId: isPlayer ? entry.targetId : entry.npcId,
            state: entry.state,
            hp: entry.hp,
            maxHp: entry.maxHp,
            ratio: entry.maxHp > 0 ? Math.max(0, Math.min(1, entry.hp / entry.maxHp)) : 0,
            pos: entry.pos ? { ...entry.pos } : null,
            updatedAt: entry.updatedAt,
        };
        if (isPlayer && viewerId !== null && viewerId !== undefined && viewerId !== '') {
            glyph.isSelf = normalizePlayerId(viewerId) === entry.targetId;
        }
        return glyph;
    }

    function buildVisibleGlyphs(options = {}) {
        const viewerId = options?.viewerId ?? null;
        const excludeSelf = options?.excludeSelf === true;
        const hasViewer = viewerId !== null && viewerId !== undefined && viewerId !== '';
        const viewerKey = hasViewer ? normalizePlayerId(viewerId) : '';
        const out = [];
        for (const entry of records.values()) {
            if (entry.state === MOB_STATES.WOUNDED || entry.state === MOB_STATES.CRITICAL) {
                const livePos = safeResolvePos(entry.npcId);
                if (livePos) entry.pos = livePos;
                out.push(buildGlyphForEntry(entry, { isPlayer: false }));
            }
        }
        for (const entry of playerRecords.values()) {
            if (entry.state === MOB_STATES.WOUNDED || entry.state === MOB_STATES.CRITICAL) {
                const livePos = safeResolvePlayerPos(entry.targetId);
                if (livePos) entry.pos = livePos;
                if (excludeSelf && hasViewer && viewerKey === entry.targetId) continue;
                out.push(buildGlyphForEntry(entry, { isPlayer: true, viewerId: hasViewer ? viewerId : null }));
            }
        }
        return out;
    }

    function refreshPlayerPositions({ emit = true, viewers = null } = {}) {
        let active = 0;
        let updated = 0;
        let moved = 0;
        const refreshed = [];

        for (const entry of playerRecords.values()) {
            if (entry.state !== MOB_STATES.WOUNDED && entry.state !== MOB_STATES.CRITICAL) continue;
            active += 1;
            const prevPos = entry.pos;
            const livePos = safeResolvePlayerPos(entry.targetId);
            if (livePos) {
                const didMove = !prevPos
                    || prevPos.x !== livePos.x
                    || prevPos.y !== livePos.y
                    || prevPos.z !== livePos.z;
                entry.pos = livePos;
                updated += 1;
                if (didMove) moved += 1;
            }
            refreshed.push(buildGlyphForEntry(entry, { isPlayer: true }));
        }

        if (active === 0) {
            return { active: 0, updated: 0, moved: 0, entries: [] };
        }

        if (emit && moved > 0) {
            const ts = now();
            if (typeof onPositionRefresh === 'function') {
                try { onPositionRefresh(refreshed); } catch (_) {}
            }
            events?.emit?.('viccs:mob:positionsUpdated', { entries: refreshed, timestamp: ts });
            events?.emit?.('viccs:mob:stateChanged', {
                reason: 'position_refresh',
                targetType: 'player',
                entries: refreshed,
                timestamp: ts,
            });
            const targets = Array.isArray(viewers)
                ? viewers
                : (typeof listPlayers === 'function' ? (() => { try { return listPlayers(); } catch (_) { return null; } })() : null);
            if (Array.isArray(targets)) {
                for (const viewer of targets) {
                    if (!viewer || viewer.connected === false || typeof viewer.emit !== 'function') continue;
                    const vid = normalizePlayerId(viewer);
                    if (!vid) continue;
                    const viewerEntries = buildVisibleGlyphs({ viewerId: vid, excludeSelf: true });
                    try {
                        viewer.emit('viccs:ui:hud:mobGlyphs', JSON.stringify({ entries: viewerEntries }));
                    } catch (_) {}
                }
            }
        }

        return { active, updated, moved, entries: refreshed };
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

    function isCrossSourceDuplicatePlayerHit(playerKey, roundedAmount, source, ts) {
        if (!source || safeDedupeWindowMs <= 0) return false;
        const bucketKey = `${playerKey}|${roundedAmount}`;
        const prev = playerDedupeBuckets.get(bucketKey);
        if (prev && prev.source !== source && ts >= prev.ts && ts - prev.ts <= safeDedupeWindowMs) {
            return true;
        }
        playerDedupeBuckets.set(bucketKey, { source, ts });
        if (playerDedupeBuckets.size > 256) {
            const cutoff = ts - safeDedupeWindowMs;
            for (const [k, v] of playerDedupeBuckets.entries()) {
                if (v.ts < cutoff) playerDedupeBuckets.delete(k);
            }
        }
        return false;
    }

    function applyPlayerDamage(playerOrId, amount, meta = {}) {
        const key = normalizePlayerId(playerOrId);
        if (!key) return { tracked: false, transitioned: false };
        const playerObj = playerOrId && typeof playerOrId === 'object' ? playerOrId : null;
        const dmg = Math.max(0, Number(amount) || 0);
        const ts = now();
        const roundedDmg = Math.round(dmg * 10) / 10;

        if (meta.source && isCrossSourceDuplicatePlayerHit(key, roundedDmg, String(meta.source), ts)) {
            const existing = playerRecords.get(key);
            return {
                tracked: Boolean(existing),
                transitioned: false,
                duplicate: true,
                targetType: 'player',
                targetId: key,
                state: existing?.state ?? MOB_STATES.NORMAL,
                ratio: existing && existing.maxHp > 0 ? existing.hp / existing.maxHp : 1,
            };
        }

        let entry = playerRecords.get(key);
        const metaMax = Number.isFinite(Number(meta.maxHp)) && Number(meta.maxHp) > 0 ? Number(meta.maxHp) : null;
        const metaHp = Number.isFinite(Number(meta.hp)) && Number(meta.hp) >= 0 ? Number(meta.hp) : null;
        const resolvedHealth = safeResolvePlayerHealth(key, playerObj);
        const resolvedMax = metaMax === null ? (resolvedHealth?.maxHp ?? safeResolvePlayerMaxHp(key, playerObj)) : null;
        const metaPos = normalizePos(meta.pos);

        if (!entry) {
            const initMax = Math.max(1, metaMax || resolvedMax || safeDefaultMaxHp);
            const initHp = metaHp !== null
                ? Math.min(initMax, metaHp)
                : (resolvedHealth?.hp !== null && resolvedHealth?.hp !== undefined
                    ? Math.min(initMax, Math.max(0, resolvedHealth.hp + dmg))
                    : initMax);
            entry = {
                targetType: 'player',
                targetId: key,
                hp: initHp,
                maxHp: initMax,
                maxHpFromDefault: metaMax === null && resolvedMax === null,
                state: MOB_STATES.NORMAL,
                pos: metaPos || safeResolvePlayerPos(key, playerObj) || null,
                updatedAt: ts,
            };
            playerRecords.set(key, entry);
            evictMapIfNeeded(playerRecords);
        } else if (metaMax !== null) {
            entry.maxHp = metaMax;
            entry.maxHpFromDefault = false;
        } else if (entry.maxHpFromDefault && resolvedMax !== null) {
            const dmgTaken = Math.max(0, entry.maxHp - entry.hp);
            entry.maxHp = resolvedMax;
            entry.hp = Math.max(0, resolvedMax - dmgTaken);
            entry.maxHpFromDefault = false;
        } else if (resolvedHealth?.maxHp && resolvedHealth.maxHp !== entry.maxHp) {
            entry.maxHp = resolvedHealth.maxHp;
            entry.maxHpFromDefault = false;
        }

        if (metaPos) {
            entry.pos = metaPos;
        } else {
            const livePos = safeResolvePlayerPos(key, playerObj);
            if (livePos) entry.pos = livePos;
        }

        const prevState = entry.state;
        const afterDmg = Math.max(0, entry.hp - dmg);
        if (metaHp !== null) {
            entry.hp = Math.max(0, Math.min(entry.maxHp, metaHp));
        } else if (resolvedHealth && resolvedHealth.hp !== null && resolvedHealth.hp <= entry.maxHp && resolvedHealth.hp < afterDmg) {
            entry.hp = Math.max(0, resolvedHealth.hp);
        } else {
            entry.hp = afterDmg;
        }
        entry.updatedAt = ts;

        const ratio = entry.maxHp > 0 ? entry.hp / entry.maxHp : 0;
        const nextState = computeNextMobState(prevState, ratio, thresholds);
        entry.state = nextState;

        if (nextState !== prevState) {
            const transition = emitPlayerTransition(entry, prevState, meta.attackerId ?? null, meta.sourceNpcId ?? null);
            return { tracked: true, transitioned: true, transition, targetType: 'player', targetId: key, state: nextState, ratio };
        }
        return { tracked: true, transitioned: false, targetType: 'player', targetId: key, state: nextState, ratio };
    }

    function setPlayerHealth(playerOrId, hp, maxHp = undefined, meta = {}) {
        const key = normalizePlayerId(playerOrId);
        if (!key) return { tracked: false, transitioned: false };
        const playerObj = playerOrId && typeof playerOrId === 'object' ? playerOrId : null;
        const ts = now();

        let entry = playerRecords.get(key);
        const explicitMax = Number.isFinite(Number(maxHp)) && Number(maxHp) > 0 ? Number(maxHp) : null;
        if (!entry) {
            const resolvedMax = explicitMax === null ? safeResolvePlayerMaxHp(key, playerObj) : null;
            const initMax = Math.max(1, explicitMax || resolvedMax || Number(hp) || safeDefaultMaxHp);
            entry = {
                targetType: 'player',
                targetId: key,
                hp: initMax,
                maxHp: initMax,
                maxHpFromDefault: explicitMax === null && resolvedMax === null,
                state: MOB_STATES.NORMAL,
                pos: null,
                updatedAt: ts,
            };
            playerRecords.set(key, entry);
            evictMapIfNeeded(playerRecords);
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
        } else {
            const livePos = safeResolvePlayerPos(key, playerObj);
            if (livePos) entry.pos = livePos;
        }

        const ratio = entry.maxHp > 0 ? entry.hp / entry.maxHp : 0;
        const nextState = meta.allowRevive && prevState === MOB_STATES.DEAD && ratio > 0
            ? computeNextMobState(MOB_STATES.NORMAL, ratio, thresholds)
            : computeNextMobState(prevState, ratio, thresholds);
        entry.state = nextState;

        if (nextState !== prevState) {
            const transition = emitPlayerTransition(entry, prevState, meta.attackerId ?? null, meta.sourceNpcId ?? null);
            return { tracked: true, transitioned: true, transition, targetType: 'player', targetId: key, state: nextState, ratio };
        }
        return { tracked: true, transitioned: false, targetType: 'player', targetId: key, state: nextState, ratio };
    }

    function markPlayerDead(playerOrId, meta = {}) {
        const key = normalizePlayerId(playerOrId);
        if (!key) return { tracked: false, transitioned: false };
        const playerObj = playerOrId && typeof playerOrId === 'object' ? playerOrId : null;
        const ts = now();

        let entry = playerRecords.get(key);
        if (!entry) {
            const resolvedMax = safeResolvePlayerMaxHp(key, playerObj);
            entry = {
                targetType: 'player',
                targetId: key,
                hp: 0,
                maxHp: Math.max(1, resolvedMax || safeDefaultMaxHp),
                maxHpFromDefault: resolvedMax === null,
                state: MOB_STATES.NORMAL,
                pos: normalizePos(meta.pos) || safeResolvePlayerPos(key, playerObj) || null,
                updatedAt: ts,
            };
            playerRecords.set(key, entry);
            evictMapIfNeeded(playerRecords);
        }

        const prevState = entry.state;
        entry.hp = 0;
        entry.state = MOB_STATES.DEAD;
        entry.updatedAt = ts;
        const metaPos = normalizePos(meta.pos);
        if (metaPos) {
            entry.pos = metaPos;
        } else {
            const livePos = safeResolvePlayerPos(key, playerObj);
            if (livePos) entry.pos = livePos;
        }

        let transition = null;
        const transitioned = prevState !== MOB_STATES.DEAD;
        if (transitioned) {
            transition = emitPlayerTransition(entry, prevState, meta.attackerId ?? null, meta.sourceNpcId ?? null);
        }
        return {
            tracked: true,
            transitioned,
            transition,
            targetType: 'player',
            targetId: key,
            state: MOB_STATES.DEAD,
            ratio: 0,
        };
    }

    function revivePlayer(playerOrId, meta = {}) {
        const key = normalizePlayerId(playerOrId);
        if (!key) return { tracked: false, transitioned: false };
        const playerObj = playerOrId && typeof playerOrId === 'object' ? playerOrId : null;
        const existing = playerRecords.get(key);
        const resolvedMax = Number.isFinite(Number(meta.maxHp)) && Number(meta.maxHp) > 0
            ? Number(meta.maxHp)
            : (safeResolvePlayerMaxHp(key, playerObj) ?? existing?.maxHp ?? safeDefaultMaxHp);
        const nextHp = Number.isFinite(Number(meta.hp)) && Number(meta.hp) > 0
            ? Math.min(resolvedMax, Number(meta.hp))
            : resolvedMax;
        return setPlayerHealth(key, nextHp, resolvedMax, { ...meta, allowRevive: true });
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
        for (const key of [...playerRecords.keys()]) {
            const entry = playerRecords.get(key);
            if (!entry) continue;
            const livePos = safeResolvePlayerPos(key);
            if (livePos) entry.pos = livePos;
            const resolvedHealth = safeResolvePlayerHealth(key);
            if (!resolvedHealth) continue;

            const nextMax = resolvedHealth.maxHp ?? safeResolvePlayerMaxHp(key) ?? undefined;
            if (resolvedHealth.hp !== null) {
                synced += 1;
                if (resolvedHealth.hp <= 0) {
                    const res = markPlayerDead(key);
                    if (res.transitioned) transitioned += 1;
                    continue;
                }
                const res = setPlayerHealth(key, resolvedHealth.hp, nextMax, { allowRevive: true });
                if (res.transitioned) transitioned += 1;
            } else if (nextMax !== undefined && entry.maxHp !== nextMax) {
                const res = setPlayerHealth(key, entry.hp, nextMax);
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
        for (const [key, entry] of playerRecords.entries()) {
            if (entry.updatedAt <= cutoff) {
                playerRecords.delete(key);
                removed += 1;
            }
        }
        if (playerDedupeBuckets.size > 0 && safeDedupeWindowMs > 0) {
            const dedupeCutoff = now() - safeDedupeWindowMs;
            for (const [key, bucket] of playerDedupeBuckets.entries()) {
                if (bucket.ts < dedupeCutoff) playerDedupeBuckets.delete(key);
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
        const playerDamageHandler = (victim, amount, sourceNpcId, enemyIdOrMeta) => {
            const meta = enemyIdOrMeta && typeof enemyIdOrMeta === 'object' ? enemyIdOrMeta : null;
            const attackerId = meta
                ? (normalizePlayerId(meta.attackerPlayerId ?? meta.sourcePlayer ?? meta.attacker) || null)
                : null;
            applyPlayerDamage(victim, amount, {
                source: 'playerDamaged',
                attackerId,
                sourceNpcId: sourceNpcId ?? null,
                maxHp: meta?.maxHp,
                hp: meta?.hp,
                pos: meta?.pos,
            });
        };
        const pvpDamageHandler = (payload) => {
            if (!payload || typeof payload !== 'object') return;
            const victim = payload.victim ?? payload.target ?? payload.victimId;
            const amount = payload.amount ?? payload.damage;
            const attacker = payload.attacker ?? payload.attackerPlayerId ?? payload.sourcePlayer ?? null;
            applyPlayerDamage(victim, amount, {
                source: 'pvpDamage',
                attackerId: normalizePlayerId(attacker) || null,
                sourceNpcId: null,
                maxHp: payload.maxHp,
                hp: payload.hp,
                pos: payload.pos,
            });
        };
        const playerDiedHandler = (player, killer) => {
            const attackerId = normalizePlayerId(killer) || null;
            markPlayerDead(player, { attackerId });
        };
        const playerRevivedHandler = (payload) => {
            const target = payload?.player ?? payload?.playerId ?? payload;
            revivePlayer(target, {
                hp: payload?.hp,
                maxHp: payload?.maxHp,
                pos: payload?.pos,
            });
        };
        const playerHealedHandler = (payload) => {
            const target = payload?.player ?? payload?.playerId ?? payload;
            revivePlayer(target, {
                hp: payload?.hp,
                maxHp: payload?.maxHp,
                pos: payload?.pos,
            });
        };

        targetEvents.on('npcDamaged', damageHandler);
        targetEvents.on('npcDied', diedHandler);
        targetEvents.on('playerDamaged', playerDamageHandler);
        targetEvents.on('viccs:combat:pvpDamage', pvpDamageHandler);
        targetEvents.on('playerDied', playerDiedHandler);
        targetEvents.on('viccs:admin:playerRevived', playerRevivedHandler);
        targetEvents.on('viccs:admin:playerHealed', playerHealedHandler);

        let disposed = false;
        const dispose = () => {
            if (disposed) return;
            disposed = true;
            try {
                targetEvents.off?.('npcDamaged', damageHandler);
                targetEvents.off?.('npcDied', diedHandler);
                targetEvents.off?.('playerDamaged', playerDamageHandler);
                targetEvents.off?.('viccs:combat:pvpDamage', pvpDamageHandler);
                targetEvents.off?.('playerDied', playerDiedHandler);
                targetEvents.off?.('viccs:admin:playerRevived', playerRevivedHandler);
                targetEvents.off?.('viccs:admin:playerHealed', playerHealedHandler);
            } finally {
                if (attachedDisposers.get(targetEvents) === dispose) {
                    attachedDisposers.delete(targetEvents);
                }
            }
        };
        attachedDisposers.set(targetEvents, dispose);
        return dispose;
    }

    function startPlayerPosSyncTimer(intervalMs = safePlayerPosSyncIntervalMs) {
        if (playerPosSyncTimer) return;
        const safeInterval = Math.max(100, Math.trunc(Number(intervalMs) || safePlayerPosSyncIntervalMs));
        playerPosSyncTimer = setInterval(() => {
            if (hasActivePlayerGlyphs()) {
                refreshPlayerPositions({ emit: true });
            }
        }, safeInterval);
        if (typeof playerPosSyncTimer.unref === 'function') playerPosSyncTimer.unref();
    }

    function stopPlayerPosSyncTimer() {
        if (playerPosSyncTimer) {
            clearInterval(playerPosSyncTimer);
            playerPosSyncTimer = null;
        }
    }

    function startPruneTimer(intervalMs = 30_000) {
        if (!pruneTimer) {
            const safeInterval = Math.max(5_000, Math.trunc(Number(intervalMs) || 30_000));
            pruneTimer = setInterval(pruneExpired, safeInterval);
            if (typeof pruneTimer.unref === 'function') pruneTimer.unref();
        }
        startPlayerPosSyncTimer();
    }

    function stopPruneTimer() {
        if (pruneTimer) {
            clearInterval(pruneTimer);
            pruneTimer = null;
        }
        stopPlayerPosSyncTimer();
    }

    function stop() {
        stopPruneTimer();
        const disposers = [...attachedDisposers.values()];
        attachedDisposers.clear();
        for (const dispose of disposers) {
            try { dispose(); } catch (_) {}
        }
    }

    function setResolvers({
        resolveNpcPos: nextPos,
        resolveNpcMaxHp: nextMaxHp,
        resolveNpcHealth: nextHealth,
        resolvePlayerPos: nextPlayerPos,
        resolvePlayerMaxHp: nextPlayerMaxHp,
        resolvePlayerHealth: nextPlayerHealth,
    } = {}) {
        if (nextPos !== undefined) {
            posResolver = typeof nextPos === 'function' ? nextPos : null;
        }
        if (nextMaxHp !== undefined) {
            maxHpResolver = typeof nextMaxHp === 'function' ? nextMaxHp : null;
        }
        if (nextHealth !== undefined) {
            healthResolver = typeof nextHealth === 'function' ? nextHealth : null;
        }
        if (nextPlayerPos !== undefined) {
            playerPosResolver = typeof nextPlayerPos === 'function' ? nextPlayerPos : null;
        }
        if (nextPlayerMaxHp !== undefined) {
            playerMaxHpResolver = typeof nextPlayerMaxHp === 'function' ? nextPlayerMaxHp : null;
        }
        if (nextPlayerHealth !== undefined) {
            playerHealthResolver = typeof nextPlayerHealth === 'function' ? nextPlayerHealth : null;
        }
    }

    return Object.freeze({
        MOB_STATES,
        DEFAULT_THRESHOLDS,
        registerNpc,
        applyDamage,
        setHealth,
        markDead,
        applyPlayerDamage,
        setPlayerHealth,
        markPlayerDead,
        revivePlayer,
        emitPlayerTransition,
        refreshPlayerPositions,
        syncActiveMobs,
        pruneExpired,
        attachEvents,
        startPlayerPosSyncTimer,
        stopPlayerPosSyncTimer,
        startPruneTimer,
        stopPruneTimer,
        stop,
        setResolvers,
        remove: (npcId) => records.delete(normalizeNpcId(npcId)),
        removePlayer: (playerOrId) => playerRecords.delete(normalizePlayerId(playerOrId)),
        clear: () => {
            records.clear();
            playerRecords.clear();
            playerDedupeBuckets.clear();
        },
        size: () => records.size,
        playerSize: () => playerRecords.size,
        getState: (npcId) => {
            const entry = records.get(normalizeNpcId(npcId));
            return entry ? entry.state : null;
        },
        getEntry: (npcId) => {
            const entry = records.get(normalizeNpcId(npcId));
            return entry ? { ...entry, pos: entry.pos ? { ...entry.pos } : null } : null;
        },
        getPlayerState: (playerOrId) => {
            const entry = playerRecords.get(normalizePlayerId(playerOrId));
            return entry ? entry.state : null;
        },
        getPlayerEntry: (playerOrId) => {
            const entry = playerRecords.get(normalizePlayerId(playerOrId));
            return entry ? { ...entry, pos: entry.pos ? { ...entry.pos } : null } : null;
        },
        getVisibleGlyphs: (options) => buildVisibleGlyphs(options),
    });
}

module.exports = {
    createMobHealthStateTracker,
    computeNextMobState,
    MOB_STATES,
    DEFAULT_THRESHOLDS,
};
