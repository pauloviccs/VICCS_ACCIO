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
const DEFAULT_LOAD_GUARD_MS = 5000;
const DEFAULT_POST_LOADED_GUARD_MS = 1500;
const MAX_ADOPTION_ID_LEN = 128;

const DEFAULT_ENTRIES = Object.freeze([
    // Fase 1: desabilitado para impedir entrega automática da vassoura extra BroomDarkWizard1
    // no carregamento do personagem. Não remove vassouras já salvas legitimamente.
    Object.freeze({
        itemId: 'BroomDarkWizard1',
        holder: 'BroomStorage',
        enabled: false,
        uniqueOnly: true,
        maxCount: 1,
        maxPerWindow: 1,
        windowMs: 300000,
        reason: 'Desabilitado na Fase 1 (vassoura extra automática no carregamento).',
    }),
    // Fase 1: desabilitado pelo mesmo motivo acima (não apaga posse já persistida).
    Object.freeze({
        itemId: 'BroomDarkWizard1',
        holder: 'ActiveBroom',
        enabled: false,
        uniqueOnly: true,
        maxCount: 1,
        maxPerWindow: 1,
        windowMs: 300000,
        reason: 'Desabilitado na Fase 1 (vassoura extra equipada automaticamente no carregamento).',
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
    Object.freeze({
        itemId: 'WoundCleaning',
        holder: 'HealthPotionStorage',
        enabled: true,
        uniqueOnly: false,
        maxCount: 5,
        maxPerWindow: 10,
        windowMs: 60000,
        reason: 'Fase 1 reteste 12d: permitir pocao Wiggenweld nativa no HealthPotionStorage.',
    }),
    Object.freeze({
        itemId: 'LeapingToadstool_Byproduct',
        holder: 'ResourceInventory',
        enabled: true,
        uniqueOnly: false,
        maxCount: 3,
        maxPerWindow: 10,
        windowMs: 60000,
        reason: 'Cogumelo Saltador nativo (coletavel natural sem auto-loot).',
    }),
]);

const SILENT_OUTCOME_REASONS = new Set([
    'duplicate_adoption_id',
    'in_flight',
    'character_loading',
    'not_addition',
    'api_unavailable',
    'invalid_delta',
    'invalid_adoption_id',
    'invalid_item',
    'invalid_count',
    'already_owned',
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

function readInventoryRevision(inventory) {
    const rev = Number(inventory?.revision);
    return Number.isSafeInteger(rev) && rev >= 0 ? rev : null;
}

function findOwnedHolders(inventory, itemId) {
    const targetLower = String(itemId || '').toLowerCase();
    const holders = new Set();
    let totalCount = 0;
    if (!inventory || !targetLower) {
        return { owned: false, holders: [], totalCount: 0 };
    }
    try {
        if (typeof inventory.list === 'function') {
            const rows = inventory.list();
            if (Array.isArray(rows)) {
                for (const row of rows) {
                    if (
                        row &&
                        typeof row === 'object' &&
                        String(row.itemId || '').toLowerCase() === targetLower
                    ) {
                        const c = Number(row.count);
                        if (Number.isFinite(c) && c > 0) {
                            totalCount += c;
                            holders.add(String(row.holder || 'unknown').trim() || 'unknown');
                        }
                    }
                }
            }
        }
    } catch (_) {}
    if (totalCount > 0) {
        return {
            owned: true,
            holders: Array.from(holders),
            totalCount,
        };
    }
    try {
        if (typeof inventory.has === 'function' && inventory.has(itemId, 1)) {
            return { owned: true, holders: [], totalCount: 1 };
        }
    } catch (_) {}
    return { owned: false, holders: [], totalCount: 0 };
}

function extractPlayerFromPayload(payload) {
    if (!payload || typeof payload !== 'object') return null;
    if (payload.session && typeof payload.session === 'object' && payload.session.player) {
        return payload.session.player;
    }
    if (payload.player && typeof payload.player === 'object') {
        return payload.player;
    }
    return null;
}

function extractCharacterIdFromPayload(payload) {
    const raw = payload?.character?.id ?? payload?.session?.character?.id;
    const id = Number(raw);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function createNativeAdoptionBridge({
    events = null,
    config = {},
    enabled = true,
    logger = null,
    now = () => Date.now(),
    onOutcome = null,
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
    const loadGuardMs = cfg.loadGuardMs === 0
        ? 0
        : normalizePositiveInt(cfg.loadGuardMs, DEFAULT_LOAD_GUARD_MS, 60000);
    const postLoadedGuardMs = cfg.postLoadedGuardMs === 0
        ? 0
        : normalizePositiveInt(cfg.postLoadedGuardMs, DEFAULT_POST_LOADED_GUARD_MS, 30000);

    const allowlist = buildAllowlist(cfg.entries);
    const seenByPlayer = new Map(); // playerId -> Map<adoptionId, expiresAt>
    const windowByPlayer = new Map(); // playerId -> Map<entryKey, Array<{ ts, count }>>
    const inFlightByPlayer = new Map(); // playerId -> Set<adoptionId>
    const rejectLogAt = new Map(); // `${playerId}:${key}:${reason}` -> lastLogTs
    const loadingByPlayer = new Map(); // playerId -> { startedAt, loadedAt, startRevision, characterId, loadedEventSeen }
    const activeCharacterByPlayer = new Map(); // playerId -> characterId
    const epochByPlayer = new Map(); // playerId -> number

    let listenerDisposers = [];
    let listenerRegistered = false;
    let warnedMissingApi = false;

    const stats = {
        adopted: 0,
        rejected: 0,
        errors: 0,
        deferredDuringLoad: 0,
        alreadyOwnedCrossHolder: 0,
        rejectedByReason: Object.create(null),
    };

    function getEpoch(playerId) {
        return epochByPlayer.get(playerId) || 0;
    }

    function bumpEpoch(playerId) {
        const next = getEpoch(playerId) + 1;
        epochByPlayer.set(playerId, next);
        return next;
    }

    function emitOutcome(payload) {
        if (typeof onOutcome !== 'function') return;
        try {
            onOutcome(payload);
        } catch (err) {
            logger?.warn?.(`[native-adoption] exceção em onOutcome: ${errorMessageOf(err)}`);
        }
    }

    function bumpReject(reason, playerId, entryKey, detail, level = null) {
        stats.rejected += 1;
        stats.rejectedByReason[reason] = (stats.rejectedByReason[reason] || 0) + 1;

        const ts = now();
        const logKey = `${playerId}:${entryKey || 'none'}:${reason}`;
        const lastTs = rejectLogAt.get(logKey) || 0;
        if (ts - lastTs >= rejectLogCooldownMs) {
            rejectLogAt.set(logKey, ts);
            const msg = `[native-adoption] recusado player=#${playerId} item=${entryKey || 'n/a'} reason=${reason}${detail ? ` (${detail})` : ''}`;
            const resolvedLevel = level || (
                reason === 'duplicate_adoption_id' || reason === 'in_flight'
                    ? 'debug'
                    : (reason === 'already_owned' || reason === 'character_loading' ? 'info' : 'warn')
            );
            if (resolvedLevel === 'debug') {
                logger?.debug?.(msg);
            } else if (resolvedLevel === 'info') {
                logger?.info?.(msg);
            } else {
                logger?.warn?.(msg);
            }
            return true;
        }
        return false;
    }

    function checkLoadingGuard(playerId, inventory, ts) {
        const state = loadingByPlayer.get(playerId);
        if (!state) return false;
        const currentRev = readInventoryRevision(inventory);
        // Assim que hmp-inventory aplica replace() e a revisão avança, a guarda libera na hora.
        if (state.startRevision !== null && currentRev !== null && currentRev > state.startRevision) {
            loadingByPlayer.delete(playerId);
            return false;
        }
        if (state.loadedEventSeen) {
            if (postLoadedGuardMs <= 0 || ts - state.loadedAt >= postLoadedGuardMs) {
                loadingByPlayer.delete(playerId);
                return false;
            }
            return true;
        }
        if (loadGuardMs <= 0 || ts - state.startedAt >= loadGuardMs) {
            loadingByPlayer.delete(playerId);
            return false;
        }
        return true;
    }

    function onCharacterLoading(payload) {
        const player = extractPlayerFromPayload(payload);
        if (!player || player.id === undefined || player.id === null) return;
        const playerId = player.id;
        const nextCharacterId = extractCharacterIdFromPayload(payload);
        const prevCharacterId = activeCharacterByPlayer.get(playerId) ?? null;
        if (nextCharacterId !== null && prevCharacterId !== null && nextCharacterId !== prevCharacterId) {
            clearPlayer(playerId);
        } else {
            // Invalida callbacks atrasados de um carregamento anterior sem perder janela anti-faucet do mesmo personagem.
            bumpEpoch(playerId);
            inFlightByPlayer.delete(playerId);
        }
        if (nextCharacterId !== null) {
            activeCharacterByPlayer.set(playerId, nextCharacterId);
        }
        if (loadGuardMs > 0 || postLoadedGuardMs > 0) {
            loadingByPlayer.set(playerId, {
                startedAt: now(),
                loadedAt: 0,
                startRevision: readInventoryRevision(player.inventory),
                characterId: nextCharacterId,
                loadedEventSeen: false,
            });
        }
    }

    function onCharacterLoaded(payload) {
        const player = extractPlayerFromPayload(payload);
        if (!player || player.id === undefined || player.id === null) return;
        const playerId = player.id;
        const nextCharacterId = extractCharacterIdFromPayload(payload);
        if (nextCharacterId !== null) {
            activeCharacterByPlayer.set(playerId, nextCharacterId);
        }
        const state = loadingByPlayer.get(playerId);
        if (!state) return;
        const currentRev = readInventoryRevision(player.inventory);
        if (state.startRevision !== null && currentRev !== null && currentRev > state.startRevision) {
            loadingByPlayer.delete(playerId);
            return;
        }
        if (postLoadedGuardMs <= 0) {
            loadingByPlayer.delete(playerId);
            return;
        }
        // hmp-inventory:1435 dispara onCharacterLoading sem retornar a Promise para hmp-core:542,
        // então hmp:character:loaded pode chegar antes do replace() concluir.
        state.loadedEventSeen = true;
        state.loadedAt = now();
    }

    function onCharacterUnloading(payload) {
        const player = extractPlayerFromPayload(payload);
        if (!player || player.id === undefined || player.id === null) return;
        clearPlayer(player.id);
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
            const detail = rule ? 'desabilitado na política' : 'fora da allowlist';
            const shouldNotify = bumpReject('not_allowlisted', playerId, entryKey, detail);
            // Não notifica ruído de item explicitamente desabilitado na política (ex.: BroomDarkWizard1 no carregamento).
            if (shouldNotify && !rule && !SILENT_OUTCOME_REASONS.has('not_allowlisted')) {
                emitOutcome({
                    outcome: 'rejected',
                    player,
                    itemId: rawItemId,
                    holder: rawHolder,
                    count,
                    reason: 'not_allowlisted',
                    detail,
                    errorCode: null,
                    ts: now(),
                });
            }
            return { accepted: false, reason: 'not_allowlisted' };
        }

        const ts = now();
        if (checkLoadingGuard(playerId, inventory, ts)) {
            stats.deferredDuringLoad += 1;
            const loadState = loadingByPlayer.get(playerId);
            const revLabel = readInventoryRevision(inventory);
            bumpReject(
                'character_loading',
                playerId,
                rule.key,
                `evento durante carregamento do personagem seq=${delta.sequence ?? '?'} rev=${revLabel ?? '?'} startRev=${loadState?.startRevision ?? '?'} postLoaded=${Boolean(loadState?.loadedEventSeen)}`,
                'info',
            );
            return { accepted: false, reason: 'character_loading' };
        }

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
                const detail = `uniqueOnly count=${count}`;
                const shouldNotify = bumpReject('max_count_exceeded', playerId, rule.key, detail);
                if (shouldNotify && !SILENT_OUTCOME_REASONS.has('max_count_exceeded')) {
                    emitOutcome({
                        outcome: 'rejected',
                        player,
                        itemId: rawItemId,
                        holder: rawHolder,
                        count,
                        reason: 'max_count_exceeded',
                        detail,
                        errorCode: null,
                        ts,
                    });
                }
                return { accepted: false, reason: 'max_count_exceeded' };
            }
            const ownership = findOwnedHolders(inventory, rule.itemId);
            if (ownership.owned) {
                const rawHolderLower = rawHolder.toLowerCase();
                const crossHolder = ownership.holders.length > 0
                    && !ownership.holders.some((h) => h.toLowerCase() === rawHolderLower);
                if (crossHolder) {
                    stats.alreadyOwnedCrossHolder += 1;
                }
                const existingLabel = ownership.holders.length > 0 ? ownership.holders.join(',') : 'unknown';
                const revLabel = readInventoryRevision(inventory);
                bumpReject(
                    'already_owned',
                    playerId,
                    rule.key,
                    `item unico persistido preservado; adicao duplicada ignorada existing=[${existingLabel}] existingCount=${ownership.totalCount} deltaCount=${count} seq=${delta.sequence ?? '?'} rev=${revLabel ?? '?'} crossHolder=${crossHolder}`,
                    'info',
                );
                return {
                    accepted: false,
                    reason: 'already_owned',
                    existingHolders: ownership.holders,
                    existingCount: ownership.totalCount,
                    crossHolder,
                };
            }
        } else if (count > rule.maxCount) {
            const detail = `count=${count} > max=${rule.maxCount}`;
            const shouldNotify = bumpReject('max_count_exceeded', playerId, rule.key, detail);
            if (shouldNotify && !SILENT_OUTCOME_REASONS.has('max_count_exceeded')) {
                emitOutcome({
                    outcome: 'rejected',
                    player,
                    itemId: rawItemId,
                    holder: rawHolder,
                    count,
                    reason: 'max_count_exceeded',
                    detail,
                    errorCode: null,
                    ts,
                });
            }
            return { accepted: false, reason: 'max_count_exceeded' };
        }

        const quota = reserveWindowQuota(playerId, rule, count, ts);
        if (!quota.allowed) {
            const detail = `usado=${quota.used}+${count} > ${rule.maxPerWindow}/${Math.round(rule.windowMs / 1000)}s`;
            const shouldNotify = bumpReject(
                'rate_limited',
                playerId,
                rule.key,
                detail,
            );
            if (shouldNotify && !SILENT_OUTCOME_REASONS.has('rate_limited')) {
                emitOutcome({
                    outcome: 'rejected',
                    player,
                    itemId: rawItemId,
                    holder: rawHolder,
                    count,
                    reason: 'rate_limited',
                    detail,
                    errorCode: null,
                    ts,
                });
            }
            return { accepted: false, reason: 'rate_limited' };
        }

        const callEpoch = getEpoch(playerId);
        markSeen(playerId, adoptionId, ts);
        addInFlight(playerId, adoptionId);

        let settled = false;
        const finish = (err, result) => {
            if (settled) return;
            settled = true;
            if (getEpoch(playerId) === callEpoch) {
                removeInFlight(playerId, adoptionId);
            }

            if (err) {
                const code = errorCodeOf(err);
                const message = errorMessageOf(err);
                const errTs = now();
                stats.errors += 1;
                // Apenas STALE_NATIVE_DELTA libera a cota da janela (item não foi adicionado).
                // Outros erros mantêm reserva contra spam em loop; NUNCA há retry automático.
                if (code === 'STALE_NATIVE_DELTA' && getEpoch(playerId) === callEpoch) {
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
                const errKey = `${playerId}:${rule.key}:${code}`;
                const lastErrTs = rejectLogAt.get(errKey) || 0;
                if (errTs - lastErrTs >= rejectLogCooldownMs) {
                    rejectLogAt.set(errKey, errTs);
                    emitOutcome({
                        outcome: NON_RETRYABLE_CODES.has(code) ? 'rejected' : 'error',
                        player,
                        itemId: rawItemId,
                        holder: rawHolder,
                        count,
                        reason: code,
                        detail: message,
                        errorCode: code,
                        ts: errTs,
                    });
                }
                return;
            }

            stats.adopted += 1;
            const revNum = result && typeof result === 'object' && result.revision !== undefined
                ? result.revision
                : null;
            const rev = revNum !== null ? revNum : '?';
            const pickupReason = typeof delta.reason === 'string' && delta.reason.trim()
                ? delta.reason.trim()
                : '';
            const reasonTag = pickupReason ? ` reason=${pickupReason}` : '';
            logger?.info?.(
                `[native-adoption] adotado ${rawItemId}@${rawHolder} +${count} player=#${playerId} rev=${rev} seq=${delta.sequence ?? '?'}${reasonTag}`,
            );
            emitOutcome({
                outcome: 'adopted',
                player,
                itemId: rawItemId,
                holder: rawHolder,
                count,
                reason: pickupReason || 'native_pickup',
                revision: revNum,
                sequence: delta.sequence ?? null,
                adoptionId,
                ts: now(),
            });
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

    function bindEvent(eventName, fn) {
        const ret = events.on(eventName, fn);
        if (typeof ret === 'function') listenerDisposers.push(ret);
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
        bindEvent('playerInventoryNativeDelta', handler);
        bindEvent('hmp:character:loading', (payload) => {
            try {
                onCharacterLoading(payload);
            } catch (error) {
                logger?.error?.(`[native-adoption] falha em hmp:character:loading: ${errorMessageOf(error)}`);
            }
        });
        bindEvent('hmp:character:loaded', (payload) => {
            try {
                onCharacterLoaded(payload);
            } catch (error) {
                logger?.error?.(`[native-adoption] falha em hmp:character:loaded: ${errorMessageOf(error)}`);
            }
        });
        bindEvent('hmp:character:unloading', (payload) => {
            try {
                onCharacterUnloading(payload);
            } catch (error) {
                logger?.error?.(`[native-adoption] falha em hmp:character:unloading: ${errorMessageOf(error)}`);
            }
        });
        return true;
    }

    function clearPlayer(playerOrId) {
        const playerId = typeof playerOrId === 'object' && playerOrId !== null ? playerOrId.id : playerOrId;
        if (playerId === undefined || playerId === null) return;
        bumpEpoch(playerId);
        seenByPlayer.delete(playerId);
        windowByPlayer.delete(playerId);
        inFlightByPlayer.delete(playerId);
        loadingByPlayer.delete(playerId);
        activeCharacterByPlayer.delete(playerId);
        const prefix = `${playerId}:`;
        for (const key of Array.from(rejectLogAt.keys())) {
            if (key.startsWith(prefix)) rejectLogAt.delete(key);
        }
    }

    function cleanupAll() {
        for (const dispose of listenerDisposers) {
            try { dispose(); } catch (_) {}
        }
        listenerDisposers = [];
        listenerRegistered = false;
        seenByPlayer.clear();
        windowByPlayer.clear();
        inFlightByPlayer.clear();
        loadingByPlayer.clear();
        activeCharacterByPlayer.clear();
        epochByPlayer.clear();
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
            deferredDuringLoad: stats.deferredDuringLoad,
            alreadyOwnedCrossHolder: stats.alreadyOwnedCrossHolder,
            activeInFlight,
            trackedPlayers: new Set([
                ...seenByPlayer.keys(),
                ...windowByPlayer.keys(),
                ...inFlightByPlayer.keys(),
                ...loadingByPlayer.keys(),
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
