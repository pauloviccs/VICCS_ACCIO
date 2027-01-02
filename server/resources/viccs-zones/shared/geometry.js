// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Procedural (Pure Computational Geometry)
// Arquivo: shared/geometry.js
// Descrição: AABB, Ray-Casting 2D/3D, BoxZone rotacionada,
//            SphereZone, área (m²), centroide e Rejection Sampling.
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const constants =
        (typeof module !== 'undefined' && typeof require === 'function')
            ? require('./constants')
            : (global.__viccsZonesConstants || {});

    const DANGER_PRESETS = constants.DANGER_PRESETS || {};
    const HARVEST_METHODS = constants.HARVEST_METHODS || ['interact', 'spell', 'spell_or_interact'];
    const ACTIVE_TIMES = constants.ACTIVE_TIMES || ['any', 'day', 'night'];

    const DEG_TO_RAD = Math.PI / 180;
    const BOUNDARY_EPSILON = 1e-4;

    function round2(n) {
        const val = Number(n);
        if (!Number.isFinite(val)) return 0;
        return Math.round(val * 100) / 100;
    }

    function clampNumber(value, min, max, fallback) {
        const num = Number(value);
        if (!Number.isFinite(num)) return fallback;
        return Math.max(min, Math.min(max, num));
    }

    function sanitizeZoneId(raw) {
        const clean = String(raw || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 80);
        return clean;
    }

    function normalizeHexColor(raw) {
        if (typeof raw !== 'string') return null;
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const m3 = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
        if (m3) {
            const [r, g, b] = m3[1].split('');
            return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
        }
        const m6 = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
        if (m6) {
            return `#${m6[1]}`.toUpperCase();
        }
        return null;
    }

    function normalizePoint2D(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        const z = Number(raw.z);
        return Number.isFinite(z)
            ? { x: round2(x), y: round2(y), z: round2(z) }
            : { x: round2(x), y: round2(y) };
    }

    function normalizePoint3D(raw, fallbackZ = 0) {
        if (!raw || typeof raw !== 'object') return null;
        const x = Number(raw.x);
        const y = Number(raw.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        const z = Number(raw.z);
        return {
            x: round2(x),
            y: round2(y),
            z: round2(Number.isFinite(z) ? z : fallbackZ),
        };
    }

    function normalizeZoneType(rawType) {
        const clean = String(rawType || 'poly').trim().toLowerCase();
        if (clean === 'box') return 'box';
        if (clean === 'sphere' || clean === 'circle' || clean === 'cylinder') return 'sphere';
        return 'poly';
    }

    /**
     * Calcula a caixa envolvente 2D (AABB) de uma lista de vértices.
     * @param {Array<{x: number, y: number}>} points
     * @returns {{ minX: number, maxX: number, minY: number, maxY: number, width: number, height: number }|null}
     */
    function computePolygonBounds(points) {
        if (!Array.isArray(points) || points.length === 0) return null;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        for (const p of points) {
            const x = Number(p?.x);
            const y = Number(p?.y);
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }

        if (!Number.isFinite(minX)) return null;
        return {
            minX: round2(minX),
            maxX: round2(maxX),
            minY: round2(minY),
            maxY: round2(maxY),
            width: round2(maxX - minX),
            height: round2(maxY - minY),
        };
    }

    /**
     * Calcula os cantos 2D de uma BoxZone rotacionada em torno do centro.
     * @param {{ x: number, y: number }} center
     * @param {number} length
     * @param {number} width
     * @param {number} headingDeg
     * @returns {Array<{x: number, y: number}>}
     */
    function getBoxCorners(center, length, width, headingDeg = 0) {
        const cx = Number(center?.x) || 0;
        const cy = Number(center?.y) || 0;
        const hl = Math.max(10, Number(length) || 200) * 0.5;
        const hw = Math.max(10, Number(width) || 200) * 0.5;
        const rad = (Number(headingDeg) || 0) * DEG_TO_RAD;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const local = [
            { lx: -hl, ly: -hw },
            { lx: hl, ly: -hw },
            { lx: hl, ly: hw },
            { lx: -hl, ly: hw },
        ];

        return local.map(({ lx, ly }) => ({
            x: round2(cx + (lx * cos) - (ly * sin)),
            y: round2(cy + (lx * sin) + (ly * cos)),
        }));
    }

    /**
     * Calcula a caixa envolvente 2D (AABB) para qualquer tipo de zona.
     * @param {object} zone
     */
    function computeZoneBounds(zone) {
        if (!zone || typeof zone !== 'object') return null;
        const type = normalizeZoneType(zone.type);

        if (type === 'poly') {
            return computePolygonBounds(zone.points || []);
        }
        if (type === 'box') {
            const center = zone.center || { x: 0, y: 0 };
            const corners = getBoxCorners(center, zone.length, zone.width, zone.heading);
            return computePolygonBounds(corners);
        }
        const center = zone.center || { x: 0, y: 0 };
        const r = Math.max(10, Number(zone.radius) || 250);
        const cx = Number(center.x) || 0;
        const cy = Number(center.y) || 0;
        return {
            minX: round2(cx - r),
            maxX: round2(cx + r),
            minY: round2(cy - r),
            maxY: round2(cy + r),
            width: round2(r * 2),
            height: round2(r * 2),
        };
    }

    /**
     * Fórmula Shoelace para área de polígono em m² (100 cm = 1 m -> divide cm² por 10000).
     * @param {Array<{x: number, y: number}>} points
     * @returns {number} Área em metros quadrados
     */
    function computePolygonAreaM2(points) {
        if (!Array.isArray(points) || points.length < 3) return 0;
        let sum = 0;
        for (let i = 0; i < points.length; i += 1) {
            const a = points[i];
            const b = points[(i + 1) % points.length];
            sum += (Number(a.x) * Number(b.y)) - (Number(b.x) * Number(a.y));
        }
        return round2(Math.abs(sum) * 0.5 / 10000);
    }

    function computeZoneAreaM2(zone) {
        if (!zone || typeof zone !== 'object') return 0;
        const type = normalizeZoneType(zone.type);
        if (type === 'poly') {
            return computePolygonAreaM2(zone.points || []);
        }
        if (type === 'box') {
            const l = Math.max(0, Number(zone.length) || 0);
            const w = Math.max(0, Number(zone.width) || 0);
            return round2((l * w) / 10000);
        }
        const r = Math.max(0, Number(zone.radius) || 0);
        return round2((Math.PI * r * r) / 10000);
    }

    function computeZoneCentroid(zone) {
        if (!zone || typeof zone !== 'object') return { x: 0, y: 0, z: 0 };
        const type = normalizeZoneType(zone.type);
        const minZ = Number(zone.minZ);
        const maxZ = Number(zone.maxZ);
        const midZ = Number.isFinite(minZ) && Number.isFinite(maxZ)
            ? (minZ + maxZ) * 0.5
            : (Number(zone.center?.z) || 0);

        if (type === 'box' || type === 'sphere') {
            const c = zone.center || { x: 0, y: 0, z: midZ };
            return {
                x: round2(Number(c.x) || 0),
                y: round2(Number(c.y) || 0),
                z: round2(Number.isFinite(Number(c.z)) ? Number(c.z) : midZ),
            };
        }

        const pts = Array.isArray(zone.points) ? zone.points : [];
        if (!pts.length) return { x: 0, y: 0, z: round2(midZ) };
        if (pts.length < 3) {
            let sx = 0;
            let sy = 0;
            for (const p of pts) {
                sx += Number(p.x) || 0;
                sy += Number(p.y) || 0;
            }
            return {
                x: round2(sx / pts.length),
                y: round2(sy / pts.length),
                z: round2(midZ),
            };
        }

        // Centroide geométrico por Shoelace; fallback para média aritmética se degenerado
        let signedArea = 0;
        let cx = 0;
        let cy = 0;
        for (let i = 0; i < pts.length; i += 1) {
            const p0 = pts[i];
            const p1 = pts[(i + 1) % pts.length];
            const cross = (Number(p0.x) * Number(p1.y)) - (Number(p1.x) * Number(p0.y));
            signedArea += cross;
            cx += (Number(p0.x) + Number(p1.x)) * cross;
            cy += (Number(p0.y) + Number(p1.y)) * cross;
        }
        signedArea *= 0.5;

        if (Math.abs(signedArea) < 1e-3) {
            let sx = 0;
            let sy = 0;
            for (const p of pts) {
                sx += Number(p.x) || 0;
                sy += Number(p.y) || 0;
            }
            return {
                x: round2(sx / pts.length),
                y: round2(sy / pts.length),
                z: round2(midZ),
            };
        }

        return {
            x: round2(cx / (6 * signedArea)),
            y: round2(cy / (6 * signedArea)),
            z: round2(midZ),
        };
    }

    function isPointOnSegment2D(px, py, ax, ay, bx, by) {
        const cross = ((px - ax) * (by - ay)) - ((py - ay) * (bx - ax));
        const segLen = Math.hypot(bx - ax, by - ay);
        if (segLen <= BOUNDARY_EPSILON) return Math.hypot(px - ax, py - ay) <= BOUNDARY_EPSILON;
        if (Math.abs(cross) / segLen > BOUNDARY_EPSILON) return false;
        const dot = ((px - ax) * (bx - ax)) + ((py - ay) * (by - ay));
        if (dot < -BOUNDARY_EPSILON) return false;
        const lenSq = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
        return dot <= lenSq + BOUNDARY_EPSILON;
    }

    /**
     * Teste Ray-Casting (Even-Odd Rule) 2D em polígono simples (côncavo ou convexo).
     * @param {number} x
     * @param {number} y
     * @param {Array<{x: number, y: number}>} points
     * @returns {boolean}
     */
    function isPointInPoly2D(x, y, points) {
        if (!Array.isArray(points) || points.length < 3) return false;
        let inside = false;

        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
            const xi = Number(points[i].x);
            const yi = Number(points[i].y);
            const xj = Number(points[j].x);
            const yj = Number(points[j].y);

            if (isPointOnSegment2D(x, y, xi, yi, xj, yj)) {
                return true;
            }

            const intersect = ((yi > y) !== (yj > y)) &&
                (x < (((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12)) + xi);
            if (intersect) inside = !inside;
        }

        return inside;
    }

    function isWithinZBounds(z, zone) {
        const minZ = zone?.minZ !== undefined && zone?.minZ !== null ? Number(zone.minZ) : null;
        const maxZ = zone?.maxZ !== undefined && zone?.maxZ !== null ? Number(zone.maxZ) : null;
        if (minZ !== null && Number.isFinite(minZ) && z < minZ) return false;
        if (maxZ !== null && Number.isFinite(maxZ) && z > maxZ) return false;
        return true;
    }

    /**
     * Verifica se ponto 3D está dentro de uma PolyZone (AABB -> Z-bounds -> Ray-Casting).
     */
    function isPointInPolyZone(point, zone) {
        if (!point || !zone || !Array.isArray(zone.points) || zone.points.length < 3) return false;
        const x = Number(point.x);
        const y = Number(point.y);
        const z = Number(point.z);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

        if (Number.isFinite(z) && !isWithinZBounds(z, zone)) return false;

        const bounds = zone._bounds || computePolygonBounds(zone.points);
        if (!bounds) return false;
        if (x < bounds.minX - BOUNDARY_EPSILON || x > bounds.maxX + BOUNDARY_EPSILON) return false;
        if (y < bounds.minY - BOUNDARY_EPSILON || y > bounds.maxY + BOUNDARY_EPSILON) return false;

        return isPointInPoly2D(x, y, zone.points);
    }

    /**
     * Verifica se ponto 3D está dentro de uma BoxZone rotacionada pelo eixo Z (heading/yaw).
     */
    function isPointInBoxZone(point, zone) {
        if (!point || !zone || !zone.center) return false;
        const x = Number(point.x);
        const y = Number(point.y);
        const z = Number(point.z);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        if (Number.isFinite(z) && !isWithinZBounds(z, zone)) return false;

        const cx = Number(zone.center.x);
        const cy = Number(zone.center.y);
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) return false;

        const halfLen = Math.max(10, Number(zone.length) || 200) * 0.5;
        const halfWid = Math.max(10, Number(zone.width) || 200) * 0.5;
        const rad = -(Number(zone.heading) || 0) * DEG_TO_RAD;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const dx = x - cx;
        const dy = y - cy;
        const localX = (dx * cos) - (dy * sin);
        const localY = (dx * sin) + (dy * cos);

        return Math.abs(localX) <= (halfLen + BOUNDARY_EPSILON) &&
            Math.abs(localY) <= (halfWid + BOUNDARY_EPSILON);
    }

    /**
     * Verifica se ponto 3D está dentro de uma SphereZone (esfera 3D ou cilindro se useZ === false).
     */
    function isPointInSphereZone(point, zone) {
        if (!point || !zone || !zone.center) return false;
        const x = Number(point.x);
        const y = Number(point.y);
        const z = Number(point.z);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

        const cx = Number(zone.center.x);
        const cy = Number(zone.center.y);
        const cz = Number(zone.center.z) || 0;
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) return false;

        const radius = Math.max(10, Number(zone.radius) || 250);
        const dx = x - cx;
        const dy = y - cy;

        if (zone.useZ !== false && Number.isFinite(z)) {
            if (!isWithinZBounds(z, zone)) return false;
            const dz = z - cz;
            return ((dx * dx) + (dy * dy) + (dz * dz)) <= (radius * radius + BOUNDARY_EPSILON);
        }

        if (Number.isFinite(z) && !isWithinZBounds(z, zone)) return false;
        return ((dx * dx) + (dy * dy)) <= (radius * radius + BOUNDARY_EPSILON);
    }

    /**
     * Valida se o jogador/ponto está dentro da zona considerando VirtualWorld e Andar (floorId).
     */
    function isPointInZone(point, zone, virtualWorld = 0, floorId = null) {
        if (!zone || zone.enabled === false || !point) return false;
        const zoneVw = Number.isSafeInteger(Number(zone.virtualWorld)) ? Number(zone.virtualWorld) : 0;
        const targetVw = Number.isSafeInteger(Number(virtualWorld)) ? Number(virtualWorld) : 0;
        if (zoneVw !== targetVw) return false;

        if (zone.floorId !== null && zone.floorId !== undefined && zone.floorId !== '') {
            if (floorId !== null && floorId !== undefined && Number(floorId) !== Number(zone.floorId)) {
                return false;
            }
        }

        const type = normalizeZoneType(zone.type);
        if (type === 'box') return isPointInBoxZone(point, zone);
        if (type === 'sphere') return isPointInSphereZone(point, zone);
        return isPointInPolyZone(point, zone);
    }

    function distance2D(a, b) {
        if (!a || !b) return Infinity;
        return Math.hypot((Number(a.x) || 0) - (Number(b.x) || 0), (Number(a.y) || 0) - (Number(b.y) || 0));
    }

    function distance3D(a, b) {
        if (!a || !b) return Infinity;
        return Math.hypot(
            (Number(a.x) || 0) - (Number(b.x) || 0),
            (Number(a.y) || 0) - (Number(b.y) || 0),
            (Number(a.z) || 0) - (Number(b.z) || 0),
        );
    }

    /**
     * Amostragem aleatória dentro de um polígono côncavo ou convexo via Rejection Sampling.
     * @param {Array<{x: number, y: number}>} points
     * @param {() => number} [rng=Math.random]
     * @param {number} [maxAttempts=64]
     * @returns {{ x: number, y: number }|null}
     */
    function sampleRandomPointInPoly(points, rng = Math.random, maxAttempts = 64) {
        if (!Array.isArray(points) || points.length < 3) return null;
        const bounds = computePolygonBounds(points);
        if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;

        for (let i = 0; i < maxAttempts; i += 1) {
            const rx = bounds.minX + (rng() * bounds.width);
            const ry = bounds.minY + (rng() * bounds.height);
            if (isPointInPoly2D(rx, ry, points)) {
                return { x: round2(rx), y: round2(ry) };
            }
        }

        // Fallback seguro: média entre vértices adjacentes e centroide
        const centroid = computeZoneCentroid({ type: 'poly', points });
        if (isPointInPoly2D(centroid.x, centroid.y, points)) {
            return { x: centroid.x, y: centroid.y };
        }
        return { x: round2(points[0].x), y: round2(points[0].y) };
    }

    /**
     * Amostra ponto 2D válido dentro de qualquer zona respeitando distância mínima de nós existentes.
     */
    function sampleRandomPointInZone(zone, existingPoints = [], minSpacingUnits = 0, rng = Math.random) {
        if (!zone || typeof zone !== 'object') return null;
        const type = normalizeZoneType(zone.type);
        const minSpacing = Math.max(0, Number(minSpacingUnits) || 0);
        const fallbackZ = Number.isFinite(Number(zone.minZ)) && Number.isFinite(Number(zone.maxZ))
            ? round2((Number(zone.minZ) + Number(zone.maxZ)) * 0.5)
            : round2(Number(zone.center?.z) || 0);

        const attempts = minSpacing > 0 ? 48 : 16;
        let bestCandidate = null;

        for (let attempt = 0; attempt < attempts; attempt += 1) {
            let candidate = null;
            if (type === 'poly') {
                candidate = sampleRandomPointInPoly(zone.points || [], rng, 32);
            } else if (type === 'box' && zone.center) {
                const hl = Math.max(10, Number(zone.length) || 200) * 0.5;
                const hw = Math.max(10, Number(zone.width) || 200) * 0.5;
                const lx = ((rng() * 2) - 1) * hl;
                const ly = ((rng() * 2) - 1) * hw;
                const rad = (Number(zone.heading) || 0) * DEG_TO_RAD;
                const cos = Math.cos(rad);
                const sin = Math.sin(rad);
                candidate = {
                    x: round2(Number(zone.center.x) + (lx * cos) - (ly * sin)),
                    y: round2(Number(zone.center.y) + (lx * sin) + (ly * cos)),
                };
            } else if (type === 'sphere' && zone.center) {
                const r = Math.max(10, Number(zone.radius) || 250) * Math.sqrt(rng());
                const angle = rng() * Math.PI * 2;
                candidate = {
                    x: round2(Number(zone.center.x) + (Math.cos(angle) * r)),
                    y: round2(Number(zone.center.y) + (Math.sin(angle) * r)),
                };
            }

            if (!candidate) continue;
            const point3D = { x: candidate.x, y: candidate.y, z: fallbackZ };
            if (!bestCandidate) bestCandidate = point3D;

            if (minSpacing <= 0 || !Array.isArray(existingPoints) || existingPoints.length === 0) {
                return point3D;
            }

            let tooClose = false;
            for (const other of existingPoints) {
                if (distance2D(point3D, other) < minSpacing) {
                    tooClose = true;
                    break;
                }
            }
            if (!tooClose) return point3D;
        }

        return bestCandidate;
    }

    function normalizeBanner(rawBanner, label) {
        const src = rawBanner && typeof rawBanner === 'object' ? rawBanner : {};
        const dangerLevel = DANGER_PRESETS[src.dangerLevel] ? src.dangerLevel : 'safe';
        const preset = DANGER_PRESETS[dangerLevel] || DANGER_PRESETS.safe;
        return {
            enabled: src.enabled !== false,
            title: String(src.title || label || 'Nova Região').trim().slice(0, 100),
            subtitle: String(src.subtitle || '').trim().slice(0, 160),
            dangerLevel,
            theme: String(src.theme || 'dark-arcane').trim().slice(0, 40),
            durationMs: Math.round(clampNumber(src.durationMs, 1500, 15000, 4500)),
            soundEvent: String(src.soundEvent !== undefined ? src.soundEvent : (preset?.defaultSound || 'UI_Location_Discover_Safe')).trim().slice(0, 120),
            screenVfx: String(src.screenVfx !== undefined ? src.screenVfx : (preset?.defaultVfx || 'gold_vignette_subtle')).trim().slice(0, 80),
        };
    }

    function normalizeRules(rawRules) {
        const src = rawRules && typeof rawRules === 'object' ? rawRules : {};
        const blockedSpellCategories = Array.isArray(src.blockedSpellCategories)
            ? [...new Set(src.blockedSpellCategories.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean))]
            : [];
        const allowedHouses = Array.isArray(src.allowedHouses)
            ? [...new Set(src.allowedHouses.map((h) => String(h || '').trim().toLowerCase()).filter(Boolean))]
            : [];

        return {
            pvpAllowed: src.pvpAllowed !== false,
            allowBroomFlight: src.allowBroomFlight !== false,
            blockedSpellCategories,
            manaRegenMultiplier: round2(clampNumber(src.manaRegenMultiplier, 0, 5, 1.0)),
            allowedHouses,
        };
    }

    function normalizeMobSpawner(raw, index = 0) {
        if (!raw || typeof raw !== 'object') return null;
        const archetypeId = String(raw.archetypeId || '').trim().slice(0, 96);
        if (!archetypeId) return null;
        const spawnerId = sanitizeZoneId(raw.spawnerId || `${archetypeId}_${index + 1}`) || `spawner_${index + 1}`;
        const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
        const activeTime = ACTIVE_TIMES.includes(String(raw.activeTime || 'any').toLowerCase())
            ? String(raw.activeTime).toLowerCase()
            : 'any';
        const lootTable = Array.isArray(raw.lootTable)
            ? raw.lootTable
                .filter((item) => item && typeof item === 'object' && String(item.itemId || '').trim())
                .map((item) => {
                    const min = Math.max(1, Math.trunc(Number(item.min) || 1));
                    const max = Math.max(min, Math.trunc(Number(item.max) || min));
                    return {
                        itemId: String(item.itemId).trim().slice(0, 80),
                        chance: round2(clampNumber(item.chance, 0.01, 1.0, 1.0)),
                        min,
                        max,
                    };
                })
            : [];

        return {
            spawnerId,
            displayName: String(raw.displayName || archetypeId).trim().slice(0, 80),
            archetypeId,
            maxAlive: Math.trunc(clampNumber(raw.maxAlive, 1, 25, 3)),
            respawnSec: Math.trunc(clampNumber(raw.respawnSec, 5, 86400, 45)),
            activeTime,
            patrolRadius: round2(clampNumber(raw.patrolRadius, 0, 10000, 800)),
            aggroRadius: round2(clampNumber(raw.aggroRadius, 100, 15000, 1500)),
            stats: {
                level: Math.trunc(clampNumber(stats.level, 1, 50, 10)),
                maxHealth: Math.trunc(clampNumber(stats.maxHealth, 50, 1000000, 450)),
                damageMultiplier: round2(clampNumber(stats.damageMultiplier, 0.1, 10, 1.0)),
                moveSpeedMultiplier: round2(clampNumber(stats.moveSpeedMultiplier, 0.25, 3.0, 1.0)),
                scale: round2(clampNumber(stats.scale, 0.5, 2.5, 1.0)),
            },
            lootTable,
        };
    }

    function normalizeResourcePool(raw, index = 0) {
        if (!raw || typeof raw !== 'object') return null;
        const nodePoolId = sanitizeZoneId(raw.nodePoolId || raw.label || `pool_${index + 1}`) || `pool_${index + 1}`;
        const harvestMethod = HARVEST_METHODS.includes(String(raw.harvestMethod || '').toLowerCase())
            ? String(raw.harvestMethod).toLowerCase()
            : 'spell_or_interact';
        const requiredSpells = Array.isArray(raw.requiredSpells)
            ? [...new Set(raw.requiredSpells.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))]
            : [];
        const variants = Array.isArray(raw.variants)
            ? raw.variants
                .filter((v) => v && typeof v === 'object' && String(v.propAsset || '').trim() && String(v.itemId || '').trim())
                .map((v) => {
                    const minYield = Math.max(1, Math.trunc(Number(v.minYield) || 1));
                    const maxYield = Math.max(minYield, Math.trunc(Number(v.maxYield) || minYield));
                    return {
                        weight: Math.max(1, Math.trunc(Number(v.weight) || 10)),
                        propAsset: String(v.propAsset).trim().slice(0, 220),
                        itemId: String(v.itemId).trim().slice(0, 80),
                        minYield,
                        maxYield,
                    };
                })
            : [];

        if (!variants.length) return null;

        return {
            nodePoolId,
            label: String(raw.label || nodePoolId).trim().slice(0, 80),
            maxNodes: Math.trunc(clampNumber(raw.maxNodes, 1, 30, 4)),
            minSpacingUnits: round2(clampNumber(raw.minSpacingUnits, 50, 10000, 400)),
            respawnSec: Math.trunc(clampNumber(raw.respawnSec, 5, 86400, 120)),
            harvestMethod,
            requiredSpells,
            hitsRequired: Math.trunc(clampNumber(raw.hitsRequired, 1, 10, 1)),
            variants,
        };
    }

    /**
     * Normaliza e valida uma definição completa de zona (para persistência e runtime).
     */
    function normalizeZoneDefinition(zoneIdInput, rawZone) {
        const zoneId = sanitizeZoneId(zoneIdInput || rawZone?.zoneId || rawZone?.id);
        if (!zoneId) {
            throw new TypeError('zoneId inválido: use apenas letras, números, hífen ou sublinhado.');
        }
        if (!rawZone || typeof rawZone !== 'object' || Array.isArray(rawZone)) {
            throw new TypeError(`Definição inválida para zona '${zoneId}'.`);
        }

        const type = normalizeZoneType(rawZone.type);
        const label = String(rawZone.label || zoneId).trim().slice(0, 100);
        const virtualWorld = Number.isSafeInteger(Number(rawZone.virtualWorld)) ? Number(rawZone.virtualWorld) : 0;
        const floorId = rawZone.floorId !== undefined && rawZone.floorId !== null && rawZone.floorId !== ''
            ? Math.trunc(Number(rawZone.floorId))
            : null;
        const areaId = rawZone.areaId ? String(rawZone.areaId).trim().slice(0, 120) : null;

        let minZ = Number(rawZone.minZ);
        let maxZ = Number(rawZone.maxZ);
        if (!Number.isFinite(minZ)) minZ = -100000;
        if (!Number.isFinite(maxZ)) maxZ = 100000;
        if (minZ > maxZ) {
            const swap = minZ;
            minZ = maxZ;
            maxZ = swap;
        }

        const normalized = {
            zoneId,
            label,
            type,
            enabled: rawZone.enabled !== false,
            locked: rawZone.locked === true,
            virtualWorld,
            floorId: Number.isFinite(floorId) ? floorId : null,
            areaId,
            minZ: round2(minZ),
            maxZ: round2(maxZ),
        };

        if (type === 'poly') {
            const pts = Array.isArray(rawZone.points) ? rawZone.points.map(normalizePoint2D).filter(Boolean) : [];
            if (pts.length < 3) {
                throw new TypeError(`Polígono '${zoneId}' precisa de pelo menos 3 vértices.`);
            }
            normalized.points = pts;
        } else if (type === 'box') {
            const center = normalizePoint3D(rawZone.center || rawZone.points?.[0], (minZ + maxZ) * 0.5);
            if (!center) {
                throw new TypeError(`BoxZone '${zoneId}' precisa de um ponto central válido.`);
            }
            normalized.center = center;
            normalized.length = round2(clampNumber(rawZone.length, 20, 500000, 600));
            normalized.width = round2(clampNumber(rawZone.width, 20, 500000, 600));
            normalized.heading = round2(((Number(rawZone.heading) || 0) % 360 + 360) % 360);
        } else {
            const center = normalizePoint3D(rawZone.center || rawZone.points?.[0], (minZ + maxZ) * 0.5);
            if (!center) {
                throw new TypeError(`SphereZone '${zoneId}' precisa de um ponto central válido.`);
            }
            normalized.center = center;
            normalized.radius = round2(clampNumber(rawZone.radius, 20, 500000, 500));
            normalized.useZ = rawZone.useZ !== false;
        }

        normalized.banner = normalizeBanner(rawZone.banner, label);
        const effectiveDangerLevel = DANGER_PRESETS[rawZone.banner?.dangerLevel]
            ? rawZone.banner.dangerLevel
            : (DANGER_PRESETS[rawZone.dangerLevel] ? rawZone.dangerLevel : normalized.banner.dangerLevel);
        const presetFallbackColor = normalizeHexColor(DANGER_PRESETS[effectiveDangerLevel]?.accentColor) || '#7EB87A';
        normalized.color = normalizeHexColor(rawZone.color)
            || normalizeHexColor(rawZone.borderColor)
            || presetFallbackColor;
        normalized.rules = normalizeRules(rawZone.rules);
        normalized.proceduralMobs = Array.isArray(rawZone.proceduralMobs)
            ? rawZone.proceduralMobs.map((m, idx) => normalizeMobSpawner(m, idx)).filter(Boolean)
            : [];
        normalized.proceduralResources = Array.isArray(rawZone.proceduralResources)
            ? rawZone.proceduralResources.map((r, idx) => normalizeResourcePool(r, idx)).filter(Boolean)
            : [];

        normalized._bounds = computeZoneBounds(normalized);
        normalized._centroid = computeZoneCentroid(normalized);
        normalized._areaM2 = computeZoneAreaM2(normalized);

        return normalized;
    }

    /**
     * Remove campos internos cacheados (_bounds, _centroid, _areaM2) para serialização JSON limpa.
     */
    function serializeZoneDefinition(zone) {
        if (!zone || typeof zone !== 'object') return null;
        const copy = { ...zone };
        delete copy._bounds;
        delete copy._centroid;
        delete copy._areaM2;
        delete copy.zoneId;
        if (copy.areaId === null) delete copy.areaId;
        return copy;
    }

    const api = Object.freeze({
        round2,
        clampNumber,
        sanitizeZoneId,
        normalizeHexColor,
        normalizePoint2D,
        normalizePoint3D,
        normalizeZoneType,
        computePolygonBounds,
        computeZoneBounds,
        getBoxCorners,
        computePolygonAreaM2,
        computeZoneAreaM2,
        computeZoneCentroid,
        isPointInPoly2D,
        isPointInPolyZone,
        isPointInBoxZone,
        isPointInSphereZone,
        isPointInZone,
        distance2D,
        distance3D,
        sampleRandomPointInPoly,
        sampleRandomPointInZone,
        normalizeZoneDefinition,
        serializeZoneDefinition,
    });

    global.__viccsZonesGeometry = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);

