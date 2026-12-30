// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Spells & Loadouts MariaDB Persistence
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function createDatabase({ mysql, logger }) {
    let migrated = false;

    async function init() {
        await mysql.migrate('viccs-spells', [
            {
                version: 1,
                name: 'create viccs_character_spells and viccs_character_spell_slots',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_spells (
                        character_id INT NOT NULL,
                        spell_id VARCHAR(64) NOT NULL,
                        source VARCHAR(64) NOT NULL DEFAULT 'starter',
                        learned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, spell_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_character_spell_slots (
                        character_id INT NOT NULL PRIMARY KEY,
                        slot_1 VARCHAR(64) NULL,
                        slot_2 VARCHAR(64) NULL,
                        slot_3 VARCHAR(64) NULL,
                        slot_4 VARCHAR(64) NULL,
                        slot_5 VARCHAR(64) NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 2,
                name: 'create viccs_character_spell_loadouts',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_spell_loadouts (
                        character_id INT NOT NULL,
                        loadout_index TINYINT UNSIGNED NOT NULL,
                        slot_1 VARCHAR(64) NULL,
                        slot_2 VARCHAR(64) NULL,
                        slot_3 VARCHAR(64) NULL,
                        slot_4 VARCHAR(64) NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, loadout_index)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 3,
                name: 'add active_loadout_index to viccs_character_spell_slots',
                statements: [
                    `ALTER TABLE viccs_character_spell_slots
                        ADD COLUMN IF NOT EXISTS active_loadout_index TINYINT UNSIGNED NOT NULL DEFAULT 0`,
                ],
            },
        ]);
        migrated = true;
        logger.info('Tabelas viccs_character_spells, viccs_character_spell_slots (v3 active_loadout_index) e viccs_character_spell_loadouts verificadas');
    }

    async function listLearned(characterId) {
        return await mysql.query(
            'SELECT spell_id, source, learned_at FROM viccs_character_spells WHERE character_id = ? ORDER BY learned_at ASC',
            [Number(characterId)],
        );
    }

    async function learnSpell(characterId, spellId, source = 'lesson') {
        await mysql.query(
            `INSERT INTO viccs_character_spells (character_id, spell_id, source)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE source = VALUES(source)`,
            [Number(characterId), String(spellId), String(source || 'lesson')],
        );
        return true;
    }

    async function unlearnSpell(characterId, spellId) {
        await mysql.query(
            'DELETE FROM viccs_character_spells WHERE character_id = ? AND LOWER(spell_id) = LOWER(?)',
            [Number(characterId), String(spellId || '')],
        );
        return true;
    }

    async function getSlots(characterId) {
        return await mysql.single(
            'SELECT * FROM viccs_character_spell_slots WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function saveSlots(characterId, slots = []) {
        await mysql.query(
            `INSERT INTO viccs_character_spell_slots (character_id, slot_1, slot_2, slot_3, slot_4, slot_5)
             VALUES (?, ?, ?, ?, ?, NULL)
             ON DUPLICATE KEY UPDATE
                slot_1 = VALUES(slot_1),
                slot_2 = VALUES(slot_2),
                slot_3 = VALUES(slot_3),
                slot_4 = VALUES(slot_4),
                slot_5 = NULL`,
            [
                Number(characterId),
                slots[0] || null,
                slots[1] || null,
                slots[2] || null,
                slots[3] || null,
            ],
        );
        return true;
    }

    async function getActiveLoadoutIndex(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return 0;
        const row = await mysql.single(
            'SELECT active_loadout_index FROM viccs_character_spell_slots WHERE character_id = ?',
            [numericId],
        );
        const raw = Math.trunc(Number(row?.active_loadout_index ?? 0));
        return (Number.isInteger(raw) && raw >= 0 && raw <= 3) ? raw : 0;
    }

    async function saveActiveLoadoutIndex(characterId, idx) {
        const numericId = Number(characterId);
        const cleanIdx = Math.trunc(Number(idx));
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            throw new RangeError('characterId inválido.');
        }
        if (!Number.isInteger(cleanIdx) || cleanIdx < 0 || cleanIdx > 3) {
            throw new RangeError('active_loadout_index deve ser um inteiro entre 0 e 3.');
        }
        await mysql.query(
            `INSERT INTO viccs_character_spell_slots (character_id, slot_1, slot_2, slot_3, slot_4, slot_5, active_loadout_index)
             VALUES (?, NULL, NULL, NULL, NULL, NULL, ?)
             ON DUPLICATE KEY UPDATE
                active_loadout_index = VALUES(active_loadout_index)`,
            [numericId, cleanIdx],
        );
        return true;
    }

    async function getLoadouts(characterId) {
        return await mysql.query(
            `SELECT loadout_index, slot_1, slot_2, slot_3, slot_4, updated_at
             FROM viccs_character_spell_loadouts
             WHERE character_id = ?
             ORDER BY loadout_index ASC`,
            [Number(characterId)],
        );
    }

    async function saveLoadout(characterId, loadoutIndex, slots = []) {
        const idx = Math.trunc(Number(loadoutIndex));
        if (!Number.isInteger(idx) || idx < 0 || idx > 3) {
            throw new RangeError('loadoutIndex deve ser um inteiro entre 0 e 3.');
        }
        await mysql.query(
            `INSERT INTO viccs_character_spell_loadouts (character_id, loadout_index, slot_1, slot_2, slot_3, slot_4)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                slot_1 = VALUES(slot_1),
                slot_2 = VALUES(slot_2),
                slot_3 = VALUES(slot_3),
                slot_4 = VALUES(slot_4)`,
            [
                Number(characterId),
                idx,
                slots[0] || null,
                slots[1] || null,
                slots[2] || null,
                slots[3] || null,
            ],
        );
        return true;
    }

    async function saveAllLoadouts(characterId, loadouts = []) {
        const list = Array.isArray(loadouts) ? loadouts : [];
        for (let i = 0; i < 4; i++) {
            const slots = Array.isArray(list[i]) ? list[i] : [null, null, null, null];
            await saveLoadout(characterId, i, slots);
        }
        return true;
    }

    async function deleteCharacterSpells(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
        await mysql.query('DELETE FROM viccs_character_spell_loadouts WHERE character_id = ?', [numericId]);
        await mysql.query('DELETE FROM viccs_character_spell_slots WHERE character_id = ?', [numericId]);
        await mysql.query('DELETE FROM viccs_character_spells WHERE character_id = ?', [numericId]);
        return true;
    }

    return {
        init,
        isReady: () => migrated,
        listLearned,
        learnSpell,
        unlearnSpell,
        getSlots,
        saveSlots,
        getActiveLoadoutIndex,
        saveActiveLoadoutIndex,
        getLoadouts,
        saveLoadout,
        saveAllLoadouts,
        deleteCharacterSpells,
    };
}

module.exports = { createDatabase };

