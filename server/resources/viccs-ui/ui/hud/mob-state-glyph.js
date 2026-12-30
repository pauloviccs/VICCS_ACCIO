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

    function resolveDistanceMeters(entry) {
        if (!entry || typeof entry !== 'object') return Infinity;
        if (Number.isFinite(Number(entry.distanceMeters))) {
            return Number(entry.distanceMeters);
        }
        if (Number.isFinite(Number(entry.distanceCm))) {
            return Number(entry.distanceCm) / 100;
        }
        if (Number.isFinite(Number(entry.distance))) {
            return entry.unit === 'cm' ? Number(entry.distance) / 100 : Number(entry.distance);
        }
        return 0;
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
            node.dataset.npcId = '';
        }

        function projectEntry(entry, camera) {
            if (Number.isFinite(Number(entry.screenX)) && Number.isFinite(Number(entry.screenY))) {
                return { x: Number(entry.screenX), y: Number(entry.screenY), visible: entry.visible !== false };
            }
            if (projectFn && entry.pos) {
                try {
                    return projectFn(entry.pos, camera || null, entry);
                } catch (_) {
                    return null;
                }
            }
            return null;
        }

        function filterAndRank(entries = []) {
            const visible = [];
            for (const entry of Array.isArray(entries) ? entries : []) {
                if (!entry || typeof entry !== 'object') continue;
                const state = String(entry.state || '').toLowerCase();
                if (state !== 'wounded' && state !== 'critical') continue;
                const distM = resolveDistanceMeters(entry);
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
                return { skipped: true, activeCount };
            }
            lastRenderAt = ts;

            const ranked = filterAndRank(entries);
            const camera = options.camera || null;
            let used = 0;

            for (const entry of ranked) {
                const screen = projectEntry(entry, camera);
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
                node.dataset.npcId = String(entry.npcId || '');
                node.style.opacity = entry.state === 'critical' ? '0.96' : '0.84';
                node.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) scale(${distScale.toFixed(2)})`;
                used += 1;
            }

            for (let i = used; i < nodes.length; i += 1) {
                hideNode(nodes[i]);
            }
            activeCount = used;
            return { skipped: false, activeCount: used, candidates: ranked.length };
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
        init: defaultInstance.init,
        setCameraProjector: defaultInstance.setCameraProjector,
        update: defaultInstance.update,
        clear: defaultInstance.clear,
        destroy: defaultInstance.destroy,
        getPoolStats: defaultInstance.getPoolStats,
    });
});
