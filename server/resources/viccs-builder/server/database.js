// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder MariaDB Persistence & Export
// Arquivo: server/database.js
// Descrição: Migrations versionadas (viccs_world_props,
//            viccs_world_npcs, viccs_npc_dialogues, viccs_dialogue_claims),
//            concorrência otimista (rev), soft delete e export/import.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

function safeParseJson(raw, fallback = null) {
    if (raw && typeof raw === 'object') return raw;
    try {
        return JSON.parse(String(raw || ''));
    } catch (_) {
        return fallback;
    }
}

function createDatabase({ mysql, logger, spatialIndex }) {
    let ready = false;

    async function init() {
        if (!mysql || typeof mysql.migrate !== 'function') {
            logger?.warn?.('[viccs-builder] hmp-mysql indisponível; operando sem persistência SQL.');
            return false;
        }

        await mysql.migrate('viccs-builder', [
            {
                version: 1,
                name: 'create builder core tables',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_world_props (
                        prop_id VARCHAR(40) NOT NULL PRIMARY KEY,
                        catalog_id VARCHAR(96) NOT NULL,
                        label VARCHAR(120) NOT NULL DEFAULT '',
                        model_path VARCHAR(255) NOT NULL,
                        pos_x DOUBLE NOT NULL,
                        pos_y DOUBLE NOT NULL,
                        pos_z DOUBLE NOT NULL,
                        rot_pitch DOUBLE NOT NULL DEFAULT 0,
                        rot_yaw DOUBLE NOT NULL DEFAULT 0,
                        rot_roll DOUBLE NOT NULL DEFAULT 0,
                        scale_x DOUBLE NOT NULL DEFAULT 1,
                        scale_y DOUBLE NOT NULL DEFAULT 1,
                        scale_z DOUBLE NOT NULL DEFAULT 1,
                        map_id VARCHAR(120) NOT NULL DEFAULT 'Overland',
                        area_id VARCHAR(120) NULL DEFAULT NULL,
                        virtual_world INT NOT NULL DEFAULT 0,
                        floor_id INT NULL DEFAULT NULL,
                        cell_x INT NOT NULL DEFAULT 0,
                        cell_y INT NOT NULL DEFAULT 0,
                        collision TINYINT(1) NOT NULL DEFAULT 1,
                        locked TINYINT(1) NOT NULL DEFAULT 0,
                        group_id VARCHAR(40) NULL DEFAULT NULL,
                        material_path VARCHAR(200) NULL DEFAULT NULL,
                        draw_distance INT NOT NULL DEFAULT 0,
                        rev INT NOT NULL DEFAULT 1,
                        created_by VARCHAR(120) NULL DEFAULT NULL,
                        updated_by VARCHAR(120) NULL DEFAULT NULL,
                        deleted_at TIMESTAMP NULL DEFAULT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_viccs_props_cell (map_id, virtual_world, cell_x, cell_y),
                        INDEX idx_viccs_props_deleted (deleted_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_world_npcs (
                        npc_id VARCHAR(64) NOT NULL PRIMARY KEY,
                        name VARCHAR(80) NOT NULL,
                        engine VARCHAR(24) NOT NULL DEFAULT 'human',
                        model_id VARCHAR(64) NOT NULL,
                        pos_x DOUBLE NOT NULL,
                        pos_y DOUBLE NOT NULL,
                        pos_z DOUBLE NOT NULL,
                        yaw DOUBLE NOT NULL DEFAULT 0,
                        map_id VARCHAR(120) NOT NULL DEFAULT 'Overland',
                        area_id VARCHAR(120) NULL DEFAULT NULL,
                        virtual_world INT NOT NULL DEFAULT 0,
                        cell_x INT NOT NULL DEFAULT 0,
                        cell_y INT NOT NULL DEFAULT 0,
                        enabled TINYINT(1) NOT NULL DEFAULT 1,
                        definition_json LONGTEXT NOT NULL,
                        rev INT NOT NULL DEFAULT 1,
                        created_by VARCHAR(120) NULL DEFAULT NULL,
                        updated_by VARCHAR(120) NULL DEFAULT NULL,
                        deleted_at TIMESTAMP NULL DEFAULT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_viccs_npcs_cell (map_id, virtual_world, cell_x, cell_y),
                        INDEX idx_viccs_npcs_enabled (enabled, deleted_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_npc_dialogues (
                        dialogue_id VARCHAR(64) NOT NULL PRIMARY KEY,
                        label VARCHAR(160) NOT NULL,
                        definition_json LONGTEXT NOT NULL,
                        rev INT NOT NULL DEFAULT 1,
                        updated_by VARCHAR(120) NULL DEFAULT NULL,
                        deleted_at TIMESTAMP NULL DEFAULT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_dialogue_claims (
                        character_id INT NOT NULL,
                        dialogue_id VARCHAR(64) NOT NULL,
                        option_id VARCHAR(64) NOT NULL,
                        claim_count INT NOT NULL DEFAULT 1,
                        last_claimed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, dialogue_id, option_id),
                        INDEX idx_viccs_claims_dialogue (dialogue_id)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 2,
                name: 'add source_level_key and viccs_world_level_overrides for universal world prop editing',
                statements: [
                    `ALTER TABLE viccs_world_props
                        ADD COLUMN IF NOT EXISTS source_level_key VARCHAR(160) NULL DEFAULT NULL AFTER draw_distance`,
                    `CREATE TABLE IF NOT EXISTS viccs_world_level_overrides (
                        override_key VARCHAR(160) NOT NULL PRIMARY KEY,
                        action VARCHAR(24) NOT NULL DEFAULT 'hide',
                        prop_id VARCHAR(40) NULL DEFAULT NULL,
                        level_name VARCHAR(120) NULL DEFAULT NULL,
                        mesh_path VARCHAR(255) NULL DEFAULT NULL,
                        actor_name VARCHAR(160) NULL DEFAULT NULL,
                        pos_x DOUBLE NULL DEFAULT NULL,
                        pos_y DOUBLE NULL DEFAULT NULL,
                        pos_z DOUBLE NULL DEFAULT NULL,
                        updated_by VARCHAR(120) NULL DEFAULT NULL,
                        deleted_at TIMESTAMP NULL DEFAULT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_viccs_ov_deleted (deleted_at),
                        INDEX idx_viccs_ov_level (level_name)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 3,
                name: 'add viccs_npc_shops table for Studio NPC shop builder',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_npc_shops (
                        shop_id VARCHAR(64) NOT NULL PRIMARY KEY,
                        label VARCHAR(120) NOT NULL,
                        description VARCHAR(260) NULL DEFAULT NULL,
                        currency VARCHAR(32) NOT NULL DEFAULT 'galleons',
                        npc_id VARCHAR(64) NULL DEFAULT NULL,
                        enabled TINYINT(1) NOT NULL DEFAULT 1,
                        definition_json LONGTEXT NOT NULL,
                        rev INT NOT NULL DEFAULT 1,
                        created_by VARCHAR(120) NULL DEFAULT NULL,
                        updated_by VARCHAR(120) NULL DEFAULT NULL,
                        deleted_at TIMESTAMP NULL DEFAULT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_viccs_shops_npc (npc_id, deleted_at)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);

        ready = true;
        logger?.info?.('[viccs-builder] Tabelas viccs_world_props, viccs_world_level_overrides, viccs_world_npcs, viccs_npc_dialogues, viccs_dialogue_claims e viccs_npc_shops verificadas');
        return true;
    }

    function rowToProp(row) {
        return {
            propId: String(row.prop_id),
            catalogId: String(row.catalog_id || 'custom_mesh'),
            label: String(row.label || row.catalog_id || ''),
            model: String(row.model_path),
            position: {
                x: Number(row.pos_x),
                y: Number(row.pos_y),
                z: Number(row.pos_z),
            },
            rotation: {
                pitch: Number(row.rot_pitch || 0),
                yaw: Number(row.rot_yaw || 0),
                roll: Number(row.rot_roll || 0),
            },
            scale: {
                x: Number(row.scale_x || 1),
                y: Number(row.scale_y || 1),
                z: Number(row.scale_z || 1),
            },
            map: String(row.map_id || 'Overland'),
            areaId: row.area_id ? String(row.area_id) : null,
            virtualWorld: Number(row.virtual_world || 0),
            floorId: row.floor_id !== null && row.floor_id !== undefined ? Number(row.floor_id) : null,
            collision: row.collision !== 0 && row.collision !== false,
            locked: row.locked === 1 || row.locked === true,
            groupId: row.group_id ? String(row.group_id) : null,
            material: row.material_path ? String(row.material_path) : null,
            drawDistance: Number(row.draw_distance || 0),
            sourceLevelKey: row.source_level_key ? String(row.source_level_key) : null,
            rev: Number(row.rev || 1),
            createdBy: row.created_by ? String(row.created_by) : null,
            updatedBy: row.updated_by ? String(row.updated_by) : null,
        };
    }

    async function listProps() {
        if (!ready || !mysql?.query) return [];
        const rows = await mysql.query(
            'SELECT * FROM viccs_world_props WHERE deleted_at IS NULL ORDER BY created_at ASC',
        );
        return (Array.isArray(rows) ? rows : []).map(rowToProp);
    }

    async function insertProp(prop) {
        if (!ready || !mysql?.query) return true;
        const { cx, cy } = spatialIndex
            ? spatialIndex.getCellCoords(prop.position.x, prop.position.y)
            : { cx: 0, cy: 0 };

        await mysql.query(
            `INSERT INTO viccs_world_props (
                prop_id, catalog_id, label, model_path,
                pos_x, pos_y, pos_z,
                rot_pitch, rot_yaw, rot_roll,
                scale_x, scale_y, scale_z,
                map_id, area_id, virtual_world, floor_id,
                cell_x, cell_y, collision, locked, group_id,
                material_path, draw_distance, source_level_key, rev, created_by, updated_by, deleted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
            ON DUPLICATE KEY UPDATE
                catalog_id = VALUES(catalog_id),
                label = VALUES(label),
                model_path = VALUES(model_path),
                pos_x = VALUES(pos_x), pos_y = VALUES(pos_y), pos_z = VALUES(pos_z),
                rot_pitch = VALUES(rot_pitch), rot_yaw = VALUES(rot_yaw), rot_roll = VALUES(rot_roll),
                scale_x = VALUES(scale_x), scale_y = VALUES(scale_y), scale_z = VALUES(scale_z),
                map_id = VALUES(map_id), area_id = VALUES(area_id),
                virtual_world = VALUES(virtual_world), floor_id = VALUES(floor_id),
                cell_x = VALUES(cell_x), cell_y = VALUES(cell_y),
                collision = VALUES(collision), locked = VALUES(locked), group_id = VALUES(group_id),
                material_path = VALUES(material_path), draw_distance = VALUES(draw_distance),
                source_level_key = VALUES(source_level_key),
                rev = VALUES(rev), updated_by = VALUES(updated_by), deleted_at = NULL`,
            [
                prop.propId,
                prop.catalogId,
                prop.label || '',
                prop.model,
                prop.position.x,
                prop.position.y,
                prop.position.z,
                prop.rotation.pitch,
                prop.rotation.yaw,
                prop.rotation.roll,
                prop.scale.x,
                prop.scale.y,
                prop.scale.z,
                prop.map || 'Overland',
                prop.areaId || null,
                Number(prop.virtualWorld || 0),
                prop.floorId !== null && prop.floorId !== undefined ? Number(prop.floorId) : null,
                cx,
                cy,
                prop.collision ? 1 : 0,
                prop.locked ? 1 : 0,
                prop.groupId || null,
                prop.material || null,
                Number(prop.drawDistance || 0),
                prop.sourceLevelKey || null,
                Number(prop.rev || 1),
                prop.createdBy || null,
                prop.updatedBy || prop.createdBy || null,
            ],
        );
        return true;
    }

    async function updatePropWithRev(prop, expectedRev) {
        if (!ready || !mysql?.query) return { ok: true, rev: expectedRev + 1 };
        const { cx, cy } = spatialIndex
            ? spatialIndex.getCellCoords(prop.position.x, prop.position.y)
            : { cx: 0, cy: 0 };

        const result = await mysql.query(
            `UPDATE viccs_world_props
             SET pos_x = ?, pos_y = ?, pos_z = ?,
                 rot_pitch = ?, rot_yaw = ?, rot_roll = ?,
                 scale_x = ?, scale_y = ?, scale_z = ?,
                 map_id = ?, area_id = ?, virtual_world = ?, floor_id = ?,
                 cell_x = ?, cell_y = ?,
                 collision = ?, locked = ?, group_id = ?,
                 material_path = ?, draw_distance = ?,
                 rev = rev + 1, updated_by = ?
             WHERE prop_id = ? AND rev = ? AND deleted_at IS NULL`,
            [
                prop.position.x,
                prop.position.y,
                prop.position.z,
                prop.rotation.pitch,
                prop.rotation.yaw,
                prop.rotation.roll,
                prop.scale.x,
                prop.scale.y,
                prop.scale.z,
                prop.map || 'Overland',
                prop.areaId || null,
                Number(prop.virtualWorld || 0),
                prop.floorId !== null && prop.floorId !== undefined ? Number(prop.floorId) : null,
                cx,
                cy,
                prop.collision ? 1 : 0,
                prop.locked ? 1 : 0,
                prop.groupId || null,
                prop.material || null,
                Number(prop.drawDistance || 0),
                prop.updatedBy || null,
                prop.propId,
                Number(expectedRev),
            ],
        );
        const affected = Number(result?.affectedRows ?? result?.changedRows ?? 1);
        if (affected <= 0) {
            return { ok: false, conflict: true };
        }
        return { ok: true, rev: Number(expectedRev) + 1 };
    }

    async function softDeleteProp(propId, actorName = null) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            'UPDATE viccs_world_props SET deleted_at = CURRENT_TIMESTAMP, updated_by = ? WHERE prop_id = ?',
            [actorName || null, String(propId)],
        );
        return true;
    }

    async function restoreProp(propId, actorName = null) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            'UPDATE viccs_world_props SET deleted_at = NULL, updated_by = ? WHERE prop_id = ?',
            [actorName || null, String(propId)],
        );
        return true;
    }

    async function listNpcs() {
        if (!ready || !mysql?.query) return [];
        const rows = await mysql.query(
            'SELECT * FROM viccs_world_npcs WHERE deleted_at IS NULL ORDER BY created_at ASC',
        );
        const out = [];
        for (const row of (Array.isArray(rows) ? rows : [])) {
            const parsed = safeParseJson(row.definition_json);
            if (!parsed) continue;
            parsed.rev = Number(row.rev || parsed.rev || 1);
            out.push(parsed);
        }
        return out;
    }

    async function upsertNpc(npc) {
        if (!ready || !mysql?.query) return true;
        const { cx, cy } = spatialIndex
            ? spatialIndex.getCellCoords(npc.position.x, npc.position.y)
            : { cx: 0, cy: 0 };

        await mysql.query(
            `INSERT INTO viccs_world_npcs (
                npc_id, name, engine, model_id,
                pos_x, pos_y, pos_z, yaw,
                map_id, area_id, virtual_world, cell_x, cell_y,
                enabled, definition_json, rev, created_by, updated_by, deleted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
            ON DUPLICATE KEY UPDATE
                name = VALUES(name),
                engine = VALUES(engine),
                model_id = VALUES(model_id),
                pos_x = VALUES(pos_x), pos_y = VALUES(pos_y), pos_z = VALUES(pos_z),
                yaw = VALUES(yaw),
                map_id = VALUES(map_id), area_id = VALUES(area_id),
                virtual_world = VALUES(virtual_world), cell_x = VALUES(cell_x), cell_y = VALUES(cell_y),
                enabled = VALUES(enabled),
                definition_json = VALUES(definition_json),
                rev = rev + 1,
                updated_by = VALUES(updated_by),
                deleted_at = NULL`,
            [
                npc.npcId,
                npc.name,
                npc.engine,
                npc.modelId,
                npc.position.x,
                npc.position.y,
                npc.position.z,
                npc.yaw,
                npc.map || 'Overland',
                npc.areaId || null,
                Number(npc.virtualWorld || 0),
                cx,
                cy,
                npc.enabled ? 1 : 0,
                JSON.stringify(npc),
                Number(npc.rev || 1),
                npc.createdBy || null,
                npc.updatedBy || npc.createdBy || null,
            ],
        );
        return true;
    }

    async function softDeleteNpc(npcId, actorName = null) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            'UPDATE viccs_world_npcs SET deleted_at = CURRENT_TIMESTAMP, updated_by = ? WHERE npc_id = ?',
            [actorName || null, String(npcId)],
        );
        return true;
    }

    async function listDialogues() {
        if (!ready || !mysql?.query) return [];
        const rows = await mysql.query(
            'SELECT * FROM viccs_npc_dialogues WHERE deleted_at IS NULL ORDER BY dialogue_id ASC',
        );
        const out = [];
        for (const row of (Array.isArray(rows) ? rows : [])) {
            const parsed = safeParseJson(row.definition_json);
            if (!parsed) continue;
            parsed.rev = Number(row.rev || parsed.rev || 1);
            out.push(parsed);
        }
        return out;
    }

    async function upsertDialogue(dialogue) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            `INSERT INTO viccs_npc_dialogues (
                dialogue_id, label, definition_json, rev, updated_by, deleted_at
            ) VALUES (?, ?, ?, ?, ?, NULL)
            ON DUPLICATE KEY UPDATE
                label = VALUES(label),
                definition_json = VALUES(definition_json),
                rev = rev + 1,
                updated_by = VALUES(updated_by),
                deleted_at = NULL`,
            [
                dialogue.dialogueId,
                dialogue.label,
                JSON.stringify(dialogue),
                Number(dialogue.rev || 1),
                dialogue.updatedBy || null,
            ],
        );
        return true;
    }

    async function softDeleteDialogue(dialogueId, actorName = null) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            'UPDATE viccs_npc_dialogues SET deleted_at = CURRENT_TIMESTAMP, updated_by = ? WHERE dialogue_id = ?',
            [actorName || null, String(dialogueId)],
        );
        return true;
    }

    async function getClaim(characterId, dialogueId, optionId) {
        if (!ready || !mysql?.query) return null;
        const rows = await mysql.query(
            'SELECT claim_count, UNIX_TIMESTAMP(last_claimed_at) * 1000 AS last_claimed_ms FROM viccs_dialogue_claims WHERE character_id = ? AND dialogue_id = ? AND option_id = ? LIMIT 1',
            [Number(characterId), String(dialogueId), String(optionId)],
        );
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row) return null;
        return {
            claimCount: Number(row.claim_count || 0),
            lastClaimedMs: Number(row.last_claimed_ms || 0),
        };
    }

    async function recordClaim(characterId, dialogueId, optionId) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            `INSERT INTO viccs_dialogue_claims (character_id, dialogue_id, option_id, claim_count, last_claimed_at)
             VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE
                claim_count = claim_count + 1,
                last_claimed_at = CURRENT_TIMESTAMP`,
            [Number(characterId), String(dialogueId), String(optionId)],
        );
        return true;
    }

    function exportSnapshotAtomic(filePath, snapshot) {
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const tmp = `${filePath}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
        fs.renameSync(tmp, filePath);
        return filePath;
    }

    async function listLevelOverrides() {
        if (!ready || !mysql?.query) return [];
        const rows = await mysql.query(
            'SELECT * FROM viccs_world_level_overrides WHERE deleted_at IS NULL ORDER BY created_at ASC',
        );
        return (Array.isArray(rows) ? rows : []).map((r) => ({
            overrideKey: String(r.override_key),
            action: String(r.action || 'hide'),
            propId: r.prop_id ? String(r.prop_id) : null,
            levelName: r.level_name ? String(r.level_name) : null,
            meshPath: r.mesh_path ? String(r.mesh_path) : null,
            actorName: r.actor_name ? String(r.actor_name) : null,
            position: Number.isFinite(Number(r.pos_x)) ? { x: Number(r.pos_x), y: Number(r.pos_y || 0), z: Number(r.pos_z || 0) } : null,
            updatedBy: r.updated_by ? String(r.updated_by) : null,
        }));
    }

    async function upsertLevelOverride(ov) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            `INSERT INTO viccs_world_level_overrides (
                override_key, action, prop_id, level_name, mesh_path, actor_name, pos_x, pos_y, pos_z, updated_by, deleted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
            ON DUPLICATE KEY UPDATE
                action = VALUES(action),
                prop_id = VALUES(prop_id),
                level_name = VALUES(level_name),
                mesh_path = VALUES(mesh_path),
                actor_name = VALUES(actor_name),
                pos_x = VALUES(pos_x),
                pos_y = VALUES(pos_y),
                pos_z = VALUES(pos_z),
                updated_by = VALUES(updated_by),
                deleted_at = NULL`,
            [
                String(ov.overrideKey),
                String(ov.action || 'hide'),
                ov.propId || null,
                ov.levelName || null,
                ov.meshPath || null,
                ov.actorName || null,
                ov.position ? Number(ov.position.x) : null,
                ov.position ? Number(ov.position.y) : null,
                ov.position ? Number(ov.position.z) : null,
                ov.updatedBy || null,
            ],
        );
        return true;
    }

    async function softDeleteLevelOverride(overrideKey, actorName = null) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            'UPDATE viccs_world_level_overrides SET deleted_at = CURRENT_TIMESTAMP, updated_by = ? WHERE override_key = ?',
            [actorName || null, String(overrideKey)],
        );
        return true;
    }

    async function restoreLevelOverride(overrideKey, actorName = null) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            'UPDATE viccs_world_level_overrides SET deleted_at = NULL, updated_by = ? WHERE override_key = ?',
            [actorName || null, String(overrideKey)],
        );
        return true;
    }

    async function listShops() {
        if (!ready || !mysql?.query) return [];
        const rows = await mysql.query(
            'SELECT * FROM viccs_npc_shops WHERE deleted_at IS NULL ORDER BY created_at ASC',
        );
        const out = [];
        for (const row of (Array.isArray(rows) ? rows : [])) {
            const parsed = safeParseJson(row.definition_json);
            if (!parsed) continue;
            parsed.rev = Number(row.rev || parsed.rev || 1);
            out.push(parsed);
        }
        return out;
    }

    async function upsertShop(shop) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            `INSERT INTO viccs_npc_shops (
                shop_id, label, description, currency, npc_id, enabled, definition_json, rev, created_by, updated_by, deleted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
            ON DUPLICATE KEY UPDATE
                label = VALUES(label),
                description = VALUES(description),
                currency = VALUES(currency),
                npc_id = VALUES(npc_id),
                enabled = VALUES(enabled),
                definition_json = VALUES(definition_json),
                rev = rev + 1,
                updated_by = VALUES(updated_by),
                deleted_at = NULL`,
            [
                shop.shopId,
                shop.label,
                shop.description || null,
                shop.currency || 'galleons',
                shop.npcId || null,
                shop.enabled ? 1 : 0,
                JSON.stringify(shop),
                Number(shop.rev || 1),
                shop.createdBy || null,
                shop.updatedBy || shop.createdBy || null,
            ],
        );
        return true;
    }

    async function softDeleteShop(shopId, actorName = null) {
        if (!ready || !mysql?.query) return true;
        await mysql.query(
            'UPDATE viccs_npc_shops SET deleted_at = CURRENT_TIMESTAMP, updated_by = ? WHERE shop_id = ?',
            [actorName || null, String(shopId)],
        );
        return true;
    }

    return {
        isReady: () => ready,
        init,
        listProps,
        insertProp,
        updatePropWithRev,
        softDeleteProp,
        restoreProp,
        listLevelOverrides,
        upsertLevelOverride,
        softDeleteLevelOverride,
        restoreLevelOverride,
        listNpcs,
        upsertNpc,
        softDeleteNpc,
        listDialogues,
        upsertDialogue,
        softDeleteDialogue,
        listShops,
        upsertShop,
        softDeleteShop,
        getClaim,
        recordClaim,
        exportSnapshotAtomic,
    };
}

module.exports = {
    createDatabase,
};

