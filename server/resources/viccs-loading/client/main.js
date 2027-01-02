// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Loading Screen Client Bridge
// Arquivo: client/main.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const RESOURCE_NAME = 'viccs-loading';
const VIEW_URL = 'fw://resources/viccs-loading/ui/index.html';
const VIEW_Z_INDEX = 250; // Acima de fadeView (240)
const CONFIG_EVENT = 'viccs:loading:config';
const CONFIG_REQUEST_EVENT = 'viccs:loading:config:request';
const UI_COPY_EVENT = 'viccs:loading:ui:copy';
const UI_COPY_RESULT_EVENT = 'viccs:loading:ui:copyResult';
const UI_PROGRESS_EVENT = 'viccs:loading:progress';
const UI_CLOSE_EVENT = 'viccs:loading:close';
const UI_OPEN_EVENT = 'viccs:loading:open';

const Hmp = (typeof Imports !== 'undefined' && typeof Imports.get === 'function')
    ? Imports.get('hmp-lib')
    : null;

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

let loadingView = -1;
let viewReady = false;
let viewVisible = false;
let viewFocused = false;
let controlsLease = null;
let loadingFinishedSeen = false;
let isClosing = false;
let shownAt = 0;
let closeDelayTimer = null;
let fadeHideTimer = null;
let safetyCloseTimer = null;
let currentConfig = { ...DEFAULT_CONFIG };
let currentProgress = 12;
let currentStatus = DEFAULT_CONFIG.subtitle;

function parsePayload(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw !== 'string' || !raw.trim()) return {};
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
        return {};
    }
}

function clamp(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
}

function safeEmitView(eventName, payload) {
    if (loadingView < 0 || !viewReady) return;
    try {
        Web.emit(loadingView, eventName, payload || {});
    } catch (_) {}
}

function acquireControls() {
    if (controlsLease) return;
    try {
        if (Hmp?.input?.controls?.acquire) {
            controlsLease = Hmp.input.controls.acquire({ resource: RESOURCE_NAME, id: 'loading-screen' });
        }
    } catch (_) {
        controlsLease = null;
    }
    try {
        if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') {
            Input.showCursor(true);
        }
    } catch (_) {}
}

function releaseControls() {
    if (controlsLease) {
        try { controlsLease.release(); } catch (_) {}
        controlsLease = null;
    }
    try {
        if (typeof Input !== 'undefined' && typeof Input.showCursor === 'function') {
            Input.showCursor(false);
        }
    } catch (_) {}
}

function clearTimers() {
    if (closeDelayTimer !== null) {
        clearTimeout(closeDelayTimer);
        closeDelayTimer = null;
    }
    if (fadeHideTimer !== null) {
        clearTimeout(fadeHideTimer);
        fadeHideTimer = null;
    }
    if (safetyCloseTimer !== null) {
        clearTimeout(safetyCloseTimer);
        safetyCloseTimer = null;
    }
}

function logInfo(msg) {
    try {
        if (typeof console !== 'undefined' && typeof console.info === 'function') {
            console.info(`[viccs-loading] ${msg}`);
        }
    } catch (_) {}
}

function finalizeHide() {
    clearTimers();
    isClosing = false;
    viewVisible = false;
    if (loadingView >= 0) {
        const vid = loadingView;
        loadingView = -1;
        try {
            if (typeof Web.focusView === 'function') {
                Web.focusView(vid, false);
            }
        } catch (_) {}
        try { Web.hideView(vid); } catch (_) {}
        try {
            if (typeof Web.destroyView === 'function') {
                Web.destroyView(vid);
            }
        } catch (_) {}
        logInfo(`view ${vid} ocultada e destruída`);
    }
    viewReady = false;
    viewFocused = false;
    releaseControls();
}

function showLoadingScreen() {
    if (currentConfig.enabled === false) return;
    if (loadingFinishedSeen) return;
    clearTimers();
    isClosing = false;
    if (!shownAt) shownAt = Date.now();
    if (loadingView < 0 || !viewReady) return;

    try { Web.showView(loadingView); } catch (_) {}
    viewVisible = true;
    acquireControls();
    try {
        if (typeof Web.focusView === 'function') {
            Web.focusView(loadingView, true);
            viewFocused = true;
        }
    } catch (_) {}

    safeEmitView(UI_OPEN_EVENT, { fadeOutMs: currentConfig.fadeOutMs });
    safeEmitView(CONFIG_EVENT, currentConfig);
    safeEmitView(UI_PROGRESS_EVENT, {
        percent: currentProgress,
        status: currentStatus,
    });
}

function beginCloseSequence() {
    if (isClosing) return;
    if (!viewVisible && loadingView < 0) return;

    const minDisplayMs = clamp(currentConfig.minDisplayMs, 0, 15000, DEFAULT_CONFIG.minDisplayMs);
    const fadeOutMs = clamp(currentConfig.fadeOutMs, 150, 2000, DEFAULT_CONFIG.fadeOutMs);
    const elapsed = shownAt > 0 ? Math.max(0, Date.now() - shownAt) : minDisplayMs;
    const waitMs = Math.max(0, minDisplayMs - elapsed);

    isClosing = true;
    clearTimers();

    const triggerFade = () => {
        closeDelayTimer = null;
        if (!viewVisible || loadingView < 0) {
            finalizeHide();
            return;
        }
        safeEmitView(UI_CLOSE_EVENT, { fadeOutMs });
        fadeHideTimer = setTimeout(finalizeHide, fadeOutMs + 40);
    };

    // Segurança absoluta: mesmo se viewReady nunca disparar no CEF, fecha no prazo
    safetyCloseTimer = setTimeout(finalizeHide, waitMs + fadeOutMs + 250);

    if (waitMs > 0) {
        closeDelayTimer = setTimeout(triggerFade, waitMs);
    } else {
        triggerFade();
    }
}

function updateProgress(percent, statusText) {
    currentProgress = Math.max(currentProgress, clamp(percent, 0, 100, currentProgress));
    if (typeof statusText === 'string' && statusText.trim()) {
        currentStatus = statusText.trim();
    }
    safeEmitView(UI_PROGRESS_EVENT, {
        percent: currentProgress,
        status: currentStatus,
    });
}

function copyToClipboard(url) {
    const text = typeof url === 'string' ? url.trim() : '';
    if (!text) return { ok: false, url: '' };
    const lower = text.toLowerCase();
    if (!lower.startsWith('https://') && !lower.startsWith('http://')) {
        return { ok: false, url: text };
    }

    let ok = false;
    try {
        if (typeof setClipboard === 'function') {
            const res = setClipboard(text);
            ok = res !== false;
        } else if (typeof Clipboard !== 'undefined' && typeof Clipboard.setText === 'function') {
            const res = Clipboard.setText(text);
            ok = res !== false;
        } else if (typeof Game !== 'undefined' && typeof Game.setClipboard === 'function') {
            const res = Game.setClipboard(text);
            ok = res !== false;
        }
    } catch (_) {
        ok = false;
    }

    return { ok, url: text };
}

function handleCopyRequest(raw) {
    const payload = parsePayload(raw);
    const result = copyToClipboard(payload.url);
    safeEmitView(UI_COPY_RESULT_EVENT, result);
    return result;
}

function applyConfig(raw) {
    const incoming = parsePayload(raw);
    currentConfig = {
        ...currentConfig,
        ...incoming,
    };
    if (typeof incoming.subtitle === 'string' && incoming.subtitle.trim() && currentProgress < 85) {
        currentStatus = incoming.subtitle.trim();
    }
    if (currentConfig.enabled === false) {
        clearTimers();
        finalizeHide();
        return;
    }
    safeEmitView(CONFIG_EVENT, currentConfig);
    if (!loadingFinishedSeen && !viewVisible && viewReady) {
        showLoadingScreen();
    }
}

function ensureLoadingView() {
    if (loadingView >= 0) return true;
    if (typeof Web === 'undefined' || typeof Web.createView !== 'function') return false;

    loadingView = Web.createView(VIEW_URL, {
        visible: currentConfig.enabled !== false,
        focus: currentConfig.enabled !== false,
        zIndex: VIEW_Z_INDEX,
    });
    if (loadingView < 0) return false;

    const markReady = () => {
        if (viewReady) return;
        viewReady = true;
        logInfo(`view ${loadingView} pronta`);
        if (currentConfig.enabled !== false && !loadingFinishedSeen) {
            showLoadingScreen();
            if (currentProgress > 12) {
                safeEmitView(UI_PROGRESS_EVENT, { percent: currentProgress, status: currentStatus });
            }
        } else {
            finalizeHide();
        }
        try {
            if (typeof Events.emitServer === 'function') {
                Events.emitServer(CONFIG_REQUEST_EVENT, '{}');
            }
        } catch (_) {}
    };

    Web.on(loadingView, 'ready', markReady);
    Web.on(loadingView, 'viccs:loading:ui:ready', markReady);

    Web.on(loadingView, UI_COPY_EVENT, (raw) => handleCopyRequest(raw));

    return true;
}

function handleFinishSignal(source, raw) {
    const incoming = parsePayload(raw);
    if (Number.isFinite(Number(incoming.fadeOutMs))) {
        currentConfig.fadeOutMs = clamp(incoming.fadeOutMs, 150, 2000, currentConfig.fadeOutMs);
    }
    if (loadingFinishedSeen && loadingView < 0) return;
    loadingFinishedSeen = true;
    logInfo(`fechamento solicitado por ${source}`);
    if (currentConfig.enabled === false) {
        clearTimers();
        finalizeHide();
        return;
    }
    updateProgress(100, 'Bem-vindo a Hogwarts');
    beginCloseSequence();
}

Events.on(CONFIG_EVENT, (raw) => {
    applyConfig(raw);
});

Events.on(UI_PROGRESS_EVENT, (raw) => {
    if (currentConfig.enabled === false || loadingFinishedSeen) return;
    const d = parsePayload(raw);
    if (!viewVisible && viewReady) {
        showLoadingScreen();
    }
    updateProgress(d.percent, d.status);
});

Events.on(UI_CLOSE_EVENT, (raw) => {
    handleFinishSignal('server:close', raw);
});

Events.on('viccs:characters:sheet:open', () => {
    handleFinishSignal('characters:sheet:open', {});
});

Events.on(UI_COPY_EVENT, (raw) => {
    handleCopyRequest(raw);
});

Events.on('worldReady', () => {
    if (currentConfig.enabled === false || loadingFinishedSeen) return;
    logInfo('worldReady local recebido');
    if (!viewVisible && viewReady) {
        showLoadingScreen();
    }
    updateProgress(85, 'Preparando o castelo...');
    if (safetyCloseTimer === null) {
        safetyCloseTimer = setTimeout(() => {
            if (!loadingFinishedSeen) {
                handleFinishSignal('worldReady:timeout', {});
            }
        }, 12000);
    }
});

Events.on('loadingFinished', () => {
    handleFinishSignal('client:loadingFinished', {});
});

Events.on('resourceStop', (resourceName) => {
    if (resourceName && resourceName !== RESOURCE_NAME) return;
    clearTimers();
    releaseControls();
    if (loadingView >= 0) {
        try {
            if (viewFocused && typeof Web.focusView === 'function') {
                Web.focusView(loadingView, false);
            }
        } catch (_) {}
        try { Web.hideView(loadingView); } catch (_) {}
        try { Web.destroyView(loadingView); } catch (_) {}
        loadingView = -1;
    }
    viewReady = false;
    viewVisible = false;
    viewFocused = false;
});

if (currentConfig.enabled !== false) {
    shownAt = Date.now();
    ensureLoadingView();
}
