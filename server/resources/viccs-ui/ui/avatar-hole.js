// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shared ArcaneMP AvatarPreview #hole Helper
// Arquivo: ui/avatar-hole.js
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const STYLE_ID = 'viccs-avatar-hole-styles';
    const DEFAULT_SURROUND = '#0A0808';
    const DEFAULT_READY_TIMEOUT_MS = 5000;
    const DEFAULT_BOUNDS_RETRY_MS = 450;
    const DEFAULT_STATE_LOG_THROTTLE_MS = 1500;
    const ALLOWED_FRAMINGS = Object.freeze(['full', 'body', 'head']);
    const DEFAULT_YAW = -15;
    const FRONT_YAW_THRESHOLD = 75;

    function resolveBackdropOption(rawBackdrop, surround) {
        if (rawBackdrop === 'none') return 'none';
        if (rawBackdrop && typeof rawBackdrop === 'object') {
            return {
                ...rawBackdrop,
                match: rawBackdrop.match === true,
                color: safeHexColor(rawBackdrop.color, surround),
            };
        }
        return {
            match: false,
            color: safeHexColor(rawBackdrop, surround),
        };
    }

    function isSlabReportedDown(state) {
        // ArcaneMP 1.19.3 expõe `state.backdrop` (boolean) no AvatarPreviewState;
        // mantemos `state.slab === false` como compatibilidade com mocks/versões antigas.
        return state?.backdrop === false || state?.slab === false;
    }

    function safeHexColor(value, fallback = DEFAULT_SURROUND) {
        const raw = String(value || '').trim();
        return /^#[0-9a-f]{6}$/i.test(raw) ? raw : fallback;
    }

    function normalizeFraming(value, fallback = 'body') {
        const raw = String(value || '').trim().toLowerCase();
        if (ALLOWED_FRAMINGS.includes(raw)) return raw;
        return ALLOWED_FRAMINGS.includes(fallback) ? fallback : 'body';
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
                border: 1px solid var(--house-border, rgba(216, 155, 53, 0.34));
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
                    inset 0 0 0 2px rgba(216, 155, 53, 0.34),
                    0 0 0 100vmax var(--hole-surround, #0A0808);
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
                    linear-gradient(180deg, rgba(10, 8, 8, 0.16) 0%, transparent 14%, transparent 86%, rgba(10, 8, 8, 0.28) 100%);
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
                    radial-gradient(circle at 50% 35%, rgba(216, 155, 53, 0.11), transparent 62%),
                    rgba(10, 8, 8, 0.88);
                pointer-events: none;
                transition: opacity 0.22s ease;
            }
            .viccs-avatar-stage[data-avatar-ready="true"] .viccs-avatar-fallback {
                opacity: 0;
                pointer-events: none;
            }
            .viccs-avatar-stage[data-avatar-timeout="true"] .viccs-avatar-fallback {
                pointer-events: auto;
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
            .viccs-avatar-retry {
                margin-top: 4px;
                min-height: 32px;
                padding: 0 14px;
                border: 1px solid var(--house-border-strong, rgba(245, 210, 118, 0.6));
                background: rgba(216, 155, 53, 0.16);
                color: var(--house-accent-bright, #fdf5e4);
                font-family: var(--font-display, 'Cinzel', serif);
                font-size: 10.5px;
                letter-spacing: 0.12em;
                text-transform: uppercase;
                cursor: pointer;
                pointer-events: auto;
                transition: background-color 0.18s ease, border-color 0.18s ease;
            }
            .viccs-avatar-retry:hover {
                background: rgba(216, 155, 53, 0.28);
            }
            .viccs-avatar-retry.hidden {
                display: none;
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
                background: rgba(10, 8, 8, 0.84);
                border: 1px solid var(--hair, rgba(216, 155, 53, 0.34));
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
                border-color: var(--house-border-strong, rgba(245, 210, 118, 0.6));
                background: rgba(216, 155, 53, 0.14);
                color: var(--house-accent-bright, #fdf5e4);
            }
            .viccs-avatar-hint {
                position: absolute;
                top: 6px;
                left: 50%;
                transform: translateX(-50%);
                z-index: 4;
                padding: 3px 10px;
                background: rgba(10, 8, 8, 0.92);
                border: 1px solid var(--hair, rgba(216, 155, 53, 0.24));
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
        const defaultYaw = normalizeYaw(options.yaw ?? DEFAULT_YAW);
        const readyTimeoutMs = Math.max(100, Number(options.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS) || DEFAULT_READY_TIMEOUT_MS);
        const boundsRetryMs = Math.max(80, Number(options.boundsRetryMs ?? DEFAULT_BOUNDS_RETRY_MS) || DEFAULT_BOUNDS_RETRY_MS);
        const stateLogThrottleMs = Math.max(250, Number(options.stateLogThrottleMs ?? DEFAULT_STATE_LOG_THROTTLE_MS) || DEFAULT_STATE_LOG_THROTTLE_MS);
        const defaultBackdrop = resolveBackdropOption(options.backdrop, surround);
        let currentBackdrop = defaultBackdrop;
        let currentHouse = options.house || 'gryffindor';
        let currentPortrait = options.portrait || null;
        let currentSubText = options.fallbackSub || 'Sincronizando modelo do bruxo...';
        let currentFraming = normalizeFraming(options.framing, 'body');
        let currentYaw = defaultYaw;
        let active = false;
        let ready = false;
        let timedOut = false;
        let claimSeq = 0;
        let settleTimer = null;
        let timeoutTimer = null;
        let boundsRetryTimer = null;
        let boundsRaf = null;
        let resizeObserver = null;
        let dragging = false;
        let dragLastX = 0;
        let lastRotateSentAt = 0;
        let lastBoundsSig = '';
        let lastAppliedState = null;
        let stateRxCount = 0;
        let lastStateAt = 0;
        let lastLogAt = 0;
        let lastLogSig = '';
        let boundsRetryCount = 0;
        let retryCount = 0;

        const stage = document.createElement('div');
        stage.className = options.allowStageOverflow ? 'viccs-avatar-stage is-pane-masked' : 'viccs-avatar-stage';
        stage.setAttribute('data-avatar-ready', 'false');
        stage.setAttribute('data-avatar-timeout', 'false');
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
            ? global.ViccsOrnaments.getHouseEmblemUrl(currentHouse)
            : (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(String(currentHouse || '').trim().toLowerCase())
                ? `fw://resources/viccs-ui/ui/assets/emblemas/${String(currentHouse).trim().toLowerCase()}.png`
                : 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png');

        const fallbackTitle = document.createElement('div');
        fallbackTitle.className = 'viccs-avatar-fallback-label';
        fallbackTitle.textContent = options.fallbackLabel || 'Projeção Arcana';

        const fallbackSub = document.createElement('div');
        fallbackSub.className = 'viccs-avatar-fallback-sub';
        fallbackSub.textContent = currentSubText;

        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'viccs-avatar-retry hidden';
        retryBtn.textContent = 'Tentar novamente';
        retryBtn.setAttribute('data-avatar-retry', 'true');
        retryBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        retryBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            retry();
        });

        fallback.append(crest, fallbackTitle, fallbackSub, retryBtn);

        const hintEl = document.createElement('div');
        hintEl.className = 'viccs-avatar-hint';
        hintEl.textContent = options.hintText || 'Arraste ou A / D para girar';

        const toolbar = document.createElement('div');
        toolbar.className = 'viccs-avatar-toolbar';

        const framingGroup = document.createElement('div');
        framingGroup.className = 'viccs-avatar-chip-group';
        const framingButtons = new Map();
        const showFramingToggle = options.allowFramingToggle !== false;
        const framingDefs = (Array.isArray(options.framings) && options.framings.length
            ? options.framings.filter((f) => f && ALLOWED_FRAMINGS.includes(String(f.id || '').toLowerCase()))
            : null) || [
            { id: 'full', label: 'Corpo', title: 'Enquadrar corpo inteiro' },
            { id: 'body', label: 'Busto', title: 'Enquadrar busto e vestes' },
            { id: 'head', label: 'Rosto', title: 'Enquadrar rosto de frente' },
        ];
        if (showFramingToggle) {
            for (const f of framingDefs) {
                const fid = normalizeFraming(f.id, 'body');
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'viccs-avatar-chip';
                btn.textContent = f.label;
                if (f.title) btn.title = f.title;
                btn.setAttribute('data-framing', fid);
                btn.setAttribute('aria-pressed', fid === currentFraming ? 'true' : 'false');
                btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
                btn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    setFraming(fid);
                });
                framingButtons.set(fid, btn);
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
        btnReset.title = 'Centralizar postura de frente (R)';
        btnReset.textContent = '•';
        btnReset.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        btnReset.addEventListener('click', (ev) => {
            ev.stopPropagation();
            resetYaw();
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
                : (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(String(house || '').trim().toLowerCase())
                    ? `fw://resources/viccs-ui/ui/assets/emblemas/${String(house).trim().toLowerCase()}.png`
                    : 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png');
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

        function clearTimers() {
            if (settleTimer) {
                clearTimeout(settleTimer);
                settleTimer = null;
            }
            if (timeoutTimer) {
                clearTimeout(timeoutTimer);
                timeoutTimer = null;
            }
            if (boundsRetryTimer) {
                clearTimeout(boundsRetryTimer);
                boundsRetryTimer = null;
            }
            if (boundsRaf && typeof global.cancelAnimationFrame === 'function') {
                global.cancelAnimationFrame(boundsRaf);
                boundsRaf = null;
            }
        }

        function setRetryVisible(show) {
            if (show) {
                retryBtn?.classList?.remove?.('hidden');
                retryBtn?.removeAttribute?.('hidden');
            } else {
                retryBtn?.classList?.add?.('hidden');
                retryBtn?.setAttribute?.('hidden', 'hidden');
            }
        }

        function logStateDiagnostic(reason, state, force = false) {
            const now = Date.now();
            const slabDown = isSlabReportedDown(state);
            const matchStatus = String(state?.match?.status || 'off');
            const matchErr = state?.match?.error ?? null;
            const statusText = String(state?.status || '');
            const sig = `${reason}:${Boolean(state?.ok)}:${Boolean(state?.ready)}:${Boolean(state?.visible)}:${slabDown}:${matchStatus}:${matchErr}:${statusText}:${timedOut}`;
            const isThrottledReason = reason === 'state' || reason === 'slab_down' || reason === 'match_pending';
            if (!force && sig === lastLogSig && (now - lastLogAt) < stateLogThrottleMs) return;
            if (!force && (now - lastLogAt) < stateLogThrottleMs && isThrottledReason) return;
            lastLogSig = sig;
            if (isThrottledReason) {
                lastLogAt = now;
            }
            try {
                if (typeof global.console?.info === 'function') {
                    global.console.info(`[viccs-avatar-hole][${owner}] ${reason} ${JSON.stringify({
                        rx: stateRxCount,
                        ok: state?.ok ?? null,
                        ready: Boolean(state?.ready),
                        visible: Boolean(state?.visible),
                        backdrop: state?.backdrop ?? null,
                        slab: state?.slab ?? null,
                        slabDown,
                        hold: state?.hold ?? null,
                        match: matchStatus,
                        matchErr,
                        dbgSlab: state?.debug ? Boolean(state.debug.slab) : null,
                        boundsRetries: boundsRetryCount,
                        retries: retryCount,
                        timedOut,
                        status: statusText || undefined,
                    })}`);
                }
            } catch (_) {}
        }

        function emitBounds(visible, force = false) {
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
                return true;
            }

            if (!active) return false;
            const rect = measureRect();
            if (!rect) return false;
            const sig = `${owner}:1:${rect.x}:${rect.y}:${rect.w}:${rect.h}:${currentFraming}:${currentYaw}`;
            if (!force && sig === lastBoundsSig) return true;
            lastBoundsSig = sig;
            safeCallEvent('avatar:bounds', {
                owner,
                visible: true,
                ...rect,
                framing: currentFraming,
                yaw: currentYaw,
                surround,
            });
            return true;
        }

        function scheduleBoundsRetry(mySeq) {
            if (boundsRetryTimer) {
                clearTimeout(boundsRetryTimer);
                boundsRetryTimer = null;
            }
            if (!active || ready || timedOut || claimSeq !== mySeq) return;
            boundsRetryTimer = setTimeout(() => {
                boundsRetryTimer = null;
                if (!active || ready || timedOut || claimSeq !== mySeq) return;
                boundsRetryCount += 1;
                emitBounds(true, true);
                scheduleBoundsRetry(mySeq);
            }, boundsRetryMs);
        }

        function handleReadyTimeout(mySeq) {
            if (!active || ready || claimSeq !== mySeq) return;
            timedOut = true;
            if (boundsRetryTimer) {
                clearTimeout(boundsRetryTimer);
                boundsRetryTimer = null;
            }
            stage.setAttribute('data-avatar-ready', 'false');
            stage.setAttribute('data-avatar-timeout', 'true');
            const st = lastAppliedState;
            if (!st || stateRxCount === 0) {
                fallbackSub.textContent = 'Sem resposta da prévia 3D — exibindo brasão.';
            } else if (isSlabReportedDown(st)) {
                fallbackSub.textContent = st?.status && st.status !== 'off'
                    ? String(st.status)
                    : 'Fundo de estúdio indisponível — exibindo brasão.';
            } else if (String(st?.match?.status || '') === 'waiting' || String(st?.match?.status || '') === 'converging') {
                fallbackSub.textContent = 'Exposição não convergiu a tempo — exibindo brasão.';
            } else if (st?.status && st.status !== 'off') {
                fallbackSub.textContent = String(st.status);
            } else {
                fallbackSub.textContent = 'Prévia 3D indisponível no momento — exibindo brasão.';
            }
            setRetryVisible(true);
            logStateDiagnostic('timeout', st || {}, true);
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
            clearTimers();
            active = true;
            ready = false;
            timedOut = false;
            boundsRetryCount = 0;
            stateRxCount = 0;
            lastAppliedState = null;
            claimSeq += 1;
            const mySeq = claimSeq;
            lastBoundsSig = '';
            stage.setAttribute('data-avatar-ready', 'false');
            stage.setAttribute('data-avatar-timeout', 'false');
            setRetryVisible(false);
            if (openOpts.house || openOpts.portrait) {
                currentHouse = openOpts.house || currentHouse;
                currentPortrait = openOpts.portrait || null;
                updateFallbackHouse(currentHouse, currentPortrait);
            }
            if (openOpts.framing) {
                setFraming(openOpts.framing, false);
            }
            if (openOpts.yaw !== undefined) {
                currentYaw = normalizeYaw(openOpts.yaw);
            }
            if (openOpts.backdrop !== undefined) {
                currentBackdrop = resolveBackdropOption(openOpts.backdrop, surround);
            }
            if (openOpts.subText) {
                currentSubText = String(openOpts.subText);
            }
            fallbackSub.textContent = currentSubText;

            const settleDelay = prefersReducedMotion()
                ? 24
                : Math.max(40, Number(openOpts.settleMs ?? options.settleMs ?? 240));

            logStateDiagnostic('open', {}, true);

            // Regra CEF AvatarPreview: nunca mostrar o recorte enquanto o container anima escala/translate.
            safeCallEvent('avatar:claim', {
                owner,
                framing: currentFraming,
                yaw: currentYaw,
                surround,
                backdrop: currentBackdrop,
            });

            settleTimer = setTimeout(() => {
                settleTimer = null;
                if (!active || claimSeq !== mySeq) return;
                emitBounds(true, true);
                scheduleBoundsRetry(mySeq);
            }, settleDelay);

            timeoutTimer = setTimeout(() => {
                timeoutTimer = null;
                handleReadyTimeout(mySeq);
            }, readyTimeoutMs);
        }

        function retry() {
            retryCount += 1;
            logStateDiagnostic('retry', lastAppliedState || {}, true);
            open({
                house: currentHouse,
                portrait: currentPortrait,
                framing: currentFraming,
                yaw: currentYaw,
                backdrop: currentBackdrop,
                subText: 'Reconectando projeção arcana...',
                settleMs: 90,
            });
        }

        function hide() {
            const wasActive = active;
            active = false;
            ready = false;
            timedOut = false;
            claimSeq += 1;
            lastAppliedState = null;
            lastBoundsSig = '';
            stage.setAttribute('data-avatar-ready', 'false');
            stage.setAttribute('data-avatar-timeout', 'false');
            setRetryVisible(false);
            hole.style.background = '';
            clearTimers();
            if (wasActive) {
                logStateDiagnostic('hide', lastAppliedState || {}, true);
                emitBounds(false);
                safeCallEvent('avatar:release', { owner });
            }
        }

        function setFraming(framing, notify = true) {
            const nextFraming = normalizeFraming(framing, currentFraming);
            currentFraming = nextFraming;
            // Ao focar em "Rosto", garante frente voltada para a câmera se o avatar estava de costas.
            if (notify && nextFraming === 'head' && Math.abs(normalizeYaw(currentYaw - defaultYaw)) > FRONT_YAW_THRESHOLD) {
                currentYaw = defaultYaw;
            }
            for (const [id, btn] of framingButtons.entries()) {
                btn.setAttribute('aria-pressed', id === currentFraming ? 'true' : 'false');
            }
            lastBoundsSig = '';
            if (notify && active) {
                // Evita duplo AvatarPreview.update(): envia bounds completo quando mensurável; fallback para avatar:framing.
                const sentBounds = emitBounds(true);
                if (!sentBounds) {
                    safeCallEvent('avatar:framing', { owner, framing: currentFraming, yaw: currentYaw });
                }
            }
        }

        function setYaw(yaw) {
            currentYaw = normalizeYaw(yaw);
            if (active) {
                safeCallEvent('avatar:rotate', { owner, yaw: currentYaw });
            }
        }

        function resetYaw() {
            setYaw(defaultYaw);
        }

        function rotateBy(delta) {
            setYaw(currentYaw + (Number(delta) || 0));
        }

        function applyState(state = {}) {
            stateRxCount += 1;
            lastStateAt = Date.now();
            lastAppliedState = state;
            // ArcaneMP AvatarPreviewState.hold e string ("none" | "isolate"), nunca boolean.
            // Checa tanto `backdrop === false` (campo real no ArcaneMP 1.19.3) quanto `slab === false`
            // (compatibilidade), e mantem o fallback opaco se match ainda nao convergiu,
            // evitando vazar o cenario 3D inteiro atraves do #hole transparente.
            const isolatedHold = state?.hold === 'isolate';
            const slabDown = isSlabReportedDown(state);
            const matchStatus = String(state?.match?.status || '');
            const matchPending = matchStatus === 'waiting' || matchStatus === 'converging';
            const matchUnsupported = matchStatus === 'unsupported';
            const wasReady = ready;
            ready = Boolean(
                state?.ok !== false
                && state?.ready === true
                && state?.visible === true
                && !isolatedHold
                && !slabDown
                && !matchPending
            );
            stage.setAttribute('data-avatar-ready', ready ? 'true' : 'false');
            if (ready) {
                timedOut = false;
                stage.setAttribute('data-avatar-timeout', 'false');
                setRetryVisible(false);
                if (timeoutTimer) {
                    clearTimeout(timeoutTimer);
                    timeoutTimer = null;
                }
                if (boundsRetryTimer) {
                    clearTimeout(boundsRetryTimer);
                    boundsRetryTimer = null;
                }
                if (!wasReady) {
                    logStateDiagnostic('ready', state, true);
                }
            } else {
                if (active) {
                    if (slabDown) {
                        fallbackSub.textContent = state?.status && state.status !== 'off'
                            ? String(state.status)
                            : 'Fundo de estúdio indisponível — exibindo brasão.';
                    } else if (matchPending) {
                        fallbackSub.textContent = 'Ajustando exposição arcana...';
                    } else if (state?.status && state.status !== 'off') {
                        fallbackSub.textContent = String(state.status);
                    } else if (matchUnsupported) {
                        fallbackSub.textContent = 'Exposição adaptativa indisponível neste monitor.';
                    }
                }
                const transitionReason = state?.ok === false
                    ? 'dead'
                    : (slabDown
                        ? 'slab_down'
                        : (matchPending
                            ? 'match_pending'
                            : (wasReady ? 'not_ready' : 'state')));
                const forceLog = state?.ok === false || wasReady;
                logStateDiagnostic(transitionReason, state, forceLog);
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
            retryBtn,
            open,
            retry,
            hide,
            setFraming,
            setYaw,
            resetYaw,
            rotateBy,
            applyState,
            updateFallbackHouse,
            getState: () => ({
                owner,
                active,
                ready,
                timedOut,
                framing: currentFraming,
                yaw: currentYaw,
                defaultYaw,
                backdrop: currentBackdrop,
                stateRxCount,
                lastStateAt,
                boundsRetryCount,
                retryCount,
                lastAppliedState,
            }),
            syncBounds: () => emitBounds(true),
            destroy,
        };
    }

    global.ViccsAvatarHole = Object.freeze({
        attach,
        normalizeYaw,
        normalizeFraming,
        resolveBackdropOption,
        isSlabReportedDown,
        ALLOWED_FRAMINGS,
    });
})(typeof window !== 'undefined' ? window : globalThis);
