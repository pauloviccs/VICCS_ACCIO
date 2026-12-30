'use strict';

const stageEl = document.getElementById('restart-stage');
const ringFillEl = document.getElementById('restart-ring-fill');
const secondsEl = document.getElementById('restart-seconds');
const eyebrowEl = document.getElementById('restart-eyebrow');
const titleEl = document.getElementById('restart-title');
const subtitleEl = document.getElementById('restart-subtitle');
const barFillEl = document.getElementById('restart-bar-fill');
const dividerEl = document.getElementById('restart-divider');

const RING_CIRCUMFERENCE = 2 * Math.PI * 54;
let lastDisplayedSecond = null;

if (dividerEl && window.ViccsOrnaments?.createDivider) {
    dividerEl.replaceWith(window.ViccsOrnaments.createDivider('restart-divider'));
}

function send(eventName, payload = {}) {
    try {
        if (typeof callEvent === 'function') {
            callEvent(eventName, JSON.stringify(payload));
        }
    } catch (_) {}
}

/**
 * Formata segundos em mm:ss quando >= 60s ou apenas inteiro < 60s.
 */
function formatCountdown(seconds) {
    const s = Math.max(0, Math.ceil(Number(seconds) || 0));
    if (s >= 60) {
        const mins = Math.floor(s / 60);
        const rem = s % 60;
        return `${mins}:${String(rem).padStart(2, '0')}`;
    }
    return String(s);
}

/**
 * Contrato pronto para SFX Wwise one-shot disparado via ViccsUi.audioCue no servidor/cliente.
 * Cue sugerida: { cue: 'bell' | 'denied' | 'uiConfirm', remainingSeconds }
 */
function emitAudioCueHint(cue, remainingSeconds) {
    if (!cue) return;
    send('audioCue', { cue: String(cue), remainingSeconds: Math.max(0, Math.ceil(Number(remainingSeconds) || 0)) });
}

function renderState(d = {}) {
    if (!stageEl) return;

    if (d.visible === false) {
        lastDisplayedSecond = null;
        stageEl.classList.add('hidden');
        stageEl.classList.remove('is-cancelling', 'is-completing');
        stageEl.setAttribute('aria-hidden', 'true');
        return;
    }

    stageEl.classList.remove('hidden', 'is-cancelling', 'is-completing');
    stageEl.setAttribute('aria-hidden', 'false');

    const status = String(d.status || d.state || 'countdown').toLowerCase();
    if (status === 'cancelling' || status === 'cancelled') {
        stageEl.classList.add('is-cancelling');
    } else if (status === 'completing' || status === 'saving' || status === 'stopping') {
        stageEl.classList.add('is-completing');
    }

    const total = Math.max(1, Number(d.totalSeconds) || 60);
    const remaining = Math.max(0, Number(d.remainingSeconds ?? total));
    const displaySecond = Math.ceil(remaining);
    const ratio = status === 'saving' || status === 'stopping'
        ? 0
        : Math.max(0, Math.min(1, remaining / total));

    if (secondsEl) {
        secondsEl.textContent = status === 'saving' || status === 'stopping'
            ? '✦'
            : formatCountdown(displaySecond);
        if (lastDisplayedSecond !== displaySecond && status === 'countdown') {
            secondsEl.classList.remove('is-ticking');
            void secondsEl.offsetWidth;
            secondsEl.classList.add('is-ticking');
            if (d.audioCue) {
                emitAudioCueHint(d.audioCue, displaySecond);
            }
        }
        lastDisplayedSecond = displaySecond;
    }

    if (ringFillEl) {
        ringFillEl.style.strokeDasharray = String(RING_CIRCUMFERENCE.toFixed(2));
        ringFillEl.style.strokeDashoffset = String((RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2));
    }
    if (barFillEl) {
        barFillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
    }
    if (eyebrowEl && d.eyebrow) eyebrowEl.textContent = String(d.eyebrow);
    if (titleEl && d.title) {
        titleEl.textContent = String(d.title);
    } else if (titleEl) {
        if (status === 'saving' || status === 'stopping') {
            titleEl.textContent = 'Salvando o Mundo Mágico…';
        } else if (status === 'cancelling' || status === 'cancelled') {
            titleEl.textContent = 'Reinício Cancelado';
        } else {
            titleEl.textContent = 'Reinício Iminente do Servidor';
        }
    }
    if (subtitleEl) {
        if (d.subtitle) {
            subtitleEl.textContent = String(d.subtitle);
        } else if (d.reason) {
            subtitleEl.textContent = `Motivo: ${String(d.reason)}. Seus pertences serão salvos antes do reinício.`;
        }
    }
}

window.addEventListener('viccs:ui:restart:state', (ev) => renderState(ev.detail || {}));

send('ready');
