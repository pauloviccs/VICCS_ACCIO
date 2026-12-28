(function () {
  'use strict';

  const emitHost = (eventName, payload) => {
    try {
      if (typeof callEvent === 'function') {
        callEvent(eventName, JSON.stringify(payload !== undefined ? payload : {}));
        return true;
      }
    } catch (_) {}
    return false;
  };

  const SPELL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/spells';
  const SPELL_ICON_FILE_MAP = Object.freeze({
    arrestomomentum: 'arresto_momentum.png',
    expectopatronum: 'expectopatronum.png',
  });

  const SPELL_PHONETIC_HINTS = Object.freeze({
    accio: 'Á-cio',
    arrestomomentum: 'a-RÊS-to mo-MEN-tum',
    avadakedavra: 'a-VA-da que-DA-vra',
    bombarda: 'bom-BAR-da',
    confringo: 'con-FRIN-go',
    crucio: 'CRÚ-cio',
    depulso: 'de-PUL-so',
    descendo: 'de-SEN-do',
    diffindo: 'di-FIN-do',
    disillusionment: 'de-si-lu-ZÃO',
    expelliarmus: 'ex-pe-li-AR-mus',
    expulso: 'ex-PUL-so',
    flipendo: 'fli-PEN-do',
    glacius: 'GLÁ-cius',
    imperius: 'im-PÉ-rius',
    incendio: 'in-SÊN-dio',
    levioso: 'le-vi-Ó-so',
    lumos: 'LU-mus',
    petrificus: 'pe-TRI-fi-cus to-TA-lus',
    protego: 'pro-TÊ-go',
    reparo: 're-PA-ro',
    revelio: 're-VÉ-lio',
    wingardium: 'uin-GAR-dium le-vi-Ó-za',
  });

  function resolvePhoneticHint(slot) {
    const key = String(slot?.spellId || slot?.speechId || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    return SPELL_PHONETIC_HINTS[key] || '';
  }

  function resolveSpellIcon(slot) {
    if (slot && typeof slot.iconUrl === 'string' && slot.iconUrl.trim()) return slot.iconUrl.trim();
    const raw = String(slot?.spellId || slot?.speechId || '').trim().toLowerCase();
    if (!raw) return '';
    if (SPELL_ICON_FILE_MAP[raw]) return `${SPELL_ICON_BASE}/${SPELL_ICON_FILE_MAP[raw]}`;
    const safe = raw.replace(/[^a-z0-9_]/g, '');
    return safe ? `${SPELL_ICON_BASE}/${safe}.png` : '';
  }

  function formatPttLabel(raw) {
    const k = String(raw || 'v').trim().toLowerCase();
    if (k === 'mouse4') return 'Mouse 4';
    if (k === 'mouse5') return 'Mouse 5';
    if (k === 'mouse3') return 'Mouse 3';
    if (k === 'capslock') return 'Caps Lock';
    if (k === 'space') return 'Espaço';
    return k.toUpperCase();
  }

  function keyFromKeyboardEvent(ev) {
    if (!ev) return '';
    const code = String(ev.code || '');
    const key = String(ev.key || '').toLowerCase();
    if (code.startsWith('Key') && code.length === 4) return code.slice(3).toLowerCase();
    if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
    if (/^F([1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
    if (code === 'CapsLock') return 'capslock';
    if (code === 'Space' || key === ' ') return 'space';
    if (code === 'Tab') return 'tab';
    if (code === 'Escape') return 'escape';
    if (code === 'ShiftLeft') return 'lshift';
    if (code === 'ShiftRight') return 'rshift';
    if (code === 'ControlLeft') return 'lctrl';
    if (code === 'ControlRight') return 'rctrl';
    if (code === 'AltLeft') return 'lalt';
    if (code === 'AltRight') return 'ralt';
    if (/^[a-z0-9]$/.test(key)) return key;
    if (/^f([1-9]|1[0-2])$/.test(key)) return key;
    return '';
  }

  function keyFromMouseEvent(ev) {
    if (!ev || typeof ev.button !== 'number') return '';
    if (ev.button === 3) return 'mouse4';
    if (ev.button === 4) return 'mouse5';
    if (ev.button === 1) return 'mouse3';
    if (ev.button === 0) return 'mouse1';
    if (ev.button === 2) return 'mouse2';
    return '';
  }

  const DEFAULT_MIC_NOTE = 'Em silêncio — o nível aparece enquanto o microfone transmite.';

  const els = {
    overlay: document.getElementById('voiceOverlay'),
    eyebrow: document.getElementById('voiceEyebrow'),
    modeBadge: document.getElementById('modeBadge'),
    refreshBtn: document.getElementById('refreshBtn'),
    closeBtn: document.getElementById('closeBtn'),
    micFallbackBanner: document.getElementById('micFallbackBanner'),
    pttConflictBanner: document.getElementById('pttConflictBanner'),
    stepMic: document.getElementById('stepMic'),
    stepMicSub: document.getElementById('stepMicSub'),
    stepPtt: document.getElementById('stepPtt'),
    stepPttSub: document.getElementById('stepPttSub'),
    stepSpells: document.getElementById('stepSpells'),
    stepSpellsSub: document.getElementById('stepSpellsSub'),
    speechDot: document.getElementById('speechDot'),
    speechStatus: document.getElementById('speechStatus'),
    pttKeycap: document.getElementById('pttKeycap'),
    pttChangeBtn: document.getElementById('pttChangeBtn'),
    pttPill: document.getElementById('pttPill'),
    wandPill: document.getElementById('wandPill'),
    listenPill: document.getElementById('listenPill'),
    gateHint: document.getElementById('gateHint'),
    micSelect: document.getElementById('micSelect'),
    micTestBtn: document.getElementById('micTestBtn'),
    micMode: document.getElementById('micMode'),
    micActiveLabel: document.getElementById('micActiveLabel'),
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
    practiceResetBtn: document.getElementById('practiceResetBtn'),
    practiceVerdict: document.getElementById('practiceVerdict'),
  };

  let practiceActive = false;
  let micTestActive = false;
  let capturingPtt = false;
  let cleanupCapture = null;
  let lastDevicesKey = '';
  let lastSlotsKey = '';
  let lastPttLabel = 'V';

  function formatRuntimeEyebrow(runtimeVersion) {
    const ver = typeof runtimeVersion === 'string' ? runtimeVersion.trim() : '';
    return ver ? `Sintonia Vocal Local · ArcaneMP ${ver}` : 'Sintonia Vocal Local';
  }

  function formatTransmitMode(mode) {
    if (mode === 'pushToTalk') return 'Apertar para falar';
    if (mode === 'voiceActivity') return 'Ativação por voz';
    return 'Sintonia direta';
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

  function stopPttCapture() {
    const wasCapturing = capturingPtt;
    capturingPtt = false;
    if (typeof cleanupCapture === 'function') {
      cleanupCapture();
      cleanupCapture = null;
    }
    if (wasCapturing) emitHost('viccs:voice:ui:pttCapturing', { active: false });
    if (els.pttChangeBtn) {
      els.pttChangeBtn.textContent = 'Alterar';
      els.pttChangeBtn.classList.remove('is-active');
    }
    if (els.gateHint) {
      els.gateHint.textContent = `Segure ${lastPttLabel} com a varinha sacada para conjurar.`;
    }
  }

  function startPttCapture() {
    if (capturingPtt) {
      stopPttCapture();
      return;
    }
    capturingPtt = true;
    emitHost('viccs:voice:ui:clearPttError', {});
    emitHost('viccs:voice:ui:pttCapturing', { active: true });
    if (els.pttChangeBtn) {
      els.pttChangeBtn.textContent = 'Cancelar';
      els.pttChangeBtn.classList.add('is-active');
    }
    if (els.gateHint) {
      els.gateHint.textContent = 'Pressione uma tecla ou botão lateral do mouse… (Esc cancela)';
    }

    const onKeyDown = (ev) => {
      if (!capturingPtt) return;
      ev.preventDefault();
      ev.stopPropagation();
      const captured = keyFromKeyboardEvent(ev);
      if (captured === 'escape') {
        stopPttCapture();
        return;
      }
      if (captured) {
        stopPttCapture();
        emitHost('viccs:voice:ui:setPttKey', { pttKey: captured });
      }
    };
    const onMouseDown = (ev) => {
      if (!capturingPtt || ev.target === els.pttChangeBtn) return;
      ev.preventDefault();
      ev.stopPropagation();
      const captured = keyFromMouseEvent(ev);
      if (captured) {
        stopPttCapture();
        emitHost('viccs:voice:ui:setPttKey', { pttKey: captured });
      }
    };
    const onContextMenu = (ev) => {
      if (!capturingPtt) return;
      ev.preventDefault();
      ev.stopPropagation();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('contextmenu', onContextMenu, true);
    cleanupCapture = () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('contextmenu', onContextMenu, true);
    };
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

  function getDisplayedSpells(state) {
    const voiceList = Array.isArray(state?.voiceSpells) ? state.voiceSpells : [];
    if (voiceList.length > 0) {
      return [...voiceList].sort((a, b) => {
        const al = a?.learned === true ? 1 : 0;
        const bl = b?.learned === true ? 1 : 0;
        if (al !== bl) return bl - al;
        const ae = Number.isInteger(Number(a?.slotIndex)) && a.slotIndex !== null ? Number(a.slotIndex) : 99;
        const be = Number.isInteger(Number(b?.slotIndex)) && b.slotIndex !== null ? Number(b.slotIndex) : 99;
        if (ae !== be) return ae - be;
        return String(a?.name || a?.speechId || '').localeCompare(String(b?.name || b?.speechId || ''));
      });
    }
    return Array.isArray(state?.slots) ? state.slots.slice(0, 4) : [];
  }

  function renderSlots(slots, activeTarget, voiceSpells = null) {
    if (!els.slotsGrid) return;
    const usingVoiceList = Array.isArray(voiceSpells) && voiceSpells.length > 0;
    const list = usingVoiceList
      ? getDisplayedSpells({ voiceSpells, slots })
      : (Array.isArray(slots) ? slots.slice(0, 4) : []);
    const count = usingVoiceList ? list.length : 4;
    const slotsKey = [
      usingVoiceList ? 'v' : 's',
      activeTarget || '',
      ...Array.from({ length: count }, (_, i) => {
        const s = list[i] || {};
        return `${i}:${s.spellId || ''}:${s.speechId || ''}:${s.learned !== false ? 1 : 0}:${s.equipped ? 1 : 0}:${s.slotIndex ?? '-'}:${s.nativeCastable !== false ? 1 : 0}:${s.calibrationHits || 0}:${s.calibrationTarget || 3}:${s.calibrated ? 1 : 0}`;
      }),
    ].join('|');
    if (slotsKey === lastSlotsKey) return;
    lastSlotsKey = slotsKey;
    els.slotsGrid.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const s = list[i] || { slotIndex: usingVoiceList ? null : i, spellId: null };
      const hasSpell = Boolean(s.spellId);
      const isEquippable = s.nativeCastable !== false;
      const isLearned = hasSpell && s.learned !== false;
      const supported = hasSpell && isEquippable && Boolean(s.speechId) && isLearned;
      const isLockedUnlearned = hasSpell && isEquippable && Boolean(s.speechId) && !isLearned;
      const target = Math.max(1, Number(s.calibrationTarget) || 3);
      const hits = Math.max(0, Math.min(target, Math.trunc(Number(s.calibrationHits) || 0)));
      const isListeningThis = Boolean(supported && activeTarget && s.speechId && activeTarget === s.speechId);
      const hasSlotIdx = s.slotIndex !== null && s.slotIndex !== undefined && Number.isInteger(Number(s.slotIndex)) && Number(s.slotIndex) >= 0;
      const isEquipped = usingVoiceList ? Boolean(s.equipped && hasSlotIdx) : hasSlotIdx;
      const calLbl = String(s.calibrationLabel || (hits >= target ? 'Calibrado' : (hits > 0 ? `${hits}/${target}` : 'Não calibrado')));
      const iconUrl = resolveSpellIcon(s);

      const card = document.createElement('article');
      card.className = `slot-item${supported ? ' is-supported' : ''}${isLockedUnlearned ? ' is-locked' : ''}${supported && s.calibrated ? ' is-calibrated' : ''}${isListeningThis ? ' is-listening' : ''}${!hasSpell ? ' is-empty' : ''}`;

      const hero = document.createElement('div');
      hero.className = 'card-hero';
      const ring = document.createElement('div');
      ring.className = `spell-ring${supported && s.calibrated ? ' is-done' : ''}${isListeningThis ? ' is-listening' : ''}${isLockedUnlearned ? ' is-locked' : ''}`;
      if (hasSpell && iconUrl) {
        const img = document.createElement('img');
        img.className = 'spell-icon';
        img.src = iconUrl;
        img.alt = String(s.name || s.spellId);
        img.addEventListener('error', () => {
          img.classList.add('hidden');
          ring.textContent = String(s.name || s.spellId).slice(0, 1).toUpperCase();
        });
        ring.appendChild(img);
      } else {
        ring.textContent = hasSpell ? String(s.name || s.spellId).slice(0, 1).toUpperCase() : String(i + 1);
      }

      const info = document.createElement('div');
      info.className = 'card-info';
      const top = document.createElement('div');
      top.className = 'slot-top';
      const idxEl = document.createElement('span');
      idxEl.className = `slot-index${isLockedUnlearned ? ' is-locked' : ''}`;
      idxEl.textContent = usingVoiceList
        ? (isEquipped ? `Espaço ${Number(s.slotIndex) + 1}` : (isLearned ? 'Grimório' : 'Bloqueado'))
        : `Espaço ${i + 1}`;
      top.appendChild(idxEl);

      if (supported) {
        const calBadge = document.createElement('span');
        calBadge.className = `cal-badge ${isListeningThis ? 'cal-mid' : calibrationClass(calLbl, s.calibrated)}`;
        calBadge.textContent = isListeningThis ? 'Ouvindo…' : calLbl;
        top.appendChild(calBadge);
      } else if (isLockedUnlearned) {
        const lockBadge = document.createElement('span');
        lockBadge.className = 'cal-badge cal-locked';
        lockBadge.textContent = 'Ainda não aprendido';
        top.appendChild(lockBadge);
      }
      info.appendChild(top);

      const nameEl = document.createElement('strong');
      nameEl.className = 'slot-name';
      nameEl.textContent = hasSpell ? (s.name || s.spellId) : 'Vazio';
      info.appendChild(nameEl);

      const phraseEl = document.createElement('span');
      const phoneticHint = supported ? resolvePhoneticHint(s) : '';
      phraseEl.className = `slot-phrase${phoneticHint ? ' is-phonetic' : ''}`;
      if (!hasSpell) phraseEl.textContent = 'Equipe um feitiço no Grimório';
      else if (!isEquippable) phraseEl.textContent = 'Usado de forma convencional';
      else if (!isLearned) {
        phraseEl.textContent = hits > 0
          ? `Ainda não aprendido (calibração preservada: ${hits}/${target})`
          : 'Ainda não aprendido';
      } else if (supported) {
        if (phoneticHint) {
          phraseEl.textContent = `Pronúncia: ${phoneticHint}`;
        } else {
          const phrases = Array.isArray(s.spokenPhrases) && s.spokenPhrases.length
            ? s.spokenPhrases.map((p) => `"${p}"`).join(' / ')
            : `"${s.speechId}"`;
          phraseEl.textContent = `Diga: ${phrases}`;
        }
      } else phraseEl.textContent = 'Sem encantamento de voz';
      info.appendChild(phraseEl);

      hero.appendChild(ring);
      hero.appendChild(info);
      card.appendChild(hero);

      if (supported) {
        const steps = document.createElement('div');
        steps.className = 'cal-steps';
        for (let k = 1; k <= target; k++) {
          const seg = document.createElement('span');
          seg.className = `cal-step-bar${hits >= k ? ' is-hit' : ''}${isListeningThis && k === hits + 1 ? ' is-pulse' : ''}`;
          steps.appendChild(seg);
        }
        card.appendChild(steps);

        const actions = document.createElement('div');
        actions.className = 'slot-actions';
        if (isListeningThis) {
          const missBtn = document.createElement('button');
          missBtn.type = 'button';
          missBtn.className = 'btn-ghost btn-sm';
          missBtn.textContent = 'Registrar falha';
          missBtn.setAttribute('aria-label', 'Registrar falha na tentativa atual');
          missBtn.addEventListener('click', () => {
            emitHost('viccs:voice:ui:practice', { active: false, miss: true, targetSpeechId: s.speechId });
          });
          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'btn-ghost btn-sm';
          cancelBtn.textContent = 'Cancelar';
          cancelBtn.addEventListener('click', () => {
            emitHost('viccs:voice:ui:practice', { active: false, targetSpeechId: s.speechId });
          });
          actions.appendChild(missBtn);
          actions.appendChild(cancelBtn);
        } else {
          const calBtn = document.createElement('button');
          calBtn.type = 'button';
          calBtn.className = s.calibrated ? 'btn-ghost btn-sm' : 'btn-gold btn-sm';
          calBtn.textContent = s.calibrated ? 'Testar novamente' : `Calibrar (${hits}/${target})`;
          calBtn.addEventListener('click', () => {
            practiceActive = true;
            if (els.practiceVerdict) {
              els.practiceVerdict.textContent = 'Ouvindo…';
              els.practiceVerdict.className = 'verdict verdict-listening';
            }
            lastSlotsKey = '';
            renderSlots(slots, s.speechId, voiceSpells);
            emitHost('viccs:voice:ui:practice', { active: true, targetSpeechId: s.speechId, targetSpellId: s.spellId || s.speechId });
          });
          actions.appendChild(calBtn);

          if (hits > 0) {
            const rstBtn = document.createElement('button');
            rstBtn.type = 'button';
            rstBtn.className = 'btn-ghost btn-sm';
            rstBtn.textContent = 'Zerar';
            rstBtn.addEventListener('click', () => {
              emitHost('viccs:voice:ui:calibrateReset', { speechId: s.speechId });
            });
            actions.appendChild(rstBtn);
          }
        }
        card.appendChild(actions);
      }

      els.slotsGrid.appendChild(card);
    }
  }

  function renderState(state) {
    if (!state || typeof state !== 'object') return;
    const isOpen = Boolean(state.open);
    els.overlay?.classList.toggle('hidden', !isOpen);
    if (!isOpen) {
      stopPttCapture();
      resetMicMeter();
    }

    if (els.eyebrow) els.eyebrow.textContent = formatRuntimeEyebrow(state.runtimeVersion);

    const isCast = state.mode === 'cast' && state.speechCastEnabled === true;
    els.modeBadge.textContent = isCast ? 'Conjuração Ativa' : 'Modo Treino';
    els.modeBadge.className = `badge ${isCast ? 'badge-cast' : 'badge-shadow'}`;

    const avail = state.speechAvailable === true;
    els.speechDot.className = `dot ${avail ? 'dot-on' : 'dot-off'}`;
    els.speechStatus.textContent = avail ? `Pronto (${state.supportedCount || 0})` : 'Repouso';

    if (els.micFallbackBanner) {
      if (state.mic?.deviceFallback === true) {
        const msg = (typeof state.mic.deviceFallbackMessage === 'string' && state.mic.deviceFallbackMessage.trim())
          ? state.mic.deviceFallbackMessage.trim()
          : `Microfone salvo não encontrado; usando "${state.mic.deviceLabel || state.mic.device || 'Padrão do sistema'}".`;
        els.micFallbackBanner.textContent = msg;
        els.micFallbackBanner.classList.remove('hidden');
      } else {
        els.micFallbackBanner.textContent = '';
        els.micFallbackBanner.classList.add('hidden');
      }
    }

    if (els.pttConflictBanner) {
      if (state.mic?.pttError) {
        els.pttConflictBanner.textContent = String(state.mic.pttError);
        els.pttConflictBanner.classList.remove('hidden');
      } else {
        els.pttConflictBanner.textContent = '';
        els.pttConflictBanner.classList.add('hidden');
      }
    }

    const pttLabel = state.mic?.pttLabel || formatPttLabel(state.mic?.pttKey);
    lastPttLabel = pttLabel;
    if (els.pttKeycap) els.pttKeycap.textContent = pttLabel;

    els.pttPill.textContent = state.pttHeld ? `${pttLabel} segurado` : `${pttLabel} solto`;
    els.pttPill.className = `gate-pill ${state.pttHeld ? 'is-on' : ''}`;
    els.wandPill.textContent = state.wandEquipped ? 'Varinha sacada' : 'Varinha guardada';
    els.wandPill.className = `gate-pill ${state.wandEquipped ? 'is-on' : ''}`;
    els.listenPill.textContent = state.isListening ? 'Escuta ativa' : 'Escuta: Off';
    els.listenPill.className = `gate-pill ${state.isListening ? 'is-listening' : ''}`;

    if (!capturingPtt && els.gateHint) {
      els.gateHint.textContent = state.practiceActive
        ? 'Calibração ativa: fale o encantamento (nunca conjura).'
        : `Segure ${pttLabel} com a varinha sacada para conjurar.`;
    }

    const displayList = getDisplayedSpells(state);
    const supportedSlots = displayList.filter((s) => s && s.spellId && s.speechId && s.learned !== false && s.nativeCastable !== false);
    const calibratedCount = supportedSlots.filter((s) => s.calibrated).length;
    if (els.stepMic) {
      els.stepMic.className = `step-item${avail ? ' is-done' : ''}`;
      els.stepMicSub.textContent = avail ? (state.mic?.deviceFallback ? 'Alternativo' : 'Pronto') : 'Repouso';
    }
    if (els.stepPtt) {
      els.stepPtt.className = `step-item${state.pttHeld ? ' is-active' : ' is-done'}`;
      els.stepPttSub.textContent = `Tecla: ${pttLabel}`;
    }
    if (els.stepSpells) {
      const allCal = supportedSlots.length > 0 && calibratedCount === supportedSlots.length;
      els.stepSpells.className = `step-item${allCal ? ' is-done' : (state.practiceActive ? ' is-active' : '')}`;
      els.stepSpellsSub.textContent = supportedSlots.length ? `${calibratedCount}/${supportedSlots.length} calibrados` : 'Sem feitiços';
    }

    syncMicOptions(state.mic);
    els.micMode.textContent = `${formatTransmitMode(state.mic?.transmitMode)} · ${state.mic?.talking ? 'captando' : 'em silêncio'}`;
    if (els.micActiveLabel) {
      els.micActiveLabel.textContent = `Em uso: ${state.mic?.deviceLabel || state.mic?.device || 'Padrão do sistema'}`;
    }
    if (!isOpen || state.mic?.talking !== true) {
      resetMicMeter();
    } else {
      const pct = computeMicPercent(state.mic);
      els.levelBar.style.width = `${pct}%`;
      els.levelText.textContent = `Nível: ${pct}%`;
      if (els.levelTrack) els.levelTrack.setAttribute('aria-valuenow', String(pct));
    }
    if (els.micNote) {
      els.micNote.textContent = state.mic?.lastError
        ? `Erro: ${state.mic.lastError}`
        : (state.mic?.levelNote || DEFAULT_MIC_NOTE);
    }

    micTestActive = Boolean(state.mic?.testActive);
    if (els.micTestBtn) {
      els.micTestBtn.textContent = micTestActive ? 'Parar teste' : 'Testar nível';
      els.micTestBtn.classList.toggle('is-active', micTestActive);
    }

    els.slotSourceBadge.textContent = `origem: ${formatSlotSource(state.slotSource)}`;
    practiceActive = Boolean(state.practiceActive || state.calibration?.attemptActive || state.calibration?.state === 'listening');
    const activeTarget = practiceActive ? (state.calibration?.activeTarget || state.practiceTargetSpeechId || null) : null;
    renderSlots(state.slots, activeTarget, state.voiceSpells);

    const heard = state.lastHeard;
    if (heard && heard.id) {
      els.heardValue.textContent = heard.spellId && heard.spellId !== heard.id ? `${heard.id} → ${heard.spellId}` : heard.id;
      const flags = [heard.practice ? 'calibração' : (heard.cast ? 'conjurado' : 'apenas registro')];
      if (heard.fizzled) flags.push('falha arcana · reembolso');
      else if (heard.reason) flags.push(heard.reason);
      else flags.push(heard.accepted === false ? 'recusado' : 'ok');
      const manaVal = Number(heard.manaDebited ?? heard.debitedMana);
      if (Number.isFinite(manaVal) && manaVal > 0) flags.push(`mana: -${Math.round(manaVal)}`);
      const refundVal = typeof heard.refund === 'number'
        ? heard.refund
        : (heard.refund && typeof heard.refund === 'object' ? Number(heard.refund.refunded) : NaN);
      if (Number.isFinite(refundVal) && refundVal > 0) flags.push(`reembolso: +${Math.round(refundVal)} mana`);
      if (Number.isFinite(Number(heard.serverProcessedMs))) flags.push(`proc.: ${Math.round(Number(heard.serverProcessedMs))} ms`);
      els.heardMeta.textContent = flags.filter(Boolean).join(' · ');
      els.clientLatency.textContent = Number.isFinite(Number(heard.clientLatencyMs)) ? `${Math.round(Number(heard.clientLatencyMs))} ms` : '— ms';
      els.serverLatency.textContent = Number.isFinite(Number(heard.serverRttMs)) ? `${Math.round(Number(heard.serverRttMs))} ms` : '— ms';
    } else {
      els.heardValue.textContent = 'Aguardando voz...';
      els.heardMeta.textContent = 'Clique em Calibrar em um feitiço aprendido e fale 3 vezes. Calibrar nunca conjura nem gasta mana.';
      els.clientLatency.textContent = '— ms';
      els.serverLatency.textContent = '— ms';
    }

    els.creditBalance.textContent = `${Number(state.pendingRefundCredit) || 0} mana`;

    const calState = String(state.calibration?.state || '');
    const lastVerdict = state.calibration?.lastVerdict || null;
    if (practiceActive) {
      els.practiceVerdict.textContent = 'Ouvindo…';
      els.practiceVerdict.className = 'verdict verdict-listening';
    } else if (calState === 'not_heard') {
      els.practiceVerdict.textContent = 'Não foi ouvido';
      els.practiceVerdict.className = 'verdict verdict-no';
    } else if (calState === 'error') {
      els.practiceVerdict.textContent = 'Erro na leitura';
      els.practiceVerdict.className = 'verdict verdict-no';
    } else if (lastVerdict) {
      els.practiceVerdict.textContent = lastVerdict.recognized ? 'Reconhecido' : 'Não reconhecido';
      els.practiceVerdict.className = `verdict ${lastVerdict.recognized ? 'verdict-ok' : 'verdict-no'}`;
    } else {
      els.practiceVerdict.textContent = 'Pronto';
      els.practiceVerdict.className = 'verdict verdict-idle';
    }
  }

  els.closeBtn?.addEventListener('click', () => {
    stopPttCapture();
    resetMicMeter();
    emitHost('viccs:voice:ui:close');
  });
  els.refreshBtn?.addEventListener('click', () => emitHost('viccs:voice:ui:refresh'));
  els.micSelect?.addEventListener('change', () => {
    emitHost('viccs:voice:ui:setDevice', { device: els.micSelect.value || '' });
  });
  els.micTestBtn?.addEventListener('click', () => {
    emitHost('viccs:voice:ui:micTest', { active: !micTestActive });
  });
  els.pttChangeBtn?.addEventListener('click', () => startPttCapture());
  els.practiceResetBtn?.addEventListener('click', () => {
    emitHost('viccs:voice:ui:calibrateReset', {});
  });

  document.addEventListener('keydown', (e) => {
    if (capturingPtt) return;
    if (e.key === 'Escape' || e.key === 'F8') {
      e.preventDefault();
      resetMicMeter();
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
