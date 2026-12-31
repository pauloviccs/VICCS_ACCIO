// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Gringottes Vault Persistence (MySQL + Memory)
// Arquivo: server/gringottes-db.js
// Convenção: viccs_gringottes_accounts, viccs_gringottes_items,
//            viccs_gringottes_ops (character-bound storage).
// ═══════════════════════════════════════════════════════════════

'use strict';

const GRINGOTTES_ACCOUNTS_SQL = `CREATE TABLE IF NOT EXISTS viccs_gringottes_accounts (
    character_id BIGINT NOT NULL PRIMARY KEY,
    opened_at DATETIME NOT NULL,
    expansions_purchased INT NOT NULL DEFAULT 0,
    opened_by_npc_id VARCHAR(64) NULL,
    updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const GRINGOTTES_ITEMS_SQL = `CREATE TABLE IF NOT EXISTS viccs_gringottes_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    character_id BIGINT NOT NULL,
    item_key VARCHAR(191) NOT NULL,
    source VARCHAR(16) NOT NULL,
    item_id VARCHAR(191) NOT NULL,
    variation VARCHAR(128) NOT NULL DEFAULT '',
    quantity INT NOT NULL DEFAULT 1,
    metadata_json LONGTEXT NULL,
    slot_index INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    UNIQUE KEY uk_gringottes_char_item (character_id, item_key),
    KEY idx_gringottes_items_char (character_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const GRINGOTTES_OPS_SQL = `CREATE TABLE IF NOT EXISTS viccs_gringottes_ops (
    idempotency_key VARCHAR(128) NOT NULL PRIMARY KEY,
    character_id BIGINT NOT NULL,
    op_type VARCHAR(24) NOT NULL,
    status VARCHAR(24) NOT NULL,
    payload_json LONGTEXT NULL,
    error_code VARCHAR(64) NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    KEY idx_gringottes_ops_char_status (character_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

function toCharId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toPosInt(value, fallback = 0) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function toSqlDateTime(value = Date.now()) {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
    return d.toISOString().slice(0, 19).replace('T', ' ');
}

function safeJsonParse(raw, fallback = {}) {
    if (!raw) return fallback;
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(String(raw));
        return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

function safeJsonStringify(obj) {
    try {
        return JSON.stringify(obj && typeof obj === 'object' ? obj : {});
    } catch (_) {
        return '{}';
    }
}

function mapAccountRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        characterId: toCharId(row.character_id),
        openedAt: row.opened_at ? String(row.opened_at) : null,
        expansionsPurchased: toPosInt(row.expansions_purchased, 0),
        openedByNpcId: row.opened_by_npc_id ? String(row.opened_by_npc_id) : null,
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapItemRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        id: Number(row.id || 0),
        characterId: toCharId(row.character_id),
        itemKey: String(row.item_key || ''),
        source: String(row.source || 'custom'),
        itemId: String(row.item_id || ''),
        variation: String(row.variation || ''),
        quantity: toPosInt(row.quantity, 0),
        metadata: safeJsonParse(row.metadata_json, {}),
        slotIndex: toPosInt(row.slot_index, 0),
        createdAt: row.created_at ? String(row.created_at) : null,
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapOpRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        idempotencyKey: String(row.idempotency_key || ''),
        characterId: toCharId(row.character_id),
        opType: String(row.op_type || ''),
        status: String(row.status || ''),
        payload: safeJsonParse(row.payload_json, {}),
        errorCode: row.error_code ? String(row.error_code) : null,
        createdAt: row.created_at ? String(row.created_at) : null,
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function affectedRowsOf(res) {
    if (!res) return 0;
    if (typeof res.affectedRows === 'number') return res.affectedRows;
    if (Array.isArray(res) && res[0] && typeof res[0].affectedRows === 'number') return res[0].affectedRows;
    return 0;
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

function createMysqlGringottesRepository({ mysql = null, logger = null } = {}) {
    let ready = false;
    let initPromise = null;

    function canQuery() {
        return Boolean(mysql && typeof mysql.query === 'function');
    }

    async function runExec(executor, sql, params = []) {
        return executor.query(sql, params);
    }

    async function init() {
        if (initPromise) return initPromise;
        initPromise = (async () => {
            if (!canQuery()) {
                ready = false;
                return false;
            }
            try {
                await mysql.query(GRINGOTTES_ACCOUNTS_SQL);
                await mysql.query(GRINGOTTES_ITEMS_SQL);
                await mysql.query(GRINGOTTES_OPS_SQL);
                ready = true;
                return true;
            } catch (error) {
                ready = false;
                logger?.warn?.(`[viccs-economy][gringottes-db] Falha ao inicializar tabelas MySQL: ${error instanceof Error ? error.message : String(error)}`);
                return false;
            }
        })();
        return initPromise;
    }

    async function getAccount(characterId) {
        const cid = toCharId(characterId);
        if (!cid || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            'SELECT character_id, opened_at, expansions_purchased, opened_by_npc_id, updated_at FROM viccs_gringottes_accounts WHERE character_id = ? LIMIT 1',
            [cid],
        ));
        return rows.length ? mapAccountRow(rows[0]) : null;
    }

    async function openAccountIdempotent(characterId, npcId = 'ragnok_gringottes') {
        const cid = toCharId(characterId);
        if (!cid) throw new Error('characterId inválido ao abrir conta de Gringotts.');
        const now = toSqlDateTime();
        const cleanNpcId = npcId ? String(npcId).trim().slice(0, 64) : null;
        const res = await mysql.query(
            `INSERT IGNORE INTO viccs_gringottes_accounts (character_id, opened_at, expansions_purchased, opened_by_npc_id, updated_at)
             VALUES (?, ?, 0, ?, ?)`,
            [cid, now, cleanNpcId, now],
        );
        const created = affectedRowsOf(res) > 0;
        const account = await getAccount(cid);
        return { created, account };
    }

    async function incrementExpansionsPurchased(characterId, delta = 1) {
        const cid = toCharId(characterId);
        const inc = Math.max(1, Math.trunc(Number(delta) || 1));
        if (!cid) return null;
        const now = toSqlDateTime();
        await mysql.query(
            'UPDATE viccs_gringottes_accounts SET expansions_purchased = expansions_purchased + ?, updated_at = ? WHERE character_id = ?',
            [inc, now, cid],
        );
        return getAccount(cid);
    }

    async function listItems(characterId) {
        const cid = toCharId(characterId);
        if (!cid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT id, character_id, item_key, source, item_id, variation, quantity, metadata_json, slot_index, created_at, updated_at
             FROM viccs_gringottes_items
             WHERE character_id = ?
             ORDER BY slot_index ASC, id ASC`,
            [cid],
        ));
        return rows.map(mapItemRow).filter(Boolean);
    }

    async function countItems(characterId) {
        const cid = toCharId(characterId);
        if (!cid || !canQuery()) return 0;
        const rows = rowsOf(await mysql.query(
            'SELECT COUNT(*) AS total FROM viccs_gringottes_items WHERE character_id = ?',
            [cid],
        ));
        return toPosInt(rows[0]?.total, 0);
    }

    async function getItem(characterId, itemKey) {
        const cid = toCharId(characterId);
        const key = String(itemKey || '').trim().slice(0, 191);
        if (!cid || !key || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT id, character_id, item_key, source, item_id, variation, quantity, metadata_json, slot_index, created_at, updated_at
             FROM viccs_gringottes_items
             WHERE character_id = ? AND item_key = ?
             LIMIT 1`,
            [cid, key],
        ));
        return rows.length ? mapItemRow(rows[0]) : null;
    }

    async function findNextSlotIndex(characterId) {
        const rows = rowsOf(await mysql.query(
            'SELECT COALESCE(MAX(slot_index), -1) AS max_slot FROM viccs_gringottes_items WHERE character_id = ?',
            [characterId],
        ));
        const maxSlot = Number(rows[0]?.max_slot);
        return Number.isFinite(maxSlot) && maxSlot >= 0 ? Math.trunc(maxSlot) + 1 : 0;
    }

    async function upsertItemAdd({
        characterId,
        itemKey,
        source = 'custom',
        itemId = '',
        variation = '',
        quantity = 1,
        metadata = {},
        slotIndex = null,
    }) {
        const cid = toCharId(characterId);
        const key = String(itemKey || '').trim().slice(0, 191);
        const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
        if (!cid || !key) throw new Error('Parâmetros inválidos para upsertItemAdd.');
        const now = toSqlDateTime();
        const existing = await getItem(cid, key);
        const metaJson = safeJsonStringify(metadata);

        if (existing) {
            await mysql.query(
                `UPDATE viccs_gringottes_items
                 SET quantity = quantity + ?, metadata_json = ?, updated_at = ?
                 WHERE character_id = ? AND item_key = ?`,
                [qty, metaJson, now, cid, key],
            );
            return getItem(cid, key);
        }

        const slot = Number.isInteger(slotIndex) && slotIndex >= 0
            ? slotIndex
            : await findNextSlotIndex(cid);

        await mysql.query(
            `INSERT INTO viccs_gringottes_items
                (character_id, item_key, source, item_id, variation, quantity, metadata_json, slot_index, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                quantity = quantity + VALUES(quantity),
                metadata_json = VALUES(metadata_json),
                updated_at = VALUES(updated_at)`,
            [
                cid,
                key,
                String(source || 'custom').trim().slice(0, 16),
                String(itemId || '').trim().slice(0, 191),
                String(variation || '').trim().slice(0, 128),
                qty,
                metaJson,
                slot,
                now,
                now,
            ],
        );
        return getItem(cid, key);
    }

    async function debitItemQuantity(characterId, itemKey, quantity) {
        const cid = toCharId(characterId);
        const key = String(itemKey || '').trim().slice(0, 191);
        const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
        if (!cid || !key) return { ok: false, removedAll: false, remaining: 0, item: null };

        const now = toSqlDateTime();
        const before = await getItem(cid, key);
        if (!before || before.quantity < qty) {
            return { ok: false, removedAll: false, remaining: before?.quantity || 0, item: before || null };
        }

        const res = await mysql.query(
            `UPDATE viccs_gringottes_items
             SET quantity = quantity - ?, updated_at = ?
             WHERE character_id = ? AND item_key = ? AND quantity >= ?`,
            [qty, now, cid, key, qty],
        );
        if (affectedRowsOf(res) === 0) {
            const current = await getItem(cid, key);
            return { ok: false, removedAll: false, remaining: current?.quantity || 0, item: current || null };
        }

        await mysql.query(
            'DELETE FROM viccs_gringottes_items WHERE character_id = ? AND item_key = ? AND quantity <= 0',
            [cid, key],
        );
        const after = await getItem(cid, key);
        return {
            ok: true,
            removedAll: !after,
            remaining: after ? after.quantity : 0,
            item: after || before,
        };
    }

    async function getOp(idempotencyKey) {
        const key = String(idempotencyKey || '').trim().slice(0, 128);
        if (!key || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT idempotency_key, character_id, op_type, status, payload_json, error_code, created_at, updated_at
             FROM viccs_gringottes_ops
             WHERE idempotency_key = ?
             LIMIT 1`,
            [key],
        ));
        return rows.length ? mapOpRow(rows[0]) : null;
    }

    async function listPendingOps(characterId) {
        const cid = toCharId(characterId);
        if (!cid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT idempotency_key, character_id, op_type, status, payload_json, error_code, created_at, updated_at
             FROM viccs_gringottes_ops
             WHERE character_id = ? AND status = 'pending'
             ORDER BY created_at ASC`,
            [cid],
        ));
        return rows.map(mapOpRow).filter(Boolean);
    }

    async function createOpIntent({
        idempotencyKey,
        characterId,
        opType,
        status = 'pending',
        payload = {},
        errorCode = null,
    }) {
        const key = String(idempotencyKey || '').trim().slice(0, 128);
        const cid = toCharId(characterId);
        if (!key || !cid) throw new Error('idempotencyKey e characterId são obrigatórios.');
        const now = toSqlDateTime();
        const res = await mysql.query(
            `INSERT IGNORE INTO viccs_gringottes_ops
                (idempotency_key, character_id, op_type, status, payload_json, error_code, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                key,
                cid,
                String(opType || '').trim().slice(0, 24),
                String(status || 'pending').trim().slice(0, 24),
                safeJsonStringify(payload),
                errorCode ? String(errorCode).trim().slice(0, 64) : null,
                now,
                now,
            ],
        );
        const inserted = affectedRowsOf(res) > 0;
        const op = await getOp(key);
        return { inserted, op };
    }

    async function updateOpStatus(idempotencyKey, { status, payload = undefined, errorCode = undefined } = {}) {
        const key = String(idempotencyKey || '').trim().slice(0, 128);
        if (!key || !canQuery()) return null;
        const now = toSqlDateTime();
        const fields = ['updated_at = ?'];
        const params = [now];
        if (status !== undefined) {
            fields.push('status = ?');
            params.push(String(status).trim().slice(0, 24));
        }
        if (payload !== undefined) {
            fields.push('payload_json = ?');
            params.push(safeJsonStringify(payload));
        }
        if (errorCode !== undefined) {
            fields.push('error_code = ?');
            params.push(errorCode ? String(errorCode).trim().slice(0, 64) : null);
        }
        params.push(key);
        await mysql.query(
            `UPDATE viccs_gringottes_ops SET ${fields.join(', ')} WHERE idempotency_key = ?`,
            params,
        );
        return getOp(key);
    }

    async function deleteCharacterVault(characterId) {
        const cid = toCharId(characterId);
        if (!cid || !canQuery()) {
            return { deletedItems: 0, deletedOps: 0, deletedAccounts: 0 };
        }
        const runDelete = async (executor) => {
            const itemsRes = await runExec(executor, 'DELETE FROM viccs_gringottes_items WHERE character_id = ?', [cid]);
            const opsRes = await runExec(executor, 'DELETE FROM viccs_gringottes_ops WHERE character_id = ?', [cid]);
            const accRes = await runExec(executor, 'DELETE FROM viccs_gringottes_accounts WHERE character_id = ?', [cid]);
            return {
                deletedItems: affectedRowsOf(itemsRes),
                deletedOps: affectedRowsOf(opsRes),
                deletedAccounts: affectedRowsOf(accRes),
            };
        };

        if (typeof mysql.transaction === 'function') {
            return mysql.transaction((tx) => runDelete(tx));
        }
        return runDelete(mysql);
    }

    return Object.freeze({
        kind: 'mysql',
        init,
        isReady: () => ready,
        getAccount,
        openAccountIdempotent,
        incrementExpansionsPurchased,
        listItems,
        countItems,
        getItem,
        upsertItemAdd,
        debitItemQuantity,
        getOp,
        listPendingOps,
        createOpIntent,
        updateOpStatus,
        deleteCharacterVault,
    });
}

function createMemoryGringottesRepository() {
    const accounts = new Map();
    const items = new Map(); // charId -> Map(itemKey -> row)
    const ops = new Map(); // idempotencyKey -> row
    let nextItemId = 1;

    function clone(obj) {
        return obj ? JSON.parse(JSON.stringify(obj)) : obj;
    }

    function getCharItemsMap(cid) {
        let map = items.get(cid);
        if (!map) {
            map = new Map();
            items.set(cid, map);
        }
        return map;
    }

    return Object.freeze({
        kind: 'memory',
        async init() { return true; },
        isReady: () => true,

        async getAccount(characterId) {
            const cid = toCharId(characterId);
            return clone(accounts.get(cid) || null);
        },

        async openAccountIdempotent(characterId, npcId = 'ragnok_gringottes') {
            const cid = toCharId(characterId);
            if (!cid) throw new Error('characterId inválido ao abrir conta de Gringotts.');
            const existing = accounts.get(cid);
            if (existing) {
                return { created: false, account: clone(existing) };
            }
            const now = toSqlDateTime();
            const account = {
                characterId: cid,
                openedAt: now,
                expansionsPurchased: 0,
                openedByNpcId: npcId ? String(npcId).trim().slice(0, 64) : null,
                updatedAt: now,
            };
            accounts.set(cid, account);
            return { created: true, account: clone(account) };
        },

        async incrementExpansionsPurchased(characterId, delta = 1) {
            const cid = toCharId(characterId);
            const acc = accounts.get(cid);
            if (!acc) return null;
            const inc = Math.max(1, Math.trunc(Number(delta) || 1));
            acc.expansionsPurchased += inc;
            acc.updatedAt = toSqlDateTime();
            return clone(acc);
        },

        async listItems(characterId) {
            const cid = toCharId(characterId);
            const map = items.get(cid);
            if (!map) return [];
            return [...map.values()]
                .sort((a, b) => (a.slotIndex - b.slotIndex) || (a.id - b.id))
                .map(clone);
        },

        async countItems(characterId) {
            const cid = toCharId(characterId);
            const map = items.get(cid);
            return map ? map.size : 0;
        },

        async getItem(characterId, itemKey) {
            const cid = toCharId(characterId);
            const key = String(itemKey || '').trim().slice(0, 191);
            const map = items.get(cid);
            return map ? clone(map.get(key) || null) : null;
        },

        async upsertItemAdd({
            characterId,
            itemKey,
            source = 'custom',
            itemId = '',
            variation = '',
            quantity = 1,
            metadata = {},
            slotIndex = null,
        }) {
            const cid = toCharId(characterId);
            const key = String(itemKey || '').trim().slice(0, 191);
            const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
            if (!cid || !key) throw new Error('Parâmetros inválidos para upsertItemAdd.');
            const now = toSqlDateTime();
            const map = getCharItemsMap(cid);
            const existing = map.get(key);
            if (existing) {
                existing.quantity += qty;
                existing.metadata = clone(metadata && typeof metadata === 'object' ? metadata : existing.metadata);
                existing.updatedAt = now;
                return clone(existing);
            }
            let maxSlot = -1;
            for (const row of map.values()) {
                if (row.slotIndex > maxSlot) maxSlot = row.slotIndex;
            }
            const row = {
                id: nextItemId++,
                characterId: cid,
                itemKey: key,
                source: String(source || 'custom').trim().slice(0, 16),
                itemId: String(itemId || '').trim().slice(0, 191),
                variation: String(variation || '').trim().slice(0, 128),
                quantity: qty,
                metadata: clone(metadata && typeof metadata === 'object' ? metadata : {}),
                slotIndex: Number.isInteger(slotIndex) && slotIndex >= 0 ? slotIndex : (maxSlot + 1),
                createdAt: now,
                updatedAt: now,
            };
            map.set(key, row);
            return clone(row);
        },

        async debitItemQuantity(characterId, itemKey, quantity) {
            const cid = toCharId(characterId);
            const key = String(itemKey || '').trim().slice(0, 191);
            const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
            const map = items.get(cid);
            const existing = map?.get(key);
            if (!existing || existing.quantity < qty) {
                return { ok: false, removedAll: false, remaining: existing?.quantity || 0, item: clone(existing || null) };
            }
            existing.quantity -= qty;
            existing.updatedAt = toSqlDateTime();
            if (existing.quantity <= 0) {
                const snapshot = clone(existing);
                map.delete(key);
                return { ok: true, removedAll: true, remaining: 0, item: snapshot };
            }
            return { ok: true, removedAll: false, remaining: existing.quantity, item: clone(existing) };
        },

        async getOp(idempotencyKey) {
            const key = String(idempotencyKey || '').trim().slice(0, 128);
            return clone(ops.get(key) || null);
        },

        async listPendingOps(characterId) {
            const cid = toCharId(characterId);
            const out = [];
            for (const op of ops.values()) {
                if (op.characterId === cid && op.status === 'pending') {
                    out.push(clone(op));
                }
            }
            return out.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
        },

        async createOpIntent({
            idempotencyKey,
            characterId,
            opType,
            status = 'pending',
            payload = {},
            errorCode = null,
        }) {
            const key = String(idempotencyKey || '').trim().slice(0, 128);
            const cid = toCharId(characterId);
            if (!key || !cid) throw new Error('idempotencyKey e characterId são obrigatórios.');
            if (ops.has(key)) {
                return { inserted: false, op: clone(ops.get(key)) };
            }
            const now = toSqlDateTime();
            const op = {
                idempotencyKey: key,
                characterId: cid,
                opType: String(opType || '').trim().slice(0, 24),
                status: String(status || 'pending').trim().slice(0, 24),
                payload: clone(payload && typeof payload === 'object' ? payload : {}),
                errorCode: errorCode ? String(errorCode).trim().slice(0, 64) : null,
                createdAt: now,
                updatedAt: now,
            };
            ops.set(key, op);
            return { inserted: true, op: clone(op) };
        },

        async updateOpStatus(idempotencyKey, { status, payload = undefined, errorCode = undefined } = {}) {
            const key = String(idempotencyKey || '').trim().slice(0, 128);
            const op = ops.get(key);
            if (!op) return null;
            if (status !== undefined) op.status = String(status).trim().slice(0, 24);
            if (payload !== undefined) op.payload = clone(payload && typeof payload === 'object' ? payload : {});
            if (errorCode !== undefined) op.errorCode = errorCode ? String(errorCode).trim().slice(0, 64) : null;
            op.updatedAt = toSqlDateTime();
            return clone(op);
        },

        async deleteCharacterVault(characterId) {
            const cid = toCharId(characterId);
            const map = items.get(cid);
            const deletedItems = map ? map.size : 0;
            items.delete(cid);

            let deletedOps = 0;
            for (const [k, op] of ops.entries()) {
                if (op.characterId === cid) {
                    ops.delete(k);
                    deletedOps += 1;
                }
            }

            const deletedAccounts = accounts.delete(cid) ? 1 : 0;
            return { deletedItems, deletedOps, deletedAccounts };
        },

        _dump() {
            return {
                accounts: [...accounts.values()].map(clone),
                items: [...items.values()].flatMap((m) => [...m.values()].map(clone)),
                ops: [...ops.values()].map(clone),
            };
        },
    });
}

module.exports = {
    GRINGOTTES_ACCOUNTS_SQL,
    GRINGOTTES_ITEMS_SQL,
    GRINGOTTES_OPS_SQL,
    createMysqlGringottesRepository,
    createMemoryGringottesRepository,
};
