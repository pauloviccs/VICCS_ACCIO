'use strict';

(() => {
  const CODE_PREFIX = 'ACCIO-XH1:';
  const COMPACT_FIELDS = [
    ['c', 'color', 'hex'],
    ['o', 'opacity', 'op'],
    ['oe', 'outlineEnabled', 'bool'],
    ['oc', 'outlineColor', 'hex'],
    ['oo', 'outlineOpacity', 'op'],
    ['ot', 'outlineThickness', 'num'],
    ['de', 'centerDotEnabled', 'bool'],
    ['do', 'centerDotOpacity', 'op'],
    ['dt', 'centerDotThickness', 'num'],
    ['ie', 'innerEnabled', 'bool'],
    ['io', 'innerOpacity', 'op'],
    ['il', 'innerLength', 'num'],
    ['it', 'innerThickness', 'num'],
    ['if', 'innerOffset', 'num'],
    ['xe', 'outerEnabled', 'bool'],
    ['xo', 'outerOpacity', 'op'],
    ['xl', 'outerLength', 'num'],
    ['xt', 'outerThickness', 'num'],
    ['xf', 'outerOffset', 'num'],
    ['me', 'movementErrorEnabled', 'bool'],
    ['ms', 'movementErrorScale', 'num'],
    ['fe', 'firingErrorEnabled', 'bool'],
    ['fs', 'firingErrorScale', 'num'],
  ];

  const SWATCHES = ['#F5D276', '#FFFFFF', '#00FF9C', '#4FD1FF', '#FF4D6D', '#B6FF00', '#FFA826', '#D2A6FF'];

  const DEFAULT_CFG = {
    color: '#F5D276',
    opacity: 0.92,
    outlineEnabled: true,
    outlineColor: '#0A0808',
    outlineOpacity: 0.85,
    outlineThickness: 1,
    centerDotEnabled: true,
    centerDotOpacity: 0.95,
    centerDotThickness: 2,
    innerEnabled: true,
    innerOpacity: 0.92,
    innerLength: 7,
    innerThickness: 2,
    innerOffset: 4,
    outerEnabled: false,
    outerOpacity: 0.65,
    outerLength: 5,
    outerThickness: 2,
    outerOffset: 10,
    movementErrorEnabled: true,
    movementErrorScale: 6,
    firingErrorEnabled: true,
    firingErrorScale: 8,
  };

  for (const frame of document.querySelectorAll('[data-frame]')) {
    window.ViccsOrnaments?.injectFrameCorners?.(frame);
  }

  const presetListEl = document.getElementById('xhPresetList');
  const counterEl = document.getElementById('xhPresetCounter');
  const nameEl = document.getElementById('xhPresetName');
  const shareCodeEl = document.getElementById('xhShareCode');
  const importCodeEl = document.getElementById('xhImportCode');
  const stageEl = document.getElementById('xhStage');
  const reticleEl = document.getElementById('xhPreviewReticle');
  const controlsEl = document.getElementById('xhControlsScroll');
  const feedbackEl = document.getElementById('xhFeedback');
  const captionEl = document.getElementById('xhStageCaption');
  const simReadoutEl = document.getElementById('xhSimReadout');

  let maxPresets = 12;
  let presets = [{ presetId: 'default', name: 'Padrão Accio', isActive: true, config: { ...DEFAULT_CFG } }];
  let selectedId = 'default';
  let draftConfig = { ...DEFAULT_CFG };
  let isNewDraft = false;
  let dirty = false;
  let simMoving = false;
  let simFireBloom = 0;
  let simTimer = null;

  function encodeLocal(cfg) {
    const compact = {};
    for (const [shortKey, prop, kind] of COMPACT_FIELDS) {
      if (kind === 'bool') compact[shortKey] = cfg[prop] ? 1 : 0;
      else if (kind === 'op') compact[shortKey] = Math.round((Number(cfg[prop]) || 0) * 100);
      else compact[shortKey] = cfg[prop];
    }
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const b64u = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return CODE_PREFIX + b64u;
  }

  function hexToRgba(hex, alpha) {
    const c = String(hex || '#F5D276').replace('#', '');
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return `rgba(245,210,118,${alpha})`;
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, Number(alpha) || 0))})`;
  }

  function setFeedback(msg, kind = '') {
    feedbackEl.textContent = String(msg || '');
    feedbackEl.className = `xh-feedback${kind ? ` is-${kind}` : ''}`;
  }

  function emitServer(event, payload = {}) {
    try {
      if (typeof callEvent === 'function') {
        callEvent('action', JSON.stringify({ event, payload }));
      }
    } catch (_) {}
  }

  function renderPreview() {
    const c = draftConfig;
    const baseOp = Math.max(0.05, Math.min(1, Number(c.opacity) || 0.92));
    const olColor = hexToRgba(c.outlineColor || '#0A0808', c.outlineOpacity ?? 0.85);
    const olThick = Math.max(1, Math.min(4, Number(c.outlineThickness) || 1));
    const shadow = c.outlineEnabled ? `0 0 0 ${olThick}px ${olColor}` : 'none';
    const moveSpread = c.movementErrorEnabled && simMoving ? (Number(c.movementErrorScale) || 0) : 0;
    const fireSpread = c.firingErrorEnabled ? simFireBloom : 0;
    const spread = Math.round((moveSpread + fireSpread) * 10) / 10;

    const dot = reticleEl.querySelector('.xh-dot');
    if (dot) {
      const dt = Math.max(1, Math.min(6, Number(c.centerDotThickness) || 2));
      dot.style.display = c.centerDotEnabled ? 'block' : 'none';
      dot.style.width = `${dt}px`;
      dot.style.height = `${dt}px`;
      dot.style.background = hexToRgba(c.color, (c.centerDotOpacity ?? 0.95) * baseOp);
      dot.style.boxShadow = shadow;
    }

    const applyGroup = (cls, enabled, len, thick, offset, op) => {
      const show = Boolean(enabled) && Number(len) > 0;
      const gOp = Math.max(0, Math.min(1, Number(op ?? 1))) * baseOp;
      const bg = hexToRgba(c.color, gOp);
      const l = Math.max(0, Number(len) || 0);
      const t = Math.max(1, Number(thick) || 2);
      const gap = Math.max(0, Number(offset) || 0) + spread;
      for (const dir of ['top', 'right', 'bottom', 'left']) {
        const el = reticleEl.querySelector(`.${cls}.xh-${dir}`);
        if (!el) continue;
        el.style.display = show ? 'block' : 'none';
        if (!show) continue;
        el.style.background = bg;
        el.style.boxShadow = shadow;
        if (dir === 'top' || dir === 'bottom') {
          el.style.width = `${t}px`;
          el.style.height = `${l}px`;
          el.style.left = `calc(50% - ${t / 2}px)`;
          el.style.top = dir === 'top' ? `calc(50% - ${gap + l}px)` : `calc(50% + ${gap}px)`;
        } else {
          el.style.width = `${l}px`;
          el.style.height = `${t}px`;
          el.style.top = `calc(50% - ${t / 2}px)`;
          el.style.left = dir === 'left' ? `calc(50% - ${gap + l}px)` : `calc(50% + ${gap}px)`;
        }
      }
    };

    applyGroup('xh-inner', c.innerEnabled, c.innerLength, c.innerThickness, c.innerOffset, c.innerOpacity);
    applyGroup('xh-outer', c.outerEnabled, c.outerLength, c.outerThickness, c.outerOffset, c.outerOpacity);

    shareCodeEl.value = encodeLocal(c);
    captionEl.textContent = dirty ? 'Preview ao vivo · alterações não salvas' : 'Preview ao vivo · sincronizado';
    simReadoutEl.textContent = `${simMoving ? 'Movendo' : 'Parado'} · +${spread}px`;
  }

  function renderPresetList() {
    counterEl.textContent = `${presets.length} / ${maxPresets} Presets`;
    presetListEl.textContent = '';
    for (const p of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `xh-preset-item${!isNewDraft && p.presetId === selectedId ? ' is-active' : ''}`;
      btn.setAttribute('role', 'listitem');
      const left = document.createElement('span');
      left.textContent = p.isActive ? `${p.name} · Ativo` : p.name;
      const dot = document.createElement('span');
      dot.className = 'xh-swatch-mini';
      dot.style.background = p.config?.color || '#F5D276';
      btn.append(left, dot);
      btn.addEventListener('click', () => {
        selectedId = p.presetId;
        isNewDraft = false;
        draftConfig = { ...DEFAULT_CFG, ...(p.config || {}) };
        nameEl.value = p.name || 'Mira';
        dirty = false;
        emitServer('viccs:ui:crosshair:activate', { presetId: p.presetId });
        renderPresetList();
        renderControls();
        renderPreview();
      });
      presetListEl.appendChild(btn);
    }
  }

  function makeGroup(title, toggleKey = null) {
    const g = document.createElement('div');
    g.className = 'xh-group';
    const head = document.createElement('div');
    head.className = 'xh-group-head';
    const k = document.createElement('div');
    k.className = 'xh-kicker';
    k.textContent = title;
    head.appendChild(k);
    if (toggleKey) {
      const lab = document.createElement('label');
      lab.className = 'xh-toggle';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = Boolean(draftConfig[toggleKey]);
      chk.addEventListener('change', () => {
        draftConfig[toggleKey] = chk.checked;
        dirty = true;
        renderPreview();
      });
      lab.append(chk, document.createTextNode('Ativo'));
      head.appendChild(lab);
    }
    g.appendChild(head);
    return g;
  }

  function addSlider(parent, label, key, min, max, step = 1, format = (v) => String(v)) {
    const row = document.createElement('div');
    row.className = 'xh-slider-row';
    const lbl = document.createElement('span');
    lbl.textContent = label;
    const rng = document.createElement('input');
    rng.type = 'range';
    rng.min = String(min);
    rng.max = String(max);
    rng.step = String(step);
    rng.value = String(draftConfig[key] ?? min);
    const val = document.createElement('span');
    val.className = 'xh-slider-val';
    val.textContent = format(Number(rng.value));
    rng.addEventListener('input', () => {
      const v = Number(rng.value);
      draftConfig[key] = v;
      val.textContent = format(v);
      dirty = true;
      renderPreview();
    });
    row.append(lbl, rng, val);
    parent.appendChild(row);
  }

  function renderControls() {
    controlsEl.textContent = '';

    // Cor & Opacidade
    const gColor = makeGroup('Cor & Opacidade');
    const swWrap = document.createElement('div');
    swWrap.className = 'xh-swatches';
    for (const hex of SWATCHES) {
      const s = document.createElement('button');
      s.type = 'button';
      s.className = `xh-swatch${String(draftConfig.color).toUpperCase() === hex ? ' is-active' : ''}`;
      s.style.background = hex;
      s.setAttribute('aria-label', `Cor ${hex}`);
      s.addEventListener('click', () => {
        draftConfig.color = hex;
        dirty = true;
        renderControls();
        renderPreview();
      });
      swWrap.appendChild(s);
    }
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.className = 'xh-color-input';
    picker.value = /^#[0-9A-Fa-f]{6}$/.test(draftConfig.color) ? draftConfig.color : '#F5D276';
    picker.addEventListener('input', () => {
      draftConfig.color = picker.value.toUpperCase();
      dirty = true;
      renderPreview();
    });
    swWrap.appendChild(picker);
    gColor.appendChild(swWrap);
    addSlider(gColor, 'Opacidade Geral', 'opacity', 0.05, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    controlsEl.appendChild(gColor);

    // Contorno
    const gOutline = makeGroup('Contorno', 'outlineEnabled');
    addSlider(gOutline, 'Opacidade', 'outlineOpacity', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    addSlider(gOutline, 'Espessura', 'outlineThickness', 1, 4, 1, (v) => `${v}px`);
    controlsEl.appendChild(gOutline);

    // Ponto central
    const gDot = makeGroup('Ponto Central', 'centerDotEnabled');
    addSlider(gDot, 'Opacidade', 'centerDotOpacity', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    addSlider(gDot, 'Espessura', 'centerDotThickness', 1, 6, 1, (v) => `${v}px`);
    controlsEl.appendChild(gDot);

    // Linhas internas
    const gInner = makeGroup('Linhas Internas', 'innerEnabled');
    addSlider(gInner, 'Opacidade', 'innerOpacity', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    addSlider(gInner, 'Comprimento', 'innerLength', 0, 24, 1, (v) => `${v}px`);
    addSlider(gInner, 'Espessura', 'innerThickness', 1, 10, 1, (v) => `${v}px`);
    addSlider(gInner, 'Afastamento', 'innerOffset', 0, 24, 1, (v) => `${v}px`);
    controlsEl.appendChild(gInner);

    // Linhas externas
    const gOuter = makeGroup('Linhas Externas', 'outerEnabled');
    addSlider(gOuter, 'Opacidade', 'outerOpacity', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`);
    addSlider(gOuter, 'Comprimento', 'outerLength', 0, 24, 1, (v) => `${v}px`);
    addSlider(gOuter, 'Espessura', 'outerThickness', 1, 10, 1, (v) => `${v}px`);
    addSlider(gOuter, 'Afastamento', 'outerOffset', 0, 32, 1, (v) => `${v}px`);
    controlsEl.appendChild(gOuter);

    // Erros dinâmicos
    const gErr = makeGroup('Erros Dinâmicos');
    const rowMove = document.createElement('label');
    rowMove.className = 'xh-toggle';
    const chkMove = document.createElement('input');
    chkMove.type = 'checkbox';
    chkMove.checked = Boolean(draftConfig.movementErrorEnabled);
    chkMove.addEventListener('change', () => { draftConfig.movementErrorEnabled = chkMove.checked; dirty = true; renderPreview(); });
    rowMove.append(chkMove, document.createTextNode('Erro de Movimento (WASD)'));
    gErr.appendChild(rowMove);
    addSlider(gErr, 'Escala Mov.', 'movementErrorScale', 0, 24, 1, (v) => `+${v}px`);

    const rowFire = document.createElement('label');
    rowFire.className = 'xh-toggle';
    const chkFire = document.createElement('input');
    chkFire.type = 'checkbox';
    chkFire.checked = Boolean(draftConfig.firingErrorEnabled);
    chkFire.addEventListener('change', () => { draftConfig.firingErrorEnabled = chkFire.checked; dirty = true; renderPreview(); });
    rowFire.append(chkFire, document.createTextNode('Erro de Disparo (Feitiço)'));
    gErr.appendChild(rowFire);
    addSlider(gErr, 'Escala Disp.', 'firingErrorScale', 0, 24, 1, (v) => `+${v}px`);
    controlsEl.appendChild(gErr);
  }

  document.querySelectorAll('.xh-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.xh-chip').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      stageEl.className = `xh-stage scene-${btn.dataset.scene || 'courtyard'}`;
    });
  });

  document.getElementById('xhBtnSimMove').addEventListener('click', (ev) => {
    simMoving = !simMoving;
    ev.currentTarget.textContent = simMoving ? 'Parar Movimento' : 'Simular Movimento';
    renderPreview();
  });

  document.getElementById('xhBtnSimFire').addEventListener('click', () => {
    simFireBloom = Number(draftConfig.firingErrorScale) || 8;
    renderPreview();
    if (simTimer) clearInterval(simTimer);
    simTimer = setInterval(() => {
      simFireBloom = Math.max(0, simFireBloom * 0.82 - 0.15);
      renderPreview();
      if (simFireBloom <= 0.05) {
        clearInterval(simTimer);
        simTimer = null;
        simFireBloom = 0;
        renderPreview();
      }
    }, 33);
  });

  document.getElementById('xhBtnNew').addEventListener('click', () => {
    isNewDraft = true;
    selectedId = '';
    nameEl.value = 'Nova Mira';
    dirty = true;
    renderPresetList();
    renderPreview();
    nameEl.focus();
  });

  document.getElementById('xhBtnSave').addEventListener('click', () => {
    emitServer('viccs:ui:crosshair:save', {
      presetId: isNewDraft ? '' : selectedId,
      name: nameEl.value.trim() || 'Mira Personalizada',
      config: draftConfig,
      activate: true,
    });
  });

  document.getElementById('xhBtnDuplicate').addEventListener('click', () => {
    emitServer('viccs:ui:crosshair:duplicate', { presetId: selectedId || presets[0]?.presetId });
  });

  document.getElementById('xhBtnDelete').addEventListener('click', () => {
    if (!selectedId) return;
    emitServer('viccs:ui:crosshair:delete', { presetId: selectedId });
  });

  document.getElementById('xhBtnReset').addEventListener('click', () => {
    emitServer('viccs:ui:crosshair:reset', {});
  });

  document.getElementById('xhBtnCopy').addEventListener('click', () => {
    const code = shareCodeEl.value;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(() => setFeedback('Código copiado para a área de transferência.', 'ok')).catch(() => setFeedback('Selecione e copie o código manualmente.', ''));
    } else {
      shareCodeEl.select();
      try { document.execCommand('copy'); setFeedback('Código copiado.', 'ok'); } catch (_) { setFeedback('Selecione e copie o código manualmente.', ''); }
    }
  });

  document.getElementById('xhBtnImport').addEventListener('click', () => {
    emitServer('viccs:ui:crosshair:import', {
      code: importCodeEl.value.trim(),
      name: nameEl.value.trim() || 'Mira Importada',
    });
  });

  function requestClose() {
    try { if (typeof callEvent === 'function') callEvent('close', '{}'); } catch (_) {}
  }

  document.getElementById('xhBtnClose').addEventListener('click', requestClose);
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      requestClose();
    }
  });

  function applyState(data) {
    if (!data || typeof data !== 'object') return;
    if (Number.isFinite(Number(data.maxPresets))) maxPresets = Number(data.maxPresets);
    if (Array.isArray(data.presets) && data.presets.length) presets = data.presets;
    const active = presets.find((p) => p.presetId === data.activePresetId) || presets.find((p) => p.isActive) || presets[0];
    if (active) {
      selectedId = active.presetId;
      isNewDraft = false;
      draftConfig = { ...DEFAULT_CFG, ...(active.config || {}) };
      nameEl.value = active.name || 'Padrão Accio';
      dirty = false;
    }
    renderPresetList();
    renderControls();
    renderPreview();
  }

  function applyFeedback(data) {
    if (!data) return;
    setFeedback(data.message || '', data.ok ? 'ok' : 'error');
    if (data.selectedPresetId) selectedId = data.selectedPresetId;
  }

  window.addEventListener('viccs:ui:crosshair:state', (ev) => applyState(ev.detail));
  window.addEventListener('viccs:ui:crosshair:feedback', (ev) => applyFeedback(ev.detail));
  if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
    Web.on('viccs:ui:crosshair:state', applyState);
    Web.on('viccs:ui:crosshair:feedback', applyFeedback);
  }

  renderPresetList();
  renderControls();
  renderPreview();
  try { if (typeof callEvent === 'function') callEvent('ready', '{}'); } catch (_) {}
})();

