(function () {
  const overlayEl = document.getElementById('spellOverlay');
  const modalEl = document.getElementById('spellModal');
  const dividerSlot = document.getElementById('spellDivider');
  const slotsRowEl = document.getElementById('slotsRow');
  const learnedGridEl = document.getElementById('learnedGrid');
  const countBadgeEl = document.getElementById('learnedCountBadge');
  const closeBtn = document.getElementById('closeBtn');

  if (window.ViccsOrnaments) {
    window.ViccsOrnaments.injectFrameCorners?.(modalEl);
    if (dividerSlot && !dividerSlot.querySelector('.divider')) {
      dividerSlot.appendChild(window.ViccsOrnaments.createDivider(''));
    }
  }

  let selectedSlotIndex = 0;
  let state = {
    open: false,
    learnedCount: 0,
    learned: [],
    slots: [],
  };

  function emitToClient(eventName, payload) {
    try {
      if (typeof callEvent === 'function') {
        callEvent(eventName, JSON.stringify(payload || {}));
      } else if (typeof Web !== 'undefined' && typeof Web.emit === 'function') {
        Web.emit(eventName, payload);
      }
    } catch (_) {}
  }

  function render() {
    if (state?.house && window.ViccsOrnaments?.applyHouseTheme) {
      window.ViccsOrnaments.applyHouseTheme(state.house);
    }
    overlayEl.classList.toggle('hidden', !state.open);
    countBadgeEl.textContent = `${state.learnedCount || 0} aprendido(s)`;

    slotsRowEl.innerHTML = '';
    const slots = Array.isArray(state.slots) ? state.slots : [];
    slots.forEach((slot, idx) => {
      const isExtraSlot = idx === 4;
      const isNativeSpell = !slot.empty && slot.spellId && slot.nativeCastable !== false;
      const requiresDiamondToggle = Boolean(isExtraSlot && isNativeSpell && (slot.nativeDiamondOnly || slot.isToggle));
      const isScriptedFallback = Boolean(isExtraSlot && isNativeSpell && !requiresDiamondToggle);
      const card = document.createElement('div');
      card.className = `slot-card${idx === selectedSlotIndex ? ' selected' : ''}${isExtraSlot ? ' is-extra-slot' : ''}${requiresDiamondToggle || isScriptedFallback ? ' has-warning' : ''}`;
      card.tabIndex = 0;
      card.addEventListener('click', () => {
        selectedSlotIndex = idx;
        render();
      });

      const num = document.createElement('span');
      num.className = 'slot-num';
      num.textContent = isExtraSlot ? `Espaço ${slot.slot || idx + 1} · Extra` : `Espaço ${slot.slot || idx + 1}`;
      card.appendChild(num);

      if (slot.empty || !slot.spellId) {
        const emptyLabel = document.createElement('span');
        emptyLabel.className = 'slot-name';
        emptyLabel.textContent = 'Vazio';
        card.appendChild(emptyLabel);
        if (isExtraSlot) {
          const hintBadge = document.createElement('span');
          hintBadge.className = 'slot-mode-badge';
          hintBadge.textContent = 'Efeito rápido / Custom';
          hintBadge.title = 'O espaço 5 não integra o diamante nativo (1–4). Feitiços customizados funcionam normalmente.';
          card.appendChild(hintBadge);
        }
      } else {
        const img = document.createElement('img');
        img.className = 'slot-icon';
        img.src = slot.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
        img.alt = slot.name || slot.spellId;
        img.onerror = () => {
          img.onerror = null;
          img.src = 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
        };
        card.appendChild(img);

        const nameEl = document.createElement('span');
        nameEl.className = 'slot-name';
        nameEl.textContent = slot.name || slot.spellId;
        card.appendChild(nameEl);

        const modeBadge = document.createElement('span');
        if (requiresDiamondToggle) {
          modeBadge.className = 'slot-mode-badge mode-blocked';
          modeBadge.textContent = 'Requer espaços 1–4';
          modeBadge.title = 'Luz/camuflagem nativa exige o diamante (espaços 1–4). Conjurar no 5 será recusado sem gastar mana.';
        } else if (isScriptedFallback) {
          modeBadge.className = 'slot-mode-badge mode-fallback';
          modeBadge.textContent = 'Slot 5: efeito rápido / sem mecânica nativa';
          modeBadge.title = 'Executa VFX/SFX/dano scriptado no espaço 5, sem física ou projétil nativo do diamante 1–4.';
        } else if (!isNativeSpell) {
          modeBadge.className = 'slot-mode-badge mode-custom';
          modeBadge.textContent = 'Custom';
          modeBadge.title = 'Feitiço customizado executado pelo servidor com VFX/SFX próprios.';
        } else {
          modeBadge.className = 'slot-mode-badge mode-native';
          modeBadge.textContent = 'Nativo';
          modeBadge.title = 'Sincronizado com o diamante nativo do Hogwarts Legacy (espaços 1–4).';
        }
        card.appendChild(modeBadge);

        const clearBtn = document.createElement('button');
        clearBtn.className = 'slot-clear';
        clearBtn.type = 'button';
        clearBtn.textContent = 'Remover';
        clearBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          emitToClient('viccs:spells:ui:assign', { slotIndex: idx, spellId: null });
        });
        card.appendChild(clearBtn);
      }

      slotsRowEl.appendChild(card);
    });

    learnedGridEl.innerHTML = '';
    const learned = Array.isArray(state.learned) ? state.learned : [];
    learned.forEach((spell) => {
      const card = document.createElement('div');
      card.className = 'learned-card';

      const img = document.createElement('img');
      img.src = spell.icon || 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
      img.alt = spell.name || spell.id;
      img.onerror = () => {
        img.onerror = null;
        img.src = 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
      };
      card.appendChild(img);

      const info = document.createElement('div');
      info.className = 'learned-info';

      const title = document.createElement('h3');
      title.textContent = spell.name || spell.id;
      const originBadge = document.createElement('span');
      const isNativeSpell = spell.nativeCastable !== false;
      originBadge.className = `learned-mode-badge ${isNativeSpell ? 'mode-native' : 'mode-custom'}`;
      originBadge.textContent = isNativeSpell ? 'Nativo' : 'Custom';
      title.appendChild(originBadge);
      info.appendChild(title);

      const meta = document.createElement('p');
      meta.className = 'learned-meta';
      const parts = [
        spell.category || 'Arcana',
        `Mana ${spell.manaCost || 0}`,
        ...(Number(spell.manaDrainPerSecond) > 0 ? [`Dreno ${spell.manaDrainPerSecond}/s`] : []),
        `Recarga ${spell.cooldownSeconds || 0}s`,
        ...(Number(spell.damage) > 0 ? [`Dano ${spell.damage}`] : []),
      ];
      meta.textContent = parts.join(' • ');
      info.appendChild(meta);

      const desc = document.createElement('p');
      desc.className = 'learned-desc';
      desc.textContent = spell.description || '';
      info.appendChild(desc);

      const btn = document.createElement('button');
      const slot5Blocked = selectedSlotIndex === 4 && isNativeSpell && Boolean(spell.isToggle);
      const slot5Fallback = selectedSlotIndex === 4 && isNativeSpell && !spell.isToggle;
      btn.className = `equip-btn${slot5Blocked ? ' btn-blocked' : (slot5Fallback ? ' btn-warn' : '')}`;
      btn.type = 'button';
      if (slot5Blocked) {
        btn.textContent = 'Use espaços 1–4 (requer nativo)';
        btn.title = 'Toggles nativos (luz/camuflagem) não ativam no espaço 5.';
      } else if (slot5Fallback) {
        btn.textContent = 'Equipar no 5 (efeito rápido)';
        btn.title = 'Executa VFX/SFX/dano scriptado sem mecânica nativa do diamante 1–4.';
      } else {
        btn.textContent = `Equipar no Espaço ${selectedSlotIndex + 1}`;
      }
      btn.addEventListener('click', () => {
        emitToClient('viccs:spells:ui:assign', { slotIndex: selectedSlotIndex, spellId: spell.id });
      });
      info.appendChild(btn);

      card.appendChild(info);
      learnedGridEl.appendChild(card);
    });
  }

  closeBtn.addEventListener('click', () => {
    emitToClient('viccs:spells:ui:close', {});
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && state.open) {
      emitToClient('viccs:spells:ui:close', {});
    }
  });

  window.addEventListener('viccs:spells:ui:state', (ev) => {
    const payload = ev?.detail;
    if (!payload || typeof payload !== 'object') return;
    state = { ...state, ...payload };
    render();
  });

  if (typeof Web !== 'undefined' && typeof Web.on === 'function') {
    Web.on('viccs:spells:ui:state', (payload) => {
      if (!payload || typeof payload !== 'object') return;
      state = { ...state, ...payload };
      render();
    });
  }
  emitToClient('viccs:spells:ui:ready', {});
  render();
})();
