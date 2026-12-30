(function () {
  const overlayEl = document.getElementById('spellOverlay');
  const modalEl = document.getElementById('spellModal');
  const dividerSlot = document.getElementById('spellDivider');
  const slotsRowEl = document.getElementById('slotsRow');
  const slotsTitleEl = document.getElementById('slotsSectionTitle');
  const loadoutSelectorEl = document.getElementById('loadoutSelector');
  const learnedGridEl = document.getElementById('learnedGrid');
  const countBadgeEl = document.getElementById('learnedCountBadge');
  const closeBtn = document.getElementById('closeBtn');

  if (window.ViccsOrnaments) {
    window.ViccsOrnaments.injectFrameCorners?.(modalEl);
    if (dividerSlot && !dividerSlot.querySelector('.divider')) {
      dividerSlot.appendChild(window.ViccsOrnaments.createDivider(''));
    }
  }

  const MAX_SPELL_SLOTS = 4;
  const LOADOUT_ROMAN = ['I', 'II', 'III', 'IV'];
  let selectedSlotIndex = 0;
  let state = {
    open: false,
    learnedCount: 0,
    learned: [],
    slots: [],
    loadouts: [],
    activeLoadoutIndex: 0,
    activeLoadoutRoman: 'I',
    loadoutCount: 4,
  };

  function getActiveLoadoutInfo() {
    const rawIdx = Math.trunc(Number(state.activeLoadoutIndex ?? 0));
    const idx = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < LOADOUT_ROMAN.length ? rawIdx : 0;
    const roman = (typeof state.activeLoadoutRoman === 'string' && state.activeLoadoutRoman.trim())
      ? state.activeLoadoutRoman.trim()
      : (LOADOUT_ROMAN[idx] || 'I');
    return { idx, roman };
  }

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

    const { idx: activeLoadoutIdx, roman: activeLoadoutRoman } = getActiveLoadoutInfo();
    if (slotsTitleEl) {
      slotsTitleEl.textContent = `4 Espaços Ativos — Conjunto ${activeLoadoutRoman} (Teclas 1–4)`;
    }
    if (loadoutSelectorEl) {
      loadoutSelectorEl.innerHTML = '';
      const count = Math.max(1, Math.min(4, Number(state.loadoutCount) || 4));
      for (let i = 0; i < count; i++) {
        const roman = LOADOUT_ROMAN[i] || String(i + 1);
        const isActive = i === activeLoadoutIdx;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = isActive ? 'btn-primary btn-compact loadout-tab is-active' : 'btn-secondary btn-compact loadout-tab';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        btn.setAttribute('data-loadout-index', String(i));
        btn.textContent = `Conjunto ${roman}`;
        btn.style.minHeight = '36px';
        btn.style.padding = '0 14px';
        btn.style.fontSize = '11px';
        if (isActive) {
          btn.style.borderColor = 'var(--house-accent-secondary)';
          btn.style.boxShadow = '0 0 0 1px var(--house-accent-secondary)';
        }
        btn.addEventListener('click', () => {
          if (i === activeLoadoutIdx) return;
          emitToClient('viccs:spells:ui:loadout:set', { loadoutIndex: i });
        });
        loadoutSelectorEl.appendChild(btn);
      }
    }

    slotsRowEl.innerHTML = '';
    const slots = (Array.isArray(state.slots) ? state.slots : []).slice(0, MAX_SPELL_SLOTS);
    if (selectedSlotIndex >= slots.length && slots.length > 0) {
      selectedSlotIndex = 0;
    }
    slots.forEach((slot, idx) => {
      const isNativeSpell = !slot.empty && slot.spellId && slot.nativeCastable !== false;
      const card = document.createElement('div');
      card.className = `slot-card${idx === selectedSlotIndex ? ' selected' : ''}`;
      card.tabIndex = 0;
      card.addEventListener('click', () => {
        selectedSlotIndex = idx;
        render();
      });

      const num = document.createElement('span');
      num.className = 'slot-num';
      num.textContent = `Espaço ${slot.slot || idx + 1}`;
      card.appendChild(num);

      if (slot.empty || !slot.spellId) {
        const emptyLabel = document.createElement('span');
        emptyLabel.className = 'slot-name';
        emptyLabel.textContent = 'Vazio';
        card.appendChild(emptyLabel);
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
        if (!isNativeSpell) {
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
      btn.className = 'equip-btn';
      btn.type = 'button';
      btn.textContent = `Equipar no Conjunto ${activeLoadoutRoman} · Espaço ${selectedSlotIndex + 1}`;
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
