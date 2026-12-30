// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Persistência MySQL / Memória de Life Skills
// Arquivo: server/resources/viccs-lifeskills/server/database.js
//
// Tabelas idempotentes (hmp-mysql):
//  1. viccs_lifeskill_progress
//  2. viccs_lifeskill_discoveries
//  3. viccs_lifeskill_ledger
//  4. viccs_lifeskill_furniture
//
// Fallback automático em memória quando `mysql` não estiver disponível
// (ex.: testes unitários ou boot degradado controlado).
// ═══════════════════════════════════════════════════════════════

'use strict';

function toInt(value, fallback = 0) {
    const n = Math.trunc(Number(value));
    return Number.isFinite(n) ? n : fallback;
}

function toTimestampMs(value, fallback = 0) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'string' && value.trim()) {
        const parsed = Date.parse(value);
        if (Number.isFinite(parsed)) return parsed;
    }
    return fallback;
}

function safeJsonStringify(value, fallback = '{}') {
    try {
        return JSON.stringify(value ?? null);
    } catch (_) {
        return fallback;
    }
}

function safeJsonParse(raw, fallback = null) {
    if (raw === null || raw === undefined) return fallback;
    if (typeof raw === 'object') return raw;
    try {
        return JSON.parse(String(raw));
    } catch (_) {
        return fallback;
    }
}

function normalizeProgressRow(row) {
    if (!row) return null;
    return {
        character_id: toInt(row.character_id, 0),
        skill_id: String(row.skill_id || '').trim().toLowerCase(),
        xp: Math.max(0, toInt(row.xp, 0)),
        level: Math.max(1, toInt(row.level, 1)),
        aptitude_xp: Math.max(0, toInt(row.aptitude_xp, 0)),
        aptitude_level: Math.max(0, toInt(row.aptitude_level, 0)),
        specialized: Boolean(Number(row.specialized) || row.specialized === true),
        updated_at: row.updated_at || null,
    };
}

function normalizeLedgerRow(row) {
    if (!row) return null;
    return {
        id: toInt(row.id, 0),
        ref: String(row.ref || ''),
        character_id: toInt(row.character_id, 0),
        skill_id: row.skill_id ? String(row.skill_id) : null,
        action: String(row.action || ''),
        target_id: row.target_id ? String(row.target_id) : null,
        items_json: typeof row.items_json === 'string' ? row.items_json : safeJsonStringify(row.items_json, '[]'),
        items: safeJsonParse(row.items_json, []),
        galleons_delta: toInt(row.galleons_delta, 0),
        xp_delta: toInt(row.xp_delta, 0),
        quality: row.quality ? String(row.quality) : null,
        created_at: row.created_at || null,
    };
}

function normalizeFurnitureRow(row) {
    if (!row) return null;
    return {
        id: toInt(row.id, 0),
        character_id: toInt(row.character_id, 0),
        item_id: String(row.item_id || ''),
        prop_id: row.prop_id !== null && row.prop_id !== undefined ? String(row.prop_id) : null,
        map_id: String(row.map_id || 'Overland'),
        position_json: typeof row.position_json === 'string' ? row.position_json : safeJsonStringify(row.position_json, '{}'),
        position: safeJsonParse(row.position_json, null),
        placed_at: row.placed_at || null,
        removed_at: row.removed_at || null,
    };
}

function createLifeSkillsDatabase({ mysql = null, logger = null, now = () => Date.now() } = {}) {
    let ready = false;
    let useMemory = false;

    // Estado em memória (fallback para testes ou sem MySQL)
    const memProgress = new Map(); // key: `${charId}:${skillId}`
    const memDiscoveries = new Map(); // key: `${charId}:${nodeId}`
    const memLedgerByRef = new Map(); // ref -> row
    const memLedgerList = [];
    let memLedgerSeq = 1;
    const memFurniture = new Map(); // id -> row
    let memFurnitureSeq = 1;

    function warn(msg) {
        if (logger && typeof logger.warn === 'function') {
            try { logger.warn(`[viccs-lifeskills:db] ${msg}`); } catch (_) {}
        }
    }

    async function ensureSchema() {
        if (ready) return { ok: true, mode: useMemory ? 'memory' : 'mysql' };

        if (!mysql || typeof mysql.migrate !== 'function' || typeof mysql.query !== 'function') {
            useMemory = true;
            ready = true;
            return { ok: true, mode: 'memory' };
        }

        try {
            await mysql.migrate('viccs-lifeskills', [
                {
                    version: 1,
                    name: 'create viccs_lifeskills core tables',
                    statements: [
                        `CREATE TABLE IF NOT EXISTS viccs_lifeskill_progress (
                            character_id INT NOT NULL,
                            skill_id VARCHAR(32) NOT NULL,
                            xp INT NOT NULL DEFAULT 0,
                            level SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                            aptitude_xp INT NOT NULL DEFAULT 0,
                            aptitude_level INT NOT NULL DEFAULT 0,
                            specialized TINYINT(1) NOT NULL DEFAULT 0,
                            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                            PRIMARY KEY (character_id, skill_id),
                            INDEX idx_ls_prog_char_spec (character_id, specialized)
                        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                        `CREATE TABLE IF NOT EXISTS viccs_lifeskill_discoveries (
                            character_id INT NOT NULL,
                            node_id VARCHAR(96) NOT NULL,
                            discovered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            PRIMARY KEY (character_id, node_id),
                            INDEX idx_ls_disc_char (character_id)
                        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                        `CREATE TABLE IF NOT EXISTS viccs_lifeskill_ledger (
                            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                            ref VARCHAR(160) NOT NULL,
                            character_id INT NOT NULL,
                            skill_id VARCHAR(32) NULL,
                            action VARCHAR(32) NOT NULL,
                            target_id VARCHAR(96) NULL,
                            items_json TEXT NOT NULL,
                            galleons_delta INT NOT NULL DEFAULT 0,
                            xp_delta INT NOT NULL DEFAULT 0,
                            quality VARCHAR(24) NULL,
                            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            UNIQUE KEY uq_ls_ledger_ref (ref),
                            INDEX idx_ls_ledger_char_action (character_id, action, created_at)
                        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                        `CREATE TABLE IF NOT EXISTS viccs_lifeskill_furniture (
                            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                            character_id INT NOT NULL,
                            item_id VARCHAR(96) NOT NULL,
                            prop_id VARCHAR(96) NULL,
                            map_id VARCHAR(64) NOT NULL DEFAULT 'Overland',
                            position_json TEXT NOT NULL,
                            placed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            removed_at TIMESTAMP NULL DEFAULT NULL,
                            INDEX idx_ls_furn_char (character_id, removed_at),
                            INDEX idx_ls_furn_prop (prop_id)
                        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    ],
                },
            ]);
            useMemory = false;
            ready = true;
            return { ok: true, mode: 'mysql' };
        } catch (err) {
            warn(`MySQL indisponível, ativando fallback em memória: ${err instanceof Error ? err.message : String(err)}`);
            useMemory = true;
            ready = true;
            return { ok: true, mode: 'memory', fallbackReason: err instanceof Error ? err.message : String(err) };
        }
    }

    async function getProgress(characterId, skillId) {
        const charId = toInt(characterId, 0);
        const sId = String(skillId || '').trim().toLowerCase();
        if (!charId || !sId) return null;
        if (!ready) await ensureSchema();

        if (useMemory) {
            const hit = memProgress.get(`${charId}:${sId}`);
            return hit ? normalizeProgressRow({ ...hit }) : null;
        }
        const row = await mysql.single(
            'SELECT character_id, skill_id, xp, level, aptitude_xp, aptitude_level, specialized, updated_at FROM viccs_lifeskill_progress WHERE character_id = ? AND skill_id = ?',
            [charId, sId],
        );
        return normalizeProgressRow(row);
    }

    async function listProgress(characterId) {
        const charId = toInt(characterId, 0);
        if (!charId) return [];
        if (!ready) await ensureSchema();

        if (useMemory) {
            const out = [];
            for (const row of memProgress.values()) {
                if (row.character_id === charId) out.push(normalizeProgressRow({ ...row }));
            }
            return out;
        }
        const rows = await mysql.query(
            'SELECT character_id, skill_id, xp, level, aptitude_xp, aptitude_level, specialized, updated_at FROM viccs_lifeskill_progress WHERE character_id = ?',
            [charId],
        );
        return Array.isArray(rows) ? rows.map(normalizeProgressRow).filter(Boolean) : [];
    }

    async function upsertProgress(characterId, skillId, data = {}) {
        const charId = toInt(characterId, 0);
        const sId = String(skillId || '').trim().toLowerCase();
        if (!charId || !sId) throw new Error('characterId e skillId são obrigatórios para upsertProgress');
        if (!ready) await ensureSchema();

        const record = {
            character_id: charId,
            skill_id: sId,
            xp: Math.max(0, toInt(data.xp, 0)),
            level: Math.max(1, toInt(data.level, 1)),
            aptitude_xp: Math.max(0, toInt(data.aptitude_xp ?? data.aptitudeXp, 0)),
            aptitude_level: Math.max(0, toInt(data.aptitude_level ?? data.aptitudeLevel, 0)),
            specialized: data.specialized ? 1 : 0,
            updated_at: new Date(now()).toISOString(),
        };

        if (useMemory) {
            memProgress.set(`${charId}:${sId}`, record);
            return normalizeProgressRow({ ...record });
        }

        await mysql.query(
            `INSERT INTO viccs_lifeskill_progress
                (character_id, skill_id, xp, level, aptitude_xp, aptitude_level, specialized)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                xp = VALUES(xp),
                level = VALUES(level),
                aptitude_xp = VALUES(aptitude_xp),
                aptitude_level = VALUES(aptitude_level),
                specialized = VALUES(specialized)`,
            [
                record.character_id,
                record.skill_id,
                record.xp,
                record.level,
                record.aptitude_xp,
                record.aptitude_level,
                record.specialized,
            ],
        );
        return normalizeProgressRow(record);
    }

    async function countTopSpecializations(characterId) {
        const rows = await listProgress(characterId);
        return rows.reduce((acc, r) => acc + (r.specialized ? 1 : 0), 0);
    }

    async function hasDiscovery(characterId, nodeId) {
        const charId = toInt(characterId, 0);
        const nId = String(nodeId || '').trim();
        if (!charId || !nId) return false;
        if (!ready) await ensureSchema();

        if (useMemory) {
            return memDiscoveries.has(`${charId}:${nId}`);
        }
        const row = await mysql.single(
            'SELECT node_id FROM viccs_lifeskill_discoveries WHERE character_id = ? AND node_id = ?',
            [charId, nId],
        );
        return Boolean(row);
    }

    async function listDiscoveries(characterId) {
        const charId = toInt(characterId, 0);
        if (!charId) return [];
        if (!ready) await ensureSchema();

        if (useMemory) {
            const out = [];
            for (const row of memDiscoveries.values()) {
                if (row.character_id === charId) out.push({ ...row });
            }
            return out;
        }
        const rows = await mysql.query(
            'SELECT character_id, node_id, discovered_at FROM viccs_lifeskill_discoveries WHERE character_id = ? ORDER BY discovered_at ASC',
            [charId],
        );
        return Array.isArray(rows) ? rows.map((r) => ({
            character_id: toInt(r.character_id, 0),
            node_id: String(r.node_id || ''),
            discovered_at: r.discovered_at || null,
        })) : [];
    }

    async function recordDiscovery(characterId, nodeId) {
        const charId = toInt(characterId, 0);
        const nId = String(nodeId || '').trim();
        if (!charId || !nId) return { inserted: false, row: null };
        if (!ready) await ensureSchema();

        if (useMemory) {
            const key = `${charId}:${nId}`;
            const existing = memDiscoveries.get(key);
            if (existing) return { inserted: false, row: { ...existing } };
            const row = {
                character_id: charId,
                node_id: nId,
                discovered_at: new Date(now()).toISOString(),
            };
            memDiscoveries.set(key, row);
            return { inserted: true, row: { ...row } };
        }

        const exists = await hasDiscovery(charId, nId);
        if (exists) {
            return { inserted: false, row: { character_id: charId, node_id: nId } };
        }
        await mysql.query(
            'INSERT IGNORE INTO viccs_lifeskill_discoveries (character_id, node_id) VALUES (?, ?)',
            [charId, nId],
        );
        return {
            inserted: true,
            row: { character_id: charId, node_id: nId, discovered_at: new Date(now()).toISOString() },
        };
    }

    async function hasLedgerRef(ref) {
        const cleanRef = String(ref || '').trim();
        if (!cleanRef) return false;
        if (!ready) await ensureSchema();

        if (useMemory) {
            return memLedgerByRef.has(cleanRef);
        }
        const row = await mysql.single(
            'SELECT id FROM viccs_lifeskill_ledger WHERE ref = ? LIMIT 1',
            [cleanRef],
        );
        return Boolean(row);
    }

    async function getLedgerByRef(ref) {
        const cleanRef = String(ref || '').trim();
        if (!cleanRef) return null;
        if (!ready) await ensureSchema();

        if (useMemory) {
            const hit = memLedgerByRef.get(cleanRef);
            return hit ? normalizeLedgerRow({ ...hit }) : null;
        }
        const row = await mysql.single(
            'SELECT * FROM viccs_lifeskill_ledger WHERE ref = ? LIMIT 1',
            [cleanRef],
        );
        return normalizeLedgerRow(row);
    }

    async function appendLedger(entry = {}) {
        const cleanRef = String(entry.ref || '').trim();
        const charId = toInt(entry.character_id ?? entry.characterId, 0);
        const action = String(entry.action || '').trim().toLowerCase();
        if (!cleanRef || !charId || !action) {
            throw new Error('Ledger exige ref, character_id e action.');
        }
        if (!ready) await ensureSchema();

        const itemsJson = typeof entry.items_json === 'string'
            ? entry.items_json
            : safeJsonStringify(entry.items ?? entry.items_json ?? [], '[]');

        const record = {
            ref: cleanRef.slice(0, 160),
            character_id: charId,
            skill_id: entry.skill_id ?? entry.skillId ?? null,
            action: action.slice(0, 32),
            target_id: entry.target_id ?? entry.targetId ?? null,
            items_json: itemsJson,
            galleons_delta: toInt(entry.galleons_delta ?? entry.galleonsDelta, 0),
            xp_delta: toInt(entry.xp_delta ?? entry.xpDelta, 0),
            quality: entry.quality ? String(entry.quality).slice(0, 24) : null,
            created_at: new Date(now()).toISOString(),
        };

        if (useMemory) {
            if (memLedgerByRef.has(record.ref)) {
                return { inserted: false, duplicate: true, row: normalizeLedgerRow({ ...memLedgerByRef.get(record.ref) }) };
            }
            const stored = { id: memLedgerSeq++, ...record };
            memLedgerByRef.set(record.ref, stored);
            memLedgerList.push(stored);
            return { inserted: true, duplicate: false, row: normalizeLedgerRow({ ...stored }) };
        }

        const existing = await getLedgerByRef(record.ref);
        if (existing) {
            return { inserted: false, duplicate: true, row: existing };
        }
        const res = await mysql.query(
            `INSERT INTO viccs_lifeskill_ledger
                (ref, character_id, skill_id, action, target_id, items_json, galleons_delta, xp_delta, quality)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                record.ref,
                record.character_id,
                record.skill_id,
                record.action,
                record.target_id,
                record.items_json,
                record.galleons_delta,
                record.xp_delta,
                record.quality,
            ],
        );
        const insertedId = toInt(res?.insertId, 0);
        return {
            inserted: true,
            duplicate: false,
            row: normalizeLedgerRow({ id: insertedId, ...record }),
        };
    }

    async function listLedger(characterId, { action = null, limit = 50 } = {}) {
        const charId = toInt(characterId, 0);
        if (!charId) return [];
        if (!ready) await ensureSchema();
        const maxRows = Math.max(1, Math.min(200, toInt(limit, 50)));
        const cleanAction = action ? String(action).trim().toLowerCase() : null;

        if (useMemory) {
            return memLedgerList
                .filter((r) => r.character_id === charId && (!cleanAction || r.action === cleanAction))
                .slice(-maxRows)
                .reverse()
                .map((r) => normalizeLedgerRow({ ...r }));
        }
        if (cleanAction) {
            const rows = await mysql.query(
                'SELECT * FROM viccs_lifeskill_ledger WHERE character_id = ? AND action = ? ORDER BY id DESC LIMIT ?',
                [charId, cleanAction, maxRows],
            );
            return Array.isArray(rows) ? rows.map(normalizeLedgerRow).filter(Boolean) : [];
        }
        const rows = await mysql.query(
            'SELECT * FROM viccs_lifeskill_ledger WHERE character_id = ? ORDER BY id DESC LIMIT ?',
            [charId, maxRows],
        );
        return Array.isArray(rows) ? rows.map(normalizeLedgerRow).filter(Boolean) : [];
    }

    async function getLastRespecAt(characterId) {
        const rows = await listLedger(characterId, { action: 'respec', limit: 1 });
        if (!rows.length) return null;
        const ts = toTimestampMs(rows[0].created_at, 0);
        return ts > 0 ? ts : null;
    }

    async function insertFurniture(entry = {}) {
        const charId = toInt(entry.character_id ?? entry.characterId, 0);
        const itemId = String(entry.item_id ?? entry.itemId ?? '').trim();
        if (!charId || !itemId) throw new Error('Furniture exige character_id e item_id.');
        if (!ready) await ensureSchema();

        const positionJson = typeof entry.position_json === 'string'
            ? entry.position_json
            : safeJsonStringify(entry.position ?? entry.position_json ?? {}, '{}');
        const record = {
            character_id: charId,
            item_id: itemId.slice(0, 96),
            prop_id: entry.prop_id ?? entry.propId ? String(entry.prop_id ?? entry.propId).slice(0, 96) : null,
            map_id: String(entry.map_id ?? entry.mapId ?? 'Overland').slice(0, 64),
            position_json: positionJson,
            placed_at: new Date(now()).toISOString(),
            removed_at: null,
        };

        if (useMemory) {
            const stored = { id: memFurnitureSeq++, ...record };
            memFurniture.set(stored.id, stored);
            return normalizeFurnitureRow({ ...stored });
        }
        const res = await mysql.query(
            `INSERT INTO viccs_lifeskill_furniture
                (character_id, item_id, prop_id, map_id, position_json)
             VALUES (?, ?, ?, ?, ?)`,
            [record.character_id, record.item_id, record.prop_id, record.map_id, record.position_json],
        );
        return normalizeFurnitureRow({ id: toInt(res?.insertId, 0), ...record });
    }

    async function getFurniture(id) {
        const cleanId = toInt(id, 0);
        if (!cleanId) return null;
        if (!ready) await ensureSchema();

        if (useMemory) {
            const hit = memFurniture.get(cleanId);
            return hit ? normalizeFurnitureRow({ ...hit }) : null;
        }
        const row = await mysql.single('SELECT * FROM viccs_lifeskill_furniture WHERE id = ? LIMIT 1', [cleanId]);
        return normalizeFurnitureRow(row);
    }

    async function listFurnitureByCharacter(characterId, { includeRemoved = false } = {}) {
        const charId = toInt(characterId, 0);
        if (!charId) return [];
        if (!ready) await ensureSchema();

        if (useMemory) {
            return [...memFurniture.values()]
                .filter((r) => r.character_id === charId && (includeRemoved || !r.removed_at))
                .map((r) => normalizeFurnitureRow({ ...r }));
        }
        const sql = includeRemoved
            ? 'SELECT * FROM viccs_lifeskill_furniture WHERE character_id = ? ORDER BY id DESC'
            : 'SELECT * FROM viccs_lifeskill_furniture WHERE character_id = ? AND removed_at IS NULL ORDER BY id DESC';
        const rows = await mysql.query(sql, [charId]);
        return Array.isArray(rows) ? rows.map(normalizeFurnitureRow).filter(Boolean) : [];
    }

    async function markFurnitureRemoved(id, characterId = null) {
        const cleanId = toInt(id, 0);
        if (!cleanId) return false;
        if (!ready) await ensureSchema();
        const removedAt = new Date(now()).toISOString();

        if (useMemory) {
            const hit = memFurniture.get(cleanId);
            if (!hit || hit.removed_at) return false;
            if (characterId !== null && hit.character_id !== toInt(characterId, 0)) return false;
            hit.removed_at = removedAt;
            return true;
        }
        const sql = characterId !== null
            ? 'UPDATE viccs_lifeskill_furniture SET removed_at = CURRENT_TIMESTAMP WHERE id = ? AND character_id = ? AND removed_at IS NULL'
            : 'UPDATE viccs_lifeskill_furniture SET removed_at = CURRENT_TIMESTAMP WHERE id = ? AND removed_at IS NULL';
        const params = characterId !== null ? [cleanId, toInt(characterId, 0)] : [cleanId];
        const res = await mysql.query(sql, params);
        return toInt(res?.affectedRows ?? res?.changedRows, 0) > 0;
    }

    return Object.freeze({
        ensureSchema,
        isReady: () => ready,
        isMemoryMode: () => useMemory,
        getProgress,
        listProgress,
        upsertProgress,
        countTopSpecializations,
        hasDiscovery,
        listDiscoveries,
        recordDiscovery,
        hasLedgerRef,
        getLedgerByRef,
        appendLedger,
        listLedger,
        getLastRespecAt,
        insertFurniture,
        getFurniture,
        listFurnitureByCharacter,
        markFurnitureRemoved,
    });
}

module.exports = {
    createLifeSkillsDatabase,
};
