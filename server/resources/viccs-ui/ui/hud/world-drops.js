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
    const DEFAULT_COLOR = '#F5C451';
    const DEFAULT_OPACITY = 0.85;
    const DEFAULT_SIZE = 1.0;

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

    function normalizeHexColor(value, fallback = DEFAULT_COLOR) {
        const s = String(value ?? '').trim();
        return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
    }

    function hexToRgbTriplet(hex) {
        const clean = normalizeHexColor(hex, DEFAULT_COLOR).slice(1);
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return '245, 196, 81';
        return `${r}, ${g}, ${b}`;
    }

    function clampOpacity(value, fallback = DEFAULT_OPACITY) {
        const n = toFiniteNumber(value);
        if (n === null) return fallback;
        return Math.round(Math.max(0.15, Math.min(1.0, n)) * 100) / 100;
    }

    function clampSize(value, fallback = DEFAULT_SIZE) {
        const n = toFiniteNumber(value);
        if (n === null) return fallback;
        return Math.round(Math.max(0.5, Math.min(2.0, n)) * 100) / 100;
    }

    function formatCooldownText(seconds) {
        const s = Math.max(0, Math.ceil(Number(seconds) || 0));
        if (s <= 0) return 'Recarga ativa';
        if (s >= 60) {
            const mins = Math.floor(s / 60);
            const rem = s % 60;
            return `Recarga: ${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
        }
        return `Recarga: ${s}s`;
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
        let currentColor = DEFAULT_COLOR;
        let currentOpacity = DEFAULT_OPACITY;
        let currentSize = DEFAULT_SIZE;
        let currentEnabled = true;

        function setStyleVar(el, name, value) {
            if (!el || !el.style) return;
            if (typeof el.style.setProperty === 'function') {
                el.style.setProperty(name, value);
            } else {
                el.style[name] = value;
            }
        }

        function syncLayerStyleVars() {
            if (!layerEl) return;
            setStyleVar(layerEl, '--drop-intensity', String(currentIntensity));
            setStyleVar(layerEl, '--drop-color', currentColor);
            setStyleVar(layerEl, '--drop-rgb', hexToRgbTriplet(currentColor));
            setStyleVar(layerEl, '--drop-opacity', String(currentOpacity));
            setStyleVar(layerEl, '--drop-size', String(currentSize));
        }

        function applyPrefs(raw = {}) {
            if (!raw || typeof raw !== 'object') return;
            if (raw.enabled !== undefined) currentEnabled = raw.enabled !== false;
            if (raw.intensity !== undefined) currentIntensity = clampIntensity(raw.intensity, currentIntensity);
            if (raw.color !== undefined) currentColor = normalizeHexColor(raw.color, currentColor);
            if (raw.opacity !== undefined) currentOpacity = clampOpacity(raw.opacity, currentOpacity);
            if (raw.size !== undefined) currentSize = clampSize(raw.size, currentSize);
            syncLayerStyleVars();
            if (!currentEnabled) clear();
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

            const beam = document.createElement('span');
            beam.className = 'viccs-drop-beam';

            const core = document.createElement('span');
            core.className = 'viccs-drop-core';

            const base = document.createElement('span');
            base.className = 'viccs-drop-base';

            orb.appendChild(beam);
            orb.appendChild(core);
            orb.appendChild(base);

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

            const cooldownEl = document.createElement('span');
            cooldownEl.className = 'viccs-drop-cooldown';
            cooldownEl.textContent = '';

            main.appendChild(icon);
            main.appendChild(key);
            main.appendChild(name);
            main.appendChild(tier);
            label.appendChild(main);
            label.appendChild(tool);
            label.appendChild(cooldownEl);
            el.appendChild(orb);
            el.appendChild(label);

            el._iconEl = icon;
            el._keyEl = key;
            el._nameEl = name;
            el._tierEl = tier;
            el._toolEl = tool;
            el._cooldownEl = cooldownEl;
            el._lastIconSrc = '';
            return el;
        }

        function init(container) {
            if (!container || typeof document === 'undefined') return false;
            destroy();
            layerEl = document.createElement('div');
            layerEl.className = 'hud-world-drops-layer';
            layerEl.setAttribute('aria-hidden', 'true');
            syncLayerStyleVars();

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
                node.dataset.cooldown = '0';
            }
            if (node._keyEl) node._keyEl.textContent = '[F]';
            if (node._nameEl) node._nameEl.textContent = '';
            if (node._tierEl) node._tierEl.textContent = '';
            if (node._toolEl) node._toolEl.textContent = '';
            if (node._cooldownEl) node._cooldownEl.textContent = '';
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
            if (options && typeof options === 'object') {
                if (options.intensity !== undefined) currentIntensity = clampIntensity(options.intensity, currentIntensity);
                if (options.color !== undefined) currentColor = normalizeHexColor(options.color, currentColor);
                if (options.opacity !== undefined) currentOpacity = clampOpacity(options.opacity, currentOpacity);
                if (options.size !== undefined) currentSize = clampSize(options.size, currentSize);
                if (options.enabled !== undefined) currentEnabled = options.enabled !== false;
                syncLayerStyleVars();
            }
            if ((options && options.enabled === false) || currentEnabled === false) {
                clear();
                return { activeCount: 0, poolSize: nodes.length || FIXED_POOL_SIZE };
            }

            const nowTs = toFiniteNumber(options?.now) ?? Date.now();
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
                const rawRespawnAt = toFiniteNumber(item.respawnAt);
                const rawCdSec = toFiniteNumber(item.cooldownSeconds ?? item.cooldownRemainingSec);
                const remainingSec = rawRespawnAt !== null
                    ? Math.max(0, Math.ceil((rawRespawnAt - nowTs) / 1000))
                    : (rawCdSec !== null ? Math.max(0, Math.ceil(rawCdSec)) : 0);
                const isCooldown = Boolean(
                    item.cooldown === true
                    || item.depleted === true
                    || (rawRespawnAt !== null && rawRespawnAt > nowTs)
                    || (rawCdSec !== null && rawCdSec > 0),
                );
                const isAltF = isNode
                    || String(item.interactionKey || '').trim().toLowerCase() === 'alt+f';
                const interactionKey = isAltF ? 'alt+f' : 'f';
                const keyText = isCooldown ? '' : (isAltF ? '[Alt+F]' : '[F]');
                const cleanLabel = isAimed ? String(item.label || 'Item').trim().slice(0, 48) : '';
                const iconSrc = (isAimed && isNode) ? sanitizeIconUrl(item.icon) : '';
                const tierNum = toFiniteNumber(item.tier);
                const showTier = Boolean(isAimed && isNode && tierNum !== null && tierNum >= 1 && !/\bT\d+\b/i.test(cleanLabel));
                const tierText = showTier ? `T${Math.trunc(tierNum)}` : '';
                const rawToolLabel = (isAimed && isNode && !isCooldown) ? String(item.requiredToolLabel || '').trim().slice(0, 64) : '';
                const toolText = rawToolLabel
                    ? (/^requer\s*:/i.test(rawToolLabel) ? rawToolLabel : `Requer: ${rawToolLabel}`)
                    : '';
                const cooldownText = (isAimed && isCooldown) ? formatCooldownText(remainingSec) : '';
                const itemIntensity = item.intensity !== undefined
                    ? clampIntensity(item.intensity, currentIntensity)
                    : currentIntensity;

                const classParts = ['viccs-drop-node', isAimed ? 'is-aimed' : 'is-visible'];
                if (isNode) classParts.push('is-node');
                if (kind === 'station') classParts.push('is-station');
                if (isCooldown) classParts.push('is-cooldown');
                if (iconSrc) classParts.push('has-icon');
                if (tierText) classParts.push('has-tier');
                if (toolText) classParts.push('has-tool');
                if (cooldownText) classParts.push('has-cooldown');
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
                    node.dataset.cooldown = isCooldown ? '1' : '0';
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
                if (node._cooldownEl && node._cooldownEl.textContent !== cooldownText) {
                    node._cooldownEl.textContent = cooldownText;
                }
                const baseOp = isAimed
                    ? Math.min(1, itemIntensity * 0.95 + 0.12)
                    : Math.min(0.92, itemIntensity * 0.85 + 0.06);
                const opacity = isCooldown && !isAimed
                    ? Math.min(0.65, baseOp * 0.62)
                    : Math.min(1, baseOp);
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
                enabled: currentEnabled,
                intensity: currentIntensity,
                color: currentColor,
                opacity: currentOpacity,
                size: currentSize,
            };
        }

        return Object.freeze({
            POOL_SIZE: FIXED_POOL_SIZE,
            init,
            update,
            applyPrefs,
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
                color: detail.color,
                opacity: detail.opacity,
                size: detail.size,
                viewport: detail.viewport,
            });
        });
        window.addEventListener('viccs:ui:worldDrops:prefs', (ev) => {
            defaultInstance.applyPrefs(ev?.detail || {});
        });
    }

    return Object.freeze({
        POOL_SIZE: FIXED_POOL_SIZE,
        DEFAULT_INTENSITY,
        DEFAULT_COLOR,
        DEFAULT_OPACITY,
        DEFAULT_SIZE,
        formatCooldownText,
        createWorldDropsController,
        init: defaultInstance.init,
        update: defaultInstance.update,
        applyPrefs: defaultInstance.applyPrefs,
        clear: defaultInstance.clear,
        destroy: defaultInstance.destroy,
        getStats: defaultInstance.getStats,
    });
});
