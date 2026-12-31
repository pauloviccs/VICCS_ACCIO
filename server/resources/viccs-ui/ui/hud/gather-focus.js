// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Diegetic Gather Focus HUD Controller
// File: ui/hud/gather-focus.js
// Description: Fixed DOM pool of exactly 4 reusable focus nodes
//              (.viccs-gf-node) orbiting the gathered node.
//              Pure GPU transform/opacity compositing, no glass
//              blur, no emojis, prefers-reduced-motion.
//              Modes: 'hand' (T1-T2), 'orbit' (T3-T4),
//                     'wand_only' (T5 / Mestre, no tool icon).
// ═══════════════════════════════════════════════════════════════

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.ViccsGatherFocus = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const POOL_SIZE = 4;
    const MOTES_PER_NODE = 4;
    const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

    const ASSET_BASE = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';
    const IMG_OUTER_RING = `${ASSET_BASE}UI_T_WandLink_OuterCircle.png`;
    const IMG_PROGRESS_RING = `${ASSET_BASE}UI_T_PIM_PressHoldButtonRing.png`;
    const IMG_GLOW = `${ASSET_BASE}UI_T_NewItemIcon_Glow_4K.png`;

    const SKILL_COLORS = Object.freeze({
        herbology: '#3ECF8E',
        mining: '#F0A43B',
        woodcutting: '#D9B15F',
        default: '#E8C56B',
    });

    const MODE_LABELS = Object.freeze({
        hand: 'Foco na Mão',
        orbit: 'Foco Flutuante',
        wand_only: 'Aura de Varinha',
    });

    const SKILL_LABELS_PT = Object.freeze({
        herbology: 'Herbologia',
        mining: 'Mineração',
        woodcutting: 'Corte de Madeira',
        lenha: 'Corte de Madeira',
        potions: 'Poções',
        blacksmithing: 'Forja',
        carpentry: 'Marcenaria',
    });

    function toFiniteNumber(value) {
        if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
    }

    function normalizeHexColor(value, fallback) {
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

    function sanitizeSkill(raw) {
        const s = String(raw ?? '').trim().toLowerCase();
        if (s === 'mining' || s === 'mineracao' || s === 'mine') return 'mining';
        if (s === 'woodcutting' || s === 'lenha' || s === 'wood') return 'woodcutting';
        return 'herbology';
    }

    function sanitizeMode(rawMode) {
        const m = String(rawMode ?? '').trim().toLowerCase();
        if (m === 'orbit') return 'orbit';
        if (m === 'wand_only' || m === 'wand' || m === 'mastery') return 'wand_only';
        return 'hand';
    }

    function setStyleVar(el, name, value) {
        if (!el || !el.style) return;
        if (typeof el.style.setProperty === 'function') {
            el.style.setProperty(name, value);
        } else {
            el.style[name] = value;
        }
    }

    function clamp01(value) {
        if (!Number.isFinite(value)) return 0;
        if (value <= 0) return 0;
        if (value >= 1) return 1;
        return value;
    }

    function readNow(isEpoch) {
        if (isEpoch) return Date.now();
        if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
            return performance.now();
        }
        return Date.now();
    }

    function createGatherFocusController() {
        let layerEl = null;
        let nodes = [];
        let activeCount = 0;
        let rafId = null;

        function stopRaf() {
            if (rafId !== null && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(rafId);
            }
            rafId = null;
        }

        function ensureRaf() {
            if (rafId !== null) return;
            if (typeof requestAnimationFrame !== 'function') return;
            if (prefersReducedMotion()) return;
            let hasTimed = false;
            for (let i = 0; i < nodes.length; i += 1) {
                const t = nodes[i]?._timing;
                if (t && t.durationMs > 0 && t.progress < 1) {
                    hasTimed = true;
                    break;
                }
            }
            if (!hasTimed) return;
            rafId = requestAnimationFrame(onAnimationFrame);
        }

        function applyProgressVisuals(node, progress, skill, mode, reduced) {
            const p = clamp01(progress);
            if (node._barFill) {
                node._barFill.style.transform = `scaleX(${p.toFixed(4)})`;
            }
            if (node._progressRing) {
                const deg = reduced ? 0 : p * 360;
                node._progressRing.style.transform = `rotate(${deg.toFixed(1)}deg)`;
            }
            if (node._toolWrap && mode !== 'wand_only') {
                const angle = reduced ? -Math.PI / 4 : p * Math.PI * 2 * (mode === 'orbit' ? 2.2 : 0.65);
                const radius = mode === 'orbit' ? 42 : 14;
                const tx = Math.cos(angle) * radius;
                const ty = Math.sin(angle) * (mode === 'orbit' ? 38 : 10);
                const tilt = mode === 'orbit' ? Math.sin(angle) * 18 : Math.sin(angle * 2) * 10;
                node._toolWrap.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg)`;

                if (node._trail) {
                    const trailAngle = angle - 0.35;
                    const rx = Math.cos(trailAngle) * radius;
                    const ry = Math.sin(trailAngle) * (mode === 'orbit' ? 38 : 10);
                    node._trail.style.opacity = mode === 'orbit' ? '0.85' : '0.32';
                    node._trail.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
                }
            }
            updateMotes(node._motes, skill, p, reduced);
        }

        function onAnimationFrame() {
            rafId = null;
            if (!nodes.length || activeCount <= 0 || prefersReducedMotion()) return;
            let keepRunning = false;
            for (let i = 0; i < nodes.length; i += 1) {
                const node = nodes[i];
                const t = node?._timing;
                if (!t || !(t.durationMs > 0)) continue;
                const nowMs = readNow(t.isEpoch);
                const p = clamp01((nowMs - t.startedAt) / t.durationMs);
                t.progress = p;
                applyProgressVisuals(node, p, t.skill, t.mode, false);
                if (p < 1) {
                    keepRunning = true;
                }
            }
            if (keepRunning) {
                rafId = requestAnimationFrame(onAnimationFrame);
            }
        }

        function buildNode() {
            if (typeof document === 'undefined') return null;
            const el = document.createElement('div');
            el.className = 'viccs-gf-node is-hidden';
            el.setAttribute('aria-hidden', 'true');
            el.style.opacity = '0';
            el.style.transform = 'translate3d(-9999px, -9999px, 0)';

            const stage = document.createElement('div');
            stage.className = 'viccs-gf-stage';

            const glow = document.createElement('img');
            glow.className = 'viccs-gf-glow';
            glow.src = IMG_GLOW;
            glow.alt = '';

            const tint = document.createElement('span');
            tint.className = 'viccs-gf-tint';

            const outerRing = document.createElement('img');
            outerRing.className = 'viccs-gf-outer-ring';
            outerRing.src = IMG_OUTER_RING;
            outerRing.alt = '';

            const innerRing = document.createElement('img');
            innerRing.className = 'viccs-gf-inner-ring';
            innerRing.src = IMG_OUTER_RING;
            innerRing.alt = '';

            const progressRing = document.createElement('img');
            progressRing.className = 'viccs-gf-progress-ring';
            progressRing.src = IMG_PROGRESS_RING;
            progressRing.alt = '';

            const cutRing = document.createElement('span');
            cutRing.className = 'viccs-gf-cut-ring';

            const motesWrap = document.createElement('div');
            motesWrap.className = 'viccs-gf-motes';
            const motes = [];
            for (let i = 0; i < MOTES_PER_NODE; i += 1) {
                const mote = document.createElement('span');
                mote.className = 'viccs-gf-mote';
                motesWrap.appendChild(mote);
                motes.push(mote);
            }

            const trail = document.createElement('span');
            trail.className = 'viccs-gf-trail';

            const toolWrap = document.createElement('div');
            toolWrap.className = 'viccs-gf-tool-wrap';
            const toolIcon = document.createElement('img');
            toolIcon.className = 'viccs-gf-tool-icon';
            toolIcon.alt = '';
            toolWrap.appendChild(toolIcon);

            stage.appendChild(glow);
            stage.appendChild(tint);
            stage.appendChild(outerRing);
            stage.appendChild(innerRing);
            stage.appendChild(progressRing);
            stage.appendChild(cutRing);
            stage.appendChild(motesWrap);
            stage.appendChild(trail);
            stage.appendChild(toolWrap);

            const badge = document.createElement('div');
            badge.className = 'viccs-gf-badge';
            const badgeMode = document.createElement('span');
            badgeMode.className = 'viccs-gf-badge-mode';
            const badgeLabel = document.createElement('span');
            badgeLabel.className = 'viccs-gf-badge-label';
            const barTrack = document.createElement('div');
            barTrack.className = 'viccs-gf-bar-track';
            const barFill = document.createElement('span');
            barFill.className = 'viccs-gf-bar-fill';
            barTrack.appendChild(barFill);

            badge.appendChild(badgeMode);
            badge.appendChild(badgeLabel);
            badge.appendChild(barTrack);

            el.appendChild(stage);
            el.appendChild(badge);

            el._progressRing = progressRing;
            el._toolWrap = toolWrap;
            el._toolIcon = toolIcon;
            el._trail = trail;
            el._motes = motes;
            el._badgeMode = badgeMode;
            el._badgeLabel = badgeLabel;
            el._barFill = barFill;
            return el;
        }

        function hideNode(node) {
            if (!node) return;
            node._timing = null;
            node.className = 'viccs-gf-node is-hidden';
            node.style.opacity = '0';
            node.style.transform = 'translate3d(-9999px, -9999px, 0)';
            if (node.dataset) {
                node.dataset.focusId = '';
                node.dataset.mode = '';
                node.dataset.skill = '';
            }
            if (node._motes) {
                for (let i = 0; i < node._motes.length; i += 1) {
                    node._motes[i].style.opacity = '0';
                }
            }
            if (node._toolWrap) {
                node._toolWrap.style.opacity = '0';
                node._toolWrap.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
            }
            if (node._trail) {
                node._trail.style.opacity = '0';
                node._trail.style.transform = 'translate3d(0, 0, 0)';
            }
            if (node._progressRing) {
                node._progressRing.style.transform = 'rotate(0deg)';
            }
            if (node._barFill) {
                node._barFill.style.transform = 'scaleX(0)';
            }
        }

        function init(container) {
            if (!container || typeof document === 'undefined') return false;
            destroy();
            layerEl = document.createElement('div');
            layerEl.className = 'hud-gather-focus-layer';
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
            if (item.normalized === true) {
                const vp = resolveViewport(viewport);
                return { x: sx * vp.width, y: sy * vp.height };
            }
            return { x: sx, y: sy };
        }

        function updateMotes(motes, skill, progress, reduced) {
            if (!motes || !motes.length) return;
            const phaseBase = reduced ? 0 : progress * Math.PI * 4;
            for (let i = 0; i < motes.length; i += 1) {
                const mote = motes[i];
                const angle = phaseBase + (i * Math.PI * 2) / motes.length;
                let mx = 0;
                let my = 0;
                let op = 0.65;
                if (skill === 'herbology') {
                    // Rising leaves / motes
                    const wave = ((progress * 1.4 + i * 0.25) % 1);
                    mx = Math.cos(angle) * (24 + wave * 18);
                    my = 18 - wave * 64;
                    op = Math.sin(wave * Math.PI) * 0.85;
                } else if (skill === 'mining') {
                    // Orbiting spark fragments
                    const r = 34 + (i % 2) * 14;
                    mx = Math.cos(angle * 1.5) * r;
                    my = Math.sin(angle * 1.5) * (r * 0.82);
                    op = 0.45 + 0.45 * Math.abs(Math.sin(angle * 2));
                } else {
                    // Woodcutting horizontal sawdust drift
                    const wave = ((progress * 1.8 + i * 0.27) % 1);
                    const dir = i % 2 === 0 ? 1 : -1;
                    mx = dir * (16 + wave * 36);
                    my = Math.sin(wave * Math.PI) * -14 + ((i - 1.5) * 4);
                    op = (1 - wave) * 0.82;
                }
                mote.style.opacity = op.toFixed(2);
                mote.style.transform = `translate3d(${mx.toFixed(1)}px, ${my.toFixed(1)}px, 0) rotate(${((angle * 57.3) % 360).toFixed(0)}deg)`;
            }
        }

        function resolveProgressTiming(node, item, focusKey, skill, mode, options) {
            const rawDuration = toFiniteNumber(item.progressMs ?? item.durationMs ?? options?.progressMs ?? options?.durationMs);
            const durationMs = rawDuration !== null && rawDuration > 0
                ? Math.min(600000, rawDuration)
                : 0;
            const rawStartedAt = toFiniteNumber(item.startedAt ?? options?.startedAt);
            const explicitProgress = toFiniteNumber(item.progress);

            if (durationMs > 0 && rawStartedAt !== null && rawStartedAt > 0) {
                const isEpoch = rawStartedAt >= 1e11;
                const nowMs = readNow(isEpoch);
                const progress = clamp01((nowMs - rawStartedAt) / durationMs);
                node._timing = { focusKey, skill, mode, durationMs, startedAt: rawStartedAt, isEpoch, progress };
                return progress;
            }

            if (durationMs > 0 && explicitProgress !== null) {
                const nowMs = Date.now();
                const progress = clamp01(explicitProgress);
                const startedAt = nowMs - progress * durationMs;
                node._timing = { focusKey, skill, mode, durationMs, startedAt, isEpoch: true, progress };
                return progress;
            }

            node._timing = null;
            return explicitProgress !== null ? clamp01(explicitProgress) : 0;
        }

        function applyNodeVisual(node, item, coords, reduced, options) {
            const skill = sanitizeSkill(item.skillId);
            const ritual = item.ritual && typeof item.ritual === 'object' ? item.ritual : {};
            const mode = sanitizeMode(ritual.mode);
            const color = normalizeHexColor(ritual.color, SKILL_COLORS[skill] || SKILL_COLORS.default);
            const focusKey = String(item.nodeId || item.id || '');
            if (node._timing && node._timing.focusKey !== focusKey) {
                node._timing = null;
            }
            const progress = resolveProgressTiming(node, item, focusKey, skill, mode, options);
            const badgeText = String(ritual.badge || '').trim()
                || (mode === 'wand_only' && ritual.mastery ? 'Maestria' : MODE_LABELS[mode]);
            const rawLabel = String(item.label || '').trim();
            const labelText = (SKILL_LABELS_PT[rawLabel.toLowerCase()] || rawLabel).slice(0, 48);

            const nextClass = `viccs-gf-node is-visible mode-${mode} skill-${skill}`;
            if (node.className !== nextClass) {
                node.className = nextClass;
            }
            if (node.dataset) {
                node.dataset.focusId = focusKey;
                node.dataset.mode = mode;
                node.dataset.skill = skill;
            }
            setStyleVar(node, '--gf-color', color);

            node.style.opacity = '1';
            node.style.transform = `translate3d(${coords.x.toFixed(1)}px, ${coords.y.toFixed(1)}px, 0)`;

            if (node._toolWrap && node._toolIcon) {
                if (mode === 'wand_only') {
                    node._toolWrap.style.opacity = '0';
                    if (node._trail) node._trail.style.opacity = '0';
                } else {
                    const iconSrc = String(item.toolIcon || '').trim();
                    if (iconSrc && node._toolIcon.src !== iconSrc) {
                        node._toolIcon.src = iconSrc;
                    }
                    node._toolWrap.style.opacity = '1';
                }
            }

            applyProgressVisuals(node, progress, skill, mode, reduced);

            if (node._badgeMode && node._badgeMode.textContent !== badgeText) {
                node._badgeMode.textContent = badgeText;
            }
            if (node._badgeLabel && node._badgeLabel.textContent !== labelText) {
                node._badgeLabel.textContent = labelText;
            }
        }

        function isCancelledItem(item) {
            return Boolean(
                item.cancel === true
                || item.cancelled === true
                || item.state === 'cancel'
                || item.state === 'cancelled',
            );
        }

        function update(items = [], options = {}) {
            if (!nodes.length) return { activeCount: 0, poolSize: POOL_SIZE };
            if (options?.cancel === true || options?.cancelled === true) {
                clear();
                return { activeCount: 0, poolSize: nodes.length };
            }
            const list = Array.isArray(items) ? items : [];
            const viewport = options?.viewport || null;
            const reduced = prefersReducedMotion();
            let used = 0;

            for (let i = 0; i < list.length && used < nodes.length; i += 1) {
                const item = list[i];
                if (!item || item.visible === false || isCancelledItem(item)) continue;
                const coords = resolveCoords(item, viewport);
                if (!coords) continue;
                applyNodeVisual(nodes[used], item, coords, reduced, options);
                used += 1;
            }

            for (let i = used; i < nodes.length; i += 1) {
                hideNode(nodes[i]);
            }

            activeCount = used;
            if (activeCount > 0 && !reduced) {
                ensureRaf();
            } else {
                stopRaf();
            }
            return { activeCount: used, poolSize: nodes.length };
        }

        function cancel(target) {
            if (target === undefined || target === null || target === true) {
                clear();
                return { activeCount: 0, poolSize: nodes.length };
            }
            const key = typeof target === 'object'
                ? String(target.nodeId || target.id || '')
                : String(target);
            if (!key) {
                clear();
                return { activeCount: 0, poolSize: nodes.length };
            }
            let remaining = 0;
            let hasTimed = false;
            for (let i = 0; i < nodes.length; i += 1) {
                const node = nodes[i];
                const nodeKey = node?.dataset?.focusId || node?._timing?.focusKey || '';
                if (nodeKey === key) {
                    hideNode(node);
                } else if (node?.className && node.className.includes('is-visible')) {
                    remaining += 1;
                    if (node._timing && node._timing.durationMs > 0 && node._timing.progress < 1) {
                        hasTimed = true;
                    }
                }
            }
            activeCount = remaining;
            if (!hasTimed || remaining === 0) {
                stopRaf();
            }
            return { activeCount: remaining, poolSize: nodes.length };
        }

        function clear() {
            stopRaf();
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

        return Object.freeze({
            POOL_SIZE,
            init,
            update,
            cancel,
            clear,
            destroy,
            getNodes: () => nodes.slice(),
            getStats: () => ({
                poolSize: POOL_SIZE,
                mountedNodes: nodes.length,
                activeCount,
            }),
        });
    }

    const defaultInstance = createGatherFocusController();

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('viccs:hud:gatherFocus', (ev) => {
            const detail = ev?.detail || {};
            if (
                detail.cancel === true
                || detail.cancelled === true
                || detail.action === 'cancel'
                || detail.state === 'cancel'
                || detail.state === 'cancelled'
            ) {
                defaultInstance.cancel(detail.nodeId || detail.id || null);
                return;
            }
            defaultInstance.update(detail.items || [], {
                viewport: detail.viewport || null,
                progressMs: detail.progressMs,
                durationMs: detail.durationMs,
                startedAt: detail.startedAt,
            });
        });
    }

    return Object.freeze({
        POOL_SIZE,
        createGatherFocusController,
        init: defaultInstance.init,
        update: defaultInstance.update,
        cancel: defaultInstance.cancel,
        clear: defaultInstance.clear,
        destroy: defaultInstance.destroy,
        getStats: defaultInstance.getStats,
    });
});
