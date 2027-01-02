// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Persistence (MySQL + Memory)
// Arquivo: server/database.js
// Tabelas: viccs_houses, viccs_house_members, viccs_house_layouts,
//          viccs_house_inventory, viccs_house_storage_items,
//          viccs_house_ops, viccs_house_seasons
// ═══════════════════════════════════════════════════════════════

'use strict';

const HOUSES_SQL = `CREATE TABLE IF NOT EXISTS viccs_houses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_character_id BIGINT NOT NULL UNIQUE,
    owner_house VARCHAR(32) NOT NULL DEFAULT '',
    tier_id VARCHAR(32) NOT NULL DEFAULT 'entry',
    mode VARCHAR(16) NOT NULL DEFAULT 'rent',
    rent_expires_at DATETIME NULL,
    title VARCHAR(96) NOT NULL DEFAULT 'Minha Moradia',
    locked TINYINT(1) NOT NULL DEFAULT 0,
    score_total INT NOT NULL DEFAULT 0,
    score_breakdown_json LONGTEXT NULL,
    season_key VARCHAR(32) NOT NULL DEFAULT 'S1',
    village_id VARCHAR(64) NULL,
    lot_id VARCHAR(64) NULL,
    door_x DOUBLE NULL,
    door_y DOUBLE NULL,
    door_z DOUBLE NULL,
    door_yaw DOUBLE NULL,
    door_area_id VARCHAR(80) NULL,
    door_region_id VARCHAR(128) NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    KEY idx_houses_owner_house (owner_house),
    KEY idx_houses_season (season_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const HOUSE_EXTRA_COLUMNS_SQL = Object.freeze([
    'ALTER TABLE viccs_houses ADD COLUMN village_id VARCHAR(64) NULL',
    'ALTER TABLE viccs_houses ADD COLUMN lot_id VARCHAR(64) NULL',
    'ALTER TABLE viccs_houses ADD COLUMN door_x DOUBLE NULL',
    'ALTER TABLE viccs_houses ADD COLUMN door_y DOUBLE NULL',
    'ALTER TABLE viccs_houses ADD COLUMN door_z DOUBLE NULL',
    'ALTER TABLE viccs_houses ADD COLUMN door_yaw DOUBLE NULL',
    'ALTER TABLE viccs_houses ADD COLUMN door_area_id VARCHAR(80) NULL',
    'ALTER TABLE viccs_houses ADD COLUMN door_region_id VARCHAR(128) NULL',
]);

const HOUSE_MEMBERS_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_members (
    house_id BIGINT NOT NULL,
    character_id BIGINT NOT NULL,
    character_name VARCHAR(128) NOT NULL DEFAULT '',
    role VARCHAR(16) NOT NULL DEFAULT 'visitor',
    can_enter TINYINT(1) NOT NULL DEFAULT 1,
    can_decorate TINYINT(1) NOT NULL DEFAULT 0,
    can_use_chest TINYINT(1) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (house_id, character_id),
    KEY idx_house_members_char (character_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const HOUSE_LAYOUTS_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_layouts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    house_id BIGINT NOT NULL,
    instance_uid VARCHAR(64) NOT NULL UNIQUE,
    prop_id VARCHAR(96) NOT NULL,
    pos_x DOUBLE NOT NULL DEFAULT 0,
    pos_y DOUBLE NOT NULL DEFAULT 0,
    pos_z DOUBLE NOT NULL DEFAULT 0,
    rot_pitch DOUBLE NOT NULL DEFAULT 0,
    rot_yaw DOUBLE NOT NULL DEFAULT 0,
    rot_roll DOUBLE NOT NULL DEFAULT 0,
    scale DOUBLE NOT NULL DEFAULT 1,
    placed_by_char_id BIGINT NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL,
    KEY idx_house_layouts_house (house_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const HOUSE_INVENTORY_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_inventory (
    house_id BIGINT NOT NULL,
    item_id VARCHAR(191) NOT NULL,
    quantity INT NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (house_id, item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const HOUSE_STORAGE_ITEMS_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_storage_items (
    house_id BIGINT NOT NULL,
    item_key VARCHAR(191) NOT NULL,
    source VARCHAR(16) NOT NULL DEFAULT 'custom',
    item_id VARCHAR(191) NOT NULL,
    variation VARCHAR(128) NOT NULL DEFAULT '',
    quantity INT NOT NULL DEFAULT 1,
    metadata_json LONGTEXT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (house_id, item_key),
    KEY idx_house_storage_house (house_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const HOUSE_OPS_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_ops (
    idempotency_key VARCHAR(128) NOT NULL PRIMARY KEY,
    character_id BIGINT NOT NULL,
    house_id BIGINT NOT NULL DEFAULT 0,
    op_type VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL,
    payload_json LONGTEXT NULL,
    error_code VARCHAR(64) NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    KEY idx_house_ops_char_status (character_id, status),
    KEY idx_house_ops_house (house_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const HOUSE_SEASONS_SQL = `CREATE TABLE IF NOT EXISTS viccs_house_seasons (
    season_key VARCHAR(32) NOT NULL PRIMARY KEY,
    started_at DATETIME NOT NULL,
    ends_at DATETIME NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    winner_house VARCHAR(32) NULL,
    summary_json LONGTEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const ALL_TABLE_SQL = Object.freeze([
    HOUSES_SQL,
    HOUSE_MEMBERS_SQL,
    HOUSE_LAYOUTS_SQL,
    HOUSE_INVENTORY_SQL,
    HOUSE_STORAGE_ITEMS_SQL,
    HOUSE_OPS_SQL,
    HOUSE_SEASONS_SQL,
]);

function toPositiveId(value) {
    const n = Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function toNonNegInt(value, fallback = 0) {
    const n = Math.floor(Number(value));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function toFiniteNumber(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function toNullableFiniteNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function toNullableText(value, maxLen = 128) {
    if (value === null || value === undefined) return null;
    const clean = String(value).trim().slice(0, maxLen);
    return clean || null;
}

function toSqlDateTime(value = Date.now()) {
    if (value === null || value === undefined || value === '') return null;
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 19).replace('T', ' ');
}

function nowSqlDateTime() {
    return toSqlDateTime(Date.now());
}

function safeJsonParse(raw, fallback = {}) {
    if (!raw) return fallback;
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(String(raw));
        return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

function safeJsonStringify(obj) {
    try {
        return JSON.stringify(obj && typeof obj === 'object' ? obj : {});
    } catch (_) {
        return '{}';
    }
}

function rowsOf(res) {
    if (!res) return [];
    if (Array.isArray(res)) {
        if (res.length === 2 && Array.isArray(res[0]) && !Array.isArray(res[1])) return res[0];
        return res;
    }
    if (Array.isArray(res.rows)) return res.rows;
    return [];
}

function affectedRowsOf(res) {
    if (!res) return 0;
    if (typeof res.affectedRows === 'number') return res.affectedRows;
    if (Array.isArray(res) && res[0] && typeof res[0].affectedRows === 'number') return res[0].affectedRows;
    return 0;
}

function insertIdOf(res) {
    if (!res) return 0;
    if (typeof res.insertId === 'number' || typeof res.insertId === 'bigint') return Number(res.insertId);
    if (Array.isArray(res) && res[0] && res[0].insertId != null) return Number(res[0].insertId);
    return 0;
}

function normalizeText(value, maxLen = 191) {
    return String(value ?? '').trim().slice(0, maxLen);
}

function normalizeRole(role) {
    const clean = normalizeText(role, 16).toLowerCase();
    return clean === 'decorator' ? 'decorator' : 'visitor';
}

function normalizeMode(mode) {
    const clean = normalizeText(mode, 16).toLowerCase();
    return clean === 'buy' ? 'buy' : 'rent';
}

function normalizeHogwartsHouse(house) {
    const clean = normalizeText(house, 32).toLowerCase();
    if (clean === 'gryffindor' || clean === 'hufflepuff' || clean === 'ravenclaw' || clean === 'slytherin') {
        return clean;
    }
    return clean;
}

function mapHouseRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        id: toPositiveId(row.id),
        ownerCharacterId: toPositiveId(row.owner_character_id),
        ownerHouse: normalizeHogwartsHouse(row.owner_house),
        tierId: normalizeText(row.tier_id || 'entry', 32) || 'entry',
        mode: normalizeMode(row.mode),
        rentExpiresAt: row.rent_expires_at ? String(row.rent_expires_at) : null,
        title: normalizeText(row.title || 'Minha Moradia', 96) || 'Minha Moradia',
        locked: Boolean(Number(row.locked)),
        scoreTotal: toNonNegInt(row.score_total, 0),
        scoreBreakdown: safeJsonParse(row.score_breakdown_json, {}),
        seasonKey: normalizeText(row.season_key || 'S1', 32) || 'S1',
        villageId: toNullableText(row.village_id, 64),
        lotId: toNullableText(row.lot_id, 64),
        doorX: toNullableFiniteNumber(row.door_x),
        doorY: toNullableFiniteNumber(row.door_y),
        doorZ: toNullableFiniteNumber(row.door_z),
        doorYaw: toNullableFiniteNumber(row.door_yaw),
        doorAreaId: toNullableText(row.door_area_id, 80),
        doorRegionId: toNullableText(row.door_region_id, 128),
        createdAt: row.created_at ? String(row.created_at) : null,
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapMemberRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        houseId: toPositiveId(row.house_id),
        characterId: toPositiveId(row.character_id),
        characterName: normalizeText(row.character_name, 128),
        role: normalizeRole(row.role),
        canEnter: Boolean(Number(row.can_enter)),
        canDecorate: Boolean(Number(row.can_decorate)),
        canUseChest: Boolean(Number(row.can_use_chest)),
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapLayoutRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        id: toPositiveId(row.id),
        houseId: toPositiveId(row.house_id),
        instanceUid: normalizeText(row.instance_uid, 64),
        propId: normalizeText(row.prop_id, 96),
        posX: toFiniteNumber(row.pos_x, 0),
        posY: toFiniteNumber(row.pos_y, 0),
        posZ: toFiniteNumber(row.pos_z, 0),
        rotPitch: toFiniteNumber(row.rot_pitch, 0),
        rotYaw: toFiniteNumber(row.rot_yaw, 0),
        rotRoll: toFiniteNumber(row.rot_roll, 0),
        scale: toFiniteNumber(row.scale, 1) || 1,
        placedByCharId: toNonNegInt(row.placed_by_char_id, 0),
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapInventoryRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        houseId: toPositiveId(row.house_id),
        itemId: normalizeText(row.item_id, 191),
        quantity: toNonNegInt(row.quantity, 0),
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapStorageRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        houseId: toPositiveId(row.house_id),
        itemKey: normalizeText(row.item_key, 191),
        source: normalizeText(row.source || 'custom', 16) || 'custom',
        itemId: normalizeText(row.item_id, 191),
        variation: normalizeText(row.variation, 128),
        quantity: toNonNegInt(row.quantity, 0),
        metadata: safeJsonParse(row.metadata_json, {}),
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapOpRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        idempotencyKey: normalizeText(row.idempotency_key, 128),
        characterId: toPositiveId(row.character_id),
        houseId: toNonNegInt(row.house_id, 0),
        opType: normalizeText(row.op_type, 32),
        status: normalizeText(row.status, 24),
        payload: safeJsonParse(row.payload_json, {}),
        errorCode: row.error_code ? normalizeText(row.error_code, 64) : null,
        createdAt: row.created_at ? String(row.created_at) : null,
        updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
}

function mapSeasonRow(row) {
    if (!row || typeof row !== 'object') return null;
    return {
        seasonKey: normalizeText(row.season_key, 32),
        startedAt: row.started_at ? String(row.started_at) : null,
        endsAt: row.ends_at ? String(row.ends_at) : null,
        status: normalizeText(row.status || 'active', 16) || 'active',
        winnerHouse: row.winner_house ? normalizeHogwartsHouse(row.winner_house) : null,
        summary: safeJsonParse(row.summary_json, {}),
    };
}

function unpackInventoryArgs(houseIdOrOpts, itemId, quantity) {
    if (houseIdOrOpts && typeof houseIdOrOpts === 'object') {
        return {
            houseId: toPositiveId(houseIdOrOpts.houseId),
            itemId: normalizeText(houseIdOrOpts.itemId, 191),
            quantity: Math.max(1, Math.trunc(Number(houseIdOrOpts.quantity) || 1)),
        };
    }
    return {
        houseId: toPositiveId(houseIdOrOpts),
        itemId: normalizeText(itemId, 191),
        quantity: Math.max(1, Math.trunc(Number(quantity) || 1)),
    };
}

function unpackStorageDebitArgs(houseIdOrOpts, itemKey, quantity) {
    if (houseIdOrOpts && typeof houseIdOrOpts === 'object') {
        return {
            houseId: toPositiveId(houseIdOrOpts.houseId),
            itemKey: normalizeText(houseIdOrOpts.itemKey, 191),
            quantity: Math.max(1, Math.trunc(Number(houseIdOrOpts.quantity) || 1)),
        };
    }
    return {
        houseId: toPositiveId(houseIdOrOpts),
        itemKey: normalizeText(itemKey, 191),
        quantity: Math.max(1, Math.trunc(Number(quantity) || 1)),
    };
}

function createMysqlHousingRepository({ mysql = null, logger = null } = {}) {
    let ready = false;
    let initPromise = null;

    function canQuery() {
        return Boolean(mysql && typeof mysql.query === 'function');
    }

    async function init() {
        if (initPromise) return initPromise;
        initPromise = (async () => {
            if (!canQuery()) {
                ready = false;
                return false;
            }
            try {
                for (const ddl of ALL_TABLE_SQL) {
                    await mysql.query(ddl);
                }
                for (const alterSql of HOUSE_EXTRA_COLUMNS_SQL) {
                    try {
                        await mysql.query(alterSql);
                    } catch (_) {
                        // Coluna já existe em bases migradas — ignora de forma não-destrutiva.
                    }
                }
                ready = true;
                return true;
            } catch (error) {
                ready = false;
                logger?.warn?.(`[viccs-housing][db] Falha ao inicializar tabelas MySQL: ${error instanceof Error ? error.message : String(error)}`);
                return false;
            }
        })();
        return initPromise;
    }

    async function getHouseById(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT id, owner_character_id, owner_house, tier_id, mode, rent_expires_at,
                    title, locked, score_total, score_breakdown_json, season_key,
                    village_id, lot_id, door_x, door_y, door_z, door_yaw, door_area_id, door_region_id,
                    created_at, updated_at
             FROM viccs_houses WHERE id = ? LIMIT 1`,
            [hid],
        ));
        return rows.length ? mapHouseRow(rows[0]) : null;
    }

    async function getHouseByOwner(ownerCharacterId) {
        const cid = toPositiveId(ownerCharacterId);
        if (!cid || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT id, owner_character_id, owner_house, tier_id, mode, rent_expires_at,
                    title, locked, score_total, score_breakdown_json, season_key,
                    village_id, lot_id, door_x, door_y, door_z, door_yaw, door_area_id, door_region_id,
                    created_at, updated_at
             FROM viccs_houses WHERE owner_character_id = ? LIMIT 1`,
            [cid],
        ));
        return rows.length ? mapHouseRow(rows[0]) : null;
    }

    async function createHouse({
        ownerCharacterId,
        ownerHouse = '',
        tierId = 'entry',
        mode = 'rent',
        rentExpiresAt = null,
        title = 'Minha Moradia',
        locked = false,
        scoreTotal = 0,
        scoreBreakdown = {},
        seasonKey = 'S1',
        villageId = null,
        lotId = null,
        doorX = null,
        doorY = null,
        doorZ = null,
        doorYaw = null,
        doorAreaId = null,
        doorRegionId = null,
    }) {
        const cid = toPositiveId(ownerCharacterId);
        if (!cid) throw new Error('ownerCharacterId inválido para criar moradia.');
        const now = nowSqlDateTime();
        const res = await mysql.query(
            `INSERT INTO viccs_houses
                (owner_character_id, owner_house, tier_id, mode, rent_expires_at, title, locked,
                 score_total, score_breakdown_json, season_key,
                 village_id, lot_id, door_x, door_y, door_z, door_yaw, door_area_id, door_region_id,
                 created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                cid,
                normalizeHogwartsHouse(ownerHouse),
                normalizeText(tierId || 'entry', 32) || 'entry',
                normalizeMode(mode),
                toSqlDateTime(rentExpiresAt),
                normalizeText(title || 'Minha Moradia', 96) || 'Minha Moradia',
                locked ? 1 : 0,
                toNonNegInt(scoreTotal, 0),
                safeJsonStringify(scoreBreakdown),
                normalizeText(seasonKey || 'S1', 32) || 'S1',
                toNullableText(villageId, 64),
                toNullableText(lotId, 64),
                toNullableFiniteNumber(doorX),
                toNullableFiniteNumber(doorY),
                toNullableFiniteNumber(doorZ),
                toNullableFiniteNumber(doorYaw),
                toNullableText(doorAreaId, 80),
                toNullableText(doorRegionId, 128),
                now,
                now,
            ],
        );
        const insertedId = insertIdOf(res);
        if (insertedId > 0) return getHouseById(insertedId);
        return getHouseByOwner(cid);
    }

    async function updateHouse(houseId, patch = {}) {
        const hid = toPositiveId(houseId);
        if (!hid || !canQuery()) return null;
        const fields = ['updated_at = ?'];
        const params = [nowSqlDateTime()];
        if (patch.ownerHouse !== undefined) {
            fields.push('owner_house = ?');
            params.push(normalizeHogwartsHouse(patch.ownerHouse));
        }
        if (patch.tierId !== undefined) {
            fields.push('tier_id = ?');
            params.push(normalizeText(patch.tierId || 'entry', 32) || 'entry');
        }
        if (patch.mode !== undefined) {
            fields.push('mode = ?');
            params.push(normalizeMode(patch.mode));
        }
        if (patch.rentExpiresAt !== undefined) {
            fields.push('rent_expires_at = ?');
            params.push(toSqlDateTime(patch.rentExpiresAt));
        }
        if (patch.title !== undefined) {
            fields.push('title = ?');
            params.push(normalizeText(patch.title || 'Minha Moradia', 96) || 'Minha Moradia');
        }
        if (patch.locked !== undefined) {
            fields.push('locked = ?');
            params.push(patch.locked ? 1 : 0);
        }
        if (patch.scoreTotal !== undefined) {
            fields.push('score_total = ?');
            params.push(toNonNegInt(patch.scoreTotal, 0));
        }
        if (patch.scoreBreakdown !== undefined) {
            fields.push('score_breakdown_json = ?');
            params.push(safeJsonStringify(patch.scoreBreakdown));
        }
        if (patch.seasonKey !== undefined) {
            fields.push('season_key = ?');
            params.push(normalizeText(patch.seasonKey || 'S1', 32) || 'S1');
        }
        if (patch.villageId !== undefined) {
            fields.push('village_id = ?');
            params.push(toNullableText(patch.villageId, 64));
        }
        if (patch.lotId !== undefined) {
            fields.push('lot_id = ?');
            params.push(toNullableText(patch.lotId, 64));
        }
        if (patch.doorX !== undefined) {
            fields.push('door_x = ?');
            params.push(toNullableFiniteNumber(patch.doorX));
        }
        if (patch.doorY !== undefined) {
            fields.push('door_y = ?');
            params.push(toNullableFiniteNumber(patch.doorY));
        }
        if (patch.doorZ !== undefined) {
            fields.push('door_z = ?');
            params.push(toNullableFiniteNumber(patch.doorZ));
        }
        if (patch.doorYaw !== undefined) {
            fields.push('door_yaw = ?');
            params.push(toNullableFiniteNumber(patch.doorYaw));
        }
        if (patch.doorAreaId !== undefined) {
            fields.push('door_area_id = ?');
            params.push(toNullableText(patch.doorAreaId, 80));
        }
        if (patch.doorRegionId !== undefined) {
            fields.push('door_region_id = ?');
            params.push(toNullableText(patch.doorRegionId, 128));
        }
        params.push(hid);
        await mysql.query(`UPDATE viccs_houses SET ${fields.join(', ')} WHERE id = ?`, params);
        return getHouseById(hid);
    }

    async function listAllHouses() {
        if (!canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT id, owner_character_id, owner_house, tier_id, mode, rent_expires_at,
                    title, locked, score_total, score_breakdown_json, season_key,
                    village_id, lot_id, door_x, door_y, door_z, door_yaw, door_area_id, door_region_id,
                    created_at, updated_at
             FROM viccs_houses ORDER BY score_total DESC, id ASC`,
        ));
        return rows.map(mapHouseRow).filter(Boolean);
    }

    async function listHousesByMember(characterId) {
        const cid = toPositiveId(characterId);
        if (!cid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT h.id, h.owner_character_id, h.owner_house, h.tier_id, h.mode, h.rent_expires_at,
                    h.title, h.locked, h.score_total, h.score_breakdown_json, h.season_key,
                    h.village_id, h.lot_id, h.door_x, h.door_y, h.door_z, h.door_yaw, h.door_area_id, h.door_region_id,
                    h.created_at, h.updated_at
             FROM viccs_house_members m
             INNER JOIN viccs_houses h ON h.id = m.house_id
             WHERE m.character_id = ?
             ORDER BY h.id ASC`,
            [cid],
        ));
        return rows.map(mapHouseRow).filter(Boolean);
    }

    async function listMembers(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT house_id, character_id, character_name, role, can_enter, can_decorate, can_use_chest, updated_at
             FROM viccs_house_members WHERE house_id = ? ORDER BY role ASC, character_name ASC`,
            [hid],
        ));
        return rows.map(mapMemberRow).filter(Boolean);
    }

    async function getMember(houseId, characterId) {
        const hid = toPositiveId(houseId);
        const cid = toPositiveId(characterId);
        if (!hid || !cid || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT house_id, character_id, character_name, role, can_enter, can_decorate, can_use_chest, updated_at
             FROM viccs_house_members WHERE house_id = ? AND character_id = ? LIMIT 1`,
            [hid, cid],
        ));
        return rows.length ? mapMemberRow(rows[0]) : null;
    }

    async function upsertMember({
        houseId,
        characterId,
        characterName = '',
        role = 'visitor',
        canEnter = true,
        canDecorate = false,
        canUseChest = false,
    }) {
        const hid = toPositiveId(houseId);
        const cid = toPositiveId(characterId);
        if (!hid || !cid) throw new Error('houseId e characterId são obrigatórios em upsertMember.');
        const now = nowSqlDateTime();
        await mysql.query(
            `INSERT INTO viccs_house_members
                (house_id, character_id, character_name, role, can_enter, can_decorate, can_use_chest, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                character_name = VALUES(character_name),
                role = VALUES(role),
                can_enter = VALUES(can_enter),
                can_decorate = VALUES(can_decorate),
                can_use_chest = VALUES(can_use_chest),
                updated_at = VALUES(updated_at)`,
            [
                hid,
                cid,
                normalizeText(characterName, 128),
                normalizeRole(role),
                canEnter ? 1 : 0,
                canDecorate ? 1 : 0,
                canUseChest ? 1 : 0,
                now,
            ],
        );
        return getMember(hid, cid);
    }

    async function removeMember(houseId, characterId) {
        const hid = toPositiveId(houseId);
        const cid = toPositiveId(characterId);
        if (!hid || !cid || !canQuery()) return false;
        const res = await mysql.query(
            'DELETE FROM viccs_house_members WHERE house_id = ? AND character_id = ?',
            [hid, cid],
        );
        return affectedRowsOf(res) > 0;
    }

    async function listLayoutItems(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT id, house_id, instance_uid, prop_id, pos_x, pos_y, pos_z,
                    rot_pitch, rot_yaw, rot_roll, scale, placed_by_char_id, updated_at
             FROM viccs_house_layouts WHERE house_id = ? ORDER BY id ASC`,
            [hid],
        ));
        return rows.map(mapLayoutRow).filter(Boolean);
    }

    async function getLayoutItemByUid(houseId, instanceUid) {
        const hid = toPositiveId(houseId);
        const uid = normalizeText(instanceUid, 64);
        if (!hid || !uid || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT id, house_id, instance_uid, prop_id, pos_x, pos_y, pos_z,
                    rot_pitch, rot_yaw, rot_roll, scale, placed_by_char_id, updated_at
             FROM viccs_house_layouts WHERE house_id = ? AND instance_uid = ? LIMIT 1`,
            [hid, uid],
        ));
        return rows.length ? mapLayoutRow(rows[0]) : null;
    }

    async function upsertLayoutItem({
        houseId,
        instanceUid,
        propId,
        posX = 0,
        posY = 0,
        posZ = 0,
        rotPitch = 0,
        rotYaw = 0,
        rotRoll = 0,
        scale = 1,
        placedByCharId = 0,
    }) {
        const hid = toPositiveId(houseId);
        const uid = normalizeText(instanceUid, 64);
        const pid = normalizeText(propId, 96);
        if (!hid || !uid || !pid) throw new Error('houseId, instanceUid e propId são obrigatórios.');
        const now = nowSqlDateTime();
        await mysql.query(
            `INSERT INTO viccs_house_layouts
                (house_id, instance_uid, prop_id, pos_x, pos_y, pos_z,
                 rot_pitch, rot_yaw, rot_roll, scale, placed_by_char_id, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                prop_id = VALUES(prop_id),
                pos_x = VALUES(pos_x),
                pos_y = VALUES(pos_y),
                pos_z = VALUES(pos_z),
                rot_pitch = VALUES(rot_pitch),
                rot_yaw = VALUES(rot_yaw),
                rot_roll = VALUES(rot_roll),
                scale = VALUES(scale),
                placed_by_char_id = VALUES(placed_by_char_id),
                updated_at = VALUES(updated_at)`,
            [
                hid,
                uid,
                pid,
                toFiniteNumber(posX, 0),
                toFiniteNumber(posY, 0),
                toFiniteNumber(posZ, 0),
                toFiniteNumber(rotPitch, 0),
                toFiniteNumber(rotYaw, 0),
                toFiniteNumber(rotRoll, 0),
                toFiniteNumber(scale, 1) || 1,
                toNonNegInt(placedByCharId, 0),
                now,
            ],
        );
        return getLayoutItemByUid(hid, uid);
    }

    async function removeLayoutItem(houseId, instanceUid) {
        const hid = toPositiveId(houseId);
        const uid = normalizeText(instanceUid, 64);
        if (!hid || !uid || !canQuery()) return false;
        const res = await mysql.query(
            'DELETE FROM viccs_house_layouts WHERE house_id = ? AND instance_uid = ?',
            [hid, uid],
        );
        return affectedRowsOf(res) > 0;
    }

    async function getHouseInventoryItem(houseId, itemId) {
        const hid = toPositiveId(houseId);
        const iid = normalizeText(itemId, 191);
        if (!hid || !iid || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            'SELECT house_id, item_id, quantity, updated_at FROM viccs_house_inventory WHERE house_id = ? AND item_id = ? LIMIT 1',
            [hid, iid],
        ));
        return rows.length ? mapInventoryRow(rows[0]) : null;
    }

    async function addHouseInventoryItem(houseIdOrOpts, itemId, quantity = 1) {
        const args = unpackInventoryArgs(houseIdOrOpts, itemId, quantity);
        if (!args.houseId || !args.itemId) throw new Error('Parâmetros inválidos para addHouseInventoryItem.');
        const now = nowSqlDateTime();
        await mysql.query(
            `INSERT INTO viccs_house_inventory (house_id, item_id, quantity, updated_at)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                quantity = quantity + VALUES(quantity),
                updated_at = VALUES(updated_at)`,
            [args.houseId, args.itemId, args.quantity, now],
        );
        return getHouseInventoryItem(args.houseId, args.itemId);
    }

    async function removeHouseInventoryItem(houseIdOrOpts, itemId, quantity = 1) {
        const args = unpackInventoryArgs(houseIdOrOpts, itemId, quantity);
        if (!args.houseId || !args.itemId || !canQuery()) {
            return { ok: false, removedAll: false, remaining: 0, item: null };
        }
        const before = await getHouseInventoryItem(args.houseId, args.itemId);
        if (!before || before.quantity < args.quantity) {
            return { ok: false, removedAll: false, remaining: before?.quantity || 0, item: before || null };
        }
        const now = nowSqlDateTime();
        const res = await mysql.query(
            `UPDATE viccs_house_inventory
             SET quantity = quantity - ?, updated_at = ?
             WHERE house_id = ? AND item_id = ? AND quantity >= ?`,
            [args.quantity, now, args.houseId, args.itemId, args.quantity],
        );
        if (affectedRowsOf(res) === 0) {
            const current = await getHouseInventoryItem(args.houseId, args.itemId);
            return { ok: false, removedAll: false, remaining: current?.quantity || 0, item: current || null };
        }
        await mysql.query(
            'DELETE FROM viccs_house_inventory WHERE house_id = ? AND item_id = ? AND quantity <= 0',
            [args.houseId, args.itemId],
        );
        const after = await getHouseInventoryItem(args.houseId, args.itemId);
        return { ok: true, removedAll: !after, remaining: after ? after.quantity : 0, item: after || before };
    }

    async function listHouseInventory(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            'SELECT house_id, item_id, quantity, updated_at FROM viccs_house_inventory WHERE house_id = ? ORDER BY item_id ASC',
            [hid],
        ));
        return rows.map(mapInventoryRow).filter(Boolean);
    }

    async function getStorageItem(houseId, itemKey) {
        const hid = toPositiveId(houseId);
        const key = normalizeText(itemKey, 191);
        if (!hid || !key || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT house_id, item_key, source, item_id, variation, quantity, metadata_json, updated_at
             FROM viccs_house_storage_items WHERE house_id = ? AND item_key = ? LIMIT 1`,
            [hid, key],
        ));
        return rows.length ? mapStorageRow(rows[0]) : null;
    }

    async function upsertStorageItemAdd({
        houseId,
        itemKey,
        source = 'custom',
        itemId = '',
        variation = '',
        quantity = 1,
        metadata = {},
    }) {
        const hid = toPositiveId(houseId);
        const key = normalizeText(itemKey, 191);
        const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
        if (!hid || !key) throw new Error('Parâmetros inválidos para upsertStorageItemAdd.');
        const now = nowSqlDateTime();
        await mysql.query(
            `INSERT INTO viccs_house_storage_items
                (house_id, item_key, source, item_id, variation, quantity, metadata_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                quantity = quantity + VALUES(quantity),
                metadata_json = VALUES(metadata_json),
                updated_at = VALUES(updated_at)`,
            [
                hid,
                key,
                normalizeText(source || 'custom', 16) || 'custom',
                normalizeText(itemId, 191),
                normalizeText(variation, 128),
                qty,
                safeJsonStringify(metadata),
                now,
            ],
        );
        return getStorageItem(hid, key);
    }

    async function debitStorageItem(houseIdOrOpts, itemKey, quantity = 1) {
        const args = unpackStorageDebitArgs(houseIdOrOpts, itemKey, quantity);
        if (!args.houseId || !args.itemKey || !canQuery()) {
            return { ok: false, removedAll: false, remaining: 0, item: null };
        }
        const before = await getStorageItem(args.houseId, args.itemKey);
        if (!before || before.quantity < args.quantity) {
            return { ok: false, removedAll: false, remaining: before?.quantity || 0, item: before || null };
        }
        const now = nowSqlDateTime();
        const res = await mysql.query(
            `UPDATE viccs_house_storage_items
             SET quantity = quantity - ?, updated_at = ?
             WHERE house_id = ? AND item_key = ? AND quantity >= ?`,
            [args.quantity, now, args.houseId, args.itemKey, args.quantity],
        );
        if (affectedRowsOf(res) === 0) {
            const current = await getStorageItem(args.houseId, args.itemKey);
            return { ok: false, removedAll: false, remaining: current?.quantity || 0, item: current || null };
        }
        await mysql.query(
            'DELETE FROM viccs_house_storage_items WHERE house_id = ? AND item_key = ? AND quantity <= 0',
            [args.houseId, args.itemKey],
        );
        const after = await getStorageItem(args.houseId, args.itemKey);
        return { ok: true, removedAll: !after, remaining: after ? after.quantity : 0, item: after || before };
    }

    async function listStorageItems(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT house_id, item_key, source, item_id, variation, quantity, metadata_json, updated_at
             FROM viccs_house_storage_items WHERE house_id = ? ORDER BY item_key ASC`,
            [hid],
        ));
        return rows.map(mapStorageRow).filter(Boolean);
    }

    async function countStorageItems(houseId) {
        const hid = toPositiveId(houseId);
        if (!hid || !canQuery()) return 0;
        const rows = rowsOf(await mysql.query(
            'SELECT COUNT(*) AS total FROM viccs_house_storage_items WHERE house_id = ?',
            [hid],
        ));
        return toNonNegInt(rows[0]?.total, 0);
    }

    async function getOp(idempotencyKey) {
        const key = normalizeText(idempotencyKey, 128);
        if (!key || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            `SELECT idempotency_key, character_id, house_id, op_type, status, payload_json, error_code, created_at, updated_at
             FROM viccs_house_ops WHERE idempotency_key = ? LIMIT 1`,
            [key],
        ));
        return rows.length ? mapOpRow(rows[0]) : null;
    }

    async function listPendingOps(characterId) {
        const cid = toPositiveId(characterId);
        if (!cid || !canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            `SELECT idempotency_key, character_id, house_id, op_type, status, payload_json, error_code, created_at, updated_at
             FROM viccs_house_ops WHERE character_id = ? AND status = 'pending' ORDER BY created_at ASC`,
            [cid],
        ));
        return rows.map(mapOpRow).filter(Boolean);
    }

    async function createOpIntent({
        idempotencyKey,
        characterId,
        houseId = 0,
        opType,
        status = 'pending',
        payload = {},
        errorCode = null,
    }) {
        const key = normalizeText(idempotencyKey, 128);
        const cid = toPositiveId(characterId);
        if (!key || !cid) throw new Error('idempotencyKey e characterId são obrigatórios.');
        const now = nowSqlDateTime();
        const res = await mysql.query(
            `INSERT IGNORE INTO viccs_house_ops
                (idempotency_key, character_id, house_id, op_type, status, payload_json, error_code, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                key,
                cid,
                toNonNegInt(houseId, 0),
                normalizeText(opType, 32),
                normalizeText(status || 'pending', 24),
                safeJsonStringify(payload),
                errorCode ? normalizeText(errorCode, 64) : null,
                now,
                now,
            ],
        );
        const inserted = affectedRowsOf(res) > 0;
        const op = await getOp(key);
        return { inserted, op };
    }

    async function updateOpStatus(idempotencyKey, { status, payload = undefined, errorCode = undefined } = {}) {
        const key = normalizeText(idempotencyKey, 128);
        if (!key || !canQuery()) return null;
        const fields = ['updated_at = ?'];
        const params = [nowSqlDateTime()];
        if (status !== undefined) {
            fields.push('status = ?');
            params.push(normalizeText(status, 24));
        }
        if (payload !== undefined) {
            fields.push('payload_json = ?');
            params.push(safeJsonStringify(payload));
        }
        if (errorCode !== undefined) {
            fields.push('error_code = ?');
            params.push(errorCode ? normalizeText(errorCode, 64) : null);
        }
        params.push(key);
        await mysql.query(`UPDATE viccs_house_ops SET ${fields.join(', ')} WHERE idempotency_key = ?`, params);
        return getOp(key);
    }

    async function getSeason(seasonKey) {
        const key = normalizeText(seasonKey, 32);
        if (!key || !canQuery()) return null;
        const rows = rowsOf(await mysql.query(
            'SELECT season_key, started_at, ends_at, status, winner_house, summary_json FROM viccs_house_seasons WHERE season_key = ? LIMIT 1',
            [key],
        ));
        return rows.length ? mapSeasonRow(rows[0]) : null;
    }

    async function upsertSeason({
        seasonKey,
        startedAt = Date.now(),
        endsAt = null,
        status = 'active',
        winnerHouse = null,
        summary = {},
    }) {
        const key = normalizeText(seasonKey, 32);
        if (!key) throw new Error('seasonKey é obrigatório.');
        await mysql.query(
            `INSERT INTO viccs_house_seasons (season_key, started_at, ends_at, status, winner_house, summary_json)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                ends_at = VALUES(ends_at),
                status = VALUES(status),
                winner_house = VALUES(winner_house),
                summary_json = VALUES(summary_json)`,
            [
                key,
                toSqlDateTime(startedAt) || nowSqlDateTime(),
                toSqlDateTime(endsAt),
                normalizeText(status || 'active', 16) || 'active',
                winnerHouse ? normalizeHogwartsHouse(winnerHouse) : null,
                safeJsonStringify(summary),
            ],
        );
        return getSeason(key);
    }

    async function listSeasons() {
        if (!canQuery()) return [];
        const rows = rowsOf(await mysql.query(
            'SELECT season_key, started_at, ends_at, status, winner_house, summary_json FROM viccs_house_seasons ORDER BY started_at DESC',
        ));
        return rows.map(mapSeasonRow).filter(Boolean);
    }

    async function deleteCharacterHousingData(characterId) {
        const cid = toPositiveId(characterId);
        if (!cid || !canQuery()) {
            return {
                deletedHouses: 0,
                deletedMembers: 0,
                deletedLayouts: 0,
                deletedInventory: 0,
                deletedStorageItems: 0,
                deletedOps: 0,
            };
        }
        const runDelete = async (executor) => {
            const houseRows = rowsOf(await executor.query(
                'SELECT id FROM viccs_houses WHERE owner_character_id = ?',
                [cid],
            ));
            let deletedLayouts = 0;
            let deletedInventory = 0;
            let deletedStorageItems = 0;
            let deletedHouseMembers = 0;
            for (const row of houseRows) {
                const hid = toPositiveId(row.id);
                if (!hid) continue;
                deletedLayouts += affectedRowsOf(await executor.query('DELETE FROM viccs_house_layouts WHERE house_id = ?', [hid]));
                deletedInventory += affectedRowsOf(await executor.query('DELETE FROM viccs_house_inventory WHERE house_id = ?', [hid]));
                deletedStorageItems += affectedRowsOf(await executor.query('DELETE FROM viccs_house_storage_items WHERE house_id = ?', [hid]));
                deletedHouseMembers += affectedRowsOf(await executor.query('DELETE FROM viccs_house_members WHERE house_id = ?', [hid]));
            }
            const deletedGuestMembers = affectedRowsOf(await executor.query(
                'DELETE FROM viccs_house_members WHERE character_id = ?',
                [cid],
            ));
            const deletedOps = affectedRowsOf(await executor.query(
                'DELETE FROM viccs_house_ops WHERE character_id = ?',
                [cid],
            ));
            const deletedHouses = affectedRowsOf(await executor.query(
                'DELETE FROM viccs_houses WHERE owner_character_id = ?',
                [cid],
            ));
            return {
                deletedHouses,
                deletedMembers: deletedHouseMembers + deletedGuestMembers,
                deletedLayouts,
                deletedInventory,
                deletedStorageItems,
                deletedOps,
            };
        };

        if (typeof mysql.transaction === 'function') {
            return mysql.transaction((tx) => runDelete(tx));
        }
        return runDelete(mysql);
    }

    return Object.freeze({
        kind: 'mysql',
        init,
        isReady: () => ready,
        getHouseById,
        getHouseByOwner,
        createHouse,
        updateHouse,
        listAllHouses,
        listHousesByMember,
        listMembers,
        getMember,
        upsertMember,
        removeMember,
        listLayoutItems,
        getLayoutItemByUid,
        upsertLayoutItem,
        removeLayoutItem,
        getHouseInventoryItem,
        addHouseInventoryItem,
        removeHouseInventoryItem,
        listHouseInventory,
        getStorageItem,
        upsertStorageItemAdd,
        debitStorageItem,
        listStorageItems,
        countStorageItems,
        getOp,
        listPendingOps,
        createOpIntent,
        updateOpStatus,
        getSeason,
        upsertSeason,
        listSeasons,
        deleteCharacterHousingData,
    });
}

function createMemoryHousingRepository() {
    const houses = new Map(); // houseId -> row
    const ownerIndex = new Map(); // ownerCharacterId -> houseId
    const members = new Map(); // houseId -> Map(characterId -> row)
    const layouts = new Map(); // houseId -> Map(instanceUid -> row)
    const inventory = new Map(); // houseId -> Map(itemId -> row)
    const storage = new Map(); // houseId -> Map(itemKey -> row)
    const ops = new Map(); // idempotencyKey -> row
    const seasons = new Map(); // seasonKey -> row
    let nextHouseId = 1;
    let nextLayoutId = 1;

    function clone(value) {
        return value == null ? value : JSON.parse(JSON.stringify(value));
    }

    function ensureSubMap(root, houseId) {
        let map = root.get(houseId);
        if (!map) {
            map = new Map();
            root.set(houseId, map);
        }
        return map;
    }

    return Object.freeze({
        kind: 'memory',
        async init() { return true; },
        isReady: () => true,

        async getHouseById(houseId) {
            return clone(houses.get(toPositiveId(houseId)) || null);
        },

        async getHouseByOwner(ownerCharacterId) {
            const hid = ownerIndex.get(toPositiveId(ownerCharacterId));
            return hid ? clone(houses.get(hid) || null) : null;
        },

        async createHouse({
            ownerCharacterId,
            ownerHouse = '',
            tierId = 'entry',
            mode = 'rent',
            rentExpiresAt = null,
            title = 'Minha Moradia',
            locked = false,
            scoreTotal = 0,
            scoreBreakdown = {},
            seasonKey = 'S1',
            villageId = null,
            lotId = null,
            doorX = null,
            doorY = null,
            doorZ = null,
            doorYaw = null,
            doorAreaId = null,
            doorRegionId = null,
        }) {
            const cid = toPositiveId(ownerCharacterId);
            if (!cid) throw new Error('ownerCharacterId inválido para criar moradia.');
            if (ownerIndex.has(cid)) {
                const err = new Error('Personagem já possui moradia.');
                err.code = 'ER_DUP_ENTRY';
                throw err;
            }
            const id = nextHouseId++;
            const now = nowSqlDateTime();
            const row = {
                id,
                ownerCharacterId: cid,
                ownerHouse: normalizeHogwartsHouse(ownerHouse),
                tierId: normalizeText(tierId || 'entry', 32) || 'entry',
                mode: normalizeMode(mode),
                rentExpiresAt: toSqlDateTime(rentExpiresAt),
                title: normalizeText(title || 'Minha Moradia', 96) || 'Minha Moradia',
                locked: Boolean(locked),
                scoreTotal: toNonNegInt(scoreTotal, 0),
                scoreBreakdown: clone(scoreBreakdown && typeof scoreBreakdown === 'object' ? scoreBreakdown : {}),
                seasonKey: normalizeText(seasonKey || 'S1', 32) || 'S1',
                villageId: toNullableText(villageId, 64),
                lotId: toNullableText(lotId, 64),
                doorX: toNullableFiniteNumber(doorX),
                doorY: toNullableFiniteNumber(doorY),
                doorZ: toNullableFiniteNumber(doorZ),
                doorYaw: toNullableFiniteNumber(doorYaw),
                doorAreaId: toNullableText(doorAreaId, 80),
                doorRegionId: toNullableText(doorRegionId, 128),
                createdAt: now,
                updatedAt: now,
            };
            houses.set(id, row);
            ownerIndex.set(cid, id);
            return clone(row);
        },

        async updateHouse(houseId, patch = {}) {
            const hid = toPositiveId(houseId);
            const row = houses.get(hid);
            if (!row) return null;
            if (patch.ownerHouse !== undefined) row.ownerHouse = normalizeHogwartsHouse(patch.ownerHouse);
            if (patch.tierId !== undefined) row.tierId = normalizeText(patch.tierId || 'entry', 32) || 'entry';
            if (patch.mode !== undefined) row.mode = normalizeMode(patch.mode);
            if (patch.rentExpiresAt !== undefined) row.rentExpiresAt = toSqlDateTime(patch.rentExpiresAt);
            if (patch.title !== undefined) row.title = normalizeText(patch.title || 'Minha Moradia', 96) || 'Minha Moradia';
            if (patch.locked !== undefined) row.locked = Boolean(patch.locked);
            if (patch.scoreTotal !== undefined) row.scoreTotal = toNonNegInt(patch.scoreTotal, 0);
            if (patch.scoreBreakdown !== undefined) row.scoreBreakdown = clone(patch.scoreBreakdown && typeof patch.scoreBreakdown === 'object' ? patch.scoreBreakdown : {});
            if (patch.seasonKey !== undefined) row.seasonKey = normalizeText(patch.seasonKey || 'S1', 32) || 'S1';
            if (patch.villageId !== undefined) row.villageId = toNullableText(patch.villageId, 64);
            if (patch.lotId !== undefined) row.lotId = toNullableText(patch.lotId, 64);
            if (patch.doorX !== undefined) row.doorX = toNullableFiniteNumber(patch.doorX);
            if (patch.doorY !== undefined) row.doorY = toNullableFiniteNumber(patch.doorY);
            if (patch.doorZ !== undefined) row.doorZ = toNullableFiniteNumber(patch.doorZ);
            if (patch.doorYaw !== undefined) row.doorYaw = toNullableFiniteNumber(patch.doorYaw);
            if (patch.doorAreaId !== undefined) row.doorAreaId = toNullableText(patch.doorAreaId, 80);
            if (patch.doorRegionId !== undefined) row.doorRegionId = toNullableText(patch.doorRegionId, 128);
            row.updatedAt = nowSqlDateTime();
            return clone(row);
        },

        async listAllHouses() {
            return [...houses.values()]
                .sort((a, b) => (b.scoreTotal - a.scoreTotal) || (a.id - b.id))
                .map(clone);
        },

        async listHousesByMember(characterId) {
            const cid = toPositiveId(characterId);
            const out = [];
            for (const [hid, map] of members.entries()) {
                if (map.has(cid) && houses.has(hid)) {
                    out.push(clone(houses.get(hid)));
                }
            }
            return out.sort((a, b) => a.id - b.id);
        },

        async listMembers(houseId) {
            const map = members.get(toPositiveId(houseId));
            if (!map) return [];
            return [...map.values()]
                .sort((a, b) => a.role.localeCompare(b.role) || a.characterName.localeCompare(b.characterName))
                .map(clone);
        },

        async getMember(houseId, characterId) {
            const map = members.get(toPositiveId(houseId));
            return map ? clone(map.get(toPositiveId(characterId)) || null) : null;
        },

        async upsertMember({
            houseId,
            characterId,
            characterName = '',
            role = 'visitor',
            canEnter = true,
            canDecorate = false,
            canUseChest = false,
        }) {
            const hid = toPositiveId(houseId);
            const cid = toPositiveId(characterId);
            if (!hid || !cid) throw new Error('houseId e characterId são obrigatórios em upsertMember.');
            const row = {
                houseId: hid,
                characterId: cid,
                characterName: normalizeText(characterName, 128),
                role: normalizeRole(role),
                canEnter: Boolean(canEnter),
                canDecorate: Boolean(canDecorate),
                canUseChest: Boolean(canUseChest),
                updatedAt: nowSqlDateTime(),
            };
            ensureSubMap(members, hid).set(cid, row);
            return clone(row);
        },

        async removeMember(houseId, characterId) {
            const map = members.get(toPositiveId(houseId));
            return map ? map.delete(toPositiveId(characterId)) : false;
        },

        async listLayoutItems(houseId) {
            const map = layouts.get(toPositiveId(houseId));
            if (!map) return [];
            return [...map.values()].sort((a, b) => a.id - b.id).map(clone);
        },

        async getLayoutItemByUid(houseId, instanceUid) {
            const map = layouts.get(toPositiveId(houseId));
            return map ? clone(map.get(normalizeText(instanceUid, 64)) || null) : null;
        },

        async upsertLayoutItem({
            houseId,
            instanceUid,
            propId,
            posX = 0,
            posY = 0,
            posZ = 0,
            rotPitch = 0,
            rotYaw = 0,
            rotRoll = 0,
            scale = 1,
            placedByCharId = 0,
        }) {
            const hid = toPositiveId(houseId);
            const uid = normalizeText(instanceUid, 64);
            const pid = normalizeText(propId, 96);
            if (!hid || !uid || !pid) throw new Error('houseId, instanceUid e propId são obrigatórios.');
            const map = ensureSubMap(layouts, hid);
            const existing = map.get(uid);
            const row = {
                id: existing ? existing.id : nextLayoutId++,
                houseId: hid,
                instanceUid: uid,
                propId: pid,
                posX: toFiniteNumber(posX, 0),
                posY: toFiniteNumber(posY, 0),
                posZ: toFiniteNumber(posZ, 0),
                rotPitch: toFiniteNumber(rotPitch, 0),
                rotYaw: toFiniteNumber(rotYaw, 0),
                rotRoll: toFiniteNumber(rotRoll, 0),
                scale: toFiniteNumber(scale, 1) || 1,
                placedByCharId: toNonNegInt(placedByCharId, 0),
                updatedAt: nowSqlDateTime(),
            };
            map.set(uid, row);
            return clone(row);
        },

        async removeLayoutItem(houseId, instanceUid) {
            const map = layouts.get(toPositiveId(houseId));
            return map ? map.delete(normalizeText(instanceUid, 64)) : false;
        },

        async getHouseInventoryItem(houseId, itemId) {
            const map = inventory.get(toPositiveId(houseId));
            return map ? clone(map.get(normalizeText(itemId, 191)) || null) : null;
        },

        async addHouseInventoryItem(houseIdOrOpts, itemId, quantity = 1) {
            const args = unpackInventoryArgs(houseIdOrOpts, itemId, quantity);
            if (!args.houseId || !args.itemId) throw new Error('Parâmetros inválidos para addHouseInventoryItem.');
            const map = ensureSubMap(inventory, args.houseId);
            const existing = map.get(args.itemId);
            const now = nowSqlDateTime();
            if (existing) {
                existing.quantity += args.quantity;
                existing.updatedAt = now;
                return clone(existing);
            }
            const row = { houseId: args.houseId, itemId: args.itemId, quantity: args.quantity, updatedAt: now };
            map.set(args.itemId, row);
            return clone(row);
        },

        async removeHouseInventoryItem(houseIdOrOpts, itemId, quantity = 1) {
            const args = unpackInventoryArgs(houseIdOrOpts, itemId, quantity);
            const map = inventory.get(args.houseId);
            const existing = map?.get(args.itemId);
            if (!existing || existing.quantity < args.quantity) {
                return { ok: false, removedAll: false, remaining: existing?.quantity || 0, item: clone(existing || null) };
            }
            existing.quantity -= args.quantity;
            existing.updatedAt = nowSqlDateTime();
            if (existing.quantity <= 0) {
                const snap = clone(existing);
                map.delete(args.itemId);
                return { ok: true, removedAll: true, remaining: 0, item: snap };
            }
            return { ok: true, removedAll: false, remaining: existing.quantity, item: clone(existing) };
        },

        async listHouseInventory(houseId) {
            const map = inventory.get(toPositiveId(houseId));
            if (!map) return [];
            return [...map.values()].sort((a, b) => a.itemId.localeCompare(b.itemId)).map(clone);
        },

        async getStorageItem(houseId, itemKey) {
            const map = storage.get(toPositiveId(houseId));
            return map ? clone(map.get(normalizeText(itemKey, 191)) || null) : null;
        },

        async upsertStorageItemAdd({
            houseId,
            itemKey,
            source = 'custom',
            itemId = '',
            variation = '',
            quantity = 1,
            metadata = {},
        }) {
            const hid = toPositiveId(houseId);
            const key = normalizeText(itemKey, 191);
            const qty = Math.max(1, Math.trunc(Number(quantity) || 1));
            if (!hid || !key) throw new Error('Parâmetros inválidos para upsertStorageItemAdd.');
            const map = ensureSubMap(storage, hid);
            const existing = map.get(key);
            const now = nowSqlDateTime();
            if (existing) {
                existing.quantity += qty;
                existing.metadata = clone(metadata && typeof metadata === 'object' ? metadata : existing.metadata);
                existing.updatedAt = now;
                return clone(existing);
            }
            const row = {
                houseId: hid,
                itemKey: key,
                source: normalizeText(source || 'custom', 16) || 'custom',
                itemId: normalizeText(itemId, 191),
                variation: normalizeText(variation, 128),
                quantity: qty,
                metadata: clone(metadata && typeof metadata === 'object' ? metadata : {}),
                updatedAt: now,
            };
            map.set(key, row);
            return clone(row);
        },

        async debitStorageItem(houseIdOrOpts, itemKey, quantity = 1) {
            const args = unpackStorageDebitArgs(houseIdOrOpts, itemKey, quantity);
            const map = storage.get(args.houseId);
            const existing = map?.get(args.itemKey);
            if (!existing || existing.quantity < args.quantity) {
                return { ok: false, removedAll: false, remaining: existing?.quantity || 0, item: clone(existing || null) };
            }
            existing.quantity -= args.quantity;
            existing.updatedAt = nowSqlDateTime();
            if (existing.quantity <= 0) {
                const snap = clone(existing);
                map.delete(args.itemKey);
                return { ok: true, removedAll: true, remaining: 0, item: snap };
            }
            return { ok: true, removedAll: false, remaining: existing.quantity, item: clone(existing) };
        },

        async listStorageItems(houseId) {
            const map = storage.get(toPositiveId(houseId));
            if (!map) return [];
            return [...map.values()].sort((a, b) => a.itemKey.localeCompare(b.itemKey)).map(clone);
        },

        async countStorageItems(houseId) {
            const map = storage.get(toPositiveId(houseId));
            return map ? map.size : 0;
        },

        async getOp(idempotencyKey) {
            return clone(ops.get(normalizeText(idempotencyKey, 128)) || null);
        },

        async listPendingOps(characterId) {
            const cid = toPositiveId(characterId);
            const out = [];
            for (const op of ops.values()) {
                if (op.characterId === cid && op.status === 'pending') out.push(clone(op));
            }
            return out.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
        },

        async createOpIntent({
            idempotencyKey,
            characterId,
            houseId = 0,
            opType,
            status = 'pending',
            payload = {},
            errorCode = null,
        }) {
            const key = normalizeText(idempotencyKey, 128);
            const cid = toPositiveId(characterId);
            if (!key || !cid) throw new Error('idempotencyKey e characterId são obrigatórios.');
            if (ops.has(key)) {
                return { inserted: false, op: clone(ops.get(key)) };
            }
            const now = nowSqlDateTime();
            const op = {
                idempotencyKey: key,
                characterId: cid,
                houseId: toNonNegInt(houseId, 0),
                opType: normalizeText(opType, 32),
                status: normalizeText(status || 'pending', 24),
                payload: clone(payload && typeof payload === 'object' ? payload : {}),
                errorCode: errorCode ? normalizeText(errorCode, 64) : null,
                createdAt: now,
                updatedAt: now,
            };
            ops.set(key, op);
            return { inserted: true, op: clone(op) };
        },

        async updateOpStatus(idempotencyKey, { status, payload = undefined, errorCode = undefined } = {}) {
            const key = normalizeText(idempotencyKey, 128);
            const op = ops.get(key);
            if (!op) return null;
            if (status !== undefined) op.status = normalizeText(status, 24);
            if (payload !== undefined) op.payload = clone(payload && typeof payload === 'object' ? payload : {});
            if (errorCode !== undefined) op.errorCode = errorCode ? normalizeText(errorCode, 64) : null;
            op.updatedAt = nowSqlDateTime();
            return clone(op);
        },

        async getSeason(seasonKey) {
            return clone(seasons.get(normalizeText(seasonKey, 32)) || null);
        },

        async upsertSeason({
            seasonKey,
            startedAt = Date.now(),
            endsAt = null,
            status = 'active',
            winnerHouse = null,
            summary = {},
        }) {
            const key = normalizeText(seasonKey, 32);
            if (!key) throw new Error('seasonKey é obrigatório.');
            const row = {
                seasonKey: key,
                startedAt: toSqlDateTime(startedAt) || nowSqlDateTime(),
                endsAt: toSqlDateTime(endsAt),
                status: normalizeText(status || 'active', 16) || 'active',
                winnerHouse: winnerHouse ? normalizeHogwartsHouse(winnerHouse) : null,
                summary: clone(summary && typeof summary === 'object' ? summary : {}),
            };
            seasons.set(key, row);
            return clone(row);
        },

        async listSeasons() {
            return [...seasons.values()]
                .sort((a, b) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')))
                .map(clone);
        },

        async deleteCharacterHousingData(characterId) {
            const cid = toPositiveId(characterId);
            const ownedHouseId = ownerIndex.get(cid);
            let deletedHouses = 0;
            let deletedLayouts = 0;
            let deletedInventory = 0;
            let deletedStorageItems = 0;
            let deletedMembers = 0;

            if (ownedHouseId) {
                deletedLayouts = layouts.get(ownedHouseId)?.size || 0;
                deletedInventory = inventory.get(ownedHouseId)?.size || 0;
                deletedStorageItems = storage.get(ownedHouseId)?.size || 0;
                deletedMembers += members.get(ownedHouseId)?.size || 0;
                layouts.delete(ownedHouseId);
                inventory.delete(ownedHouseId);
                storage.delete(ownedHouseId);
                members.delete(ownedHouseId);
                houses.delete(ownedHouseId);
                ownerIndex.delete(cid);
                deletedHouses = 1;
            }

            for (const map of members.values()) {
                if (map.delete(cid)) deletedMembers += 1;
            }

            let deletedOps = 0;
            for (const [k, op] of ops.entries()) {
                if (op.characterId === cid) {
                    ops.delete(k);
                    deletedOps += 1;
                }
            }

            return {
                deletedHouses,
                deletedMembers,
                deletedLayouts,
                deletedInventory,
                deletedStorageItems,
                deletedOps,
            };
        },
    });
}

module.exports = {
    HOUSES_SQL,
    HOUSE_MEMBERS_SQL,
    HOUSE_LAYOUTS_SQL,
    HOUSE_INVENTORY_SQL,
    HOUSE_STORAGE_ITEMS_SQL,
    HOUSE_OPS_SQL,
    HOUSE_SEASONS_SQL,
    HOUSE_EXTRA_COLUMNS_SQL,
    ALL_TABLE_SQL,
    createMysqlHousingRepository,
    createMemoryHousingRepository,
};
