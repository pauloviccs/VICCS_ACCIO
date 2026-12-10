// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder PIN Gate & Access Requests Repository
// Arquivo: server/builder-gate.js
// Descrição: Persistência (MariaDB + fallback JSON atômico) dos
//            pedidos de acesso e senhas de 4 dígitos para Build Mode.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

function createBuilderGateStore({ mysql, logger, fallbackPath = null }) {
    let migrated = false;
    let nextMemId = 1;
    const memRows = [];
    const resolvedPath = fallbackPath || path.resolve(process.cwd(), 'data', 'viccs-admin-builder-requests.json');

    function loadFallback() {
        try {
            if (fs.existsSync(resolvedPath)) {
                const raw = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
                if (Array.isArray(raw)) {
                    memRows.length = 0;
                    for (const r of raw) {
                        memRows.push(r);
                        if (Number(r.id) >= nextMemId) nextMemId = Number(r.id) + 1;
                    }
                }
            }
        } catch (_) { }
    }

    function saveFallback() {
        try {
            const dir = path.dirname(resolvedPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const tmp = `${resolvedPath}.${process.pid}.tmp`;
            fs.writeFileSync(tmp, `${JSON.stringify(memRows, null, 2)}\n`, 'utf8');
            fs.renameSync(tmp, resolvedPath);
        } catch (_) { }
    }

    async function init() {
        loadFallback();
        if (!mysql || typeof mysql.migrate !== 'function') {
            logger?.info?.('[viccs-admin] Builder Gate operando em fallback JSON local.');
            return false;
        }
        try {
            await mysql.migrate('viccs-admin-builder-gate', [
                {
                    version: 1,
                    name: 'create viccs_builder_access_requests',
                    statements: [
                        `CREATE TABLE IF NOT EXISTS viccs_builder_access_requests (
                            id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                            account_id INT NULL DEFAULT NULL,
                            player_id INT NULL DEFAULT NULL,
                            account_name VARCHAR(120) NOT NULL,
                            character_id INT NULL DEFAULT NULL,
                            character_name VARCHAR(120) NULL DEFAULT NULL,
                            house_label VARCHAR(64) NOT NULL DEFAULT 'Sem Casa',
                            role_key VARCHAR(48) NOT NULL DEFAULT 'mod',
                            role_label VARCHAR(64) NOT NULL DEFAULT 'Moderador',
                            requested_pin VARCHAR(16) NOT NULL,
                            reason VARCHAR(240) NOT NULL DEFAULT '',
                            status VARCHAR(24) NOT NULL DEFAULT 'pending',
                            reviewed_by VARCHAR(120) NULL DEFAULT NULL,
                            reviewed_at TIMESTAMP NULL DEFAULT NULL,
                            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                            INDEX idx_builder_req_status (status, created_at),
                            INDEX idx_builder_req_account (account_id, character_id)
                        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    ],
                },
            ]);
            migrated = true;
            return true;
        } catch (err) {
            logger?.warn?.(`[viccs-admin] Fallback JSON em viccs_builder_access_requests: ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    function mapRow(row) {
        return {
            id: Number(row.id),
            accountId: row.account_id !== null && row.account_id !== undefined ? Number(row.account_id) : (row.accountId ?? null),
            playerId: row.player_id !== null && row.player_id !== undefined ? Number(row.player_id) : (row.playerId ?? null),
            accountName: String(row.account_name ?? row.accountName ?? 'Equipe'),
            characterId: row.character_id !== null && row.character_id !== undefined ? Number(row.character_id) : (row.characterId ?? null),
            characterName: row.character_name ?? row.characterName ?? null,
            houseLabel: String(row.house_label ?? row.houseLabel ?? 'Sem Casa'),
            roleKey: String(row.role_key ?? row.roleKey ?? 'mod'),
            roleLabel: String(row.role_label ?? row.roleLabel ?? 'Equipe'),
            requestedPin: String(row.requested_pin ?? row.requestedPin ?? ''),
            reason: String(row.reason ?? ''),
            status: String(row.status ?? 'pending'),
            reviewedBy: row.reviewed_by ?? row.reviewedBy ?? null,
            reviewedAt: row.reviewed_at ?? row.reviewedAt ?? null,
            createdAt: row.created_at ?? row.createdAt ?? new Date().toISOString(),
        };
    }

    async function submitRequest(record) {
        if (migrated && mysql?.query) {
            const res = await mysql.query(
                `INSERT INTO viccs_builder_access_requests (
                    account_id, player_id, account_name, character_id, character_name,
                    house_label, role_key, role_label, requested_pin, reason, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    record.accountId,
                    record.playerId,
                    record.accountName,
                    record.characterId,
                    record.characterName,
                    record.houseLabel,
                    record.roleKey,
                    record.roleLabel,
                    record.requestedPin,
                    record.reason,
                    'pending',
                ],
            );
            const id = Number(res?.insertId || 0);
            const rows = id > 0 ? await mysql.query('SELECT * FROM viccs_builder_access_requests WHERE id = ? LIMIT 1', [id]) : [];
            if (Array.isArray(rows) && rows[0]) return mapRow(rows[0]);
        }

        const item = {
            id: nextMemId++,
            ...record,
            reviewedBy: null,
            reviewedAt: null,
            createdAt: new Date().toISOString(),
        };
        memRows.unshift(item);
        saveFallback();
        return item;
    }

    async function listRequests(limit = 80) {
        const max = Math.max(10, Math.min(200, Math.trunc(Number(limit) || 80)));
        if (migrated && mysql?.query) {
            const rows = await mysql.query(
                `SELECT * FROM viccs_builder_access_requests
                 ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
                 LIMIT ?`,
                [max],
            );
            return (Array.isArray(rows) ? rows : []).map(mapRow);
        }
        return [...memRows]
            .sort((a, b) => {
                if (a.status === 'pending' && b.status !== 'pending') return -1;
                if (a.status !== 'pending' && b.status === 'pending') return 1;
                return Number(b.id) - Number(a.id);
            })
            .slice(0, max);
    }

    async function listApprovedPinsForActor({ accountId = null, characterId = null, accountName = null } = {}) {
        if (migrated && mysql?.query) {
            const rows = await mysql.query(
                `SELECT requested_pin FROM viccs_builder_access_requests
                 WHERE status = 'approved'
                   AND ((? IS NOT NULL AND character_id = ?) OR (? IS NOT NULL AND account_id = ?) OR account_name = ?)`,
                [characterId, characterId, accountId, accountId, String(accountName || '')],
            );
            return (Array.isArray(rows) ? rows : []).map((r) => String(r.requested_pin || '')).filter(Boolean);
        }
        return memRows
            .filter((r) => r.status === 'approved' && (
                (characterId && Number(r.characterId) === Number(characterId)) ||
                (accountId && Number(r.accountId) === Number(accountId)) ||
                (accountName && String(r.accountName) === String(accountName))
            ))
            .map((r) => String(r.requestedPin || ''))
            .filter(Boolean);
    }

    async function getLatestForActor({ accountId = null, characterId = null, accountName = null } = {}) {
        if (migrated && mysql?.query) {
            const rows = await mysql.query(
                `SELECT * FROM viccs_builder_access_requests
                 WHERE (? IS NOT NULL AND character_id = ?) OR (? IS NOT NULL AND account_id = ?) OR account_name = ?
                 ORDER BY id DESC LIMIT 1`,
                [characterId, characterId, accountId, accountId, String(accountName || '')],
            );
            return Array.isArray(rows) && rows[0] ? mapRow(rows[0]) : null;
        }
        const match = memRows.find((r) => (
            (characterId && Number(r.characterId) === Number(characterId)) ||
            (accountId && Number(r.accountId) === Number(accountId)) ||
            (accountName && String(r.accountName) === String(accountName))
        ));
        return match || null;
    }

    async function reviewRequest(requestId, decision, reviewerName = 'Super Admin') {
        const id = Number(requestId);
        const status = decision === 'approved' ? 'approved' : 'rejected';
        if (!Number.isSafeInteger(id) || id <= 0) return null;

        if (migrated && mysql?.query) {
            await mysql.query(
                'UPDATE viccs_builder_access_requests SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?',
                [status, String(reviewerName).slice(0, 120), id],
            );
            const rows = await mysql.query('SELECT * FROM viccs_builder_access_requests WHERE id = ? LIMIT 1', [id]);
            return Array.isArray(rows) && rows[0] ? mapRow(rows[0]) : null;
        }

        const item = memRows.find((r) => Number(r.id) === id);
        if (!item) return null;
        item.status = status;
        item.reviewedBy = String(reviewerName);
        item.reviewedAt = new Date().toISOString();
        saveFallback();
        return { ...item };
    }

    return {
        init,
        submitRequest,
        listRequests,
        listApprovedPinsForActor,
        getLatestForActor,
        reviewRequest,
    };
}

module.exports = {
    createBuilderGateStore,
};

