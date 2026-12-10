-- Incremental SQL Migration: viccs-builder (Build Mode, NPCs e Diálogos)
-- Resource: viccs-builder (v1.0.0)
-- Nota: Também executado automaticamente pelo bootstrap via MySQL.migrate('viccs-builder', ...).

CREATE TABLE IF NOT EXISTS viccs_world_props (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS viccs_world_npcs (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS viccs_npc_dialogues (
    dialogue_id VARCHAR(64) NOT NULL PRIMARY KEY,
    label VARCHAR(160) NOT NULL,
    definition_json LONGTEXT NOT NULL,
    rev INT NOT NULL DEFAULT 1,
    updated_by VARCHAR(120) NULL DEFAULT NULL,
    deleted_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS viccs_dialogue_claims (
    character_id INT NOT NULL,
    dialogue_id VARCHAR(64) NOT NULL,
    option_id VARCHAR(64) NOT NULL,
    claim_count INT NOT NULL DEFAULT 1,
    last_claimed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (character_id, dialogue_id, option_id),
    INDEX idx_viccs_claims_dialogue (dialogue_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS viccs_builder_access_requests (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    account_id INT NULL DEFAULT NULL,
    player_id INT NULL DEFAULT NULL,
    account_name VARCHAR(120) NOT NULL,
    character_id INT NULL DEFAULT NULL,
    character_name VARCHAR(120) NULL DEFAULT NULL,
    house_label VARCHAR(64) NOT NULL DEFAULT 'Sem Casa',
    role_key VARCHAR(48) NOT NULL DEFAULT 'mod',
    role_label VARCHAR(64) NOT NULL DEFAULT 'Moderador',
    requested_pin VARCHAR(16) NOT NULL,
    reason VARCHAR(240) NOT NULL DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'pending',
    reviewed_by VARCHAR(120) NULL DEFAULT NULL,
    reviewed_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_builder_req_status (status, created_at),
    INDEX idx_builder_req_account (account_id, character_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

