// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sorting Hat Database Persistence
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function createDatabase({ mysql, logger }) {
    let migrated = false;

    async function init() {
        await mysql.migrate('viccs-sorting', [
            {
                version: 1,
                name: 'create viccs_sorting_sessions',
                up: `CREATE TABLE IF NOT EXISTS viccs_sorting_sessions (
                    character_id INT NOT NULL PRIMARY KEY,
                    status VARCHAR(24) NOT NULL,
                    question_ids_json TEXT NOT NULL,
                    option_tokens_json TEXT NOT NULL,
                    current_index TINYINT UNSIGNED NOT NULL DEFAULT 0,
                    scores_json TEXT NOT NULL,
                    is_hatstall TINYINT(1) NOT NULL DEFAULT 0,
                    primary_house CHAR(1) NULL,
                    secondary_house CHAR(1) NULL,
                    score_diff DECIMAL(8,4) NULL,
                    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    completed_at TIMESTAMP NULL,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
            },
            {
                version: 2,
                name: 'add preferred_house, suggested_house and player_choice columns',
                statements: [
                    `ALTER TABLE viccs_sorting_sessions
                        ADD COLUMN IF NOT EXISTS preferred_house CHAR(1) NULL AFTER is_hatstall,
                        ADD COLUMN IF NOT EXISTS suggested_house CHAR(1) NULL AFTER preferred_house,
                        ADD COLUMN IF NOT EXISTS player_choice VARCHAR(24) NULL AFTER suggested_house`,
                ],
            },
            {
                version: 3,
                name: 'create sorting ceremonies and queue tables plus answers_summary_json',
                statements: [
                    `ALTER TABLE viccs_sorting_sessions
                        ADD COLUMN IF NOT EXISTS answers_summary_json TEXT NULL AFTER scores_json`,
                    `CREATE TABLE IF NOT EXISTS viccs_sorting_ceremonies (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        teacher_character_id INT NOT NULL,
                        teacher_name VARCHAR(96) NOT NULL,
                        status VARCHAR(24) NOT NULL DEFAULT 'draft',
                        send_to_common_rooms_on_end TINYINT(1) NOT NULL DEFAULT 0,
                        started_at DATETIME NULL,
                        ended_at DATETIME NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_ceremonies_status (status)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_sorting_ceremony_queue (
                        ceremony_id BIGINT UNSIGNED NOT NULL,
                        character_id INT NOT NULL,
                        character_name VARCHAR(96) NOT NULL,
                        position SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                        status VARCHAR(24) NOT NULL DEFAULT 'waiting',
                        suggested_house VARCHAR(24) NULL,
                        preferred_house VARCHAR(24) NULL,
                        chosen_house VARCHAR(24) NULL,
                        player_choice VARCHAR(24) NULL,
                        called_at DATETIME NULL,
                        completed_at DATETIME NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (ceremony_id, character_id),
                        INDEX idx_queue_pos (ceremony_id, position)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);

        migrated = true;
        logger.info('Tabelas viccs_sorting_sessions, viccs_sorting_ceremonies e viccs_sorting_ceremony_queue verificadas (v3)');
    }

    function hydrateRow(row) {
        if (!row) return null;
        return {
            characterId: Number(row.character_id),
            status: row.status,
            questionIds: JSON.parse(row.question_ids_json || '[]'),
            currentOptions: JSON.parse(row.option_tokens_json || '[]'),
            currentIndex: Number(row.current_index),
            scores: JSON.parse(row.scores_json || '{"G":0,"R":0,"H":0,"S":0}'),
            answersSummary: JSON.parse(row.answers_summary_json || '[]'),
            isHatstallTriggered: Boolean(row.is_hatstall),
            preferredHouse: row.preferred_house || null,
            suggestedHouse: row.suggested_house || null,
            playerChoice: row.player_choice || null,
            primaryHouse: row.primary_house || null,
            secondaryHouse: row.secondary_house || null,
            scoreDiff: row.score_diff !== null && row.score_diff !== undefined ? Number(row.score_diff) : null,
            completedAt: row.completed_at || null,
        };
    }

    async function getSession(characterId) {
        const row = await mysql.single(
            'SELECT * FROM viccs_sorting_sessions WHERE character_id = ?',
            [Number(characterId)],
        );
        return hydrateRow(row);
    }

    async function saveSession(session) {
        await mysql.query(
            `INSERT INTO viccs_sorting_sessions
                (character_id, status, question_ids_json, option_tokens_json, current_index, scores_json, answers_summary_json, is_hatstall, preferred_house, suggested_house, player_choice, primary_house, secondary_house, score_diff, completed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                status = VALUES(status),
                question_ids_json = VALUES(question_ids_json),
                option_tokens_json = VALUES(option_tokens_json),
                current_index = VALUES(current_index),
                scores_json = VALUES(scores_json),
                answers_summary_json = VALUES(answers_summary_json),
                is_hatstall = VALUES(is_hatstall),
                preferred_house = VALUES(preferred_house),
                suggested_house = VALUES(suggested_house),
                player_choice = VALUES(player_choice),
                primary_house = VALUES(primary_house),
                secondary_house = VALUES(secondary_house),
                score_diff = VALUES(score_diff),
                completed_at = VALUES(completed_at)`,
            [
                Number(session.characterId),
                session.status,
                JSON.stringify(session.questionIds || []),
                JSON.stringify(session.currentOptions || []),
                Number(session.currentIndex) || 0,
                JSON.stringify(session.scores || { G: 0, R: 0, H: 0, S: 0 }),
                JSON.stringify(Array.isArray(session.answersSummary) ? session.answersSummary : []),
                session.isHatstallTriggered ? 1 : 0,
                session.preferredHouse || null,
                session.suggestedHouse || null,
                session.playerChoice || null,
                session.primaryHouse || null,
                session.secondaryHouse || null,
                session.scoreDiff !== undefined ? session.scoreDiff : null,
                session.status === 'COMPLETED' ? new Date() : null,
            ],
        );

        return await getSession(session.characterId);
    }

    async function deleteSession(characterId) {
        return await mysql.update(
            'DELETE FROM viccs_sorting_sessions WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    function hydrateCeremony(row) {
        if (!row) return null;
        return {
            id: Number(row.id),
            teacherCharacterId: Number(row.teacher_character_id),
            teacherName: String(row.teacher_name || 'Professor'),
            status: String(row.status || 'draft'),
            sendToCommonRoomsOnEnd: Boolean(Number(row.send_to_common_rooms_on_end)),
            startedAt: row.started_at || null,
            endedAt: row.ended_at || null,
            createdAt: row.created_at || null,
        };
    }

    function hydrateQueueRow(row) {
        if (!row) return null;
        return {
            ceremonyId: Number(row.ceremony_id),
            characterId: Number(row.character_id),
            characterName: String(row.character_name || ''),
            position: Number(row.position) || 1,
            status: String(row.status || 'waiting'),
            suggestedHouse: row.suggested_house || null,
            preferredHouse: row.preferred_house || null,
            chosenHouse: row.chosen_house || null,
            playerChoice: row.player_choice || null,
            calledAt: row.called_at || null,
            completedAt: row.completed_at || null,
        };
    }

    async function createCeremony({ teacherCharacterId, teacherName, status = 'draft', sendToCommonRoomsOnEnd = false }) {
        const res = await mysql.query(
            `INSERT INTO viccs_sorting_ceremonies (teacher_character_id, teacher_name, status, send_to_common_rooms_on_end)
             VALUES (?, ?, ?, ?)`,
            [Number(teacherCharacterId), String(teacherName || 'Professor').slice(0, 96), String(status), sendToCommonRoomsOnEnd ? 1 : 0],
        );
        const insertedId = Number(res?.insertId || 0);
        if (insertedId > 0) return await getCeremony(insertedId);
        return await getActiveCeremony();
    }

    async function getCeremony(id) {
        const row = await mysql.single('SELECT * FROM viccs_sorting_ceremonies WHERE id = ?', [Number(id)]);
        return hydrateCeremony(row);
    }

    async function getActiveCeremony() {
        const row = await mysql.single(
            `SELECT * FROM viccs_sorting_ceremonies WHERE status IN ('draft', 'active', 'paused') ORDER BY id DESC LIMIT 1`,
            [],
        );
        return hydrateCeremony(row);
    }

    async function setCeremonyStatus(id, status, { startedAt = undefined, endedAt = undefined } = {}) {
        const sets = ['status = ?'];
        const params = [String(status)];
        if (startedAt !== undefined) {
            sets.push('started_at = ?');
            params.push(startedAt || null);
        }
        if (endedAt !== undefined) {
            sets.push('ended_at = ?');
            params.push(endedAt || null);
        }
        params.push(Number(id));
        await mysql.query(`UPDATE viccs_sorting_ceremonies SET ${sets.join(', ')} WHERE id = ?`, params);
        return await getCeremony(id);
    }

    async function listCeremonyQueue(ceremonyId) {
        const rows = await mysql.query(
            'SELECT * FROM viccs_sorting_ceremony_queue WHERE ceremony_id = ? ORDER BY position ASC, character_id ASC',
            [Number(ceremonyId)],
        );
        return (Array.isArray(rows) ? rows : []).map(hydrateQueueRow);
    }

    async function upsertCeremonyQueueItem(item) {
        await mysql.query(
            `INSERT INTO viccs_sorting_ceremony_queue
                (ceremony_id, character_id, character_name, position, status, suggested_house, preferred_house, chosen_house, player_choice, called_at, completed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                character_name = VALUES(character_name),
                position = VALUES(position),
                status = VALUES(status),
                suggested_house = VALUES(suggested_house),
                preferred_house = VALUES(preferred_house),
                chosen_house = VALUES(chosen_house),
                player_choice = VALUES(player_choice),
                called_at = VALUES(called_at),
                completed_at = VALUES(completed_at)`,
            [
                Number(item.ceremonyId),
                Number(item.characterId),
                String(item.characterName || '').slice(0, 96),
                Number(item.position) || 1,
                String(item.status || 'waiting'),
                item.suggestedHouse || null,
                item.preferredHouse || null,
                item.chosenHouse || null,
                item.playerChoice || null,
                item.calledAt || null,
                item.completedAt || null,
            ],
        );
        const row = await mysql.single(
            'SELECT * FROM viccs_sorting_ceremony_queue WHERE ceremony_id = ? AND character_id = ?',
            [Number(item.ceremonyId), Number(item.characterId)],
        );
        return hydrateQueueRow(row);
    }

    return {
        isMigrated: () => migrated,
        init,
        getSession,
        saveSession,
        deleteSession,
        createCeremony,
        getCeremony,
        getActiveCeremony,
        setCeremonyStatus,
        listCeremonyQueue,
        upsertCeremonyQueueItem,
    };
}

module.exports = {
    createDatabase,
};

