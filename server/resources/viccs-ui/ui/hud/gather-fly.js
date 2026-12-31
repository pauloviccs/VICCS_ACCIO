// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Gather Loot Fly Arc HUD Controller
// File: ui/hud/gather-fly.js
// Description: Fixed DOM pool of exactly 10 reusable nodes
//              (.viccs-gfly-node). Animates gathered items along
//              a quadratic Bezier curve from the node's screen
//              position into #hud-inv-hint (GPU transform/opacity).
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsGatherFly = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const POOL_SIZE = 10;
    const DEFAULT_DURATION_MS = 680;
    const STAGGER_MS = 85;
    const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function normalizeHexColor(value, fallback = '#E8C56B') {
        if (typeof value !== 'string') return fallback;
        const trimmed = value.trim();
        return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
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

    function prefersReducedMotion() {
        try {
            return typeof window !== 'undefined'
                && typeof window.matchMedia === 'function'
                && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        } catch (_) {
            return false;
        }
    }

    function easeInOutCubic(t) {
        return t < 0.5
            ? 4 * t * t * t
            : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function quadBezier(p0, p1, p2, t) {
        const inv = 1 - t;
        return inv * inv * p0 + 2 * inv * t * p1 + t * t * p2;
    }

    function setStyleVar(el, name, value) {
        if (!el || !el.style) return;
        if (typeof el.style.setProperty === 'function') {
            el.style.setProperty(name, value);
        } else {
            el.style[name] = value;
        }
    }

    function createGatherFlyController({
        now = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now()),
        raf = (cb) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : setTimeout(() => cb(now()), 16)),
        caf = (id) => {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
            else clearTimeout(id);
        },
        getTargetRect = null,
    } = {}) {
        let layerEl = null;
        let nodes = [];
        let flights = [];
        let rafId = null;
        let pulseTimer = null;

        function buildNode() {
            if (typeof document === 'undefined') return null;
            const el = document.createElement('div');
            el.className = 'viccs-gfly-node is-hidden';
            el.setAttribute('aria-hidden', 'true');
            el.style.opacity = '0';
            el.style.transform = 'translate3d(-9999px, -9999px, 0) scale(0.5)';

            const glow = document.createElement('span');
            glow.className = 'viccs-gfly-glow';

            const icon = document.createElement('img');
            icon.className = 'viccs-gfly-icon';
            icon.alt = '';
            icon.onerror = () => {
                icon.style.opacity = '0';
            };

            const qty = document.createElement('span');
            qty.className = 'viccs-gfly-qty';
            qty.textContent = '';

            el.appendChild(glow);
            el.appendChild(icon);
            el.appendChild(qty);

            el._iconEl = icon;
            el._qtyEl = qty;
            return el;
        }

        function hideNode(node) {
            if (!node) return;
            node.className = 'viccs-gfly-node is-hidden';
            node.style.opacity = '0';
            node.style.transform = 'translate3d(-9999px, -9999px, 0) scale(0.5)';
            if (node._qtyEl) node._qtyEl.textContent = '';
            if (node._iconEl) node._iconEl.style.opacity = '1';
        }

        function stopLoop() {
            if (rafId !== null) {
                try { caf(rafId); } catch (_) {}
                rafId = null;
            }
        }

        function init(container) {
            if (!container || typeof document === 'undefined') return false;
            destroy();
            layerEl = document.createElement('div');
            layerEl.className = 'hud-gather-fly-layer';
            layerEl.setAttribute('aria-hidden', 'true');
            nodes = [];
            flights = [];
            for (let i = 0; i < POOL_SIZE; i += 1) {
                const node = buildNode();
                if (node) {
                    layerEl.appendChild(node);
                    nodes.push(node);
                }
                flights.push(null);
            }
            container.appendChild(layerEl);
            return true;
        }

        function resolveTargetPoint(viewport) {
            const vp = resolveViewport(viewport);
            let rect = null;
            if (typeof getTargetRect === 'function') {
                try { rect = getTargetRect(); } catch (_) { rect = null; }
            } else if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
                const hint = document.getElementById('hud-inv-hint');
                if (hint && typeof hint.getBoundingClientRect === 'function') {
                    rect = hint.getBoundingClientRect();
                }
            }
            if (rect && rect.width > 0 && rect.height > 0) {
                return {
                    x: rect.left + rect.width * 0.5,
                    y: rect.top + rect.height * 0.5,
                };
            }
            return { x: vp.width - 86, y: vp.height - 48 };
        }

        function triggerBagPulse() {
            if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
            const hint = document.getElementById('hud-inv-hint');
            if (!hint || !hint.classList) return;
            hint.classList.remove('viccs-inv-pulse');
            // Force animation restart without reading layout twice
            if (pulseTimer !== null) {
                clearTimeout(pulseTimer);
                pulseTimer = null;
            }
            pulseTimer = setTimeout(() => {
                pulseTimer = null;
                try { hint.classList.remove('viccs-inv-pulse'); } catch (_) {}
            }, 380);
            try { void hint.offsetWidth; } catch (_) {}
            hint.classList.add('viccs-inv-pulse');
        }

        function findFreeSlot() {
            for (let i = 0; i < flights.length; i += 1) {
                if (!flights[i]) return i;
            }
            // Recycle the flight furthest along
            let bestIdx = 0;
            let bestStart = Infinity;
            for (let i = 0; i < flights.length; i += 1) {
                if (flights[i] && flights[i].startAt < bestStart) {
                    bestStart = flights[i].startAt;
                    bestIdx = i;
                }
            }
            return bestIdx;
        }

        function step(ts) {
            const currentTs = typeof ts === 'number' ? ts : now();
            let active = 0;

            for (let i = 0; i < flights.length; i += 1) {
                const f = flights[i];
                const node = nodes[i];
                if (!f || !node) continue;

                const elapsed = currentTs - f.startAt;
                if (elapsed < 0) {
                    // Waiting for stagger delay
                    node.style.opacity = '0';
                    active += 1;
                    continue;
                }

                const rawT = Math.min(1, elapsed / f.durationMs);
                const t = easeInOutCubic(rawT);
                const x = quadBezier(f.startX, f.ctrlX, f.endX, t);
                const y = quadBezier(f.startY, f.ctrlY, f.endY, t);

                let scale = 1.0;
                if (rawT < 0.2) {
                    scale = 0.65 + (rawT / 0.2) * 0.5;
                } else {
                    scale = 1.15 - ((rawT - 0.2) / 0.8) * 0.58;
                }

                let opacity = 1.0;
                if (rawT > 0.82) {
                    opacity = Math.max(0, 1 - (rawT - 0.82) / 0.18);
                }

                if (node.className !== 'viccs-gfly-node is-flying') {
                    node.className = 'viccs-gfly-node is-flying';
                }
                node.style.opacity = opacity.toFixed(3);
                node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(2)})`;

                if (rawT >= 1) {
                    flights[i] = null;
                    hideNode(node);
                    triggerBagPulse();
                } else {
                    active += 1;
                }
            }

            if (active > 0) {
                rafId = raf(step);
            } else {
                rafId = null;
            }
        }

        function launch(payload = {}, options = {}) {
            if (!nodes.length) return { launched: 0, poolSize: POOL_SIZE };
            const items = Array.isArray(payload.items) ? payload.items : [];
            if (!items.length) return { launched: 0, poolSize: POOL_SIZE };

            const vp = resolveViewport(options?.viewport || payload.viewport || null);
            const sxRaw = toFiniteNumber(payload.screenX) ?? 0.5;
            const syRaw = toFiniteNumber(payload.screenY) ?? 0.48;
            const isNorm = payload.normalized !== false && Math.abs(sxRaw) <= 1.5 && Math.abs(syRaw) <= 1.5;
            const baseStartX = isNorm ? sxRaw * vp.width : sxRaw;
            const baseStartY = isNorm ? syRaw * vp.height : syRaw;
            const target = resolveTargetPoint(vp);
            const color = normalizeHexColor(payload.color, '#E8C56B');
            const reduced = prefersReducedMotion();
            const startTs = now();

            let launched = 0;
            for (let i = 0; i < items.length && i < POOL_SIZE; i += 1) {
                const item = items[i];
                if (!item || typeof item !== 'object') continue;
                const slotIdx = findFreeSlot();
                const node = nodes[slotIdx];
                if (!node) continue;

                const qty = Math.max(1, Math.min(999, Math.trunc(toFiniteNumber(item.qty) ?? 1)));
                const spreadX = (i - (items.length - 1) * 0.5) * 24;
                const startX = baseStartX + spreadX;
                const startY = baseStartY + ((i % 2 === 0 ? -1 : 1) * 8);
                const midX = (startX + target.x) * 0.5;
                const midY = Math.min(startY, target.y) - (110 + (i % 3) * 28);

                setStyleVar(node, '--gfly-color', color);
                if (node._iconEl) {
                    const iconSrc = String(item.icon || '').trim();
                    node._iconEl.style.opacity = iconSrc ? '1' : '0';
                    if (iconSrc && node._iconEl.src !== iconSrc) {
                        node._iconEl.src = iconSrc;
                    }
                }
                if (node._qtyEl) {
                    node._qtyEl.textContent = `×${qty}`;
                }

                flights[slotIdx] = {
                    startX,
                    startY,
                    ctrlX: midX,
                    ctrlY: midY,
                    endX: target.x,
                    endY: target.y,
                    startAt: reduced ? startTs : (startTs + i * STAGGER_MS),
                    durationMs: reduced ? 160 : (toFiniteNumber(payload.durationMs) ?? DEFAULT_DURATION_MS),
                };
                launched += 1;
            }

            if (launched > 0 && rafId === null) {
                rafId = raf(step);
            }
            return { launched, poolSize: nodes.length };
        }

        function getActiveCount() {
            let count = 0;
            for (let i = 0; i < flights.length; i += 1) {
                if (flights[i]) count += 1;
            }
            return count;
        }

        function clear() {
            stopLoop();
            if (pulseTimer !== null) {
                clearTimeout(pulseTimer);
                pulseTimer = null;
            }
            for (let i = 0; i < nodes.length; i += 1) {
                flights[i] = null;
                hideNode(nodes[i]);
            }
        }

        function destroy() {
            clear();
            if (layerEl && layerEl.parentNode) {
                layerEl.parentNode.removeChild(layerEl);
            }
            layerEl = null;
            nodes = [];
            flights = [];
        }

        return Object.freeze({
            POOL_SIZE,
            init,
            launch,
            step,
            clear,
            destroy,
            getNodes: () => nodes.slice(),
            getStats: () => ({
                poolSize: POOL_SIZE,
                mountedNodes: nodes.length,
                activeCount: getActiveCount(),
                loopActive: rafId !== null,
            }),
        });
    }

    const defaultInstance = createGatherFlyController();

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('viccs:hud:gatherFly', (ev) => {
            defaultInstance.launch(ev?.detail || {});
        });
    }

    return Object.freeze({
        POOL_SIZE,
        createGatherFlyController,
        init: defaultInstance.init,
        launch: defaultInstance.launch,
        clear: defaultInstance.clear,
        destroy: defaultInstance.destroy,
        getStats: defaultInstance.getStats,
    });
});
