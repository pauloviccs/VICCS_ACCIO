'use strict';

const stageEl = document.getElementById('downed-stage');
const ringFillEl = document.getElementById('downed-ring-fill');
const secondsEl = document.getElementById('downed-seconds');
const dividerEl = document.getElementById('downed-divider');
const destWrapEl = document.getElementById('downed-destinations');
const btnHospitalEl = document.getElementById('btn-dest-hospital');
const btnHogsmeadeEl = document.getElementById('btn-dest-hogsmeade');
const actionsDefaultEl = document.getElementById('downed-actions-default');
const btnGiveUpEl = document.getElementById('btn-giveup');
const confirmBoxEl = document.getElementById('downed-confirm');
const confirmTextEl = document.getElementById('downed-confirm-text');
const btnConfirmCancelEl = document.getElementById('btn-confirm-cancel');
const btnConfirmGiveUpEl = document.getElementById('btn-confirm-giveup');

const RING_CIRCUMFERENCE = 2 * Math.PI * 58;

let currentState = {
    visible: false,
    expiresAt: 0,
    totalSeconds: 90,
    canUseHospital: false,
    giveUpLoseAll: true,
    selectedDestination: 'hogsmeade-central',
};
let tickInterval = null;

if (dividerEl && window.ViccsOrnaments?.createDivider) {
    dividerEl.replaceWith(window.ViccsOrnaments.createDivider('downed-divider'));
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

function syncDestinationButtons() {
    const eligible = currentState.canUseHospital === true;
    if (btnHospitalEl) {
        btnHospitalEl.classList.toggle('hidden', !eligible);
    }
    if (destWrapEl) {
        destWrapEl.classList.toggle('single-col', !eligible);
    }
    if (!eligible) {
        currentState.selectedDestination = 'hogsmeade-central';
    }
    const sel = currentState.selectedDestination;
    if (btnHospitalEl) {
        const active = eligible && sel === 'hogwarts-hospital';
        btnHospitalEl.classList.toggle('is-selected', active);
        btnHospitalEl.setAttribute('aria-checked', String(active));
    }
    if (btnHogsmeadeEl) {
        const active = sel === 'hogsmeade-central';
        btnHogsmeadeEl.classList.toggle('is-selected', active);
        btnHogsmeadeEl.setAttribute('aria-checked', String(active));
    }
    if (confirmTextEl) {
        const destLabel = sel === 'hogwarts-hospital'
            ? 'Enfermaria de Hogwarts'
            : 'Praça Central de Hogsmeade';
        confirmTextEl.innerHTML = currentState.giveUpLoseAll
            ? `Ao desistir, você <strong>perderá todos os seus itens</strong> e despertará em <strong>${destLabel}</strong>.`
            : `Ao desistir, você despertará em <strong>${destLabel}</strong>.`;
    }
}

function updateCountdownVisual() {
    if (!stageEl || !currentState.visible) return;
    const total = Math.max(1, Number(currentState.totalSeconds) || 90);
    const remainingMs = currentState.expiresAt
        ? Math.max(0, currentState.expiresAt - Date.now())
        : Math.max(0, Number(currentState.remainingMs ?? total * 1000));
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const ratio = Math.max(0, Math.min(1, remainingMs / (total * 1000)));

    if (secondsEl) {
        secondsEl.textContent = String(remainingSeconds);
    }
    if (ringFillEl) {
        ringFillEl.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2);
        ringFillEl.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);
    }
    stageEl.classList.toggle('is-urgent', remainingSeconds <= 15);
}

function startTick() {
    if (tickInterval) return;
    tickInterval = setInterval(updateCountdownVisual, 250);
}

function stopTick() {
    if (tickInterval) {
        clearInterval(tickInterval);
        tickInterval = null;
    }
}

function setConfirmOpen(open) {
    if (actionsDefaultEl) actionsDefaultEl.classList.toggle('hidden', open);
    if (confirmBoxEl) confirmBoxEl.classList.toggle('hidden', !open);
}

function renderState(d = {}) {
    if (!stageEl) return;
    if (d.house) applyTheme(d.house);

    if (d.visible === false) {
        currentState.visible = false;
        stopTick();
        setConfirmOpen(false);
        stageEl.classList.add('hidden');
        stageEl.classList.remove('is-urgent');
        stageEl.setAttribute('aria-hidden', 'true');
        return;
    }

    currentState.visible = true;
    currentState.totalSeconds = Math.max(1, Number(d.totalSeconds) || 90);
    currentState.expiresAt = Number(d.expiresAt) || (Date.now() + (Number(d.remainingSeconds ?? 90) * 1000));
    currentState.remainingMs = Math.max(0, currentState.expiresAt - Date.now());
    currentState.canUseHospital = d.canUseHospital === true;
    currentState.giveUpLoseAll = d.giveUpLoseAll !== false;
    if (d.selectedDestination) {
        currentState.selectedDestination = d.selectedDestination;
    } else {
        currentState.selectedDestination = currentState.canUseHospital ? 'hogwarts-hospital' : 'hogsmeade-central';
    }

    stageEl.classList.remove('hidden');
    stageEl.setAttribute('aria-hidden', 'false');
    syncDestinationButtons();
    updateCountdownVisual();
    startTick();
}

function selectDestination(dest) {
    if (dest === 'hogwarts-hospital' && !currentState.canUseHospital) return;
    currentState.selectedDestination = dest;
    syncDestinationButtons();
    send('downed:selectDestination', { destination: dest });
}

btnHospitalEl?.addEventListener('click', () => selectDestination('hogwarts-hospital'));
btnHogsmeadeEl?.addEventListener('click', () => selectDestination('hogsmeade-central'));

btnGiveUpEl?.addEventListener('click', () => setConfirmOpen(true));
btnConfirmCancelEl?.addEventListener('click', () => setConfirmOpen(false));
btnConfirmGiveUpEl?.addEventListener('click', () => {
    setConfirmOpen(false);
    send('downed:giveUp', { destination: currentState.selectedDestination });
});

window.addEventListener('viccs:ui:downed:state', (ev) => renderState(ev.detail || {}));
window.addEventListener('viccs:ui:theme', (ev) => applyTheme(ev.detail?.house));

send('ready');
