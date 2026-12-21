'use strict';

const overlay = document.getElementById('overlay');
const panel = document.getElementById('height-panel');
const dividerSlot = document.getElementById('divider-slot');
const presetGrid = document.getElementById('preset-grid');
const hostWarning = document.getElementById('host-warning');
const resultNote = document.getElementById('result-note');
const subtitleEl = document.getElementById('height-subtitle');
const detailPreset = document.getElementById('detail-preset');
const detailScale = document.getElementById('detail-scale');
const detailRange = document.getElementById('detail-range');
const detailHost = document.getElementById('detail-host');
const btnConfirm = document.getElementById('btn-confirm');
const btnSkip = document.getElementById('btn-skip');
const btnClose = document.getElementById('btn-close');

const DEFAULT_PRESETS = [
    { id: 'aluno', label: 'Aluno', scale: 0.85 },
    { id: 'adulto', label: 'Adulto', scale: 1.0 },
];

let isOpen = false;
let saving = false;
let selectedPreset = 'adulto';
let presets = DEFAULT_PRESETS.slice();
let hostSupportsSetScale = false;
let minScale = 0.7;
let maxScale = 1.25;
let closeTimer = null;

window.ViccsOrnaments?.injectFrameCorners?.(panel);
if (dividerSlot && window.ViccsOrnaments?.createDivider) {
    dividerSlot.appendChild(window.ViccsOrnaments.createDivider('height-divider'));
}

function send(eventName, payload = {}) {
    try {
        if (typeof callEvent === 'function') callEvent(eventName, JSON.stringify(payload));
    } catch (_) {}
}

function clearCloseTimer() {
    if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
    }
}

function createSilhouetteSvg(scaleRatio) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 64 116');
    svg.setAttribute('width', '64');
    svg.setAttribute('height', '116');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('silhouette-svg');
    const clampedRatio = Math.max(0.55, Math.min(1.05, Number(scaleRatio) || 1));
    svg.style.transform = `scale(${clampedRatio.toFixed(2)})`;

    const head = document.createElementNS(svgNS, 'circle');
    head.setAttribute('cx', '32');
    head.setAttribute('cy', '16');
    head.setAttribute('r', '10');
    head.setAttribute('fill', 'currentColor');

    const torso = document.createElementNS(svgNS, 'path');
    torso.setAttribute('d', 'M18 33 C18 28 24 27 32 27 C40 27 46 28 46 33 L49 72 L43 72 L40 48 L38 112 L33 112 L32 76 L31 112 L26 112 L24 48 L21 72 L15 72 Z');
    torso.setAttribute('fill', 'currentColor');

    svg.appendChild(head);
    svg.appendChild(torso);
    return svg;
}

function getSelectedEntry() {
    return presets.find((p) => p.id === selectedPreset) || presets[0] || DEFAULT_PRESETS[1];
}

function updateDetails() {
    const active = getSelectedEntry();
    if (detailPreset) detailPreset.textContent = active.label;
    if (detailScale) detailScale.textContent = `${Number(active.scale).toFixed(2)}x`;
    if (detailRange) detailRange.textContent = `${Number(minScale).toFixed(2)}x – ${Number(maxScale).toFixed(2)}x`;
    if (detailHost) {
        detailHost.textContent = hostSupportsSetScale
            ? 'player.setScale disponível no servidor'
            : 'Indisponível (apenas salvo em DB v8)';
    }
    if (hostWarning) {
        hostWarning.classList.toggle('hidden', hostSupportsSetScale);
    }
}

function renderPresets() {
    if (!presetGrid) return;
    const maxPresetScale = Math.max(1.0, ...presets.map((p) => Number(p.scale) || 1.0));
    const cards = presets.map((p) => {
        const ratio = (Number(p.scale) || 1.0) / maxPresetScale;
        const pctFromBottom = Math.round(Math.max(25, Math.min(96, ratio * 88)));
        const isSelected = p.id === selectedPreset;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.role = 'radio';
        btn.setAttribute('aria-checked', String(isSelected));
        btn.dataset.preset = p.id;
        btn.className = `preset-card ${isSelected ? 'is-selected' : ''}`.trim();

        const check = document.createElement('span');
        check.className = 'preset-check';
        check.textContent = 'Selecionado';

        const stage = document.createElement('div');
        stage.className = 'silhouette-stage';

        const ruler = document.createElement('div');
        ruler.className = 'ruler-mark';
        ruler.style.bottom = `${pctFromBottom}%`;
        const rLabel = document.createElement('span');
        rLabel.className = 'ruler-label';
        rLabel.textContent = `${Number(p.scale).toFixed(2)}x`;
        ruler.appendChild(rLabel);

        stage.appendChild(ruler);
        stage.appendChild(createSilhouetteSvg(ratio));

        const meta = document.createElement('div');
        meta.className = 'preset-meta';
        const label = document.createElement('strong');
        label.className = 'preset-label';
        label.textContent = p.label;
        const scale = document.createElement('span');
        scale.className = 'preset-scale';
        scale.textContent = `${Number(p.scale).toFixed(2)}x · ${p.id === 'aluno' ? 'Silhueta menor' : 'Silhueta padrão'}`;
        meta.appendChild(label);
        meta.appendChild(scale);

        btn.appendChild(check);
        btn.appendChild(stage);
        btn.appendChild(meta);
        btn.addEventListener('click', () => {
            if (saving) return;
            selectedPreset = p.id;
            renderPresets();
            updateDetails();
        });
        return btn;
    });
    presetGrid.replaceChildren(...cards);
}

function setSaving(next) {
    saving = Boolean(next);
    if (btnConfirm) {
        btnConfirm.disabled = saving;
        btnConfirm.textContent = saving ? 'Salvando...' : 'Confirmar Porte & Continuar';
    }
    if (btnSkip) btnSkip.disabled = saving;
}

function openPicker(payload = {}) {
    clearCloseTimer();
    isOpen = true;
    setSaving(false);
    presets = Array.isArray(payload.presets) && payload.presets.length
        ? payload.presets.map((p) => ({
            id: String(p.id || '').trim().toLowerCase(),
            label: String(p.label || p.id || '').trim(),
            scale: Number(p.scale) || 1.0,
        })).filter((p) => p.id)
        : DEFAULT_PRESETS.slice();
    if (!presets.length) presets = DEFAULT_PRESETS.slice();

    selectedPreset = String(payload.preset || payload.defaultPreset || 'adulto').trim().toLowerCase();
    if (!presets.some((p) => p.id === selectedPreset)) {
        selectedPreset = presets[0].id;
    }
    hostSupportsSetScale = Boolean(payload.hostSupportsSetScale);
    minScale = Number.isFinite(Number(payload.minScale)) ? Number(payload.minScale) : 0.7;
    maxScale = Number.isFinite(Number(payload.maxScale)) ? Number(payload.maxScale) : 1.25;

    if (subtitleEl) {
        const who = payload.characterName ? ` para ${payload.characterName}` : '';
        subtitleEl.textContent = `Escolha a silhueta${who}. Você poderá ajustar mais tarde na Ficha (/ficha).`;
    }
    if (resultNote) {
        resultNote.classList.add('hidden');
        resultNote.textContent = '';
    }
    renderPresets();
    updateDetails();
    overlay.classList.remove('hidden');
}

function closePicker(reason = 'dismissed', notify = true) {
    if (!isOpen) return;
    isOpen = false;
    setSaving(false);
    clearCloseTimer();
    overlay.classList.add('hidden');
    if (notify) send('close', { reason });
}

btnConfirm?.addEventListener('click', () => {
    if (!isOpen || saving) return;
    setSaving(true);
    const active = getSelectedEntry();
    send('height:set', { preset: active.id, scale: active.scale });
});

btnSkip?.addEventListener('click', () => closePicker('skipped', true));
btnClose?.addEventListener('click', () => closePicker('dismissed', true));

window.addEventListener('keydown', (event) => {
    if (!isOpen) return;
    if (event.key === 'F10') {
        event.preventDefault();
        closePicker('nativeSettings', true);
        send('nativeSettings');
        return;
    }
    if (event.key === 'Escape') {
        event.preventDefault();
        closePicker('escape', true);
    }
});

window.addEventListener('viccs:characters:height:open', (event) => openPicker(event.detail || {}));
window.addEventListener('viccs:characters:height:close', () => closePicker('serverClose', false));
window.addEventListener('viccs:characters:heightResult', (event) => {
    const res = event.detail || {};
    if (!isOpen) return;
    setSaving(false);
    if (!res.ok) {
        if (resultNote) {
            resultNote.classList.remove('hidden');
            resultNote.textContent = res.message || 'Não foi possível salvar o porte agora.';
        }
        return;
    }
    if (resultNote) {
        resultNote.classList.remove('hidden');
        if (res.applied) {
            resultNote.textContent = `Salvo e aplicado: ${res.label} (${Number(res.scale).toFixed(2)}x).`;
        } else if (res.applyReason === 'native_setScale_unavailable') {
            resultNote.textContent = `Salvo no perfil (${res.label}, ${Number(res.scale).toFixed(2)}x). Aplicação visual aguarda player.setScale nativo no host.`;
        } else if (res.applyReason === 'setScale_error') {
            resultNote.textContent = `Salvo no perfil (${res.label}, ${Number(res.scale).toFixed(2)}x), mas o host recusou aplicar a escala agora.`;
        } else {
            resultNote.textContent = `Salvo no perfil: ${res.label} (${Number(res.scale).toFixed(2)}x).`;
        }
    }
    clearCloseTimer();
    closeTimer = setTimeout(() => {
        closeTimer = null;
        closePicker('confirmed', true);
    }, 900);
});

send('ready');
