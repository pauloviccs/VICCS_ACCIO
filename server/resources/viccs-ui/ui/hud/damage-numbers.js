// ===============================================================
// VICCS Accio - Floating Damage Numbers HUD Controller
// File: ui/hud/damage-numbers.js
// Description: Fixed DOM pool of exactly 24 reusable nodes
//              (.viccs-dmg-node). Pure GPU transform/opacity
//              rendering, zero dynamic DOM allocation in loop.
// ===============================================================

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsDamageNumbers = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const POOL_SIZE = 24;
    const MIN_SIZE = 0.6;
    const MAX_SIZE = 1.8;
    const MAX_LABEL_LEN = 36;
    const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

    const DEFAULT_PREFS = Object.freeze({
        enabled: true,
        size: 1.0,
        color: '#F5D276',
        critColor: '#FF5A5F',
        incomingColor: '#E06C75',
        showIncoming: true,
    });

    const KIND_DEFAULT_COLORS = Object.freeze({
        loot: '#3ECF8E',
        xp: '#7DD3FC',
    });

    function normalizeKind(rawKind, incomingFlag) {
        if (rawKind === 'loot' || rawKind === 'xp') return rawKind;
        if (rawKind === 'incoming' || incomingFlag === true) return 'incoming';
        return 'dealt';
    }

    function sanitizeLabel(raw) {
        if (typeof raw !== 'string') return '';
        return raw
            .replace(/<[^>]*>/g, '')
            .replace(/[\x00-\x1F\x7F]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, MAX_LABEL_LEN);
    }

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function normalizeHexColor(value, fallback) {
        if (typeof value !== 'string') return fallback;
        const trimmed = value.trim();
        if (!HEX_COLOR_RE.test(trimmed)) return fallback;
        return trimmed.toUpperCase();
    }

    function normalizePrefs(raw, base = DEFAULT_PREFS) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const fallback = base && typeof base === 'object' ? base : DEFAULT_PREFS;
        const sizeNum = toFiniteNumber(src.size);
        const size = sizeNum === null
            ? (toFiniteNumber(fallback.size) ?? DEFAULT_PREFS.size)
            : Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(sizeNum * 100) / 100));

        return {
            enabled: typeof src.enabled === 'boolean' ? src.enabled : Boolean(fallback.enabled),
            size,
            color: normalizeHexColor(src.color, fallback.color || DEFAULT_PREFS.color),
            critColor: normalizeHexColor(src.critColor, fallback.critColor || DEFAULT_PREFS.critColor),
            incomingColor: normalizeHexColor(src.incomingColor, fallback.incomingColor || DEFAULT_PREFS.incomingColor),
            showIncoming: typeof src.showIncoming === 'boolean' ? src.showIncoming : Boolean(fallback.showIncoming),
        };
    }

    function hexToRgba(hex, alpha) {
        const clean = normalizeHexColor(hex, '#FF5A5F').slice(1);
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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

    function formatAmount(amount, kind) {
        const n = toFiniteNumber(amount);
        if (n === null) return '';
        const display = Math.abs(n) >= 1 ? String(Math.round(n)) : String(Math.round(n * 10) / 10);
        return kind === 'incoming' ? `-${display}` : display;
    }

    function easeOutCubic(t) {
        const inv = 1 - Math.max(0, Math.min(1, t));
        return 1 - inv * inv * inv;
    }

    function createDamageNumbersController({
        initialPrefs = DEFAULT_PREFS,
    } = {}) {
        let prefs = normalizePrefs(initialPrefs, DEFAULT_PREFS);
        let layerEl = null;
        let nodes = [];
        let activeCount = 0;
        let statsUpdates = 0;

        function buildNode() {
            if (typeof document === 'undefined') return null;
            const el = document.createElement('span');
            el.className = 'viccs-dmg-node is-hidden';
            el.setAttribute('aria-hidden', 'true');
            el.style.opacity = '0';
            el.style.transform = 'translate3d(-9999px, -9999px, 0)';
            el.textContent = '';
            return el;
        }

        function setStyleVar(style, name, value) {
            if (!style) return;
            if (typeof style.setProperty === 'function') {
                style.setProperty(name, value);
            } else {
                style[name] = value;
            }
        }

        function hideNode(node) {
            if (!node) return;
            node.className = 'viccs-dmg-node is-hidden';
            node.style.opacity = '0';
            node.style.transform = 'translate3d(-9999px, -9999px, 0)';
            if (node.dataset) {
                node.dataset.dmgId = '';
                node.dataset.kind = '';
                node.dataset.crit = '0';
            }
            if (node.textContent !== '') node.textContent = '';
        }

        function init(container) {
            if (!container || typeof document === 'undefined') return false;
            destroy();
            layerEl = document.createElement('div');
            layerEl.className = 'hud-damage-numbers-layer';
            layerEl.setAttribute('aria-hidden', 'true');
            nodes = [];
            for (let i = 0; i < POOL_SIZE; i += 1) {
                const node = buildNode();
                if (node) {
                    layerEl.appendChild(node);
                    nodes.push(node);
                }
            }
            container.appendChild(layerEl);
            return true;
        }

        function resolveCoords(item, viewport) {
            const sx = toFiniteNumber(item?.screenX);
            const sy = toFiniteNumber(item?.screenY);
            if (sx === null || sy === null) return null;
            if (item.normalized === true || item.screenUnit === 'normalized') {
                const vp = resolveViewport(viewport);
                return { x: sx * vp.width, y: sy * vp.height };
            }
            return { x: sx, y: sy };
        }

        function applyNodeVisual(node, item, coords, viewport) {
            const kind = normalizeKind(item.kind, item.incoming);
            const isMetaKind = kind === 'loot' || kind === 'xp';
            const customLabel = sanitizeLabel(item.label);
            const crit = !isMetaKind && Boolean(item.crit);
            const progress = Math.max(0, Math.min(1, toFiniteNumber(item.progress) ?? 0));
            const eased = easeOutCubic(progress);
            const seedX = toFiniteNumber(item.seedX) ?? 0;
            const stackOffsetX = toFiniteNumber(item.stackOffsetX) ?? 0;
            const stackOffsetY = toFiniteNumber(item.stackOffsetY) ?? 0;

            const vp = resolveViewport(viewport);
            const risePx = kind === 'incoming' ? 42 * eased : (isMetaKind ? 52 * eased : 68 * eased);
            const driftX = seedX * (0.35 + 0.65 * eased);
            const posX = Math.max(32, Math.min(vp.width - 32, coords.x + stackOffsetX + driftX));
            const posY = Math.max(28, Math.min(vp.height - 28, coords.y + stackOffsetY - risePx));

            // Pop-in scale for fresh hits, stronger punch for crits
            let popScale = 1.0;
            if (progress < 0.14) {
                const t = progress / 0.14;
                popScale = crit ? (0.85 + 0.58 * t) : (0.88 + 0.22 * t);
            } else if (progress < 0.28) {
                const t = (progress - 0.14) / 0.14;
                popScale = crit ? (1.43 - 0.11 * t) : (1.10 - 0.10 * t);
            } else {
                popScale = crit ? 1.32 : (isMetaKind ? 0.94 : 1.0);
            }
            const finalScale = Math.max(0.4, Math.min(2.8, prefs.size * popScale));

            let opacity = 1.0;
            if (progress > 0.62) {
                opacity = Math.max(0, 1 - (progress - 0.62) / 0.38);
            }

            const explicitColor = normalizeHexColor(item.color, '');
            const chosenColor = explicitColor
                || (crit
                    ? prefs.critColor
                    : (kind === 'incoming'
                        ? prefs.incomingColor
                        : (KIND_DEFAULT_COLORS[kind] || prefs.color)));

            const nextClass = crit
                ? `viccs-dmg-node is-${kind} is-crit`
                : `viccs-dmg-node is-${kind}`;
            if (node.className !== nextClass) {
                node.className = nextClass;
            }

            const label = customLabel || formatAmount(item.amount, kind);
            if (node.textContent !== label) {
                node.textContent = label;
            }

            if (node.dataset) {
                node.dataset.dmgId = String(item.id || '');
                node.dataset.kind = kind;
                node.dataset.crit = crit ? '1' : '0';
            }

            node.style.color = chosenColor;
            setStyleVar(node.style, '--dmg-color', chosenColor);
            if (crit) {
                const glow = hexToRgba(chosenColor, 0.78);
                setStyleVar(node.style, '--dmg-glow', glow);
                node.style.textShadow = `0 2px 4px rgba(0, 0, 0, 0.9), 0 0 12px ${glow}, 0 0 22px ${hexToRgba(chosenColor, 0.45)}`;
            } else if (isMetaKind) {
                const glow = hexToRgba(chosenColor, 0.52);
                setStyleVar(node.style, '--dmg-glow', glow);
                node.style.textShadow = `0 2px 4px rgba(0, 0, 0, 0.9), 0 0 9px ${glow}`;
            } else {
                setStyleVar(node.style, '--dmg-glow', 'rgba(0, 0, 0, 0)');
                node.style.textShadow = '0 2px 4px rgba(0, 0, 0, 0.88), 0 0 8px rgba(0, 0, 0, 0.55)';
            }

            node.style.opacity = opacity.toFixed(3);
            node.style.transform = `translate3d(${posX.toFixed(1)}px, ${posY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${finalScale.toFixed(2)})`;
        }

        function setPrefs(nextPrefs) {
            prefs = normalizePrefs(nextPrefs, prefs);
            if (!prefs.enabled) {
                clear();
            }
            return { ...prefs };
        }

        function update(items = [], options = {}) {
            if (options && options.prefs && typeof options.prefs === 'object') {
                prefs = normalizePrefs(options.prefs, prefs);
            }
            statsUpdates += 1;

            if (!prefs.enabled || !nodes.length) {
                for (let i = 0; i < nodes.length; i += 1) {
                    hideNode(nodes[i]);
                }
                activeCount = 0;
                return { activeCount: 0, poolSize: POOL_SIZE };
            }

            const list = Array.isArray(items) ? items : [];
            const viewport = options ? options.viewport : null;
            let used = 0;

            for (let i = 0; i < list.length && used < nodes.length; i += 1) {
                const item = list[i];
                if (!item || typeof item !== 'object') continue;
                if (item.visible === false) continue;
                const kind = normalizeKind(item.kind, item.incoming);
                if (kind === 'incoming' && !prefs.showIncoming) continue;

                const coords = resolveCoords(item, viewport);
                if (!coords) continue;

                applyNodeVisual(nodes[used], item, coords, viewport);
                used += 1;
            }

            for (let i = used; i < nodes.length; i += 1) {
                hideNode(nodes[i]);
            }

            activeCount = used;
            return { activeCount: used, poolSize: nodes.length };
        }

        function clear() {
            for (let i = 0; i < nodes.length; i += 1) {
                hideNode(nodes[i]);
            }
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
                poolSize: POOL_SIZE,
                mountedNodes: nodes.length,
                activeCount,
                updates: statsUpdates,
            };
        }

        return Object.freeze({
            POOL_SIZE,
            DEFAULT_PREFS,
            init,
            update,
            setPrefs,
            getPrefs: () => ({ ...prefs }),
            clear,
            destroy,
            getNodes: () => nodes.slice(),
            getStats,
        });
    }

    const defaultInstance = createDamageNumbersController();

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('viccs:hud:damageNumbers', (ev) => {
            const detail = ev?.detail || {};
            defaultInstance.update(detail.items || [], {
                prefs: detail.prefs || null,
                viewport: detail.viewport || null,
            });
        });
    }

    return Object.freeze({
        POOL_SIZE,
        DEFAULT_PREFS,
        normalizePrefs,
        createDamageNumbersController,
        init: defaultInstance.init,
        update: defaultInstance.update,
        setPrefs: defaultInstance.setPrefs,
        getPrefs: defaultInstance.getPrefs,
        clear: defaultInstance.clear,
        destroy: defaultInstance.destroy,
        getStats: defaultInstance.getStats,
    });
});
