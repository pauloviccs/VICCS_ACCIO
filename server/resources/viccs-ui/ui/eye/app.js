'use strict';

const hud = document.getElementById('eye-hud');
const nearbyLayer = document.getElementById('eye-nearby');
const reticle = document.getElementById('reticle');
const callout = document.getElementById('eye-callout');
const targetBox = document.getElementById('callout-target');
const targetName = document.getElementById('target-name');
const targetKeycap = document.getElementById('target-keycap');
const targetDistance = document.getElementById('target-distance');
const targetReason = document.getElementById('target-reason');
const feedbackEl = document.getElementById('eye-feedback');

let feedbackTimer = null;

function notifyClient(name, payload = {}) {
    try {
        if (typeof callEvent === 'function') {
            callEvent(name, JSON.stringify(payload));
        }
    } catch (_) {}
}

function applyHouseTheme(house) {
    if (!house) return;
    document.documentElement.setAttribute('data-house-theme', String(house).toLowerCase());
}

function renderNearbyPoints(points) {
    if (!nearbyLayer) return;
    nearbyLayer.textContent = '';
    if (!Array.isArray(points) || !points.length) return;

    for (const point of points) {
        if (!point || !Number.isFinite(Number(point.xPct)) || !Number.isFinite(Number(point.yPct))) continue;
        const state = ['available', 'unavailable', 'blocked'].includes(point.state) ? point.state : 'unavailable';
        const glint = document.createElement('div');
        glint.className = `nearby-glint is-${state}`;
        glint.style.left = `${Math.max(8, Math.min(92, Number(point.xPct)))}%`;
        glint.style.top = `${Math.max(8, Math.min(92, Number(point.yPct)))}%`;

        const dot = document.createElement('span');
        dot.className = 'nearby-glint-dot';

        const lbl = document.createElement('span');
        lbl.className = 'nearby-glint-label';
        lbl.textContent = point.distanceLabel ? `${point.label} · ${point.distanceLabel}` : (point.label || 'Ponto');

        glint.append(dot, lbl);
        nearbyLayer.appendChild(glint);
    }
}

function renderTarget(target, nearbyPoints = []) {
    reticle.classList.remove('is-idle', 'is-available', 'is-unavailable', 'is-blocked');
    callout.classList.remove('is-idle', 'is-available', 'is-unavailable', 'is-blocked');
    renderNearbyPoints(nearbyPoints);

    if (!target || typeof target !== 'object') {
        reticle.classList.add('is-idle');
        callout.classList.add('is-idle', 'hidden');
        targetBox.classList.add('hidden');
        return;
    }

    const state = ['available', 'unavailable', 'blocked'].includes(target.state)
        ? target.state
        : 'unavailable';

    reticle.classList.add(`is-${state}`);
    callout.classList.remove('hidden');
    callout.classList.add(`is-${state}`);
    targetBox.classList.remove('hidden');

    targetName.textContent = target.label || 'Alvo';
    targetKeycap.textContent = target.controlHint || 'F';
    targetKeycap.classList.toggle('is-disabled', state !== 'available');
    targetDistance.textContent = target.distanceLabel || '';

    if (target.reason && state !== 'available') {
        targetReason.textContent = target.reason;
        targetReason.classList.remove('hidden');
    } else {
        targetReason.textContent = '';
        targetReason.classList.add('hidden');
    }
}

function showFeedback(data = {}) {
    if (feedbackTimer) {
        clearTimeout(feedbackTimer);
        feedbackTimer = null;
    }
    if (!data?.reason && !data?.message) {
        feedbackEl.classList.add('hidden');
        return;
    }
    feedbackEl.textContent = data.reason || data.message;
    feedbackEl.classList.remove('hidden');
    feedbackTimer = setTimeout(() => {
        feedbackEl.classList.add('hidden');
    }, 2400);
}

function openHud(data = {}) {
    if (data?.house) applyHouseTheme(data.house);
    hud.classList.remove('hidden');
    renderTarget(data?.target || null, data?.nearbyPoints || []);
}

function closeHud() {
    hud.classList.add('hidden');
    renderTarget(null, []);
    showFeedback({});
}

window.addEventListener('viccs:ui:eye:open', (ev) => openHud(ev.detail || {}));
window.addEventListener('viccs:ui:eye:update', (ev) => {
    const data = ev.detail || {};
    if (data.house) applyHouseTheme(data.house);
    renderTarget(data.target || null, data.nearbyPoints || []);
});
window.addEventListener('viccs:ui:eye:feedback', (ev) => showFeedback(ev.detail || {}));
window.addEventListener('viccs:ui:eye:close', () => closeHud());
window.addEventListener('viccs:ui:theme', (ev) => applyHouseTheme(ev.detail?.house));

notifyClient('ready');
