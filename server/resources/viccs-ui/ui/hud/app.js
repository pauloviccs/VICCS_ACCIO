'use strict';

const rootEl = document.getElementById('hud-root');
const crestEl = document.getElementById('hud-crest');
const nameEl = document.getElementById('hud-name');
const houseYearEl = document.getElementById('hud-house-year');
const healthTrackEl = document.getElementById('hud-health-track');
const healthFillEl = document.getElementById('hud-health-fill');
const wandStateEl = document.getElementById('hud-wand-state');
const galleonsEl = document.getElementById('hud-galleons');

function send(event, payload = {}) {
    try {
        if (typeof callEvent === 'function') callEvent(event, JSON.stringify(payload));
    } catch (_) {}
}

function applyTheme(house) {
    if (window.ViccsOrnaments?.houseEmblemUrl) {
        crestEl.src = window.ViccsOrnaments.houseEmblemUrl(house);
    } else if (house) {
        const clean = String(house).toLowerCase();
        document.documentElement.setAttribute('data-house-theme', clean);
        crestEl.src = `fw://resources/viccs-ui/ui/assets/emblemas/${clean}.png`;
    }
}

function renderHud(data = {}) {
    if (data.visible === false) {
        rootEl.classList.add('hidden');
        return;
    }

    if (data.house) applyTheme(data.house);
    nameEl.textContent = data.name || 'Bruxo';
    houseYearEl.textContent = [data.houseLabel, data.yearLabel].filter(Boolean).join(' • ') || 'Hogwarts';

    const hp = Number(data.health);
    const maxHp = Number(data.maxHealth);
    if (Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp > 0) {
        const pct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
        healthFillEl.style.width = `${pct}%`;
        healthTrackEl.classList.remove('hidden');
    } else {
        healthTrackEl.classList.add('hidden');
    }

    wandStateEl.textContent = data.wandEquipped ? 'Varinha em Mãos' : 'Varinha Guardada';
    if (data.galleons !== null && data.galleons !== undefined && data.galleons !== '') {
        galleonsEl.textContent = `${data.galleons} Galeões`;
        galleonsEl.style.display = '';
    } else {
        galleonsEl.style.display = 'none';
    }

    rootEl.classList.remove('hidden');
}

window.addEventListener('viccs:ui:hud:update', (ev) => renderHud(ev.detail || {}));
window.addEventListener('viccs:ui:hud:hide', () => rootEl.classList.add('hidden'));
window.addEventListener('viccs:ui:theme', (ev) => applyTheme(ev.detail?.house));

send('ready');

