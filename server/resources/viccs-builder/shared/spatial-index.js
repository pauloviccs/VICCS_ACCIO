// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Spatial Hash Index
// Arquivo: server/spatial-index.js
// Descrição: Grade espacial 2D (por mapa + virtualWorld + célula)
//            para streaming otimizado de props e NPCs por proximidade.
// ═══════════════════════════════════════════════════════════════

'use strict';

class BuilderSpatialIndex {
    /**
     * @param {object} options
     * @param {number} [options.cellSizeCm=10000] - Largura da célula em cm
     */
    constructor(options = {}) {
        this.cellSizeCm = Math.max(1000, Number(options.cellSizeCm) || 10000);
        this.cells = new Map();
        this.itemCells = new Map();
    }

    getCellCoords(x, y) {
        return {
            cx: Math.floor(Number(x || 0) / this.cellSizeCm),
            cy: Math.floor(Number(y || 0) / this.cellSizeCm),
        };
    }

    makeCellKey(mapId, virtualWorld, cx, cy) {
        const m = String(mapId || 'Overland').trim() || 'Overland';
        const vw = Math.max(0, Math.trunc(Number(virtualWorld) || 0));
        return `${m}|${vw}|${cx}|${cy}`;
    }

    cellKeyForRecord(rec) {
        const pos = rec?.position || { x: 0, y: 0 };
        const { cx, cy } = this.getCellCoords(pos.x, pos.y);
        return this.makeCellKey(rec?.map || rec?.mapId || 'Overland', rec?.virtualWorld || 0, cx, cy);
    }

    upsert(itemKey, kind, record) {
        const fullKey = `${kind}:${itemKey}`;
        const nextCellKey = this.cellKeyForRecord(record);
        const prevCellKey = this.itemCells.get(fullKey);

        if (prevCellKey && prevCellKey !== nextCellKey) {
            const prevSet = this.cells.get(prevCellKey);
            if (prevSet) {
                prevSet.delete(fullKey);
                if (prevSet.size === 0) this.cells.delete(prevCellKey);
            }
        }

        let bucket = this.cells.get(nextCellKey);
        if (!bucket) {
            bucket = new Set();
            this.cells.set(nextCellKey, bucket);
        }
        bucket.add(fullKey);
        this.itemCells.set(fullKey, nextCellKey);
        return nextCellKey;
    }

    remove(itemKey, kind) {
        const fullKey = `${kind}:${itemKey}`;
        const cellKey = this.itemCells.get(fullKey);
        if (!cellKey) return false;
        const bucket = this.cells.get(cellKey);
        if (bucket) {
            bucket.delete(fullKey);
            if (bucket.size === 0) this.cells.delete(cellKey);
        }
        this.itemCells.delete(fullKey);
        return true;
    }

    countInCell(cellKey, kindFilter = null) {
        const bucket = this.cells.get(cellKey);
        if (!bucket) return 0;
        if (!kindFilter) return bucket.size;
        const prefix = `${kindFilter}:`;
        let n = 0;
        for (const k of bucket) {
            if (k.startsWith(prefix)) n++;
        }
        return n;
    }

    queryCellKeysNear(position, mapId, virtualWorld, radiusCm) {
        const r = Math.max(this.cellSizeCm, Number(radiusCm) || this.cellSizeCm);
        const reach = Math.ceil(r / this.cellSizeCm);
        const { cx, cy } = this.getCellCoords(position?.x || 0, position?.y || 0);
        const keys = [];
        for (let dx = -reach; dx <= reach; dx++) {
            for (let dy = -reach; dy <= reach; dy++) {
                const key = this.makeCellKey(mapId, virtualWorld, cx + dx, cy + dy);
                if (this.cells.has(key)) {
                    keys.push(key);
                }
            }
        }
        return keys;
    }

    getItemsInCell(cellKey) {
        const bucket = this.cells.get(cellKey);
        if (!bucket) return [];
        const out = [];
        for (const entry of bucket) {
            const sep = entry.indexOf(':');
            if (sep <= 0) continue;
            out.push({
                kind: entry.slice(0, sep),
                id: entry.slice(sep + 1),
            });
        }
        return out;
    }

    stats() {
        return {
            cellSizeCm: this.cellSizeCm,
            totalCells: this.cells.size,
            totalIndexed: this.itemCells.size,
        };
    }
}

module.exports = {
    BuilderSpatialIndex,
};

