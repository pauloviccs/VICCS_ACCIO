'use strict';

const overlay = document.getElementById('overlay');
const panel = document.getElementById('sheet-panel');
const emblem = document.getElementById('house-emblem');
const dividerSlot = document.getElementById('divider-slot');
const tabButtons = document.querySelectorAll('.tab-btn');
const modeButtons = document.querySelectorAll('.mode-pill');
const wandVisual = document.getElementById('wand-visual');
const wandStage = document.getElementById('wand-stage');
const avatarHost = document.getElementById('sheet-avatar-host');
const wandStylesBox = document.getElementById('wand-styles-box');
const wandStylesLockedNote = document.getElementById('wand-styles-locked-note');
const wandStyleSearch = document.getElementById('wand-style-search');
const wandStyleList = document.getElementById('wand-style-list');
const wandStyleActive = document.getElementById('wand-style-active');
const heightPresetButtons = document.getElementById('height-preset-buttons');
const heightStatusNote = document.getElementById('height-status-note');

let isOpen = false;
let currentVm = null;
let wandMode = 'macro';
let avatarController = null;
let nativeWandState = { style: '', styles: [], query: '', locked: false };

window.ViccsOrnaments?.injectFrameCorners?.(panel);
if (dividerSlot && window.ViccsOrnaments?.createDivider) {
    dividerSlot.appendChild(window.ViccsOrnaments.createDivider('sheet-divider'));
}

function send(eventName, payload = {}) {
    try {
        if (typeof callEvent === 'function') callEvent(eventName, JSON.stringify(payload));
    } catch (_) {}
}

function getAvatar() {
    if (!avatarController && window.ViccsAvatarHole?.attach && avatarHost) {
        avatarController = window.ViccsAvatarHole.attach(avatarHost, {
            owner: 'characters-sheet',
            framing: 'body',
            yaw: -14,
            surround: '#0A0808',
            allowStageOverflow: true,
            holeInset: { top: 36, right: 18, bottom: 46, left: 18 },
            settleMs: 120,
            hintText: 'Arraste ou A / D para girar',
        });
    }
    return avatarController;
}

function setActiveTab(tab) {
    const target = tab === 'wand' ? 'wand' : 'sheet';
    document.getElementById('tab-sheet').classList.toggle('hidden', target !== 'sheet');
    document.getElementById('tab-wand').classList.toggle('hidden', target !== 'wand');
    tabButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === target));
    if (target === 'wand') send('wand:query');
}

function updateWandImage() {
    if (!currentVm?.wand) return;
    wandVisual.src = wandMode === 'sketch' ? currentVm.wand.sketchUrl : currentVm.wand.cutoutUrl;
    modeButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === wandMode));
}

function isWandAppearanceLocked() {
    return Boolean(currentVm?.ingameWand?.ollivandersCompletedAt || nativeWandState.locked);
}

function renderWandStyles() {
    if (!wandStylesBox || !wandStyleList) return;
    if (isWandAppearanceLocked()) {
        wandStylesBox.classList.add('hidden');
        wandStyleList.replaceChildren();
        wandStylesLockedNote?.classList?.remove('hidden');
        return;
    }
    wandStylesLockedNote?.classList?.add('hidden');
    const all = Array.isArray(nativeWandState.styles) ? nativeWandState.styles : [];
    if (!all.length) {
        wandStylesBox.classList.add('hidden');
        return;
    }
    wandStylesBox.classList.remove('hidden');
    if (wandStyleActive) wandStyleActive.textContent = nativeWandState.style || 'Padrão';

    const q = String(nativeWandState.query || '').trim().toLowerCase();
    const filtered = q ? all.filter((s) => String(s).toLowerCase().includes(q)) : all;
    const nodes = filtered.slice(0, 48).map((styleId) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `wand-style-btn ${styleId === nativeWandState.style ? 'is-active' : ''}`.trim();
        btn.textContent = styleId;
        btn.addEventListener('click', () => {
            if (isWandAppearanceLocked()) return;
            send('wand:setStyle', { style: styleId });
        });
        return btn;
    });
    wandStyleList.replaceChildren(...nodes);
}

function renderHeightControls(vm) {
    const valEl = document.getElementById('val-height');
    const activePreset = String(vm?.heightPreset || 'adulto').toLowerCase();
    const activeScale = Number.isFinite(Number(vm?.heightScale)) ? Number(vm.heightScale) : 1.0;
    const activeLabel = vm?.heightLabel || (activePreset === 'aluno' ? 'Aluno' : 'Adulto');
    if (valEl) valEl.textContent = `${activeLabel} (${activeScale.toFixed(2)}x)`;
    if (!heightPresetButtons) return;
    const presets = Array.isArray(vm?.heightPresets) && vm.heightPresets.length
        ? vm.heightPresets
        : [
            { id: 'aluno', label: 'Aluno', scale: 0.85 },
            { id: 'adulto', label: 'Adulto', scale: 1.0 },
        ];
    const buttons = presets.map((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mode-pill height-pill ${p.id === activePreset ? 'active' : ''}`.trim();
        btn.dataset.preset = p.id;
        btn.textContent = `${p.label} (${Number(p.scale || 1).toFixed(2)}x)`;
        btn.addEventListener('click', () => {
            send('height:set', { preset: p.id });
        });
        return btn;
    });
    heightPresetButtons.replaceChildren(...buttons);
}

function renderSheet(vm) {
    currentVm = vm || {};
    if (vm.house) {
        window.ViccsOrnaments?.applyHouseTheme?.(vm.house);
        if (emblem) {
            const h = String(vm.house).trim().toLowerCase();
            emblem.src = window.ViccsOrnaments?.houseEmblemUrl
                ? window.ViccsOrnaments.houseEmblemUrl(vm.house)
                : (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(h)
                    ? `fw://resources/viccs-ui/ui/assets/emblemas/${h}.png`
                    : 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png');
            emblem.classList.remove('hidden');
        }
    } else {
        window.ViccsOrnaments?.applyHouseTheme?.('gryffindor');
        if (emblem) {
            emblem.src = 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png';
            emblem.classList.remove('hidden');
        }
    }

    document.getElementById('char-name').textContent = vm.characterName || 'Bruxo';
    document.getElementById('char-subtitle').textContent = `${vm.houseLabel || ''} · ${vm.academicYear || 1}º Ano`;
    document.getElementById('val-house').textContent = vm.houseLabel || '-';
    document.getElementById('val-year').textContent = `${vm.academicYear || 1}º Ano`;
    document.getElementById('val-dormitory').textContent = vm.dormitoryLabel || '-';
    document.getElementById('val-blood').textContent = vm.bloodStatusLabel || '-';
    document.getElementById('val-birth').textContent = vm.birthPlace || '-';
    document.getElementById('val-patronus').textContent = vm.patronus || 'Não manifestado';
    document.getElementById('val-id').textContent = `#${String(vm.characterId || 0).padStart(4, '0')}`;
    document.getElementById('val-backstory').textContent = vm.fullBackstory || vm.backstoryExcerpt || '-';
    heightStatusNote?.classList?.add('hidden');
    if (heightStatusNote) heightStatusNote.textContent = '';
    renderHeightControls(vm);

    const wand = vm.wand || {};
    const ingame = vm.ingameWand || {};
    document.getElementById('wand-wood').textContent = wand.wood || '-';
    document.getElementById('wand-core').textContent = wand.core || '-';
    document.getElementById('wand-length').textContent = wand.length || '-';
    document.getElementById('wand-flex').textContent = wand.flexibility || '-';
    document.getElementById('wand-family').textContent = `${wand.handleFamily || ''} (${wand.colorName || ''})`;
    document.getElementById('wand-handle-title').textContent = wand.handleName || '';
    const ingameEl = document.getElementById('wand-ingame-model');
    if (ingameEl) {
        const stylePart = ingame.styleId || nativeWandState.style || 'Estilo Padrão';
        const attrPart = ingame.ollivandersCompletedAt
            ? `${ingame.wood || wand.wood || ''} · ${ingame.core || wand.core || ''}`
            : 'Aguardando Olivaras';
        ingameEl.textContent = `${stylePart} (${attrPart})`;
    }

    setActiveTab(vm.initialTab || 'sheet');
    updateWandImage();
    renderWandStyles();
}

function openSheet(vm) {
    renderSheet(vm || {});
    isOpen = true;
    panel.style.animation = 'magicPanelIn 0.32s var(--ease-sheet) forwards';
    overlay.classList.remove('hidden');
    getAvatar()?.open({
        house: vm?.house || 'gryffindor',
        framing: 'body',
        settleMs: 120,
        subText: 'Identidade viva do bruxo',
    });
}

function closeSheet(notifyClient = true) {
    if (!isOpen) return;
    isOpen = false;
    avatarController?.hide?.();
    panel.style.animation = 'magicPanelOut 0.2s var(--ease-arcane) forwards';
    setTimeout(() => {
        overlay.classList.add('hidden');
        panel.style.animation = '';
        if (notifyClient) send('close');
    }, 200);
}

wandStage?.addEventListener('mousemove', (ev) => {
    if (!wandVisual || typeof wandStage.getBoundingClientRect !== 'function') return;
    const rect = wandStage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((ev.clientY - rect.top) / rect.height - 0.5) * 2;
    wandVisual.style.transform = `perspective(600px) rotateY(${(nx * 10).toFixed(1)}deg) rotateX(${(-ny * 8).toFixed(1)}deg) scale(1.04)`;
});
wandStage?.addEventListener('mouseleave', () => {
    if (wandVisual?.style) wandVisual.style.transform = '';
});

wandStyleSearch?.addEventListener('input', (ev) => {
    nativeWandState.query = ev.target.value;
    renderWandStyles();
});

tabButtons.forEach((btn) => btn.addEventListener('click', () => setActiveTab(btn.dataset.tab)));
modeButtons.forEach((btn) => btn.addEventListener('click', () => {
    wandMode = btn.dataset.mode === 'sketch' ? 'sketch' : 'macro';
    updateWandImage();
}));

document.getElementById('btn-x')?.addEventListener('click', () => closeSheet(true));
window.addEventListener('viccs:characters:sheet:open', (event) => openSheet(event.detail));
window.addEventListener('viccs:characters:sheet:close', () => closeSheet(false));
window.addEventListener('viccs:characters:wandStyles', (event) => {
    const d = event.detail || {};
    nativeWandState.style = d.style || '';
    nativeWandState.locked = Boolean(d.locked);
    nativeWandState.styles = nativeWandState.locked ? [] : (Array.isArray(d.styles) ? d.styles : []);
    renderWandStyles();
});
window.addEventListener('viccs:characters:wandApplied', (event) => {
    const res = event.detail || {};
    if (res.ok && res.style) {
        nativeWandState.style = res.style;
        const ingameEl = document.getElementById('wand-ingame-model');
        if (ingameEl && currentVm?.ingameWand) {
            currentVm.ingameWand.styleId = res.style;
            const attrPart = currentVm.ingameWand.ollivandersCompletedAt
                ? `${currentVm.ingameWand.wood || currentVm.wand?.wood || ''} · ${currentVm.ingameWand.core || currentVm.wand?.core || ''}`
                : 'Personalizada';
            ingameEl.textContent = `${res.style} (${attrPart})`;
        }
        renderWandStyles();
    }
});
window.addEventListener('viccs:characters:heightResult', (event) => {
    const res = event.detail || {};
    if (!res.ok) return;
    if (currentVm) {
        currentVm.heightPreset = res.preset;
        currentVm.heightLabel = res.label;
        currentVm.heightScale = res.scale;
    }
    renderHeightControls(currentVm || { heightPreset: res.preset, heightLabel: res.label, heightScale: res.scale });
    if (heightStatusNote) {
        heightStatusNote.classList.remove('hidden');
        if (res.applied) {
            heightStatusNote.textContent = `Porte atualizado para ${res.label} (${Number(res.scale).toFixed(2)}x).`;
        } else if (res.applyReason === 'native_setScale_unavailable') {
            heightStatusNote.textContent = 'Salvo no perfil. Aplicação visual aguarda player.setScale nativo no host.';
        } else if (res.applyReason === 'setScale_error') {
            heightStatusNote.textContent = 'Salvo no perfil, mas o host falhou ao aplicar player.setScale agora.';
        } else {
            heightStatusNote.textContent = 'Porte salvo no perfil.';
        }
    }
});
window.addEventListener('keydown', (event) => {
    if (!isOpen) return;
    if (event.key === 'F10') {
        event.preventDefault();
        send('nativeSettings');
        return;
    }
    if (event.key === 'Escape') {
        event.preventDefault();
        closeSheet(true);
        return;
    }
    const tag = String(event.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    const k = String(event.key || '').toLowerCase();
    if (k === 'a' || k === 'd') {
        event.preventDefault();
        avatarController?.rotateBy?.(k === 'a' ? -24 : 24);
    }
});

send('ready');
