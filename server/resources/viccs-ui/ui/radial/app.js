(function () {
  'use strict';

  const TOTAL_SLOTS = 8;
  const CX = 280;
  const CY = 280;
  const OUTER_R = 262;
  const INNER_R = 114;
  const ICON_R = 190;
  const DEADZONE_FRAC = 114 / 280; // exato raio do medalhão central

  const overlay = document.getElementById('radialOverlay');
  const wheelEl = document.getElementById('radialWheel');
  const svgEl = document.getElementById('radialSvg');
  const slotsLayer = document.getElementById('radialSlotsLayer');
  const centerTitle = document.getElementById('centerTitle');
  const centerSubtitle = document.getElementById('centerSubtitle');
  const centerMeta = document.getElementById('centerMeta');

  let currentState = { open: false, selectedSlot: null, slots: [] };
  let wedgeEls = [];
  let slotNodes = [];
  let lastBuilt = false;

  const emitHost = (eventName, payload) => {
    try {
      if (typeof callEvent === 'function') {
        callEvent(eventName, JSON.stringify(payload !== undefined ? payload : {}));
        return true;
      }
    } catch (_) {}
    return false;
  };

  function polar(r, degFromTop) {
    const rad = ((degFromTop - 90) * Math.PI) / 180;
    return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
  }

  function buildWedgePath(slotIndex) {
    const step = 360 / TOTAL_SLOTS;
    const startDeg = (slotIndex - 1) * step - step / 2;
    const endDeg = startDeg + step;
    const p1 = polar(OUTER_R, startDeg);
    const p2 = polar(OUTER_R, endDeg);
    const p3 = polar(INNER_R, endDeg);
    const p4 = polar(INNER_R, startDeg);
    return [
      `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      `A ${OUTER_R} ${OUTER_R} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
      `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
      `A ${INNER_R} ${INNER_R} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  function ensureSvgAndSlots() {
    if (lastBuilt || !svgEl || !slotsLayer) return;
    lastBuilt = true;
    const ns = 'http://www.w3.org/2000/svg';
    const makeSvg = (tag, attrs) => {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
      return el;
    };

    wedgeEls = [];
    slotNodes = [];
    svgEl.replaceChildren();
    slotsLayer.replaceChildren();

    for (let i = 1; i <= TOTAL_SLOTS; i++) {
      const path = makeSvg('path', {
        d: buildWedgePath(i),
        class: 'rad-wedge',
        'data-slot': i,
      });
      svgEl.appendChild(path);
      wedgeEls.push(path);

      const pos = polar(ICON_R, (i - 1) * (360 / TOTAL_SLOTS));
      const node = document.createElement('div');
      node.className = 'radial-slot-node';
      node.style.left = `${((pos.x / 560) * 100).toFixed(2)}%`;
      node.style.top = `${((pos.y / 560) * 100).toFixed(2)}%`;
      node.setAttribute('data-slot', String(i));

      const num = document.createElement('span');
      num.className = 'slot-num';
      num.textContent = String(i);

      const iconWrap = document.createElement('div');
      iconWrap.className = 'slot-icon-wrap';

      node.appendChild(num);
      node.appendChild(iconWrap);
      slotsLayer.appendChild(node);
      slotNodes.push({ node, iconWrap });
    }

    svgEl.appendChild(makeSvg('circle', { cx: CX, cy: CY, r: OUTER_R + 3, class: 'rad-outer-ring' }));
    svgEl.appendChild(makeSvg('circle', { cx: CX, cy: CY, r: INNER_R, class: 'rad-inner-ring' }));

    // 4 losangos cardeais HBO dourados
    for (const deg of [0, 90, 180, 270]) {
      const p = polar(OUTER_R + 3, deg);
      const pts = [
        `${p.x},${p.y - 6}`,
        `${p.x + 6},${p.y}`,
        `${p.x},${p.y + 6}`,
        `${p.x - 6},${p.y}`,
      ].join(' ');
      svgEl.appendChild(makeSvg('polygon', { points: pts, class: 'rad-diamond-mark' }));
    }
  }

  function resolveIconElement(slot) {
    if (!slot || slot.kind === 'empty' || !slot.icon) {
      const plus = document.createElement('span');
      plus.className = 'slot-plus';
      plus.textContent = '+';
      return plus;
    }
    const img = document.createElement('img');
    img.className = 'slot-icon-img';
    img.src = String(slot.icon);
    img.alt = String(slot.label || '');
    img.addEventListener('error', () => {
      img.style.display = 'none';
      const fallback = document.createElement('span');
      fallback.className = 'slot-num';
      fallback.textContent = String(slot.label || '?').slice(0, 1).toUpperCase();
      img.parentElement?.appendChild(fallback);
    });
    return img;
  }

  function updateCenter(selectedSlot, slots) {
    if (!centerTitle || !centerSubtitle || !centerMeta) return;
    if (!selectedSlot) {
      centerTitle.textContent = 'Aponte para um espaço';
      centerTitle.className = 'center-title is-muted is-compact';
      centerSubtitle.textContent = 'Solte para cancelar';
      centerMeta.classList.add('hidden');
      centerMeta.textContent = '';
      return;
    }

    const slot = slots.find((s) => s && Number(s.slot) === Number(selectedSlot));
    if (!slot || slot.kind === 'empty') {
      centerTitle.textContent = `Espaço ${selectedSlot} vazio`;
      centerTitle.className = 'center-title is-muted is-compact';
      centerSubtitle.textContent = slot?.missingBinding
        ? 'Item acabou — abra o Inventário (I)'
        : 'Abra o Inventário (I) para equipar';
      centerMeta.classList.add('hidden');
      centerMeta.textContent = '';
      return;
    }

    const label = String(slot.label || `Espaço ${selectedSlot}`);
    centerTitle.textContent = label;
    centerTitle.className = `center-title${label.length > 18 ? ' is-compact' : ''}`;
    centerSubtitle.textContent = String(slot.subtitle || (slot.available ? 'Solte para usar' : 'Indisponível'));

    if (slot.kind === 'item' && Number.isFinite(Number(slot.amount)) && Number(slot.amount) > 0) {
      centerMeta.textContent = `Quantidade: ${Math.trunc(Number(slot.amount))}`;
      centerMeta.className = 'center-meta';
    } else if (slot.kind === 'wand' && slot.manaLocked) {
      centerMeta.textContent = 'Sem mana';
      centerMeta.className = 'center-meta is-warn';
    } else if (slot.kind === 'wand') {
      centerMeta.textContent = slot.equipped ? 'Na mão' : 'Guardada';
      centerMeta.className = 'center-meta';
    } else if ((slot.kind === 'broom' || slot.kind === 'mount') && slot.mounted) {
      centerMeta.textContent = 'Montado';
      centerMeta.className = 'center-meta';
    } else if ((slot.kind === 'broom' || slot.kind === 'mount') && !slot.available) {
      centerMeta.textContent = slot.apiAvailable === false ? 'Indisponível' : 'Não equipada';
      centerMeta.className = 'center-meta is-warn';
    } else {
      centerMeta.classList.add('hidden');
      centerMeta.textContent = '';
    }
  }

  function render(state) {
    if (!state || typeof state !== 'object') return;
    currentState = state;
    ensureSvgAndSlots();

    const isOpen = Boolean(state.open);
    overlay?.classList.toggle('hidden', !isOpen);
    if (!isOpen) return;

    const slots = Array.isArray(state.slots) ? state.slots : [];
    const selected = Number.isInteger(Number(state.selectedSlot)) && state.selectedSlot !== null
      ? Number(state.selectedSlot)
      : null;

    for (let i = 1; i <= TOTAL_SLOTS; i++) {
      const slot = slots.find((s) => s && Number(s.slot) === i) || { slot: i, kind: 'empty', available: false };
      const isSelected = selected === i;
      const isEmpty = slot.kind === 'empty';
      const isDisabled = !isEmpty && slot.available === false;

      const wedge = wedgeEls[i - 1];
      if (wedge) {
        wedge.setAttribute('class', `rad-wedge${isSelected ? ' is-selected' : ''}${isDisabled ? ' is-disabled' : ''}`);
      }

      const ref = slotNodes[i - 1];
      if (ref) {
        ref.node.className = `radial-slot-node${isSelected ? ' is-selected' : ''}${isEmpty ? ' is-empty' : ''}${isDisabled ? ' is-disabled' : ''}`;
        ref.iconWrap.replaceChildren(resolveIconElement(slot));
        if (slot.kind === 'item' && Number(slot.amount) > 0) {
          const qty = document.createElement('span');
          qty.className = 'slot-qty';
          qty.textContent = `×${Math.trunc(Number(slot.amount))}`;
          ref.iconWrap.appendChild(qty);
        } else if (slot.kind === 'wand' && (slot.equipped || slot.manaLocked)) {
          const dot = document.createElement('span');
          dot.className = `slot-state-dot${slot.manaLocked ? ' is-warn' : ''}`;
          ref.iconWrap.appendChild(dot);
        } else if ((slot.kind === 'broom' || slot.kind === 'mount') && slot.mounted) {
          const dot = document.createElement('span');
          dot.className = 'slot-state-dot';
          ref.iconWrap.appendChild(dot);
        }
      }
    }

    updateCenter(selected, slots);
  }

  function handlePointerMove(ev) {
    if (!currentState.open || !wheelEl) return;
    const rect = wheelEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = ev.clientX - cx;
    const dy = ev.clientY - cy;
    const deadzonePx = (rect.width / 2) * DEADZONE_FRAC;
    const dist = Math.hypot(dx, dy);
    let slot = null;
    if (dist >= deadzonePx) {
      const degFromRight = (Math.atan2(dy, dx) * 180) / Math.PI;
      const step = 360 / TOTAL_SLOTS;
      const degFromTop = (degFromRight + 90 + 360 + step / 2) % 360;
      slot = Math.max(1, Math.min(TOTAL_SLOTS, Math.floor(degFromTop / step) + 1));
    }
    if (slot !== currentState.selectedSlot) {
      currentState = { ...currentState, selectedSlot: slot };
      render(currentState);
      emitHost('viccs:radial:ui:hover', { slot });
    }
  }

  document.addEventListener('mousemove', handlePointerMove, true);
  document.addEventListener('keydown', (ev) => {
    if (!currentState.open) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      emitHost('viccs:radial:ui:cancel', { reason: 'escape' });
      return;
    }
    if (/^[1-8]$/.test(ev.key)) {
      ev.preventDefault();
      emitHost('viccs:radial:ui:select', { slot: Number(ev.key) });
    }
  });
  document.addEventListener('keyup', (ev) => {
    if (!currentState.open) return;
    if (ev.key === 'Tab') {
      ev.preventDefault();
      emitHost('viccs:radial:ui:release', { slot: currentState.selectedSlot ?? null });
    }
  });

  window.addEventListener('viccs:radial:ui:state', (ev) => {
    try {
      const raw = ev && 'detail' in ev ? ev.detail : null;
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      render(data);
    } catch (_) {}
  });

  ensureSvgAndSlots();
  emitHost('viccs:radial:ui:ready');
})();

