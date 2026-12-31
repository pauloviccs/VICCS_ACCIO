// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Diegetic World Drop Shimmer Controller
// Arquivo: ui/hud/world-drops.js
// Descricao: Pool DOM fixo de exatamente 12 nos reutilizaveis
//            (.viccs-drop-node), composicao GPU (translate3d +
//            opacity), brilho dourado sutil escalado por intensity
//            e rotulo `[F] <Nome>` revelado apenas em `.is-aimed`.
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsWorldDrops = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const FIXED_POOL_SIZE = 12;
    const DEFAULT_INTENSITY = 0.7;

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function clampIntensity(value, fallback = DEFAULT_INTENSITY) {
        const n = toFiniteNumber(value);
        if (n === null) return fallback;
        return Math.round(Math.max(0.1, Math.min(1.0, n)) * 100) / 100;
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

    function sanitizeIconUrl(raw) {
        const clean = String(raw ?? '').trim();
        if (!clean || clean.length > 256) return '';
        if (/^(javascript|vbscript|data\s*:\s*text\/html):/i.test(clean)) return '';
        if (/^(fw:|https?:|\/|\.\.?\/|[a-z0-9_.-]+\/)/i.test(clean)) return clean;
        return '';
    }

    function clearIconSrc(iconEl) {
        if (!iconEl) return;
        if (typeof iconEl.removeAttribute === 'function') {
            iconEl.removeAttribute('src');
        }
        iconEl.src = '';
    }

    function createWorldDropsController() {
        let layerEl = null;
        let nodes = [];
        let activeCount = 0;
        let currentIntensity = DEFAULT_INTENSITY;

        function setStyleVar(el, name, value) {
            if (!el || !el.style) return;
            if (typeof el.style.setProperty === 'function') {
                el.style.setProperty(name, value);
            } else {
                el.style[name] = value;
            }
        }

        function buildDropNode() {
            if (typeof document === 'undefined') return null;
            const el = document.createElement('div');
            el.className = 'viccs-drop-node is-hidden';
            el.setAttribute('aria-hidden', 'true');
            el.style.transform = 'translate3d(-9999px, -9999px, 0)';
            el.style.opacity = '0';

            const orb = document.createElement('span');
            orb.className = 'viccs-drop-orb';

            const label = document.createElement('span');
            label.className = 'viccs-drop-label';

            const main = document.createElement('span');
            main.className = 'viccs-drop-main';

            const icon = document.createElement('img');
            icon.className = 'viccs-drop-icon';
            icon.setAttribute('alt', '');
            icon.setAttribute('aria-hidden', 'true');

            const key = document.createElement('span');
            key.className = 'viccs-drop-key';
            key.textContent = '[F]';

            const name = document.createElement('span');
            name.className = 'viccs-drop-name';
            name.textContent = '';

            const tier = document.createElement('span');
            tier.className = 'viccs-drop-tier';
            tier.textContent = '';

            const tool = document.createElement('span');
            tool.className = 'viccs-drop-tool';
            tool.textContent = '';

            main.appendChild(icon);
            main.appendChild(key);
            main.appendChild(name);
            main.appendChild(tier);
            label.appendChild(main);
            label.appendChild(tool);
            el.appendChild(orb);
            el.appendChild(label);

            el._iconEl = icon;
            el._keyEl = key;
            el._nameEl = name;
            el._tierEl = tier;
            el._toolEl = tool;
            el._lastIconSrc = '';
            return el;
        }

        function init(container) {
            if (!container || typeof document === 'undefined') return false;
            destroy();
            layerEl = document.createElement('div');
            layerEl.className = 'hud-world-drops-layer';
            layerEl.setAttribute('aria-hidden', 'true');
            setStyleVar(layerEl, '--drop-intensity', String(currentIntensity));

            nodes = [];
            for (let i = 0; i < FIXED_POOL_SIZE; i += 1) {
                const node = buildDropNode();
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
            node.className = 'viccs-drop-node is-hidden';
            node.style.opacity = '0';
            node.style.transform = 'translate3d(-9999px, -9999px, 0)';
            if (node.dataset) {
                node.dataset.dropId = '';
                node.dataset.aimed = '0';
                node.dataset.kind = '';
                node.dataset.interactionKey = '';
                node.dataset.skillId = '';
                node.dataset.tier = '';
            }
            if (node._keyEl) node._keyEl.textContent = '[F]';
            if (node._nameEl) node._nameEl.textContent = '';
            if (node._tierEl) node._tierEl.textContent = '';
            if (node._toolEl) node._toolEl.textContent = '';
            if (node._iconEl && node._lastIconSrc) {
                clearIconSrc(node._iconEl);
                node._lastIconSrc = '';
            }
        }

        function resolveScreenPoint(item, viewport) {
            if (!item || item.visible === false) return null;
            const sx = toFiniteNumber(item.screenX);
            const sy = toFiniteNumber(item.screenY);
            if (sx === null || sy === null) return null;
            if (item.normalized === true) {
                const vp = resolveViewport(viewport);
                return { x: sx * vp.width, y: sy * vp.height };
            }
            return { x: sx, y: sy };
        }

        function update(items = [], options = {}) {
            if (options && options.intensity !== undefined) {
                currentIntensity = clampIntensity(options.intensity, currentIntensity);
                if (layerEl) {
                    setStyleVar(layerEl, '--drop-intensity', String(currentIntensity));
                }
            }
            if (options && options.enabled === false) {
                clear();
                return { activeCount: 0, poolSize: nodes.length || FIXED_POOL_SIZE };
            }

            const vp = options?.viewport || null;
            const list = Array.isArray(items) ? items : [];
            let used = 0;

            for (let i = 0; i < list.length && used < nodes.length; i += 1) {
                const item = list[i];
                const pt = resolveScreenPoint(item, vp);
                if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;

                const node = nodes[used];
                const isAimed = item.aimed === true;
                const kind = String(item.kind || 'drop').trim().toLowerCase();
                const isNode = kind === 'node' || kind === 'station';
                const isAltF = isNode
                    || String(item.interactionKey || '').trim().toLowerCase() === 'alt+f';
                const interactionKey = isAltF ? 'alt+f' : 'f';
                const keyText = isAltF ? '[Alt+F]' : '[F]';
                const cleanLabel = isAimed ? String(item.label || 'Item').trim().slice(0, 48) : '';
                const iconSrc = (isAimed && isNode) ? sanitizeIconUrl(item.icon) : '';
                const tierNum = toFiniteNumber(item.tier);
                const showTier = Boolean(isAimed && isNode && tierNum !== null && tierNum >= 1 && !/\bT\d+\b/i.test(cleanLabel));
                const tierText = showTier ? `T${Math.trunc(tierNum)}` : '';
                const rawToolLabel = (isAimed && isNode) ? String(item.requiredToolLabel || '').trim().slice(0, 64) : '';
                const toolText = rawToolLabel
                    ? (/^requer\s*:/i.test(rawToolLabel) ? rawToolLabel : `Requer: ${rawToolLabel}`)
                    : '';
                const itemIntensity = item.intensity !== undefined
                    ? clampIntensity(item.intensity, currentIntensity)
                    : currentIntensity;

                const classParts = ['viccs-drop-node', isAimed ? 'is-aimed' : 'is-visible'];
                if (isNode) classParts.push('is-node');
                if (kind === 'station') classParts.push('is-station');
                if (iconSrc) classParts.push('has-icon');
                if (tierText) classParts.push('has-tier');
                if (toolText) classParts.push('has-tool');
                const nextClass = classParts.join(' ');
                if (node.className !== nextClass) {
                    node.className = nextClass;
                }
                if (node.dataset) {
                    node.dataset.dropId = String(item.id || '');
                    node.dataset.aimed = isAimed ? '1' : '0';
                    node.dataset.kind = kind;
                    node.dataset.interactionKey = interactionKey;
                    node.dataset.skillId = isNode ? String(item.skillId || '') : '';
                    node.dataset.tier = (isNode && tierNum !== null && tierNum >= 1) ? String(Math.trunc(tierNum)) : '';
                }
                setStyleVar(node, '--drop-intensity', String(itemIntensity));
                if (node._iconEl && node._lastIconSrc !== iconSrc) {
                    if (iconSrc) {
                        node._iconEl.src = iconSrc;
                    } else {
                        clearIconSrc(node._iconEl);
                    }
                    node._lastIconSrc = iconSrc;
                }
                if (node._keyEl && node._keyEl.textContent !== keyText) {
                    node._keyEl.textContent = keyText;
                }
                if (node._nameEl && node._nameEl.textContent !== cleanLabel) {
                    node._nameEl.textContent = cleanLabel;
                }
                if (node._tierEl && node._tierEl.textContent !== tierText) {
                    node._tierEl.textContent = tierText;
                }
                if (node._toolEl && node._toolEl.textContent !== toolText) {
                    node._toolEl.textContent = toolText;
                }
                const opacity = isAimed
                    ? Math.min(1, itemIntensity * 0.95 + 0.12)
                    : Math.min(0.92, itemIntensity * 0.85 + 0.06);
                node.style.opacity = opacity.toFixed(2);
                node.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0)`;
                used += 1;
            }

            for (let i = used; i < nodes.length; i += 1) {
                hideNode(nodes[i]);
            }

            activeCount = used;
            return { activeCount: used, poolSize: nodes.length || FIXED_POOL_SIZE };
        }

        function clear() {
            for (const node of nodes) {
                hideNode(node);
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
                poolSize: nodes.length || FIXED_POOL_SIZE,
                nodeCount: nodes.length,
                activeCount,
                intensity: currentIntensity,
            };
        }

        return Object.freeze({
            POOL_SIZE: FIXED_POOL_SIZE,
            init,
            update,
            clear,
            destroy,
            getStats,
            getNodes: () => nodes.slice(),
        });
    }

    const defaultInstance = createWorldDropsController();

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('viccs:hud:worldDrops', (ev) => {
            const detail = ev?.detail || {};
            defaultInstance.update(detail.items || [], {
                enabled: detail.enabled,
                intensity: detail.intensity,
                viewport: detail.viewport,
            });
        });
    }

    return Object.freeze({
        POOL_SIZE: FIXED_POOL_SIZE,
        DEFAULT_INTENSITY,
        createWorldDropsController,
        init: defaultInstance.init,
        update: defaultInstance.update,
        clear: defaultInstance.clear,
        destroy: defaultInstance.destroy,
        getStats: defaultInstance.getStats,
    });
});
