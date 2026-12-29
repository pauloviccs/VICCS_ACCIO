// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Pyramid Tile Layer (Culling + LRU + Progressive)
// Shared between CEF World Map (worldmap/app.js) and Node tests
// Arquivo: ui/worldmap/tile-layer.js
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ViccsWorldMapTileLayer = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DEFAULT_LRU_MAX_ENTRIES = 96;

    function normalizeTilePyramid(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const urlTemplate = String(raw.urlTemplate || '').trim();
        const tileSize = Math.max(64, Math.round(Number(raw.tileSize) || 512));
        const levelsRaw = Array.isArray(raw.levels) ? raw.levels : [];
        if (!urlTemplate || levelsRaw.length === 0) return null;

        const levels = levelsRaw
            .map((lvl, idx) => {
                const z = Number.isFinite(Number(lvl?.z)) ? Math.round(Number(lvl.z)) : idx;
                const cols = Math.max(1, Math.round(Number(lvl?.cols) || 0));
                const rows = Math.max(1, Math.round(Number(lvl?.rows) || 0));
                if (!cols || !rows) return null;
                return {
                    z,
                    cols,
                    rows,
                    width: Math.max(tileSize, Math.round(Number(lvl?.width) || cols * tileSize)),
                    height: Math.max(tileSize, Math.round(Number(lvl?.height) || rows * tileSize)),
                };
            })
            .filter(Boolean)
            .sort((a, b) => a.z - b.z);

        if (levels.length === 0) return null;

        const minZoom = levels[0].z;
        const maxZoom = levels[levels.length - 1].z;
        const maxLvl = levels[levels.length - 1];
        return {
            urlTemplate,
            tileSize,
            minZoom,
            maxZoom,
            width: Math.max(tileSize, Math.round(Number(raw.width) || maxLvl.width)),
            height: Math.max(tileSize, Math.round(Number(raw.height) || maxLvl.height)),
            levels,
        };
    }

    function resolveTileUrl(pyramid, z, col, row) {
        if (!pyramid || !pyramid.urlTemplate) return '';
        return pyramid.urlTemplate
            .replace('{z}', String(z))
            .replace('{x}', String(col))
            .replace('{y}', String(row));
    }

    function makeTileKey(mapId, z, col, row) {
        return `${String(mapId || 'map')}:${z}:${col}:${row}`;
    }

    /**
     * Picks the lowest pyramid level whose native pixel size covers the displayed map box
     * at the active DPR (capped at the highest available level).
     */
    function selectPyramidLevel(pyramid, drawW, drawH, dpr = 1) {
        if (!pyramid || !Array.isArray(pyramid.levels) || pyramid.levels.length === 0) return null;
        const safeDpr = Math.max(1, Math.min(2, Number(dpr) || 1));
        const targetW = Math.max(1, Number(drawW) || 1) * safeDpr;
        const targetH = Math.max(1, Number(drawH) || 1) * safeDpr;
        for (let i = 0; i < pyramid.levels.length; i += 1) {
            const lvl = pyramid.levels[i];
            if (lvl.width >= targetW * 0.96 && lvl.height >= targetH * 0.96) {
                return lvl;
            }
        }
        return pyramid.levels[pyramid.levels.length - 1];
    }

    /**
     * Computes exact visible tile coordinates for a map draw box within the viewport,
     * plus an optional clamped prefetch ring around the visible tiles.
     */
    function computeVisibleTiles(box, level, tileSize, viewportW, viewportH, prefetchRing = 1) {
        if (!box || !level) return { visible: [], prefetch: [] };
        const ts = Math.max(64, Number(tileSize) || 512);
        const drawW = Math.max(1, Number(box.drawW) || 1);
        const drawH = Math.max(1, Number(box.drawH) || 1);
        const vw = Math.max(1, Number(viewportW) || 1);
        const vh = Math.max(1, Number(viewportH) || 1);

        const uMin = Math.max(0, (0 - box.ox) / drawW);
        const uMax = Math.min(1, (vw - box.ox) / drawW);
        const vMin = Math.max(0, (0 - box.oy) / drawH);
        const vMax = Math.min(1, (vh - box.oy) / drawH);

        if (uMax <= 0 || uMin >= 1 || vMax <= 0 || vMin >= 1) {
            return { visible: [], prefetch: [] };
        }

        const c0 = Math.max(0, Math.min(level.cols - 1, Math.floor(uMin * level.cols)));
        const c1 = Math.max(c0, Math.min(level.cols - 1, Math.floor(Math.max(uMin, uMax - 1e-6) * level.cols)));
        const r0 = Math.max(0, Math.min(level.rows - 1, Math.floor(vMin * level.rows)));
        const r1 = Math.max(r0, Math.min(level.rows - 1, Math.floor(Math.max(vMin, vMax - 1e-6) * level.rows)));

        const visible = [];
        for (let r = r0; r <= r1; r += 1) {
            for (let c = c0; c <= c1; c += 1) {
                visible.push({ z: level.z, col: c, row: r, size: ts });
            }
        }

        const prefetch = [];
        const ring = Math.max(0, Math.round(Number(prefetchRing) || 0));
        if (ring > 0) {
            const pc0 = Math.max(0, c0 - ring);
            const pc1 = Math.min(level.cols - 1, c1 + ring);
            const pr0 = Math.max(0, r0 - ring);
            const pr1 = Math.min(level.rows - 1, r1 + ring);
            for (let r = pr0; r <= pr1; r += 1) {
                for (let c = pc0; c <= pc1; c += 1) {
                    if (r >= r0 && r <= r1 && c >= c0 && c <= c1) continue;
                    prefetch.push({ z: level.z, col: c, row: r, size: ts });
                }
            }
        }

        return { visible, prefetch };
    }

    function computeTileDrawRect(box, level, col, row) {
        const tileW = box.drawW / level.cols;
        const tileH = box.drawH / level.rows;
        // Pad by 0.5px on internal seams to prevent hairline sub-pixel gaps in Canvas 2D
        const x = box.ox + col * tileW;
        const y = box.oy + row * tileH;
        const w = col < level.cols - 1 ? tileW + 0.5 : tileW;
        const h = row < level.rows - 1 ? tileH + 0.5 : tileH;
        return { x, y, w, h };
    }

    function isImageReady(img) {
        return Boolean(img && img.complete && Number(img.naturalWidth) > 0 && !img.__wmFailed);
    }

    /**
     * Bounded LRU tile cache. Uses Map insertion order: oldest entries are evicted first
     * while keeping pinned z=0 keys safe from eviction unless explicitly cleared.
     */
    function createTileCache({
        maxEntries = DEFAULT_LRU_MAX_ENTRIES,
        createImage = null,
        onTileLoad = null,
    } = {}) {
        const limit = Math.max(8, Math.round(Number(maxEntries) || DEFAULT_LRU_MAX_ENTRIES));
        const entries = new Map();
        const pinned = new Set();

        const makeImg = () => {
            if (typeof createImage === 'function') return createImage();
            if (typeof Image === 'function') return new Image();
            return null;
        };

        function touch(key, entry) {
            entries.delete(key);
            entries.set(key, entry);
        }

        function evictIfNeeded() {
            if (entries.size <= limit) return;
            for (const key of entries.keys()) {
                if (entries.size <= limit) break;
                if (pinned.has(key)) continue;
                const doomed = entries.get(key);
                entries.delete(key);
                if (doomed && doomed.img) {
                    try { doomed.img.onload = null; doomed.img.onerror = null; } catch (_) { }
                }
            }
        }

        function get(key) {
            const entry = entries.get(key);
            if (!entry) return null;
            touch(key, entry);
            return entry.img;
        }

        function ensure(key, url, { pin = false } = {}) {
            if (!key || !url) return null;
            if (pin) pinned.add(key);
            const existing = entries.get(key);
            if (existing) {
                touch(key, existing);
                return existing.img;
            }
            const img = makeImg();
            if (!img) return null;
            const entry = { key, url, img };
            img.__wmFailed = false;
            img.onload = () => {
                if (typeof onTileLoad === 'function') onTileLoad(key, img);
            };
            img.onerror = () => {
                img.__wmFailed = true;
                if (typeof onTileLoad === 'function') onTileLoad(key, img);
            };
            img.src = url;
            entries.set(key, entry);
            evictIfNeeded();
            return img;
        }

        function clear() {
            for (const entry of entries.values()) {
                if (entry && entry.img) {
                    try { entry.img.onload = null; entry.img.onerror = null; } catch (_) { }
                }
            }
            entries.clear();
            pinned.clear();
        }

        function stats() {
            let loaded = 0;
            let failed = 0;
            for (const entry of entries.values()) {
                if (entry.img?.__wmFailed) failed += 1;
                else if (isImageReady(entry.img)) loaded += 1;
            }
            return { size: entries.size, maxEntries: limit, pinned: pinned.size, loaded, failed };
        }

        return { get, ensure, clear, stats, has: (key) => entries.has(key) };
    }

    function preloadBaseLevel(cache, mapKey, pyramid) {
        if (!cache || !pyramid || !pyramid.levels.length) return 0;
        const baseLvl = pyramid.levels[0];
        let count = 0;
        for (let r = 0; r < baseLvl.rows; r += 1) {
            for (let c = 0; c < baseLvl.cols; c += 1) {
                const key = makeTileKey(mapKey, baseLvl.z, c, r);
                const url = resolveTileUrl(pyramid, baseLvl.z, c, r);
                cache.ensure(key, url, { pin: true });
                count += 1;
            }
        }
        return count;
    }

    /**
     * Progressive renderer:
     * 1) Paints fallbackImage or base z=0 tiles so the map NEVER flashes black.
     * 2) Paints ready tiles from intermediate levels (1 .. targetZ-1).
     * 3) Paints ready tiles from targetZ on top and schedules missing/prefetch tiles.
     */
    function drawTiledMap(ctx, {
        cache,
        mapKey,
        pyramid,
        box,
        viewportW,
        viewportH,
        dpr = 1,
        fallbackImage = null,
        prefetchRing = 1,
    } = {}) {
        if (!ctx || !cache || !pyramid || !box) {
            return { level: null, visibleCount: 0, drawnTargetTiles: 0, fallbackUsed: false, missingTiles: 0 };
        }

        const prevSmooth = ctx.imageSmoothingEnabled;
        const prevQuality = ctx.imageSmoothingQuality;
        if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

        const targetLevel = selectPyramidLevel(pyramid, box.drawW, box.drawH, dpr);
        const targetInfo = computeVisibleTiles(box, targetLevel, pyramid.tileSize, viewportW, viewportH, prefetchRing);

        let fallbackUsed = false;
        let drawnTargetTiles = 0;
        let missingTiles = 0;

        // First guarantee z=0 tiles are requested & pinned as the seamless base
        const baseLevel = pyramid.levels[0];
        let baseComplete = true;
        const baseRects = [];
        for (let r = 0; r < baseLevel.rows; r += 1) {
            for (let c = 0; c < baseLevel.cols; c += 1) {
                const key = makeTileKey(mapKey, baseLevel.z, c, r);
                const img = cache.ensure(key, resolveTileUrl(pyramid, baseLevel.z, c, r), { pin: true });
                const ready = isImageReady(img);
                if (!ready) baseComplete = false;
                baseRects.push({ img, ready, col: c, row: r });
            }
        }

        // If any base tile isn't ready yet, paint the single-file fallback underneath (zero black flash)
        if (!baseComplete && isImageReady(fallbackImage) && typeof ctx.drawImage === 'function') {
            ctx.drawImage(fallbackImage, box.ox, box.oy, box.drawW, box.drawH);
            fallbackUsed = true;
        }

        // Draw every ready base z=0 tile
        for (const item of baseRects) {
            if (!item.ready || typeof ctx.drawImage !== 'function') continue;
            const rect = computeTileDrawRect(box, baseLevel, item.col, item.row);
            ctx.drawImage(item.img, rect.x, rect.y, rect.w, rect.h);
            if (targetLevel.z === baseLevel.z) {
                drawnTargetTiles += 1;
            }
        }

        // Progressive intermediate layers (only draw already-cached tiles to avoid extra traffic)
        if (targetLevel.z > baseLevel.z) {
            for (let i = 1; i < pyramid.levels.length; i += 1) {
                const lvl = pyramid.levels[i];
                if (lvl.z >= targetLevel.z) break;
                const inter = computeVisibleTiles(box, lvl, pyramid.tileSize, viewportW, viewportH, 0);
                for (const t of inter.visible) {
                    const cached = cache.get(makeTileKey(mapKey, lvl.z, t.col, t.row));
                    if (isImageReady(cached) && typeof ctx.drawImage === 'function') {
                        const rect = computeTileDrawRect(box, lvl, t.col, t.row);
                        ctx.drawImage(cached, rect.x, rect.y, rect.w, rect.h);
                        fallbackUsed = true;
                    }
                }
            }

            // Draw target zoom tiles (and trigger load for visible tiles)
            for (const t of targetInfo.visible) {
                const key = makeTileKey(mapKey, targetLevel.z, t.col, t.row);
                const img = cache.ensure(key, resolveTileUrl(pyramid, targetLevel.z, t.col, t.row), { pin: false });
                if (isImageReady(img) && typeof ctx.drawImage === 'function') {
                    const rect = computeTileDrawRect(box, targetLevel, t.col, t.row);
                    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
                    drawnTargetTiles += 1;
                } else {
                    missingTiles += 1;
                    fallbackUsed = fallbackUsed || baseComplete || isImageReady(fallbackImage);
                }
            }

            // Gently prefetch 1 ring around the visible tiles for smooth panning
            for (const t of targetInfo.prefetch) {
                const key = makeTileKey(mapKey, targetLevel.z, t.col, t.row);
                cache.ensure(key, resolveTileUrl(pyramid, targetLevel.z, t.col, t.row), { pin: false });
            }
        } else {
            missingTiles = baseRects.filter((b) => !b.ready).length;
        }

        if ('imageSmoothingEnabled' in ctx && prevSmooth !== undefined) ctx.imageSmoothingEnabled = prevSmooth;
        if ('imageSmoothingQuality' in ctx && prevQuality !== undefined) ctx.imageSmoothingQuality = prevQuality;

        return {
            level: targetLevel,
            visibleCount: targetInfo.visible.length,
            prefetchCount: targetInfo.prefetch.length,
            drawnTargetTiles,
            missingTiles,
            fallbackUsed,
        };
    }

    return {
        DEFAULT_LRU_MAX_ENTRIES,
        normalizeTilePyramid,
        resolveTileUrl,
        makeTileKey,
        selectPyramidLevel,
        computeVisibleTiles,
        computeTileDrawRect,
        isImageReady,
        createTileCache,
        preloadBaseLevel,
        drawTiledMap,
    };
}));

