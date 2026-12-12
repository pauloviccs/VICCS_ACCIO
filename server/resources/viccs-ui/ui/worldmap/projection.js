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

    const WORLD_MAPS = Object.freeze({
        overland: Object.freeze({
            id: 'overland',
            label: 'Terras Altas Escocesas & Hogwarts',
            subtitle: 'Overland 1:1 · Atlas Cartográfico 2D Medieval',
            image: 'fw://resources/viccs-ui/ui/assets/maps/highlands-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/highlands-radar.jpg',
            aspect: 2 / 3,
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
            defaultSpanCm: 28000,
            worldWidthCm: 443424,
            worldHeightCm: 672483,
        }),
        hogwarts: Object.freeze({
            id: 'hogwarts',
            label: 'Castelo de Hogwarts (1:1)',
            subtitle: 'Todas as 6 Alas, Pátios, Salas, Torres & Masmorras',
            image: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-castle-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-castle-radar.jpg',
            floorImages: Object.freeze({
                all: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-castle-medieval.jpg',
                subsolo: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-subsolo.jpg',
                terreo: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-terreo.jpg',
                salas: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-salas.jpg',
                torres: 'fw://resources/viccs-ui/ui/assets/maps/hogwarts-floor-torres.jpg',
            }),
            radarFloorImages: Object.freeze({
                all: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-castle-radar.jpg',
                subsolo: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-subsolo-radar.jpg',
                terreo: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-terreo-radar.jpg',
                salas: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-salas-radar.jpg',
                torres: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogwarts-floor-torres-radar.jpg',
            }),
            aspect: 1,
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
            image: 'fw://resources/viccs-ui/ui/assets/maps/hogsmeade-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/hogsmeade-radar.jpg',
            aspect: 2 / 3,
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
            worldWidthCm: 32200,
            worldHeightCm: 65000,
        }),
        diagon_alley: Object.freeze({
            id: 'diagon_alley',
            label: 'Beco Diagonal (Londres)',
            subtitle: 'Sil_LondonDungeon · Mapa Cartográfico 2D',
            image: 'fw://resources/viccs-ui/ui/assets/maps/diagon-medieval.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/diagon-radar.jpg',
            aspect: 1,
            bounds: Object.freeze({
                minX: -2200,
                maxX: 11000,
                minY: -3600,
                maxY: 17600,
                invertY: true,
            }),
            defaultSpanCm: 5200,
            worldWidthCm: 13200,
            worldHeightCm: 21200,
        }),
        tactical_grid: Object.freeze({
            id: 'tactical_grid',
            label: 'Mapa Tático Local',
            subtitle: 'Interior / Masmorra · Pergaminho Tático',
            image: 'fw://resources/viccs-ui/ui/assets/maps/dungeon-parchment.jpg',
            radarImage: 'fw://resources/viccs-ui/ui/assets/maps/radar/dungeon-parchment-radar.jpg',
            isTacticalGrid: true,
            aspect: 1,
            bounds: null,
            defaultSpanCm: 6500,
            worldWidthCm: 18000,
            worldHeightCm: 18000,
        }),
    });

    function clamp01(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return 0.5;
        return n < 0 ? 0 : (n > 1 ? 1 : n);
    }

    function normalizeAreaId(areaId) {
        return String(areaId || '').trim().toLowerCase();
    }

    function inBox(x, y, box) {
        return box && x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
    }

    function inMapGeofence(pos, mapId) {
        if (!pos) return false;
        const x = Number(pos.x);
        const y = Number(pos.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        const spec = WORLD_MAPS[mapId];
        if (!spec) return false;
        if (spec.geofence) {
            if (Array.isArray(spec.geofence)) {
                return spec.geofence.some((b) => inBox(x, y, b));
            }
            return inBox(x, y, spec.geofence);
        }
        return inBox(x, y, spec.bounds);
    }

    function resolveHogwartsFloor(z) {
        const nz = Number(z);
        if (!Number.isFinite(nz)) return 'terreo';
        if (nz < -83200) return 'subsolo';
        if (nz < -80800) return 'terreo';
        if (nz < -76500) return 'salas';
        return 'torres';
    }

    function resolveMapId(areaId, pos = null, opts = {}) {
        const low = normalizeAreaId(areaId);
        if (low === 'diagon_alley' || low.includes('londondungeon') || low.includes('diagon') || low.includes('london')) {
            return 'diagon_alley';
        }
        if (low === 'tactical_grid') return 'tactical_grid';

        const isOverlandArea = !low || low === 'overland' || low.includes('overland') || low.includes('highlands') || low === 'hogwarts' || low === 'hogsmeade';
        if (isOverlandArea) {
            if (opts?.detail !== false && pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y))) {
                if (inMapGeofence(pos, 'hogwarts')) return 'hogwarts';
                if (inMapGeofence(pos, 'hogsmeade')) return 'hogsmeade';
                return 'overland';
            }
            if (low === 'hogwarts') return 'hogwarts';
            if (low === 'hogsmeade') return 'hogsmeade';
            return 'overland';
        }
        return 'tactical_grid';
    }

    function isOverlandFamily(mapIdOrAreaId) {
        const id = WORLD_MAPS[mapIdOrAreaId] ? mapIdOrAreaId : resolveMapId(mapIdOrAreaId, null, { detail: false });
        return id === 'overland' || id === 'hogwarts' || id === 'hogsmeade';
    }

    function isSameWorldSpace(a, b) {
        const ma = WORLD_MAPS[a] ? a : resolveMapId(a, null, { detail: false });
        const mb = WORLD_MAPS[b] ? b : resolveMapId(b, null, { detail: false });
        if (ma === mb) return true;
        return isOverlandFamily(ma) && isOverlandFamily(mb);
    }

    function getMapSpec(mapIdOrAreaId, pos = null, opts = {}) {
        const key = String(mapIdOrAreaId || '').trim();
        if (key && WORLD_MAPS[key] && !pos) return WORLD_MAPS[key];
        return WORLD_MAPS[resolveMapId(key, pos, opts)] || WORLD_MAPS.overland;
    }

    function getMapImage(mapSpec, floorId = 'all') {
        const spec = typeof mapSpec === 'string' ? getMapSpec(mapSpec) : mapSpec;
        if (!spec) return null;
        if (spec.floorImages && floorId && spec.floorImages[floorId]) {
            return spec.floorImages[floorId];
        }
        return spec.image || null;
    }

    function resolveRegionLabel(areaId, pos = null, minimapState = null) {
        const low = normalizeAreaId(areaId);
        const rawReg = String(minimapState?.region || '').trim();
        const lowReg = rawReg.toLowerCase();

        if (low.includes('london') || low.includes('diagon') || low === 'diagon_alley') {
            return 'Londres · Beco Diagonal';
        }
        if (low === 'dungeon' && lowReg === 'dungeon') {
            return 'Londres · Beco Diagonal';
        }
        if (pos && Number.isFinite(Number(pos.x)) && Number.isFinite(Number(pos.y)) && isOverlandFamily(areaId || 'Overland')) {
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
        if (lowReg === 'hogsmeade') return 'Hogsmeade';
        if (lowReg === 'overland') return 'Terras Altas Escocesas';
        if (areaId && !isOverlandFamily(areaId)) {
            return String(areaId).replace(/_/g, ' ');
        }
        return rawReg || 'Terras Altas Escocesas';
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
        if (spec?.bounds?.invertY) {
            return ((90 - yDeg) % 360 + 360) % 360;
        }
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

    return Object.freeze({
        WORLD_MAPS,
        HOGWARTS_FLOOR_LABELS,
        HIGHLAND_REGION_CENTERS,
        normalizeAreaId,
        inMapGeofence,
        resolveHogwartsFloor,
        resolveMapId,
        isOverlandFamily,
        isSameWorldSpace,
        getMapSpec,
        getMapImage,
        resolveRegionLabel,
        projectWorldToUV,
        unprojectUVToWorld,
        yawToScreenDeg,
        computeDistanceMeters,
        computeBearingInfo,
    });
}));
