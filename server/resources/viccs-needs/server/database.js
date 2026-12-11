// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character Needs MariaDB Persistence
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function createDatabase({ mysql, logger }) {
    let migrated = false;

    async function init() {
        await mysql.migrate('viccs-needs', [
            {
                version: 1,
                name: 'create viccs_character_needs table',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_needs (
                        character_id INT NOT NULL PRIMARY KEY,
                        hunger DECIMAL(6,2) NOT NULL DEFAULT 100.00,
                        thirst DECIMAL(6,2) NOT NULL DEFAULT 100.00,
                        mana DECIMAL(6,2) NOT NULL DEFAULT 100.00,
                        max_mana DECIMAL(6,2) NOT NULL DEFAULT 100.00,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 2,
                name: 'add arcane shield column to viccs_character_needs',
                statements: [
                    'ALTER TABLE viccs_character_needs ADD COLUMN IF NOT EXISTS shield DECIMAL(6,2) NOT NULL DEFAULT 0.00',
                ],
            },
        ]);
        migrated = true;
        logger.info('Tabela viccs_character_needs verificada');
    }

    async function loadNeeds(characterId) {
        return await mysql.single(
            'SELECT * FROM viccs_character_needs WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function saveNeeds(state) {
        if (!state || !Number.isSafeInteger(Number(state.characterId))) return false;
        await mysql.query(
            `INSERT INTO viccs_character_needs (character_id, hunger, thirst, mana, max_mana, shield)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                hunger = VALUES(hunger),
                thirst = VALUES(thirst),
                mana = VALUES(mana),
                max_mana = VALUES(max_mana),
                shield = VALUES(shield)`,
            [
                Number(state.characterId),
                Number(state.hunger),
                Number(state.thirst),
                Number(state.mana),
                Number(state.manaMax),
                Number(state.shield || 0),
            ],
        );
        return true;
    }

    async function deleteNeeds(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
        await mysql.query('DELETE FROM viccs_character_needs WHERE character_id = ?', [numericId]);
        return true;
    }

    return {
        init,
        isReady: () => migrated,
        loadNeeds,
        saveNeeds,
        deleteNeeds,
    };
}

module.exports = { createDatabase };

