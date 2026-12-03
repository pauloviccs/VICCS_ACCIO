'use strict';

const rootEl = document.getElementById('hud-root');
const crestEl = document.getElementById('hud-crest');
const nameEl = document.getElementById('hud-name');
const houseYearEl = document.getElementById('hud-house-year');
const healthFillEl = document.getElementById('hud-health-fill');
const manaFillEl = document.getElementById('hud-mana-fill');
const hungerFillEl = document.getElementById('hud-hunger-fill');
const thirstFillEl = document.getElementById('hud-thirst-fill');
const hungerRowEl = document.getElementById('hud-hunger-row');
const thirstRowEl = document.getElementById('hud-thirst-row');

const wandStateEl = document.getElementById('hud-wand-state');
const wandTextEl = document.getElementById('hud-wand-text');
const galleonsEl = document.getElementById('hud-galleons');
const galleonsTextEl = document.getElementById('hud-galleons-text');
const spellsBarEl = document.getElementById('hud-spells-bar');

const compassWrapEl = document.getElementById('hud-compass-wrap');
const bottomLeftEl = document.getElementById('hud-bottom-left');
const bottomRightEl = document.getElementById('hud-bottom-right');
const editorBarEl = document.getElementById('hud-editor-bar');
const editorSlotEl = document.getElementById('hud-ed-slot');
const editorNameEl = document.getElementById('hud-ed-name');
const editorSaveBtn = document.getElementById('hud-ed-save');
const editorLoadBtn = document.getElementById('hud-ed-load');
const editorResetBtn = document.getElementById('hud-ed-reset');
const editorCloseBtn = document.getElementById('hud-ed-close');

const compassRibbonEl = document.getElementById('hud-compass-ribbon');
const compassPinEl = document.getElementById('hud-compass-pin');
const compassHeadingEl = document.getElementById('compass-heading-text');
const compassTargetEl = document.getElementById('hud-compass-target');

const questCardEl = document.getElementById('hud-quest-card');
const questDividerEl = document.getElementById('hud-quest-divider');
const questTitleEl = document.getElementById('hud-quest-title');
const questObjEl = document.getElementById('hud-quest-obj');
const questStepsEl = document.getElementById('hud-quest-steps');
const questActionHintEl = document.getElementById('hud-quest-action-hint');

const minimapImgEl = document.getElementById('hud-minimap-img');
const minimapRadarCanvas = document.getElementById('hud-minimap-radar');
const minimapPlayerEl = document.getElementById('hud-minimap-player');
const minimapTargetEl = document.getElementById('hud-minimap-target');
const minimapRegionEl = document.getElementById('hud-minimap-region');

const PX_PER_15_DEG = 60;
const PX_PER_DEG = PX_PER_15_DEG / 15; // 4px por grau (360° = 1440px)
const RIBBON_CYCLE_PX = 360 * PX_PER_DEG;

let lastValidatedUri = null;
let lastUriWasBrightBlank = false;
let currentLayout = null;
let editorOpen = false;
let editorDraftLayout = {};
let editorSlots = [];
let editorMaxSlots = 5;
let dragState = null;

if (window.ViccsOrnaments) {
    if (questCardEl) window.ViccsOrnaments.injectFrameCorners(questCardEl);
    if (questDividerEl) questDividerEl.replaceWith(window.ViccsOrnaments.createDivider('hud-quest-divider'));
}

function buildCompassRibbon() {
    if (!compassRibbonEl || compassRibbonEl.childElementCount > 0) return;
    const labels = {
        0: 'N', 45: 'NE', 90: 'L', 135: 'SE',
        180: 'S', 225: 'SO', 270: 'O', 315: 'NO',
    };
    // Renderiza 3 ciclos completos (-360..720) para giro contínuo sem salto visual
    for (let cycle = -1; cycle <= 1; cycle++) {
        for (let deg = 0; deg < 360; deg += 15) {
            const tick = document.createElement('div');
            const label = labels[deg] || String(deg);
            const isCardinal = Boolean(labels[deg]);
            tick.className = `compass-tick${isCardinal ? ' cardinal' : ''}`;
            const bar = document.createElement('span');
            bar.className = 'compass-tick-bar';
            const txt = document.createElement('span');
            txt.textContent = label;
            tick.append(bar, txt);
            compassRibbonEl.appendChild(tick);
        }
    }
}

buildCompassRibbon();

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

function cardinalFromYaw(yawDeg) {
    const normalized = ((Number(yawDeg) || 0) % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
    const idx = Math.round(normalized / 45) % 8;
    return `${dirs[idx]} ${Math.round(normalized)}°`;
}

function formatRegionLabel(minimapState, targetAreaId) {
    const region = String(minimapState?.region || '').toLowerCase();
    const area = String(targetAreaId || '').toLowerCase();
    if (area.includes('london') || region === 'dungeon') return 'Londres · Beco Diagonal';
    if (region === 'hogsmeade') return 'Hogsmeade';
    if (region === 'hogwarts') {
        const floor = Number(minimapState?.floor);
        return Number.isFinite(floor) ? `Hogwarts · Andar ${floor + 1}` : 'Castelo de Hogwarts';
    }
    if (region === 'overland') return 'Terras Altas Escocesas';
    return 'Mundo Bruxo';
}

function drawArcaneRadar(playerYaw, activeTarget) {
    if (!minimapRadarCanvas) return;
    const ctx = minimapRadarCanvas.getContext('2d');
    if (!ctx) return;
    const w = minimapRadarCanvas.width;
    const h = minimapRadarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;

    ctx.clearRect(0, 0, w, h);

    if (activeTarget && !lastUriWasBrightBlank && lastValidatedUri) {
        // Quando temos captura nítida por baixo, desenha apenas retículo discreto
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 46, 0, Math.PI * 2);
        ctx.stroke();
        return;
    }

    // Radar arcano completo (usado em interiores/pátios cobertos ou sem textura válida)
    ctx.strokeStyle = 'rgba(225, 194, 118, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 18; x < w; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = 18; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(225, 194, 118, 0.38)';
    for (const r of [24, 48]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Arco de visão frontal
    const rad = ((Number(playerYaw) || 0) - 90) * (Math.PI / 180);
    ctx.fillStyle = 'rgba(230, 198, 117, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 52, rad - 0.38, rad + 0.38);
    ctx.closePath();
    ctx.fill();
}

function validateAndApplyMinimapImage(uri) {
    if (!uri) {
        lastValidatedUri = null;
        lastUriWasBrightBlank = true;
        minimapImgEl.classList.add('hidden');
        return;
    }
    if (uri === lastValidatedUri) {
        minimapImgEl.classList.toggle('hidden', lastUriWasBrightBlank);
        return;
    }
    lastValidatedUri = uri;

    if (typeof Image === 'undefined') {
        lastUriWasBrightBlank = false;
        minimapImgEl.src = uri;
        minimapImgEl.classList.remove('hidden');
        return;
    }

    const probe = new Image();
    probe.onload = () => {
        try {
            const c = document.createElement('canvas');
            c.width = 24;
            c.height = 24;
            const pctx = c.getContext('2d');
            pctx.drawImage(probe, 0, 0, 24, 24);
            const pixels = pctx.getImageData(0, 0, 24, 24).data;
            let sum = 0;
            const total = pixels.length / 4;
            for (let i = 0; i < pixels.length; i += 4) {
                sum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            }
            const meanLuma = total > 0 ? sum / total : 255;
            lastUriWasBrightBlank = meanLuma > 234;
            if (!lastUriWasBrightBlank) {
                const adaptiveGain = meanLuma < 118
                    ? Math.min(2.25, Math.max(1.42, 160 / Math.max(28, meanLuma)))
                    : 1.38;
                minimapImgEl.style.filter = `brightness(${adaptiveGain.toFixed(2)}) contrast(1.1) saturate(1.08)`;
            }
        } catch (_) {
            lastUriWasBrightBlank = false;
            minimapImgEl.style.filter = 'brightness(1.45) contrast(1.1) saturate(1.08)';
        }
        if (lastUriWasBrightBlank) {
            minimapImgEl.classList.add('hidden');
        } else {
            minimapImgEl.src = uri;
            minimapImgEl.classList.remove('hidden');
        }
    };
    probe.onerror = () => {
        lastUriWasBrightBlank = true;
        minimapImgEl.classList.add('hidden');
    };
    probe.src = uri;
}

function setBar(fillEl, val, max = 100) {
    const n = Number(val);
    const m = Number(max) || 100;
    if (!Number.isFinite(n) || m <= 0) {
        fillEl.style.width = '100%';
        return;
    }
    const pct = Math.max(0, Math.min(100, Math.round((n / m) * 100)));
    fillEl.style.width = `${pct}%`;
}

function renderSpells(spellsData) {
    spellsBarEl.innerHTML = '';
    const slots = Array.isArray(spellsData?.slots)
        ? spellsData.slots
        : [
            { slot: 1, spellId: 'Lumos', name: 'Lumos', manaCost: 4, icon: 'fw://resources/viccs-ui/ui/assets/hl/spells/lumos.png', empty: false },
            { slot: 2, empty: true },
            { slot: 3, empty: true },
            { slot: 4, empty: true },
            { slot: 5, empty: true },
        ];

    for (const slot of slots) {
        const el = document.createElement('div');
        el.className = 'hud-spell-slot';
        if (!slot.empty && slot.spellId) {
            el.classList.add('filled');
            if (slot.active) el.classList.add('active');
            if (Number(slot.cooldownRemainingMs) > 0) el.classList.add('cooldown');
        }

        const num = document.createElement('span');
        num.className = 'hud-spell-num';
        num.textContent = String(slot.slot || '');
        el.appendChild(num);

        if (slot.empty || !slot.spellId) {
            const emptyText = document.createElement('span');
            emptyText.className = 'hud-spell-empty';
            emptyText.textContent = 'Vazio';
            el.appendChild(emptyText);
        } else {
            const img = document.createElement('img');
            img.src = slot.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
            img.alt = slot.name || slot.spellId;
            el.appendChild(img);

            if (Number(slot.manaCost) > 0) {
                const cost = document.createElement('span');
                cost.className = 'hud-spell-cost';
                cost.textContent = `${slot.manaCost}`;
                el.appendChild(cost);
            }
        }
        spellsBarEl.appendChild(el);
    }
}

function updateCompass(cameraYaw, playerPos, target) {
    const yaw = ((Number(cameraYaw) || 0) % 360 + 360) % 360;
    // Ciclo central começa em 360° => offset base -(RIBBON_CYCLE_PX + 30px de meia célula)
    const offsetPx = -(RIBBON_CYCLE_PX + (yaw * PX_PER_DEG) + (PX_PER_15_DEG / 2));
    if (compassRibbonEl) {
        compassRibbonEl.style.transform = `translateX(${Math.round(offsetPx)}px)`;
    }
    compassHeadingEl.textContent = cardinalFromYaw(yaw);

    if (target?.position && playerPos) {
        const dx = Number(target.position.x || 0) - Number(playerPos.x || 0);
        const dy = Number(target.position.y || 0) - Number(playerPos.y || 0);
        const meters = Math.max(1, Math.round(Math.hypot(dx, dy) / 100));
        const bearing = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        const rel = ((bearing - yaw + 540) % 360) - 180;
        const arrow = Math.abs(rel) <= 18 ? '▲' : (rel > 0 ? '▶' : '◀');

        compassTargetEl.textContent = `${arrow} ${target.label || 'Objetivo'} · ${meters}m`;
        compassTargetEl.classList.remove('hidden');

        if (compassPinEl) {
            const clampedRel = Math.max(-75, Math.min(75, rel));
            const pct = 50 + (clampedRel / 150) * 90;
            compassPinEl.style.left = `${pct}%`;
            compassPinEl.classList.remove('hidden');
        }
    } else {
        compassTargetEl.classList.add('hidden');
        if (compassPinEl) compassPinEl.classList.add('hidden');
    }
}

function renderQuestTracker(questsData, playerPos, cameraYaw, minimapSpanCm = 5500) {
    const active = questsData?.activeQuest;
    if (!active || !active.title) {
        if (!editorOpen) {
            questCardEl.classList.add('hidden');
        } else {
            questTitleEl.textContent = 'Prévia de Missões';
            questObjEl.textContent = 'Arraste este painel para ajustar onde suas missões aparecerão.';
            questStepsEl.innerHTML = '';
            questCardEl.classList.remove('hidden');
        }
        updateCompass(cameraYaw, playerPos, null);
        minimapTargetEl.classList.add('hidden');
        return;
    }

    questTitleEl.textContent = active.title;
    questObjEl.textContent = active.objective || '';
    if (questActionHintEl) {
        questActionHintEl.textContent = active.id === 'terms_pending'
            ? 'Use [F6] ou [ESC] para abrir os Termos'
            : 'Abra o Livro para ver o progresso';
    }

    questStepsEl.innerHTML = '';
    for (const step of Array.isArray(active.steps) ? active.steps : []) {
        const li = document.createElement('li');
        li.className = step.completed ? 'done' : '';
        li.textContent = `${step.completed ? '✓' : '◇'} ${step.label}`;
        questStepsEl.appendChild(li);
    }
    questCardEl.classList.remove('hidden');

    const target = questsData?.activeTarget || null;
    updateCompass(cameraYaw, playerPos, target);

    if (target?.position && playerPos) {
        // MapCapture (yaw: 0) orienta +X para cima (Norte) e +Y para a direita (Leste)
        const dx = Number(target.position.x || 0) - Number(playerPos.x || 0);
        const dy = Number(target.position.y || 0) - Number(playerPos.y || 0);
        const halfSpan = Math.max(500, (Number(minimapSpanCm) || 5500) / 2);
        const nx = Math.max(-0.88, Math.min(0.88, dy / halfSpan));
        const ny = Math.max(-0.88, Math.min(0.88, -dx / halfSpan));
        minimapTargetEl.style.left = `${50 + nx * 46}%`;
        minimapTargetEl.style.top = `${50 + ny * 46}%`;
        minimapTargetEl.classList.remove('hidden');
    } else {
        minimapTargetEl.classList.add('hidden');
    }
}

function getWidgetMap() {
    return {
        compass: compassWrapEl,
        quests: questCardEl,
        vitals: bottomLeftEl,
        spells: bottomRightEl,
    };
}

function applyHudLayout(layout = null) {
    currentLayout = layout && typeof layout === 'object' ? layout : null;
    const map = getWidgetMap();
    for (const [key, el] of Object.entries(map)) {
        if (!el) continue;
        const pos = currentLayout?.[key];
        if (pos && Number.isFinite(Number(pos.leftPct)) && Number.isFinite(Number(pos.topPct))) {
            const left = Math.max(0, Math.min(92, Number(pos.leftPct)));
            const top = Math.max(0, Math.min(92, Number(pos.topPct)));
            el.style.left = `${left}%`;
            el.style.top = `${top}%`;
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            el.style.transform = 'none';
        } else {
            el.style.left = '';
            el.style.top = '';
            el.style.right = '';
            el.style.bottom = '';
            el.style.transform = '';
        }
    }
}

function refreshEditorSlotControls(selectedSlotIndex = 1) {
    if (!editorSlotEl) return;
    const slotMap = new Map((Array.isArray(editorSlots) ? editorSlots : []).map((s) => [Number(s.slotIndex), s]));
    const current = Math.max(1, Math.min(editorMaxSlots, Number(selectedSlotIndex) || Number(editorSlotEl.value) || 1));
    editorSlotEl.innerHTML = '';
    for (let i = 1; i <= editorMaxSlots; i += 1) {
        const saved = slotMap.get(i);
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = saved
            ? `Slot ${i} — ${saved.slotName}${saved.isActive ? ' (Ativo)' : ''}`
            : `Slot ${i} — Vazio`;
        if (i === current) opt.selected = true;
        editorSlotEl.appendChild(opt);
    }
    const chosen = slotMap.get(current);
    if (editorNameEl) {
        editorNameEl.value = chosen?.slotName || `Minha HUD ${current}`;
    }
}

function setHudEditorOpen(open, state = {}) {
    editorOpen = Boolean(open);
    if (Number.isFinite(Number(state.maxSlots)) && Number(state.maxSlots) > 0) {
        editorMaxSlots = Number(state.maxSlots);
    }
    if (Array.isArray(state.slots)) {
        editorSlots = state.slots;
    }
    if ('layout' in state) {
        applyHudLayout(state.layout || null);
    }
    editorDraftLayout = JSON.parse(JSON.stringify(currentLayout || {}));

    document.body?.classList?.toggle('hud-editor-active', editorOpen);
    rootEl.classList.toggle('editor-mode', editorOpen);
    if (editorBarEl) editorBarEl.classList.toggle('hidden', !editorOpen);

    if (editorOpen) {
        rootEl.classList.remove('hidden');
        if (questCardEl && !questTitleEl.textContent) {
            questTitleEl.textContent = 'Prévia de Missões';
            questObjEl.textContent = 'Arraste este painel para ajustar a posição na tela.';
        }
        questCardEl?.classList?.remove('hidden');
        refreshEditorSlotControls(Number(state.activeSlotIndex) || 1);
    }
}

function setupHudWidgetDrag() {
    const map = getWidgetMap();
    for (const [key, el] of Object.entries(map)) {
        if (!el) continue;
        el.addEventListener('mousedown', (ev) => {
            if (!editorOpen || ev.button !== 0) return;
            ev.preventDefault();
            const rect = el.getBoundingClientRect();
            el.classList.add('dragging');
            dragState = {
                key,
                el,
                offsetX: ev.clientX - rect.left,
                offsetY: ev.clientY - rect.top,
                width: rect.width,
                height: rect.height,
            };
        });
    }

    window.addEventListener('mousemove', (ev) => {
        if (!dragState || !editorOpen) return;
        const vw = Math.max(320, window.innerWidth || 1280);
        const vh = Math.max(240, window.innerHeight || 720);
        const maxLeftPx = Math.max(0, vw - Math.min(dragState.width, vw * 0.8));
        const maxTopPx = Math.max(0, vh - Math.min(dragState.height, vh * 0.8));
        const nextLeftPx = Math.max(0, Math.min(maxLeftPx, ev.clientX - dragState.offsetX));
        const nextTopPx = Math.max(0, Math.min(maxTopPx, ev.clientY - dragState.offsetY));
        const leftPct = Math.round((nextLeftPx / vw) * 10000) / 100;
        const topPct = Math.round((nextTopPx / vh) * 10000) / 100;
        editorDraftLayout[dragState.key] = { leftPct, topPct };
        applyHudLayout(editorDraftLayout);
    });

    window.addEventListener('mouseup', () => {
        if (!dragState) return;
        dragState.el.classList.remove('dragging');
        dragState = null;
    });
}

setupHudWidgetDrag();

editorSlotEl?.addEventListener('change', () => {
    const idx = Number(editorSlotEl.value) || 1;
    const slot = editorSlots.find((s) => Number(s.slotIndex) === idx);
    if (editorNameEl) editorNameEl.value = slot?.slotName || `Minha HUD ${idx}`;
});

editorSaveBtn?.addEventListener('click', () => {
    const slotIndex = Math.max(1, Math.min(editorMaxSlots, Number(editorSlotEl?.value) || 1));
    const slotName = String(editorNameEl?.value || `Minha HUD ${slotIndex}`).trim() || `Minha HUD ${slotIndex}`;
    send('hud:layout:save', {
        slotIndex,
        slotName,
        layout: editorDraftLayout,
        activate: true,
    });
    setHudEditorOpen(false);
    send('hud:editor:close');
});

editorLoadBtn?.addEventListener('click', () => {
    const slotIndex = Math.max(1, Math.min(editorMaxSlots, Number(editorSlotEl?.value) || 1));
    send('hud:layout:load', { slotIndex });
});

editorResetBtn?.addEventListener('click', () => {
    editorDraftLayout = {};
    applyHudLayout(null);
    send('hud:layout:load', { slotIndex: 0 });
});

editorCloseBtn?.addEventListener('click', () => {
    setHudEditorOpen(false);
    send('hud:editor:close');
});

window.addEventListener('keydown', (ev) => {
    if (!editorOpen) return;
    if (ev.key === 'Escape') {
        ev.preventDefault();
        setHudEditorOpen(false);
        send('hud:editor:close');
    }
});

function renderHud(data = {}) {
    if (data.visible === false && !editorOpen) {
        rootEl.classList.add('hidden');
        return;
    }

    rootEl.classList.toggle('reduce-motion', Boolean(data.reduceMotion));
    if (!editorOpen && 'layout' in data) {
        applyHudLayout(data.layout || null);
    }

    if (data.house) applyTheme(data.house);
    nameEl.textContent = data.name || 'Bruxo';
    houseYearEl.textContent = [data.houseLabel, data.yearLabel].filter(Boolean).join(' • ') || 'Hogwarts';

    const hp = Number(data.health ?? data.needs?.health);
    const maxHp = Number(data.maxHealth ?? data.needs?.maxHealth ?? 100);
    setBar(healthFillEl, Number.isFinite(hp) ? hp : 100, Number.isFinite(maxHp) ? maxHp : 100);

    const needs = data.needs || {};
    setBar(manaFillEl, needs.mana ?? 100, needs.maxMana ?? 100);
    setBar(hungerFillEl, needs.hunger ?? 100, 100);
    setBar(thirstFillEl, needs.thirst ?? 100, 100);
    hungerRowEl.classList.toggle('critical', Boolean(needs.warnings?.hungerCritical));
    thirstRowEl.classList.toggle('critical', Boolean(needs.warnings?.thirstCritical));

    const yaw = Number(data.cameraYaw) || 0;
    minimapPlayerEl.style.transform = `rotate(${Math.round(yaw)}deg)`;

    validateAndApplyMinimapImage(data.minimapImage || null);
    drawArcaneRadar(yaw, data.quests?.activeTarget || null);
    if (minimapRegionEl) {
        minimapRegionEl.textContent = formatRegionLabel(
            data.minimapState || null,
            data.quests?.activeTarget?.areaId || null,
        );
    }

    if (wandTextEl) {
        wandTextEl.textContent = data.wandEquipped ? 'Varinha em Mãos' : 'Varinha Guardada';
    } else if (wandStateEl) {
        wandStateEl.textContent = data.wandEquipped ? 'Varinha em Mãos' : 'Varinha Guardada';
    }
    if (data.galleons !== null && data.galleons !== undefined && data.galleons !== '') {
        if (galleonsTextEl) {
            galleonsTextEl.textContent = `${data.galleons} Galeões`;
        } else {
            galleonsEl.textContent = `${data.galleons} Galeões`;
        }
        galleonsEl.style.display = '';
    } else {
        galleonsEl.style.display = 'none';
    }

    renderSpells(data.spells || null);
    renderQuestTracker(data.quests || null, data.playerPos || null, yaw, data.minimapSpanCm);

    rootEl.classList.remove('hidden');
}

window.addEventListener('viccs:ui:hud:update', (ev) => renderHud(ev.detail || {}));
window.addEventListener('viccs:ui:hud:hide', () => {
    if (!editorOpen) rootEl.classList.add('hidden');
});
window.addEventListener('viccs:ui:hud:layout', (ev) => {
    const d = ev.detail || {};
    if (Array.isArray(d.slots)) editorSlots = d.slots;
    if (Number.isFinite(Number(d.maxSlots)) && Number(d.maxSlots) > 0) editorMaxSlots = Number(d.maxSlots);
    applyHudLayout(d.layout || null);
    if (editorOpen) {
        editorDraftLayout = JSON.parse(JSON.stringify(d.layout || {}));
        refreshEditorSlotControls(Number(d.activeSlotIndex) || Number(editorSlotEl?.value) || 1);
    }
});
window.addEventListener('viccs:ui:hud:editor', (ev) => {
    const d = ev.detail || {};
    setHudEditorOpen(Boolean(d.open), d);
});
window.addEventListener('viccs:ui:theme', (ev) => applyTheme(ev.detail?.house));

send('ready');
