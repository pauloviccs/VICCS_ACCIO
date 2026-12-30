// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Custom HUD Layout Persistence (MariaDB / Memory)
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const { HUD_LAYOUT_MAX_SLOTS, normalizeHudLayout, normalizeHudSlotName } = require('./service');

function createDatabase({ mysql, logger } = {}) {
    let migrated = false;
    const memoryLayouts = new Map();
    const memoryInventoryLayouts = new Map();
    const memoryRadialBindings = new Map();
    const memoryHubPreferences = new Map();
    const memoryProblemReports = [];
    const memoryCrosshairPresets = new Map();
    let nextReportId = 1;

    function getMemoryCrosshairMap(characterId) {
        const cid = Number(characterId);
        if (!memoryCrosshairPresets.has(cid)) memoryCrosshairPresets.set(cid, new Map());
        return memoryCrosshairPresets.get(cid);
    }

    function getMemorySlots(characterId) {
        const cid = Number(characterId);
        if (!memoryLayouts.has(cid)) memoryLayouts.set(cid, new Map());
        return memoryLayouts.get(cid);
    }

    function formatRow(row) {
        if (!row) return null;
        let parsed = {};
        try {
            parsed = typeof row.layout_json === 'string'
                ? JSON.parse(row.layout_json || '{}')
                : (row.layout_json || {});
        } catch (_) {
            parsed = {};
        }
        return {
            slotIndex: Number(row.slot_index),
            slotName: normalizeHudSlotName(row.slot_name, row.slot_index),
            isActive: Boolean(Number(row.is_active) || row.is_active === true),
            layout: normalizeHudLayout(parsed),
            updatedAt: row.updated_at || null,
        };
    }

    async function init() {
        if (!mysql || typeof mysql.migrate !== 'function') {
            migrated = true;
            return false;
        }
        await mysql.migrate('viccs-ui', [
            {
                version: 1,
                name: 'create viccs_hud_layouts',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_hud_layouts (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        character_id BIGINT UNSIGNED NOT NULL,
                        slot_index TINYINT UNSIGNED NOT NULL,
                        slot_name VARCHAR(48) NOT NULL DEFAULT 'HUD Personalizada',
                        is_active TINYINT(1) NOT NULL DEFAULT 0,
                        layout_json TEXT NOT NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        UNIQUE KEY uq_viccs_hud_char_slot (character_id, slot_index),
                        KEY idx_viccs_hud_char_active (character_id, is_active)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 2,
                name: 'create viccs_inventory_layouts',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_inventory_layouts (
                        character_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
                        bonus_rows INT UNSIGNED NOT NULL DEFAULT 0,
                        bonus_weight_kg DOUBLE NOT NULL DEFAULT 0,
                        placements_json LONGTEXT NOT NULL,
                        safe_pins_json TEXT NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 3,
                name: 'create viccs_radial_bindings',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_radial_bindings (
                        character_id BIGINT UNSIGNED NOT NULL,
                        slot_index TINYINT UNSIGNED NOT NULL,
                        item_key VARCHAR(160) NOT NULL,
                        item_id VARCHAR(128) NULL,
                        item_source VARCHAR(16) NOT NULL DEFAULT 'custom',
                        variation VARCHAR(64) NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        PRIMARY KEY (character_id, slot_index)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 4,
                name: 'create viccs_hub_preferences_and_reports',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_hub_preferences (
                        character_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
                        pinned_destinations TEXT NULL,
                        last_destination VARCHAR(64) NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                    `CREATE TABLE IF NOT EXISTS viccs_problem_reports (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        character_id BIGINT UNSIGNED NOT NULL,
                        account_id BIGINT UNSIGNED NULL,
                        category VARCHAR(32) NOT NULL,
                        body VARCHAR(1000) NOT NULL,
                        location_label VARCHAR(128) NULL,
                        status VARCHAR(16) NOT NULL DEFAULT 'open',
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        INDEX idx_reports_character (character_id),
                        INDEX idx_reports_status (status)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 5,
                name: 'create viccs_crosshair_presets',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_crosshair_presets (
                        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                        character_id BIGINT UNSIGNED NOT NULL,
                        preset_id VARCHAR(48) NOT NULL,
                        name VARCHAR(48) NOT NULL,
                        is_active TINYINT(1) NOT NULL DEFAULT 0,
                        config_json TEXT NOT NULL,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        UNIQUE KEY uq_viccs_crosshair_char_preset (character_id, preset_id),
                        KEY idx_viccs_crosshair_char_active (character_id, is_active)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
            {
                version: 6,
                name: 'add system_prefs_json to viccs_hub_preferences',
                statements: [
                    `ALTER TABLE viccs_hub_preferences
                        ADD COLUMN IF NOT EXISTS system_prefs_json TEXT NULL`,
                ],
            },
        ]);
        migrated = true;
        logger?.info?.('Tabelas viccs_hud_layouts, viccs_inventory_layouts, viccs_radial_bindings, viccs_hub_preferences (v6), viccs_problem_reports e viccs_crosshair_presets verificadas (v6)');
        return true;
    }

    async function ensureReady() {
        if (!migrated) await init();
    }

    async function listLayouts(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return [];
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            return [...getMemorySlots(cid).values()]
                .sort((a, b) => a.slotIndex - b.slotIndex)
                .map((s) => ({ ...s }));
        }
        const rows = await mysql.query(
            'SELECT slot_index, slot_name, is_active, layout_json, updated_at FROM viccs_hud_layouts WHERE character_id = ? ORDER BY slot_index ASC',
            [cid],
        );
        return (Array.isArray(rows) ? rows : []).map(formatRow).filter(Boolean);
    }

    async function getActiveLayout(characterId) {
        const slots = await listLayouts(characterId);
        return slots.find((s) => s.isActive) || null;
    }

    async function saveLayoutSlot(characterId, { slotIndex, slotName, layout, activate = true } = {}) {
        const cid = Number(characterId);
        const idx = Math.trunc(Number(slotIndex));
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        if (!Number.isInteger(idx) || idx < 1 || idx > HUD_LAYOUT_MAX_SLOTS) {
            throw new RangeError(`Slot inválido (use 1..${HUD_LAYOUT_MAX_SLOTS}).`);
        }
        const cleanName = normalizeHudSlotName(slotName, idx);
        const cleanLayout = normalizeHudLayout(layout);
        const jsonStr = JSON.stringify(cleanLayout);
        await ensureReady();

        if (!mysql || typeof mysql.query !== 'function') {
            const mem = getMemorySlots(cid);
            if (activate) {
                for (const entry of mem.values()) entry.isActive = false;
            }
            const next = {
                slotIndex: idx,
                slotName: cleanName,
                isActive: Boolean(activate),
                layout: cleanLayout,
                updatedAt: new Date().toISOString(),
            };
            mem.set(idx, next);
            return { ...next };
        }

        if (activate) {
            await mysql.query(
                'UPDATE viccs_hud_layouts SET is_active = 0 WHERE character_id = ?',
                [cid],
            );
        }
        await mysql.query(
            `INSERT INTO viccs_hud_layouts (character_id, slot_index, slot_name, is_active, layout_json)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                slot_name = VALUES(slot_name),
                is_active = VALUES(is_active),
                layout_json = VALUES(layout_json),
                updated_at = CURRENT_TIMESTAMP`,
            [cid, idx, cleanName, activate ? 1 : 0, jsonStr],
        );
        const slots = await listLayouts(cid);
        return slots.find((s) => s.slotIndex === idx) || null;
    }

    async function activateLayoutSlot(characterId, slotIndex) {
        const cid = Number(characterId);
        const idx = Math.trunc(Number(slotIndex));
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        await ensureReady();

        if (!mysql || typeof mysql.query !== 'function') {
            const mem = getMemorySlots(cid);
            if (idx === 0) {
                for (const entry of mem.values()) entry.isActive = false;
                return null;
            }
            const target = mem.get(idx);
            if (!target) return null;
            for (const entry of mem.values()) entry.isActive = false;
            target.isActive = true;
            return { ...target };
        }

        await mysql.query('UPDATE viccs_hud_layouts SET is_active = 0 WHERE character_id = ?', [cid]);
        if (idx === 0) return null;
        await mysql.query(
            'UPDATE viccs_hud_layouts SET is_active = 1 WHERE character_id = ? AND slot_index = ?',
            [cid, idx],
        );
        return await getActiveLayout(cid);
    }

    async function renameLayoutSlot(characterId, slotIndex, slotName) {
        const cid = Number(characterId);
        const idx = Math.trunc(Number(slotIndex));
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        if (!Number.isInteger(idx) || idx < 1 || idx > HUD_LAYOUT_MAX_SLOTS) return null;
        const cleanName = normalizeHudSlotName(slotName, idx);
        await ensureReady();

        if (!mysql || typeof mysql.query !== 'function') {
            const mem = getMemorySlots(cid);
            const target = mem.get(idx);
            if (!target) return null;
            target.slotName = cleanName;
            target.updatedAt = new Date().toISOString();
            return { ...target };
        }

        await mysql.query(
            'UPDATE viccs_hud_layouts SET slot_name = ? WHERE character_id = ? AND slot_index = ?',
            [cleanName, cid, idx],
        );
        const slots = await listLayouts(cid);
        return slots.find((s) => s.slotIndex === idx) || null;
    }

    async function getInventoryLayout(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const mem = memoryInventoryLayouts.get(cid);
            return mem ? { ...mem, placements: { ...mem.placements }, safePins: [...mem.safePins] } : {
                characterId: cid,
                bonusRows: 0,
                bonusWeightKg: 0,
                placements: {},
                safePins: [],
            };
        }
        const rows = await mysql.query(
            'SELECT character_id, bonus_rows, bonus_weight_kg, placements_json, safe_pins_json FROM viccs_inventory_layouts WHERE character_id = ? LIMIT 1',
            [cid],
        );
        const row = Array.isArray(rows) && rows.length ? rows[0] : null;
        if (!row) {
            return {
                characterId: cid,
                bonusRows: 0,
                bonusWeightKg: 0,
                placements: {},
                safePins: [],
            };
        }
        let placements = {};
        let safePins = [];
        try { placements = JSON.parse(String(row.placements_json || '{}')) || {}; } catch (_) { placements = {}; }
        try { safePins = JSON.parse(String(row.safe_pins_json || '[]')) || []; } catch (_) { safePins = []; }
        return {
            characterId: cid,
            bonusRows: Math.max(0, Math.trunc(Number(row.bonus_rows) || 0)),
            bonusWeightKg: Math.max(0, Number(row.bonus_weight_kg) || 0),
            placements: typeof placements === 'object' && placements ? placements : {},
            safePins: Array.isArray(safePins) ? safePins.slice(0, 4) : [],
        };
    }

    async function saveInventoryLayout(characterId, patch = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        await ensureReady();
        const existing = await getInventoryLayout(cid);
        const next = {
            characterId: cid,
            bonusRows: patch.bonusRows !== undefined ? Math.max(0, Math.trunc(Number(patch.bonusRows) || 0)) : existing.bonusRows,
            bonusWeightKg: patch.bonusWeightKg !== undefined ? Math.max(0, Number(patch.bonusWeightKg) || 0) : existing.bonusWeightKg,
            placements: patch.placements !== undefined && patch.placements && typeof patch.placements === 'object'
                ? patch.placements
                : existing.placements,
            safePins: Array.isArray(patch.safePins) ? patch.safePins.slice(0, 4) : existing.safePins,
        };
        if (!mysql || typeof mysql.query !== 'function') {
            memoryInventoryLayouts.set(cid, next);
            return { ...next, placements: { ...next.placements }, safePins: [...next.safePins] };
        }
        await mysql.query(
            `INSERT INTO viccs_inventory_layouts (character_id, bonus_rows, bonus_weight_kg, placements_json, safe_pins_json)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                bonus_rows = VALUES(bonus_rows),
                bonus_weight_kg = VALUES(bonus_weight_kg),
                placements_json = VALUES(placements_json),
                safe_pins_json = VALUES(safe_pins_json),
                updated_at = CURRENT_TIMESTAMP`,
            [
                cid,
                next.bonusRows,
                next.bonusWeightKg,
                JSON.stringify(next.placements || {}),
                JSON.stringify(next.safePins || []),
            ],
        );
        return next;
    }

    async function getRadialBindings(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return [];
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const mem = memoryRadialBindings.get(cid);
            if (!mem) return [];
            return [...mem.values()]
                .sort((a, b) => a.slotIndex - b.slotIndex)
                .map((b) => ({ ...b }));
        }
        const rows = await mysql.query(
            'SELECT slot_index, item_key, item_id, item_source, variation, updated_at FROM viccs_radial_bindings WHERE character_id = ? ORDER BY slot_index ASC',
            [cid],
        );
        return (Array.isArray(rows) ? rows : []).map((row) => ({
            slotIndex: Number(row.slot_index),
            key: String(row.item_key || '').trim(),
            itemId: row.item_id ? String(row.item_id).trim() : null,
            source: row.item_source === 'native' ? 'native' : 'custom',
            variation: row.variation ? String(row.variation).trim() : '',
            updatedAt: row.updated_at || null,
        })).filter((b) => b.slotIndex >= 4 && b.slotIndex <= 8 && b.key);
    }

    async function saveRadialBinding(characterId, slotIndex, binding = {}) {
        const cid = Number(characterId);
        const slot = Math.trunc(Number(slotIndex));
        if (!Number.isSafeInteger(cid) || cid <= 0) return null;
        if (!Number.isInteger(slot) || slot < 4 || slot > 8) {
            throw new RangeError('Slot radial livre inválido (use 4..8).');
        }
        const key = String(binding.key || '').trim().slice(0, 160);
        if (!key) {
            await clearRadialBinding(cid, slot);
            return null;
        }
        const itemId = binding.itemId ? String(binding.itemId).trim().slice(0, 128) : null;
        const source = binding.source === 'native' ? 'native' : 'custom';
        const variation = binding.variation ? String(binding.variation).trim().slice(0, 64) : '';
        await ensureReady();
        const record = {
            slotIndex: slot,
            key,
            itemId,
            source,
            variation,
            updatedAt: new Date().toISOString(),
        };
        if (!mysql || typeof mysql.query !== 'function') {
            if (!memoryRadialBindings.has(cid)) memoryRadialBindings.set(cid, new Map());
            memoryRadialBindings.get(cid).set(slot, record);
            return { ...record };
        }
        await mysql.query(
            `INSERT INTO viccs_radial_bindings (character_id, slot_index, item_key, item_id, item_source, variation)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                item_key = VALUES(item_key),
                item_id = VALUES(item_id),
                item_source = VALUES(item_source),
                variation = VALUES(variation),
                updated_at = CURRENT_TIMESTAMP`,
            [cid, slot, key, itemId, source, variation || null],
        );
        return record;
    }

    async function clearRadialBinding(characterId, slotIndex) {
        const cid = Number(characterId);
        const slot = Math.trunc(Number(slotIndex));
        if (!Number.isSafeInteger(cid) || cid <= 0) return false;
        if (!Number.isInteger(slot) || slot < 4 || slot > 8) return false;
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const mem = memoryRadialBindings.get(cid);
            if (!mem) return false;
            return mem.delete(slot);
        }
        await mysql.query(
            'DELETE FROM viccs_radial_bindings WHERE character_id = ? AND slot_index = ?',
            [cid, slot],
        );
        return true;
    }

    async function getHubPreferences(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) {
            return { pinnedDestinations: [], lastDestination: null };
        }
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const mem = memoryHubPreferences.get(cid);
            return mem
                ? { pinnedDestinations: [...mem.pinnedDestinations], lastDestination: mem.lastDestination }
                : { pinnedDestinations: [], lastDestination: null };
        }
        const rows = await mysql.query(
            'SELECT pinned_destinations, last_destination FROM viccs_hub_preferences WHERE character_id = ? LIMIT 1',
            [cid],
        );
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row) return { pinnedDestinations: [], lastDestination: null };
        let pinned = [];
        try {
            const parsed = typeof row.pinned_destinations === 'string'
                ? JSON.parse(row.pinned_destinations || '[]')
                : (Array.isArray(row.pinned_destinations) ? row.pinned_destinations : []);
            if (Array.isArray(parsed)) {
                pinned = parsed.map((id) => String(id || '').trim()).filter(Boolean).slice(0, 12);
            }
        } catch (_) {
            pinned = [];
        }
        return {
            pinnedDestinations: pinned,
            lastDestination: row.last_destination ? String(row.last_destination).slice(0, 64) : null,
        };
    }

    async function saveHubLastDestination(characterId, destinationId) {
        const cid = Number(characterId);
        const dest = destinationId ? String(destinationId).trim().slice(0, 64) : null;
        if (!Number.isSafeInteger(cid) || cid <= 0) return false;
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const prev = memoryHubPreferences.get(cid) || { pinnedDestinations: [], lastDestination: null };
            memoryHubPreferences.set(cid, { ...prev, lastDestination: dest });
            return true;
        }
        await mysql.query(
            `INSERT INTO viccs_hub_preferences (character_id, last_destination)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE last_destination = VALUES(last_destination), updated_at = CURRENT_TIMESTAMP`,
            [cid, dest],
        );
        return true;
    }

    async function createProblemReport({ characterId, accountId = null, category, body, locationLabel = null }) {
        const cid = Number(characterId);
        const aid = accountId !== null && accountId !== undefined && Number.isSafeInteger(Number(accountId)) && Number(accountId) > 0
            ? Number(accountId)
            : null;
        const cat = String(category || 'other').trim().slice(0, 32);
        const text = String(body || '').trim().slice(0, 1000);
        const loc = locationLabel ? String(locationLabel).trim().slice(0, 128) : null;
        if (!Number.isSafeInteger(cid) || cid <= 0 || !text) {
            throw new TypeError('Relato inválido.');
        }
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const entry = {
                id: nextReportId++,
                characterId: cid,
                accountId: aid,
                category: cat,
                body: text,
                locationLabel: loc,
                status: 'open',
                createdAt: new Date().toISOString(),
            };
            memoryProblemReports.push(entry);
            return entry;
        }
        const res = await mysql.query(
            `INSERT INTO viccs_problem_reports (character_id, account_id, category, body, location_label, status)
             VALUES (?, ?, ?, ?, ?, 'open')`,
            [cid, aid, cat, text, loc],
        );
        const insertId = Number(res?.insertId || res?.[0]?.insertId || 0) || null;
        return {
            id: insertId,
            characterId: cid,
            accountId: aid,
            category: cat,
            body: text,
            locationLabel: loc,
            status: 'open',
        };
    }

    async function listCrosshairPresets(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return [];
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            return Array.from(getMemoryCrosshairMap(cid).values()).map((r) => ({ ...r, config: { ...r.config } }));
        }
        const rows = await mysql.query(
            `SELECT preset_id, name, is_active, config_json, updated_at
             FROM viccs_crosshair_presets
             WHERE character_id = ?
             ORDER BY is_active DESC, id ASC`,
            [cid],
        );
        return (Array.isArray(rows) ? rows : []).map((row) => {
            let cfg = {};
            try { cfg = typeof row.config_json === 'string' ? JSON.parse(row.config_json || '{}') : (row.config_json || {}); } catch (_) {}
            return {
                presetId: String(row.preset_id),
                name: String(row.name || 'Mira'),
                isActive: Boolean(Number(row.is_active) || row.is_active === true),
                config: cfg,
                updatedAt: row.updated_at || null,
            };
        });
    }

    async function upsertCrosshairPreset(characterId, { presetId, name, isActive = true, config = {} } = {}) {
        const cid = Number(characterId);
        const pid = String(presetId || '').trim().slice(0, 48);
        const cleanName = String(name || 'Mira').trim().slice(0, 48);
        if (!Number.isSafeInteger(cid) || cid <= 0 || !pid) throw new TypeError('Preset de crosshair inválido.');
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const map = getMemoryCrosshairMap(cid);
            if (isActive) {
                for (const entry of map.values()) entry.isActive = false;
            }
            const next = {
                presetId: pid,
                name: cleanName,
                isActive: Boolean(isActive),
                config: { ...(config || {}) },
                updatedAt: new Date().toISOString(),
            };
            map.set(pid, next);
            return next;
        }
        if (isActive) {
            await mysql.query('UPDATE viccs_crosshair_presets SET is_active = 0 WHERE character_id = ?', [cid]);
        }
        await mysql.query(
            `INSERT INTO viccs_crosshair_presets (character_id, preset_id, name, is_active, config_json)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                name = VALUES(name),
                is_active = VALUES(is_active),
                config_json = VALUES(config_json)`,
            [cid, pid, cleanName, isActive ? 1 : 0, JSON.stringify(config || {})],
        );
        return { presetId: pid, name: cleanName, isActive: Boolean(isActive), config: { ...(config || {}) } };
    }

    async function activateCrosshairPreset(characterId, presetId) {
        const cid = Number(characterId);
        const pid = String(presetId || '').trim().slice(0, 48);
        if (!Number.isSafeInteger(cid) || cid <= 0 || !pid) return false;
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const map = getMemoryCrosshairMap(cid);
            if (!map.has(pid)) return false;
            for (const entry of map.values()) entry.isActive = entry.presetId === pid;
            return true;
        }
        await mysql.query('UPDATE viccs_crosshair_presets SET is_active = 0 WHERE character_id = ?', [cid]);
        await mysql.query('UPDATE viccs_crosshair_presets SET is_active = 1 WHERE character_id = ? AND preset_id = ?', [cid, pid]);
        return true;
    }

    async function deleteCrosshairPreset(characterId, presetId) {
        const cid = Number(characterId);
        const pid = String(presetId || '').trim().slice(0, 48);
        if (!Number.isSafeInteger(cid) || cid <= 0 || !pid) return false;
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            return getMemoryCrosshairMap(cid).delete(pid);
        }
        await mysql.query('DELETE FROM viccs_crosshair_presets WHERE character_id = ? AND preset_id = ?', [cid, pid]);
        return true;
    }

    async function getSystemPrefs(characterId) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return {};
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const mem = memoryHubPreferences.get(cid);
            return mem?.systemPrefs && typeof mem.systemPrefs === 'object' ? { ...mem.systemPrefs } : {};
        }
        const rows = await mysql.query(
            'SELECT system_prefs_json FROM viccs_hub_preferences WHERE character_id = ? LIMIT 1',
            [cid],
        );
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row?.system_prefs_json) return {};
        try {
            const parsed = typeof row.system_prefs_json === 'string'
                ? JSON.parse(row.system_prefs_json || '{}')
                : row.system_prefs_json;
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) {
            return {};
        }
    }

    async function saveSystemPrefs(characterId, prefs = {}) {
        const cid = Number(characterId);
        if (!Number.isSafeInteger(cid) || cid <= 0) return false;
        const safeObj = prefs && typeof prefs === 'object' ? prefs : {};
        await ensureReady();
        if (!mysql || typeof mysql.query !== 'function') {
            const prev = memoryHubPreferences.get(cid) || { pinnedDestinations: [], lastDestination: null };
            memoryHubPreferences.set(cid, { ...prev, systemPrefs: { ...safeObj } });
            return true;
        }
        await mysql.query(
            `INSERT INTO viccs_hub_preferences (character_id, system_prefs_json)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE system_prefs_json = VALUES(system_prefs_json), updated_at = CURRENT_TIMESTAMP`,
            [cid, JSON.stringify(safeObj)],
        );
        return true;
    }

    return Object.freeze({
        init,
        listLayouts,
        getActiveLayout,
        saveLayoutSlot,
        activateLayoutSlot,
        renameLayoutSlot,
        getInventoryLayout,
        saveInventoryLayout,
        getRadialBindings,
        saveRadialBinding,
        clearRadialBinding,
        getHubPreferences,
        saveHubLastDestination,
        getSystemPrefs,
        saveSystemPrefs,
        createProblemReport,
        listCrosshairPresets,
        upsertCrosshairPreset,
        activateCrosshairPreset,
        deleteCrosshairPreset,
    });
}

module.exports = { createDatabase };

