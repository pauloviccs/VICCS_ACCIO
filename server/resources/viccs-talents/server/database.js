// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Persistence Layer for Character Talents
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function normalizeUnlockedList(raw) {
    let arr = raw;
    if (typeof raw === 'string') {
        try {
            arr = JSON.parse(raw || '[]');
        } catch (_) {
            arr = [];
        }
    }
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    const out = [];
    for (const item of arr) {
        const id = String(item || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push(id);
    }
    return out;
}

function createDatabase({ mysql = null, logger = null } = {}) {
    let migrated = false;
    const memoryState = new Map();
    const memoryLedger = [];
    let nextLedgerId = 1;

    function hasMysql() {
        return Boolean(mysql && typeof mysql.query === 'function' && typeof mysql.single === 'function');
    }

    async function init() {
        if (!mysql || typeof mysql.migrate !== 'function') {
            migrated = true;
            logger?.warn?.('[viccs-talents] hmp-mysql indisponível — usando persistência em memória.');
            return false;
        }
        await mysql.migrate('viccs-talents', [
            {
                version: 1,
                name: 'create viccs_character_talents and viccs_talent_ledger',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_talents (
                        character_id INT NOT NULL PRIMARY KEY,
                        unlocked_json LONGTEXT NOT NULL,
                        points_spent INT UNSIGNED NOT NULL DEFAULT 0,
                        respec_count INT UNSIGNED NOT NULL DEFAULT 0,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_talent_ledger (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        character_id INT NOT NULL,
                        action VARCHAR(32) NOT NULL,
                        node_id VARCHAR(64) NULL,
                        points_delta INT NOT NULL DEFAULT 0,
                        galleons_spent INT UNSIGNED NOT NULL DEFAULT 0,
                        level_at_action SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        INDEX idx_viccs_talent_ledger_char (character_id, created_at),
                        INDEX idx_viccs_talent_ledger_action (action)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);
        migrated = true;
        logger?.info?.('Tabelas viccs_character_talents e viccs_talent_ledger verificadas via hmp-mysql.');
        return true;
    }

    async function getCharacterTalents(characterId) {
        const cid = Math.trunc(Number(characterId) || 0);
        if (cid <= 0) {
            return { characterId: 0, unlockedIds: [], pointsSpent: 0, respecCount: 0, updatedAt: null };
        }
        if (!hasMysql()) {
            const existing = memoryState.get(cid);
            return existing
                ? {
                    characterId: cid,
                    unlockedIds: [...existing.unlockedIds],
                    pointsSpent: existing.pointsSpent,
                    respecCount: existing.respecCount,
                    updatedAt: existing.updatedAt,
                }
                : { characterId: cid, unlockedIds: [], pointsSpent: 0, respecCount: 0, updatedAt: null };
        }
        const row = await mysql.single(
            'SELECT character_id, unlocked_json, points_spent, respec_count, updated_at FROM viccs_character_talents WHERE character_id = ?',
            [cid],
        );
        if (!row) {
            return { characterId: cid, unlockedIds: [], pointsSpent: 0, respecCount: 0, updatedAt: null };
        }
        return {
            characterId: cid,
            unlockedIds: normalizeUnlockedList(row.unlocked_json),
            pointsSpent: Math.max(0, Math.trunc(Number(row.points_spent) || 0)),
            respecCount: Math.max(0, Math.trunc(Number(row.respec_count) || 0)),
            updatedAt: row.updated_at || null,
        };
    }

    async function saveCharacterTalents(characterId, { unlockedIds = [], pointsSpent = 0, respecCount = 0 } = {}) {
        const cid = Math.trunc(Number(characterId) || 0);
        if (cid <= 0) return null;
        const cleanIds = normalizeUnlockedList(unlockedIds);
        const cleanSpent = Math.max(0, Math.trunc(Number(pointsSpent) || 0));
        const cleanRespec = Math.max(0, Math.trunc(Number(respecCount) || 0));
        const nowIso = new Date().toISOString();

        if (!hasMysql()) {
            const record = {
                characterId: cid,
                unlockedIds: cleanIds,
                pointsSpent: cleanSpent,
                respecCount: cleanRespec,
                updatedAt: nowIso,
            };
            memoryState.set(cid, record);
            return { ...record, unlockedIds: [...cleanIds] };
        }

        const json = JSON.stringify(cleanIds);
        await mysql.query(
            `INSERT INTO viccs_character_talents (character_id, unlocked_json, points_spent, respec_count)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                unlocked_json = VALUES(unlocked_json),
                points_spent = VALUES(points_spent),
                respec_count = VALUES(respec_count)`,
            [cid, json, cleanSpent, cleanRespec],
        );
        return {
            characterId: cid,
            unlockedIds: cleanIds,
            pointsSpent: cleanSpent,
            respecCount: cleanRespec,
            updatedAt: nowIso,
        };
    }

    async function appendLedger({ characterId, action, nodeId = null, pointsDelta = 0, galleonsSpent = 0, levelAtAction = 1 } = {}) {
        const cid = Math.trunc(Number(characterId) || 0);
        if (cid <= 0) return null;
        const entry = {
            characterId: cid,
            action: String(action || 'unknown').slice(0, 32),
            nodeId: nodeId ? String(nodeId).slice(0, 64) : null,
            pointsDelta: Math.trunc(Number(pointsDelta) || 0),
            galleonsSpent: Math.max(0, Math.trunc(Number(galleonsSpent) || 0)),
            levelAtAction: Math.max(1, Math.trunc(Number(levelAtAction) || 1)),
        };

        if (!hasMysql()) {
            const rec = { id: nextLedgerId++, ...entry, createdAt: new Date().toISOString() };
            memoryLedger.unshift(rec);
            if (memoryLedger.length > 500) memoryLedger.length = 500;
            return rec;
        }

        if (typeof mysql.insert === 'function') {
            const id = await mysql.insert(
                `INSERT INTO viccs_talent_ledger (character_id, action, node_id, points_delta, galleons_spent, level_at_action)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [entry.characterId, entry.action, entry.nodeId, entry.pointsDelta, entry.galleonsSpent, entry.levelAtAction],
            );
            return { id, ...entry };
        }

        await mysql.query(
            `INSERT INTO viccs_talent_ledger (character_id, action, node_id, points_delta, galleons_spent, level_at_action)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [entry.characterId, entry.action, entry.nodeId, entry.pointsDelta, entry.galleonsSpent, entry.levelAtAction],
        );
        return entry;
    }

    async function listLedger(characterId, limit = 25) {
        const cid = Math.trunc(Number(characterId) || 0);
        const maxRows = Math.max(1, Math.min(100, Math.trunc(Number(limit) || 25)));
        if (cid <= 0) return [];
        if (!hasMysql()) {
            return memoryLedger.filter((r) => r.characterId === cid).slice(0, maxRows);
        }
        return await mysql.query(
            `SELECT id, character_id, action, node_id, points_delta, galleons_spent, level_at_action, created_at
             FROM viccs_talent_ledger
             WHERE character_id = ?
             ORDER BY id DESC
             LIMIT ?`,
            [cid, maxRows],
        );
    }

    return Object.freeze({
        init,
        isMigrated: () => migrated,
        isPersistent: hasMysql,
        getCharacterTalents,
        saveCharacterTalents,
        appendLedger,
        listLedger,
    });
}

module.exports = {
    createDatabase,
    normalizeUnlockedList,
};
