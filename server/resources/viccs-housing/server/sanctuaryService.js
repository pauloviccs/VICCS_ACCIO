// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Room Lifecycle & Debounced Persistence
// Arquivo: server/sanctuaryService.js
// Gerencia salas nativas ArcaneMP (Sanctuary.load / Sanctuary.get),
// debounce de 2s no sanctuaryChanged, rollback seguro e backup
// não-destrutivo do layout legado.
// ═══════════════════════════════════════════════════════════════

'use strict';

const {
    SANCTUARY_SCHEMA_VERSION,
    DEFAULT_LIGHTING,
    SANCTUARY_LOCK_IDS,
    normalizeAllLocks,
    validateLockPatch,
    getSanctuaryRoomId,
    parseSanctuaryRoomId,
    normalizeLighting,
    validateLayoutPayload,
    createEmptySanctuaryLayout,
    normalizeSanctuaryLayout,
    createMemorySanctuaryDb,
} = require('./sanctuaryDb');

const DEFAULT_SAVE_DEBOUNCE_MS = 2000;

function toPositiveId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function safeClone(value, fallback = null) {
    try {
        return JSON.parse(JSON.stringify(value));
    } catch (_) {
        return fallback;
    }
}

function resolveHouseIdFromEvent(payload) {
    if (typeof payload === 'number') return toPositiveId(payload);
    if (typeof payload === 'string') return parseSanctuaryRoomId(payload);
    if (payload && typeof payload === 'object') {
        if (payload.roomId) return parseSanctuaryRoomId(String(payload.roomId));
        if (payload.houseId) return toPositiveId(payload.houseId);
    }
    return 0;
}

/**
 * Cria o serviço de gerenciamento de salas Santuário (ArcaneMP).
 * Degrada de forma segura (available: false) se globalThis.Sanctuary não existir.
 *
 * @param {object} [opts]
 * @param {object} [opts.db] - Instância criada por createSanctuaryDb / createMemorySanctuaryDb
 * @param {object|null} [opts.sanctuaryApi] - API nativa Sanctuary (default: globalThis.Sanctuary)
 * @param {object|null} [opts.events] - Barramento Events (on / off / emit)
 * @param {object} [opts.config] - Config opcional ({ saveDebounceMs, onRoomReloaded })
 * @param {object|null} [opts.logger] - Logger
 * @param {() => number} [opts.nowFn]
 * @param {Function} [opts.setTimeoutFn]
 * @param {Function} [opts.clearTimeoutFn]
 */
function createSanctuaryService({
    db = null,
    sanctuaryApi = undefined,
    events = null,
    config = {},
    logger = null,
    nowFn = () => Date.now(),
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
} = {}) {
    const store = db || createMemorySanctuaryDb({ nowFn });
    let cfg = config && typeof config === 'object' ? { ...config } : {};
    let saveDebounceMs = Number(cfg.saveDebounceMs) > 0
        ? Math.floor(Number(cfg.saveDebounceMs))
        : DEFAULT_SAVE_DEBOUNCE_MS;

    const loadedRooms = new Map();
    const loadingPromises = new Map();
    const pendingTimers = new Map();
    let eventHandler = null;
    let eventsAttached = false;

    function getApi() {
        return sanctuaryApi === undefined ? globalThis.Sanctuary : sanctuaryApi;
    }

    function isAvailable() {
        const api = getApi();
        return Boolean(api && typeof api.load === 'function' && typeof api.get === 'function');
    }

    function emitReloaded(payload) {
        if (typeof cfg.onRoomReloaded === 'function') {
            try {
                cfg.onRoomReloaded(payload);
            } catch (err) {
                logger?.warn?.(`[viccs-housing][sanctuary] Falha em onRoomReloaded: ${err?.message || String(err)}`);
            }
        }
        if (events && typeof events.emit === 'function') {
            try {
                events.emit('viccs:housing:sanctuary:reloaded', payload);
            } catch (err) {
                logger?.warn?.(`[viccs-housing][sanctuary] Falha ao emitir reload: ${err?.message || String(err)}`);
            }
        }
    }

    function clearTimer(houseId) {
        const timer = pendingTimers.get(houseId);
        if (timer !== undefined) {
            clearTimeoutFn(timer);
            pendingTimers.delete(houseId);
        }
    }

    /**
     * Garante que a sala da casa esteja carregada do DB e aplicada em Sanctuary.load uma única vez.
     * Se o registro no DB estiver corrompido, tenta rollback para a última versão boa.
     * @param {number} houseId
     */
    async function ensureLoaded(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, available: isAvailable(), code: 'invalid_house_id' };

        const roomId = getSanctuaryRoomId(hid);
        if (!isAvailable()) {
            return { ok: false, available: false, code: 'sanctuary_unavailable', houseId: hid, roomId };
        }

        const existingLoaded = loadedRooms.get(hid);
        if (existingLoaded) {
            return {
                ok: true,
                available: true,
                cached: true,
                houseId: hid,
                roomId,
                record: safeClone(existingLoaded.record, existingLoaded.record),
            };
        }

        if (loadingPromises.has(hid)) {
            return loadingPromises.get(hid);
        }

        const promise = (async () => {
            try {
                let record = await store.getLayout(hid);
                let rolledBack = false;

                if (record && (record.corrupted || !validateLayoutPayload(record.layout).ok)) {
                    logger?.warn?.(`[viccs-housing][sanctuary] Layout corrompido no DB para ${roomId} — tentando rollback.`);
                    const rb = await store.rollbackToPrevious(hid);
                    if (rb.ok && rb.layout) {
                        record = rb.layout;
                        rolledBack = true;
                    } else {
                        const empty = createEmptySanctuaryLayout();
                        record = await store.saveLayout({
                            houseId: hid,
                            roomId,
                            layout: empty,
                            locks: empty.locks,
                            lighting: empty.lighting,
                            reason: 'corrupted_recovery',
                        });
                        rolledBack = true;
                    }
                }

                if (!record) {
                    const empty = createEmptySanctuaryLayout();
                    record = await store.saveLayout({
                        houseId: hid,
                        roomId,
                        layout: empty,
                        locks: empty.locks,
                        lighting: empty.lighting,
                        reason: 'initial',
                    });
                }

                const normalizedLocks = normalizeAllLocks(record.locks);
                const normalizedLighting = normalizeLighting(record.lighting, DEFAULT_LIGHTING);
                const normalizedLayout = normalizeSanctuaryLayout(
                    record.layout,
                    normalizedLocks,
                    normalizedLighting,
                );
                const normalizedRecord = {
                    ...record,
                    roomId,
                    schemaVersion: SANCTUARY_SCHEMA_VERSION,
                    layout: normalizedLayout,
                    locks: normalizedLocks,
                    lighting: normalizedLighting,
                    objectCount: normalizedLayout.objects.length,
                };

                await getApi().load(roomId, normalizedLayout);

                loadedRooms.set(hid, {
                    houseId: hid,
                    roomId,
                    record: normalizedRecord,
                    loadedAt: nowFn(),
                });

                return {
                    ok: true,
                    available: true,
                    cached: false,
                    rolledBack,
                    houseId: hid,
                    roomId,
                    record: safeClone(normalizedRecord, normalizedRecord),
                };
            } catch (err) {
                logger?.error?.(`[viccs-housing][sanctuary] Erro em ensureLoaded(${roomId}): ${err?.message || String(err)}`);
                return {
                    ok: false,
                    available: isAvailable(),
                    code: err?.code || 'load_failed',
                    error: err?.message || String(err),
                    houseId: hid,
                    roomId,
                };
            } finally {
                loadingPromises.delete(hid);
            }
        })();

        loadingPromises.set(hid, promise);
        return promise;
    }

    /**
     * Valida chaves contra os 13 locks nativos, salva nova versão com TODOS os 13 locks explícitos
     * e recarrega a sala no runtime nativo, emitindo evento/callback para recarregar ocupantes.
     *
     * @param {number} houseId
     * @param {Record<string, boolean>} [lockPatch]
     * @param {string|null} [lightingPatch]
     * @param {string} [reason]
     */
    async function applyLocksAndReload(houseId, lockPatch = {}, lightingPatch = null, reason = 'lock_update') {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, available: isAvailable(), code: 'invalid_house_id' };

        const validation = validateLockPatch(lockPatch);
        if (!validation.ok) {
            return {
                ok: false,
                available: isAvailable(),
                code: 'invalid_lock_key',
                invalidKeys: validation.invalidKeys,
                houseId: hid,
            };
        }

        const roomId = getSanctuaryRoomId(hid);
        clearTimer(hid);

        let baseRecord = await store.getLayout(hid);
        if (!baseRecord || baseRecord.corrupted) {
            const cached = loadedRooms.get(hid)?.record;
            baseRecord = cached || {
                houseId: hid,
                roomId,
                schemaVersion: SANCTUARY_SCHEMA_VERSION,
                version: 0,
                layout: createEmptySanctuaryLayout(),
                locks: normalizeAllLocks({}),
                lighting: DEFAULT_LIGHTING,
                objectCount: 0,
            };
        }

        // Se a sala já estiver ativa no runtime, preserva mudanças ainda não salvas
        let baseLayout = baseRecord.layout;
        if (loadedRooms.has(hid) && isAvailable()) {
            try {
                const liveRaw = await getApi().get(roomId);
                const liveCheck = validateLayoutPayload(liveRaw);
                if (liveCheck.ok) {
                    baseLayout = liveCheck.value;
                }
            } catch (_) {
                // Mantém o último layout bom do DB/cache
            }
        }

        const nextLocks = normalizeAllLocks({
            ...normalizeAllLocks(baseRecord.locks),
            ...validation.normalizedPatch,
        });
        const nextLighting = lightingPatch !== null && lightingPatch !== undefined && String(lightingPatch).trim() !== ''
            ? normalizeLighting(lightingPatch, baseRecord.lighting || DEFAULT_LIGHTING)
            : normalizeLighting(baseRecord.lighting, DEFAULT_LIGHTING);
        const nextLayout = normalizeSanctuaryLayout(baseLayout, nextLocks, nextLighting);

        const saved = await store.saveLayout({
            houseId: hid,
            roomId,
            layout: nextLayout,
            locks: nextLocks,
            lighting: nextLighting,
            reason,
        });

        const available = isAvailable();
        let reloaded = false;
        if (available) {
            await getApi().load(roomId, nextLayout);
            loadedRooms.set(hid, {
                houseId: hid,
                roomId,
                record: saved,
                loadedAt: nowFn(),
            });
            reloaded = true;
        }

        const eventPayload = {
            houseId: hid,
            roomId,
            version: saved.version,
            reason,
            locks: nextLocks,
            lighting: nextLighting,
            reloaded,
            available,
        };
        emitReloaded(eventPayload);

        return {
            ok: true,
            available,
            reloaded,
            houseId: hid,
            roomId,
            version: saved.version,
            locks: nextLocks,
            lighting: nextLighting,
            record: safeClone(saved, saved),
        };
    }

    /**
     * Lê o estado atual em Sanctuary.get(roomId), valida e persiste nova versão.
     * Em caso de falha ou JSON corrompido, mantém intacta a última versão boa.
     * @param {number} houseId
     * @param {string} [reason]
     */
    async function flushSave(houseId, reason = 'flush') {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, available: isAvailable(), code: 'invalid_house_id' };

        clearTimer(hid);

        const roomId = getSanctuaryRoomId(hid);
        if (!isAvailable()) {
            return { ok: false, available: false, code: 'sanctuary_unavailable', houseId: hid, roomId };
        }

        let liveRaw;
        try {
            liveRaw = await getApi().get(roomId);
        } catch (err) {
            logger?.warn?.(`[viccs-housing][sanctuary] Falha em Sanctuary.get(${roomId}): ${err?.message || String(err)}`);
            const current = await store.getLayout(hid);
            return {
                ok: false,
                available: true,
                saved: false,
                code: 'sanctuary_get_failed',
                error: err?.message || String(err),
                keptVersion: current?.version || 0,
                houseId: hid,
                roomId,
            };
        }

        const validation = validateLayoutPayload(liveRaw);
        if (!validation.ok) {
            logger?.warn?.(`[viccs-housing][sanctuary] Dados corrompidos ao salvar ${roomId} (${validation.code}) — mantendo última versão boa.`);
            const current = await store.getLayout(hid);
            return {
                ok: false,
                available: true,
                saved: false,
                code: 'corrupted_layout',
                reasonCode: validation.code,
                keptVersion: current?.version || 0,
                layout: current?.layout ? safeClone(current.layout, null) : null,
                houseId: hid,
                roomId,
            };
        }

        const cachedRecord = loadedRooms.get(hid)?.record || await store.getLayout(hid);
        const locks = normalizeAllLocks(
            validation.value.locks !== undefined ? validation.value.locks : cachedRecord?.locks,
        );
        const lighting = normalizeLighting(
            validation.value.lighting !== undefined ? validation.value.lighting : cachedRecord?.lighting,
            DEFAULT_LIGHTING,
        );
        const normalizedLayout = normalizeSanctuaryLayout(validation.value, locks, lighting);

        const saved = await store.saveLayout({
            houseId: hid,
            roomId,
            layout: normalizedLayout,
            locks,
            lighting,
            reason,
        });

        loadedRooms.set(hid, {
            houseId: hid,
            roomId,
            record: saved,
            loadedAt: loadedRooms.get(hid)?.loadedAt || nowFn(),
        });

        return {
            ok: true,
            available: true,
            saved: true,
            houseId: hid,
            roomId,
            version: saved.version,
            locks: saved.locks,
            lighting: saved.lighting,
            record: safeClone(saved, saved),
        };
    }

    /**
     * Agenda salvamento com debounce (default 2000ms).
     * @param {number} houseId
     */
    function scheduleSave(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, scheduled: false, code: 'invalid_house_id' };

        clearTimer(hid);
        const timer = setTimeoutFn(() => {
            pendingTimers.delete(hid);
            flushSave(hid, 'sanctuary_changed').catch((err) => {
                logger?.error?.(`[viccs-housing][sanctuary] Falha no flush debounced (${hid}): ${err?.message || String(err)}`);
            });
        }, saveDebounceMs);

        pendingTimers.set(hid, timer);
        return { ok: true, scheduled: true, houseId: hid, delayMs: saveDebounceMs };
    }

    /**
     * Quando o último ocupante sai (occupantCount === 0), salva e libera a sala da memória local.
     * @param {number} houseId
     * @param {number} [occupantCount]
     */
    async function unloadIfEmpty(houseId, occupantCount = 0) {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, unloaded: false, code: 'invalid_house_id' };

        if (Number(occupantCount) > 0) {
            return { ok: true, unloaded: false, reason: 'occupied', houseId: hid };
        }

        const wasLoaded = loadedRooms.has(hid);
        const hadPending = pendingTimers.has(hid);
        clearTimer(hid);

        let flushResult = null;
        if (wasLoaded || hadPending) {
            flushResult = await flushSave(hid, 'unload_empty');
        }

        loadedRooms.delete(hid);
        return {
            ok: true,
            unloaded: wasLoaded || hadPending,
            houseId: hid,
            roomId: getSanctuaryRoomId(hid),
            flushResult,
        };
    }

    /**
     * Restaura explicitamente a versão anterior válida do banco e recarrega a sala se estiver ativa.
     * @param {number} houseId
     */
    async function rollback(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, code: 'invalid_house_id' };
        clearTimer(hid);
        const rb = await store.rollbackToPrevious(hid);
        if (!rb.ok) return rb;

        const roomId = getSanctuaryRoomId(hid);
        let reloaded = false;
        if (isAvailable() && loadedRooms.has(hid)) {
            await getApi().load(roomId, rb.layout.layout);
            loadedRooms.set(hid, {
                houseId: hid,
                roomId,
                record: rb.layout,
                loadedAt: nowFn(),
            });
            reloaded = true;
        }
        emitReloaded({
            houseId: hid,
            roomId,
            version: rb.layout.version,
            reason: 'rollback',
            locks: rb.layout.locks,
            lighting: rb.layout.lighting,
            reloaded,
            available: isAvailable(),
        });
        return { ...rb, reloaded };
    }

    /**
     * Salva um snapshot somente leitura do layout legado em viccs_house_sanctuary_history
     * SEM tocar ou apagar viccs_house_layouts.
     * @param {number} houseId
     * @param {Array<object>} [legacyRows]
     */
    async function backupLegacyLayout(houseId, legacyRows = []) {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, code: 'invalid_house_id' };

        const rows = Array.isArray(legacyRows) ? safeClone(legacyRows, []) : [];
        const snapshot = {
            schemaVersion: 1,
            legacy: true,
            readOnly: true,
            rowCount: rows.length,
            rows,
            backedUpAt: nowFn(),
        };

        const entry = await store.appendHistory({
            houseId: hid,
            version: 0,
            reason: 'legacy_backup',
            layout: snapshot,
            locks: normalizeAllLocks({}),
            lighting: DEFAULT_LIGHTING,
        });

        return {
            ok: true,
            houseId: hid,
            rowCount: rows.length,
            historyEntry: entry,
        };
    }

    /**
     * Registra listener idempotente para o evento nativo sanctuaryChanged.
     */
    function attachEvents() {
        if (eventsAttached) return { ok: true, attached: true, alreadyAttached: true };
        if (!events || typeof events.on !== 'function') {
            return { ok: false, attached: false, code: 'events_unavailable' };
        }

        eventHandler = (payload) => {
            const hid = resolveHouseIdFromEvent(payload);
            if (!hid) return;
            scheduleSave(hid);
        };
        events.on('sanctuaryChanged', eventHandler);
        eventsAttached = true;
        return { ok: true, attached: true, alreadyAttached: false };
    }

    /**
     * Encerra o serviço: cancela timers, faz flush de todas as salas pendentes/ativas e limpa estado.
     */
    async function stop() {
        const houseIds = new Set([...loadedRooms.keys(), ...pendingTimers.keys()]);
        for (const hid of pendingTimers.keys()) {
            clearTimer(hid);
        }

        const results = [];
        if (isAvailable()) {
            for (const hid of houseIds) {
                // eslint-disable-next-line no-await-in-loop
                const res = await flushSave(hid, 'resource_stop');
                results.push(res);
            }
        }

        if (eventsAttached && eventHandler && events && typeof events.off === 'function') {
            events.off('sanctuaryChanged', eventHandler);
        }
        eventHandler = null;
        eventsAttached = false;
        loadedRooms.clear();

        return {
            ok: true,
            flushedCount: results.filter((r) => r.ok && r.saved).length,
            results,
        };
    }

    function getStatus() {
        return {
            available: isAvailable(),
            dbMode: store.mode || 'unknown',
            saveDebounceMs,
            eventsAttached,
            loadedHouseIds: [...loadedRooms.keys()],
            pendingHouseIds: [...pendingTimers.keys()],
        };
    }

    function updateConfig(nextConfig) {
        if (!nextConfig || typeof nextConfig !== 'object') return cfg;
        cfg = { ...cfg, ...nextConfig };
        if (Number(cfg.saveDebounceMs) > 0) {
            saveDebounceMs = Math.floor(Number(cfg.saveDebounceMs));
        }
        return cfg;
    }

    return {
        db: store,
        SANCTUARY_LOCK_IDS,
        getRoomId: getSanctuaryRoomId,
        updateConfig,
        isAvailable,
        getStatus,
        ensureLoaded,
        applyLocksAndReload,
        scheduleSave,
        flushSave,
        unloadIfEmpty,
        rollback,
        backupLegacyLayout,
        attachEvents,
        stop,
    };
}


module.exports = {
    SANCTUARY_LOCK_IDS,
    DEFAULT_SAVE_DEBOUNCE_MS,
    normalizeAllLocks,
    validateLockPatch,
    getSanctuaryRoomId,
    parseSanctuaryRoomId,
    createSanctuaryService,
};
