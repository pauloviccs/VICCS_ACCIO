// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Custom Map Blips Persistence & Sync Store (Admin F4)
// Arquivo: server/blips-store.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');

const BLIP_ICONS = Object.freeze([
    { id: 'quest', category: 'quest', label: 'Missão / Evento', image: 'blip_quest.png', color: '#f5c451' },
    { id: 'shop', category: 'shop', label: 'Loja / Comércio', image: 'blip_shop.png', color: '#5eead4' },
    { id: 'travel', category: 'travel', label: 'Chama de Flu / Viagem', image: 'blip_travel.png', color: '#34d399' },
    { id: 'danger', category: 'danger', label: 'Masmorra / Perigo', image: 'blip_danger.png', color: '#f87171' },
    { id: 'landmark', category: 'landmark', label: 'Ponto de Interesse / Marco', image: 'blip_landmark.png', color: '#d4af37' },
    { id: 'house', category: 'house', label: 'Casa / Salão Comunal', image: 'blip_house.png', color: '#60a5fa' },
    { id: 'wand', category: 'magic', label: 'Magia / Segredo Arcano', image: 'blip_magic.png', color: '#c084fc' },
    { id: 'potion', category: 'potion', label: 'Poção / Herbologia', image: 'blip_potion.png', color: '#a3e635' },
    { id: 'bank', category: 'shop', label: 'Banco / Gringotts', image: 'blip_shop.png', color: '#facc15' },
    { id: 'star', category: 'quest', label: 'Destaque / Evento Especial', image: 'blip_quest.png', color: '#f5c451' },
    { id: 'flag', category: 'landmark', label: 'Bandeira / Território', image: 'blip_landmark.png', color: '#e6c675' },
    { id: 'scroll', category: 'magic', label: 'Pergaminho / Relíquia', image: 'blip_magic.png', color: '#c084fc' },
    { id: 'broom', category: 'travel', label: 'Voo / Quadribol', image: 'blip_travel.png', color: '#38bdf8' },
]);

const VALID_ICON_IDS = new Set(BLIP_ICONS.map((i) => i.id));
const VALID_BLIP_CATEGORIES = new Set(['quest', 'shop', 'travel', 'danger', 'landmark', 'house', 'magic', 'potion']);

function inferBlipCategory(rawCat, iconId) {
    const cleanCat = cleanString(rawCat || '', 32).toLowerCase();
    if (VALID_BLIP_CATEGORIES.has(cleanCat)) return cleanCat;
    const match = BLIP_ICONS.find((i) => i.id === iconId);
    return match?.category || 'landmark';
}

function cleanString(value, maxLen = 120) {
    return String(value ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function normalizeHexColor(value, fallback = '#f5c451') {
    const raw = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
    return fallback;
}

function normalizeBlipId(rawId, fallbackLabel = '') {
    const src = cleanString(rawId || '', 64)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
    if (src.length >= 2) return src.slice(0, 64);
    const lblSlug = cleanString(fallbackLabel || '', 32)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    const suffix = Date.now().toString(36);
    return (lblSlug ? `${lblSlug}_${suffix}` : `blip_${suffix}`).slice(0, 64);
}

function normalizeAudience(value) {
    const raw = cleanString(value || 'all', 48).toLowerCase();
    if (!raw || raw === 'all') return 'all';
    if (raw === 'staff') return 'staff';
    if (/^house:(gryffindor|slytherin|ravenclaw|hufflepuff)$/.test(raw)) return raw;
    if (/^group:[a-z0-9_-]{2,32}$/.test(raw)) return raw;
    return 'all';
}

function normalizeMapBlipInput(raw = {}, actorName = 'Staff') {
    if (!raw || typeof raw !== 'object') {
        return { ok: false, reason: 'Dados do blip inválidos.' };
    }
    const label = cleanString(raw.label || '', 64);
    if (!label || label.length < 2) {
        return { ok: false, reason: 'Informe um título para o blip (mínimo 2 caracteres).' };
    }

    const px = Number(raw.position?.x ?? raw.x);
    const py = Number(raw.position?.y ?? raw.y);
    const pz = Number(raw.position?.z ?? raw.z);
    if (!Number.isFinite(px) || !Number.isFinite(py)) {
        return { ok: false, reason: 'Coordenadas X e Y válidas são obrigatórias.' };
    }

    const rawIcon = cleanString(raw.icon || 'landmark', 24).toLowerCase();
    const icon = VALID_ICON_IDS.has(rawIcon) ? rawIcon : 'landmark';
    const category = inferBlipCategory(raw.category, icon);
    const areaId = cleanString(raw.areaId || 'Overland', 80) || 'Overland';
    const radiusCm = Math.max(0, Math.min(50000, Math.round(Number(raw.radiusCm) || 0)));

    const blip = {
        id: normalizeBlipId(raw.id, label),
        label,
        description: cleanString(raw.description || '', 220),
        category,
        icon,
        color: normalizeHexColor(raw.color, '#f5c451'),
        areaId,
        position: {
            x: Math.round(px * 100) / 100,
            y: Math.round(py * 100) / 100,
            z: Number.isFinite(pz) ? Math.round(pz * 100) / 100 : 0,
        },
        radiusCm,
        audience: normalizeAudience(raw.audience),
        enabled: raw.enabled !== false,
        createdBy: cleanString(raw.createdBy || actorName || 'Staff', 64) || 'Staff',
        updatedAt: Date.now(),
    };

    return { ok: true, value: blip };
}

function rowToBlip(row) {
    if (!row || typeof row !== 'object') return null;
    const norm = normalizeMapBlipInput({
        id: row.id,
        label: row.label,
        description: row.description,
        category: row.category,
        icon: row.icon,
        color: row.color,
        areaId: row.area_id ?? row.areaId,
        position: row.position || { x: row.x, y: row.y, z: row.z },
        radiusCm: row.radius_cm ?? row.radiusCm,
        audience: row.audience,
        enabled: row.enabled === undefined ? true : Boolean(Number(row.enabled ?? 1)),
        createdBy: row.created_by ?? row.createdBy,
    });
    if (!norm.ok) return null;
    return {
        ...norm.value,
        updatedAt: Number(row.updated_at || row.updatedAt || Date.now()),
    };
}

function createBlipsStore({
    getMysql,
    getBlipsApi,
    eventsRef,
    listOnlinePlayers,
    isStaffPlayer,
    dataFilePath,
    logger,
} = {}) {
    const filePath = dataFilePath || path.resolve(__dirname, '../../../data/viccs-admin-blips.json');
    const byId = new Map();
    let dbReady = false;

    function readJsonFallback() {
        try {
            if (!fs.existsSync(filePath)) return [];
            const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            const list = Array.isArray(parsed?.blips) ? parsed.blips : (Array.isArray(parsed) ? parsed : []);
            return list.map(rowToBlip).filter(Boolean);
        } catch (err) {
            logger?.warn?.(`Erro ao ler fallback JSON de blips: ${err instanceof Error ? err.message : String(err)}`);
            return [];
        }
    }

    function writeJsonFallback() {
        try {
            const dir = path.dirname(filePath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify({ blips: Array.from(byId.values()) }, null, 2), 'utf8');
            fs.renameSync(tmp, filePath);
        } catch (err) {
            logger?.warn?.(`Erro ao salvar JSON de blips: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    async function resolveNativeAudience(audience) {
        const aud = String(audience || 'all').toLowerCase();
        if (aud === 'all' || !aud) return 'all';
        if (aud.startsWith('house:')) return { houses: [aud.slice(6)] };
        if (aud.startsWith('group:')) return { groups: [aud.slice(6)] };
        if (aud === 'staff' && typeof listOnlinePlayers === 'function' && typeof isStaffPlayer === 'function') {
            const matched = [];
            for (const p of listOnlinePlayers() || []) {
                try {
                    if (await isStaffPlayer(p)) matched.push(p);
                } catch (_) { }
            }
            return matched;
        }
        return 'all';
    }

    async function syncNativeMarkers() {
        const blipsApi = getBlipsApi?.();
        if (!blipsApi?.markers?.upsert) return;
        for (const blip of byId.values()) {
            const markerId = `admin_blip_${blip.id}`;
            if (!blip.enabled) {
                try { await blipsApi.markers.remove?.(markerId); } catch (_) { }
                continue;
            }
            try {
                const audience = await resolveNativeAudience(blip.audience);
                if (Array.isArray(audience) && audience.length === 0) {
                    await blipsApi.markers.remove?.(markerId);
                    continue;
                }
                await blipsApi.markers.upsert({
                    resource: 'viccs-admin',
                    id: markerId,
                    kind: 'marker',
                    position: blip.position,
                    areaId: blip.areaId || 'Overland',
                    virtualWorld: 0,
                    label: blip.label,
                    icon: 'UI_T_MiniMap_Waypoint',
                    showOnHud: true,
                    showDistance: true,
                    ttl: 0,
                    audience,
                });
            } catch (_) { }
        }
    }

    function broadcastUpdate() {
        const currentBlips = list();
        try {
            eventsRef?.emit?.('viccs:map:customBlipsUpdated', { blips: currentBlips });
        } catch (_) { }
        void syncNativeMarkers();
    }

    async function init() {
        const mysql = getMysql?.();
        const jsonEntries = readJsonFallback();
        for (const entry of jsonEntries) {
            byId.set(entry.id, entry);
        }

        if (mysql?.migrate && mysql?.query) {
            try {
                await mysql.migrate('viccs-admin-blips', [
                    {
                        version: 1,
                        name: 'create_viccs_map_blips',
                        statements: [
                            `CREATE TABLE IF NOT EXISTS viccs_map_blips (
                                id VARCHAR(64) PRIMARY KEY,
                                label VARCHAR(80) NOT NULL,
                                description VARCHAR(240) NOT NULL DEFAULT '',
                                icon VARCHAR(32) NOT NULL DEFAULT 'landmark',
                                color VARCHAR(16) NOT NULL DEFAULT '#f5c451',
                                area_id VARCHAR(80) NOT NULL DEFAULT 'Overland',
                                x DOUBLE NOT NULL,
                                y DOUBLE NOT NULL,
                                z DOUBLE NOT NULL DEFAULT 0,
                                radius_cm INT NOT NULL DEFAULT 0,
                                audience VARCHAR(48) NOT NULL DEFAULT 'all',
                                enabled TINYINT(1) NOT NULL DEFAULT 1,
                                created_by VARCHAR(64) NOT NULL DEFAULT 'Staff',
                                updated_at BIGINT NOT NULL DEFAULT 0
                            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
                        ],
                    },
                    {
                        version: 2,
                        name: 'add_viccs_map_blips_category',
                        statements: [
                            `ALTER TABLE viccs_map_blips ADD COLUMN category VARCHAR(32) NOT NULL DEFAULT 'landmark' AFTER description`,
                        ],
                    },
                ]);

                const rows = await mysql.query('SELECT * FROM viccs_map_blips ORDER BY updated_at DESC');
                if (Array.isArray(rows) && rows.length > 0) {
                    byId.clear();
                    for (const r of rows) {
                        const blip = rowToBlip(r);
                        if (blip) byId.set(blip.id, blip);
                    }
                    writeJsonFallback();
                } else if (jsonEntries.length > 0) {
                    for (const entry of jsonEntries) {
                        await persistToDb(mysql, entry);
                    }
                }
                dbReady = true;
            } catch (err) {
                logger?.warn?.(`Fallback JSON ativo para blips do mapa (${err instanceof Error ? err.message : String(err)})`);
            }
        }

        broadcastUpdate();
        return list().length;
    }

    async function persistToDb(mysql, blip) {
        if (!mysql?.query) return;
        await mysql.query(
            `INSERT INTO viccs_map_blips (id, label, description, category, icon, color, area_id, x, y, z, radius_cm, audience, enabled, created_by, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               label = VALUES(label),
               description = VALUES(description),
               category = VALUES(category),
               icon = VALUES(icon),
               color = VALUES(color),
               area_id = VALUES(area_id),
               x = VALUES(x),
               y = VALUES(y),
               z = VALUES(z),
               radius_cm = VALUES(radius_cm),
               audience = VALUES(audience),
               enabled = VALUES(enabled),
               created_by = VALUES(created_by),
               updated_at = VALUES(updated_at)`,
            [
                blip.id,
                blip.label,
                blip.description,
                blip.category,
                blip.icon,
                blip.color,
                blip.areaId,
                blip.position.x,
                blip.position.y,
                blip.position.z,
                blip.radiusCm,
                blip.audience,
                blip.enabled ? 1 : 0,
                blip.createdBy,
                blip.updatedAt,
            ],
        );
    }

    function list() {
        return Array.from(byId.values()).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
    }

    async function upsert(raw, actorName = 'Staff') {
        const norm = normalizeMapBlipInput(raw, actorName);
        if (!norm.ok) return norm;
        const blip = norm.value;
        byId.set(blip.id, blip);
        writeJsonFallback();
        const mysql = getMysql?.();
        if (dbReady && mysql?.query) {
            try { await persistToDb(mysql, blip); } catch (_) { }
        }
        broadcastUpdate();
        return { ok: true, blip, blips: list() };
    }

    async function remove(rawId) {
        const id = cleanString(rawId, 64);
        if (!id || !byId.has(id)) {
            return { ok: false, reason: 'Blip não encontrado.' };
        }
        byId.delete(id);
        writeJsonFallback();
        const mysql = getMysql?.();
        if (dbReady && mysql?.query) {
            try { await mysql.query('DELETE FROM viccs_map_blips WHERE id = ?', [id]); } catch (_) { }
        }
        const blipsApi = getBlipsApi?.();
        if (blipsApi?.markers?.remove) {
            try { await blipsApi.markers.remove(`admin_blip_${id}`); } catch (_) { }
        }
        broadcastUpdate();
        return { ok: true, removedId: id, blips: list() };
    }

    return {
        init,
        list,
        upsert,
        remove,
        syncNativeMarkers,
        BLIP_ICONS,
    };
}

module.exports = {
    BLIP_ICONS,
    VALID_BLIP_CATEGORIES,
    inferBlipCategory,
    normalizeMapBlipInput,
    createBlipsStore,
};
