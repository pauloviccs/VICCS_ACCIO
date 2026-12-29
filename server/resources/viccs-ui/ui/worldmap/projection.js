// ═══════════════════════════════════════════════════════════════
// VICCS Accio — 2D World Map & Radar Projection (1:1 Affine UMD)
// Shared between Browser UI (worldmap & HUD radar) and Node tests
// Arquivo: ui/worldmap/projection.js
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ViccsWorldMapProjection = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const HOGWARTS_FLOOR_LABELS = Object.freeze({
        all: 'Castelo Completo',
        subsolo: 'Subsolo & Masmorras',
        terreo: 'Térreo & Pátios',
        salas: 'Biblioteca & Salas',
        torres: 'Torres & Astronomia',
    });

    const HIGHLAND_REGION_CENTERS = Object.freeze([
        { label: 'Pântano do Vau do Norte', x: 363240, y: -598295 },
        { label: 'Floresta Proibida', x: 355059, y: -560916 },
        { label: 'Vale de Hogsmeade', x: 396045, y: -549411 },
        { label: 'Região Norte de Hogwarts', x: 325060, y: -518748 },
        { label: 'Região Sul de Hogwarts', x: 362266, y: -450500 },
        { label: 'Vale de Hogwarts', x: 368582, y: -324874 },
        { label: 'Pântano do Mar do Sul', x: 377772, y: -267617 },
        { label: 'Região de Feldcroft', x: 260037, y: -284304 },
        { label: 'Caverna Costeira', x: 396523, y: -253726 },
        { label: 'Costa de Poidsear', x: 431187, y: -203594 },
        { label: 'Lago Marunweem', x: 477174, y: -177858 },
        { label: 'Cabo da Mansão', x: 459457, y: -79995 },
        { label: 'Condado de Cragcroft', x: 527260, y: -101645 },
        { label: 'Costa de Clagmar', x: 526939, y: -49994 },
    ]);

    const DEFAULT_MAPS = Object.freeze({
        overland: Object.freeze({
            id: 'overland',
            label: 'Terras Altas Escocesas & Hogwarts',
            subtitle: 'Overland 1:1 · Atlas Cartográfico 2D Medieval',
            navLabel: 'Terras Altas (1:1)',
            visibleInTabs: true,
            sortOrder: 10,
            worldFamily: 'overland',
            image: 'fw://resources/viccs-ui/ui/assets/maps/highlands-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/highlands-medieval.jpg',
            tilePyramid: Object.freeze({
                urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/overland/{z}/{x}_{y}.webp',
                tileSize: 512,
                minZoom: 0,
                maxZoom: 3,
                width: 6144,
                height: 9216,
                levels: Object.freeze([
                    Object.freeze({ z: 0, cols: 2, rows: 3, width: 1024, height: 1536 }),
                    Object.freeze({ z: 1, cols: 4, rows: 6, width: 2048, height: 3072 }),
                    Object.freeze({ z: 2, cols: 8, rows: 12, width: 4096, height: 6144 }),
                    Object.freeze({ z: 3, cols: 12, rows: 18, width: 6144, height: 9216 }),
                ]),
            }),
            aspect: 2 / 3,
            mapPaths: Object.freeze(['/Game/Levels/Overland/Overland', '/Game/Levels/Overland']),
            areaIds: Object.freeze(['Overland', 'Highlands', 'WorldMap']),
            aliases: Object.freeze(['overland', 'highlands', 'default']),
            regionLabel: 'Terras Altas Escocesas',
            affine: Object.freeze({
                a: 2.25517408e-6,
                b: 2.80715060e-8,
                tx: -0.427755600,
                c: 9.81989292e-8,
                d: 1.48702673e-6,
                ty: 0.930534691,
            }),
            bounds: Object.freeze({
                minX: 197629,
                maxX: 633041,
                minY: -638819,
                maxY: 4910,
                invertY: false,
            }),
            matchBounds: Object.freeze({
                minX: 150000,
                maxX: 680000,
                minY: -680000,
                maxY: 40000,
            }),
            defaultSpanCm: 28000,
            worldWidthCm: 443424,
            worldHeightCm: 672483,
        }),
        hogwarts: Object.freeze({
            id: 'hogwarts',
            label: 'Castelo de Hogwarts (1:1)',
            subtitle: 'Todas as 6 Alas, Pátios, Salas, Torres & Masmorras',
            navLabel: 'Castelo de Hogwarts',
            visibleInTabs: true,
            sortOrder: 20,
            parentMapId: 'overland',
            worldFamily: 'overland',
            image: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-castle-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-castle-medieval.jpg',
            tilePyramid: Object.freeze({
                urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/hogwarts/{z}/{x}_{y}.webp',
                tileSize: 512,
                minZoom: 0,
                maxZoom: 3,
                width: 8192,
                height: 8192,
                levels: Object.freeze([
                    Object.freeze({ z: 0, cols: 2, rows: 2, width: 1024, height: 1024 }),
                    Object.freeze({ z: 1, cols: 4, rows: 4, width: 2048, height: 2048 }),
                    Object.freeze({ z: 2, cols: 8, rows: 8, width: 4096, height: 4096 }),
                    Object.freeze({ z: 3, cols: 16, rows: 16, width: 8192, height: 8192 }),
                ]),
            }),
            floorTilePyramids: Object.freeze({
                all: Object.freeze({
                    urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/hogwarts/{z}/{x}_{y}.webp',
                    tileSize: 512,
                    minZoom: 0,
                    maxZoom: 3,
                    width: 8192,
                    height: 8192,
                    levels: Object.freeze([
                        Object.freeze({ z: 0, cols: 2, rows: 2, width: 1024, height: 1024 }),
                        Object.freeze({ z: 1, cols: 4, rows: 4, width: 2048, height: 2048 }),
                        Object.freeze({ z: 2, cols: 8, rows: 8, width: 4096, height: 4096 }),
                        Object.freeze({ z: 3, cols: 16, rows: 16, width: 8192, height: 8192 }),
                    ]),
                }),
                subsolo: Object.freeze({
                    urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/hogwarts_subsolo/{z}/{x}_{y}.webp',
                    tileSize: 512,
                    minZoom: 0,
                    maxZoom: 2,
                    width: 4096,
                    height: 4096,
                    levels: Object.freeze([
                        Object.freeze({ z: 0, cols: 2, rows: 2, width: 1024, height: 1024 }),
                        Object.freeze({ z: 1, cols: 4, rows: 4, width: 2048, height: 2048 }),
                        Object.freeze({ z: 2, cols: 8, rows: 8, width: 4096, height: 4096 }),
                    ]),
                }),
                terreo: Object.freeze({
                    urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/hogwarts_terreo/{z}/{x}_{y}.webp',
                    tileSize: 512,
                    minZoom: 0,
                    maxZoom: 2,
                    width: 4096,
                    height: 4096,
                    levels: Object.freeze([
                        Object.freeze({ z: 0, cols: 2, rows: 2, width: 1024, height: 1024 }),
                        Object.freeze({ z: 1, cols: 4, rows: 4, width: 2048, height: 2048 }),
                        Object.freeze({ z: 2, cols: 8, rows: 8, width: 4096, height: 4096 }),
                    ]),
                }),
                salas: Object.freeze({
                    urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/hogwarts_salas/{z}/{x}_{y}.webp',
                    tileSize: 512,
                    minZoom: 0,
                    maxZoom: 2,
                    width: 4096,
                    height: 4096,
                    levels: Object.freeze([
                        Object.freeze({ z: 0, cols: 2, rows: 2, width: 1024, height: 1024 }),
                        Object.freeze({ z: 1, cols: 4, rows: 4, width: 2048, height: 2048 }),
                        Object.freeze({ z: 2, cols: 8, rows: 8, width: 4096, height: 4096 }),
                    ]),
                }),
                torres: Object.freeze({
                    urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/hogwarts_torres/{z}/{x}_{y}.webp',
                    tileSize: 512,
                    minZoom: 0,
                    maxZoom: 2,
                    width: 4096,
                    height: 4096,
                    levels: Object.freeze([
                        Object.freeze({ z: 0, cols: 2, rows: 2, width: 1024, height: 1024 }),
                        Object.freeze({ z: 1, cols: 4, rows: 4, width: 2048, height: 2048 }),
                        Object.freeze({ z: 2, cols: 8, rows: 8, width: 4096, height: 4096 }),
                    ]),
                }),
            }),
            floorImages: Object.freeze({
                all: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-castle-medieval.jpg',
                subsolo: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-subsolo.jpg',
                terreo: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-terreo.jpg',
                salas: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-salas.jpg',
                torres: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-torres.jpg',
            }),
            radarFloorImages: Object.freeze({
                all: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-castle-medieval.jpg',
                subsolo: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-subsolo.jpg',
                terreo: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-terreo.jpg',
                salas: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-salas.jpg',
                torres: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-torres.jpg',
            }),
            aspect: 1,
            mapPaths: Object.freeze([]),
            areaIds: Object.freeze(['Hogwarts', 'SAN_Hogwarts']),
            aliases: Object.freeze(['hogwarts', 'hogwartscastle']),
            regionLabel: 'Castelo de Hogwarts',
            affine: Object.freeze({
                a: 2.04698039e-5,
                b: 1.04560509e-6,
                tx: -6.30916153,
                c: 1.19810847e-6,
                d: 1.96608878e-5,
                ty: 9.07393683,
            }),
            bounds: Object.freeze({
                minX: 332800,
                maxX: 381650,
                minY: -482350,
                maxY: -431550,
                invertY: false,
            }),
            geofence: Object.freeze({
                minX: 332000,
                maxX: 380500,
                minY: -482500,
                maxY: -433000,
            }),
            defaultSpanCm: 11000,
            worldWidthCm: 48850,
            worldHeightCm: 50800,
        }),
        hogsmeade: Object.freeze({
            id: 'hogsmeade',
            label: 'Vila & Estação de Hogsmeade (1:1)',
            subtitle: 'Ruas, Lojas, Pontes, Vale & Ferrovia do Expresso',
            navLabel: 'Hogsmeade & Estação',
            visibleInTabs: true,
            sortOrder: 30,
            parentMapId: 'overland',
            worldFamily: 'overland',
            image: 'fw://resources/viccs-ui/ui/assets/maps/hogsmeade-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogsmeade-medieval.jpg',
            tilePyramid: Object.freeze({
                urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/hogsmeade/{z}/{x}_{y}.webp',
                tileSize: 512,
                minZoom: 0,
                maxZoom: 2,
                width: 4096,
                height: 6144,
                levels: Object.freeze([
                    Object.freeze({ z: 0, cols: 2, rows: 3, width: 1024, height: 1536 }),
                    Object.freeze({ z: 1, cols: 4, rows: 6, width: 2048, height: 3072 }),
                    Object.freeze({ z: 2, cols: 8, rows: 12, width: 4096, height: 6144 }),
                ]),
            }),
            aspect: 2 / 3,
            mapPaths: Object.freeze([]),
            areaIds: Object.freeze(['Hogsmeade', 'SAN_Hogsmeade']),
            aliases: Object.freeze(['hogsmeade']),
            regionLabel: 'Vila de Hogsmeade',
            affine: Object.freeze({
                a: 2.15940600e-5,
                b: 2.97264878e-6,
                tx: -6.39437896,
                c: -4.61422930e-7,
                d: 1.68744369e-5,
                ty: 9.16104216,
            }),
            bounds: Object.freeze({
                minX: 373500,
                maxX: 405700,
                minY: -536500,
                maxY: -471500,
                invertY: false,
            }),
            geofence: Object.freeze([
                Object.freeze({ minX: 373500, maxX: 405700, minY: -536500, maxY: -498500 }),
                Object.freeze({ minX: 384000, maxX: 405700, minY: -498500, maxY: -475000 }),
            ]),
            defaultSpanCm: 9000,
            worldWidthCm: 46309,
            worldHeightCm: 59261,
        }),
        diagon_alley: Object.freeze({
            id: 'diagon_alley',
            label: 'Beco Diagonal (Londres)',
            subtitle: 'Sil_LondonDungeon · Mapa Cartográfico 2D',
            navLabel: 'Beco Diagonal',
            visibleInTabs: true,
            sortOrder: 40,
            worldFamily: 'diagon_alley',
            image: 'fw://resources/viccs-ui/ui/assets/maps/diagon-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/diagon-medieval.jpg',
            tilePyramid: Object.freeze({
                urlTemplate: 'fw://resources/viccs-ui/ui/assets/maps/tiles/diagon_alley/{z}/{x}_{y}.webp',
                tileSize: 512,
                minZoom: 0,
                maxZoom: 3,
                width: 8192,
                height: 8192,
                levels: Object.freeze([
                    Object.freeze({ z: 0, cols: 2, rows: 2, width: 1024, height: 1024 }),
                    Object.freeze({ z: 1, cols: 4, rows: 4, width: 2048, height: 2048 }),
                    Object.freeze({ z: 2, cols: 8, rows: 8, width: 4096, height: 4096 }),
                    Object.freeze({ z: 3, cols: 16, rows: 16, width: 8192, height: 8192 }),
                ]),
            }),
            aspect: 1,
            mapPaths: Object.freeze([
                '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
                '/Sil_LondonDungeon/Maps/Sil_LondonDungeon',
            ]),
            areaIds: Object.freeze([
                'Sil_LondonDungeon_DungeonMap',
                'Sil_LondonDungeon',
                'Diagon_Alley',
                'diagon_alley',
            ]),
            aliases: Object.freeze(['sil_londondungeon', 'diagon', 'london', 'beco_diagonal']),
            regionLabel: 'Londres · Beco Diagonal',
            affine: Object.freeze({
                a: -1.86470497e-5,
                b: 5.21066778e-5,
                tx: 0.25338373,
                c: -5.21066778e-5,
                d: -1.86470497e-5,
                ty: 0.88042632,
            }),
            bounds: Object.freeze({
                minX: -2200,
                maxX: 11000,
                minY: -3600,
                maxY: 17600,
                invertY: false,
            }),
            matchBounds: Object.freeze({
                minX: -15000,
                maxX: 30000,
                minY: -15000,
                maxY: 35000,
                minZ: -8000,
                maxZ: 8000,
            }),
            defaultSpanCm: 5200,
            worldWidthCm: 18069,
            worldHeightCm: 18069,
        }),
        tactical_grid: Object.freeze({
            id: 'tactical_grid',
            label: 'Mapa Tático Local',
            subtitle: 'Interior / Masmorra · Pergaminho Tático',
            visibleInTabs: false,
            hidden: true,
            image: 'fw://resources/viccs-ui/ui/assets/maps/dungeon-parchment.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/dungeon-parchment.jpg',
            isTacticalGrid: true,
            aspect: 1,
            bounds: null,
            defaultSpanCm: 6500,
            worldWidthCm: 18000,
            worldHeightCm: 18000,
        }),
    });

    const WORLD_MAPS = {};
    let activeWorldMapsConfig = {
        defaultMapId: 'overland',
        dungeonFallbackMapId: 'diagon_alley',
        hideTacticalGrid: true,
        hiddenMapIds: new Set(['tactical_grid', 'dungeon']),
        genericDungeonAliases: new Set(['dungeon', 'dungeonmap', 'interior', 'san_dungeon', 'none', 'unknown']),
    };

    function sanitizeStringList(list) {
        if (!Array.isArray(list)) return [];
        return list.map((v) => String(v || '').trim()).filter(Boolean);
    }

    function normalizeBoundsBox(box) {
        if (!box || typeof box !== 'object') return null;
        const minX = Number(box.minX);
        const maxX = Number(box.maxX);
        const minY = Number(box.minY);
        const maxY = Number(box.maxY);
        if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) {
            return null;
        }
        const out = {
            minX,
            maxX,
            minY,
            maxY,
            invertY: Boolean(box.invertY),
        };
        if (Number.isFinite(Number(box.minZ))) out.minZ = Number(box.minZ);
        if (Number.isFinite(Number(box.maxZ))) out.maxZ = Number(box.maxZ);
        return out;
    }

    function normalizeGeofence(raw) {
        if (!raw) return null;
        if (Array.isArray(raw)) {
            const list = raw.map(normalizeBoundsBox).filter(Boolean);
            return list.length ? list : null;
        }
        return normalizeBoundsBox(raw);
    }

    function normalizeMapSpec(id, raw = {}, base = null) {
        const cleanId = String(raw?.id || id || '').trim().toLowerCase();
        if (!cleanId) return null;
        const src = { ...(base || {}), ...(raw || {}) };
        const bounds = normalizeBoundsBox(src.bounds);
        const computedW = bounds ? Math.abs(bounds.maxX - bounds.minX) : 18000;
        const computedH = bounds ? Math.abs(bounds.maxY - bounds.minY) : 18000;
        const img = String(src.image || '').trim();
        const radarImg = String(src.radarImage || img).trim();
        return {
            id: cleanId,
            label: String(src.label || cleanId),
            subtitle: String(src.subtitle || ''),
            navLabel: String(src.navLabel || src.label || cleanId),
            visibleInTabs: src.visibleInTabs !== false && !src.hidden && cleanId !== 'tactical_grid',
            hidden: Boolean(src.hidden || cleanId === 'tactical_grid'),
            sortOrder: Number.isFinite(Number(src.sortOrder)) ? Number(src.sortOrder) : 100,
            parentMapId: src.parentMapId ? String(src.parentMapId).trim().toLowerCase() : null,
            worldFamily: String(src.worldFamily || src.parentMapId || cleanId).trim().toLowerCase(),
            image: img,
            radarImage: radarImg,
            floorImages: src.floorImages && typeof src.floorImages === 'object' ? { ...src.floorImages } : null,
            radarFloorImages: src.radarFloorImages && typeof src.radarFloorImages === 'object' ? { ...src.radarFloorImages } : null,
            tilePyramid: src.tilePyramid && typeof src.tilePyramid === 'object' ? { ...src.tilePyramid } : null,
            floorTilePyramids: src.floorTilePyramids && typeof src.floorTilePyramids === 'object' ? { ...src.floorTilePyramids } : null,
            aspect: Number(src.aspect) > 0 ? Number(src.aspect) : 1,
            mapPaths: sanitizeStringList(src.mapPaths),
            areaIds: sanitizeStringList(src.areaIds),
            aliases: sanitizeStringList(src.aliases).map((a) => a.toLowerCase()),
            regionLabel: String(src.regionLabel || src.label || cleanId),
            affine: src.affine && typeof src.affine === 'object' ? { ...src.affine } : null,
            bounds,
            geofence: normalizeGeofence(src.geofence),
            matchBounds: normalizeGeofence(src.matchBounds),
            defaultSpanCm: Math.max(1200, Number(src.defaultSpanCm) || 9500),
            worldWidthCm: Math.max(1000, Number(src.worldWidthCm) || computedW || 18000),
            worldHeightCm: Math.max(1000, Number(src.worldHeightCm) || computedH || 18000),
            isTacticalGrid: Boolean(src.isTacticalGrid),
        };
    }

    function configure(rawCfg = null) {
        for (const existingKey of Object.keys(WORLD_MAPS)) {
            delete WORLD_MAPS[existingKey];
        }
        const cfg = rawCfg && typeof rawCfg === 'object' ? rawCfg : {};
        const customMaps = cfg.maps && typeof cfg.maps === 'object' ? cfg.maps : {};

        for (const [defId, defSpec] of Object.entries(DEFAULT_MAPS)) {
            const override = customMaps[defId] || null;
            const norm = normalizeMapSpec(defId, override || defSpec, defSpec);
            if (norm) WORLD_MAPS[defId] = norm;
        }
        for (const [cid, cSpec] of Object.entries(customMaps)) {
            const lowId = String(cid || '').trim().toLowerCase();
            if (!lowId || WORLD_MAPS[lowId]) continue;
            const norm = normalizeMapSpec(lowId, cSpec, null);
            if (norm) WORLD_MAPS[lowId] = norm;
        }

        const hiddenIds = new Set(['tactical_grid', 'dungeon']);
        if (Array.isArray(cfg.hiddenMapIds)) {
            for (const h of cfg.hiddenMapIds) {
                const s = String(h || '').trim().toLowerCase();
                if (s) hiddenIds.add(s);
            }
        }
        const hideTacticalGrid = cfg.hideTacticalGrid !== false;
        if (!hideTacticalGrid) hiddenIds.delete('tactical_grid');

        const genericAliases = new Set(['dungeon', 'dungeonmap', 'interior', 'san_dungeon', 'none', 'unknown']);
        if (Array.isArray(cfg.genericDungeonAliases)) {
            for (const g of cfg.genericDungeonAliases) {
                const s = String(g || '').trim().toLowerCase();
                if (s) genericAliases.add(s);
            }
        }

        const requestedDefault = String(cfg.defaultMapId || 'overland').trim().toLowerCase();
        const defaultMapId = (WORLD_MAPS[requestedDefault] && !hiddenIds.has(requestedDefault))
            ? requestedDefault
            : 'overland';
        const requestedDungeonFallback = String(cfg.dungeonFallbackMapId || 'diagon_alley').trim().toLowerCase();
        const dungeonFallbackMapId = (WORLD_MAPS[requestedDungeonFallback] && !hiddenIds.has(requestedDungeonFallback))
            ? requestedDungeonFallback
            : defaultMapId;

        activeWorldMapsConfig = {
            defaultMapId,
            dungeonFallbackMapId,
            hideTacticalGrid,
            hiddenMapIds: hiddenIds,
            genericDungeonAliases: genericAliases,
        };
        return getConfigSnapshot();
    }

    configure(null);

    function clamp01(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return 0.5;
        return n < 0 ? 0 : (n > 1 ? 1 : n);
    }

    function normalizeAreaId(areaId) {
        return String(areaId || '').trim().toLowerCase();
    }

    function isHiddenMapId(mapId) {
        const low = normalizeAreaId(mapId);
        if (!low) return false;
        if (activeWorldMapsConfig.hideTacticalGrid && low === 'tactical_grid') return true;
        return activeWorldMapsConfig.hiddenMapIds.has(low);
    }

    function isGenericDungeonTag(value) {
        const low = normalizeAreaId(value);
        if (!low) return false;
        return activeWorldMapsConfig.genericDungeonAliases.has(low);
    }

    function inBox(x, y, box, z = null) {
        if (!box) return false;
        if (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY) return false;
        if (z !== null && Number.isFinite(z)) {
            if (Number.isFinite(box.minZ) && z < box.minZ) return false;
            if (Number.isFinite(box.maxZ) && z > box.maxZ) return false;
        }
        return true;
    }

    function matchBoxOrArray(pos, boxOrArray) {
        if (!pos || !boxOrArray) return false;
        const x = Number(pos.x);
        const y = Number(pos.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        const z = Number.isFinite(Number(pos.z)) ? Number(pos.z) : null;
        if (Array.isArray(boxOrArray)) {
            return boxOrArray.some((b) => inBox(x, y, b, z));
        }
        return inBox(x, y, boxOrArray, z);
    }

    function inMapGeofence(pos, mapId) {
        if (!pos) return false;
        const spec = WORLD_MAPS[mapId];
        if (!spec) return false;
        if (spec.geofence) return matchBoxOrArray(pos, spec.geofence);
        if (spec.matchBounds) return matchBoxOrArray(pos, spec.matchBounds);
        return matchBoxOrArray(pos, spec.bounds);
    }

    function resolveHogwartsFloor(z) {
        const nz = Number(z);
        if (!Number.isFinite(nz)) return 'terreo';
        if (nz < -83200) return 'subsolo';
        if (nz < -80800) return 'terreo';
        if (nz < -76500) return 'salas';
        return 'torres';
    }

    function getVisibleMaps() {
        return Object.values(WORLD_MAPS)
            .filter((m) => m && !m.hidden && !isHiddenMapId(m.id) && m.visibleInTabs !== false)
            .sort((a, b) => (a.sortOrder - b.sortOrder) || a.id.localeCompare(b.id));
    }

    function getConfigSnapshot() {
        const maps = {};
        for (const m of getVisibleMaps()) {
            maps[m.id] = {
                ...m,
                mapPaths: [...(m.mapPaths || [])],
                areaIds: [...(m.areaIds || [])],
                aliases: [...(m.aliases || [])],
            };
        }
        return {
            defaultMapId: activeWorldMapsConfig.defaultMapId,
            dungeonFallbackMapId: activeWorldMapsConfig.dungeonFallbackMapId,
            hideTacticalGrid: activeWorldMapsConfig.hideTacticalGrid,
            hiddenMapIds: [...activeWorldMapsConfig.hiddenMapIds],
            genericDungeonAliases: [...activeWorldMapsConfig.genericDungeonAliases],
            maps,
        };
    }

    function matchMapByDescriptor(rawDescriptor) {
        const low = normalizeAreaId(rawDescriptor);
        if (!low || isGenericDungeonTag(low)) return null;

        const candidates = getVisibleMaps();
        for (const spec of candidates) {
            if (low === spec.id) return spec.id;
            for (const p of spec.mapPaths || []) {
                const lp = p.toLowerCase();
                const shortName = lp.split('/').pop() || lp;
                if (low === lp || low === shortName) return spec.id;
            }
            for (const a of spec.areaIds || []) {
                if (low === a.toLowerCase()) return spec.id;
            }
            for (const al of spec.aliases || []) {
                if (low === al) return spec.id;
            }
        }
        for (const spec of candidates) {
            for (const p of spec.mapPaths || []) {
                const lp = p.toLowerCase();
                if (lp && (low.includes(lp) || lp.includes(low))) return spec.id;
            }
            for (const a of spec.areaIds || []) {
                const la = a.toLowerCase();
                if (la && low.includes(la)) return spec.id;
            }
            for (const al of spec.aliases || []) {
                if (al && low.includes(al)) return spec.id;
            }
        }
        return null;
    }

    function matchMapByPosition(pos, { detail = true, excludeIds = null } = {}) {
        if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) return null;
        const candidates = getVisibleMaps().filter((m) => !excludeIds || !excludeIds.has(m.id));
        const prioritized = [
            ...candidates.filter((m) => m.id !== 'overland' && m.parentMapId === 'overland'),
            ...candidates.filter((m) => m.id !== 'overland' && m.parentMapId !== 'overland'),
            ...candidates.filter((m) => m.id === 'overland'),
        ];
        for (const spec of prioritized) {
            if (!detail && spec.parentMapId === 'overland') continue;
            const zone = spec.geofence || spec.matchBounds || spec.bounds;
            if (zone && matchBoxOrArray(pos, zone)) {
                return spec.id;
            }
        }
        return null;
    }

    function resolveMapId(areaId, pos = null, opts = {}) {
        const allowTactical = Boolean(opts?.allowTactical) && !activeWorldMapsConfig.hideTacticalGrid;
        const detail = opts?.detail !== false;
        const low = normalizeAreaId(areaId);
        const lowMapPath = normalizeAreaId(opts?.mapPath || opts?.location?.map || opts?.location?.level || '');

        if (low === 'tactical_grid' && allowTactical) return 'tactical_grid';

        if (lowMapPath) {
            const byPath = matchMapByDescriptor(lowMapPath);
            if (byPath) {
                const spec = WORLD_MAPS[byPath];
                if (spec?.worldFamily === 'overland' && detail) {
                    const posMatch = matchMapByPosition(pos, { detail: true });
                    if (posMatch && WORLD_MAPS[posMatch]?.worldFamily === 'overland') return posMatch;
                }
                return byPath;
            }
        }

        const byArea = matchMapByDescriptor(low);
        if (byArea) {
            const spec = WORLD_MAPS[byArea];
            if (spec?.worldFamily === 'overland' && detail) {
                const posMatch = matchMapByPosition(pos, { detail: true });
                if (posMatch && WORLD_MAPS[posMatch]?.worldFamily === 'overland') return posMatch;
            }
            return byArea;
        }

        const mmMap = normalizeAreaId(opts?.minimapState?.map);
        const mmArea = normalizeAreaId(opts?.minimapState?.areaId);
        const mmRegion = normalizeAreaId(opts?.minimapState?.region);
        for (const mmToken of [mmArea, mmMap, mmRegion]) {
            const byMm = matchMapByDescriptor(mmToken);
            if (byMm) {
                const spec = WORLD_MAPS[byMm];
                if (spec?.worldFamily === 'overland' && detail) {
                    const posMatch = matchMapByPosition(pos, { detail: true });
                    if (posMatch && WORLD_MAPS[posMatch]?.worldFamily === 'overland') return posMatch;
                }
                return byMm;
            }
        }

        const byPos = matchMapByPosition(pos, { detail });
        if (byPos) return byPos;

        if (isGenericDungeonTag(low) || low === 'tactical_grid' || isGenericDungeonTag(mmRegion) || isGenericDungeonTag(mmMap)) {
            if (allowTactical) return 'tactical_grid';
            return activeWorldMapsConfig.dungeonFallbackMapId || activeWorldMapsConfig.defaultMapId || 'overland';
        }

        return allowTactical ? 'tactical_grid' : (activeWorldMapsConfig.defaultMapId || 'overland');
    }

    function resolveMapPathForArea(areaIdOrMapId, pos = null) {
        const resolved = resolveMapId(areaIdOrMapId, pos, { detail: false });
        const spec = WORLD_MAPS[resolved] || WORLD_MAPS[activeWorldMapsConfig.defaultMapId];
        const parent = spec?.parentMapId ? WORLD_MAPS[spec.parentMapId] : null;
        const paths = spec?.mapPaths?.length ? spec.mapPaths : (parent?.mapPaths || []);
        if (paths && paths.length > 0) return paths[0];
        return resolved === 'diagon_alley'
            ? '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap'
            : '/Game/Levels/Overland/Overland';
    }

    function isOverlandFamily(mapIdOrAreaId) {
        const low = normalizeAreaId(mapIdOrAreaId);
        if (WORLD_MAPS[low]) {
            return WORLD_MAPS[low].worldFamily === 'overland';
        }
        const id = resolveMapId(mapIdOrAreaId, null, { detail: false });
        return WORLD_MAPS[id]?.worldFamily === 'overland';
    }

    function isSameWorldSpace(a, b) {
        const lowA = normalizeAreaId(a);
        const lowB = normalizeAreaId(b);
        const ma = WORLD_MAPS[lowA] && !isHiddenMapId(lowA) ? lowA : resolveMapId(a, null, { detail: false });
        const mb = WORLD_MAPS[lowB] && !isHiddenMapId(lowB) ? lowB : resolveMapId(b, null, { detail: false });
        const famA = WORLD_MAPS[ma]?.worldFamily || ma;
        const famB = WORLD_MAPS[mb]?.worldFamily || mb;
        return famA === famB;
    }

    function getMapSpec(mapIdOrAreaId, pos = null, opts = {}) {
        const low = normalizeAreaId(mapIdOrAreaId);
        if (low && WORLD_MAPS[low] && !isHiddenMapId(low) && !pos && !opts?.mapPath) return WORLD_MAPS[low];
        const resolvedId = resolveMapId(mapIdOrAreaId, pos, opts);
        return WORLD_MAPS[resolvedId] || WORLD_MAPS[activeWorldMapsConfig.defaultMapId] || WORLD_MAPS.overland;
    }

    function getMapImage(mapSpec, floorId = 'all') {
        const spec = typeof mapSpec === 'string' ? getMapSpec(mapSpec) : mapSpec;
        if (!spec) return null;
        if (spec.floorImages && floorId && spec.floorImages[floorId]) {
            return spec.floorImages[floorId];
        }
        return spec.image || null;
    }

    function resolveRegionLabel(areaId, pos = null, minimapState = null, opts = {}) {
        const low = normalizeAreaId(areaId);
        const rawReg = String(minimapState?.region || '').trim();
        const lowReg = rawReg.toLowerCase();
        const resolvedId = resolveMapId(areaId, pos, {
            detail: true,
            minimapState,
            mapPath: opts?.mapPath || opts?.location?.map,
            location: opts?.location,
        });
        const spec = WORLD_MAPS[resolvedId] || null;

        if (resolvedId === 'diagon_alley' || low.includes('london') || low.includes('diagon') || low === 'diagon_alley') {
            return spec?.regionLabel || 'Londres · Beco Diagonal';
        }
        if (spec && spec.worldFamily !== 'overland' && resolvedId !== 'overland') {
            return spec.regionLabel || spec.label || 'Mundo Bruxo';
        }
        if (pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)) && isOverlandFamily(resolvedId)) {
            const x = Number(pos.x);
            const y = Number(pos.y);
            if (Math.hypot(x - 399894, y - (-486101)) <= 9500) {
                return 'Estação de Hogsmeade';
            }
            if (inMapGeofence(pos, 'hogwarts') || lowReg === 'hogwarts') {
                const floorKey = Number.isFinite(Number(pos.z))
                    ? resolveHogwartsFloor(pos.z)
                    : (Number.isFinite(Number(minimapState?.floor)) ? 'terreo' : 'all');
                const floorName = HOGWARTS_FLOOR_LABELS[floorKey] || 'Castelo';
                return `Hogwarts · ${floorName}`;
            }
            if (inMapGeofence(pos, 'hogsmeade') || lowReg === 'hogsmeade') {
                return 'Vila de Hogsmeade';
            }
            let bestName = 'Terras Altas Escocesas';
            let bestD2 = Infinity;
            for (const reg of HIGHLAND_REGION_CENTERS) {
                const d2 = (x - reg.x) * (x - reg.x) + (y - reg.y) * (y - reg.y);
                if (d2 < bestD2) {
                    bestD2 = d2;
                    bestName = reg.label;
                }
            }
            return bestName;
        }
        if (lowReg === 'hogwarts') {
            const f = Number(minimapState?.floor);
            return Number.isFinite(f) ? `Hogwarts · Andar ${f + 1}` : 'Castelo de Hogwarts';
        }
        if (lowReg === 'hogsmeade') return 'Vila de Hogsmeade';
        if (lowReg === 'overland') return 'Terras Altas Escocesas';
        if (areaId && !isGenericDungeonTag(low) && !isOverlandFamily(areaId)) {
            return String(areaId).replace(/_/g, ' ');
        }
        return (!isGenericDungeonTag(lowReg) && rawReg) || spec?.regionLabel || 'Terras Altas Escocesas';
    }

    function projectWorldToUV(x, y, mapSpec, anchorPos = null, tacticalSpanCm = 18000) {
        const nx = Number(x);
        const ny = Number(y);
        if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
            return { u: 0.5, v: 0.5, clampedU: 0.5, clampedV: 0.5, inBounds: false, valid: false };
        }
        const spec = typeof mapSpec === 'string' ? getMapSpec(mapSpec) : (mapSpec || WORLD_MAPS.overland);
        if (spec?.affine) {
            const { a, b, tx, c, d, ty } = spec.affine;
            const u = a * nx + b * ny + tx;
            const v = c * nx + d * ny + ty;
            return {
                u,
                v,
                clampedU: clamp01(u),
                clampedV: clamp01(v),
                inBounds: u >= 0 && u <= 1 && v >= 0 && v <= 1,
                valid: true,
            };
        }
        const bounds = spec?.bounds;
        if (!bounds) {
            const span = Math.max(1200, Number(tacticalSpanCm) || 18000);
            const ax = Number(anchorPos?.x) || 0;
            const ay = Number(anchorPos?.y) || 0;
            const u = 0.5 + (nx - ax) / span;
            const v = 0.5 + (ny - ay) / span;
            return {
                u,
                v,
                clampedU: clamp01(u),
                clampedV: clamp01(v),
                inBounds: u >= 0 && u <= 1 && v >= 0 && v <= 1,
                valid: true,
            };
        }

        const dx = (bounds.maxX - bounds.minX) || 1;
        const dy = (bounds.maxY - bounds.minY) || 1;
        const u = (nx - bounds.minX) / dx;
        const vNorm = (ny - bounds.minY) / dy;
        const v = bounds.invertY ? (1 - vNorm) : vNorm;
        return {
            u,
            v,
            clampedU: clamp01(u),
            clampedV: clamp01(v),
            inBounds: u >= 0 && u <= 1 && v >= 0 && v <= 1,
            valid: true,
        };
    }

    function unprojectUVToWorld(u, v, mapSpec, anchorPos = null, tacticalSpanCm = 18000) {
        const nu = Number(u);
        const nv = Number(v);
        const spec = typeof mapSpec === 'string' ? getMapSpec(mapSpec) : (mapSpec || WORLD_MAPS.overland);
        if (spec?.affine) {
            const { a, b, tx, c, d, ty } = spec.affine;
            const det = a * d - b * c || 1;
            const rhsU = nu - tx;
            const rhsV = nv - ty;
            return {
                x: Math.round(((d * rhsU - b * rhsV) / det) * 100) / 100,
                y: Math.round(((-c * rhsU + a * rhsV) / det) * 100) / 100,
            };
        }
        const bounds = spec?.bounds;
        if (!bounds) {
            const span = Math.max(1200, Number(tacticalSpanCm) || 18000);
            const ax = Number(anchorPos?.x) || 0;
            const ay = Number(anchorPos?.y) || 0;
            return {
                x: Math.round((ax + (nu - 0.5) * span) * 100) / 100,
                y: Math.round((ay + (nv - 0.5) * span) * 100) / 100,
            };
        }
        const vNorm = bounds.invertY ? (1 - nv) : nv;
        return {
            x: Math.round((bounds.minX + nu * (bounds.maxX - bounds.minX)) * 100) / 100,
            y: Math.round((bounds.minY + vNorm * (bounds.maxY - bounds.minY)) * 100) / 100,
        };
    }

    function yawToScreenDeg(yaw, mapSpec) {
        const yDeg = Number(yaw) || 0;
        const spec = typeof mapSpec === 'string' ? getMapSpec(mapSpec) : mapSpec;
        if (spec?.affine) {
            const { a, b, c, d } = spec.affine;
            // Rotação significativa do mapa (ex.: Beco Diagonal 110°) projeta o vetor frontal UE4 na malha da imagem
            const rotThreshold = Math.max(Math.abs(a), Math.abs(d)) * 0.25;
            if (Math.abs(b) > rotThreshold || Math.abs(c) > rotThreshold || a < 0 || d < 0) {
                const rad = (yDeg * Math.PI) / 180;
                const fx = Math.cos(rad);
                const fy = Math.sin(rad);
                const du = (a * fx + b * fy) * (Number(spec.aspect) || 1);
                const dv = c * fx + d * fy;
                const screenRad = Math.atan2(du, -dv);
                return (((screenRad * 180) / Math.PI) % 360 + 360) % 360;
            }
        }
        if (spec?.bounds?.invertY) {
            return ((90 - yDeg) % 360 + 360) % 360;
        }
        return ((yDeg + 90) % 360 + 360) % 360;
    }

    function yawToCompassDeg(yaw, mapSpec) {
        const yDeg = Number(yaw) || 0;
        const spec = typeof mapSpec === 'string' ? getMapSpec(mapSpec) : mapSpec;
        if (spec?.affine && spec.id === 'diagon_alley') {
            return yawToScreenDeg(yDeg, spec);
        }
        // Em Overland / Hogwarts / Hogsmeade, UE4 0° = +X (Leste), -90° = -Y (Norte), +90° = +Y (Sul)
        return ((yDeg + 90) % 360 + 360) % 360;
    }

    function computeDistanceMeters(posA, posB) {
        if (!posA || !posB) return null;
        const ax = Number(posA.x);
        const ay = Number(posA.y);
        const bx = Number(posB.x);
        const by = Number(posB.y);
        if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(bx) || !Number.isFinite(by)) {
            return null;
        }
        return Math.round(Math.hypot(bx - ax, by - ay) / 100);
    }

    function computeBearingInfo(fromPos, toPos, mapSpec = null) {
        if (!fromPos || !toPos) return null;
        const p1 = projectWorldToUV(fromPos.x, fromPos.y, mapSpec || WORLD_MAPS.overland);
        const p2 = projectWorldToUV(toPos.x, toPos.y, mapSpec || WORLD_MAPS.overland);
        if (!p1.valid || !p2.valid) return null;
        const spec = typeof mapSpec === 'string' ? getMapSpec(mapSpec) : (mapSpec || WORLD_MAPS.overland);
        const w = spec?.worldWidthCm || 10000;
        const h = spec?.worldHeightCm || 10000;
        const du = (p2.u - p1.u) * w;
        const dv = (p2.v - p1.v) * h;
        const meters = computeDistanceMeters(fromPos, toPos);
        const rad = Math.atan2(du, -dv);
        const degrees = ((Math.round((rad * 180) / Math.PI) % 360) + 360) % 360;
        const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
        const cardinal = dirs[Math.round(degrees / 45) % 8];
        return { meters, degrees, cardinal };
    }

    return {
        WORLD_MAPS,
        HOGWARTS_FLOOR_LABELS,
        HIGHLAND_REGION_CENTERS,
        configure,
        getVisibleMaps,
        getConfigSnapshot,
        isHiddenMapId,
        isGenericDungeonTag,
        normalizeAreaId,
        inMapGeofence,
        resolveHogwartsFloor,
        resolveMapId,
        resolveMapPathForArea,
        isOverlandFamily,
        isSameWorldSpace,
        getMapSpec,
        getMapImage,
        resolveRegionLabel,
        projectWorldToUV,
        unprojectUVToWorld,
        yawToScreenDeg,
        yawToCompassDeg,
        computeDistanceMeters,
        computeBearingInfo,
    };
}));
