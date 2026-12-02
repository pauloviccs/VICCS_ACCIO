// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shared ArcaneMP AvatarPreview #hole Helper
// Arquivo: ui/avatar-hole.js
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const STYLE_ID = 'viccs-avatar-hole-styles';
    const DEFAULT_SURROUND = '#090e17';

    function safeHexColor(value, fallback = DEFAULT_SURROUND) {
        const raw = String(value || '').trim();
        return /^#[0-9a-f]{6}$/i.test(raw) ? raw : fallback;
    }

    function ensureStyles() {
        if (typeof document === 'undefined' || !document.head || document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            .viccs-avatar-stage {
                position: relative;
                width: 100%;
                height: 100%;
                min-height: 160px;
                overflow: hidden;
                background: transparent;
                border: 1px solid var(--house-border, rgba(201, 176, 122, 0.35));
                cursor: grab;
                touch-action: none;
            }
            .viccs-avatar-stage.is-pane-masked {
                overflow: visible;
            }
            .viccs-avatar-stage.is-dragging {
                cursor: grabbing;
            }
            .viccs-avatar-hole {
                position: absolute;
                top: var(--hole-top, 36px);
                right: var(--hole-right, 16px);
                bottom: var(--hole-bottom, 44px);
                left: var(--hole-left, 16px);
                z-index: 1;
                background: transparent;
                box-shadow:
                    inset 0 0 0 2px rgba(201, 176, 122, 0.34),
                    0 0 0 100vmax var(--hole-surround, #090e17);
                transition: opacity 0.18s ease;
            }
            .viccs-avatar-scrim {
                position: absolute;
                top: var(--hole-top, 36px);
                right: var(--hole-right, 16px);
                bottom: var(--hole-bottom, 44px);
                left: var(--hole-left, 16px);
                z-index: 2;
                pointer-events: none;
                background:
                    linear-gradient(180deg, rgba(9, 14, 23, 0.16) 0%, transparent 14%, transparent 86%, rgba(9, 14, 23, 0.28) 100%);
            }
            .viccs-avatar-fallback {
                position: absolute;
                inset: 0;
                z-index: 3;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 10px;
                padding: 18px;
                text-align: center;
                background:
                    radial-gradient(circle at 50% 35%, rgba(201, 176, 122, 0.11), transparent 62%),
                    rgba(9, 14, 23, 0.88);
                pointer-events: none;
                transition: opacity 0.22s ease;
            }
            .viccs-avatar-stage[data-avatar-ready="true"] .viccs-avatar-fallback {
                opacity: 0;
            }
            .viccs-avatar-fallback-crest {
                width: 82px;
                height: 82px;
                object-fit: contain;
                filter: drop-shadow(0 6px 18px rgba(0, 0, 0, 0.68));
                opacity: 0.9;
            }
            .viccs-avatar-fallback-label {
                font-family: var(--font-display, 'Cinzel', serif);
                font-size: 11px;
                letter-spacing: 0.16em;
                text-transform: uppercase;
                color: var(--house-accent, #edd8aa);
            }
            .viccs-avatar-fallback-sub {
                font-size: 12px;
                color: var(--color-muted, #bcc7dc);
                max-width: 24ch;
            }
            .viccs-avatar-toolbar {
                position: absolute;
                left: 10px;
                right: 10px;
                bottom: 10px;
                z-index: 4;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                pointer-events: none;
            }
            .viccs-avatar-toolbar > * {
                pointer-events: auto;
            }
            .viccs-avatar-chip-group {
                display: inline-flex;
                gap: 4px;
                padding: 3px;
                background: rgba(9, 14, 23, 0.84);
                border: 1px solid var(--hair, rgba(255, 255, 255, 0.14));
                backdrop-filter: blur(10px);
            }
            .viccs-avatar-chip {
                min-height: 30px;
                min-width: 30px;
                padding: 0 9px;
                border: 1px solid transparent;
                background: transparent;
                color: var(--color-muted, #bcc7dc);
                font-family: var(--font-display, 'Cinzel', serif);
                font-size: 10px;
                letter-spacing: 0.12em;
                text-transform: uppercase;
                cursor: pointer;
                transition: border-color 0.18s ease, color 0.18s ease, background-color 0.18s ease;
            }
            .viccs-avatar-chip:hover,
            .viccs-avatar-chip[aria-pressed="true"] {
                border-color: var(--house-border-strong, rgba(235, 212, 162, 0.55));
                background: rgba(201, 176, 122, 0.14);
                color: var(--house-accent-bright, #faf0d4);
            }
            .viccs-avatar-hint {
                position: absolute;
                top: 6px;
                left: 50%;
                transform: translateX(-50%);
                z-index: 4;
                padding: 3px 10px;
                background: rgba(9, 14, 23, 0.92);
                border: 1px solid var(--hair, rgba(255, 255, 255, 0.12));
                font-size: 10.5px;
                white-space: nowrap;
                color: var(--color-muted, #bcc7dc);
                pointer-events: none;
            }
        `;
        document.head.appendChild(style);
    }

    function safeCallEvent(name, payload) {
        try {
            if (typeof global.callEvent === 'function') {
                global.callEvent(name, JSON.stringify(payload || {}));
            }
        } catch (_) {}
    }

    function prefersReducedMotion() {
        try {
            return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_) {
            return false;
        }
    }

    function normalizeYaw(deg) {
        let next = Number(deg) || 0;
        while (next > 180) next -= 360;
        while (next < -180) next += 360;
        return Math.round(next * 10) / 10;
    }

    function attach(hostEl, options = {}) {
        ensureStyles();

        const owner = String(options.owner || 'default');
        const surround = safeHexColor(options.surround, DEFAULT_SURROUND);
        let currentFraming = options.framing || 'body';
        let currentYaw = normalizeYaw(options.yaw ?? -15);
        let active = false;
        let ready = false;
        let settleTimer = null;
        let boundsRaf = null;
        let resizeObserver = null;
        let dragging = false;
        let dragLastX = 0;
        let lastRotateSentAt = 0;
        let lastBoundsSig = '';

        const stage = document.createElement('div');
        stage.className = options.allowStageOverflow ? 'viccs-avatar-stage is-pane-masked' : 'viccs-avatar-stage';
        stage.setAttribute('data-avatar-ready', 'false');
        if (typeof stage.style?.setProperty === 'function') {
            stage.style.setProperty('--hole-surround', surround);
            const hi = options.holeInset || {};
            if (hi.top !== undefined) stage.style.setProperty('--hole-top', `${Number(hi.top)}px`);
            if (hi.right !== undefined) stage.style.setProperty('--hole-right', `${Number(hi.right)}px`);
            if (hi.bottom !== undefined) stage.style.setProperty('--hole-bottom', `${Number(hi.bottom)}px`);
            if (hi.left !== undefined) stage.style.setProperty('--hole-left', `${Number(hi.left)}px`);
        }

        const hole = document.createElement('div');
        hole.id = options.holeId || 'hole';
        hole.className = 'viccs-avatar-hole';

        const scrim = document.createElement('div');
        scrim.className = 'viccs-avatar-scrim';

        const fallback = document.createElement('div');
        fallback.className = 'viccs-avatar-fallback';

        const crest = document.createElement('img');
        crest.className = 'viccs-avatar-fallback-crest';
        crest.alt = 'Brasão da Casa';
        crest.src = global.ViccsOrnaments?.getHouseEmblemUrl
            ? global.ViccsOrnaments.getHouseEmblemUrl(options.house || 'gryffindor')
            : `fw://resources/viccs-ui/ui/assets/emblemas/${String(options.house || 'gryffindor').toLowerCase()}.png`;

        const fallbackTitle = document.createElement('div');
        fallbackTitle.className = 'viccs-avatar-fallback-label';
        fallbackTitle.textContent = options.fallbackLabel || 'Projeção Arcana';

        const fallbackSub = document.createElement('div');
        fallbackSub.className = 'viccs-avatar-fallback-sub';
        fallbackSub.textContent = options.fallbackSub || 'Sincronizando modelo do bruxo...';

        fallback.append(crest, fallbackTitle, fallbackSub);

        const hintEl = document.createElement('div');
        hintEl.className = 'viccs-avatar-hint';
        hintEl.textContent = options.hintText || 'Arraste ou A / D para girar';

        const toolbar = document.createElement('div');
        toolbar.className = 'viccs-avatar-toolbar';

        const framingGroup = document.createElement('div');
        framingGroup.className = 'viccs-avatar-chip-group';
        const framingButtons = new Map();
        const showFramingToggle = options.allowFramingToggle !== false;
        const framingDefs = options.framings || [
            { id: 'full', label: 'Corpo' },
            { id: 'body', label: 'Busto' },
            { id: 'head', label: 'Rosto' },
        ];
        if (showFramingToggle) {
            for (const f of framingDefs) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'viccs-avatar-chip';
                btn.textContent = f.label;
                btn.setAttribute('aria-pressed', f.id === currentFraming ? 'true' : 'false');
                btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    setFraming(f.id);
                });
                framingButtons.set(f.id, btn);
                framingGroup.appendChild(btn);
            }
        } else {
            toolbar.style.justifyContent = 'flex-end';
        }

        const rotateGroup = document.createElement('div');
        rotateGroup.className = 'viccs-avatar-chip-group';

        const btnLeft = document.createElement('button');
        btnLeft.type = 'button';
        btnLeft.className = 'viccs-avatar-chip';
        btnLeft.title = 'Girar à esquerda (A)';
        btnLeft.textContent = '↺';
        btnLeft.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        btnLeft.addEventListener('click', (ev) => {
            ev.stopPropagation();
            rotateBy(-28);
        });

        const btnReset = document.createElement('button');
        btnReset.type = 'button';
        btnReset.className = 'viccs-avatar-chip';
        btnReset.title = 'Centralizar postura (R)';
        btnReset.textContent = '•';
        btnReset.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        btnReset.addEventListener('click', (ev) => {
            ev.stopPropagation();
            setYaw(options.yaw ?? -15);
        });

        const btnRight = document.createElement('button');
        btnRight.type = 'button';
        btnRight.className = 'viccs-avatar-chip';
        btnRight.title = 'Girar à direita (D)';
        btnRight.textContent = '↻';
        btnRight.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        btnRight.addEventListener('click', (ev) => {
            ev.stopPropagation();
            rotateBy(28);
        });

        rotateGroup.append(btnLeft, btnReset, btnRight);
        if (showFramingToggle) {
            toolbar.append(framingGroup, rotateGroup);
        } else {
            toolbar.append(rotateGroup);
        }

        stage.append(hole, scrim, fallback, hintEl, toolbar);
        if (hostEl) {
            if (typeof hostEl.replaceChildren === 'function') {
                hostEl.replaceChildren(stage);
            } else {
                hostEl.appendChild(stage);
            }
        }

        function updateFallbackHouse(house, portraitSrc) {
            if (portraitSrc) {
                crest.src = portraitSrc;
                crest.style.borderRadius = '2px';
                return;
            }
            crest.src = global.ViccsOrnaments?.getHouseEmblemUrl
                ? global.ViccsOrnaments.getHouseEmblemUrl(house)
                : `fw://resources/viccs-ui/ui/assets/emblemas/${String(house || 'gryffindor').toLowerCase()}.png`;
        }

        function computeAnchorRect(rawRect) {
            if (!rawRect) return null;
            const zoom = options.anchorZoom;
            if (!zoom || typeof zoom !== 'object') return rawRect;
            const padTop = Math.round(rawRect.h * Math.max(0, Number(zoom.topRatio) || 0) + (Number(zoom.topPx) || 0));
            const padBottom = Math.round(rawRect.h * Math.max(0, Number(zoom.bottomRatio) || 0) + (Number(zoom.bottomPx) || 0));
            const padLeft = Math.round(rawRect.w * Math.max(0, Number(zoom.leftRatio) || 0) + (Number(zoom.leftPx) || 0));
            const padRight = Math.round(rawRect.w * Math.max(0, Number(zoom.rightRatio) || 0) + (Number(zoom.rightPx) || 0));
            const nextY = Math.max(2, rawRect.y - padTop);
            const appliedTop = rawRect.y - nextY;
            return {
                x: Math.max(2, rawRect.x - padLeft),
                y: nextY,
                w: Math.max(40, rawRect.w + padLeft + padRight),
                h: Math.max(40, rawRect.h + appliedTop + padBottom),
            };
        }

        function measureRect() {
            if (!hole || typeof hole.getBoundingClientRect !== 'function') return null;
            const rect = hole.getBoundingClientRect();
            const x = Math.round(rect.left || 0);
            const y = Math.round(rect.top || 0);
            const w = Math.round(rect.width || 0);
            const h = Math.round(rect.height || 0);
            if (w < 40 || h < 40) return null;
            return computeAnchorRect({ x, y, w, h });
        }

        function emitBounds(visible) {
            if (!visible) {
                lastBoundsSig = `${owner}:0`;
                safeCallEvent('avatar:bounds', {
                    owner,
                    visible: false,
                    x: 0,
                    y: 0,
                    w: 0,
                    h: 0,
                    framing: currentFraming,
                    yaw: currentYaw,
                    surround,
                });
                return;
            }

            if (!active) return;
            const rect = measureRect();
            if (!rect) return;
            const sig = `${owner}:1:${rect.x}:${rect.y}:${rect.w}:${rect.h}:${currentFraming}`;
            if (sig === lastBoundsSig) return;
            lastBoundsSig = sig;
            safeCallEvent('avatar:bounds', {
                owner,
                visible: true,
                ...rect,
                framing: currentFraming,
                yaw: currentYaw,
                surround,
            });
        }

        function scheduleSync() {
            if (!active || settleTimer) return;
            if (typeof global.requestAnimationFrame === 'function') {
                if (boundsRaf) return;
                boundsRaf = global.requestAnimationFrame(() => {
                    boundsRaf = null;
                    emitBounds(true);
                });
            } else {
                emitBounds(true);
            }
        }

        function open(openOpts = {}) {
            active = true;
            lastBoundsSig = '';
            if (openOpts.house || openOpts.portrait) {
                updateFallbackHouse(openOpts.house || 'gryffindor', openOpts.portrait || null);
            }
            if (openOpts.framing) {
                setFraming(openOpts.framing, false);
            }
            if (openOpts.yaw !== undefined) {
                currentYaw = normalizeYaw(openOpts.yaw);
            }
            if (openOpts.subText) {
                fallbackSub.textContent = String(openOpts.subText);
            }

            if (settleTimer) {
                clearTimeout(settleTimer);
                settleTimer = null;
            }

            const settleDelay = prefersReducedMotion()
                ? 24
                : Math.max(40, Number(openOpts.settleMs ?? options.settleMs ?? 240));

            // Regra CEF AvatarPreview: nunca mostrar o recorte enquanto o container anima escala/translate.
            safeCallEvent('avatar:claim', {
                owner,
                framing: currentFraming,
                yaw: currentYaw,
                surround,
                backdrop: options.backdrop || null,
            });

            settleTimer = setTimeout(() => {
                settleTimer = null;
                if (active) emitBounds(true);
            }, settleDelay);
        }

        function hide() {
            active = false;
            ready = false;
            stage.setAttribute('data-avatar-ready', 'false');
            hole.style.background = '';
            if (settleTimer) {
                clearTimeout(settleTimer);
                settleTimer = null;
            }
            if (boundsRaf && typeof global.cancelAnimationFrame === 'function') {
                global.cancelAnimationFrame(boundsRaf);
                boundsRaf = null;
            }
            emitBounds(false);
            safeCallEvent('avatar:release', { owner });
        }

        function setFraming(framing, notify = true) {
            currentFraming = String(framing || 'body');
            for (const [id, btn] of framingButtons.entries()) {
                btn.setAttribute('aria-pressed', id === currentFraming ? 'true' : 'false');
            }
            lastBoundsSig = '';
            if (notify && active) {
                safeCallEvent('avatar:framing', { owner, framing: currentFraming });
                emitBounds(true);
            }
        }

        function setYaw(yaw) {
            currentYaw = normalizeYaw(yaw);
            if (active) {
                safeCallEvent('avatar:rotate', { owner, yaw: currentYaw });
            }
        }

        function rotateBy(delta) {
            setYaw(currentYaw + (Number(delta) || 0));
        }

        function applyState(state = {}) {
            // ArcaneMP AvatarPreviewState.hold e string ("none" | "isolate"), nunca boolean
            const isolatedHold = state?.hold === 'isolate';
            ready = Boolean(state?.ok !== false && state?.ready === true && state?.visible === true && !isolatedHold);
            stage.setAttribute('data-avatar-ready', ready ? 'true' : 'false');
            if (!ready && active) {
                if (state?.status && state.status !== 'off') {
                    fallbackSub.textContent = String(state.status);
                } else if (state?.match?.status === 'waiting' || state?.match?.status === 'converging') {
                    fallbackSub.textContent = 'Ajustando exposição arcana...';
                }
            }
        }

        const onHoleCover = (ev) => {
            const cover = ev?.detail?.cover ?? '';
            hole.style.background = cover;
        };

        const onAvatarState = (ev) => {
            const st = ev?.detail;
            if (!st || (st.owner && st.owner !== owner)) return;
            applyState(st);
        };

        const onPointerDown = (ev) => {
            if (ev.button !== undefined && ev.button !== 0) return;
            if (typeof ev.target?.closest === 'function' && ev.target.closest('.viccs-avatar-toolbar, button')) {
                return;
            }
            dragging = true;
            dragLastX = Number(ev.clientX) || 0;
            stage.classList.add('is-dragging');
            try { stage.setPointerCapture?.(ev.pointerId); } catch (_) {}
        };

        const onPointerMove = (ev) => {
            if (!dragging) return;
            const x = Number(ev.clientX) || 0;
            const dx = x - dragLastX;
            dragLastX = x;
            if (Math.abs(dx) < 1) return;
            currentYaw = normalizeYaw(currentYaw + dx * 0.55);
            const now = Date.now();
            if (now - lastRotateSentAt >= 32) {
                lastRotateSentAt = now;
                safeCallEvent('avatar:rotate', { owner, yaw: currentYaw });
            }
        };

        const onPointerUp = (ev) => {
            if (!dragging) return;
            dragging = false;
            stage.classList.remove('is-dragging');
            try { stage.releasePointerCapture?.(ev.pointerId); } catch (_) {}
            safeCallEvent('avatar:rotate', { owner, yaw: currentYaw });
        };

        const onResize = () => scheduleSync();

        stage.addEventListener('pointerdown', onPointerDown);
        stage.addEventListener('pointermove', onPointerMove);
        stage.addEventListener('pointerup', onPointerUp);
        stage.addEventListener('pointercancel', onPointerUp);
        global.addEventListener('amp:hole:cover', onHoleCover);
        global.addEventListener('viccs:avatar:state', onAvatarState);
        global.addEventListener('resize', onResize);

        if (typeof global.ResizeObserver === 'function') {
            resizeObserver = new global.ResizeObserver(() => scheduleSync());
            try { resizeObserver.observe(stage); } catch (_) {}
        }

        function destroy() {
            hide();
            stage.removeEventListener('pointerdown', onPointerDown);
            stage.removeEventListener('pointermove', onPointerMove);
            stage.removeEventListener('pointerup', onPointerUp);
            stage.removeEventListener('pointercancel', onPointerUp);
            global.removeEventListener?.('amp:hole:cover', onHoleCover);
            global.removeEventListener?.('viccs:avatar:state', onAvatarState);
            global.removeEventListener?.('resize', onResize);
            resizeObserver?.disconnect?.();
            resizeObserver = null;
        }

        return {
            stage,
            hole,
            open,
            hide,
            setFraming,
            setYaw,
            rotateBy,
            applyState,
            updateFallbackHouse,
            syncBounds: () => emitBounds(true),
            destroy,
        };
    }

    global.ViccsAvatarHole = Object.freeze({
        attach,
        normalizeYaw,
    });
})(typeof window !== 'undefined' ? window : globalThis);
