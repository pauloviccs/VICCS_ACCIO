// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Loading Screen UI Logic
// Arquivo: ui/app.js
// ═══════════════════════════════════════════════════════════════

(function () {
    'use strict';

    const STORAGE_KEY = 'viccs-loading:media-prefs';
    const DEFAULT_CONFIG = {
        enabled: true,
        title: 'ACCIO RP',
        subtitle: 'Sincronizando Hogwarts...',
        videoUrl: '',
        audioUrl: '',
        posterUrl: '',
        audioVolume: 0.45,
        loop: true,
        muted: false,
        autoPlay: true,
        tipText: 'Dica: Pressione C para alternar andar e corrida leve, Shift para correr rápido.',
        websiteNoticeTitle: 'Acesso Exclusivo',
        websiteNoticeBody: 'Para entrar e criar personagem, sua ficha precisa estar aprovada no website.',
        btn1Label: 'Site Oficial',
        btn1Url: 'https://acciorp.com.br',
        btn2Label: 'Discord',
        btn2Url: 'https://discord.gg/acciorp',
        btn3Label: 'Regras',
        btn3Url: 'https://acciorp.com.br/regras',
        minDisplayMs: 1200,
        fadeOutMs: 550,
    };

    // Referências DOM
    const root = document.getElementById('loading-root');
    const posterBg = document.getElementById('poster-bg');
    const bgVideo = document.getElementById('bg-video');
    const bgAudio = document.getElementById('bg-audio');
    const ytAudioHost = document.getElementById('yt-audio-host');
    const embersCanvas = document.getElementById('embers-canvas');

    const titleEl = document.getElementById('loading-title');
    const tipTextEl = document.getElementById('tip-text');
    const panelTipTextEl = document.getElementById('panel-tip-text');
    const cardNoticeTitleEl = document.getElementById('card-notice-title');
    const panelNoticeTitleEl = document.getElementById('panel-notice-title');
    const panelNoticeBodyEl = document.getElementById('panel-notice-body');
    const mediaLabelEl = document.getElementById('media-label');

    const statusTextEl = document.getElementById('status-text');
    const progressPctEl = document.getElementById('progress-percent');
    const progressFillEl = document.getElementById('progress-fill');
    const progressBarWrapEl = document.getElementById('progress-bar-wrap');
    const expandedStatusTextEl = document.getElementById('expanded-status-text');
    const expandedStatusPctEl = document.getElementById('expanded-status-pct');

    const infoToggleBtn = document.getElementById('info-toggle');
    const infoToggleLabel = document.getElementById('info-toggle-label');
    const infoPanel = document.getElementById('info-panel');
    const infoCollapseBtn = document.getElementById('info-collapse-btn');

    const btnPlay = document.getElementById('btn-play');
    const iconPlay = document.getElementById('icon-play');
    const iconPause = document.getElementById('icon-pause');
    const btnLoop = document.getElementById('btn-loop');
    const btnMute = document.getElementById('btn-mute');
    const iconVolOn = document.getElementById('icon-vol-on');
    const iconVolOff = document.getElementById('icon-vol-off');
    const volumeSlider = document.getElementById('volume-slider');

    const toastEl = document.getElementById('toast');
    const toastTextEl = document.getElementById('toast-text');

    let config = { ...DEFAULT_CONFIG };
    let progressPercent = 12;
    let progressTimer = null;
    let toastTimer = null;
    let hasCustomProgress = false;
    let currentVideoSrc = '';
    let currentAudioSrc = '';
    let currentYoutubeId = '';
    let ytIframe = null;
    let currentPosterSrc = '';
    let embersRaf = null;
    let embersActive = true;

    function extractYoutubeVideoId(rawUrl) {
        const clean = typeof rawUrl === 'string' ? rawUrl.trim() : '';
        if (!clean) return '';
        let match = clean.match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|music\.youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/i);
        if (match && match[1]) return match[1];
        if (/^[A-Za-z0-9_-]{11}$/.test(clean)) return clean;
        return '';
    }

    function sendYoutubeCommand(func, args = []) {
        if (!ytIframe || !ytIframe.contentWindow) return;
        try {
            ytIframe.contentWindow.postMessage(
                JSON.stringify({ event: 'command', func, args }),
                '*'
            );
        } catch (_) {}
    }

    function destroyYoutubeAudio() {
        if (ytIframe) {
            try { sendYoutubeCommand('stopVideo'); } catch (_) {}
            try { ytIframe.src = 'about:blank'; } catch (_) {}
            try { ytIframe.remove(); } catch (_) {}
            ytIframe = null;
        }
        currentYoutubeId = '';
        if (ytAudioHost) {
            try { ytAudioHost.innerHTML = ''; } catch (_) {}
        }
    }

    function mountYoutubeAudio(videoId) {
        if (!ytAudioHost || !videoId) return;
        if (currentYoutubeId === videoId && ytIframe) return;
        destroyYoutubeAudio();
        currentYoutubeId = videoId;
        const loopParam = mediaState.loop ? `1&playlist=${encodeURIComponent(videoId)}` : '0';
        const autoParam = mediaState.playing ? '1' : '0';
        const muteParam = (mediaState.muted || mediaState.volume <= 0) ? '1' : '0';
        const iframe = document.createElement('iframe');
        iframe.id = 'yt-audio-iframe';
        iframe.width = '1';
        iframe.height = '1';
        iframe.setAttribute('allow', 'autoplay; encrypted-media');
        iframe.setAttribute('frameborder', '0');
        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=${autoParam}&loop=${loopParam}&controls=0&disablekb=1&fs=0&modestbranding=1&rel=0&enablejsapi=1&playsinline=1&mute=${muteParam}`;
        iframe.addEventListener('load', () => {
            setTimeout(() => syncYoutubePlayback(), 350);
            setTimeout(() => syncYoutubePlayback(), 1100);
        });
        ytAudioHost.appendChild(iframe);
        ytIframe = iframe;
    }

    function syncYoutubePlayback() {
        if (!currentYoutubeId || !ytIframe) return;
        const volPct = Math.round(Math.max(0, Math.min(1, mediaState.volume)) * 100);
        const effectiveMuted = mediaState.muted || volPct <= 0;
        sendYoutubeCommand('setVolume', [volPct]);
        sendYoutubeCommand(effectiveMuted ? 'mute' : 'unMute');
        sendYoutubeCommand(mediaState.playing ? 'playVideo' : 'pauseVideo');
    }

    const buttonUrls = {
        1: DEFAULT_CONFIG.btn1Url,
        2: DEFAULT_CONFIG.btn2Url,
        3: DEFAULT_CONFIG.btn3Url,
    };

    function loadPrefs() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (_) {
            return {};
        }
    }

    function savePrefs(next) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch (_) {}
    }

    const storedPrefs = loadPrefs();
    const mediaState = {
        playing: DEFAULT_CONFIG.autoPlay,
        loop: typeof storedPrefs.loop === 'boolean' ? storedPrefs.loop : DEFAULT_CONFIG.loop,
        muted: typeof storedPrefs.muted === 'boolean' ? storedPrefs.muted : DEFAULT_CONFIG.muted,
        volume: typeof storedPrefs.volume === 'number' && Number.isFinite(storedPrefs.volume)
            ? Math.max(0, Math.min(1, storedPrefs.volume))
            : DEFAULT_CONFIG.audioVolume,
    };

    function persistMediaState() {
        savePrefs({
            loop: mediaState.loop,
            muted: mediaState.muted,
            volume: mediaState.volume,
        });
    }

    function isSafeUrl(url) {
        if (typeof url !== 'string') return false;
        const lower = url.trim().toLowerCase();
        return lower.startsWith('https://') || lower.startsWith('http://');
    }

    function isSafeMediaUrl(url) {
        if (typeof url !== 'string') return false;
        const lower = url.trim().toLowerCase();
        return lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('fw://');
    }

    function showToast(message) {
        if (!toastEl || !toastTextEl) return;
        toastTextEl.textContent = message;
        toastEl.classList.add('is-visible');
        toastEl.setAttribute('aria-hidden', 'false');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('is-visible');
            toastEl.setAttribute('aria-hidden', 'true');
            toastTimer = null;
        }, 2200);
    }

    function updateMediaControlsUI() {
        if (iconPlay) iconPlay.hidden = mediaState.playing;
        if (iconPause) iconPause.hidden = !mediaState.playing;
        if (btnPlay) {
            btnPlay.setAttribute('aria-label', mediaState.playing ? 'Pausar mídia' : 'Reproduzir mídia');
            btnPlay.classList.toggle('is-active', mediaState.playing);
        }

        if (btnLoop) {
            btnLoop.setAttribute('aria-pressed', String(mediaState.loop));
            btnLoop.classList.toggle('is-active', mediaState.loop);
        }

        const effectiveMuted = mediaState.muted || mediaState.volume <= 0;
        if (iconVolOn) iconVolOn.hidden = effectiveMuted;
        if (iconVolOff) iconVolOff.hidden = !effectiveMuted;
        if (btnMute) {
            btnMute.setAttribute('aria-pressed', String(effectiveMuted));
            btnMute.classList.toggle('is-active', effectiveMuted);
            btnMute.setAttribute('aria-label', effectiveMuted ? 'Ativar áudio' : 'Silenciar áudio');
        }

        if (volumeSlider) {
            volumeSlider.value = String(mediaState.volume);
        }
    }

    function syncMediaPlayback() {
        const hasVideo = Boolean(currentVideoSrc);
        const hasYoutube = Boolean(currentYoutubeId);
        const hasDirectAudio = Boolean(currentAudioSrc && !hasYoutube);
        const hasAudio = hasYoutube || hasDirectAudio;

        if (hasVideo && bgVideo) {
            bgVideo.autoplay = true;
            bgVideo.loop = mediaState.loop;
            bgVideo.volume = mediaState.volume;
            // Se houver faixa de áudio dedicada (direta ou YouTube), muta o vídeo para evitar sobreposição
            bgVideo.muted = hasAudio ? true : (mediaState.muted || mediaState.volume <= 0);
            if (mediaState.playing) {
                const p = bgVideo.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } else {
                try { bgVideo.pause(); } catch (_) {}
            }
        }

        if (hasYoutube) {
            syncYoutubePlayback();
        } else if (hasDirectAudio && bgAudio) {
            bgAudio.autoplay = true;
            bgAudio.loop = mediaState.loop;
            bgAudio.volume = mediaState.volume;
            bgAudio.muted = mediaState.muted || mediaState.volume <= 0;
            if (mediaState.playing) {
                const p = bgAudio.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } else {
                try { bgAudio.pause(); } catch (_) {}
            }
        }

        if (mediaLabelEl) {
            if (hasYoutube) {
                mediaLabelEl.textContent = mediaState.playing ? 'YouTube — Trilha Ativa' : 'YouTube — Pausado';
            } else if (hasDirectAudio) {
                mediaLabelEl.textContent = mediaState.playing ? 'Tema — Ambiência Ativa' : 'Tema — Pausado';
            } else if (hasVideo) {
                mediaLabelEl.textContent = mediaState.playing ? 'Vídeo — Em Execução' : 'Vídeo — Pausado';
            } else {
                mediaLabelEl.textContent = 'Tema — Salão Principal';
            }
        }

        updateMediaControlsUI();
    }

    function applyProgress(percent, statusText) {
        const clamped = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
        progressPercent = Math.max(progressPercent, clamped);

        const pctLabel = `${progressPercent}%`;
        if (progressFillEl) progressFillEl.style.width = pctLabel;
        if (progressPctEl) progressPctEl.textContent = pctLabel;
        if (expandedStatusPctEl) expandedStatusPctEl.textContent = pctLabel;
        if (progressBarWrapEl) progressBarWrapEl.setAttribute('aria-valuenow', String(progressPercent));

        if (typeof statusText === 'string' && statusText.trim()) {
            const clean = statusText.trim();
            if (statusTextEl) statusTextEl.textContent = clean;
            if (expandedStatusTextEl) expandedStatusTextEl.textContent = clean;
        }
    }

    function applyConfig(nextCfg) {
        if (!nextCfg || typeof nextCfg !== 'object') return;
        config = { ...config, ...nextCfg };

        if (root && Number.isFinite(Number(config.fadeOutMs))) {
            root.style.setProperty('--fade-out-ms', `${Math.max(150, Math.min(2000, Number(config.fadeOutMs)))}ms`);
        }

        if (titleEl) titleEl.textContent = config.title || DEFAULT_CONFIG.title;
        if (!hasCustomProgress && config.subtitle) {
            applyProgress(progressPercent, config.subtitle);
        }

        if (tipTextEl) tipTextEl.textContent = config.tipText || '';
        if (panelTipTextEl) panelTipTextEl.textContent = config.tipText || '';

        const noticeTitle = config.websiteNoticeTitle || DEFAULT_CONFIG.websiteNoticeTitle;
        if (cardNoticeTitleEl) cardNoticeTitleEl.textContent = noticeTitle;
        if (panelNoticeTitleEl) panelNoticeTitleEl.textContent = noticeTitle;
        if (panelNoticeBodyEl) panelNoticeBodyEl.textContent = config.websiteNoticeBody || DEFAULT_CONFIG.websiteNoticeBody;

        // Botões configuráveis (1, 2, 3)
        for (let i = 1; i <= 3; i += 1) {
            const label = config[`btn${i}Label`] || '';
            const url = config[`btn${i}Url`] || '';
            buttonUrls[i] = url;

            document.querySelectorAll(`[data-btn-label="${i}"]`).forEach((el) => {
                el.textContent = label || `Link ${i}`;
            });
            document.querySelectorAll(`[data-btn-index="${i}"]`).forEach((btn) => {
                const visible = Boolean(label.trim());
                btn.hidden = !visible;
                btn.disabled = !url.trim();
            });
        }

        // Poster fallback
        const nextPoster = isSafeMediaUrl(config.posterUrl) ? config.posterUrl.trim() : '';
        if (nextPoster !== currentPosterSrc && posterBg) {
            currentPosterSrc = nextPoster;
            if (currentPosterSrc) {
                posterBg.src = currentPosterSrc;
                posterBg.hidden = false;
            } else {
                posterBg.removeAttribute('src');
                posterBg.hidden = true;
            }
        }

        // Vídeo fullscreen
        const nextVideo = isSafeMediaUrl(config.videoUrl) ? config.videoUrl.trim() : '';
        if (nextVideo !== currentVideoSrc && bgVideo) {
            currentVideoSrc = nextVideo;
            if (currentVideoSrc) {
                bgVideo.src = currentVideoSrc;
                bgVideo.hidden = false;
                try { bgVideo.load(); } catch (_) {}
            } else {
                try { bgVideo.pause(); } catch (_) {}
                bgVideo.removeAttribute('src');
                bgVideo.hidden = true;
            }
        }

        // Áudio separado (YouTube OU arquivo direto .mp3/.ogg/.wav)
        const rawAudio = typeof config.audioUrl === 'string' ? config.audioUrl.trim() : '';
        const ytId = extractYoutubeVideoId(rawAudio);
        if (ytId) {
            if (bgAudio && currentAudioSrc) {
                try { bgAudio.pause(); } catch (_) {}
                bgAudio.removeAttribute('src');
                currentAudioSrc = '';
            }
            mountYoutubeAudio(ytId);
        } else {
            if (currentYoutubeId) destroyYoutubeAudio();
            const nextAudio = isSafeMediaUrl(rawAudio) ? rawAudio : '';
            if (nextAudio !== currentAudioSrc && bgAudio) {
                currentAudioSrc = nextAudio;
                if (currentAudioSrc) {
                    bgAudio.src = currentAudioSrc;
                    try { bgAudio.load(); } catch (_) {}
                } else {
                    try { bgAudio.pause(); } catch (_) {}
                    bgAudio.removeAttribute('src');
                }
            }
        }

        // Se o jogador ainda não salvou preferência local, aplica defaults vindos do config
        const saved = loadPrefs();
        if (typeof saved.volume !== 'number' && Number.isFinite(Number(config.audioVolume))) {
            mediaState.volume = Math.max(0, Math.min(1, Number(config.audioVolume)));
        }
        if (typeof saved.loop !== 'boolean' && typeof config.loop === 'boolean') {
            mediaState.loop = config.loop;
        }
        if (typeof saved.muted !== 'boolean' && typeof config.muted === 'boolean') {
            mediaState.muted = config.muted;
        }
        if (typeof config.autoPlay === 'boolean') {
            mediaState.playing = config.autoPlay;
        }

        syncMediaPlayback();
    }

    function setExpanded(expanded) {
        const isExpanded = Boolean(expanded);
        if (root) root.setAttribute('data-mode', isExpanded ? 'expanded' : 'compact');
        if (infoToggleBtn) infoToggleBtn.setAttribute('aria-expanded', String(isExpanded));
        if (infoToggleLabel) infoToggleLabel.textContent = isExpanded ? 'Fechar' : 'Info';
        if (infoPanel) infoPanel.setAttribute('aria-hidden', String(!isExpanded));
    }

    function handleLinkClick(index) {
        const url = buttonUrls[index];
        if (!url || !isSafeUrl(url)) {
            showToast('Link indisponível');
            return;
        }

        let bridgeSent = false;
        try {
            if (typeof callEvent === 'function') {
                callEvent('viccs:loading:ui:copy', JSON.stringify({ url }));
                bridgeSent = true;
            }
        } catch (_) {}

        if (!bridgeSent && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(url).catch(() => {});
        }

        try {
            window.open(url, '_blank', 'noopener,noreferrer');
        } catch (_) {}

        showToast('Link copiado!');
    }

    function startAmbientProgress() {
        if (progressTimer) clearInterval(progressTimer);
        progressTimer = setInterval(() => {
            if (hasCustomProgress || progressPercent >= 78) return;
            const step = progressPercent < 42 ? 3 : progressPercent < 64 ? 2 : 1;
            applyProgress(Math.min(78, progressPercent + step));
        }, 520);
    }

    function initEmbers() {
        if (!embersCanvas || !embersCanvas.getContext) return;
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return;

        const ctx = embersCanvas.getContext('2d');
        const particles = [];
        const PARTICLE_COUNT = 28;

        function resize() {
            embersCanvas.width = window.innerWidth || 1360;
            embersCanvas.height = window.innerHeight || 768;
        }
        resize();
        window.addEventListener('resize', resize);

        for (let i = 0; i < PARTICLE_COUNT; i += 1) {
            particles.push({
                x: Math.random() * embersCanvas.width,
                y: Math.random() * embersCanvas.height,
                r: 1 + Math.random() * 2.1,
                vx: (Math.random() - 0.5) * 0.28,
                vy: -(0.18 + Math.random() * 0.42),
                alpha: 0.2 + Math.random() * 0.55,
                phase: Math.random() * Math.PI * 2,
            });
        }

        function tick() {
            if (!embersActive) return;
            ctx.clearRect(0, 0, embersCanvas.width, embersCanvas.height);

            for (let i = 0; i < particles.length; i += 1) {
                const p = particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.phase += 0.024;

                if (p.y < -12) {
                    p.y = embersCanvas.height + 12;
                    p.x = Math.random() * embersCanvas.width;
                }
                if (p.x < -12) p.x = embersCanvas.width + 12;
                if (p.x > embersCanvas.width + 12) p.x = -12;

                const glow = p.alpha * (0.65 + 0.35 * Math.sin(p.phase));
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(245, 210, 118, ${glow.toFixed(3)})`;
                ctx.fill();
            }

            embersRaf = requestAnimationFrame(tick);
        }

        embersRaf = requestAnimationFrame(tick);
    }

    function stopEmbers() {
        embersActive = false;
        if (embersRaf) {
            cancelAnimationFrame(embersRaf);
            embersRaf = null;
        }
    }

    // Erros de mídia fazem fallback elegante sem quebrar a tela
    if (bgVideo) {
        bgVideo.addEventListener('error', () => {
            bgVideo.hidden = true;
            currentVideoSrc = '';
            syncMediaPlayback();
        });
    }
    if (posterBg) {
        posterBg.addEventListener('error', () => {
            posterBg.hidden = true;
            currentPosterSrc = '';
        });
    }

    // Controles de Mídia
    if (btnPlay) {
        btnPlay.addEventListener('click', () => {
            mediaState.playing = !mediaState.playing;
            persistMediaState();
            syncMediaPlayback();
        });
    }

    if (btnLoop) {
        btnLoop.addEventListener('click', () => {
            mediaState.loop = !mediaState.loop;
            persistMediaState();
            syncMediaPlayback();
        });
    }

    if (btnMute) {
        btnMute.addEventListener('click', () => {
            mediaState.muted = !mediaState.muted;
            persistMediaState();
            syncMediaPlayback();
        });
    }

    if (volumeSlider) {
        volumeSlider.addEventListener('input', (event) => {
            const val = Number(event.target.value);
            if (!Number.isFinite(val)) return;
            mediaState.volume = Math.max(0, Math.min(1, val));
            if (mediaState.volume > 0 && mediaState.muted) {
                mediaState.muted = false;
            }
            persistMediaState();
            syncMediaPlayback();
        });
    }

    // Toggle "Info" (Compacto ↔ Expandido)
    if (infoToggleBtn) {
        infoToggleBtn.addEventListener('click', () => {
            const currentlyExpanded = root && root.getAttribute('data-mode') === 'expanded';
            setExpanded(!currentlyExpanded);
        });
    }

    if (infoCollapseBtn) {
        infoCollapseBtn.addEventListener('click', () => setExpanded(false));
    }

    // Botões de link clicáveis (compacto e painel expandido)
    document.querySelectorAll('[data-btn-index]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-btn-index'));
            if (idx >= 1 && idx <= 3) handleLinkClick(idx);
        });
    });

    // Atalho Escape recolhe o painel lateral se estiver expandido
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && root && root.getAttribute('data-mode') === 'expanded') {
            setExpanded(false);
        }
    });

    // Eventos vindos do client bridge (MafiaHub CEF)
    window.addEventListener('viccs:loading:config', (event) => {
        applyConfig(event && event.detail ? event.detail : {});
    });

    window.addEventListener('viccs:loading:progress', (event) => {
        const d = (event && event.detail) || {};
        if (Number(d.percent) >= 85) {
            hasCustomProgress = true;
            if (progressTimer) {
                clearInterval(progressTimer);
                progressTimer = null;
            }
        }
        applyProgress(d.percent, d.status);
    });

    window.addEventListener('viccs:loading:open', (event) => {
        const d = (event && event.detail) || {};
        if (Number.isFinite(Number(d.fadeOutMs)) && root) {
            root.style.setProperty('--fade-out-ms', `${Math.max(150, Math.min(2000, Number(d.fadeOutMs)))}ms`);
        }
        if (root) root.classList.remove('is-closing');
        embersActive = true;
    });

    window.addEventListener('viccs:loading:close', (event) => {
        const d = (event && event.detail) || {};
        if (Number.isFinite(Number(d.fadeOutMs)) && root) {
            root.style.setProperty('--fade-out-ms', `${Math.max(150, Math.min(2000, Number(d.fadeOutMs)))}ms`);
        }
        if (progressTimer) {
            clearInterval(progressTimer);
            progressTimer = null;
        }
        if (root) root.classList.add('is-closing');
        try { if (bgVideo) bgVideo.pause(); } catch (_) {}
        try { if (bgAudio) bgAudio.pause(); } catch (_) {}
        destroyYoutubeAudio();
        stopEmbers();
    });

    window.addEventListener('viccs:loading:ui:copyResult', (event) => {
        const d = (event && event.detail) || {};
        showToast(d.ok ? 'Link copiado!' : 'Copie o link manualmente');
    });

    // Inicialização
    applyConfig(DEFAULT_CONFIG);
    applyProgress(12, DEFAULT_CONFIG.subtitle);
    startAmbientProgress();
    initEmbers();

    try {
        if (typeof callEvent === 'function') {
            callEvent('ready', '{}');
        }
    } catch (_) {}
})();
