'use strict';

const stageEl = document.getElementById('logout-stage');
const ringFillEl = document.getElementById('logout-ring-fill');
const secondsEl = document.getElementById('logout-seconds');
const titleEl = document.getElementById('logout-title');
const subtitleEl = document.getElementById('logout-subtitle');
const barFillEl = document.getElementById('logout-bar-fill');
const dividerEl = document.getElementById('logout-divider');

const RING_CIRCUMFERENCE = 2 * Math.PI * 49;
let lastDisplayedSecond = null;

if (dividerEl && window.ViccsOrnaments?.createDivider) {
    dividerEl.replaceWith(window.ViccsOrnaments.createDivider('logout-divider'));
}

function send(eventName, payload = {}) {
    try {
        if (typeof callEvent === 'function') {
            callEvent(eventName, JSON.stringify(payload));
        }
    } catch (_) {}
}

function applyTheme(house) {
    const h = String(house || 'gryffindor').trim().toLowerCase();
    document.documentElement.setAttribute('data-house-theme', h);
    if (window.ViccsOrnaments?.applyHouseTheme) {
        window.ViccsOrnaments.applyHouseTheme(h);
    }
}

function renderState(d = {}) {
    if (!stageEl) return;
    if (d.house) applyTheme(d.house);

    if (d.visible === false) {
        lastDisplayedSecond = null;
        stageEl.classList.add('hidden');
        stageEl.setAttribute('aria-hidden', 'true');
        return;
    }

    stageEl.classList.remove('hidden', 'is-cancelling', 'is-completing');
    stageEl.setAttribute('aria-hidden', 'false');
    if (d.status === 'cancelling') stageEl.classList.add('is-cancelling');
    if (d.status === 'completing') stageEl.classList.add('is-completing');

    const total = Math.max(1, Number(d.totalSeconds) || 10);
    const remaining = Math.max(0, Number(d.remainingSeconds ?? total));
    const displaySecond = Math.ceil(remaining);
    const ratio = Math.max(0, Math.min(1, remaining / total));

    if (secondsEl) {
        secondsEl.textContent = String(displaySecond);
        if (lastDisplayedSecond !== displaySecond && d.status !== 'cancelling') {
            secondsEl.classList.remove('is-ticking');
            void secondsEl.offsetWidth;
            secondsEl.classList.add('is-ticking');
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
    if (titleEl && d.title) titleEl.textContent = String(d.title);
    if (subtitleEl && d.subtitle) subtitleEl.textContent = String(d.subtitle);
}

window.addEventListener('viccs:ui:logout:state', (ev) => renderState(ev.detail || {}));
window.addEventListener('viccs:ui:theme', (ev) => applyTheme(ev.detail?.house));

send('ready');
