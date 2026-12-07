// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (MariaDB + JSON Sync)
// Arquivo: server/database.js
// Descrição: Migrations MariaDB (viccs_zones) e sincronia segura
//            para server/data/viccs-zones.json.
// ═══════════════════════════════════════════════════════════════

'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeZoneDefinition, serializeZoneDefinition } = require('../shared/geometry');

function createDatabase({ mysql, logger, dataFilePath = null }) {
    let migrated = false;
    const resolvedDataPath = dataFilePath || path.resolve(process.cwd(), 'data', 'viccs-zones.json');

    async function init() {
        if (!mysql || typeof mysql.migrate !== 'function') {
            logger?.warn?.('[viccs-zones] hmp-mysql indisponível; operando apenas em config JSON.');
            return false;
        }

        await mysql.migrate('viccs-zones', [
            {
                version: 1,
                name: 'create viccs_zones table',
                statements: [
                    `CREATE TABLE IF NOT EXISTS viccs_zones (
                        zone_id VARCHAR(96) NOT NULL PRIMARY KEY,
                        label VARCHAR(160) NOT NULL,
                        zone_type VARCHAR(24) NOT NULL DEFAULT 'poly',
                        enabled TINYINT(1) NOT NULL DEFAULT 1,
                        virtual_world INT NOT NULL DEFAULT 0,
                        floor_id INT NULL DEFAULT NULL,
                        definition_json LONGTEXT NOT NULL,
                        created_by VARCHAR(120) NULL DEFAULT NULL,
                        updated_by VARCHAR(120) NULL DEFAULT NULL,
                        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                        INDEX idx_viccs_zones_enabled (enabled, virtual_world)
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
                ],
            },
        ]);

        migrated = true;
        logger?.info?.('Tabela viccs_zones verificada no MariaDB');
        return true;
    }

    async function listZones() {
        if (!migrated || !mysql?.query) return [];
        const rows = await mysql.query('SELECT * FROM viccs_zones ORDER BY zone_id ASC');
        const zones = [];
        for (const row of (Array.isArray(rows) ? rows : [])) {
            try {
                const parsed = JSON.parse(row.definition_json);
                const normalized = normalizeZoneDefinition(row.zone_id, {
                    ...parsed,
                    label: row.label || parsed.label,
                    type: row.zone_type || parsed.type,
                    enabled: row.enabled !== 0 && row.enabled !== false,
                    virtualWorld: Number(row.virtual_world ?? parsed.virtualWorld ?? 0),
                    floorId: row.floor_id !== undefined ? row.floor_id : parsed.floorId,
                });
                zones.push(normalized);
            } catch (error) {
                logger?.warn?.(`Zona ignorada no banco (${row.zone_id}): ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return zones;
    }

    async function upsertZone(zone, actorName = 'Sistema') {
        if (!migrated || !mysql?.query || !zone?.zoneId) return false;
        const serialized = serializeZoneDefinition(zone);
        const jsonText = JSON.stringify(serialized);
        const floorVal = zone.floorId !== null && zone.floorId !== undefined ? Number(zone.floorId) : null;

        await mysql.query(
            `INSERT INTO viccs_zones (
                zone_id, label, zone_type, enabled, virtual_world, floor_id,
                definition_json, created_by, updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                label = VALUES(label),
                zone_type = VALUES(zone_type),
                enabled = VALUES(enabled),
                virtual_world = VALUES(virtual_world),
                floor_id = VALUES(floor_id),
                definition_json = VALUES(definition_json),
                updated_by = VALUES(updated_by)`,
            [
                String(zone.zoneId),
                String(zone.label || zone.zoneId),
                String(zone.type || 'poly'),
                zone.enabled !== false ? 1 : 0,
                Number(zone.virtualWorld) || 0,
                floorVal,
                jsonText,
                String(actorName || 'Sistema').slice(0, 120),
                String(actorName || 'Sistema').slice(0, 120),
            ],
        );
        return true;
    }

    async function deleteZone(zoneId) {
        if (!migrated || !mysql?.query || !zoneId) return false;
        await mysql.query('DELETE FROM viccs_zones WHERE zone_id = ?', [String(zoneId)]);
        return true;
    }

    /**
     * Sincroniza o estado completo de zonas para server/data/viccs-zones.json (escrita atômica).
     */
    function exportZonesToDataFile(zonesMap, baseConfig = {}, targetPath = resolvedDataPath) {
        if (!targetPath) return false;
        try {
            let current = {};
            if (fs.existsSync(targetPath)) {
                try {
                    current = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
                } catch (_) {
                    current = {};
                }
            }

            const serializedZones = {};
            const entries = zonesMap instanceof Map ? Array.from(zonesMap.values()) : Object.values(zonesMap || {});
            entries.sort((a, b) => String(a.zoneId).localeCompare(String(b.zoneId)));
            for (const zone of entries) {
                if (!zone?.zoneId) continue;
                serializedZones[zone.zoneId] = serializeZoneDefinition(zone);
            }

            const payload = {
                $schema: current.$schema || baseConfig.$schema || 'viccs-config',
                $resource: current.$resource || baseConfig.$resource || 'viccs-zones',
                $version: current.$version || baseConfig.$version || '1.1.0',
                $description: current.$description || baseConfig.$description || 'Configuração das zonas espaciais, banners cinematográficos e spawners procedurais',
                featureToggles: current.featureToggles || baseConfig.featureToggles || {},
                engine: current.engine || baseConfig.engine || {},
                zones: serializedZones,
            };

            const dir = path.dirname(targetPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            const tmpPath = `${targetPath}.tmp`;
            fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 4)}\n`, 'utf8');
            fs.renameSync(tmpPath, targetPath);
            return true;
        } catch (error) {
            logger?.warn?.(`Falha ao exportar viccs-zones.json: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    return {
        init,
        isReady: () => migrated,
        listZones,
        upsertZone,
        deleteZone,
        exportZonesToDataFile,
    };
}

module.exports = { createDatabase };

