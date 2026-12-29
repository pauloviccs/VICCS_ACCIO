// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Core Ecosystem
// Arquivo: server/database.js
// Descrição: Migrations e persistência via hmp-mysql (MySQL/MariaDB)
// ═══════════════════════════════════════════════════════════════

'use strict';

const { sanitizeAuditEntry } = require('./service');

/**
 * Cria camada de persistência do viccs-core sobre `hmp-mysql`.
 * @param {object} options
 */
function createDatabase({ mysql, logger, auditMaxReasonLength = 240 }) {
    let migrated = false;

    async function init() {
        if (!mysql || typeof mysql.migrate !== 'function') {
            throw new Error('[viccs-core] Dependência hmp-mysql indisponível');
        }

        await mysql.migrate('viccs-core', [
            {
                version: 1,
                name: 'create viccs_audit and viccs_era_state',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_audit (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        resource VARCHAR(64) NOT NULL,
                        action VARCHAR(80) NOT NULL,
                        actor_character_id INT NULL,
                        actor_name VARCHAR(80) NOT NULL DEFAULT 'Sistema',
                        target_character_id INT NULL,
                        reason VARCHAR(240) NOT NULL DEFAULT '',
                        before_json LONGTEXT NULL,
                        after_json LONGTEXT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        INDEX idx_viccs_audit_resource (resource),
                        INDEX idx_viccs_audit_target (target_character_id),
                        INDEX idx_viccs_audit_created (created_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_era_state (
                        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
                        era_id VARCHAR(64) NOT NULL,
                        academic_year SMALLINT UNSIGNED NOT NULL,
                        headmaster VARCHAR(120) NOT NULL,
                        term VARCHAR(32) NOT NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 2,
                name: 'create viccs_character_xp and viccs_xp_ledger',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_xp (
                        character_id INT NOT NULL PRIMARY KEY,
                        xp_total INT UNSIGNED NOT NULL DEFAULT 0,
                        level SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_xp_ledger (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        reference VARCHAR(160) NOT NULL,
                        character_id INT NOT NULL,
                        source VARCHAR(48) NOT NULL,
                        amount INT UNSIGNED NOT NULL,
                        level_before SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                        level_after SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                        reason VARCHAR(240) NOT NULL DEFAULT '',
                        metadata_json LONGTEXT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        UNIQUE KEY uq_viccs_xp_reference (reference),
                        INDEX idx_viccs_xp_char (character_id, created_at),
                        INDEX idx_viccs_xp_source (source)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);

        migrated = true;
        logger.info('Tabelas viccs_audit, viccs_era_state, viccs_character_xp e viccs_xp_ledger verificadas via MySQL.migrate');
    }

    async function loadOrSeedEra(defaultEra) {
        const existing = await mysql.single(
            'SELECT era_id, academic_year, headmaster, term FROM viccs_era_state WHERE id = 1',
        );
        if (existing) {
            return {
                eraId: existing.era_id,
                academicYear: Number(existing.academic_year),
                headmaster: existing.headmaster,
                term: existing.term,
            };
        }

        await mysql.query(
            `INSERT INTO viccs_era_state (id, era_id, academic_year, headmaster, term)
             VALUES (1, ?, ?, ?, ?)`,
            [defaultEra.eraId, defaultEra.academicYear, defaultEra.headmaster, defaultEra.term],
        );

        return defaultEra;
    }

    async function saveEra(era) {
        await mysql.query(
            `INSERT INTO viccs_era_state (id, era_id, academic_year, headmaster, term)
             VALUES (1, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               era_id = VALUES(era_id),
               academic_year = VALUES(academic_year),
               headmaster = VALUES(headmaster),
               term = VALUES(term)`,
            [era.eraId, era.academicYear, era.headmaster, era.term],
        );
        return era;
    }

    async function recordAudit(entry) {
        const clean = sanitizeAuditEntry(entry, auditMaxReasonLength);
        const id = await mysql.insert(
            `INSERT INTO viccs_audit
                (resource, action, actor_character_id, actor_name, target_character_id, reason, before_json, after_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                clean.resource,
                clean.action,
                clean.actorCharacterId,
                clean.actorName,
                clean.targetCharacterId,
                clean.reason,
                clean.beforeJson,
                clean.afterJson,
            ],
        );
        return { id, ...clean };
    }

    async function listRecentAudit(limit = 20, resourceFilter = null) {
        const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
        if (resourceFilter) {
            return await mysql.query(
                `SELECT id, resource, action, actor_character_id, actor_name, target_character_id, reason, created_at
                 FROM viccs_audit WHERE resource = ? ORDER BY id DESC LIMIT ?`,
                [String(resourceFilter), safeLimit],
            );
        }
        return await mysql.query(
            `SELECT id, resource, action, actor_character_id, actor_name, target_character_id, reason, created_at
             FROM viccs_audit ORDER BY id DESC LIMIT ?`,
            [safeLimit],
        );
    }

    async function getCharacterXp(characterId) {
        return await mysql.single(
            'SELECT character_id, xp_total, level, updated_at FROM viccs_character_xp WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function getXpLedgerByReference(reference) {
        return await mysql.single(
            'SELECT id, reference, character_id, source, amount, level_before, level_after, reason, created_at FROM viccs_xp_ledger WHERE reference = ?',
            [String(reference)],
        );
    }

    async function recordXpGrantAtomic({
        reference,
        characterId,
        source,
        amount,
        levelBefore,
        levelAfter,
        xpTotalAfter,
        reason,
        metadataJson,
    }) {
        try {
            await mysql.query(
                `INSERT INTO viccs_xp_ledger
                    (reference, character_id, source, amount, level_before, level_after, reason, metadata_json)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    String(reference),
                    Number(characterId),
                    String(source),
                    Number(amount),
                    Number(levelBefore),
                    Number(levelAfter),
                    String(reason || ''),
                    metadataJson || null,
                ],
            );
        } catch (err) {
            const msg = String(err?.message || err?.code || '');
            if (/ER_DUP_ENTRY|duplicate/i.test(msg)) {
                return { duplicate: true };
            }
            throw err;
        }
        await mysql.query(
            `INSERT INTO viccs_character_xp (character_id, xp_total, level)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE
                xp_total = VALUES(xp_total),
                level = VALUES(level)`,
            [Number(characterId), Number(xpTotalAfter), Number(levelAfter)],
        );
        return { duplicate: false };
    }

    async function listXpHistory(characterId, limit = 25) {
        const safeLimit = Math.max(1, Math.min(100, Number(limit) || 25));
        return await mysql.query(
            `SELECT id, reference, character_id, source, amount, level_before, level_after, reason, metadata_json, created_at
             FROM viccs_xp_ledger WHERE character_id = ? ORDER BY id DESC LIMIT ?`,
            [Number(characterId), safeLimit],
        );
    }

    return {
        isMigrated: () => migrated,
        init,
        loadOrSeedEra,
        saveEra,
        recordAudit,
        listRecentAudit,
        getCharacterXp,
        getXpLedgerByReference,
        recordXpGrantAtomic,
        listXpHistory,
    };
}

module.exports = {
    createDatabase,
};

