// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Character Profiles & Wands Database
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

function parseOptionalFiniteScale(value) {
    if (value === null || value === undefined || typeof value === 'boolean') return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return null;
    return Math.round(num * 100) / 100;
}

function createDatabase({ mysql, logger }) {
    let migrated = false;

    async function init() {
        await mysql.migrate('viccs-characters', [
            {
                version: 1,
                name: 'create viccs_character_profiles and viccs_character_wands',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_character_profiles (
                        character_id INT NOT NULL PRIMARY KEY,
                        supabase_application_id VARCHAR(64) NULL,
                        discord_id VARCHAR(64) NULL,
                        birth_date VARCHAR(32) NOT NULL DEFAULT '',
                        birth_place VARCHAR(80) NOT NULL DEFAULT 'Grã-Bretanha',
                        blood_status VARCHAR(24) NOT NULL DEFAULT 'half-blood',
                        academic_year TINYINT UNSIGNED NOT NULL DEFAULT 1,
                        patronus VARCHAR(80) NOT NULL DEFAULT '',
                        house VARCHAR(24) NULL,
                        secondary_house VARCHAR(24) NULL,
                        hatstall TINYINT(1) NOT NULL DEFAULT 0,
                        sorted_at TIMESTAMP NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_viccs_profiles_discord (discord_id),
                        INDEX idx_viccs_profiles_house (house)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_character_wands (
                        character_id INT NOT NULL PRIMARY KEY,
                        wood VARCHAR(64) NOT NULL,
                        core VARCHAR(80) NOT NULL,
                        length VARCHAR(32) NOT NULL,
                        flexibility VARCHAR(48) NOT NULL,
                        handle_id VARCHAR(64) NOT NULL,
                        chosen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 2,
                name: 'add full_name, backstory, intro_completed and unique application ownership',
                statements: [
                    `ALTER TABLE viccs_character_profiles
                        ADD COLUMN IF NOT EXISTS full_name VARCHAR(120) NULL AFTER discord_id,
                        ADD COLUMN IF NOT EXISTS character_backstory LONGTEXT NULL AFTER patronus,
                        ADD COLUMN IF NOT EXISTS intro_completed TINYINT(1) NOT NULL DEFAULT 0 AFTER sorted_at`,
                    `CREATE UNIQUE INDEX IF NOT EXISTS idx_viccs_profiles_app_unique
                        ON viccs_character_profiles (supabase_application_id)`,
                ],
            },
            {
                version: 3,
                name: 'add robes_house and robes_applied persistence for house uniform sync',
                statements: [
                    `ALTER TABLE viccs_character_profiles
                        ADD COLUMN IF NOT EXISTS robes_house VARCHAR(24) NULL AFTER intro_completed,
                        ADD COLUMN IF NOT EXISTS robes_applied TINYINT(1) NOT NULL DEFAULT 0 AFTER robes_house`,
                ],
            },
            {
                version: 4,
                name: 'add dormitory, preferred_house, and word_count for complete portal sync',
                statements: [
                    `ALTER TABLE viccs_character_profiles
                        ADD COLUMN IF NOT EXISTS dormitory VARCHAR(16) NOT NULL DEFAULT 'wizard' AFTER blood_status,
                        ADD COLUMN IF NOT EXISTS preferred_house VARCHAR(24) NULL AFTER patronus,
                        ADD COLUMN IF NOT EXISTS word_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER character_backstory`,
                ],
            },
            {
                version: 5,
                name: 'add application status, reviewer metadata and timestamp for Supabase sync',
                statements: [
                    `ALTER TABLE viccs_character_profiles
                        ADD COLUMN IF NOT EXISTS application_status VARCHAR(24) NOT NULL DEFAULT 'approved' AFTER sorted_at,
                        ADD COLUMN IF NOT EXISTS application_reviewed_by VARCHAR(120) NULL AFTER application_status,
                        ADD COLUMN IF NOT EXISTS application_reviewer_notes TEXT NULL AFTER application_reviewed_by,
                        ADD COLUMN IF NOT EXISTS application_status_updated_at TIMESTAMP NULL AFTER application_reviewer_notes`,
                ],
            },
            {
                version: 6,
                name: 'add deletion tracking columns for bidirectional character delete sync',
                statements: [
                    `ALTER TABLE viccs_character_profiles
                        ADD COLUMN IF NOT EXISTS deleted_application_id VARCHAR(64) NULL AFTER supabase_application_id,
                        ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL AFTER robes_applied,
                        ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(120) NULL AFTER deleted_at,
                        ADD COLUMN IF NOT EXISTS deleted_reason TEXT NULL AFTER deleted_by`,
                    `CREATE INDEX IF NOT EXISTS idx_viccs_profiles_deleted_app
                        ON viccs_character_profiles (deleted_application_id)`,
                    `CREATE INDEX IF NOT EXISTS idx_viccs_profiles_deleted_at
                        ON viccs_character_profiles (deleted_at)`,
                ],
            },
            {
                version: 7,
                name: 'add in-game Ollivanders wand model columns preserving canonical sheet wand',
                statements: [
                    `ALTER TABLE viccs_character_wands
                        ADD COLUMN IF NOT EXISTS ingame_style_id VARCHAR(96) NULL AFTER handle_id,
                        ADD COLUMN IF NOT EXISTS ingame_wood VARCHAR(64) NULL AFTER ingame_style_id,
                        ADD COLUMN IF NOT EXISTS ingame_core VARCHAR(80) NULL AFTER ingame_wood,
                        ADD COLUMN IF NOT EXISTS ingame_length VARCHAR(32) NULL AFTER ingame_core,
                        ADD COLUMN IF NOT EXISTS ingame_flexibility VARCHAR(48) NULL AFTER ingame_length,
                        ADD COLUMN IF NOT EXISTS ollivanders_completed_at TIMESTAMP NULL AFTER ingame_flexibility`,
                ],
            },
            {
                version: 8,
                name: 'add height preset and scale columns for student/adult stature persistence',
                statements: [
                    `ALTER TABLE viccs_character_profiles
                        ADD COLUMN IF NOT EXISTS height_preset VARCHAR(24) NOT NULL DEFAULT 'adulto' AFTER dormitory,
                        ADD COLUMN IF NOT EXISTS height_scale DECIMAL(4,2) NOT NULL DEFAULT 1.00 AFTER height_preset`,
                ],
            },
            {
                version: 9,
                name: 'add wand_look_json column for ArcaneMP v1.21.1 wand customization persistence',
                statements: [
                    `ALTER TABLE viccs_character_wands
                        ADD COLUMN IF NOT EXISTS wand_look_json LONGTEXT NULL AFTER ollivanders_completed_at`,
                ],
            },
        ]);

        migrated = true;
        logger.info('Tabelas viccs_character_profiles e viccs_character_wands verificadas');
    }

    async function getProfile(characterId) {
        return await mysql.single(
            'SELECT * FROM viccs_character_profiles WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function getWand(characterId) {
        return await mysql.single(
            'SELECT * FROM viccs_character_wands WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function isApplicationClaimedElsewhere(applicationId, characterId) {
        if (!applicationId) return false;
        const row = await mysql.single(
            'SELECT character_id FROM viccs_character_profiles WHERE supabase_application_id = ? AND character_id <> ?',
            [String(applicationId), Number(characterId)],
        );
        return Boolean(row);
    }

    async function upsertProfile(characterId, data) {
        const cleanHeightPreset = typeof data.heightPreset === 'string' && data.heightPreset.trim()
            ? data.heightPreset.trim().toLowerCase().slice(0, 24)
            : null;
        const cleanHeightScale = parseOptionalFiniteScale(data.heightScale);
        await mysql.query(
            `INSERT INTO viccs_character_profiles
                (character_id, supabase_application_id, discord_id, full_name, birth_date, birth_place, blood_status, dormitory, height_preset, height_scale, academic_year, patronus, preferred_house, character_backstory, word_count, house, secondary_house, hatstall, sorted_at, intro_completed)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, 'adulto'), COALESCE(?, 1.00), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                supabase_application_id = COALESCE(VALUES(supabase_application_id), supabase_application_id),
                discord_id = COALESCE(VALUES(discord_id), discord_id),
                full_name = COALESCE(VALUES(full_name), full_name),
                birth_date = VALUES(birth_date),
                birth_place = VALUES(birth_place),
                blood_status = VALUES(blood_status),
                dormitory = VALUES(dormitory),
                height_preset = COALESCE(?, height_preset),
                height_scale = COALESCE(?, height_scale),
                academic_year = VALUES(academic_year),
                patronus = VALUES(patronus),
                preferred_house = COALESCE(VALUES(preferred_house), preferred_house),
                character_backstory = COALESCE(VALUES(character_backstory), character_backstory),
                word_count = GREATEST(word_count, VALUES(word_count)),
                house = COALESCE(VALUES(house), house),
                secondary_house = COALESCE(VALUES(secondary_house), secondary_house),
                hatstall = VALUES(hatstall),
                sorted_at = COALESCE(VALUES(sorted_at), sorted_at),
                intro_completed = GREATEST(intro_completed, VALUES(intro_completed))`,
            [
                Number(characterId),
                data.supabaseApplicationId || null,
                data.discordId || null,
                data.fullName || null,
                data.birthDate || '',
                data.birthPlace || 'Grã-Bretanha',
                data.bloodStatus || 'half-blood',
                data.dormitory === 'witch' ? 'witch' : 'wizard',
                cleanHeightPreset,
                cleanHeightScale,
                Number(data.academicYear) || 1,
                data.patronus || '',
                data.preferredHouse || null,
                data.characterBackstory || null,
                Number(data.wordCount) || 0,
                data.house || null,
                data.secondaryHouse || null,
                data.hatstall ? 1 : 0,
                data.sortedAt || null,
                data.introCompleted ? 1 : 0,
                cleanHeightPreset,
                cleanHeightScale,
            ],
        );

        return await getProfile(characterId);
    }

    async function updateHeightPreset(characterId, { heightPreset = null, heightScale = null } = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        const cleanPreset = typeof heightPreset === 'string' && heightPreset.trim()
            ? heightPreset.trim().toLowerCase().slice(0, 24)
            : null;
        const cleanScale = parseOptionalFiniteScale(heightScale);
        if (!cleanPreset && cleanScale === null) {
            return await getProfile(cid);
        }
        await mysql.update(
            `UPDATE viccs_character_profiles
             SET height_preset = COALESCE(?, height_preset),
                 height_scale = COALESCE(?, height_scale)
             WHERE character_id = ?`,
            [cleanPreset, cleanScale, cid],
        );
        return await getProfile(cid);
    }

    async function upsertWand(characterId, wand) {
        await mysql.query(
            `INSERT INTO viccs_character_wands (character_id, wood, core, length, flexibility, handle_id)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                wood = VALUES(wood),
                core = VALUES(core),
                length = VALUES(length),
                flexibility = VALUES(flexibility),
                handle_id = VALUES(handle_id)`,
            [
                Number(characterId),
                wand.wood,
                wand.core,
                wand.length,
                wand.flexibility,
                wand.handleId,
            ],
        );

        return await getWand(characterId);
    }

    async function saveIngameWandModel(characterId, model = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        const existing = await getWand(cid);
        const styleId = model.styleId ? String(model.styleId).trim().slice(0, 96) : (existing?.ingame_style_id || null);
        const wood = model.wood ? String(model.wood).trim().slice(0, 64) : (existing?.ingame_wood || existing?.wood || 'Carvalho Inglês');
        const core = model.core ? String(model.core).trim().slice(0, 80) : (existing?.ingame_core || existing?.core || 'Pena de Fênix');
        const length = model.length ? String(model.length).trim().slice(0, 32) : (existing?.ingame_length || existing?.length || '11 polegadas');
        const flexibility = model.flexibility ? String(model.flexibility).trim().slice(0, 48) : (existing?.ingame_flexibility || existing?.flexibility || 'Firme');
        const completedAt = model.markCompleted ? new Date() : (existing?.ollivanders_completed_at || null);

        if (!existing) {
            await mysql.query(
                `INSERT INTO viccs_character_wands
                    (character_id, wood, core, length, flexibility, handle_id, ingame_style_id, ingame_wood, ingame_core, ingame_length, ingame_flexibility, ollivanders_completed_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    cid,
                    wood,
                    core,
                    length,
                    flexibility,
                    model.fallbackHandleId || 'imperial-brown-gold',
                    styleId,
                    wood,
                    core,
                    length,
                    flexibility,
                    completedAt,
                ],
            );
        } else {
            await mysql.update(
                `UPDATE viccs_character_wands
                 SET ingame_style_id = COALESCE(?, ingame_style_id),
                     ingame_wood = COALESCE(?, ingame_wood),
                     ingame_core = COALESCE(?, ingame_core),
                     ingame_length = COALESCE(?, ingame_length),
                     ingame_flexibility = COALESCE(?, ingame_flexibility),
                     ollivanders_completed_at = COALESCE(ollivanders_completed_at, ?)
                 WHERE character_id = ?`,
                [styleId, wood, core, length, flexibility, completedAt, cid],
            );
        }

        return await getWand(cid);
    }

    async function updateSortingResult(characterId, { primaryHouse = null, secondaryHouse = null, hatstall = false } = {}) {
        const cleanHouse = primaryHouse ? String(primaryHouse).trim().toLowerCase() : null;
        const cleanSecondary = cleanHouse && secondaryHouse ? String(secondaryHouse).trim().toLowerCase() : null;
        await mysql.update(
            `UPDATE viccs_character_profiles
             SET house = ?, secondary_house = ?, hatstall = ?, sorted_at = ?
             WHERE character_id = ?`,
            [cleanHouse, cleanSecondary, cleanHouse && hatstall ? 1 : 0, cleanHouse ? new Date() : null, Number(characterId)],
        );
        return await getProfile(characterId);
    }

    async function markIntroCompleted(characterId) {
        await mysql.update(
            'UPDATE viccs_character_profiles SET intro_completed = 1 WHERE character_id = ?',
            [Number(characterId)],
        );
    }

    async function updateRobesState(characterId, { robesHouse = null, robesApplied = false } = {}) {
        await mysql.update(
            'UPDATE viccs_character_profiles SET robes_house = ?, robes_applied = ? WHERE character_id = ?',
            [robesHouse ? String(robesHouse).toLowerCase() : null, robesApplied ? 1 : 0, Number(characterId)],
        );
        return await getProfile(characterId);
    }

    async function findProfileByApplicationId(applicationId) {
        if (!applicationId) return null;
        return await mysql.single(
            'SELECT * FROM viccs_character_profiles WHERE supabase_application_id = ? LIMIT 1',
            [String(applicationId)],
        );
    }

    async function findProfileByAnyApplicationId(applicationId) {
        if (!applicationId) return null;
        return await mysql.single(
            'SELECT * FROM viccs_character_profiles WHERE supabase_application_id = ? OR deleted_application_id = ? LIMIT 1',
            [String(applicationId), String(applicationId)],
        );
    }

    async function listActiveLinkedProfiles(limit = 50) {
        const cleanLimit = Math.max(1, Math.min(200, Number(limit) || 50));
        return await mysql.query(
            `SELECT p.*
             FROM viccs_character_profiles p
             INNER JOIN hmp_characters c ON c.id = p.character_id
             WHERE c.status = 'active'
               AND p.supabase_application_id IS NOT NULL
               AND p.deleted_at IS NULL
             ORDER BY p.updated_at ASC
             LIMIT ?`,
            [cleanLimit],
        );
    }

    async function listUnreconciledDeletedCharacters(limit = 25) {
        const cleanLimit = Math.max(1, Math.min(100, Number(limit) || 25));
        return await mysql.query(
            `SELECT c.id AS character_id,
                    c.deleted_at AS hmp_deleted_at,
                    COALESCE(p.deleted_application_id, p.supabase_application_id) AS application_id
             FROM hmp_characters c
             INNER JOIN viccs_character_profiles p ON p.character_id = c.id
             WHERE c.status = 'deleted'
               AND (
                   p.deleted_at IS NULL
                   OR p.supabase_application_id IS NOT NULL
                   OR p.application_status <> 'deleted'
               )
             ORDER BY c.deleted_at DESC, c.id DESC
             LIMIT ?`,
            [cleanLimit],
        );
    }

    async function markProfileDeleted(characterId, { deletedBy = null, deletedReason = null } = {}) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            return { previousProfile: null, deletedApplicationId: null };
        }
        const existing = await getProfile(numericId);
        const deletedApplicationId = existing?.supabase_application_id || existing?.deleted_application_id || null;
        const now = new Date();
        if (existing) {
            await mysql.update(
                `UPDATE viccs_character_profiles
                 SET deleted_application_id = COALESCE(deleted_application_id, supabase_application_id),
                     supabase_application_id = NULL,
                     application_status = 'deleted',
                     house = NULL,
                     secondary_house = NULL,
                     hatstall = 0,
                     robes_house = NULL,
                     robes_applied = 0,
                     deleted_at = COALESCE(deleted_at, ?),
                     deleted_by = COALESCE(deleted_by, ?),
                     deleted_reason = COALESCE(deleted_reason, ?)
                 WHERE character_id = ?`,
                [
                    now,
                    deletedBy ? String(deletedBy).slice(0, 120) : 'In-Game Cleanup',
                    deletedReason ? String(deletedReason).slice(0, 1000) : 'Personagem deletado',
                    numericId,
                ],
            );
        }
        await mysql.query('DELETE FROM viccs_character_wands WHERE character_id = ?', [numericId]);
        return { previousProfile: existing, deletedApplicationId };
    }

    async function markHmpCharacterDeleted(characterId) {
        const numericId = Number(characterId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
        const now = new Date();
        const affected = await mysql.update(
            `UPDATE hmp_characters
             SET status = 'deleted',
                 deleted_at = COALESCE(deleted_at, ?),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND status = 'active'`,
            [now, numericId],
        );
        await mysql.query('DELETE FROM hmp_house_memberships WHERE character_id = ?', [numericId]);
        await mysql.query(
            `DELETE FROM hmp_account_metadata
             WHERE meta_key = 'hmp-characters:last'
               AND (value_json = ? OR value_json = ?)`,
            [String(numericId), JSON.stringify(numericId)],
        );
        return Boolean(affected);
    }

    async function updateApplicationStatus(characterId, { status, reviewedBy = null, reviewerNotes = null } = {}) {
        const normalized = String(status || '').trim().toLowerCase();
        if (!characterId || !normalized) return null;
        await mysql.update(
            `UPDATE viccs_character_profiles
             SET application_status = ?, application_reviewed_by = ?, application_reviewer_notes = ?, application_status_updated_at = ?
             WHERE character_id = ?`,
            [
                normalized.slice(0, 24),
                reviewedBy ? String(reviewedBy).slice(0, 120) : null,
                reviewerNotes ? String(reviewerNotes) : null,
                new Date(),
                Number(characterId),
            ],
        );
        return await getProfile(characterId);
    }

    async function saveWandLook(characterId, rawLook) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        const { normalizeWandLook } = require('./wand-look');
        const normalized = normalizeWandLook(rawLook);
        const json = normalized ? JSON.stringify(normalized) : null;
        await mysql.update(
            'UPDATE viccs_character_wands SET wand_look_json = ? WHERE character_id = ?',
            [json, cid],
        );
        return await getWand(cid);
    }

    return {
        isMigrated: () => migrated,
        init,
        getProfile,
        getWand,
        findProfileByApplicationId,
        findProfileByAnyApplicationId,
        isApplicationClaimedElsewhere,
        listActiveLinkedProfiles,
        listUnreconciledDeletedCharacters,
        upsertProfile,
        upsertWand,
        saveIngameWandModel,
        saveWandLook,
        updateSortingResult,
        markIntroCompleted,
        updateRobesState,
        updateHeightPreset,
        updateApplicationStatus,
        markProfileDeleted,
        markHmpCharacterDeleted,
    };
}

module.exports = {
    createDatabase,
};
