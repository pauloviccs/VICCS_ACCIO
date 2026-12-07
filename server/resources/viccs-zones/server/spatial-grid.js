// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Spatial Hash Grid 2D)
// Arquivo: server/spatial-grid.js
// Descrição: Grade espacial O(1) por célula para filtragem rápida
//            de zonas próximas e hibernação por proximidade.
// ═══════════════════════════════════════════════════════════════

'use strict';

const { computeZoneBounds } = require('../shared/geometry');

class SpatialHashGrid {
    /**
     * @param {number} [cellSizeUnits=5000] - Tamanho da célula em unidades Unreal/cm
     */
    constructor(cellSizeUnits = 5000) {
        this.cellSize = Math.max(500, Math.min(50000, Number(cellSizeUnits) || 5000));
        this.cells = new Map();
        this.zoneKeys = new Map();
        this.zones = new Map();
    }

    /**
     * Converte coordenada escalar para índice de célula.
     * @param {number} coord
     * @returns {number}
     */
    toCellCoord(coord) {
        return Math.floor((Number(coord) || 0) / this.cellSize);
    }

    /**
     * Gera chave única de célula incluindo Virtual World.
     * @param {number} virtualWorld
     * @param {number} cx
     * @param {number} cy
     * @returns {string}
     */
    makeKey(virtualWorld, cx, cy) {
        return `${Number(virtualWorld) || 0}:${cx}:${cy}`;
    }

    /**
     * Insere ou atualiza uma zona normalizada na grade espacial.
     * @param {object} zone
     */
    upsertZone(zone) {
        if (!zone || !zone.zoneId) return;
        this.removeZone(zone.zoneId);

        if (zone.enabled === false) return;
        const bounds = zone._bounds || computeZoneBounds(zone);
        if (!bounds) return;

        const vw = Number.isSafeInteger(Number(zone.virtualWorld)) ? Number(zone.virtualWorld) : 0;
        const minCx = this.toCellCoord(bounds.minX);
        const maxCx = this.toCellCoord(bounds.maxX);
        const minCy = this.toCellCoord(bounds.minY);
        const maxCy = this.toCellCoord(bounds.maxY);

        const keys = [];
        for (let cx = minCx; cx <= maxCx; cx += 1) {
            for (let cy = minCy; cy <= maxCy; cy += 1) {
                const key = this.makeKey(vw, cx, cy);
                let bucket = this.cells.get(key);
                if (!bucket) {
                    bucket = new Set();
                    this.cells.set(key, bucket);
                }
                bucket.add(zone.zoneId);
                keys.push(key);
            }
        }

        this.zoneKeys.set(zone.zoneId, keys);
        this.zones.set(zone.zoneId, zone);
    }

    /**
     * Remove uma zona da grade espacial.
     * @param {string} zoneId
     * @returns {boolean}
     */
    removeZone(zoneId) {
        const keys = this.zoneKeys.get(zoneId);
        if (!keys) {
            this.zones.delete(zoneId);
            return false;
        }
        for (const key of keys) {
            const bucket = this.cells.get(key);
            if (bucket) {
                bucket.delete(zoneId);
                if (bucket.size === 0) {
                    this.cells.delete(key);
                }
            }
        }
        this.zoneKeys.delete(zoneId);
        this.zones.delete(zoneId);
        return true;
    }

    /**
     * Reconstrói toda a grade a partir de uma coleção de zonas.
     * @param {Map<string, object>|Array<object>} zonesCollection
     */
    rebuild(zonesCollection) {
        this.clear();
        if (!zonesCollection) return;
        const iterable = zonesCollection instanceof Map ? zonesCollection.values() : zonesCollection;
        for (const zone of iterable) {
            this.upsertZone(zone);
        }
    }

    clear() {
        this.cells.clear();
        this.zoneKeys.clear();
        this.zones.clear();
    }

    /**
     * Consulta zonas candidatas na célula exata do ponto (O(1)).
     * @param {number} x
     * @param {number} y
     * @param {number} [virtualWorld=0]
     * @returns {Array<object>}
     */
    queryPoint(x, y, virtualWorld = 0) {
        const cx = this.toCellCoord(x);
        const cy = this.toCellCoord(y);
        const key = this.makeKey(virtualWorld, cx, cy);
        const bucket = this.cells.get(key);
        if (!bucket || bucket.size === 0) return [];

        const results = [];
        for (const zoneId of bucket) {
            const z = this.zones.get(zoneId);
            if (z) results.push(z);
        }
        return results;
    }

    /**
     * Consulta zonas na célula atual e células adjacentes (para hibernação por proximidade).
     * @param {number} x
     * @param {number} y
     * @param {number} [virtualWorld=0]
     * @param {number} [radiusCells=1]
     * @returns {Array<object>}
     */
    queryNearby(x, y, virtualWorld = 0, radiusCells = 1) {
        const cx = this.toCellCoord(x);
        const cy = this.toCellCoord(y);
        const r = Math.max(0, Math.min(4, Math.trunc(Number(radiusCells) || 0)));
        const seen = new Set();
        const results = [];

        for (let dx = -r; dx <= r; dx += 1) {
            for (let dy = -r; dy <= r; dy += 1) {
                const bucket = this.cells.get(this.makeKey(virtualWorld, cx + dx, cy + dy));
                if (!bucket) continue;
                for (const zoneId of bucket) {
                    if (seen.has(zoneId)) continue;
                    seen.add(zoneId);
                    const zone = this.zones.get(zoneId);
                    if (zone) results.push(zone);
                }
            }
        }

        return results;
    }

    stats() {
        return {
            cellSize: this.cellSize,
            occupiedCells: this.cells.size,
            indexedZones: this.zones.size,
        };
    }
}

module.exports = { SpatialHashGrid };

