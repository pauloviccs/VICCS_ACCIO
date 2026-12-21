(function () {
  'use strict';

  const host = typeof window !== 'undefined' && window.mafiahub ? window.mafiahub : null;
  const emitHost = (eventName, payload) => {
    try {
      if (host && typeof host.emit === 'function') {
        host.emit(eventName, payload !== undefined ? JSON.stringify(payload) : '{}');
      }
    } catch (_) {}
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
    micDevice: document.getElementById('micDevice'),
    micMode: document.getElementById('micMode'),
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
    practiceVerdict: document.getElementById('practiceVerdict'),
  };

  let practiceActive = false;
  let lastSupportedKey = '';

  function syncPracticeOptions(list) {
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
    els.slotsGrid.innerHTML = '';
    const list = Array.isArray(slots) ? slots.slice(0, 4) : [];
    for (let i = 0; i < 4; i++) {
      const s = list[i] || { slotIndex: i, spellId: null };
      const card = document.createElement('article');
      card.className = 'slot-item';

      const idxEl = document.createElement('span');
      idxEl.className = 'slot-index';
      idxEl.textContent = `Slot ${i + 1}`;
      card.appendChild(idxEl);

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
        statusEl.textContent = s.learned === false ? 'Não aprendido' : `Ouvível → ${s.speechId}`;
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
    els.overlay.classList.toggle('hidden', !state.open);

    const isCast = state.mode === 'cast' && state.speechCastEnabled === true;
    els.modeBadge.textContent = isCast ? 'Conjuração Ativa' : 'Modo Sombra · Só Log';
    els.modeBadge.className = `badge ${isCast ? 'badge-cast' : 'badge-shadow'}`;

    const avail = state.speechAvailable === true;
    els.speechDot.className = `dot ${avail ? 'dot-on' : 'dot-off'}`;
    els.speechStatus.textContent = avail ? `Disponível (${state.supportedCount || 0} IDs)` : 'Indisponível';
    els.speechHint.textContent = avail
      ? 'Modelo local carregado (nenhum áudio sai da máquina).'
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
      els.gateHint.textContent = 'Prática ativa: pronuncie o encantamento para teste binário.';
    } else if (state.isListening) {
      els.gateHint.textContent = `Ouvindo: ${state.activeListenIds.join(', ')}`;
    } else {
      els.gateHint.textContent = 'Escuta só liga quando PTT está segurado E a varinha está sacada.';
    }

    els.micDevice.textContent = state.mic?.device || 'Padrão do sistema';
    const modeLabel = state.mic?.transmitMode === 'pushToTalk'
      ? 'pushToTalk'
      : (state.mic?.transmitMode === 'voiceActivity' ? 'voiceActivity' : 'desconhecido');
    els.micMode.textContent = `${modeLabel} · ${state.mic?.talking ? 'transmitindo' : 'silêncio'}`;
    const pct = Math.round(Math.max(0, Math.min(1, Number(state.mic?.level) || 0)) * 100);
    els.levelBar.style.width = `${pct}%`;
    els.levelText.textContent = `Nível: ${pct}%`;
    if (els.levelTrack) els.levelTrack.setAttribute('aria-valuenow', String(pct));

    els.slotSourceBadge.textContent = `fonte: ${state.slotSource || '—'}`;
    renderSlots(state.slots);
    syncPracticeOptions(state.supportedIncantations);

    const heard = state.lastHeard;
    if (heard && heard.id) {
      els.heardValue.textContent = heard.spellId && heard.spellId !== heard.id
        ? `${heard.id} → ${heard.spellId}`
        : heard.id;
      const flags = [
        heard.practice ? 'prática' : (heard.cast ? 'conjurado' : 'somente log'),
        heard.fizzled ? 'FIZZLE + reembolso' : (heard.reason || 'ok'),
      ].filter(Boolean);
      els.heardMeta.textContent = flags.join(' · ');
      els.clientLatency.textContent = Number.isFinite(Number(heard.clientLatencyMs)) ? `${Math.round(Number(heard.clientLatencyMs))} ms` : '— ms';
      els.serverLatency.textContent = Number.isFinite(Number(heard.serverRttMs)) ? `${Math.round(Number(heard.serverRttMs))} ms` : '— ms';
    } else {
      els.heardValue.textContent = 'Aguardando voz…';
      els.heardMeta.textContent = 'API nativa não expõe áudio, transcrição livre nem score/confiança.';
      els.clientLatency.textContent = '— ms';
      els.serverLatency.textContent = '— ms';
    }

    const credit = Number(state.pendingRefundCredit) || 0;
    els.creditBalance.textContent = `${credit} mana`;

    practiceActive = Boolean(state.practiceActive);
    els.practiceBtn.textContent = practiceActive ? 'Encerrar Prática' : 'Iniciar Prática';
    els.practiceBtn.classList.toggle('is-active', practiceActive);

    if (heard && heard.practice) {
      if (heard.recognized) {
        els.practiceVerdict.textContent = 'Reconhecido';
        els.practiceVerdict.className = 'verdict verdict-ok';
      } else {
        els.practiceVerdict.textContent = 'Não reconhecido';
        els.practiceVerdict.className = 'verdict verdict-no';
      }
    } else if (practiceActive) {
      els.practiceVerdict.textContent = 'Aguardando…';
      els.practiceVerdict.className = 'verdict verdict-idle';
    } else {
      els.practiceVerdict.textContent = '—';
      els.practiceVerdict.className = 'verdict verdict-idle';
    }
  }

  els.closeBtn.addEventListener('click', () => emitHost('viccs:voice:ui:close'));
  els.refreshBtn.addEventListener('click', () => emitHost('viccs:voice:ui:refresh'));
  els.practiceBtn.addEventListener('click', () => {
    const next = !practiceActive;
    emitHost('viccs:voice:ui:practice', {
      active: next,
      targetSpeechId: els.practiceSelect.value || null,
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'F8') {
      emitHost('viccs:voice:ui:close');
    }
  });

  if (host && typeof host.on === 'function') {
    host.on('viccs:voice:ui:state', (raw) => {
      try {
        renderState(typeof raw === 'string' ? JSON.parse(raw) : raw);
      } catch (_) {}
    });
    emitHost('viccs:voice:ui:ready');
  }
})();
