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
const DEFAULT_NPC_CRIT_RATIO = 0.18;
const DEFAULT_PLAYER_CRIT_RATIO = 0.20;
const DEFAULT_FALLBACK_NPC_CRIT_THRESHOLD = 55;
const DEFAULT_FALLBACK_PLAYER_CRIT_THRESHOLD = 25;
const DEFAULT_DEDUPE_WINDOW_MS = 40;
const DEFAULT_ANOMALY_CEILING_MIN = 10000;
const ANOMALY_ID_MIN = 1e6;
const ANOMALY_LOG_THROTTLE_MS = 5000;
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

function readEntityMaxHp(entity) {
    if (!entity || typeof entity !== 'object') return null;
    try {
        const raw = typeof entity.getMaxHealth === 'function'
            ? entity.getMaxHealth()
            : (entity.maxHealth ?? entity.maxHp ?? null);
        const n = toFiniteNumber(raw);
        return n !== null && n > 0 ? n : null;
    } catch (_) {
        return null;
    }
}

function createDamageNumberService({
    events = typeof Events !== 'undefined' ? Events : null,
    resolveNpcPos = null,
    resolvePlayerPos = null,
    resolveNpcMaxHp = null,
    resolvePlayerMaxHp = null,
    listPlayers = null,
    resolvePlayer = null,
    now = () => Date.now(),
    logger = null,
    critThreshold = undefined,
    npcCritRatio = DEFAULT_NPC_CRIT_RATIO,
    playerCritRatio = DEFAULT_PLAYER_CRIT_RATIO,
    fallbackNpcCritThreshold = undefined,
    fallbackPlayerCritThreshold = DEFAULT_FALLBACK_PLAYER_CRIT_THRESHOLD,
    dedupeWindowMs = DEFAULT_DEDUPE_WINDOW_MS,
    maxEventsPerSecond = DEFAULT_MAX_EVENTS_PER_SEC,
    nearbyRadiusCm = DEFAULT_NEARBY_RADIUS_CM,
    emitNearbyDealt = false,
} = {}) {
    const resolvedFallbackNpcCrit = fallbackNpcCritThreshold !== undefined
        ? fallbackNpcCritThreshold
        : (critThreshold !== undefined ? critThreshold : DEFAULT_FALLBACK_NPC_CRIT_THRESHOLD);
    const safeFallbackNpcCrit = Math.max(1, Number(resolvedFallbackNpcCrit) || DEFAULT_FALLBACK_NPC_CRIT_THRESHOLD);
    const safeFallbackPlayerCrit = Math.max(1, Number(fallbackPlayerCritThreshold) || DEFAULT_FALLBACK_PLAYER_CRIT_THRESHOLD);
    const safeNpcCritRatio = Math.max(0.01, Math.min(1, Number(npcCritRatio) || DEFAULT_NPC_CRIT_RATIO));
    const safePlayerCritRatio = Math.max(0.01, Math.min(1, Number(playerCritRatio) || DEFAULT_PLAYER_CRIT_RATIO));
    const rawDedupeNum = Number(dedupeWindowMs);
    const safeDedupeWindowMs = Number.isFinite(rawDedupeNum) ? Math.max(0, Math.trunc(rawDedupeNum)) : DEFAULT_DEDUPE_WINDOW_MS;
    const safeMaxPerSec = Math.max(1, Math.trunc(Number(maxEventsPerSecond) || DEFAULT_MAX_EVENTS_PER_SEC));
    const safeNearbyRadiusCm = Math.max(0, Number(nearbyRadiusCm) || DEFAULT_NEARBY_RADIUS_CM);
    const allowNearbyDealt = Boolean(emitNearbyDealt);

    const attachedDisposers = new Map();
    const rateBuckets = new Map();
    const dedupeBuckets = new Map();
    const pvpCrossDedupeBuckets = new Map();
    const anomalyLogTimes = new Map();
    let seq = 0;
    let emittedCount = 0;
    let droppedCount = 0;
    let droppedAnomalies = 0;
    let droppedDuplicates = 0;

    function logWarn(msg) {
        if (!logger) return;
        try {
            if (typeof logger.warn === 'function') logger.warn(msg);
            else if (typeof logger === 'function') logger(msg);
        } catch (_) {}
    }

    function recordAnomaly(key, msg, ts) {
        droppedAnomalies += 1;
        const lastLogged = anomalyLogTimes.get(key);
        if (lastLogged === undefined || ts - lastLogged >= ANOMALY_LOG_THROTTLE_MS) {
            anomalyLogTimes.set(key, ts);
            logWarn(`[damageNumberService] ${msg}`);
        }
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
        if (playerOrId && typeof playerOrId === 'object' && typeof playerOrId.getPosition === 'function') {
            const directLive = readEntityPos(playerOrId);
            if (directLive) return directLive;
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
        if (playerOrId && typeof playerOrId === 'object') {
            const direct = readEntityPos(playerOrId);
            if (direct) return direct;
        }
        return null;
    }

    function safeResolveNpcMaxHp(npcId, meta) {
        const fromMeta = toFiniteNumber(meta?.maxHp ?? meta?.targetMaxHp);
        if (fromMeta !== null && fromMeta > 0) return fromMeta;
        if (typeof resolveNpcMaxHp === 'function') {
            try {
                const val = toFiniteNumber(resolveNpcMaxHp(npcId));
                if (val !== null && val > 0) return val;
            } catch (_) {}
        }
        try {
            if (typeof NPC !== 'undefined' && typeof NPC.getById === 'function') {
                const numId = Number(npcId);
                if (Number.isFinite(numId)) {
                    const val = readEntityMaxHp(NPC.getById(numId));
                    if (val !== null) return val;
                }
            }
        } catch (_) {}
        return null;
    }

    function safeResolvePlayerMaxHp(playerOrId, meta) {
        const fromMeta = toFiniteNumber(meta?.maxHp ?? meta?.targetMaxHp);
        if (fromMeta !== null && fromMeta > 0) return fromMeta;
        const id = extractEntityId(playerOrId);
        if (typeof resolvePlayerMaxHp === 'function') {
            try {
                const val = toFiniteNumber(resolvePlayerMaxHp(id !== null ? id : playerOrId));
                if (val !== null && val > 0) return val;
            } catch (_) {}
        }
        if (playerOrId && typeof playerOrId === 'object') {
            const direct = readEntityMaxHp(playerOrId);
            if (direct !== null) return direct;
        }
        const resolved = findPlayer(playerOrId);
        if (resolved) {
            const val = readEntityMaxHp(resolved);
            if (val !== null) return val;
        }
        return null;
    }

    function isAnomalousAmount(dmg, { targetType, targetId, maxHp, idCandidates, ts }) {
        if (dmg === null || !Number.isFinite(dmg) || dmg <= 0) {
            recordAnomaly(
                `${targetType}:invalid_amount`,
                `anomalia descartada (${targetType} ${targetId ?? '?'}): amount invalido (${String(dmg)})`,
                ts,
            );
            return 'invalid_amount';
        }

        if (dmg >= ANOMALY_ID_MIN && Array.isArray(idCandidates)) {
            for (const candidate of idCandidates) {
                const idNum = toFiniteNumber(candidate);
                if (idNum !== null && idNum >= ANOMALY_ID_MIN && Math.abs(dmg - idNum) < 0.5) {
                    recordAnomaly(
                        `${targetType}:id_as_amount`,
                        `anomalia descartada (${targetType} ${targetId ?? '?'}): amount=${dmg} coincide com entityId=${idNum}`,
                        ts,
                    );
                    return 'amount_matches_id';
                }
            }
        }

        const ceiling = (maxHp !== null && maxHp > 0)
            ? Math.max(maxHp * 2, DEFAULT_ANOMALY_CEILING_MIN)
            : DEFAULT_ANOMALY_CEILING_MIN;
        if (dmg > ceiling) {
            recordAnomaly(
                `${targetType}:amount_exceeds_ceiling`,
                `anomalia descartada (${targetType} ${targetId ?? '?'}): amount=${dmg} acima do teto ${ceiling} (maxHp=${maxHp ?? 'null'})`,
                ts,
            );
            return 'amount_exceeds_ceiling';
        }

        return null;
    }

    function isDuplicateHit(targetType, targetId, attackerKey, roundedAmount, ts) {
        if (safeDedupeWindowMs <= 0) return false;
        const key = `${targetType}|${targetId}|${attackerKey !== null && attackerKey !== undefined ? attackerKey : 'none'}|${roundedAmount}`;
        const prevTs = dedupeBuckets.get(key);
        if (prevTs !== undefined && ts >= prevTs && ts - prevTs <= safeDedupeWindowMs) {
            droppedDuplicates += 1;
            return true;
        }
        dedupeBuckets.set(key, ts);
        if (dedupeBuckets.size > 256) {
            const cutoff = ts - safeDedupeWindowMs;
            for (const [k, v] of dedupeBuckets) {
                if (v < cutoff) dedupeBuckets.delete(k);
            }
        }
        return false;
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

    function detectCrit(amount, meta, { targetType = 'npc', maxHp = null } = {}) {
        if (meta && typeof meta === 'object') {
            if (meta.crit === true || meta.isCrit === true || meta.critical === true) return true;
            if (meta.crit === false || meta.isCrit === false || meta.critical === false) return false;
        }
        if (maxHp !== null && maxHp > 0) {
            const ratio = targetType === 'player' ? safePlayerCritRatio : safeNpcCritRatio;
            return (amount / maxHp) >= ratio;
        }
        const fallback = targetType === 'player' ? safeFallbackPlayerCrit : safeFallbackNpcCrit;
        return amount >= fallback;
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

    function buildPayload({ kind, targetType, targetId, amount, crit, pos, ts, maxHp = null, sourceType = null, sourceId = null, enemyId = null }) {
        const payload = {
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
        if (maxHp !== null && maxHp > 0) {
            payload.maxHp = roundAmount(maxHp);
        }
        if (kind === 'incoming') {
            payload.sourceType = sourceType || (sourceId !== null && sourceId !== undefined ? 'npc' : 'unknown');
            payload.sourceId = sourceId !== undefined ? sourceId : null;
            payload.enemyId = typeof enemyId === 'string' && enemyId.length > 0 ? enemyId : null;
        }
        return payload;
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
        const ts = now();
        const cleanNpcId = extractEntityId(npcId);
        if (cleanNpcId === null) return { emitted: 0, reason: 'missing_npc' };

        const meta = (maybeMeta && typeof maybeMeta === 'object')
            ? maybeMeta
            : (sourceNpcIdOrMeta && typeof sourceNpcIdOrMeta === 'object' ? sourceNpcIdOrMeta : null);
        const sourceNpcId = (sourceNpcIdOrMeta && typeof sourceNpcIdOrMeta !== 'object')
            ? extractEntityId(sourceNpcIdOrMeta)
            : null;

        const dmg = toFiniteNumber(amount);
        const maxHp = safeResolveNpcMaxHp(cleanNpcId, meta);
        const attacker = findPlayer(attackerId);
        const attackerKey = extractEntityId(attacker) ?? extractEntityId(attackerId);

        const anomalyReason = isAnomalousAmount(dmg, {
            targetType: 'npc',
            targetId: cleanNpcId,
            maxHp,
            idCandidates: [cleanNpcId, sourceNpcId, attackerKey],
            ts,
        });
        if (anomalyReason) return { emitted: 0, reason: anomalyReason };

        const roundedDmg = roundAmount(dmg);
        if (isDuplicateHit('npc', cleanNpcId, attackerKey, roundedDmg, ts)) {
            return { emitted: 0, reason: 'duplicate', targetType: 'npc', targetId: cleanNpcId };
        }

        const crit = detectCrit(dmg, meta, { targetType: 'npc', maxHp });
        const pos = normalizePos(meta?.pos) || normalizePos(meta?.targetPos) || safeResolveNpcPos(cleanNpcId);

        let sent = 0;
        const payload = buildPayload({
            kind: 'dealt',
            targetType: 'npc',
            targetId: cleanNpcId,
            amount: dmg,
            crit,
            pos,
            ts,
            maxHp,
        });

        if (attacker && sendToPlayer(attacker, payload, ts)) {
            sent += 1;
        }

        if (allowNearbyDealt && pos) {
            sent += emitNearby(pos, payload, attackerKey !== null ? [attackerKey] : [], ts);
        }

        return { emitted: sent, crit, targetType: 'npc', targetId: cleanNpcId, maxHp };
    }

    function checkCrossPvpDedupe(victimId, roundedAmount, { isPvpEvent, attackerId, ts }) {
        if (safeDedupeWindowMs <= 0 || victimId === null || victimId === undefined) {
            return { skipIncoming: false, skipDealt: false, duplicate: false };
        }
        const key = `${victimId}|${roundedAmount}`;
        const prev = pvpCrossDedupeBuckets.get(key);
        const withinWindow = prev && ts >= prev.ts && ts - prev.ts <= safeDedupeWindowMs;

        if (withinWindow) {
            // Caso 1: pvpDamage chegou antes, playerDamaged nativo (sem atacante) chega depois -> descarta duplicata
            if (!isPvpEvent && attackerId === null && prev.emittedIncoming) {
                droppedDuplicates += 1;
                return { skipIncoming: true, skipDealt: true, duplicate: true };
            }
            // Caso 2: playerDamaged nativo chegou antes, pvpDamage chega depois -> não duplica incoming, emite só dealt
            if (isPvpEvent && !prev.emittedDealt && prev.emittedIncoming) {
                prev.emittedDealt = true;
                prev.ts = ts;
                return { skipIncoming: true, skipDealt: false, duplicate: false };
            }
            // Caso 3: mesmo hit pvp duplicado dentro da janela
            if (isPvpEvent && prev.emittedDealt && prev.attackerId !== null && isSameId(prev.attackerId, attackerId)) {
                droppedDuplicates += 1;
                return { skipIncoming: true, skipDealt: true, duplicate: true };
            }
        }

        pvpCrossDedupeBuckets.set(key, {
            ts,
            attackerId: attackerId ?? null,
            emittedIncoming: true,
            emittedDealt: Boolean(isPvpEvent && attackerId !== null),
        });
        if (pvpCrossDedupeBuckets.size > 256) {
            const cutoff = ts - safeDedupeWindowMs;
            for (const [k, v] of pvpCrossDedupeBuckets) {
                if (v.ts < cutoff) pvpCrossDedupeBuckets.delete(k);
            }
        }
        return { skipIncoming: false, skipDealt: false, duplicate: false };
    }

    // Official ArcaneMPServer.exe signature:
    // playerDamaged(victim: Player, amount: number, sourceNpcId: number, enemyId: string)
    // Also accepts optional meta object with attackerPlayerId / sourcePlayer for PvP.
    function handlePlayerDamaged(victim, amount, sourceNpcId, enemyIdOrMeta) {
        const ts = now();
        const victimPlayer = findPlayer(victim);
        const victimId = extractEntityId(victimPlayer) ?? extractEntityId(victim);
        if (victimId === null && !victimPlayer) return { emitted: 0, reason: 'missing_victim' };

        const meta = enemyIdOrMeta && typeof enemyIdOrMeta === 'object' ? enemyIdOrMeta : null;
        const rawAttacker = meta ? (meta.sourcePlayer ?? meta.attacker ?? meta.attackerPlayerId ?? null) : null;
        const attackerPlayer = rawAttacker !== null && rawAttacker !== undefined ? findPlayer(rawAttacker) : null;
        const rawAttackerId = extractEntityId(attackerPlayer) ?? extractEntityId(rawAttacker) ?? extractEntityId(meta?.attackerPlayerId);
        const isValidPvpAttacker = rawAttackerId !== null && !isSameId(rawAttackerId, victimId);
        const attackerId = isValidPvpAttacker ? rawAttackerId : null;
        const isPvpHit = Boolean(isValidPvpAttacker || meta?._viaPvpEvent);

        const enemyId = typeof enemyIdOrMeta === 'string' && enemyIdOrMeta.length > 0
            ? enemyIdOrMeta
            : (typeof meta?.enemyId === 'string' && meta.enemyId.length > 0
                ? meta.enemyId
                : (typeof meta?.spellId === 'string' && meta.spellId.length > 0 ? meta.spellId : null));
        const cleanSourceNpcId = extractEntityId(sourceNpcId);
        const sourceType = attackerId !== null
            ? 'player'
            : (cleanSourceNpcId !== null ? 'npc' : 'unknown');
        const resolvedSourceId = attackerId !== null ? attackerId : cleanSourceNpcId;

        const dmg = toFiniteNumber(amount);
        const maxHp = safeResolvePlayerMaxHp(victimPlayer || victimId, meta);

        const anomalyReason = isAnomalousAmount(dmg, {
            targetType: 'player',
            targetId: victimId,
            maxHp,
            idCandidates: [cleanSourceNpcId, victimId, attackerId],
            ts,
        });
        if (anomalyReason) return { emitted: 0, reason: anomalyReason };

        const roundedDmg = roundAmount(dmg);
        const cross = (isPvpHit || cleanSourceNpcId === null)
            ? checkCrossPvpDedupe(victimId, roundedDmg, {
                isPvpEvent: isPvpHit,
                attackerId,
                ts,
            })
            : { skipIncoming: false, skipDealt: false, duplicate: false };
        if (cross.duplicate) {
            return { emitted: 0, reason: 'duplicate', targetType: 'player', targetId: victimId };
        }

        if (!isPvpHit) {
            const dedupeAttacker = cleanSourceNpcId !== null ? cleanSourceNpcId : (enemyId || 'unknown');
            if (isDuplicateHit('player', victimId, dedupeAttacker, roundedDmg, ts)) {
                return { emitted: 0, reason: 'duplicate', targetType: 'player', targetId: victimId };
            }
        }

        const crit = detectCrit(dmg, meta, { targetType: 'player', maxHp });
        const pos = safeResolvePlayerPos(victimPlayer || victimId)
            || normalizePos(meta?.pos)
            || normalizePos(meta?.targetPos);

        let sent = 0;
        if (victimPlayer && !cross.skipIncoming) {
            const incomingPayload = buildPayload({
                kind: 'incoming',
                targetType: 'player',
                targetId: victimId,
                amount: dmg,
                crit,
                pos,
                ts,
                maxHp,
                sourceType,
                sourceId: resolvedSourceId,
                enemyId,
            });
            if (sendToPlayer(victimPlayer, incomingPayload, ts)) {
                sent += 1;
            }
        }

        if (attackerPlayer && isValidPvpAttacker && !cross.skipDealt) {
            const dealtPayload = buildPayload({
                kind: 'dealt',
                targetType: 'player',
                targetId: victimId,
                amount: dmg,
                crit,
                pos,
                ts,
                maxHp,
            });
            if (sendToPlayer(attackerPlayer, dealtPayload, ts)) {
                sent += 1;
            }
        }

        return {
            emitted: sent,
            crit,
            targetType: 'player',
            targetId: victimId,
            attackerId,
            sourceType,
            sourceId: resolvedSourceId,
            enemyId,
            maxHp,
        };
    }

    function handlePvpDamage(payload) {
        if (!payload || typeof payload !== 'object') return { emitted: 0, reason: 'invalid_payload' };
        const victim = payload.victim ?? payload.target ?? payload.victimId;
        const amount = payload.amount ?? payload.damage;
        const attacker = payload.attacker ?? payload.attackerPlayerId ?? payload.sourcePlayer ?? null;
        return handlePlayerDamaged(victim, amount, null, {
            attackerPlayerId: extractEntityId(attacker),
            sourcePlayer: attacker,
            crit: payload.crit,
            isCrit: payload.isCrit,
            critical: payload.critical,
            spellId: payload.spellId ?? null,
            enemyId: payload.enemyId ?? payload.spellId ?? null,
            pos: payload.pos ?? null,
            maxHp: payload.maxHp ?? null,
            _viaPvpEvent: true,
        });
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
        const onPlayerDamaged = (victim, amount, sourceNpcId, enemyId) => {
            handlePlayerDamaged(victim, amount, sourceNpcId, enemyId);
        };
        const onPvpDamage = (payload) => {
            handlePvpDamage(payload);
        };

        targetEvents.on('npcDamaged', onNpcDamaged);
        targetEvents.on('playerDamaged', onPlayerDamaged);
        targetEvents.on('viccs:combat:pvpDamage', onPvpDamage);

        let disposed = false;
        const dispose = () => {
            if (disposed) return;
            disposed = true;
            try {
                if (typeof targetEvents.off === 'function') {
                    targetEvents.off('npcDamaged', onNpcDamaged);
                    targetEvents.off('playerDamaged', onPlayerDamaged);
                    targetEvents.off('viccs:combat:pvpDamage', onPvpDamage);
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

    function clearPlayer(playerOrId) {
        const id = extractEntityId(playerOrId);
        if (id === null) return;
        rateBuckets.delete(String(id));
    }

    function stop() {
        detach();
        rateBuckets.clear();
        dedupeBuckets.clear();
        pvpCrossDedupeBuckets.clear();
        anomalyLogTimes.clear();
    }

    function getStats() {
        return {
            attachedCount: attachedDisposers.size,
            emittedCount,
            droppedCount,
            droppedAnomalies,
            droppedDuplicates,
            trackedPlayers: rateBuckets.size,
            critThreshold: safeFallbackNpcCrit,
            fallbackNpcCritThreshold: safeFallbackNpcCrit,
            fallbackPlayerCritThreshold: safeFallbackPlayerCrit,
            npcCritRatio: safeNpcCritRatio,
            playerCritRatio: safePlayerCritRatio,
            dedupeWindowMs: safeDedupeWindowMs,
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
        clearPlayer,
        stop,
        handleNpcDamaged,
        handlePlayerDamaged,
        handlePvpDamage,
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
