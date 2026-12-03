// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Onboarding, Terms & Quests MariaDB Persistence
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function createDatabase({ mysql, logger }) {
    let migrated = false;

    async function init() {
        await mysql.migrate('viccs-quests', [
            {
                version: 1,
                name: 'create viccs_character_terms and viccs_character_quests',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_terms (
                        character_id INT NOT NULL PRIMARY KEY,
                        account_id INT NULL,
                        terms_version VARCHAR(32) NOT NULL,
                        accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_character_quests (
                        character_id INT NOT NULL PRIMARY KEY,
                        stage VARCHAR(64) NOT NULL DEFAULT 'terms_pending',
                        q1_completed_at TIMESTAMP NULL,
                        q2_completed_at TIMESTAMP NULL,
                        q3_completed_at TIMESTAMP NULL,
                        portkey_used_at TIMESTAMP NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);
        migrated = true;
        logger.info('Tabelas viccs_character_terms e viccs_character_quests verificadas');
    }

    async function getTerms(characterId) {
        return await mysql.single(
            'SELECT * FROM viccs_character_terms WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function acceptTerms(characterId, accountId, termsVersion) {
        await mysql.query(
            `INSERT INTO viccs_character_terms (character_id, account_id, terms_version, accepted_at)
             VALUES (?, ?, ?, CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE
                account_id = VALUES(account_id),
                terms_version = VALUES(terms_version),
                accepted_at = CURRENT_TIMESTAMP`,
            [Number(characterId), accountId ? Number(accountId) : null, String(termsVersion)],
        );
        return await getTerms(characterId);
    }

    async function getQuestRow(characterId) {
        return await mysql.single(
            'SELECT * FROM viccs_character_quests WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function ensureQuestRow(characterId) {
        await mysql.query(
            `INSERT INTO viccs_character_quests (character_id, stage)
             VALUES (?, 'terms_pending')
             ON DUPLICATE KEY UPDATE character_id = character_id`,
            [Number(characterId)],
        );
        return await getQuestRow(characterId);
    }

    async function setStage(characterId, stage) {
        await mysql.query(
            'UPDATE viccs_character_quests SET stage = ? WHERE character_id = ?',
            [String(stage), Number(characterId)],
        );
        return await getQuestRow(characterId);
    }

    async function markQ1Complete(characterId) {
        await mysql.query(
            `UPDATE viccs_character_quests
             SET q1_completed_at = COALESCE(q1_completed_at, CURRENT_TIMESTAMP),
                 stage = 'q2_gather_materials'
             WHERE character_id = ?`,
            [Number(characterId)],
        );
        return await getQuestRow(characterId);
    }

    async function setQ2CompletedState(characterId, completed) {
        if (completed) {
            await mysql.query(
                `UPDATE viccs_character_quests
                 SET q2_completed_at = COALESCE(q2_completed_at, CURRENT_TIMESTAMP),
                     stage = CASE WHEN q3_completed_at IS NULL THEN 'q3_gringotts_bag' ELSE stage END
                 WHERE character_id = ?`,
                [Number(characterId)],
            );
        } else {
            await mysql.query(
                `UPDATE viccs_character_quests
                 SET q2_completed_at = NULL,
                     stage = CASE WHEN q3_completed_at IS NULL AND q1_completed_at IS NOT NULL THEN 'q2_gather_materials' ELSE stage END
                 WHERE character_id = ?`,
                [Number(characterId)],
            );
        }
        return await getQuestRow(characterId);
    }

    async function markQ3Complete(characterId) {
        await mysql.query(
            `UPDATE viccs_character_quests
             SET q3_completed_at = COALESCE(q3_completed_at, CURRENT_TIMESTAMP),
                 stage = 'portkey_travel'
             WHERE character_id = ?`,
            [Number(characterId)],
        );
        return await getQuestRow(characterId);
    }

    async function markPortkeyUsed(characterId) {
        await mysql.query(
            `UPDATE viccs_character_quests
             SET portkey_used_at = COALESCE(portkey_used_at, CURRENT_TIMESTAMP),
                 stage = 'journey_complete'
             WHERE character_id = ?`,
            [Number(characterId)],
        );
        return await getQuestRow(characterId);
    }

    async function deleteCharacterProgress(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
        await mysql.query('DELETE FROM viccs_character_quests WHERE character_id = ?', [numericId]);
        await mysql.query('DELETE FROM viccs_character_terms WHERE character_id = ?', [numericId]);
        return true;
    }

    return {
        init,
        isReady: () => migrated,
        getTerms,
        acceptTerms,
        getQuestRow,
        ensureQuestRow,
        setStage,
        markQ1Complete,
        setQ2CompletedState,
        markQ3Complete,
        markPortkeyUsed,
        deleteCharacterProgress,
    };
}

module.exports = { createDatabase };

