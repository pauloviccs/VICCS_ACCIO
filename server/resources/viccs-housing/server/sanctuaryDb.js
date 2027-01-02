// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Persistence (MariaDB + Memory Fallback)
// Arquivo: server/sanctuaryDb.js
// Tabelas: viccs_house_sanctuary_layouts,
//          viccs_house_sanctuary_history,
//          viccs_house_expansion_ops
// IMPORTANTE: NUNCA lê, altera ou apaga viccs_house_layouts.
// ═══════════════════════════════════════════════════════════════

'use strict';

const SANCTUARY_SCHEMA_VERSION = 2;
const DEFAULT_LIGHTING = 'default';
const MAX_ROOM_ID_LEN = 128;
const MAX_LIGHTING_LEN = 64;
const MAX_REASON_LEN = 64;
const MAX_OP_ID_LEN = 96;
const MAX_EXPANSION_ID_LEN = 64;
const MAX_ITEM_ID_LEN = 128;
const MAX_STATUS_LEN = 32;

const SANCTUARY_LOCK_IDS = Object.freeze([
    'Nurture_SancExpansion01',
    'Nurture_SancExpansion02',
    'Nurture_SancExpansion03',
    'DEV_Nurture_SancExpansion03Available',
    'Nurture_BiomeUnlock_Forest',
    'Nurture_BiomeUnlock_Grasslands',
    'Nurture_BiomeUnlock_Coastal',
    'Nurture_BiomeUnlock_Swamp',
    'Nurture_SancInitialDressing01',
    'Nurture_SancInitialDressing02',
    'Nurture_SancInitialDressing03',
    'Nurture_SancInitialDressing04',
    'SanctuaryLightingAvailable',
]);

const SANCTUARY_LOCK_SET = new Set(SANCTUARY_LOCK_IDS);

const SANCTUARY_LAYOUTS_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_sanctuary_layouts (
    house_id BIGINT NOT NULL PRIMARY KEY,
    room_id VARCHAR(128) NOT NULL,
    schema_version INT NOT NULL DEFAULT 2,
    version INT NOT NULL DEFAULT 1,
    layout_json LONGTEXT NOT NULL,
    locks_json LONGTEXT NOT NULL,
    lighting VARCHAR(64) NOT NULL DEFAULT 'default',
    object_count INT NOT NULL DEFAULT 0,
    backup_json LONGTEXT NULL,
    updated_at BIGINT NOT NULL,
    KEY idx_sanctuary_layouts_room (room_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const SANCTUARY_HISTORY_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_sanctuary_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    house_id BIGINT NOT NULL,
    version INT NOT NULL DEFAULT 0,
    reason VARCHAR(64) NOT NULL DEFAULT 'save',
    layout_json LONGTEXT NOT NULL,
    locks_json LONGTEXT NOT NULL,
    lighting VARCHAR(64) NOT NULL DEFAULT 'default',
    created_at BIGINT NOT NULL,
    KEY idx_sanctuary_history_house (house_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const SANCTUARY_EXPANSION_OPS_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_expansion_ops (
    op_id VARCHAR(96) NOT NULL PRIMARY KEY,
    house_id BIGINT NOT NULL,
    character_id BIGINT NOT NULL,
    expansion_id VARCHAR(64) NOT NULL,
    item_id VARCHAR(128) NOT NULL DEFAULT '',
    lock_keys_json LONGTEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    created_at BIGINT NOT NULL,
    KEY idx_expansion_ops_house (house_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const ALL_SANCTUARY_TABLE_SQL = Object.freeze([
    SANCTUARY_LAYOUTS_SQL,
    SANCTUARY_HISTORY_SQL,
    SANCTUARY_EXPANSION_OPS_SQL,
]);

function toPositiveId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toNonNegInt(value, fallback = 0) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function normalizeText(value, maxLen = 128) {
    return String(value ?? '').trim().slice(0, maxLen);
}

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function rowsOf(res) {
    if (!res) return [];
    if (Array.isArray(res)) {
        if (res.length === 2 && Array.isArray(res[0]) && !Array.isArray(res[1])) return res[0];
        return res;
    }
    if (Array.isArray(res.rows)) return res.rows;
    return [];
}

function insertIdOf(res) {
    if (!res) return 0;
    if (typeof res.insertId === 'number' || typeof res.insertId === 'bigint') return Number(res.insertId);
    if (Array.isArray(res) && res[0] && res[0].insertId != null) return Number(res[0].insertId);
    return 0;
}

function safeClone(value, fallback = null) {
    try {
        return JSON.parse(JSON.stringify(value));
    } catch (_) {
        return fallback;
    }
}

function safeJsonParse(raw) {
    if (raw === null || raw === undefined) return { ok: false, value: null };
    if (typeof raw === 'object') {
        const cloned = safeClone(raw, undefined);
        return cloned === undefined ? { ok: false, value: null } : { ok: true, value: cloned };
    }
    if (typeof raw !== 'string') return { ok: false, value: null };
    try {
        return { ok: true, value: JSON.parse(raw) };
    } catch (_) {
        return { ok: false, value: null };
    }
}

function safeJsonStringify(value) {
    return JSON.stringify(value);
}

/**
 * Garante que todos os 13 locks nativos do ArcaneMP estejam sempre explicitamente presentes.
 * @param {object} locksObj
 * @returns {Record<string, boolean>}
 */
function normalizeAllLocks(locksObj) {
    const src = isPlainObject(locksObj) ? locksObj : {};
    const out = {};
    for (const lockId of SANCTUARY_LOCK_IDS) {
        out[lockId] = Boolean(src[lockId]);
    }
    return out;
}

/**
 * Valida um patch de locks contra os 13 IDs nativos permitidos.
 * @param {object} lockPatch
 * @returns {{ ok: boolean, invalidKeys: string[], normalizedPatch: Record<string, boolean> }}
 */
function validateLockPatch(lockPatch) {
    if (lockPatch === null || lockPatch === undefined) {
        return { ok: true, invalidKeys: [], normalizedPatch: {} };
    }
    if (!isPlainObject(lockPatch)) {
        return { ok: false, invalidKeys: ['<not_an_object>'], normalizedPatch: {} };
    }
    const invalidKeys = [];
    const normalizedPatch = {};
    for (const key of Object.keys(lockPatch)) {
        if (!SANCTUARY_LOCK_SET.has(key)) {
            invalidKeys.push(key);
        } else {
            normalizedPatch[key] = Boolean(lockPatch[key]);
        }
    }
    return {
        ok: invalidKeys.length === 0,
        invalidKeys,
        normalizedPatch,
    };
}

/**
 * Gera e valida o roomId estável de uma moradia.
 * @param {number|string} houseId
 * @returns {string}
 */
function getSanctuaryRoomId(houseId) {
    const hid = toPositiveId(houseId);
    if (!hid) {
        const err = new Error(`houseId inválido para roomId do Santuário: ${String(houseId)}`);
        err.code = 'invalid_house_id';
        throw err;
    }
    const roomId = `house:${hid}`;
    if (roomId.length < 1 || roomId.length > MAX_ROOM_ID_LEN) {
        const err = new Error(`roomId fora do limite permitido (1..${MAX_ROOM_ID_LEN}): ${roomId.length}`);
        err.code = 'invalid_room_id';
        throw err;
    }
    return roomId;
}

/**
 * Valida uma string roomId já construída.
 * @param {string} roomId
 * @param {number} [expectedHouseId]
 * @returns {string}
 */
function assertValidRoomId(roomId, expectedHouseId = 0) {
    const clean = typeof roomId === 'string' ? roomId.trim() : '';
    if (clean.length < 1 || clean.length > MAX_ROOM_ID_LEN) {
        const err = new Error(`roomId inválido (esperado 1..${MAX_ROOM_ID_LEN} chars).`);
        err.code = 'invalid_room_id';
        throw err;
    }
    if (expectedHouseId > 0) {
        const expected = getSanctuaryRoomId(expectedHouseId);
        if (clean !== expected) {
            const err = new Error(`roomId "${clean}" não corresponde à casa "${expected}".`);
            err.code = 'room_id_mismatch';
            throw err;
        }
    }
    return clean;
}

/**
 * Extrai o houseId a partir de um roomId "house:<id>".
 * @param {string} roomId
 * @returns {number}
 */
function parseSanctuaryRoomId(roomId) {
    if (typeof roomId !== 'string') return 0;
    const trimmed = roomId.trim();
    if (!trimmed.startsWith('house:') || trimmed.length > MAX_ROOM_ID_LEN) return 0;
    return toPositiveId(trimmed.slice('house:'.length));
}

function normalizeLighting(lighting, fallback = DEFAULT_LIGHTING) {
    const clean = normalizeText(lighting, MAX_LIGHTING_LEN);
    return clean || fallback;
}

/**
 * Valida um payload de layout vindo do runtime ou do banco.
 * Aceita objeto puro ou JSON string; rejeita valores corrompidos.
 * @param {unknown} rawLayout
 * @returns {{ ok: boolean, value: object|null, code?: string }}
 */
function validateLayoutPayload(rawLayout) {
    const parsed = safeJsonParse(rawLayout);
    if (!parsed.ok || !isPlainObject(parsed.value)) {
        return { ok: false, value: null, code: 'corrupted_layout_json' };
    }
    const obj = parsed.value;
    if (obj.objects !== undefined && !Array.isArray(obj.objects)) {
        return { ok: false, value: null, code: 'invalid_objects_field' };
    }
    if (obj.beasts !== undefined && !Array.isArray(obj.beasts)) {
        return { ok: false, value: null, code: 'invalid_beasts_field' };
    }
    if (obj.locks !== undefined && !isPlainObject(obj.locks)) {
        return { ok: false, value: null, code: 'invalid_locks_field' };
    }
    if (obj.lighting !== undefined && typeof obj.lighting !== 'string') {
        return { ok: false, value: null, code: 'invalid_lighting_field' };
    }
    try {
        JSON.stringify(obj);
    } catch (_) {
        return { ok: false, value: null, code: 'unserializable_layout' };
    }
    return { ok: true, value: obj };
}

/**
 * Cria um layout v2 vazio com todos os 13 locks explícitos.
 * @param {object} [overrides]
 */
function createEmptySanctuaryLayout(overrides = {}) {
    return {
        schemaVersion: SANCTUARY_SCHEMA_VERSION,
        objects: [],
        beasts: [],
        locks: normalizeAllLocks(overrides.locks),
        lighting: normalizeLighting(overrides.lighting, DEFAULT_LIGHTING),
    };
}

/**
 * Normaliza um layout para schema v2 preservando campos extras nativos do ArcaneMP.
 * @param {object} rawLayout
 * @param {object} [locksOverride]
 * @param {string} [lightingOverride]
 */
function normalizeSanctuaryLayout(rawLayout, locksOverride = undefined, lightingOverride = undefined) {
    const base = isPlainObject(rawLayout) ? safeClone(rawLayout, {}) : {};
    const locks = normalizeAllLocks(locksOverride !== undefined ? locksOverride : base.locks);
    const lighting = normalizeLighting(
        lightingOverride !== undefined ? lightingOverride : base.lighting,
        DEFAULT_LIGHTING,
    );
    const objects = Array.isArray(base.objects) ? base.objects : [];
    const beasts = Array.isArray(base.beasts) ? base.beasts : [];

    return {
        ...base,
        schemaVersion: SANCTUARY_SCHEMA_VERSION,
        objects,
        beasts,
        locks,
        lighting,
    };
}

function buildBackupSnapshot(record) {
    if (!record) return null;
    return {
        schemaVersion: SANCTUARY_SCHEMA_VERSION,
        version: toNonNegInt(record.version, 1),
        roomId: record.roomId,
        layout: safeClone(record.layout, createEmptySanctuaryLayout()),
        locks: normalizeAllLocks(record.locks),
        lighting: normalizeLighting(record.lighting, DEFAULT_LIGHTING),
        objectCount: toNonNegInt(record.objectCount, 0),
        updatedAt: toNonNegInt(record.updatedAt, 0),
    };
}

function parseBackupJson(raw) {
    if (!raw) return null;
    const parsed = safeJsonParse(raw);
    if (!parsed.ok || !isPlainObject(parsed.value)) return null;
    const layoutCheck = validateLayoutPayload(parsed.value.layout);
    if (!layoutCheck.ok) return null;
    const locks = normalizeAllLocks(parsed.value.locks ?? layoutCheck.value.locks);
    const lighting = normalizeLighting(parsed.value.lighting ?? layoutCheck.value.lighting, DEFAULT_LIGHTING);
    const layout = normalizeSanctuaryLayout(layoutCheck.value, locks, lighting);
    return {
        schemaVersion: SANCTUARY_SCHEMA_VERSION,
        version: toNonNegInt(parsed.value.version, 0),
        roomId: typeof parsed.value.roomId === 'string' ? parsed.value.roomId : '',
        layout,
        locks,
        lighting,
        objectCount: layout.objects.length,
        updatedAt: toNonNegInt(parsed.value.updatedAt, 0),
    };
}

function mapLayoutRow(row) {
    if (!row || typeof row !== 'object') return null;
    const houseId = toPositiveId(row.house_id);
    if (!houseId) return null;
    const roomId = normalizeText(row.room_id, MAX_ROOM_ID_LEN) || getSanctuaryRoomId(houseId);
    const layoutParsed = validateLayoutPayload(row.layout_json);
    const locksParsed = safeJsonParse(row.locks_json);
    const locks = normalizeAllLocks(
        locksParsed.ok && isPlainObject(locksParsed.value)
            ? locksParsed.value
            : layoutParsed.value?.locks,
    );
    const lighting = normalizeLighting(row.lighting ?? layoutParsed.value?.lighting, DEFAULT_LIGHTING);
    const corrupted = !layoutParsed.ok;
    const layout = corrupted ? null : normalizeSanctuaryLayout(layoutParsed.value, locks, lighting);
    const backup = parseBackupJson(row.backup_json);

    return {
        houseId,
        roomId,
        schemaVersion: toNonNegInt(row.schema_version, SANCTUARY_SCHEMA_VERSION),
        version: toNonNegInt(row.version, 1),
        layout,
        locks,
        lighting,
        objectCount: layout ? layout.objects.length : toNonNegInt(row.object_count, 0),
        backup,
        updatedAt: toNonNegInt(row.updated_at, 0),
        corrupted,
        corruptionCode: corrupted ? layoutParsed.code : null,
    };
}

function mapHistoryRow(row) {
    if (!row || typeof row !== 'object') return null;
    const layoutParsed = safeJsonParse(row.layout_json);
    const locksParsed = safeJsonParse(row.locks_json);
    const locks = normalizeAllLocks(
        locksParsed.ok && isPlainObject(locksParsed.value)
            ? locksParsed.value
            : layoutParsed.value?.locks,
    );
    const lighting = normalizeLighting(row.lighting, DEFAULT_LIGHTING);

    return {
        id: toPositiveId(row.id),
        houseId: toPositiveId(row.house_id),
        version: toNonNegInt(row.version, 0),
        reason: normalizeText(row.reason || 'save', MAX_REASON_LEN) || 'save',
        layout: layoutParsed.ok ? layoutParsed.value : null,
        locks,
        lighting,
        createdAt: toNonNegInt(row.created_at, 0),
    };
}

function mapExpansionOpRow(row) {
    if (!row || typeof row !== 'object') return null;
    const keysParsed = safeJsonParse(row.lock_keys_json);
    return {
        opId: normalizeText(row.op_id, MAX_OP_ID_LEN),
        houseId: toPositiveId(row.house_id),
        characterId: toPositiveId(row.character_id),
        expansionId: normalizeText(row.expansion_id, MAX_EXPANSION_ID_LEN),
        itemId: normalizeText(row.item_id, MAX_ITEM_ID_LEN),
        lockKeys: keysParsed.ok && Array.isArray(keysParsed.value) ? keysParsed.value.map(String) : [],
        status: normalizeText(row.status || 'pending', MAX_STATUS_LEN) || 'pending',
        createdAt: toNonNegInt(row.created_at, 0),
    };
}

/**
 * Repositório in-memory (fallback automático quando mysql não está disponível).
 */
function createMemorySanctuaryDb({ nowFn = () => Date.now() } = {}) {
    const layouts = new Map();
    const history = [];
    const expansionOps = new Map();
    let nextHistoryId = 1;

    function cloneLayoutRecord(rec) {
        if (!rec) return null;
        return {
            houseId: rec.houseId,
            roomId: rec.roomId,
            schemaVersion: rec.schemaVersion,
            version: rec.version,
            layout: rec.corrupted ? null : safeClone(rec.layout, createEmptySanctuaryLayout()),
            locks: normalizeAllLocks(rec.locks),
            lighting: rec.lighting,
            objectCount: rec.objectCount,
            backup: rec.backup ? safeClone(rec.backup, null) : null,
            updatedAt: rec.updatedAt,
            corrupted: Boolean(rec.corrupted),
            corruptionCode: rec.corruptionCode || null,
        };
    }

    function pushHistoryEntry({ houseId, version, reason, layout, locks, lighting, createdAt }) {
        const entry = {
            id: nextHistoryId++,
            houseId,
            version: toNonNegInt(version, 0),
            reason: normalizeText(reason || 'save', MAX_REASON_LEN) || 'save',
            layout: safeClone(layout, {}),
            locks: normalizeAllLocks(locks),
            lighting: normalizeLighting(lighting, DEFAULT_LIGHTING),
            createdAt: toNonNegInt(createdAt, nowFn()),
        };
        history.push(entry);
        return safeClone(entry, entry);
    }

    function hasHistoryVersion(houseId, version) {
        return history.some((entry) => entry.houseId === houseId && entry.version === version);
    }

    return {
        mode: 'memory',

        async initSchema() {
            return { ok: true, mode: 'memory' };
        },

        async getLayout(houseId) {
            const hid = toPositiveId(houseId);
            if (!hid) return null;
            return cloneLayoutRecord(layouts.get(hid) || null);
        },

        async saveLayout({ houseId, roomId, layout, locks, lighting, reason = 'save' } = {}) {
            const hid = toPositiveId(houseId);
            if (!hid) {
                const err = new Error('houseId inválido para salvar layout do Santuário.');
                err.code = 'invalid_house_id';
                throw err;
            }
            const resolvedRoomId = roomId ? assertValidRoomId(roomId, hid) : getSanctuaryRoomId(hid);
            const validation = validateLayoutPayload(layout);
            if (!validation.ok) {
                const err = new Error(`Layout inválido (${validation.code}).`);
                err.code = validation.code;
                throw err;
            }

            const existing = layouts.get(hid) || null;
            const now = toNonNegInt(nowFn(), Date.now());
            const normalizedLocks = normalizeAllLocks(locks !== undefined ? locks : validation.value.locks);
            const normalizedLighting = normalizeLighting(
                lighting !== undefined ? lighting : validation.value.lighting,
                existing?.lighting || DEFAULT_LIGHTING,
            );
            const normalizedLayout = normalizeSanctuaryLayout(
                validation.value,
                normalizedLocks,
                normalizedLighting,
            );

            let backup = existing?.backup ? safeClone(existing.backup, null) : null;
            let nextVersion = 1;

            if (existing) {
                if (!existing.corrupted) {
                    if (!hasHistoryVersion(hid, existing.version)) {
                        pushHistoryEntry({
                            houseId: hid,
                            version: existing.version,
                            reason: 'pre_overwrite',
                            layout: existing.layout,
                            locks: existing.locks,
                            lighting: existing.lighting,
                            createdAt: existing.updatedAt || now,
                        });
                    }
                    backup = buildBackupSnapshot(existing);
                }
                nextVersion = existing.version + 1;
            }

            const saved = {
                houseId: hid,
                roomId: resolvedRoomId,
                schemaVersion: SANCTUARY_SCHEMA_VERSION,
                version: nextVersion,
                layout: normalizedLayout,
                locks: normalizedLocks,
                lighting: normalizedLighting,
                objectCount: normalizedLayout.objects.length,
                backup,
                updatedAt: now,
                corrupted: false,
                corruptionCode: null,
            };

            layouts.set(hid, saved);
            pushHistoryEntry({
                houseId: hid,
                version: nextVersion,
                reason,
                layout: normalizedLayout,
                locks: normalizedLocks,
                lighting: normalizedLighting,
                createdAt: now,
            });

            return cloneLayoutRecord(saved);
        },

        async appendHistory({ houseId, version = 0, reason = 'snapshot', layout = {}, locks = {}, lighting = DEFAULT_LIGHTING } = {}) {
            const hid = toPositiveId(houseId);
            if (!hid) {
                const err = new Error('houseId inválido para histórico do Santuário.');
                err.code = 'invalid_house_id';
                throw err;
            }
            return pushHistoryEntry({
                houseId: hid,
                version,
                reason,
                layout,
                locks,
                lighting,
                createdAt: nowFn(),
            });
        },

        async rollbackToPrevious(houseId) {
            const hid = toPositiveId(houseId);
            if (!hid) return { ok: false, code: 'invalid_house_id' };
            const current = layouts.get(hid) || null;
            if (!current) return { ok: false, code: 'not_found' };

            let target = current.backup ? safeClone(current.backup, null) : null;
            if (!target) {
                const candidate = [...history]
                    .filter((e) => e.houseId === hid && e.version > 0 && e.version < current.version && e.reason !== 'legacy_backup')
                    .sort((a, b) => b.id - a.id)
                    .find((e) => validateLayoutPayload(e.layout).ok);
                if (candidate) {
                    target = {
                        schemaVersion: SANCTUARY_SCHEMA_VERSION,
                        version: candidate.version,
                        roomId: current.roomId,
                        layout: normalizeSanctuaryLayout(candidate.layout, candidate.locks, candidate.lighting),
                        locks: normalizeAllLocks(candidate.locks),
                        lighting: normalizeLighting(candidate.lighting, DEFAULT_LIGHTING),
                        objectCount: Array.isArray(candidate.layout?.objects) ? candidate.layout.objects.length : 0,
                        updatedAt: candidate.createdAt,
                    };
                }
            }

            if (!target) return { ok: false, code: 'no_backup' };

            const now = toNonNegInt(nowFn(), Date.now());
            const locks = normalizeAllLocks(target.locks);
            const lighting = normalizeLighting(target.lighting, DEFAULT_LIGHTING);
            const restoredLayout = normalizeSanctuaryLayout(target.layout, locks, lighting);
            const nextVersion = current.version + 1;

            if (!current.corrupted && current.layout) {
                pushHistoryEntry({
                    houseId: hid,
                    version: current.version,
                    reason: 'pre_rollback',
                    layout: current.layout,
                    locks: current.locks,
                    lighting: current.lighting,
                    createdAt: current.updatedAt || now,
                });
            }

            const updated = {
                houseId: hid,
                roomId: current.roomId || getSanctuaryRoomId(hid),
                schemaVersion: SANCTUARY_SCHEMA_VERSION,
                version: nextVersion,
                layout: restoredLayout,
                locks,
                lighting,
                objectCount: restoredLayout.objects.length,
                backup: safeClone(target, null),
                updatedAt: now,
                corrupted: false,
                corruptionCode: null,
            };

            layouts.set(hid, updated);
            pushHistoryEntry({
                houseId: hid,
                version: nextVersion,
                reason: 'rollback',
                layout: restoredLayout,
                locks,
                lighting,
                createdAt: now,
            });

            return {
                ok: true,
                restoredFromVersion: target.version,
                layout: cloneLayoutRecord(updated),
            };
        },

        async recordExpansionOp({
            opId,
            houseId,
            characterId = 0,
            expansionId = '',
            itemId = '',
            lockKeys = [],
            status = 'pending',
        } = {}) {
            const cleanOpId = normalizeText(opId, MAX_OP_ID_LEN);
            const hid = toPositiveId(houseId);
            if (!cleanOpId || !hid) {
                const err = new Error('opId e houseId são obrigatórios para registrar expansão.');
                err.code = 'invalid_expansion_op';
                throw err;
            }
            const existing = expansionOps.get(cleanOpId);
            if (existing) {
                const updated = {
                    ...existing,
                    status: normalizeText(status || existing.status, MAX_STATUS_LEN) || existing.status,
                };
                expansionOps.set(cleanOpId, updated);
                return { ...safeClone(updated, updated), existed: true };
            }
            const record = {
                opId: cleanOpId,
                houseId: hid,
                characterId: toNonNegInt(characterId, 0),
                expansionId: normalizeText(expansionId, MAX_EXPANSION_ID_LEN),
                itemId: normalizeText(itemId, MAX_ITEM_ID_LEN),
                lockKeys: Array.isArray(lockKeys) ? lockKeys.map(String) : [],
                status: normalizeText(status || 'pending', MAX_STATUS_LEN) || 'pending',
                createdAt: toNonNegInt(nowFn(), Date.now()),
            };
            expansionOps.set(cleanOpId, record);
            return { ...safeClone(record, record), existed: false };
        },

        async getExpansionOp(opId) {
            const cleanOpId = normalizeText(opId, MAX_OP_ID_LEN);
            if (!cleanOpId) return null;
            const found = expansionOps.get(cleanOpId) || null;
            return found ? safeClone(found, null) : null;
        },

        async deleteExpansionOp(opId) {
            const cleanOpId = normalizeText(opId, MAX_OP_ID_LEN);
            if (!cleanOpId) return false;
            return expansionOps.delete(cleanOpId);
        },

        async listHistory(houseId, limit = 20) {
            const hid = toPositiveId(houseId);
            if (!hid) return [];
            const max = Math.max(1, Math.min(200, Math.floor(Number(limit) || 20)));
            return history
                .filter((entry) => entry.houseId === hid)
                .sort((a, b) => b.id - a.id)
                .slice(0, max)
                .map((entry) => ({
                    ...safeClone(entry, entry),
                    locks: normalizeAllLocks(entry.locks),
                }));
        },

        // Utilitário interno para testes simularem corrupção de JSON persistido.
        _corruptRawLayoutForTest(houseId, rawBadValue = '{invalid') {
            const hid = toPositiveId(houseId);
            const existing = layouts.get(hid);
            if (!existing) return false;
            layouts.set(hid, {
                ...existing,
                layout: rawBadValue,
                corrupted: true,
                corruptionCode: 'corrupted_layout_json',
            });
            return true;
        },
    };
}

/**
 * Cria o repositório de persistência do Santuário (MariaDB com fallback in-memory quando mysql ausente).
 * @param {{ mysql?: object|null, logger?: object|null, nowFn?: () => number }} [opts]
 */
function createSanctuaryDb({ mysql = null, logger = null, nowFn = () => Date.now() } = {}) {
    const hasMysql = Boolean(mysql && typeof mysql.query === 'function');
    if (!hasMysql) {
        logger?.info?.('[viccs-housing][sanctuary-db] MySQL indisponível — usando fallback in-memory.');
        return createMemorySanctuaryDb({ nowFn });
    }

    let initPromise = null;

    async function initSchema() {
        if (initPromise) return initPromise;
        initPromise = (async () => {
            for (const ddl of ALL_SANCTUARY_TABLE_SQL) {
                await mysql.query(ddl);
            }
            return { ok: true, mode: 'mysql' };
        })().catch((err) => {
            initPromise = null;
            logger?.error?.(`[viccs-housing][sanctuary-db] Falha em initSchema: ${err?.message || String(err)}`);
            throw err;
        });
        return initPromise;
    }

    async function insertHistoryRow({ houseId, version, reason, layout, locks, lighting, createdAt }) {
        const res = await mysql.query(
            `INSERT INTO viccs_house_sanctuary_history
                (house_id, version, reason, layout_json, locks_json, lighting, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                houseId,
                toNonNegInt(version, 0),
                normalizeText(reason || 'save', MAX_REASON_LEN) || 'save',
                safeJsonStringify(layout),
                safeJsonStringify(normalizeAllLocks(locks)),
                normalizeLighting(lighting, DEFAULT_LIGHTING),
                toNonNegInt(createdAt, nowFn()),
            ],
        );
        return {
            id: insertIdOf(res),
            houseId,
            version: toNonNegInt(version, 0),
            reason: normalizeText(reason || 'save', MAX_REASON_LEN) || 'save',
            layout: safeClone(layout, {}),
            locks: normalizeAllLocks(locks),
            lighting: normalizeLighting(lighting, DEFAULT_LIGHTING),
            createdAt: toNonNegInt(createdAt, nowFn()),
        };
    }

    async function hasHistoryVersion(houseId, version) {
        const rows = rowsOf(await mysql.query(
            `SELECT id FROM viccs_house_sanctuary_history
             WHERE house_id = ? AND version = ? LIMIT 1`,
            [houseId, toNonNegInt(version, 0)],
        ));
        return rows.length > 0;
    }

    async function getLayout(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT house_id, room_id, schema_version, version, layout_json,
                    locks_json, lighting, object_count, backup_json, updated_at
             FROM viccs_house_sanctuary_layouts
             WHERE house_id = ? LIMIT 1`,
            [hid],
        ));
        return rows.length ? mapLayoutRow(rows[0]) : null;
    }

    async function saveLayout({ houseId, roomId, layout, locks, lighting, reason = 'save' } = {}) {
        const hid = toPositiveId(houseId);
        if (!hid) {
            const err = new Error('houseId inválido para salvar layout do Santuário.');
            err.code = 'invalid_house_id';
            throw err;
        }
        const resolvedRoomId = roomId ? assertValidRoomId(roomId, hid) : getSanctuaryRoomId(hid);
        const validation = validateLayoutPayload(layout);
        if (!validation.ok) {
            const err = new Error(`Layout inválido (${validation.code}).`);
            err.code = validation.code;
            throw err;
        }

        const existing = await getLayout(hid);
        const now = toNonNegInt(nowFn(), Date.now());
        const normalizedLocks = normalizeAllLocks(locks !== undefined ? locks : validation.value.locks);
        const normalizedLighting = normalizeLighting(
            lighting !== undefined ? lighting : validation.value.lighting,
            existing?.lighting || DEFAULT_LIGHTING,
        );
        const normalizedLayout = normalizeSanctuaryLayout(
            validation.value,
            normalizedLocks,
            normalizedLighting,
        );

        let backupSnapshot = existing?.backup ? safeClone(existing.backup, null) : null;
        let nextVersion = 1;

        if (existing) {
            if (!existing.corrupted && existing.layout) {
                const alreadyLogged = await hasHistoryVersion(hid, existing.version);
                if (!alreadyLogged) {
                    await insertHistoryRow({
                        houseId: hid,
                        version: existing.version,
                        reason: 'pre_overwrite',
                        layout: existing.layout,
                        locks: existing.locks,
                        lighting: existing.lighting,
                        createdAt: existing.updatedAt || now,
                    });
                }
                backupSnapshot = buildBackupSnapshot(existing);
            }
            nextVersion = existing.version + 1;

            await mysql.query(
                `UPDATE viccs_house_sanctuary_layouts
                 SET room_id = ?, schema_version = ?, version = ?, layout_json = ?,
                     locks_json = ?, lighting = ?, object_count = ?, backup_json = ?, updated_at = ?
                 WHERE house_id = ?`,
                [
                    resolvedRoomId,
                    SANCTUARY_SCHEMA_VERSION,
                    nextVersion,
                    safeJsonStringify(normalizedLayout),
                    safeJsonStringify(normalizedLocks),
                    normalizedLighting,
                    normalizedLayout.objects.length,
                    backupSnapshot ? safeJsonStringify(backupSnapshot) : null,
                    now,
                    hid,
                ],
            );
        } else {
            await mysql.query(
                `INSERT INTO viccs_house_sanctuary_layouts
                    (house_id, room_id, schema_version, version, layout_json,
                     locks_json, lighting, object_count, backup_json, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    hid,
                    resolvedRoomId,
                    SANCTUARY_SCHEMA_VERSION,
                    nextVersion,
                    safeJsonStringify(normalizedLayout),
                    safeJsonStringify(normalizedLocks),
                    normalizedLighting,
                    normalizedLayout.objects.length,
                    null,
                    now,
                ],
            );
        }

        await insertHistoryRow({
            houseId: hid,
            version: nextVersion,
            reason,
            layout: normalizedLayout,
            locks: normalizedLocks,
            lighting: normalizedLighting,
            createdAt: now,
        });

        return {
            houseId: hid,
            roomId: resolvedRoomId,
            schemaVersion: SANCTUARY_SCHEMA_VERSION,
            version: nextVersion,
            layout: normalizedLayout,
            locks: normalizedLocks,
            lighting: normalizedLighting,
            objectCount: normalizedLayout.objects.length,
            backup: backupSnapshot,
            updatedAt: now,
            corrupted: false,
            corruptionCode: null,
        };
    }

    async function appendHistory({
        houseId,
        version = 0,
        reason = 'snapshot',
        layout = {},
        locks = {},
        lighting = DEFAULT_LIGHTING,
    } = {}) {
        const hid = toPositiveId(houseId);
        if (!hid) {
            const err = new Error('houseId inválido para histórico do Santuário.');
            err.code = 'invalid_house_id';
            throw err;
        }
        return insertHistoryRow({
            houseId: hid,
            version,
            reason,
            layout,
            locks,
            lighting,
            createdAt: nowFn(),
        });
    }

    async function listHistory(houseId, limit = 20) {
        const hid = toPositiveId(houseId);
        if (!hid) return [];
        const max = Math.max(1, Math.min(200, Math.floor(Number(limit) || 20)));
        const rows = rowsOf(await mysql.query(
            `SELECT id, house_id, version, reason, layout_json, locks_json, lighting, created_at
             FROM viccs_house_sanctuary_history
             WHERE house_id = ?
             ORDER BY id DESC
             LIMIT ?`,
            [hid, max],
        ));
        return rows.map(mapHistoryRow).filter(Boolean);
    }

    async function rollbackToPrevious(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid) return { ok: false, code: 'invalid_house_id' };
        const current = await getLayout(hid);
        if (!current) return { ok: false, code: 'not_found' };

        let target = current.backup ? safeClone(current.backup, null) : null;
        if (!target) {
            const hist = await listHistory(hid, 50);
            const candidate = hist.find((e) => (
                e.version > 0
                && e.version < current.version
                && e.reason !== 'legacy_backup'
                && validateLayoutPayload(e.layout).ok
            ));
            if (candidate) {
                target = {
                    schemaVersion: SANCTUARY_SCHEMA_VERSION,
                    version: candidate.version,
                    roomId: current.roomId,
                    layout: normalizeSanctuaryLayout(candidate.layout, candidate.locks, candidate.lighting),
                    locks: normalizeAllLocks(candidate.locks),
                    lighting: normalizeLighting(candidate.lighting, DEFAULT_LIGHTING),
                    objectCount: Array.isArray(candidate.layout?.objects) ? candidate.layout.objects.length : 0,
                    updatedAt: candidate.createdAt,
                };
            }
        }

        if (!target) return { ok: false, code: 'no_backup' };

        const now = toNonNegInt(nowFn(), Date.now());
        const locks = normalizeAllLocks(target.locks);
        const lighting = normalizeLighting(target.lighting, DEFAULT_LIGHTING);
        const restoredLayout = normalizeSanctuaryLayout(target.layout, locks, lighting);
        const nextVersion = current.version + 1;

        if (!current.corrupted && current.layout) {
            await insertHistoryRow({
                houseId: hid,
                version: current.version,
                reason: 'pre_rollback',
                layout: current.layout,
                locks: current.locks,
                lighting: current.lighting,
                createdAt: current.updatedAt || now,
            });
        }

        await mysql.query(
            `UPDATE viccs_house_sanctuary_layouts
             SET schema_version = ?, version = ?, layout_json = ?,
                 locks_json = ?, lighting = ?, object_count = ?, backup_json = ?, updated_at = ?
             WHERE house_id = ?`,
            [
                SANCTUARY_SCHEMA_VERSION,
                nextVersion,
                safeJsonStringify(restoredLayout),
                safeJsonStringify(locks),
                lighting,
                restoredLayout.objects.length,
                safeJsonStringify(target),
                now,
                hid,
            ],
        );

        await insertHistoryRow({
            houseId: hid,
            version: nextVersion,
            reason: 'rollback',
            layout: restoredLayout,
            locks,
            lighting,
            createdAt: now,
        });

        return {
            ok: true,
            restoredFromVersion: target.version,
            layout: {
                houseId: hid,
                roomId: current.roomId,
                schemaVersion: SANCTUARY_SCHEMA_VERSION,
                version: nextVersion,
                layout: restoredLayout,
                locks,
                lighting,
                objectCount: restoredLayout.objects.length,
                backup: safeClone(target, null),
                updatedAt: now,
                corrupted: false,
                corruptionCode: null,
            },
        };
    }

    async function recordExpansionOp({
        opId,
        houseId,
        characterId = 0,
        expansionId = '',
        itemId = '',
        lockKeys = [],
        status = 'pending',
    } = {}) {
        const cleanOpId = normalizeText(opId, MAX_OP_ID_LEN);
        const hid = toPositiveId(houseId);
        if (!cleanOpId || !hid) {
            const err = new Error('opId e houseId são obrigatórios para registrar expansão.');
            err.code = 'invalid_expansion_op';
            throw err;
        }
        const existing = await getExpansionOp(cleanOpId);
        if (existing) {
            const nextStatus = normalizeText(status || existing.status, MAX_STATUS_LEN) || existing.status;
            if (nextStatus !== existing.status) {
                await mysql.query(
                    'UPDATE viccs_house_expansion_ops SET status = ? WHERE op_id = ?',
                    [nextStatus, cleanOpId],
                );
            }
            return { ...existing, status: nextStatus, existed: true };
        }
        const createdAt = toNonNegInt(nowFn(), Date.now());
        const normalizedKeys = Array.isArray(lockKeys) ? lockKeys.map(String) : [];
        const normalizedStatus = normalizeText(status || 'pending', MAX_STATUS_LEN) || 'pending';
        await mysql.query(
            `INSERT INTO viccs_house_expansion_ops
                (op_id, house_id, character_id, expansion_id, item_id, lock_keys_json, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                cleanOpId,
                hid,
                toNonNegInt(characterId, 0),
                normalizeText(expansionId, MAX_EXPANSION_ID_LEN),
                normalizeText(itemId, MAX_ITEM_ID_LEN),
                safeJsonStringify(normalizedKeys),
                normalizedStatus,
                createdAt,
            ],
        );
        return {
            opId: cleanOpId,
            houseId: hid,
            characterId: toNonNegInt(characterId, 0),
            expansionId: normalizeText(expansionId, MAX_EXPANSION_ID_LEN),
            itemId: normalizeText(itemId, MAX_ITEM_ID_LEN),
            lockKeys: normalizedKeys,
            status: normalizedStatus,
            createdAt,
            existed: false,
        };
    }

    async function getExpansionOp(opId) {
        const cleanOpId = normalizeText(opId, MAX_OP_ID_LEN);
        if (!cleanOpId) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT op_id, house_id, character_id, expansion_id, item_id, lock_keys_json, status, created_at
             FROM viccs_house_expansion_ops
             WHERE op_id = ? LIMIT 1`,
            [cleanOpId],
        ));
        return rows.length ? mapExpansionOpRow(rows[0]) : null;
    }

    async function deleteExpansionOp(opId) {
        const cleanOpId = normalizeText(opId, MAX_OP_ID_LEN);
        if (!cleanOpId) return false;
        const res = await mysql.query(
            'DELETE FROM viccs_house_expansion_ops WHERE op_id = ?',
            [cleanOpId],
        );
        return Boolean(res?.affectedRows > 0 || res?.[0]?.affectedRows > 0);
    }

    return {
        mode: 'mysql',
        initSchema,
        getLayout,
        saveLayout,
        appendHistory,
        rollbackToPrevious,
        recordExpansionOp,
        getExpansionOp,
        deleteExpansionOp,
        listHistory,
    };
}


module.exports = {
    SANCTUARY_SCHEMA_VERSION,
    DEFAULT_LIGHTING,
    SANCTUARY_LOCK_IDS,
    SANCTUARY_LAYOUTS_SQL,
    SANCTUARY_HISTORY_SQL,
    SANCTUARY_EXPANSION_OPS_SQL,
    ALL_SANCTUARY_TABLE_SQL,
    normalizeAllLocks,
    validateLockPatch,
    getSanctuaryRoomId,
    assertValidRoomId,
    parseSanctuaryRoomId,
    normalizeLighting,
    validateLayoutPayload,
    createEmptySanctuaryLayout,
    normalizeSanctuaryLayout,
    createMemorySanctuaryDb,
    createSanctuaryDb,
};
