'use strict';

(() => {
  for (const frame of document.querySelectorAll('[data-frame]')) {
    window.ViccsOrnaments?.injectFrameCorners?.(frame);
  }

  const listEl = document.getElementById('kbList');
  const emptyEl = document.getElementById('kbEmpty');
  const searchEl = document.getElementById('kbSearch');
  const categoriesEl = document.getElementById('kbCategories');
  const countPillEl = document.getElementById('kbCountPill');
  const alertEl = document.getElementById('kbAlert');
  const feedbackEl = document.getElementById('kbFeedback');
  const camModeEl = document.getElementById('kbCamMode');
  const camSupportNoteEl = document.getElementById('kbCamSupportNote');
  const camSliderEl = document.getElementById('kbCamSlider');
  const camSliderValEl = document.getElementById('kbCamSliderVal');
  const camPresetsEl = document.getElementById('kbCamPresets');
  const btnToggleCam = document.getElementById('kbBtnToggleCam');
  const btnResetAll = document.getElementById('kbBtnResetAll');
  const btnClose = document.getElementById('kbBtnClose');

  const CRITICAL_RESERVED = new Set(['escape', 'f9', 'mouse1', 'mouse2']);

  let items = [
    { id: 'voice-ptt', category: 'Voz', label: 'Falar (Push-to-Talk)', description: 'Ativa o microfone de proximidade e encantamentos por voz.', defaultKey: 'v', key: 'v', isCustom: false },
    { id: 'voice-tier-cycle', category: 'Voz', label: 'Alternar alcance de voz', description: 'Cicla entre Sussurro, Normal e Grito.', defaultKey: 'f3', key: 'f3', isCustom: false },
    { id: 'voice-self-mute', category: 'Voz', label: 'Silenciar microfone (Mute)', description: 'Liga/desliga seu próprio microfone.', defaultKey: 'f8', key: 'f8', isCustom: false },
    { id: 'voice-diagnostic', category: 'Voz', label: 'Diagnóstico de voz', description: 'Abre o painel de Sintonia Vocal e calibração.', defaultKey: 'f11', key: 'f11', isCustom: false },
    { id: 'camera-toggle-fp', category: 'Câmera', label: 'Alternar 1ª / 3ª pessoa', description: 'Alterna a câmera entre primeira e terceira pessoa.', defaultKey: 'f7', key: 'f7', isCustom: false },
    { id: 'spell-loadout-next', category: 'Feitiços', label: 'Próximo conjunto de feitiços', description: 'Avança para o próximo conjunto (I–IV).', defaultKey: 'x', key: 'x', isCustom: false },
    { id: 'spell-loadout-prev', category: 'Feitiços', label: 'Conjunto anterior de feitiços', description: 'Retorna ao conjunto anterior (IV–I).', defaultKey: 'u', key: 'u', isCustom: false },
    { id: 'talents-toggle', category: 'Interface', label: 'Abrir Talentos', description: 'Abre o painel de talentos do personagem.', defaultKey: 't', key: 't', isCustom: false },
  ];

  let cameraState = {
    supported: true,
    distanceSupported: true,
    firstPerson: false,
    distanceScale: 1.0,
  };

  let activeCategory = 'Todos';
  let searchQuery = '';
  let listeningActionId = null;
  let conflictActionId = null;
  let hasHydratedState = false;
  let readyRetryTimer = null;

  function clearReadyRetry() {
    if (readyRetryTimer) {
      clearTimeout(readyRetryTimer);
      readyRetryTimer = null;
    }
  }

  function normalizeVoicePttKey(raw) {
    return String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function applyVoicePttValue(rawKey) {
    const normalized = normalizeVoicePttKey(rawKey);
    if (!normalized || normalized === '—') return false;
    const pttItem = items.find((it) => it.id === 'voice-ptt');
    if (!pttItem) return false;
    pttItem.key = normalized;
    pttItem.isCustom = normalized !== normalizeVoicePttKey(pttItem.defaultKey || 'v');
    return true;
  }

  function emitServer(event, payload = {}) {
    try {
      if (typeof callEvent === 'function') {
        callEvent('action', JSON.stringify({ event, payload }));
      }
    } catch (_) {}
  }

  function formatKeyLabel(rawKey) {
    const k = String(rawKey ?? '').trim().toLowerCase().replace(/\s+/g, '');
    if (!k || k === '—') return '—';
    if (k === 'mouse4') return 'Mouse 4';
    if (k === 'mouse5') return 'Mouse 5';
    if (k === 'mouse3') return 'Mouse 3';
    if (k === 'capslock') return 'Caps Lock';
    if (k === 'space') return 'Espaço';
    return k.toUpperCase();
  }

  function showAlert(msg, kind = 'error') {
    if (!alertEl) return;
    if (!msg) {
      alertEl.classList.add('hidden');
      alertEl.textContent = '';
      return;
    }
    alertEl.textContent = String(msg);
    alertEl.classList.remove('hidden', 'is-ok');
    if (kind === 'ok') alertEl.classList.add('is-ok');
  }

  function setFeedback(msg) {
    if (feedbackEl) feedbackEl.textContent = String(msg || '');
  }

  function mapKeyboardEventToKeyName(ev) {
    const code = String(ev.code || '').toLowerCase();
    const key = String(ev.key || '').toLowerCase();

    if (code.startsWith('key') && code.length === 4) return code.slice(3);
    if (code.startsWith('digit') && code.length === 6) return code.slice(5);
    if (/^f([1-9]|1[0-2])$/.test(code)) return code;
    if (/^numpad[0-9]$/.test(code)) return code;

    const codeMap = {
      space: 'space',
      tab: 'tab',
      escape: 'escape',
      enter: 'enter',
      backspace: 'backspace',
      capslock: 'capslock',
      shiftleft: 'lshift',
      shiftright: 'rshift',
      controlleft: 'lctrl',
      controlright: 'rctrl',
      altleft: 'lalt',
      altright: 'ralt',
      insert: 'insert',
      delete: 'delete',
      home: 'home',
      end: 'end',
      pageup: 'pageup',
      pagedown: 'pagedown',
      arrowup: 'up',
      arrowdown: 'down',
      arrowleft: 'left',
      arrowright: 'right',
      minus: 'minus',
      equal: 'equals',
      bracketleft: 'leftbracket',
      bracketright: 'rightbracket',
      backslash: 'backslash',
      semicolon: 'semicolon',
      quote: 'quote',
      backquote: 'backquote',
      comma: 'comma',
      period: 'period',
      slash: 'slash',
      intlbackslash: 'intlbackslash',
      numpadadd: 'numpadadd',
      numpadsubtract: 'numpadsubtract',
      numpadmultiply: 'numpadmultiply',
      numpaddivide: 'numpaddivide',
      numpaddecimal: 'numpaddecimal',
      numpadenter: 'numpadenter',
    };
    if (codeMap[code]) return codeMap[code];
    if (/^[a-z0-9]$/.test(key)) return key;
    return '';
  }

  function applyCandidateKey(actionId, candidate) {
    if (!candidate) {
      showAlert('Tecla não suportada pela ArcaneMP 1.20.3.');
      return;
    }
    if (candidate === 'wheelup' || candidate === 'wheeldown') {
      showAlert('Rolagem do mouse (wheelup/wheeldown) não é aceita na ArcaneMP 1.20.3.');
      return;
    }
    if (CRITICAL_RESERVED.has(candidate)) {
      showAlert(`A tecla ${formatKeyLabel(candidate)} é protegida e não pode ser remapeada.`);
      return;
    }

    const conflict = items.find((it) => it.id !== actionId && String(it.key || '').toLowerCase() === candidate);
    if (conflict) {
      conflictActionId = actionId;
      showAlert(`Conflito detectado: ${formatKeyLabel(candidate)} já está vinculada a "${conflict.label}".`);
      renderList();
      return;
    }

    conflictActionId = null;
    listeningActionId = null;
    showAlert(`Solicitando alteração para ${formatKeyLabel(candidate)}...`, 'ok');
    const target = items.find((it) => it.id === actionId);
    if (target) {
      target.key = candidate;
      target.isCustom = candidate !== target.defaultKey;
    }
    emitServer('keybinds:set', { actionId, key: candidate });
    setFeedback(`Atalho atualizado para ${formatKeyLabel(candidate)}.`);
    renderList();
  }

  function renderCamera() {
    if (camModeEl) {
      camModeEl.textContent = cameraState.firstPerson ? '1ª Pessoa' : '3ª Pessoa';
    }
    if (btnToggleCam) {
      btnToggleCam.disabled = cameraState.supported === false;
      btnToggleCam.textContent = cameraState.supported === false
        ? '1ª Pessoa indisponível neste runtime'
        : (cameraState.firstPerson ? 'Voltar para 3ª Pessoa' : 'Alternar para 1ª Pessoa');
    }
    if (camSupportNoteEl) {
      camSupportNoteEl.textContent = cameraState.supported === false
        ? 'Camera.setFirstPerson não encontrado neste cliente.'
        : 'Alternância segura via Camera.setFirstPerson (1.20.3).';
    }
    const scale = Math.max(0.5, Math.min(4, Number(cameraState.distanceScale) || 1));
    if (camSliderEl) camSliderEl.value = String(scale);
    if (camSliderValEl) camSliderValEl.textContent = `${scale.toFixed(2)}x`;
    if (camPresetsEl) {
      for (const chip of camPresetsEl.querySelectorAll('.kb-chip[data-scale]')) {
        const s = Number(chip.dataset.scale);
        chip.classList.toggle('is-active', !cameraState.firstPerson && Math.abs(s - scale) < 0.04);
      }
    }
  }

  function renderList() {
    if (!listEl) return;
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (activeCategory !== 'Todos' && item.category !== activeCategory) return false;
      if (!q) return true;
      return `${item.label} ${item.description} ${item.category} ${item.key} ${formatKeyLabel(item.key)}`.toLowerCase().includes(q);
    });

    if (countPillEl) countPillEl.textContent = `${items.length} Ações`;
    listEl.innerHTML = '';
    if (emptyEl) emptyEl.classList.toggle('hidden', filtered.length > 0);

    let lastCat = '';
    for (const item of filtered) {
      if (activeCategory === 'Todos' && item.category !== lastCat) {
        lastCat = item.category;
        const head = document.createElement('div');
        head.className = 'kb-group-title';
        head.textContent = item.category;
        listEl.appendChild(head);
      }

      const row = document.createElement('div');
      row.className = 'kb-row';
      row.setAttribute('role', 'listitem');
      if (listeningActionId === item.id) row.classList.add('is-listening');
      if (conflictActionId === item.id) row.classList.add('is-conflict');

      const info = document.createElement('div');
      info.className = 'kb-row-info';
      const title = document.createElement('div');
      title.className = 'kb-row-title';
      title.textContent = item.label;
      const desc = document.createElement('div');
      desc.className = 'kb-row-desc';
      desc.textContent = item.description || '';
      info.append(title, desc);

      const bindBtn = document.createElement('button');
      bindBtn.type = 'button';
      bindBtn.className = 'kb-bind-btn';
      const displayKey = item.key || item.defaultKey;
      bindBtn.textContent = listeningActionId === item.id ? 'Pressione...' : formatKeyLabel(displayKey);
      bindBtn.title = 'Clique e pressione a nova tecla (Esc cancela)';
      bindBtn.addEventListener('click', () => {
        if (listeningActionId === item.id) {
          listeningActionId = null;
          setFeedback('Captura cancelada.');
        } else {
          listeningActionId = item.id;
          conflictActionId = null;
          showAlert('');
          setFeedback(`Capturando tecla para "${item.label}" — pressione uma tecla ou Mouse3–5 (ESC cancela).`);
        }
        renderList();
      });

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'kb-reset-one';
      resetBtn.textContent = 'Padrão';
      resetBtn.disabled = !item.isCustom;
      resetBtn.title = `Restaurar para ${formatKeyLabel(item.defaultKey)}`;
      resetBtn.addEventListener('click', () => {
        listeningActionId = null;
        conflictActionId = null;
        item.key = item.defaultKey;
        item.isCustom = false;
        emitServer('keybinds:reset', { actionId: item.id });
        showAlert(`"${item.label}" restaurado para ${formatKeyLabel(item.defaultKey)}.`, 'ok');
        renderList();
      });

      row.append(info, bindBtn, resetBtn);
      listEl.appendChild(row);
    }
  }

  function applyStatePayload(raw) {
    const data = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch (_) { return {}; } })() : (raw || {});
    const stateData = (data.state && typeof data.state === 'object') ? data.state : data;
    const topVoicePtt = normalizeVoicePttKey(
      stateData.voicePttKey ?? data.voicePttKey ?? stateData.pushToTalkKey ?? data.pushToTalkKey ?? '',
    );
    if (Array.isArray(stateData.items)) {
      hasHydratedState = true;
      clearReadyRetry();
      items = stateData.items.map((it) => {
        const next = { ...it };
        if (next.id === 'voice-ptt') {
          const itemKey = normalizeVoicePttKey(next.key);
          const resolved = itemKey || topVoicePtt || normalizeVoicePttKey(next.defaultKey || 'v');
          next.key = resolved;
          next.isCustom = resolved !== normalizeVoicePttKey(next.defaultKey || 'v');
        }
        return next;
      });
    } else if (topVoicePtt) {
      hasHydratedState = true;
      clearReadyRetry();
      applyVoicePttValue(topVoicePtt);
    }
    if (topVoicePtt) {
      applyVoicePttValue(topVoicePtt);
    }
    if (stateData.camera && typeof stateData.camera === 'object') {
      cameraState = { ...cameraState, ...stateData.camera };
    }
    const camReason = stateData.camera?.reason || data.reason || '';
    const camErrorMsg = camReason === 'director_cam_active'
      ? 'Saia da Director Cam (ESC) para usar Primeira Pessoa.'
      : (camReason === 'first_person_unsupported'
        ? 'Primeira Pessoa indisponível nesta versão do cliente.'
        : (camReason === 'set_first_person_failed'
          ? 'Falha ao alternar Primeira Pessoa neste cliente.'
          : ''));
    if (data.error || (data.ok === false && data.message)) {
      showAlert(data.error || data.message, 'error');
    } else if ((data.ok === false || stateData.camera?.ok === false) && camErrorMsg) {
      showAlert(camErrorMsg, 'error');
    } else if (data.message) {
      showAlert(data.message, 'ok');
    } else if (stateData.camera?.ok === true) {
      showAlert('');
    }
    renderList();
    renderCamera();
  }

  function applyVoicePttPayload(raw) {
    const data = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch (_) { return {}; } })() : (raw || {});
    const candidate = typeof raw === 'string' && !data.key && !data.voicePttKey && !data.pushToTalkKey
      ? raw
      : (data.voicePttKey ?? data.pushToTalkKey ?? data.key ?? '');
    if (applyVoicePttValue(candidate)) {
      hasHydratedState = true;
      clearReadyRetry();
      renderList();
    }
  }

  searchEl?.addEventListener('input', () => {
    searchQuery = searchEl.value || '';
    renderList();
  });

  categoriesEl?.addEventListener('click', (ev) => {
    const btn = ev.target?.closest?.('.kb-chip[data-cat]');
    if (!btn) return;
    activeCategory = btn.dataset.cat || 'Todos';
    for (const chip of categoriesEl.querySelectorAll('.kb-chip')) {
      const active = chip === btn;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-selected', String(active));
    }
    renderList();
  });

  btnToggleCam?.addEventListener('click', () => {
    emitServer('camera:toggleFirstPerson', {});
  });

  camPresetsEl?.addEventListener('click', (ev) => {
    const chip = ev.target?.closest?.('.kb-chip[data-scale]');
    if (!chip) return;
    const scale = Math.max(0.5, Math.min(4, Number(chip.dataset.scale) || 1));
    cameraState.firstPerson = false;
    cameraState.distanceScale = scale;
    emitServer('camera:setDistanceScale', { scale });
    renderCamera();
  });

  camSliderEl?.addEventListener('input', () => {
    const scale = Math.max(0.5, Math.min(4, Number(camSliderEl.value) || 1));
    cameraState.distanceScale = scale;
    if (camSliderValEl) camSliderValEl.textContent = `${scale.toFixed(2)}x`;
    emitServer('camera:setDistanceScale', { scale });
    renderCamera();
  });

  btnResetAll?.addEventListener('click', () => {
    listeningActionId = null;
    conflictActionId = null;
    for (const it of items) {
      it.key = it.defaultKey;
      it.isCustom = false;
    }
    emitServer('keybinds:resetAll', {});
    showAlert('Todos os atalhos foram restaurados para o padrão Accio.', 'ok');
    renderList();
  });

  btnClose?.addEventListener('click', () => {
    listeningActionId = null;
    emitServer('keybinds:close', {});
  });

  window.addEventListener('keydown', (ev) => {
    if (listeningActionId) {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        listeningActionId = null;
        setFeedback('Captura cancelada.');
        renderList();
        return;
      }
      applyCandidateKey(listeningActionId, mapKeyboardEventToKeyName(ev));
      return;
    }
    if (ev.key === 'Escape') {
      ev.preventDefault();
      emitServer('keybinds:close', {});
    }
  }, true);

  window.addEventListener('mousedown', (ev) => {
    if (!listeningActionId) return;
    if (ev.button === 0 || ev.button === 2) return;
    const btnMap = { 1: 'mouse3', 3: 'mouse4', 4: 'mouse5' };
    const mapped = btnMap[ev.button];
    if (!mapped) return;
    ev.preventDefault();
    applyCandidateKey(listeningActionId, mapped);
  }, true);

  window.addEventListener('wheel', () => {
    if (!listeningActionId) return;
    showAlert('Rolagem do mouse (wheelup/wheeldown) não é aceita na ArcaneMP 1.20.3.');
  }, { passive: true });

  window.addEventListener('viccs:ui:keybinds:state', (ev) => applyStatePayload(ev.detail));
  window.addEventListener('viccs:keybinds:voicePtt', (ev) => applyVoicePttPayload(ev.detail));
  if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
    Web.on('viccs:ui:keybinds:state', (payload) => applyStatePayload(payload));
    Web.on('viccs:keybinds:voicePtt', (payload) => applyVoicePttPayload(payload));
  }
  window.addEventListener('beforeunload', clearReadyRetry);

  renderList();
  renderCamera();
  emitServer('keybinds:ready', {});
  readyRetryTimer = setTimeout(() => {
    readyRetryTimer = null;
    if (!hasHydratedState) emitServer('keybinds:ready', {});
  }, 350);
})();
