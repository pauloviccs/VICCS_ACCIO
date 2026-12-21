// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Native Inventory Adoption Bridge
// Arquivo: server/nativeAdoptionBridge.js
// Descrição: Escuta playerInventoryNativeDelta do host ArcaneMP e
//            chama player.inventory.adoptNative() sob allowlist
//            estrita, dedupe de adoptionId, teto por delta e
//            rate-limit por janela (anti-dupe / anti-faucet).
// ═══════════════════════════════════════════════════════════════

'use strict';

const DEFAULT_DEDUPE_TTL_MS = 120000;
const DEFAULT_MAX_SEEN_IDS = 500;
const DEFAULT_WINDOW_MS = 60000;
const DEFAULT_REJECT_LOG_COOLDOWN_MS = 10000;
const MAX_ADOPTION_ID_LEN = 128;

const DEFAULT_ENTRIES = Object.freeze([
    Object.freeze({
        itemId: 'BroomDarkWizard1',
        holder: 'BroomStorage',
        enabled: true,
        uniqueOnly: true,
        maxCount: 1,
        maxPerWindow: 1,
        windowMs: 300000,
        reason: 'Vassoura nativa entregue pelo cliente ao carregar personagem.',
    }),
    Object.freeze({
        itemId: 'BroomDarkWizard1',
        holder: 'ActiveBroom',
        enabled: true,
        uniqueOnly: true,
        maxCount: 1,
        maxPerWindow: 1,
        windowMs: 300000,
        reason: 'Vassoura nativa ja equipada pelo cliente no primeiro carregamento.',
    }),
    Object.freeze({
        itemId: 'Wolf_Byproduct',
        holder: 'ResourceInventory',
        enabled: true,
        uniqueOnly: false,
        maxCount: 3,
        maxPerWindow: 6,
        windowMs: 60000,
        reason: 'Subproduto de lobo nativo (teto conservador anti-faucet).',
    }),
    Object.freeze({
        itemId: 'Moonstone',
        holder: 'ResourceInventory',
        enabled: true,
        uniqueOnly: false,
        maxCount: 5,
        maxPerWindow: 15,
        windowMs: 60000,
        reason: 'Pedra da Lua de veios naturais (teto conservador anti-faucet).',
    }),
]);

const NON_RETRYABLE_CODES = new Set([
    'INVALID_ARGUMENT',
    'PLAYER_DISCONNECTED',
    'STALE_NATIVE_DELTA',
    'NATIVE_DELTA_NOT_FOUND',
    'NATIVE_DELTA_NOT_ALLOWED',
]);

function normalizePositiveInt(value, fallback, max = 1000000) {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n <= 0) return fallback;
    return Math.min(n, max);
}

function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const itemId = String(raw.itemId || '').trim();
    const holder = String(raw.holder || '').trim();
    if (!itemId || !holder) return null;
    const uniqueOnly = raw.uniqueOnly === true;
    const maxCount = uniqueOnly ? 1 : normalizePositiveInt(raw.maxCount, 1, 100);
    const maxPerWindow = uniqueOnly
        ? normalizePositiveInt(raw.maxPerWindow, 1, 5)
        : normalizePositiveInt(raw.maxPerWindow, maxCount, 1000);
    const windowMs = normalizePositiveInt(raw.windowMs, DEFAULT_WINDOW_MS, 24 * 60 * 60 * 1000);
    return Object.freeze({
        itemId,
        holder,
        key: `${itemId.toLowerCase()}@${holder.toLowerCase()}`,
        enabled: raw.enabled !== false,
        uniqueOnly,
        maxCount,
        maxPerWindow,
        windowMs,
        reason: String(raw.reason || '').trim().slice(0, 160),
    });
}

function buildAllowlist(rawEntries) {
    const source = Array.isArray(rawEntries) ? rawEntries : DEFAULT_ENTRIES;
    const map = new Map();
    for (const raw of source) {
        const entry = normalizeEntry(raw);
        if (!entry) continue;
        map.set(entry.key, entry);
    }
    return map;
}

function errorCodeOf(error) {
    if (!error) return 'UNKNOWN';
    if (typeof error === 'object' && typeof error.code === 'string' && error.code.trim()) {
        return error.code.trim();
    }
    return 'UNKNOWN';
}

function errorMessageOf(error) {
    if (!error) return 'erro desconhecido';
    if (error instanceof Error) return error.message;
    if (typeof error === 'object' && typeof error.message === 'string') return error.message;
    return String(error);
}

function playerOwnsItem(inventory, itemId) {
    const targetLower = String(itemId || '').toLowerCase();
    if (!inventory || !targetLower) return false;
    try {
        if (typeof inventory.list === 'function') {
            const rows = inventory.list();
            if (Array.isArray(rows)) {
                for (const row of rows) {
                    if (
                        row &&
                        typeof row === 'object' &&
                        String(row.itemId || '').toLowerCase() === targetLower &&
                        Number(row.count) > 0
                    ) {
                        return true;
                    }
                }
            }
        }
    } catch (_) {}
    try {
        if (typeof inventory.has === 'function') {
            return Boolean(inventory.has(itemId, 1));
        }
    } catch (_) {}
    return false;
}

function createNativeAdoptionBridge({
    events = null,
    config = {},
    enabled = true,
    logger = null,
    now = () => Date.now(),
} = {}) {
    const cfg = config && typeof config === 'object' ? config : {};
    const bridgeEnabled = enabled !== false && cfg.enabled !== false;
    const dedupeTtlMs = normalizePositiveInt(cfg.dedupeTtlMs, DEFAULT_DEDUPE_TTL_MS, 24 * 60 * 60 * 1000);
    const maxSeenIds = normalizePositiveInt(cfg.maxSeenIds, DEFAULT_MAX_SEEN_IDS, 10000);
    const rejectLogCooldownMs = normalizePositiveInt(
        cfg.rejectLogCooldownMs,
        DEFAULT_REJECT_LOG_COOLDOWN_MS,
        10 * 60 * 1000,
    );

    const allowlist = buildAllowlist(cfg.entries);
    const seenByPlayer = new Map(); // playerId -> Map<adoptionId, expiresAt>
    const windowByPlayer = new Map(); // playerId -> Map<entryKey, Array<{ ts, count }>>
    const inFlightByPlayer = new Map(); // playerId -> Set<adoptionId>
    const rejectLogAt = new Map(); // `${playerId}:${key}:${reason}` -> lastLogTs

    let listenerDisposer = null;
    let listenerRegistered = false;
    let warnedMissingApi = false;

    const stats = {
        adopted: 0,
        rejected: 0,
        errors: 0,
        rejectedByReason: Object.create(null),
    };

    function bumpReject(reason, playerId, entryKey, detail) {
        stats.rejected += 1;
        stats.rejectedByReason[reason] = (stats.rejectedByReason[reason] || 0) + 1;

        const ts = now();
        const logKey = `${playerId}:${entryKey || 'none'}:${reason}`;
        const lastTs = rejectLogAt.get(logKey) || 0;
        if (ts - lastTs >= rejectLogCooldownMs) {
            rejectLogAt.set(logKey, ts);
            const msg = `[native-adoption] recusado player=#${playerId} item=${entryKey || 'n/a'} reason=${reason}${detail ? ` (${detail})` : ''}`;
            if (reason === 'already_owned' || reason === 'duplicate_adoption_id' || reason === 'in_flight') {
                logger?.debug?.(msg);
            } else {
                logger?.warn?.(msg);
            }
        }
    }

    function pruneSeen(map, ts) {
        for (const [id, expiresAt] of map.entries()) {
            if (expiresAt <= ts) map.delete(id);
        }
        while (map.size > maxSeenIds) {
            const oldestKey = map.keys().next().value;
            if (oldestKey === undefined) break;
            map.delete(oldestKey);
        }
    }

    function markSeen(playerId, adoptionId, ts) {
        let map = seenByPlayer.get(playerId);
        if (!map) {
            map = new Map();
            seenByPlayer.set(playerId, map);
        }
        pruneSeen(map, ts);
        if (map.has(adoptionId)) return false;
        map.set(adoptionId, ts + dedupeTtlMs);
        pruneSeen(map, ts);
        return true;
    }

    function getWindowBucket(playerId, entryKey) {
        let byKey = windowByPlayer.get(playerId);
        if (!byKey) {
            byKey = new Map();
            windowByPlayer.set(playerId, byKey);
        }
        let bucket = byKey.get(entryKey);
        if (!bucket) {
            bucket = [];
            byKey.set(entryKey, bucket);
        }
        return bucket;
    }

    function reserveWindowQuota(playerId, rule, count, ts) {
        const bucket = getWindowBucket(playerId, rule.key);
        const cutoff = ts - rule.windowMs;
        let writeIdx = 0;
        let used = 0;
        for (let i = 0; i < bucket.length; i += 1) {
            const rec = bucket[i];
            if (rec.ts > cutoff) {
                bucket[writeIdx] = rec;
                used += rec.count;
                writeIdx += 1;
            }
        }
        bucket.length = writeIdx;

        if (used + count > rule.maxPerWindow) {
            return { allowed: false, used, token: null };
        }
        const token = { ts, count };
        bucket.push(token);
        return { allowed: true, used: used + count, token };
    }

    function releaseWindowReservation(playerId, entryKey, token) {
        if (!token) return;
        const bucket = windowByPlayer.get(playerId)?.get(entryKey);
        if (!bucket) return;
        const idx = bucket.indexOf(token);
        if (idx >= 0) bucket.splice(idx, 1);
    }

    function addInFlight(playerId, adoptionId) {
        let set = inFlightByPlayer.get(playerId);
        if (!set) {
            set = new Set();
            inFlightByPlayer.set(playerId, set);
        }
        if (set.has(adoptionId)) return false;
        set.add(adoptionId);
        return true;
    }

    function removeInFlight(playerId, adoptionId) {
        const set = inFlightByPlayer.get(playerId);
        if (!set) return;
        set.delete(adoptionId);
        if (set.size === 0) inFlightByPlayer.delete(playerId);
    }

    function handleDelta(player, delta) {
        if (!bridgeEnabled) return { accepted: false, reason: 'disabled' };
        if (!player || player.connected === false || player.id === undefined || player.id === null) {
            return { accepted: false, reason: 'player_invalid' };
        }

        const playerId = player.id;
        const inventory = player.inventory;
        if (!inventory || typeof inventory.adoptNative !== 'function') {
            if (!warnedMissingApi) {
                warnedMissingApi = true;
                logger?.warn?.('[native-adoption] player.inventory.adoptNative indisponível neste host; adoção nativa desativada em runtime.');
            }
            bumpReject('api_unavailable', playerId, '', 'adoptNative ausente');
            return { accepted: false, reason: 'api_unavailable' };
        }

        if (!delta || typeof delta !== 'object') {
            bumpReject('invalid_delta', playerId, '', 'payload ausente');
            return { accepted: false, reason: 'invalid_delta' };
        }

        const adoptionId = typeof delta.adoptionId === 'string' ? delta.adoptionId.trim() : '';
        if (!adoptionId || adoptionId.length > MAX_ADOPTION_ID_LEN) {
            bumpReject('invalid_adoption_id', playerId, '', 'adoptionId inválido');
            return { accepted: false, reason: 'invalid_adoption_id' };
        }

        const item = delta.item && typeof delta.item === 'object' ? delta.item : null;
        const rawItemId = typeof item?.itemId === 'string' ? item.itemId.trim() : '';
        const rawHolder = typeof item?.holder === 'string' ? item.holder.trim() : '';
        const entryKey = rawItemId && rawHolder ? `${rawItemId.toLowerCase()}@${rawHolder.toLowerCase()}` : '';
        if (!rawItemId || !rawHolder) {
            bumpReject('invalid_item', playerId, entryKey, 'itemId ou holder ausente');
            return { accepted: false, reason: 'invalid_item' };
        }

        // Contrato real do ArcaneMPServer.exe (0x3ca74e..0x3caa29):
        //   delta = { adoptionId, sequence, item: InventoryItem, change: int32, reason: string }
        // `delta.change` é o delta numérico assinado; `delta.item.count` é a contagem da linha.
        // Mantemos fallback defensivo caso `delta.change` venha string/ausente em mocks legados.
        let effectiveCount;
        if (typeof delta.change === 'number') {
            if (!Number.isSafeInteger(delta.change) || delta.change <= 0) {
                bumpReject('not_addition', playerId, entryKey, `change=${String(delta.change)}`);
                return { accepted: false, reason: 'not_addition' };
            }
            effectiveCount = delta.change;
            if (item.count !== undefined && (!Number.isSafeInteger(Number(item.count)) || Number(item.count) <= 0)) {
                bumpReject('invalid_count', playerId, entryKey, `item.count=${String(item.count)}`);
                return { accepted: false, reason: 'invalid_count' };
            }
        } else {
            if (typeof delta.change === 'string' && /^(remov|decreas)/i.test(delta.change.trim())) {
                bumpReject('not_addition', playerId, entryKey, `change=${delta.change}`);
                return { accepted: false, reason: 'not_addition' };
            }
            const itemCount = Number(item.count);
            if (!Number.isSafeInteger(itemCount) || itemCount <= 0) {
                bumpReject('invalid_count', playerId, entryKey, `count=${String(item.count)}`);
                return { accepted: false, reason: 'invalid_count' };
            }
            effectiveCount = itemCount;
        }
        const count = effectiveCount;

        const rule = allowlist.get(entryKey);
        if (!rule || !rule.enabled) {
            bumpReject('not_allowlisted', playerId, entryKey, rule ? 'desabilitado na política' : 'fora da allowlist');
            return { accepted: false, reason: 'not_allowlisted' };
        }

        const ts = now();
        const existingSeen = seenByPlayer.get(playerId);
        if (existingSeen) {
            pruneSeen(existingSeen, ts);
            if (existingSeen.has(adoptionId)) {
                bumpReject('duplicate_adoption_id', playerId, rule.key, adoptionId);
                return { accepted: false, reason: 'duplicate_adoption_id' };
            }
        }

        if (inFlightByPlayer.get(playerId)?.has(adoptionId)) {
            bumpReject('in_flight', playerId, rule.key, adoptionId);
            return { accepted: false, reason: 'in_flight' };
        }

        if (rule.uniqueOnly) {
            if (count !== 1) {
                bumpReject('max_count_exceeded', playerId, rule.key, `uniqueOnly count=${count}`);
                return { accepted: false, reason: 'max_count_exceeded' };
            }
            if (playerOwnsItem(inventory, rule.itemId)) {
                bumpReject('already_owned', playerId, rule.key, 'item único já possuído');
                return { accepted: false, reason: 'already_owned' };
            }
        } else if (count > rule.maxCount) {
            bumpReject('max_count_exceeded', playerId, rule.key, `count=${count} > max=${rule.maxCount}`);
            return { accepted: false, reason: 'max_count_exceeded' };
        }

        const quota = reserveWindowQuota(playerId, rule, count, ts);
        if (!quota.allowed) {
            bumpReject(
                'rate_limited',
                playerId,
                rule.key,
                `usado=${quota.used}+${count} > ${rule.maxPerWindow}/${Math.round(rule.windowMs / 1000)}s`,
            );
            return { accepted: false, reason: 'rate_limited' };
        }

        markSeen(playerId, adoptionId, ts);
        addInFlight(playerId, adoptionId);

        let settled = false;
        const finish = (err, result) => {
            if (settled) return;
            settled = true;
            removeInFlight(playerId, adoptionId);

            if (err) {
                const code = errorCodeOf(err);
                const message = errorMessageOf(err);
                stats.errors += 1;
                // Apenas STALE_NATIVE_DELTA libera a cota da janela (item não foi adicionado).
                // Outros erros mantêm reserva contra spam em loop; NUNCA há retry automático.
                if (code === 'STALE_NATIVE_DELTA') {
                    releaseWindowReservation(playerId, rule.key, quota.token);
                }
                if (NON_RETRYABLE_CODES.has(code)) {
                    logger?.warn?.(
                        `[native-adoption] host recusou ${rawItemId}@${rawHolder} x${count} player=#${playerId} (${code}: ${message})`,
                    );
                } else {
                    logger?.warn?.(
                        `[native-adoption] erro inesperado ao adotar ${rawItemId}@${rawHolder} x${count} player=#${playerId} (${code}: ${message})`,
                    );
                }
                return;
            }

            stats.adopted += 1;
            const rev = result && typeof result === 'object' && result.revision !== undefined
                ? result.revision
                : '?';
            const reasonTag = typeof delta.reason === 'string' && delta.reason.trim()
                ? ` reason=${delta.reason.trim()}`
                : '';
            logger?.info?.(
                `[native-adoption] adotado ${rawItemId}@${rawHolder} +${count} player=#${playerId} rev=${rev} seq=${delta.sequence ?? '?'}${reasonTag}`,
            );
        };

        const adoptOptions = {
            additionsOnly: true,
            holders: [rawHolder],
            itemIds: [rawItemId],
        };

        try {
            const ret = inventory.adoptNative(adoptionId, adoptOptions, (err, result) => {
                try {
                    finish(err, result);
                } catch (cbError) {
                    logger?.error?.(
                        `[native-adoption] exceção no callback de adoção player=#${playerId}: ${errorMessageOf(cbError)}`,
                    );
                }
            });
            if (ret && typeof ret === 'object' && typeof ret.then === 'function') {
                Promise.resolve(ret).then(
                    (res) => finish(null, res),
                    (err) => finish(err, null),
                );
            }
        } catch (syncError) {
            finish(syncError, null);
            return { accepted: false, reason: 'sync_error', error: errorMessageOf(syncError) };
        }

        return { accepted: true, itemId: rawItemId, holder: rawHolder, count, adoptionId };
    }

    function registerListeners() {
        if (listenerRegistered || !events || typeof events.on !== 'function') return false;
        listenerRegistered = true;
        const handler = (player, delta) => {
            try {
                handleDelta(player, delta);
            } catch (error) {
                logger?.error?.(
                    `[native-adoption] falha não tratada em playerInventoryNativeDelta: ${errorMessageOf(error)}`,
                );
            }
        };
        const ret = events.on('playerInventoryNativeDelta', handler);
        if (typeof ret === 'function') listenerDisposer = ret;
        return true;
    }

    function clearPlayer(playerOrId) {
        const playerId = typeof playerOrId === 'object' && playerOrId !== null ? playerOrId.id : playerOrId;
        if (playerId === undefined || playerId === null) return;
        seenByPlayer.delete(playerId);
        windowByPlayer.delete(playerId);
        inFlightByPlayer.delete(playerId);
        const prefix = `${playerId}:`;
        for (const key of Array.from(rejectLogAt.keys())) {
            if (key.startsWith(prefix)) rejectLogAt.delete(key);
        }
    }

    function cleanupAll() {
        if (typeof listenerDisposer === 'function') {
            try { listenerDisposer(); } catch (_) {}
        }
        listenerDisposer = null;
        listenerRegistered = false;
        seenByPlayer.clear();
        windowByPlayer.clear();
        inFlightByPlayer.clear();
        rejectLogAt.clear();
    }

    function getStats() {
        let activeInFlight = 0;
        for (const set of inFlightByPlayer.values()) activeInFlight += set.size;
        return {
            enabled: bridgeEnabled,
            listenerRegistered,
            allowlistEntries: Array.from(allowlist.values()).filter((e) => e.enabled).length,
            adopted: stats.adopted,
            rejected: stats.rejected,
            errors: stats.errors,
            activeInFlight,
            trackedPlayers: new Set([
                ...seenByPlayer.keys(),
                ...windowByPlayer.keys(),
                ...inFlightByPlayer.keys(),
            ]).size,
            rejectedByReason: { ...stats.rejectedByReason },
        };
    }

    function listAllowlist() {
        return Array.from(allowlist.values()).map((entry) => ({ ...entry }));
    }

    return Object.freeze({
        handleDelta,
        registerListeners,
        clearPlayer,
        cleanupAll,
        getStats,
        listAllowlist,
    });
}

module.exports = {
    createNativeAdoptionBridge,
    DEFAULT_ENTRIES,
};
