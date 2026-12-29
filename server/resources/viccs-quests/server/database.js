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
            {
                version: 2,
                name: 'create viccs_quests and viccs_character_quest_steps tables',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_quests (
                        quest_id VARCHAR(64) NOT NULL PRIMARY KEY,
                        title VARCHAR(120) NOT NULL,
                        description VARCHAR(600) NOT NULL DEFAULT '',
                        category VARCHAR(32) NOT NULL DEFAULT 'side',
                        status VARCHAR(24) NOT NULL DEFAULT 'draft',
                        is_onboarding TINYINT(1) NOT NULL DEFAULT 0,
                        marker_json TEXT NULL,
                        steps_json MEDIUMTEXT NOT NULL,
                        total_rewards_json TEXT NOT NULL,
                        updated_by VARCHAR(96) NOT NULL DEFAULT '',
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_viccs_quests_status (status)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_character_quest_steps (
                        character_id INT NOT NULL,
                        quest_id VARCHAR(64) NOT NULL,
                        step_id VARCHAR(48) NOT NULL,
                        completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, quest_id, step_id),
                        INDEX idx_char_qsteps_quest (quest_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);
        migrated = true;
        logger.info('Tabelas viccs_character_terms, viccs_character_quests, viccs_quests e viccs_character_quest_steps verificadas (v2)');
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

    function hydrateQuest(row) {
        if (!row) return null;
        const parse = (raw, fb) => {
            try { return raw ? JSON.parse(raw) : fb; } catch (_) { return fb; }
        };
        return {
            questId: String(row.quest_id),
            title: String(row.title || ''),
            description: String(row.description || ''),
            category: String(row.category || 'side'),
            status: String(row.status || 'draft'),
            isOnboarding: Boolean(Number(row.is_onboarding)),
            marker: parse(row.marker_json, null),
            steps: parse(row.steps_json, []),
            totalRewards: parse(row.total_rewards_json, []),
            updatedBy: String(row.updated_by || ''),
            updatedAt: row.updated_at || null,
        };
    }

    async function listQuests() {
        const rows = await mysql.query('SELECT * FROM viccs_quests ORDER BY is_onboarding DESC, updated_at DESC, quest_id ASC');
        return (Array.isArray(rows) ? rows : []).map(hydrateQuest);
    }

    async function getQuest(questId) {
        const row = await mysql.single('SELECT * FROM viccs_quests WHERE quest_id = ?', [String(questId)]);
        return hydrateQuest(row);
    }

    async function upsertQuest(q, updatedBy = '') {
        await mysql.query(
            `INSERT INTO viccs_quests
                (quest_id, title, description, category, status, is_onboarding, marker_json, steps_json, total_rewards_json, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                title = VALUES(title),
                description = VALUES(description),
                category = VALUES(category),
                status = VALUES(status),
                is_onboarding = VALUES(is_onboarding),
                marker_json = VALUES(marker_json),
                steps_json = VALUES(steps_json),
                total_rewards_json = VALUES(total_rewards_json),
                updated_by = VALUES(updated_by)`,
            [
                String(q.questId),
                String(q.title || ''),
                String(q.description || ''),
                String(q.category || 'side'),
                String(q.status || 'draft'),
                q.isOnboarding ? 1 : 0,
                q.marker ? JSON.stringify(q.marker) : null,
                JSON.stringify(Array.isArray(q.steps) ? q.steps : []),
                JSON.stringify(Array.isArray(q.totalRewards) ? q.totalRewards : []),
                String(updatedBy || '').slice(0, 96),
            ],
        );
        return await getQuest(q.questId);
    }

    async function deleteQuestRow(questId) {
        await mysql.query('DELETE FROM viccs_quests WHERE quest_id = ?', [String(questId)]);
        return true;
    }

    async function countQuestProgress(questId) {
        const row = await mysql.single(
            'SELECT COUNT(DISTINCT character_id) AS cnt FROM viccs_character_quest_steps WHERE quest_id = ?',
            [String(questId)],
        );
        let cnt = Number(row?.cnt || 0);
        if (String(questId) === 'onboarding_diagon') {
            const legacy = await mysql.single('SELECT COUNT(*) AS cnt FROM viccs_character_quests', []);
            cnt = Math.max(cnt, Number(legacy?.cnt || 0));
        }
        return cnt;
    }

    async function getQuestStepProgress(characterId, questId, stepId) {
        return await mysql.single(
            'SELECT * FROM viccs_character_quest_steps WHERE character_id = ? AND quest_id = ? AND step_id = ?',
            [Number(characterId), String(questId), String(stepId)],
        );
    }

    async function markQuestStepCompleted(characterId, questId, stepId) {
        await mysql.query(
            `INSERT IGNORE INTO viccs_character_quest_steps (character_id, quest_id, step_id)
             VALUES (?, ?, ?)`,
            [Number(characterId), String(questId), String(stepId)],
        );
        return true;
    }

    async function listQuestStepsForCharacter(characterId, questId) {
        return await mysql.query(
            'SELECT * FROM viccs_character_quest_steps WHERE character_id = ? AND quest_id = ?',
            [Number(characterId), String(questId)],
        );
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
        listQuests,
        getQuest,
        upsertQuest,
        deleteQuestRow,
        countQuestProgress,
        getQuestStepProgress,
        markQuestStepCompleted,
        listQuestStepsForCharacter,
    };
}

module.exports = { createDatabase };

