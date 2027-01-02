// ═══════════════════════════════════════════════════════════════
// VICCS Accio — World Drop Service (Server-Authoritative)
// Arquivo: server/world-drop-service.js
// Descricao: Agrega lootables do hmp-loot e drops dinamicos
//            registrados em runtime, filtrando por raio <= 35m
//            (3500 cm) por jogador e emitindo payload leve via
//            `viccs:ui:hud:worldDrops`.
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_MAX_DISTANCE_CM = 3500; // 35m server-authoritative broadcast ceiling
const DEFAULT_INTERVAL_MS = 1000;
const MAX_DYNAMIC_DROPS = 128;
const MAX_ITEMS_PER_PLAYER = 24;
const MAX_LABEL_LEN = 48;

const DEFAULT_WORLD_DROP_PREFS = Object.freeze({
    enabled: true,
    distanceM: 12,
    intensity: 0.7,
});

function toFiniteNumber(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function clamp(value, min, max, fallback) {
    const n = toFiniteNumber(value);
    if (n === null) return fallback;
    return Math.max(min, Math.min(max, n));
}

function normalizeWorldDropPrefs(raw = {}, base = DEFAULT_WORLD_DROP_PREFS) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const b = base && typeof base === 'object' ? base : DEFAULT_WORLD_DROP_PREFS;
    const enabled = src.enabled !== undefined ? Boolean(src.enabled) : Boolean(b.enabled);
    const distanceM = Math.round(clamp(src.distanceM, 3, 30, b.distanceM ?? DEFAULT_WORLD_DROP_PREFS.distanceM));
    const intensityRaw = clamp(src.intensity, 0.1, 1.0, b.intensity ?? DEFAULT_WORLD_DROP_PREFS.intensity);
    const intensity = Math.round(intensityRaw * 100) / 100;
    return { enabled, distanceM, intensity };
}

function normalizePos(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = toFiniteNumber(raw.x);
    const y = toFiniteNumber(raw.y);
    const z = toFiniteNumber(raw.z);
    if (x === null || y === null || z === null) return null;
    return { x, y, z };
}

function parseJsonSafe(raw, fallback = null) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return fallback;
    }
}

function sanitizeLabel(raw, fallback = 'Item') {
    const clean = String(raw ?? '')
        .replace(/<[^>]*>/g, '')
        .replace(/[\r\n\t]+/g, ' ')
        .trim()
        .slice(0, MAX_LABEL_LEN);
    return clean || fallback;
}

function humanizeId(raw) {
    const text = String(raw ?? '')
        .trim()
        .replace(/^[a-z]+:/i, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!text) return 'Item';
    return text
        .split(' ')
        .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
        .join(' ')
        .slice(0, MAX_LABEL_LEN);
}

function sanitizeKind(raw, fallback = 'drop') {
    const clean = String(raw ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 24);
    return clean || fallback;
}

function resolveInteractionKey(kind, rawKey) {
    if (kind === 'node' || kind === 'station') return 'alt+f';
    const clean = String(rawKey ?? '').trim().toLowerCase();
    if (clean === 'alt+f') return 'alt+f';
    return 'f';
}

function copyMetaFields(src, target, ts = null) {
    if (!src || !target) return target;
    target.interactionKey = resolveInteractionKey(src.kind, src.interactionKey);
    if (src.distanceM !== undefined) target.distanceM = src.distanceM;
    if (src.promptDistance !== undefined) target.promptDistance = src.promptDistance;
    if (src.beacon !== undefined) target.beacon = Boolean(src.beacon);
    if (src.intensity !== undefined) target.intensity = src.intensity;
    if (src.skillId) target.skillId = src.skillId;
    if (src.tier !== undefined && src.tier !== null) target.tier = src.tier;
    if (src.icon) target.icon = src.icon;
    if (src.requiredTool) target.requiredTool = src.requiredTool;
    if (src.requiredToolLabel) target.requiredToolLabel = src.requiredToolLabel;

    const rawRespawnAt = toFiniteNumber(src.respawnAt);
    const respawnAt = rawRespawnAt !== null && rawRespawnAt > 0 ? rawRespawnAt : null;
    const rawTotalMs = toFiniteNumber(src.cooldownTotalMs);
    const cooldownTotalMs = rawTotalMs !== null && rawTotalMs > 0 ? Math.round(rawTotalMs) : 0;
    const expired = respawnAt !== null && ts !== null && respawnAt <= ts;
    const isCooldown = !expired && Boolean(src.cooldown || src.depleted);

    target.cooldown = isCooldown;
    target.depleted = isCooldown;
    target.respawnAt = isCooldown ? respawnAt : null;
    target.cooldownTotalMs = isCooldown ? cooldownTotalMs : 0;
    return target;
}

function resolveLootableLabel(entry) {
    if (!entry || typeof entry !== 'object') return 'Item';
    if (entry.label) return sanitizeLabel(entry.label);
    const firstItem = Array.isArray(entry.items) && entry.items.length > 0 ? entry.items[0] : null;
    if (firstItem && firstItem.itemId) return humanizeId(firstItem.itemId);
    if (entry.key) return humanizeId(entry.key);
    if (entry.kind) return humanizeId(entry.kind);
    return 'Item';
}

function getPlayerPosition(player) {
    if (!player || typeof player !== 'object') return null;
    try {
        if (typeof player.getPosition === 'function') {
            return normalizePos(player.getPosition());
        }
    } catch (_) {}
    return normalizePos(player.position || player.pos || null);
}

function getPlayerKey(player) {
    if (!player || typeof player !== 'object') return '';
    if (player.id !== undefined && player.id !== null) return String(player.id);
    if (player.nickname) return String(player.nickname);
    return '';
}

function createWorldDropService({
    getLootApi = null,
    events = null,
    listPlayers = () => [],
    logger = null,
    emitToPlayer = null,
    intervalMs = DEFAULT_INTERVAL_MS,
    maxDistanceCm = DEFAULT_MAX_DISTANCE_CM,
    maxDynamicDrops = MAX_DYNAMIC_DROPS,
    maxItemsPerPlayer = MAX_ITEMS_PER_PLAYER,
    now = () => Date.now(),
    setIntervalFn = (fn, ms) => setInterval(fn, ms),
    clearIntervalFn = (id) => clearInterval(id),
} = {}) {
    const safeIntervalMs = Math.max(200, Math.trunc(Number(intervalMs) || DEFAULT_INTERVAL_MS));
    const safeMaxDistCm = Math.max(300, Math.min(3500, Number(maxDistanceCm) || DEFAULT_MAX_DISTANCE_CM));
    const safeMaxDynamic = Math.max(1, Math.trunc(Number(maxDynamicDrops) || MAX_DYNAMIC_DROPS));
    const safeMaxPerPlayer = Math.max(1, Math.trunc(Number(maxItemsPerPlayer) || MAX_ITEMS_PER_PLAYER));

    const dynamicDrops = new Map();
    const lastSignatures = new Map();
    let timer = null;
    let started = false;
    let lastBroadcastAt = null;
    let droppedExpired = 0;
    let lastLootableCount = 0;

    let spotTakenHandler = null;
    let registerHandler = null;
    let removeHandler = null;

    function logWarn(msg) {
        if (logger && typeof logger.warn === 'function') {
            try { logger.warn(`[world-drops] ${msg}`); } catch (_) {}
        }
    }

    function pruneExpired(ts = now()) {
        let removed = 0;
        for (const [id, drop] of dynamicDrops.entries()) {
            if (drop.expiresAt !== null && drop.expiresAt <= ts) {
                dynamicDrops.delete(id);
                removed += 1;
            }
        }
        if (removed > 0) droppedExpired += removed;
        return removed;
    }

    function evictDynamicIfNeeded() {
        while (dynamicDrops.size > safeMaxDynamic) {
            let oldestKey = null;
            let oldestAt = Infinity;
            for (const [key, drop] of dynamicDrops.entries()) {
                if (drop.createdAt < oldestAt) {
                    oldestAt = drop.createdAt;
                    oldestKey = key;
                }
            }
            if (oldestKey === null) break;
            dynamicDrops.delete(oldestKey);
        }
    }

    function sanitizeDropItems(rawItems) {
    if (!Array.isArray(rawItems)) return [];
    const out = [];
    for (const raw of rawItems.slice(0, 16)) {
        if (!raw || typeof raw !== 'object') continue;
        const qty = Math.trunc(Number(raw.quantity ?? raw.amount ?? raw.count ?? 0));
        if (!Number.isFinite(qty) || qty < 1) continue;
        const source = raw.source === 'native' ? 'native' : 'custom';
        const itemId = raw.itemId ? String(raw.itemId).trim().slice(0, 96) : null;
        const name = raw.name ? String(raw.name).trim().slice(0, 96) : itemId;
        if (!itemId && !name) continue;
        const entry = {
            source,
            itemId,
            name: name || itemId,
            label: sanitizeLabel(raw.label || humanizeId(itemId || name)),
            quantity: qty,
            metadata: raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)
                ? { ...raw.metadata }
                : {},
        };
        if (raw.variation) entry.variation = String(raw.variation).trim().slice(0, 64);
        if (raw.holder) entry.holder = String(raw.holder).trim().slice(0, 64);
        if (typeof raw.icon === 'string' && raw.icon.trim().startsWith('fw://')) {
            entry.icon = raw.icon.trim().slice(0, 200);
        }
        out.push(entry);
    }
    return out;
}

function sanitizeDroppedBy(raw) {
    if (!raw) return null;
    if (typeof raw === 'string' || typeof raw === 'number') {
        return { id: String(raw).slice(0, 64) };
    }
    if (typeof raw !== 'object') return null;
    const out = {};
    if (raw.id !== undefined && raw.id !== null) out.id = String(raw.id).slice(0, 64);
    if (raw.characterId !== undefined && raw.characterId !== null) out.characterId = Number(raw.characterId) || 0;
    if (raw.nickname) out.nickname = sanitizeLabel(raw.nickname, '').slice(0, 48);
    return Object.keys(out).length > 0 ? out : null;
}

function cloneDynamicDropRecord(record, ts = 0) {
    if (!record) return null;
    const copy = copyMetaFields(record, {
        id: record.id,
        dropId: record.id,
        label: record.label,
        kind: record.kind,
        pos: { ...record.pos },
        position: { ...record.pos },
        expiresAt: record.expiresAt,
        createdAt: record.createdAt,
        source: record.source,
    }, ts);
    if (record.itemId) copy.itemId = record.itemId;
    if (Array.isArray(record.items)) {
        copy.items = record.items.map((it) => ({
            ...it,
            metadata: it.metadata && typeof it.metadata === 'object' ? { ...it.metadata } : {},
        }));
    }
    if (Number.isFinite(Number(record.virtualWorld))) copy.virtualWorld = Math.trunc(Number(record.virtualWorld));
    if (record.droppedBy) copy.droppedBy = { ...record.droppedBy };
    return copy;
}

function registerDrop(raw) {
        const input = parseJsonSafe(raw, null);
        if (!input || typeof input !== 'object') return { ok: false, reason: 'invalid_payload' };
        const id = String(input.id ?? input.dropId ?? '').trim().slice(0, 96);
        if (!id) return { ok: false, reason: 'missing_id' };
        const pos = normalizePos(input.pos || input.position);
        if (!pos) return { ok: false, reason: 'missing_pos' };

        const ts = now();
        const rawExp = toFiniteNumber(input.expiresAt);
        const expiresAt = rawExp !== null && rawExp > 0 ? rawExp : null;
        if (expiresAt !== null && expiresAt <= ts) {
            dynamicDrops.delete(id);
            return { ok: false, reason: 'already_expired' };
        }

        const items = sanitizeDropItems(input.items);
        const firstDropItem = items[0] || null;
        const itemId = input.itemId
            ? String(input.itemId).trim().slice(0, 64)
            : (firstDropItem?.itemId ? String(firstDropItem.itemId).slice(0, 64) : (firstDropItem?.name ? String(firstDropItem.name).slice(0, 64) : null));
        const kind = sanitizeKind(input.kind, 'drop');
        const interactionKey = resolveInteractionKey(kind, input.interactionKey);
        const label = input.label
            ? sanitizeLabel(input.label)
            : (firstDropItem?.label ? sanitizeLabel(firstDropItem.label) : (itemId ? humanizeId(itemId) : humanizeId(id)));

        const record = {
            id,
            label,
            kind,
            interactionKey,
            itemId,
            pos,
            expiresAt,
            createdAt: ts,
            source: input.source === 'death_drop' ? 'death_drop' : 'dynamic',
        };
        if (Number.isFinite(Number(input.virtualWorld))) {
            record.virtualWorld = Math.trunc(Number(input.virtualWorld));
        }
        if (items.length > 0) record.items = items;
        const droppedBy = sanitizeDroppedBy(input.droppedBy);
        if (droppedBy) record.droppedBy = droppedBy;
        const rawDistM = toFiniteNumber(input.distanceM);
        if (rawDistM !== null) record.distanceM = Math.round(clamp(rawDistM, 3, 30, 12));
        const rawPrompt = toFiniteNumber(input.promptDistance);
        if (rawPrompt !== null) record.promptDistance = Math.round(clamp(rawPrompt, 25, 2000, 280));
        if (input.beacon !== undefined) record.beacon = Boolean(input.beacon);
        const rawIntensity = toFiniteNumber(input.intensity);
        if (rawIntensity !== null) record.intensity = Math.round(clamp(rawIntensity, 0.1, 1.0, 0.7) * 100) / 100;
        if (typeof input.skillId === 'string' && input.skillId.trim()) record.skillId = sanitizeKind(input.skillId, '');
        const rawTier = toFiniteNumber(input.tier);
        if (rawTier !== null && rawTier >= 1) record.tier = Math.round(clamp(rawTier, 1, 10, 1));
        if (typeof input.icon === 'string' && input.icon.trim().startsWith('fw://')) record.icon = input.icon.trim().slice(0, 200);
        if (typeof input.requiredTool === 'string' && input.requiredTool.trim()) record.requiredTool = input.requiredTool.trim().slice(0, 64);
        if (typeof input.requiredToolLabel === 'string' && input.requiredToolLabel.trim()) record.requiredToolLabel = sanitizeLabel(input.requiredToolLabel, '');

        const rawRespawnAt = toFiniteNumber(input.respawnAt);
        const respawnAt = rawRespawnAt !== null && rawRespawnAt > 0 ? rawRespawnAt : null;
        const rawTotalMs = toFiniteNumber(input.cooldownTotalMs);
        const cooldownTotalMs = rawTotalMs !== null && rawTotalMs > 0 ? Math.round(rawTotalMs) : 0;
        const cooldownActive = Boolean(input.cooldown || input.depleted) && (respawnAt === null || respawnAt > ts);
        record.cooldown = cooldownActive;
        record.depleted = cooldownActive;
        record.respawnAt = cooldownActive ? respawnAt : null;
        record.cooldownTotalMs = cooldownActive ? cooldownTotalMs : 0;

        dynamicDrops.set(id, record);
        evictDynamicIfNeeded();
        return { ok: true, drop: cloneDynamicDropRecord(record, ts) };
    }

    function getDrop(rawId, ts = now()) {
        pruneExpired(ts);
        const id = typeof rawId === 'object' && rawId !== null
            ? String(rawId.id ?? rawId.dropId ?? '').trim()
            : String(rawId ?? '').trim();
        if (!id) return null;
        const record = dynamicDrops.get(id);
        if (!record) return null;
        if (record.expiresAt !== null && record.expiresAt <= ts) {
            dynamicDrops.delete(id);
            droppedExpired += 1;
            return null;
        }
        return cloneDynamicDropRecord(record, ts);
    }

    function hasDrop(rawId, ts = now()) {
        return getDrop(rawId, ts) !== null;
    }

    function removeDrop(raw) {
        const parsed = typeof raw === 'string' ? parseJsonSafe(raw, null) : raw;
        const id = typeof parsed === 'object' && parsed !== null
            ? String(parsed.id ?? parsed.spotId ?? '').trim()
            : String(raw ?? '').trim();
        if (!id) return false;
        let deleted = dynamicDrops.delete(id);
        if (dynamicDrops.delete(`loot:${id}`)) deleted = true;
        if (dynamicDrops.delete(`spot:${id}`)) deleted = true;
        return deleted;
    }

    function collectLootables() {
        if (typeof getLootApi !== 'function') {
            lastLootableCount = 0;
            return [];
        }
        let api = null;
        try {
            api = getLootApi();
        } catch (err) {
            logWarn(`Falha ao obter hmp-loot: ${err && err.message ? err.message : String(err)}`);
            lastLootableCount = 0;
            return [];
        }
        if (!api || !api.lootables || typeof api.lootables.list !== 'function') {
            lastLootableCount = 0;
            return [];
        }
        let rows = [];
        try {
            rows = api.lootables.list();
        } catch (err) {
            logWarn(`Falha ao listar lootables: ${err && err.message ? err.message : String(err)}`);
            lastLootableCount = 0;
            return [];
        }
        if (!Array.isArray(rows)) {
            lastLootableCount = 0;
            return [];
        }
        const out = [];
        for (const entry of rows) {
            if (!entry || typeof entry !== 'object') continue;
            if (entry.taken === true) continue;
            const pos = normalizePos(entry.position || entry.pos);
            if (!pos) continue;
            const key = String(entry.key ?? entry.lootableId ?? '').trim();
            if (!key) continue;
            const id = `loot:${key}`;
            // Se houver drop dinamico com mesmo id, dinamico tem precedencia.
            if (dynamicDrops.has(id)) continue;
            const lootKind = sanitizeKind(entry.kind, 'loot');
            out.push({
                id,
                label: resolveLootableLabel(entry),
                kind: lootKind,
                interactionKey: resolveInteractionKey(lootKind, entry.interactionKey),
                pos,
                source: 'hmp-loot',
            });
        }
        lastLootableCount = out.length;
        return out;
    }

    function listDrops(ts = now()) {
        pruneExpired(ts);
        const lootables = collectLootables();
        const combined = [];
        for (const drop of dynamicDrops.values()) {
            combined.push(copyMetaFields(drop, {
                id: drop.id,
                label: drop.label,
                kind: drop.kind,
                pos: { ...drop.pos },
            }, ts));
        }
        for (const item of lootables) {
            combined.push(copyMetaFields(item, {
                id: item.id,
                label: item.label,
                kind: item.kind,
                pos: { ...item.pos },
            }, ts));
        }
        return combined;
    }

    function getNearbyDrops(pos, maxDistCm = safeMaxDistCm, allDrops = null, ts = now()) {
        const origin = normalizePos(pos);
        if (!origin) return [];
        const limit = Math.max(100, Math.min(safeMaxDistCm, toFiniteNumber(maxDistCm) ?? safeMaxDistCm));
        const limitSq = limit * limit;
        const source = Array.isArray(allDrops) ? allDrops : listDrops(ts);
        const ranked = [];
        for (const item of source) {
            const dx = item.pos.x - origin.x;
            const dy = item.pos.y - origin.y;
            const dz = item.pos.z - origin.z;
            const distSq = dx * dx + dy * dy + dz * dz;
            if (distSq > limitSq) continue;
            ranked.push({ item, distSq });
        }
        ranked.sort((a, b) => a.distSq - b.distSq);
        return ranked.slice(0, safeMaxPerPlayer).map((r) => copyMetaFields(r.item, {
            id: r.item.id,
            label: r.item.label,
            kind: r.item.kind,
            pos: { x: r.item.pos.x, y: r.item.pos.y, z: r.item.pos.z },
        }, ts));
    }

    function buildSignature(items) {
        if (!items.length) return '';
        let sig = '';
        for (let i = 0; i < items.length; i += 1) {
            const it = items[i];
            sig += `${it.id}|${it.label}|${it.kind}|${it.interactionKey || ''}|${it.distanceM ?? ''}|${it.promptDistance ?? ''}|${it.beacon ? 1 : 0}|${it.intensity ?? ''}|${it.skillId || ''}|${it.tier ?? ''}|${it.requiredToolLabel || ''}|${it.cooldown ? 1 : 0}|${it.respawnAt ?? ''}|${it.cooldownTotalMs ?? ''}|${Math.round(it.pos.x)},${Math.round(it.pos.y)},${Math.round(it.pos.z)};`;
        }
        return sig;
    }

    function sendToPlayer(player, payloadJson) {
        if (typeof emitToPlayer === 'function') {
            try {
                emitToPlayer(player, 'viccs:ui:hud:worldDrops', payloadJson);
                return true;
            } catch (_) {
                return false;
            }
        }
        if (player && typeof player.emit === 'function') {
            try {
                player.emit('viccs:ui:hud:worldDrops', payloadJson);
                return true;
            } catch (_) {
                return false;
            }
        }
        return false;
    }

    function syncPlayer(player, { force = false, allDrops = null, ts = now() } = {}) {
        if (!player || player.connected === false) return { emitted: false, count: 0 };
        const key = getPlayerKey(player);
        const pos = getPlayerPosition(player);
        if (!pos) {
            if (key && lastSignatures.get(key)) {
                lastSignatures.delete(key);
                sendToPlayer(player, JSON.stringify({ items: [] }));
                return { emitted: true, count: 0 };
            }
            return { emitted: false, count: 0 };
        }
        const items = getNearbyDrops(pos, safeMaxDistCm, allDrops, ts);
        const sig = buildSignature(items);
        if (!force && key && lastSignatures.get(key) === sig) {
            return { emitted: false, count: items.length };
        }
        if (key) {
            if (sig) lastSignatures.set(key, sig);
            else lastSignatures.delete(key);
        }
        const emitted = sendToPlayer(player, JSON.stringify({ items }));
        return { emitted, count: items.length };
    }

    function broadcast({ force = false } = {}) {
        const ts = now();
        const allDrops = listDrops(ts);
        let players = [];
        try {
            const raw = typeof listPlayers === 'function' ? listPlayers() : [];
            players = Array.isArray(raw) ? raw : [];
        } catch (_) {
            players = [];
        }

        const activeKeys = new Set();
        let emittedCount = 0;
        for (const player of players) {
            if (!player || player.connected === false) continue;
            const key = getPlayerKey(player);
            if (key) activeKeys.add(key);
            const res = syncPlayer(player, { force, allDrops, ts });
            if (res.emitted) emittedCount += 1;
        }

        // Remove cache de jogadores desconectados
        for (const key of lastSignatures.keys()) {
            if (!activeKeys.has(key)) lastSignatures.delete(key);
        }
        lastBroadcastAt = ts;
        return { players: players.length, emitted: emittedCount, totalDrops: allDrops.length };
    }

    function stopTimer() {
        if (timer !== null) {
            try { clearIntervalFn(timer); } catch (_) {}
            timer = null;
        }
    }

    function attachEvents() {
        if (!events || typeof events.on !== 'function') return;
        if (spotTakenHandler) return;

        spotTakenHandler = (payload) => {
            const data = parseJsonSafe(payload, {});
            if (!data || typeof data !== 'object') return;
            const spotId = String(data.spotId ?? data.key ?? '').trim();
            if (spotId) removeDrop(spotId);
            broadcast({ force: false });
        };
        registerHandler = (payload) => {
            const res = registerDrop(payload);
            if (res.ok) broadcast({ force: false });
        };
        removeHandler = (payload) => {
            if (removeDrop(payload)) broadcast({ force: false });
        };

        events.on('hmp:loot:spotTaken', spotTakenHandler);
        events.on('viccs:worldDrops:register', registerHandler);
        events.on('viccs:worldDrops:remove', removeHandler);
    }

    function detachEvents() {
        if (events && typeof events.off === 'function') {
            if (spotTakenHandler) {
                try { events.off('hmp:loot:spotTaken', spotTakenHandler); } catch (_) {}
            }
            if (registerHandler) {
                try { events.off('viccs:worldDrops:register', registerHandler); } catch (_) {}
            }
            if (removeHandler) {
                try { events.off('viccs:worldDrops:remove', removeHandler); } catch (_) {}
            }
        }
        spotTakenHandler = null;
        registerHandler = null;
        removeHandler = null;
    }

    function start() {
        if (started) return;
        started = true;
        attachEvents();
        broadcast({ force: true });
        timer = setIntervalFn(() => {
            broadcast({ force: false });
        }, safeIntervalMs);
        if (timer && typeof timer.unref === 'function') {
            timer.unref();
        }
    }

    function stop() {
        stopTimer();
        detachEvents();
        dynamicDrops.clear();
        lastSignatures.clear();
        lastLootableCount = 0;
        started = false;
    }

    function status() {
        pruneExpired(now());
        return {
            started,
            timerActive: timer !== null,
            dynamicCount: dynamicDrops.size,
            lootableCount: lastLootableCount,
            totalCount: dynamicDrops.size + lastLootableCount,
            maxDistanceCm: safeMaxDistCm,
            intervalMs: safeIntervalMs,
            lastBroadcastAt,
            droppedExpired,
        };
    }

    return Object.freeze({
        DEFAULT_WORLD_DROP_PREFS,
        DEFAULT_MAX_DISTANCE_CM: safeMaxDistCm,
        start,
        stop,
        status,
        registerDrop,
        getDrop,
        hasDrop,
        removeDrop,
        listDrops,
        getNearbyDrops,
        syncPlayer,
        broadcast,
    });
}

module.exports = {
    DEFAULT_WORLD_DROP_PREFS,
    DEFAULT_MAX_DISTANCE_CM,
    normalizeWorldDropPrefs,
    createWorldDropService,
};
