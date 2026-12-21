(function () {
  'use strict';

  // Bridge real do ArcaneMP 1.19.3:
  //   UI -> Client: callEvent(eventName, JSON.stringify(payload))
  //   Client -> UI: window.addEventListener(eventName, (ev) => ev.detail)
  const emitHost = (eventName, payload) => {
    try {
      if (typeof callEvent === 'function') {
        callEvent(eventName, JSON.stringify(payload !== undefined ? payload : {}));
        return true;
      }
    } catch (_) {}
    return false;
  };

  const els = {
    overlay: document.getElementById('voiceOverlay'),
    modeBadge: document.getElementById('modeBadge'),
    refreshBtn: document.getElementById('refreshBtn'),
    closeBtn: document.getElementById('closeBtn'),
    speechDot: document.getElementById('speechDot'),
    speechStatus: document.getElementById('speechStatus'),
    speechHint: document.getElementById('speechHint'),
    pttPill: document.getElementById('pttPill'),
    wandPill: document.getElementById('wandPill'),
    listenPill: document.getElementById('listenPill'),
    gateHint: document.getElementById('gateHint'),
    micSelect: document.getElementById('micSelect'),
    micTestBtn: document.getElementById('micTestBtn'),
    micMode: document.getElementById('micMode'),
    micNote: document.getElementById('micNote'),
    levelBar: document.getElementById('levelBar'),
    levelText: document.getElementById('levelText'),
    levelTrack: document.querySelector('.level-track'),
    slotSourceBadge: document.getElementById('slotSourceBadge'),
    slotsGrid: document.getElementById('slotsGrid'),
    heardValue: document.getElementById('heardValue'),
    heardMeta: document.getElementById('heardMeta'),
    clientLatency: document.getElementById('clientLatency'),
    serverLatency: document.getElementById('serverLatency'),
    creditBalance: document.getElementById('creditBalance'),
    practiceSelect: document.getElementById('practiceSelect'),
    practiceBtn: document.getElementById('practiceBtn'),
    practiceMissBtn: document.getElementById('practiceMissBtn'),
    practiceResetBtn: document.getElementById('practiceResetBtn'),
    practiceVerdict: document.getElementById('practiceVerdict'),
  };

  let practiceActive = false;
  let micTestActive = false;
  let lastSupportedKey = '';
  let lastDevicesKey = '';

  function calibrationClass(label, calibrated) {
    if (calibrated || label === 'Calibrado') return 'cal-done';
    if (label && label.includes('/')) return 'cal-mid';
    return 'cal-none';
  }

  function syncMicOptions(mic) {
    if (!els.micSelect) return;
    const devices = Array.isArray(mic?.devices) ? mic.devices.filter(Boolean) : [];
    const current = String(mic?.device || '');
    const key = `${devices.join('|')}::${current}`;
    if (key === lastDevicesKey) return;
    lastDevicesKey = key;

    els.micSelect.innerHTML = '';
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = current ? 'Padrão do sistema' : 'Padrão do sistema (ativo)';
    els.micSelect.appendChild(defaultOpt);

    for (const dev of devices) {
      const opt = document.createElement('option');
      opt.value = dev;
      opt.textContent = dev;
      els.micSelect.appendChild(opt);
    }
    if (current && !devices.includes(current)) {
      const activeOpt = document.createElement('option');
      activeOpt.value = current;
      activeOpt.textContent = current;
      els.micSelect.appendChild(activeOpt);
    }
    els.micSelect.value = current;
    els.micSelect.disabled = mic?.canSelectDevice === false;
  }

  function syncPracticeOptions(list) {
    if (!els.practiceSelect) return;
    const ids = Array.isArray(list) ? list : [];
    const key = ids.join(',');
    if (key === lastSupportedKey) return;
    lastSupportedKey = key;
    const prev = els.practiceSelect.value;
    els.practiceSelect.innerHTML = '';
    const anyOpt = document.createElement('option');
    anyOpt.value = '';
    anyOpt.textContent = ids.length ? `Qualquer um dos ${ids.length} suportados` : 'Nenhum encantamento disponível';
    els.practiceSelect.appendChild(anyOpt);
    for (const id of ids) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = id;
      els.practiceSelect.appendChild(opt);
    }
    if (prev && ids.includes(prev)) els.practiceSelect.value = prev;
  }

  function renderSlots(slots) {
    if (!els.slotsGrid) return;
    els.slotsGrid.innerHTML = '';
    const list = Array.isArray(slots) ? slots.slice(0, 4) : [];
    for (let i = 0; i < 4; i++) {
      const s = list[i] || { slotIndex: i, spellId: null };
      const card = document.createElement('article');
      card.className = 'slot-item';

      const top = document.createElement('div');
      top.className = 'slot-top';
      const idxEl = document.createElement('span');
      idxEl.className = 'slot-index';
      idxEl.textContent = `Slot ${i + 1}`;
      top.appendChild(idxEl);

      if (s.spellId && s.speechId) {
        const calLbl = String(s.calibrationLabel || 'Não calibrado');
        const calBadge = document.createElement('span');
        calBadge.className = `cal-badge ${calibrationClass(calLbl, s.calibrated)}`;
        calBadge.textContent = calLbl;
        top.appendChild(calBadge);
      }
      card.appendChild(top);

      const nameEl = document.createElement('strong');
      nameEl.className = 'slot-name';
      nameEl.textContent = s.spellId ? (s.name || s.spellId) : 'Vazio';
      card.appendChild(nameEl);

      const phraseEl = document.createElement('span');
      phraseEl.className = 'slot-phrase';
      const statusEl = document.createElement('span');
      statusEl.className = 'slot-status';

      if (!s.spellId) {
        phraseEl.textContent = 'Sem feitiço equipado';
        statusEl.classList.add('empty');
        statusEl.textContent = 'Inativo';
      } else if (s.speechId) {
        card.classList.add('is-supported');
        const phrases = Array.isArray(s.spokenPhrases) && s.spokenPhrases.length
          ? s.spokenPhrases.map((p) => `"${p}"`).join(' / ')
          : `"${s.speechId}"`;
        phraseEl.textContent = `Diga: ${phrases}`;
        statusEl.classList.add('ok');
        statusEl.textContent = s.learned === false ? 'Não aprendido' : `Ouvível: ${s.speechId}`;
      } else {
        card.classList.add('is-unsupported');
        phraseEl.textContent = 'Ausente no Speech 1.19.3';
        statusEl.classList.add('no');
        statusEl.textContent = 'Não suportado';
      }

      card.appendChild(phraseEl);
      card.appendChild(statusEl);
      els.slotsGrid.appendChild(card);
    }
  }

  function renderState(state) {
    if (!state || typeof state !== 'object') return;
    els.overlay?.classList.toggle('hidden', !state.open);

    const isCast = state.mode === 'cast' && state.speechCastEnabled === true;
    els.modeBadge.textContent = isCast ? 'Conjuração Ativa' : 'Modo Sombra · cast: false';
    els.modeBadge.className = `badge ${isCast ? 'badge-cast' : 'badge-shadow'}`;

    const avail = state.speechAvailable === true;
    els.speechDot.className = `dot ${avail ? 'dot-on' : 'dot-off'}`;
    els.speechStatus.textContent = avail ? `Disponível (${state.supportedCount || 0} IDs)` : 'Indisponível';
    els.speechHint.textContent = avail
      ? 'Modelo local carregado no seu computador.'
      : (state.unavailableReason || 'Speech.isAvailable() retornou false.');

    els.pttPill.textContent = `PTT (${String(state.mic?.pttKey || 'v').toUpperCase()}): ${state.pttHeld ? 'Segurado' : 'Solto'}`;
    els.pttPill.className = `gate-pill ${state.pttHeld ? 'is-on' : ''}`;

    els.wandPill.textContent = `Varinha: ${state.wandEquipped ? 'Sacada' : 'Guardada'}`;
    els.wandPill.className = `gate-pill ${state.wandEquipped ? 'is-on' : ''}`;

    els.listenPill.textContent = state.isListening
      ? `Escuta: ${Array.isArray(state.activeListenIds) ? state.activeListenIds.length : 0} ID(s)`
      : 'Escuta: Off';
    els.listenPill.className = `gate-pill ${state.isListening ? 'is-listening' : ''}`;

    if (state.practiceActive) {
      els.gateHint.textContent = 'Calibração ativa: fale o encantamento para teste binário (não conjura).';
    } else if (state.isListening) {
      els.gateHint.textContent = `Ouvindo: ${(state.activeListenIds || []).join(', ')}`;
    } else {
      els.gateHint.textContent = 'Escuta só liga quando PTT está segurado E a varinha está sacada.';
    }

    syncMicOptions(state.mic);
    const modeLabel = state.mic?.transmitMode === 'pushToTalk'
      ? 'pushToTalk'
      : (state.mic?.transmitMode === 'voiceActivity' ? 'voiceActivity' : 'desconhecido');
    els.micMode.textContent = `${modeLabel} · ${state.mic?.talking ? 'transmitindo' : 'silêncio'}`;
    const pct = Math.round(Math.max(0, Math.min(1, Number(state.mic?.level) || 0)) * 100);
    els.levelBar.style.width = `${pct}%`;
    els.levelText.textContent = `Nível: ${pct}%`;
    if (els.levelTrack) els.levelTrack.setAttribute('aria-valuenow', String(pct));
    if (els.micNote) {
      els.micNote.textContent = state.mic?.lastError
        ? `Erro: ${state.mic.lastError}`
        : (state.mic?.levelNote || 'O ArcaneMP só reporta nível durante transmissão ativa.');
    }

    micTestActive = Boolean(state.mic?.testActive);
    if (els.micTestBtn) {
      els.micTestBtn.textContent = micTestActive ? 'Parar teste' : 'Testar nível';
      els.micTestBtn.classList.toggle('is-active', micTestActive);
    }

    els.slotSourceBadge.textContent = `fonte: ${state.slotSource || '—'}`;
    renderSlots(state.slots);
    syncPracticeOptions(state.supportedIncantations);

    const heard = state.lastHeard;
    if (heard && heard.id) {
      els.heardValue.textContent = heard.spellId && heard.spellId !== heard.id
        ? `${heard.id} -> ${heard.spellId}`
        : heard.id;
      const flags = [
        heard.practice ? 'calibração' : (heard.cast ? 'conjurado' : 'somente log'),
        heard.fizzled ? 'FIZZLE + reembolso' : (heard.reason || 'ok'),
      ].filter(Boolean);
      els.heardMeta.textContent = flags.join(' · ');
      els.clientLatency.textContent = Number.isFinite(Number(heard.clientLatencyMs)) ? `${Math.round(Number(heard.clientLatencyMs))} ms` : '— ms';
      els.serverLatency.textContent = Number.isFinite(Number(heard.serverRttMs)) ? `${Math.round(Number(heard.serverRttMs))} ms` : '— ms';
    } else {
      els.heardValue.textContent = 'Aguardando voz...';
      els.heardMeta.textContent = 'API nativa não expõe áudio, transcrição livre nem score/confiança.';
      els.clientLatency.textContent = '— ms';
      els.serverLatency.textContent = '— ms';
    }

    const credit = Number(state.pendingRefundCredit) || 0;
    els.creditBalance.textContent = `${credit} mana`;

    practiceActive = Boolean(state.practiceActive);
    els.practiceBtn.textContent = practiceActive ? 'Cancelar' : 'Iniciar tentativa';
    els.practiceBtn.classList.toggle('is-active', practiceActive);
    if (els.practiceMissBtn) {
      els.practiceMissBtn.classList.toggle('hidden', !practiceActive);
    }

    const lastVerdict = state.calibration?.lastVerdict || null;
    if (practiceActive) {
      els.practiceVerdict.textContent = 'Aguardando fala...';
      els.practiceVerdict.className = 'verdict verdict-idle';
    } else if (lastVerdict) {
      els.practiceVerdict.textContent = lastVerdict.recognized ? 'Reconhecido' : 'Não reconhecido';
      els.practiceVerdict.className = `verdict ${lastVerdict.recognized ? 'verdict-ok' : 'verdict-no'}`;
    } else {
      els.practiceVerdict.textContent = '—';
      els.practiceVerdict.className = 'verdict verdict-idle';
    }
  }

  els.closeBtn?.addEventListener('click', () => emitHost('viccs:voice:ui:close'));
  els.refreshBtn?.addEventListener('click', () => emitHost('viccs:voice:ui:refresh'));
  els.micSelect?.addEventListener('change', () => {
    emitHost('viccs:voice:ui:setDevice', { device: els.micSelect.value || '' });
  });
  els.micTestBtn?.addEventListener('click', () => {
    emitHost('viccs:voice:ui:micTest', { active: !micTestActive });
  });
  els.practiceBtn?.addEventListener('click', () => {
    const next = !practiceActive;
    emitHost('viccs:voice:ui:practice', {
      active: next,
      targetSpeechId: els.practiceSelect?.value || null,
    });
  });
  els.practiceMissBtn?.addEventListener('click', () => {
    emitHost('viccs:voice:ui:practice', {
      active: false,
      miss: true,
      targetSpeechId: els.practiceSelect?.value || null,
    });
  });
  els.practiceResetBtn?.addEventListener('click', () => {
    emitHost('viccs:voice:ui:calibrateReset', {
      speechId: els.practiceSelect?.value || null,
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'F8') {
      e.preventDefault();
      emitHost('viccs:voice:ui:close');
    }
  });

  window.addEventListener('viccs:voice:ui:state', (ev) => {
    try {
      const raw = ev && 'detail' in ev ? ev.detail : null;
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      renderState(data);
    } catch (_) {}
  });

  emitHost('viccs:voice:ui:ready');
})();
