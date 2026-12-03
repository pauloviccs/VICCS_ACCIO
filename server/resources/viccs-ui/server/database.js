// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Custom HUD Layout Persistence (MariaDB / Memory)
// Arquivo: server/database.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const { HUD_LAYOUT_MAX_SLOTS, normalizeHudLayout, normalizeHudSlotName } = require('./service');

function createDatabase({ mysql, logger } = {}) {
    let migrated = false;
    const memoryLayouts = new Map();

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
        ]);
        migrated = true;
        logger?.info?.('Tabela viccs_hud_layouts verificada');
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

    return Object.freeze({
        init,
        listLayouts,
        getActiveLayout,
        saveLayoutSlot,
        activateLayoutSlot,
        renameLayoutSlot,
    });
}

module.exports = { createDatabase };

