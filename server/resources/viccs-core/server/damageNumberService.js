// ===============================================================
// VICCS Accio - Floating Damage Number Service (Server-Authoritative)
// File: server/damageNumberService.js
// Description: Listens to npcDamaged and playerDamaged, enforces
//              per-player anti-spam rate caps, detects critical hits,
//              and emits 'viccs:ui:hud:damageNumber' strictly to
//              authorized recipients.
// ===============================================================

'use strict';

const EVENT_DAMAGE_NUMBER = 'viccs:ui:hud:damageNumber';
const DEFAULT_CRIT_THRESHOLD = 45;
const DEFAULT_MAX_EVENTS_PER_SEC = 20;
const DEFAULT_NEARBY_RADIUS_CM = 2500;
const RATE_WINDOW_MS = 1000;
const MIN_SIZE = 0.6;
const MAX_SIZE = 1.8;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const DEFAULT_DAMAGE_NUMBER_PREFS = Object.freeze({
    enabled: true,
    size: 1.0,
    color: '#F5D276',
    critColor: '#FF5A5F',
    incomingColor: '#E06C75',
    showIncoming: true,
});

function toFiniteNumber(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function normalizeHexColor(value, fallback) {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    if (!HEX_COLOR_RE.test(trimmed)) return fallback;
    return trimmed.toUpperCase();
}

function normalizeDamageNumberPrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const sizeNum = toFiniteNumber(src.size);
    const size = sizeNum === null
        ? DEFAULT_DAMAGE_NUMBER_PREFS.size
        : Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(sizeNum * 100) / 100));

    return {
        enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_DAMAGE_NUMBER_PREFS.enabled,
        size,
        color: normalizeHexColor(src.color, DEFAULT_DAMAGE_NUMBER_PREFS.color),
        critColor: normalizeHexColor(src.critColor, DEFAULT_DAMAGE_NUMBER_PREFS.critColor),
        incomingColor: normalizeHexColor(src.incomingColor, DEFAULT_DAMAGE_NUMBER_PREFS.incomingColor),
        showIncoming: typeof src.showIncoming === 'boolean' ? src.showIncoming : DEFAULT_DAMAGE_NUMBER_PREFS.showIncoming,
    };
}

function normalizePos(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = toFiniteNumber(raw.x);
    const y = toFiniteNumber(raw.y);
    const z = toFiniteNumber(raw.z);
    if (x === null || y === null || z === null) return null;
    return { x, y, z };
}

function extractEntityId(entityOrId) {
    if (entityOrId === null || entityOrId === undefined) return null;
    if (typeof entityOrId === 'object') {
        if (typeof entityOrId.getId === 'function') {
            try {
                const id = entityOrId.getId();
                if (id !== null && id !== undefined && id !== '') return id;
            } catch (_) {}
        }
        if (entityOrId.id !== null && entityOrId.id !== undefined && entityOrId.id !== '') {
            return entityOrId.id;
        }
        if (entityOrId.playerId !== null && entityOrId.playerId !== undefined && entityOrId.playerId !== '') {
            return entityOrId.playerId;
        }
        if (entityOrId.npcId !== null && entityOrId.npcId !== undefined && entityOrId.npcId !== '') {
            return entityOrId.npcId;
        }
        return null;
    }
    if (typeof entityOrId === 'number') return Number.isFinite(entityOrId) ? entityOrId : null;
    if (typeof entityOrId === 'string') {
        const trimmed = entityOrId.trim();
        return trimmed ? trimmed : null;
    }
    return null;
}

function readEntityPos(entity) {
    if (!entity || typeof entity !== 'object') return null;
    try {
        const raw = typeof entity.getPosition === 'function' ? entity.getPosition() : entity.position;
        return normalizePos(raw);
    } catch (_) {
        return null;
    }
}

function defaultListPlayers() {
    try {
        if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getAll === 'function') {
            const all = PlayerManager.getAll();
            return Array.isArray(all) ? all : [];
        }
    } catch (_) {}
    return [];
}

function isSameId(a, b) {
    if (a === null || a === undefined || b === null || b === undefined) return false;
    return String(a) === String(b);
}

function createDamageNumberService({
    events = typeof Events !== 'undefined' ? Events : null,
    resolveNpcPos = null,
    resolvePlayerPos = null,
    listPlayers = null,
    resolvePlayer = null,
    now = () => Date.now(),
    logger = null,
    critThreshold = DEFAULT_CRIT_THRESHOLD,
    maxEventsPerSecond = DEFAULT_MAX_EVENTS_PER_SEC,
    nearbyRadiusCm = DEFAULT_NEARBY_RADIUS_CM,
    emitNearbyDealt = false,
} = {}) {
    const safeCritThreshold = Math.max(1, Number(critThreshold) || DEFAULT_CRIT_THRESHOLD);
    const safeMaxPerSec = Math.max(1, Math.trunc(Number(maxEventsPerSecond) || DEFAULT_MAX_EVENTS_PER_SEC));
    const safeNearbyRadiusCm = Math.max(0, Number(nearbyRadiusCm) || DEFAULT_NEARBY_RADIUS_CM);
    const allowNearbyDealt = Boolean(emitNearbyDealt);

    const attachedDisposers = new Map();
    const rateBuckets = new Map();
    let seq = 0;
    let emittedCount = 0;
    let droppedCount = 0;

    function logWarn(msg) {
        if (!logger) return;
        try {
            if (typeof logger.warn === 'function') logger.warn(msg);
            else if (typeof logger === 'function') logger(msg);
        } catch (_) {}
    }

    function getPlayersArray() {
        try {
            const fn = typeof listPlayers === 'function' ? listPlayers : defaultListPlayers;
            const all = fn();
            return Array.isArray(all) ? all : [];
        } catch (_) {
            return [];
        }
    }

    function findPlayer(playerOrId) {
        if (playerOrId === null || playerOrId === undefined) return null;
        if (typeof playerOrId === 'object' && typeof playerOrId.emit === 'function') {
            return playerOrId;
        }
        const id = extractEntityId(playerOrId);
        if (id === null) return null;

        if (typeof resolvePlayer === 'function') {
            try {
                const found = resolvePlayer(id);
                if (found && typeof found.emit === 'function') return found;
            } catch (_) {}
        }

        try {
            if (typeof PlayerManager !== 'undefined' && typeof PlayerManager.getById === 'function') {
                const numId = Number(id);
                const found = PlayerManager.getById(Number.isFinite(numId) ? numId : id);
                if (found && typeof found.emit === 'function') return found;
            }
        } catch (_) {}

        const all = getPlayersArray();
        for (const candidate of all) {
            if (!candidate) continue;
            if (isSameId(extractEntityId(candidate), id)) {
                return candidate;
            }
        }
        return null;
    }

    function safeResolveNpcPos(npcId) {
        if (typeof resolveNpcPos === 'function') {
            try {
                const pos = normalizePos(resolveNpcPos(npcId));
                if (pos) return pos;
            } catch (_) {}
        }
        try {
            if (typeof NPC !== 'undefined' && typeof NPC.getById === 'function') {
                const numId = Number(npcId);
                if (Number.isFinite(numId)) {
                    const pos = readEntityPos(NPC.getById(numId));
                    if (pos) return pos;
                }
            }
        } catch (_) {}
        return null;
    }

    function safeResolvePlayerPos(playerOrId) {
        if (playerOrId && typeof playerOrId === 'object') {
            const direct = readEntityPos(playerOrId);
            if (direct) return direct;
        }
        const id = extractEntityId(playerOrId);
        if (typeof resolvePlayerPos === 'function') {
            try {
                const pos = normalizePos(resolvePlayerPos(id !== null ? id : playerOrId));
                if (pos) return pos;
            } catch (_) {}
        }
        const resolved = findPlayer(playerOrId);
        if (resolved) {
            const pos = readEntityPos(resolved);
            if (pos) return pos;
        }
        return null;
    }

    function consumeRateSlot(playerKey, ts) {
        const key = String(playerKey);
        const cutoff = ts - RATE_WINDOW_MS;
        let bucket = rateBuckets.get(key);
        if (!bucket) {
            bucket = [];
            rateBuckets.set(key, bucket);
        }
        while (bucket.length > 0 && bucket[0] <= cutoff) {
            bucket.shift();
        }
        if (bucket.length >= safeMaxPerSec) {
            droppedCount += 1;
            return false;
        }
        bucket.push(ts);
        return true;
    }

    function nextId() {
        seq += 1;
        return `dmg_${seq}`;
    }

    function roundAmount(amount) {
        return Math.round(amount * 10) / 10;
    }

    function detectCrit(amount, meta) {
        if (meta && typeof meta === 'object') {
            if (meta.crit === true || meta.isCrit === true || meta.critical === true) return true;
            if (meta.crit === false || meta.isCrit === false || meta.critical === false) return false;
        }
        return amount >= safeCritThreshold;
    }

    function sendToPlayer(player, payload, ts) {
        if (!player || player.connected === false || typeof player.emit !== 'function') return false;
        const pid = extractEntityId(player);
        const rateKey = pid !== null ? pid : player;
        if (!consumeRateSlot(rateKey, ts)) return false;
        try {
            player.emit(EVENT_DAMAGE_NUMBER, JSON.stringify(payload));
            emittedCount += 1;
            return true;
        } catch (err) {
            logWarn(`[damageNumberService] emit failed: ${err?.message || err}`);
            return false;
        }
    }

    function buildPayload({ kind, targetType, targetId, amount, crit, pos, ts }) {
        return {
            id: nextId(),
            kind,
            incoming: kind === 'incoming',
            targetType,
            targetId,
            amount: roundAmount(amount),
            crit: Boolean(crit),
            pos: pos ? { x: pos.x, y: pos.y, z: pos.z } : null,
            ts,
        };
    }

    function emitNearby(pos, basePayload, excludeIds, ts) {
        if (!allowNearbyDealt || !pos || safeNearbyRadiusCm <= 0) return 0;
        let sent = 0;
        const all = getPlayersArray();
        for (const candidate of all) {
            if (!candidate || candidate.connected === false) continue;
            const cid = extractEntityId(candidate);
            if (cid === null) continue;
            if (excludeIds.some((exId) => isSameId(exId, cid))) continue;
            const cPos = safeResolvePlayerPos(candidate);
            if (!cPos) continue;
            const distCm = Math.hypot(cPos.x - pos.x, cPos.y - pos.y, cPos.z - pos.z);
            if (!Number.isFinite(distCm) || distCm > safeNearbyRadiusCm) continue;
            const payload = { ...basePayload, id: nextId() };
            if (sendToPlayer(candidate, payload, ts)) sent += 1;
        }
        return sent;
    }

    function handleNpcDamaged(npcId, attackerId, amount, sourceNpcIdOrMeta, maybeMeta) {
        const dmg = toFiniteNumber(amount);
        if (dmg === null || dmg <= 0) return { emitted: 0, reason: 'invalid_amount' };

        const cleanNpcId = extractEntityId(npcId);
        if (cleanNpcId === null) return { emitted: 0, reason: 'missing_npc' };

        const meta = (maybeMeta && typeof maybeMeta === 'object')
            ? maybeMeta
            : (sourceNpcIdOrMeta && typeof sourceNpcIdOrMeta === 'object' ? sourceNpcIdOrMeta : null);

        const ts = now();
        const crit = detectCrit(dmg, meta);
        const pos = normalizePos(meta?.pos) || normalizePos(meta?.targetPos) || safeResolveNpcPos(cleanNpcId);
        const attacker = findPlayer(attackerId);
        const attackerKey = extractEntityId(attacker) ?? extractEntityId(attackerId);

        let sent = 0;
        const payload = buildPayload({
            kind: 'dealt',
            targetType: 'npc',
            targetId: cleanNpcId,
            amount: dmg,
            crit,
            pos,
            ts,
        });

        if (attacker && sendToPlayer(attacker, payload, ts)) {
            sent += 1;
        }

        if (allowNearbyDealt && pos) {
            sent += emitNearby(pos, payload, attackerKey !== null ? [attackerKey] : [], ts);
        }

        return { emitted: sent, crit, targetType: 'npc', targetId: cleanNpcId };
    }

    function handlePlayerDamaged(victim, attacker, amount, info) {
        const dmg = toFiniteNumber(amount);
        if (dmg === null || dmg <= 0) return { emitted: 0, reason: 'invalid_amount' };

        const meta = info && typeof info === 'object' ? info : null;
        const victimPlayer = findPlayer(victim);
        const victimId = extractEntityId(victimPlayer) ?? extractEntityId(victim);
        if (victimId === null && !victimPlayer) return { emitted: 0, reason: 'missing_victim' };

        const attackerPlayer = findPlayer(attacker);
        const attackerId = extractEntityId(attackerPlayer) ?? extractEntityId(attacker);

        const ts = now();
        const crit = detectCrit(dmg, meta);
        const pos = normalizePos(meta?.pos)
            || normalizePos(meta?.targetPos)
            || safeResolvePlayerPos(victimPlayer || victimId);

        let sent = 0;

        if (victimPlayer) {
            const incomingPayload = buildPayload({
                kind: 'incoming',
                targetType: 'player',
                targetId: victimId,
                amount: dmg,
                crit,
                pos,
                ts,
            });
            if (sendToPlayer(victimPlayer, incomingPayload, ts)) {
                sent += 1;
            }
        }

        const isSelfDamage = attackerId !== null && victimId !== null && isSameId(attackerId, victimId);
        if (attackerPlayer && !isSelfDamage) {
            const dealtPayload = buildPayload({
                kind: 'dealt',
                targetType: 'player',
                targetId: victimId,
                amount: dmg,
                crit,
                pos,
                ts,
            });
            if (sendToPlayer(attackerPlayer, dealtPayload, ts)) {
                sent += 1;
            }
            if (allowNearbyDealt && pos) {
                sent += emitNearby(pos, dealtPayload, [victimId, attackerId], ts);
            }
        } else if (allowNearbyDealt && pos && !isSelfDamage) {
            const nearbyPayload = buildPayload({
                kind: 'dealt',
                targetType: 'player',
                targetId: victimId,
                amount: dmg,
                crit,
                pos,
                ts,
            });
            sent += emitNearby(pos, nearbyPayload, [victimId, attackerId].filter((v) => v !== null), ts);
        }

        return { emitted: sent, crit, targetType: 'player', targetId: victimId };
    }

    function attachEvents(targetEvents = events) {
        if (!targetEvents || typeof targetEvents.on !== 'function') return () => {};
        const prevDispose = attachedDisposers.get(targetEvents);
        if (prevDispose) {
            try { prevDispose(); } catch (_) {}
        }

        const onNpcDamaged = (npcId, attackerId, amount, sourceNpcId, meta) => {
            handleNpcDamaged(npcId, attackerId, amount, sourceNpcId, meta);
        };
        const onPlayerDamaged = (victim, attacker, amount, info) => {
            handlePlayerDamaged(victim, attacker, amount, info);
        };

        targetEvents.on('npcDamaged', onNpcDamaged);
        targetEvents.on('playerDamaged', onPlayerDamaged);

        let disposed = false;
        const dispose = () => {
            if (disposed) return;
            disposed = true;
            try {
                if (typeof targetEvents.off === 'function') {
                    targetEvents.off('npcDamaged', onNpcDamaged);
                    targetEvents.off('playerDamaged', onPlayerDamaged);
                }
            } finally {
                if (attachedDisposers.get(targetEvents) === dispose) {
                    attachedDisposers.delete(targetEvents);
                }
            }
        };
        attachedDisposers.set(targetEvents, dispose);
        return dispose;
    }

    function detach() {
        for (const dispose of [...attachedDisposers.values()]) {
            try { dispose(); } catch (_) {}
        }
        attachedDisposers.clear();
    }

    function stop() {
        detach();
        rateBuckets.clear();
    }

    function getStats() {
        return {
            attachedCount: attachedDisposers.size,
            emittedCount,
            droppedCount,
            trackedPlayers: rateBuckets.size,
            critThreshold: safeCritThreshold,
            maxEventsPerSecond: safeMaxPerSec,
            nearbyRadiusCm: safeNearbyRadiusCm,
            emitNearbyDealt: allowNearbyDealt,
        };
    }

    return Object.freeze({
        EVENT_DAMAGE_NUMBER,
        DEFAULT_DAMAGE_NUMBER_PREFS,
        attachEvents,
        detach,
        stop,
        handleNpcDamaged,
        handlePlayerDamaged,
        normalizePrefs: normalizeDamageNumberPrefs,
        getStats,
    });
}

module.exports = {
    EVENT_DAMAGE_NUMBER,
    DEFAULT_DAMAGE_NUMBER_PREFS,
    normalizeDamageNumberPrefs,
    createDamageNumberService,
};
