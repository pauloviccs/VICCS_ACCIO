(function () {
  'use strict';

  // Bridge real do ArcaneMP:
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
    eyebrow: document.getElementById('voiceEyebrow'),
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
    micFallbackBanner: document.getElementById('micFallbackBanner'),
    micSelect: document.getElementById('micSelect'),
    micActiveLabel: document.getElementById('micActiveLabel'),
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

  const DEFAULT_FALLBACK_MSG = 'O microfone salvo não está disponível no momento. Usando o dispositivo substituto automaticamente.';
  const DEFAULT_MIC_NOTE = 'O nível sobe apenas enquanto o microfone estiver captando sua voz.';

  let practiceActive = false;
  let micTestActive = false;
  let lastSupportedKey = '';
  let lastDevicesKey = '';

  function formatRuntimeEyebrow(runtimeVersion) {
    const ver = typeof runtimeVersion === 'string' ? runtimeVersion.trim() : '';
    return ver ? `Sintonia Vocal Local · ArcaneMP ${ver}` : 'Sintonia Vocal Local';
  }

  function formatTransmitMode(mode) {
    if (mode === 'pushToTalk') return 'Apertar para falar';
    if (mode === 'voiceActivity') return 'Ativação por voz';
    return 'Modo indefinido';
  }

  function formatSlotSource(source) {
    if (source === 'hotbar' || source === 'viccs-spells') return 'grimório equipado';
    if (source === 'loadout' || source === 'hmp-spells') return 'espaços equipados';
    if (source === 'cache') return 'memória local';
    if (source === 'server') return 'servidor';
    if (source === 'pending_session') return 'aguardando sessão';
    if (source === 'unavailable') return 'indisponível';
    return source ? String(source) : '—';
  }

  function computeMicPercent(mic) {
    if (!mic || mic.talking !== true) return 0;
    return Math.round(Math.max(0, Math.min(1, Number(mic.level) || 0)) * 100);
  }

  function resetMicMeter() {
    if (els.levelBar) els.levelBar.style.width = '0%';
    if (els.levelText) els.levelText.textContent = 'Nível: 0%';
    if (els.levelTrack) els.levelTrack.setAttribute('aria-valuenow', '0');
  }

  function calibrationClass(label, calibrated) {
    if (calibrated || label === 'Calibrado') return 'cal-done';
    if (label && label.includes('/')) return 'cal-mid';
    return 'cal-none';
  }

  function syncMicOptions(mic) {
    if (!els.micSelect) return;
    const devices = Array.isArray(mic?.devices) ? mic.devices.filter(Boolean) : [];
    const current = String(mic?.device || '');
    const disabled = mic?.canSelectDevice === false;
    const key = `${devices.join('|')}::${current}::${disabled}`;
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
    els.micSelect.disabled = disabled;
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

  function renderSlots(slots, activeTarget) {
    if (!els.slotsGrid) return;
    els.slotsGrid.innerHTML = '';
    const list = Array.isArray(slots) ? slots.slice(0, 4) : [];
    for (let i = 0; i < 4; i++) {
      const s = list[i] || { slotIndex: i, spellId: null };
      const isListeningThis = Boolean(activeTarget && s.speechId && activeTarget === s.speechId);
      const card = document.createElement('article');
      card.className = 'slot-item';
      if (isListeningThis) card.classList.add('is-listening');

      const top = document.createElement('div');
      top.className = 'slot-top';
      const idxEl = document.createElement('span');
      idxEl.className = 'slot-index';
      idxEl.textContent = `Espaço ${i + 1}`;
      top.appendChild(idxEl);

      if (s.spellId && s.speechId) {
        const calLbl = String(s.calibrationLabel || 'Não calibrado');
        const calBadge = document.createElement('span');
        calBadge.className = isListeningThis
          ? 'cal-badge cal-listening'
          : `cal-badge ${calibrationClass(calLbl, s.calibrated)}`;
        calBadge.textContent = isListeningThis ? 'Ouvindo…' : calLbl;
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
        if (isListeningThis) {
          statusEl.classList.add('listening');
          statusEl.textContent = 'Ouvindo…';
        } else {
          statusEl.classList.add('ok');
          statusEl.textContent = s.learned === false ? 'Não aprendido' : 'Pronto para voz';
        }
      } else {
        card.classList.add('is-unsupported');
        phraseEl.textContent = 'Fora do repertório vocal atual';
        statusEl.classList.add('no');
        statusEl.textContent = 'Não suportado';
      }

      card.appendChild(phraseEl);
      card.appendChild(statusEl);
      els.slotsGrid.appendChild(card);
    }
  }

  function renderVerdict(isListening, calState, lastVerdict) {
    if (!els.practiceVerdict) return;
    if (isListening || calState === 'listening') {
      els.practiceVerdict.textContent = 'Ouvindo…';
      els.practiceVerdict.className = 'verdict verdict-listening';
    } else if (calState === 'recognized' || (lastVerdict && lastVerdict.recognized === true)) {
      els.practiceVerdict.textContent = 'Reconhecido';
      els.practiceVerdict.className = 'verdict verdict-ok';
    } else if (calState === 'not_heard') {
      els.practiceVerdict.textContent = 'Não foi ouvido';
      els.practiceVerdict.className = 'verdict verdict-no';
    } else if (calState === 'error') {
      els.practiceVerdict.textContent = 'Erro na leitura';
      els.practiceVerdict.className = 'verdict verdict-no';
    } else if (lastVerdict && lastVerdict.recognized === false) {
      els.practiceVerdict.textContent = 'Não reconhecido';
      els.practiceVerdict.className = 'verdict verdict-no';
    } else {
      els.practiceVerdict.textContent = '—';
      els.practiceVerdict.className = 'verdict verdict-idle';
    }
  }

  function renderState(state) {
    if (!state || typeof state !== 'object') return;
    const isOpen = Boolean(state.open);
    els.overlay?.classList.toggle('hidden', !isOpen);

    if (els.eyebrow) {
      els.eyebrow.textContent = formatRuntimeEyebrow(state.runtimeVersion);
    }

    const isCast = state.mode === 'cast' && state.speechCastEnabled === true;
    els.modeBadge.textContent = isCast ? 'Conjuração Ativa' : 'Modo Treino';
    els.modeBadge.className = `badge ${isCast ? 'badge-cast' : 'badge-shadow'}`;

    const avail = state.speechAvailable === true;
    const count = Number(state.supportedCount) || 0;
    els.speechDot.className = `dot ${avail ? 'dot-on' : 'dot-off'}`;
    els.speechStatus.textContent = avail ? `Disponível (${count} encantamentos)` : 'Indisponível';
    els.speechHint.textContent = avail
      ? 'Modelo local carregado no seu computador.'
      : (state.unavailableReason || 'Reconhecimento local indisponível neste ambiente.');

    const keyLabel = String(state.mic?.pttKey || 'v').toUpperCase();
    els.pttPill.textContent = `Tecla (${keyLabel}): ${state.pttHeld ? 'Segurada' : 'Solta'}`;
    els.pttPill.className = `gate-pill ${state.pttHeld ? 'is-on' : ''}`;

    els.wandPill.textContent = `Varinha: ${state.wandEquipped ? 'Sacada' : 'Guardada'}`;
    els.wandPill.className = `gate-pill ${state.wandEquipped ? 'is-on' : ''}`;

    const activeIds = Array.isArray(state.activeListenIds) ? state.activeListenIds : [];
    els.listenPill.textContent = state.isListening
      ? `Escuta: ${activeIds.length} encantamento(s)`
      : 'Escuta: Repouso';
    els.listenPill.className = `gate-pill ${state.isListening ? 'is-listening' : ''}`;

    practiceActive = Boolean(state.practiceActive || state.calibration?.attemptActive);
    if (practiceActive) {
      els.gateHint.textContent = 'Ouvindo… fale o encantamento para teste binário (não conjura).';
    } else if (state.isListening) {
      els.gateHint.textContent = `Ouvindo: ${activeIds.join(', ')}`;
    } else {
      els.gateHint.textContent = `Escuta só liga quando a tecla (${keyLabel}) está segurada e a varinha está sacada.`;
    }

    syncMicOptions(state.mic);
    const modeLabel = formatTransmitMode(state.mic?.transmitMode);
    els.micMode.textContent = `${modeLabel} · ${state.mic?.talking ? 'captando' : 'em silêncio'}`;

    const activeDeviceLabel = String(state.mic?.deviceLabel || state.mic?.device || 'Padrão do sistema');
    if (els.micActiveLabel) {
      els.micActiveLabel.textContent = `Em uso: ${activeDeviceLabel}`;
    }

    if (els.micFallbackBanner) {
      const hasFallback = state.mic?.deviceFallback === true;
      els.micFallbackBanner.classList.toggle('hidden', !hasFallback);
      els.micFallbackBanner.textContent = hasFallback
        ? String(state.mic?.deviceFallbackMessage || DEFAULT_FALLBACK_MSG)
        : '';
    }

    if (!isOpen) {
      resetMicMeter();
      micTestActive = false;
    } else {
      const pct = computeMicPercent(state.mic);
      els.levelBar.style.width = `${pct}%`;
      els.levelText.textContent = `Nível: ${pct}%`;
      if (els.levelTrack) els.levelTrack.setAttribute('aria-valuenow', String(pct));
      micTestActive = Boolean(state.mic?.testActive);
    }

    if (els.micNote) {
      els.micNote.textContent = state.mic?.lastError
        ? `Erro: ${state.mic.lastError}`
        : (state.mic?.levelNote || DEFAULT_MIC_NOTE);
    }

    if (els.micTestBtn) {
      els.micTestBtn.textContent = micTestActive ? 'Parar teste' : 'Testar nível';
      els.micTestBtn.classList.toggle('is-active', micTestActive);
    }

    els.slotSourceBadge.textContent = `origem: ${formatSlotSource(state.slotSource)}`;
    const activeTarget = practiceActive
      ? (state.calibration?.activeTarget || state.practiceTargetSpeechId || null)
      : null;
    renderSlots(state.slots, activeTarget);
    syncPracticeOptions(state.supportedIncantations);

    const heard = state.lastHeard;
    if (heard && heard.id) {
      els.heardValue.textContent = heard.spellId && heard.spellId !== heard.id
        ? `${heard.id} → ${heard.spellId}`
        : heard.id;
      const flags = [
        heard.practice ? 'calibração' : (heard.cast ? 'conjurado' : 'apenas registro'),
      ];
      if (heard.fizzled) {
        flags.push('falha arcana · reembolso');
      } else if (heard.reason) {
        flags.push(heard.reason);
      } else {
        flags.push(heard.accepted === false ? 'recusado' : 'ok');
      }
      const manaVal = Number(heard.manaDebited ?? heard.debitedMana);
      if (Number.isFinite(manaVal) && manaVal > 0) {
        flags.push(`mana: -${Math.round(manaVal)}`);
      }
      const refundVal = typeof heard.refund === 'number'
        ? heard.refund
        : (heard.refund && typeof heard.refund === 'object' ? Number(heard.refund.refunded) : NaN);
      if (Number.isFinite(refundVal) && refundVal > 0) {
        flags.push(`reembolso: +${Math.round(refundVal)} mana`);
      } else if (heard.refund === true && !heard.fizzled) {
        flags.push('reembolso aplicado');
      }
      if (Number.isFinite(Number(heard.serverProcessedMs))) {
        flags.push(`proc.: ${Math.round(Number(heard.serverProcessedMs))} ms`);
      }
      els.heardMeta.textContent = flags.filter(Boolean).join(' · ');
      els.clientLatency.textContent = Number.isFinite(Number(heard.clientLatencyMs))
        ? `${Math.round(Number(heard.clientLatencyMs))} ms`
        : '— ms';
      els.serverLatency.textContent = Number.isFinite(Number(heard.serverRttMs))
        ? `${Math.round(Number(heard.serverRttMs))} ms`
        : '— ms';
    } else {
      els.heardValue.textContent = 'Aguardando voz...';
      els.heardMeta.textContent = 'Reconhecimento local por correspondência fixa: não grava áudio nem envia sua voz para fora.';
      els.clientLatency.textContent = '— ms';
      els.serverLatency.textContent = '— ms';
    }

    const credit = Number(state.pendingRefundCredit) || 0;
    els.creditBalance.textContent = `${credit} mana`;

    els.practiceBtn.textContent = practiceActive ? 'Cancelar' : 'Iniciar tentativa';
    els.practiceBtn.classList.toggle('is-active', practiceActive);
    if (els.practiceMissBtn) {
      els.practiceMissBtn.classList.toggle('hidden', !practiceActive);
    }

    renderVerdict(practiceActive, state.calibration?.state || null, state.calibration?.lastVerdict || null);
  }

  function closePanel() {
    resetMicMeter();
    micTestActive = false;
    emitHost('viccs:voice:ui:close');
  }

  els.closeBtn?.addEventListener('click', closePanel);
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
      closePanel();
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
