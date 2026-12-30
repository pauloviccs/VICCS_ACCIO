// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Colecionáveis, Desafios e Baús Idempotentes
// Arquivo: server/database.js
// Descrição: Migrations MariaDB e operações idempotentes para
//            progresso de coleção, marcos de desafio e baús.
// ═══════════════════════════════════════════════════════════════

'use strict';

function normalizeCharId(characterId) {
    const n = Math.trunc(Number(characterId));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function normalizeAffectedRows(result) {
    if (typeof result === 'number') return result;
    if (result && typeof result === 'object') {
        if (Number.isFinite(Number(result.affectedRows))) return Number(result.affectedRows);
    }
    return 0;
}

function createDatabase({ mysql, logger = null } = {}) {
    let migrated = false;

    async function init() {
        if (!mysql || typeof mysql.migrate !== 'function') {
            throw new Error('[viccs-collectibles] Dependência hmp-mysql indisponível');
        }

        await mysql.migrate('viccs-collectibles', [
            {
                version: 1,
                name: 'create viccs_collectible_progress, viccs_challenge_claims and viccs_chest_claims',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_collectible_progress (
                        character_id INT NOT NULL,
                        category VARCHAR(32) NOT NULL,
                        entry_key VARCHAR(96) NOT NULL,
                        count INT UNSIGNED NOT NULL DEFAULT 1,
                        first_source VARCHAR(48) NOT NULL DEFAULT '',
                        metadata_json LONGTEXT NULL,
                        first_discovered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        last_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, category, entry_key),
                        INDEX idx_viccs_col_prog_char_cat (character_id, category)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_challenge_claims (
                        character_id INT NOT NULL,
                        challenge_id VARCHAR(96) NOT NULL,
                        xp_awarded INT UNSIGNED NOT NULL DEFAULT 0,
                        xp_reference VARCHAR(160) NOT NULL DEFAULT '',
                        claimed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, challenge_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_chest_claims (
                        character_id INT NOT NULL,
                        chest_key VARCHAR(128) NOT NULL,
                        source_kind VARCHAR(32) NOT NULL DEFAULT 'lootable',
                        xp_awarded INT UNSIGNED NOT NULL DEFAULT 0,
                        xp_reference VARCHAR(160) NOT NULL DEFAULT '',
                        claimed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, chest_key)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);

        migrated = true;
        logger?.info?.('Tabelas viccs_collectible_progress, viccs_challenge_claims e viccs_chest_claims verificadas no MariaDB');
        return true;
    }

    async function listProgress(characterId) {
        const charId = normalizeCharId(characterId);
        if (!charId || !mysql?.query) return [];
        const rows = await mysql.query(
            `SELECT character_id, category, entry_key, count, first_source, metadata_json,
                    first_discovered_at, last_updated_at
               FROM viccs_collectible_progress
              WHERE character_id = ?`,
            [charId],
        );
        return Array.isArray(rows) ? rows : [];
    }

    async function recordProgress({
        characterId,
        category,
        entryKey,
        delta = 1,
        source = '',
        metadata = null,
    }) {
        const charId = normalizeCharId(characterId);
        const cleanCat = String(category || '').trim().toLowerCase().slice(0, 32);
        const cleanKey = String(entryKey || '').trim().slice(0, 96);
        const inc = Math.max(1, Math.trunc(Number(delta) || 1));
        const cleanSource = String(source || '').trim().slice(0, 48);
        const metaJson = metadata && typeof metadata === 'object'
            ? (() => { try { return JSON.stringify(metadata); } catch (_) { return null; } })()
            : null;

        if (!charId || !cleanCat || !cleanKey || !mysql?.query) {
            return { ok: false, isNew: false, count: 0, category: cleanCat, entryKey: cleanKey };
        }

        const existing = typeof mysql.single === 'function'
            ? await mysql.single(
                `SELECT count FROM viccs_collectible_progress
                  WHERE character_id = ? AND category = ? AND entry_key = ?`,
                [charId, cleanCat, cleanKey],
            )
            : null;

        const isNew = !existing;
        const sql = `INSERT INTO viccs_collectible_progress (
                        character_id, category, entry_key, count, first_source, metadata_json
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                        count = count + VALUES(count),
                        last_updated_at = CURRENT_TIMESTAMP`;
        const params = [charId, cleanCat, cleanKey, inc, cleanSource, metaJson];

        if (typeof mysql.update === 'function') {
            await mysql.update(sql, params);
        } else {
            await mysql.query(sql, params);
        }

        const prevCount = Math.max(0, Math.trunc(Number(existing?.count || 0)));
        return {
            ok: true,
            isNew,
            count: prevCount + inc,
            category: cleanCat,
            entryKey: cleanKey,
        };
    }

    async function listChallengeClaims(characterId) {
        const charId = normalizeCharId(characterId);
        if (!charId || !mysql?.query) return [];
        const rows = await mysql.query(
            `SELECT character_id, challenge_id, xp_awarded, xp_reference, claimed_at
               FROM viccs_challenge_claims
              WHERE character_id = ?`,
            [charId],
        );
        return Array.isArray(rows) ? rows : [];
    }

    async function claimChallenge({ characterId, challengeId, xpAwarded = 0, xpReference = '' }) {
        const charId = normalizeCharId(characterId);
        const cleanChallenge = String(challengeId || '').trim().slice(0, 96);
        const xp = Math.max(0, Math.trunc(Number(xpAwarded) || 0));
        const ref = String(xpReference || '').trim().slice(0, 160);

        if (!charId || !cleanChallenge || !mysql) {
            return { claimed: false, alreadyClaimed: false };
        }

        const sql = `INSERT IGNORE INTO viccs_challenge_claims (
                        character_id, challenge_id, xp_awarded, xp_reference
                    ) VALUES (?, ?, ?, ?)`;
        const params = [charId, cleanChallenge, xp, ref];
        const res = typeof mysql.update === 'function'
            ? await mysql.update(sql, params)
            : await mysql.query(sql, params);
        const affected = normalizeAffectedRows(res);
        return {
            claimed: affected > 0,
            alreadyClaimed: affected === 0,
        };
    }

    async function listChestClaims(characterId) {
        const charId = normalizeCharId(characterId);
        if (!charId || !mysql?.query) return [];
        const rows = await mysql.query(
            `SELECT character_id, chest_key, source_kind, xp_awarded, xp_reference, claimed_at
               FROM viccs_chest_claims
              WHERE character_id = ?`,
            [charId],
        );
        return Array.isArray(rows) ? rows : [];
    }

    async function hasChestClaim(characterId, chestKey) {
        const charId = normalizeCharId(characterId);
        const cleanKey = String(chestKey || '').trim().slice(0, 128);
        if (!charId || !cleanKey || !mysql?.single) return false;
        const row = await mysql.single(
            `SELECT chest_key FROM viccs_chest_claims
              WHERE character_id = ? AND chest_key = ?`,
            [charId, cleanKey],
        );
        return Boolean(row);
    }

    async function claimChest({
        characterId,
        chestKey,
        sourceKind = 'lootable',
        xpAwarded = 0,
        xpReference = '',
    }) {
        const charId = normalizeCharId(characterId);
        const cleanKey = String(chestKey || '').trim().slice(0, 128);
        const cleanKind = String(sourceKind || 'lootable').trim().slice(0, 32);
        const xp = Math.max(0, Math.trunc(Number(xpAwarded) || 0));
        const ref = String(xpReference || '').trim().slice(0, 160);

        if (!charId || !cleanKey || !mysql) {
            return { claimed: false, alreadyClaimed: false };
        }

        const sql = `INSERT IGNORE INTO viccs_chest_claims (
                        character_id, chest_key, source_kind, xp_awarded, xp_reference
                    ) VALUES (?, ?, ?, ?, ?)`;
        const params = [charId, cleanKey, cleanKind, xp, ref];
        const res = typeof mysql.update === 'function'
            ? await mysql.update(sql, params)
            : await mysql.query(sql, params);
        const affected = normalizeAffectedRows(res);
        return {
            claimed: affected > 0,
            alreadyClaimed: affected === 0,
        };
    }

    return {
        init,
        isReady: () => migrated,
        listProgress,
        recordProgress,
        listChallengeClaims,
        claimChallenge,
        listChestClaims,
        hasChestClaim,
        claimChest,
    };
}

module.exports = {
    createDatabase,
};
