// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Diegetic Mob State Glyph (Opção A, SEM barra HP)
// Arquivo: ui/hud/mob-state-glyph.js
// Descrição: Pool fixo GPU-composited (12 nós DOM reutilizáveis),
//            transform: translate3d(), filtro <= 25m, 20–30Hz.
//            Âmbar (wounded) -> Carmesim pulsante (critical).
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsMobStateGlyph = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const MAX_POOL_SIZE = 12;
    const MAX_DISTANCE_METERS = 25;
    const DEFAULT_MIN_UPDATE_MS = 33; // ~30Hz (20–30Hz budget)

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function resolveViewport(explicit) {
        const w = toFiniteNumber(explicit?.width)
            ?? (typeof window !== 'undefined' ? toFiniteNumber(window.innerWidth) : null)
            ?? 1920;
        const h = toFiniteNumber(explicit?.height)
            ?? (typeof window !== 'undefined' ? toFiniteNumber(window.innerHeight) : null)
            ?? 1080;
        return { width: Math.max(1, w), height: Math.max(1, h) };
    }

    function resolveDistanceMeters(entry, camera = null) {
        if (!entry || typeof entry !== 'object') return Infinity;
        const dm = toFiniteNumber(entry.distanceMeters);
        if (dm !== null) return dm;
        const dShort = toFiniteNumber(entry.distanceM);
        if (dShort !== null) return dShort;
        const dCm = toFiniteNumber(entry.distanceCm);
        if (dCm !== null) return dCm / 100;
        const dRaw = toFiniteNumber(entry.distance);
        if (dRaw !== null) {
            return entry.unit === 'cm' ? dRaw / 100 : dRaw;
        }
        const camPos = camera?.position;
        const pos = entry.pos;
        if (camPos && pos) {
            const cx = toFiniteNumber(camPos.x);
            const cy = toFiniteNumber(camPos.y);
            const cz = toFiniteNumber(camPos.z);
            const px = toFiniteNumber(pos.x);
            const py = toFiniteNumber(pos.y);
            const pz = toFiniteNumber(pos.z);
            if (cx !== null && cy !== null && cz !== null && px !== null && py !== null && pz !== null) {
                return Math.hypot(px - cx, py - cy, pz - cz) / 100;
            }
        }
        return Infinity;
    }

    // Projeta posição 3D Unreal (cm, left-handed Z-up) usando Camera.capture()
    function projectWorldToScreen(worldPos, camera, viewport = null) {
        if (!worldPos || !camera?.position || !camera?.rotation) return null;
        const px = toFiniteNumber(worldPos.x);
        const py = toFiniteNumber(worldPos.y);
        const pz = toFiniteNumber(worldPos.z);
        const cx = toFiniteNumber(camera.position.x);
        const cy = toFiniteNumber(camera.position.y);
        const cz = toFiniteNumber(camera.position.z);
        if (px === null || py === null || pz === null || cx === null || cy === null || cz === null) {
            return null;
        }
        const pitchDeg = toFiniteNumber(camera.rotation.pitch) ?? 0;
        const yawDeg = toFiniteNumber(camera.rotation.yaw) ?? 0;
        const pitchRad = (pitchDeg * Math.PI) / 180;
        const yawRad = (yawDeg * Math.PI) / 180;
        const cp = Math.cos(pitchRad);
        const sp = Math.sin(pitchRad);
        const cyaw = Math.cos(yawRad);
        const syaw = Math.sin(yawRad);

        // Eixos UE (left-handed Z-up: +X frente, +Y direita, +Z cima)
        const fx = cp * cyaw, fy = cp * syaw, fz = sp;
        const rx = -syaw, ry = cyaw, rz = 0;
        const ux = -sp * cyaw, uy = -sp * syaw, uz = cp;

        const dx = px - cx;
        const dy = py - cy;
        const dz = pz - cz;
        const forwardDist = dx * fx + dy * fy + dz * fz;
        if (forwardDist <= 10) return { x: -1, y: -1, visible: false };

        const rightDist = dx * rx + dy * ry + dz * rz;
        const upDist = dx * ux + dy * uy + dz * uz;
        const fovDeg = Math.max(20, Math.min(140, toFiniteNumber(camera.fov) ?? 90));
        const tanHalfH = Math.tan((fovDeg * Math.PI) / 360);
        const vp = resolveViewport(viewport);
        const aspect = vp.width / vp.height;

        const ndcX = (rightDist / forwardDist) / tanHalfH;
        const ndcY = (upDist / forwardDist) / (tanHalfH / aspect);
        if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return null;
        if (ndcX < -1.05 || ndcX > 1.05 || ndcY < -1.05 || ndcY > 1.05) {
            return { x: -1, y: -1, visible: false };
        }
        return {
            x: (0.5 + 0.5 * ndcX) * vp.width,
            y: (0.5 - 0.5 * ndcY) * vp.height,
            visible: true,
        };
    }

    function createMobStateGlyphController({
        poolSize = MAX_POOL_SIZE,
        maxDistanceMeters = MAX_DISTANCE_METERS,
        minUpdateIntervalMs = DEFAULT_MIN_UPDATE_MS,
        projector = null,
        now = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now()),
    } = {}) {
        const size = Math.max(1, Math.min(32, Math.trunc(Number(poolSize) || MAX_POOL_SIZE)));
        const distLimit = Math.max(1, Number(maxDistanceMeters) || MAX_DISTANCE_METERS);
        const minInterval = Math.max(33, Math.min(50, Math.trunc(Number(minUpdateIntervalMs) || DEFAULT_MIN_UPDATE_MS)));

        let layerEl = null;
        let nodes = [];
        let projectFn = typeof projector === 'function' ? projector : null;
        let lastRenderAt = -Infinity;
        let activeCount = 0;
        let statsUpdates = 0;
        let statsSkipped = 0;
        let statsTotalFrameMs = 0;
        let statsMaxFrameMs = 0;
        let statsLastFrameMs = 0;

        function buildGlyphNode() {
            if (typeof document === 'undefined') return null;
            const el = document.createElement('div');
            el.className = 'mob-glyph is-hidden';
            el.setAttribute('aria-hidden', 'true');
            el.style.transform = 'translate3d(-9999px, -9999px, 0)';
            el.style.opacity = '0';

            const core = document.createElement('span');
            core.className = 'mob-glyph-rune';
            const ring = document.createElement('span');
            ring.className = 'mob-glyph-aura';
            el.appendChild(ring);
            el.appendChild(core);
            return el;
        }

        function init(container) {
            if (!container || typeof document === 'undefined') return false;
            destroy();
            layerEl = document.createElement('div');
            layerEl.className = 'hud-mob-glyph-layer';
            layerEl.setAttribute('aria-hidden', 'true');
            nodes = [];
            for (let i = 0; i < size; i += 1) {
                const node = buildGlyphNode();
                if (node) {
                    layerEl.appendChild(node);
                    nodes.push(node);
                }
            }
            container.appendChild(layerEl);
            return true;
        }

        function hideNode(node) {
            if (!node) return;
            node.className = 'mob-glyph is-hidden';
            node.style.opacity = '0';
            node.style.transform = 'translate3d(-9999px, -9999px, 0)';
            if (node.dataset) {
                node.dataset.npcId = '';
                node.dataset.targetType = '';
                node.dataset.targetId = '';
            }
        }

        function scaleScreenPoint(point, isNormalized, viewport) {
            if (!point) return null;
            const sx = toFiniteNumber(point.x);
            const sy = toFiniteNumber(point.y);
            if (sx === null || sy === null || point.visible === false) {
                return point.visible === false ? { x: -1, y: -1, visible: false } : null;
            }
            if (isNormalized || point.normalized === true || point.unit === 'normalized') {
                const vp = resolveViewport(viewport);
                return { x: sx * vp.width, y: sy * vp.height, visible: true };
            }
            return { x: sx, y: sy, visible: true };
        }

        function projectEntry(entry, camera, viewport = null) {
            if (!entry || entry.visible === false) {
                return { x: -1, y: -1, visible: false };
            }
            const directX = toFiniteNumber(entry.screenX);
            const directY = toFiniteNumber(entry.screenY);
            if (directX !== null && directY !== null) {
                const isNorm = entry.normalized === true
                    || entry.screenNormalized === true
                    || entry.screenUnit === 'normalized';
                return scaleScreenPoint(
                    { x: directX, y: directY, visible: true },
                    isNorm,
                    viewport,
                );
            }
            if (projectFn && entry.pos) {
                try {
                    const projected = projectFn(entry.pos, camera || null, entry);
                    return scaleScreenPoint(projected, false, viewport);
                } catch (_) {
                    return null;
                }
            }
            if (entry.pos && camera?.position && camera?.rotation) {
                return projectWorldToScreen(entry.pos, camera, viewport);
            }
            return null;
        }

        function filterAndRank(entries = [], camera = null) {
            const visible = [];
            for (const entry of Array.isArray(entries) ? entries : []) {
                if (!entry || typeof entry !== 'object') continue;
                if (entry.visible === false || entry.isSelf === true) continue;
                const state = String(entry.state || '').toLowerCase();
                if (state !== 'wounded' && state !== 'critical') continue;
                const distM = resolveDistanceMeters(entry, camera);
                if (!Number.isFinite(distM) || distM > distLimit) continue;
                visible.push({ ...entry, state, distanceMeters: distM });
            }
            // Prioridade: críticos primeiro, depois mais próximos
            visible.sort((a, b) => {
                if (a.state !== b.state) return a.state === 'critical' ? -1 : 1;
                return a.distanceMeters - b.distanceMeters;
            });
            return visible.slice(0, size);
        }

        function update(entries = [], options = {}) {
            const ts = now();
            if (!options.force && ts - lastRenderAt < minInterval) {
                statsSkipped += 1;
                return { skipped: true, activeCount };
            }
            lastRenderAt = ts;

            const camera = options.camera || null;
            const viewport = options.viewport || null;
            const ranked = filterAndRank(entries, camera);
            let used = 0;

            for (const entry of ranked) {
                const screen = projectEntry(entry, camera, viewport);
                if (!screen || screen.visible === false || !Number.isFinite(screen.x) || !Number.isFinite(screen.y)) {
                    continue;
                }
                const node = nodes[used];
                if (!node) break;

                const distScale = Math.max(0.72, Math.min(1.12, 1.12 - (entry.distanceMeters / distLimit) * 0.4));
                const nextClass = entry.state === 'critical'
                    ? 'mob-glyph is-critical'
                    : 'mob-glyph is-wounded';
                if (node.className !== nextClass) {
                    node.className = nextClass;
                }
                if (node.dataset) {
                    const resolvedId = entry.npcId ?? entry.targetId ?? '';
                    node.dataset.npcId = String(resolvedId);
                    node.dataset.targetType = String(entry.targetType || 'npc');
                    node.dataset.targetId = String(entry.targetId ?? resolvedId);
                }
                node.style.opacity = entry.state === 'critical' ? '0.96' : '0.84';
                node.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) scale(${distScale.toFixed(2)})`;
                used += 1;
            }

            for (let i = used; i < nodes.length; i += 1) {
                hideNode(nodes[i]);
            }
            activeCount = used;
            const elapsed = Math.max(0, now() - ts);
            statsUpdates += 1;
            statsTotalFrameMs += elapsed;
            statsLastFrameMs = elapsed;
            if (elapsed > statsMaxFrameMs) statsMaxFrameMs = elapsed;
            return { skipped: false, activeCount: used, candidates: ranked.length, frameMs: elapsed };
        }

        function clear() {
            for (const node of nodes) hideNode(node);
            activeCount = 0;
        }

        function destroy() {
            clear();
            if (layerEl && layerEl.parentNode) {
                layerEl.parentNode.removeChild(layerEl);
            }
            layerEl = null;
            nodes = [];
        }

        function getStats() {
            return {
                poolSize: nodes.length || size,
                activeCount,
                maxDistanceMeters: distLimit,
                minUpdateIntervalMs: minInterval,
                updates: statsUpdates,
                skippedUpdates: statsSkipped,
                avgFrameMs: statsUpdates > 0 ? statsTotalFrameMs / statsUpdates : 0,
                maxFrameMs: statsMaxFrameMs,
                lastFrameMs: statsLastFrameMs,
            };
        }

        return Object.freeze({
            MAX_POOL_SIZE: size,
            MAX_DISTANCE_METERS: distLimit,
            MIN_UPDATE_INTERVAL_MS: minInterval,
            init,
            setCameraProjector: (fn) => { projectFn = typeof fn === 'function' ? fn : null; },
            filterAndRank,
            update,
            clear,
            destroy,
            getStats,
            getPoolStats: () => ({ poolSize: nodes.length || size, activeCount, maxDistanceMeters: distLimit, minUpdateIntervalMs: minInterval }),
        });
    }

    const defaultInstance = createMobStateGlyphController();

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('viccs:hud:mobGlyphs', (ev) => {
            const detail = ev?.detail || {};
            defaultInstance.update(detail.entries || detail.glyphs || [], { camera: detail.camera || null, force: Boolean(detail.force) });
        });
    }

    return Object.freeze({
        MAX_POOL_SIZE,
        MAX_DISTANCE_METERS,
        DEFAULT_MIN_UPDATE_MS,
        createMobStateGlyphController,
        resolveDistanceMeters,
        projectWorldToScreen,
        init: defaultInstance.init,
        setCameraProjector: defaultInstance.setCameraProjector,
        update: defaultInstance.update,
        clear: defaultInstance.clear,
        destroy: defaultInstance.destroy,
        getStats: defaultInstance.getStats,
        getPoolStats: defaultInstance.getPoolStats,
    });
});
