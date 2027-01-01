(function () {
  const overlayEl = document.getElementById('spellOverlay');
  const modalEl = document.getElementById('spellModal');
  const dividerSlot = document.getElementById('spellDivider');
  const slotsRowEl = document.getElementById('slotsRow');
  const slotsTitleEl = document.getElementById('slotsSectionTitle');
  const loadoutSelectorEl = document.getElementById('loadoutSelector');
  const learnedGridEl = document.getElementById('learnedGrid');
  const countBadgeEl = document.getElementById('learnedCountBadge');
  const nativeFixedSectionEl = document.getElementById('nativeFixedSection');
  const nativeFixedBadgeEl = document.getElementById('nativeFixedBadge');
  const nativeFixedGridEl = document.getElementById('nativeFixedGrid');
  const closeBtn = document.getElementById('closeBtn');

  if (window.ViccsOrnaments) {
    window.ViccsOrnaments.injectFrameCorners?.(modalEl);
    if (dividerSlot && !dividerSlot.querySelector('.divider')) {
      dividerSlot.appendChild(window.ViccsOrnaments.createDivider(''));
    }
  }

  const MAX_SPELL_SLOTS = 4;
  const LOADOUT_ROMAN = ['I', 'II', 'III', 'IV'];
  const FALLBACK_ICON = 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png';
  const FIXED_NATIVE_SHORTCUTS = {
    revelio: 'R',
    protego: 'Q',
    stupefy: 'LMB',
    expulso: 'Fixo',
  };

  let selectedSlotIndex = 0;
  let draggedSpellId = null;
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

  function isSpellEquippable(spell) {
    if (!spell) return false;
    if (spell.equippable === false) return false;
    const key = String(spell.id || '').trim().toLowerCase();
    return !Object.prototype.hasOwnProperty.call(FIXED_NATIVE_SHORTCUTS, key);
  }

  function getNativeShortcut(spell) {
    if (spell && typeof spell.nativeShortcut === 'string' && spell.nativeShortcut.trim()) {
      return spell.nativeShortcut.trim();
    }
    const key = String(spell?.id || '').trim().toLowerCase();
    return FIXED_NATIVE_SHORTCUTS[key] || 'Fixo';
  }

  function resolvePreferredSlotIndex(slots) {
    const list = Array.isArray(slots) ? slots.slice(0, MAX_SPELL_SLOTS) : [];
    const cur = list[selectedSlotIndex];
    if (cur && (cur.empty || !cur.spellId)) return selectedSlotIndex;
    const firstEmpty = list.findIndex((s) => !s || s.empty || !s.spellId);
    if (firstEmpty >= 0) return firstEmpty;
    return Math.max(0, Math.min(MAX_SPELL_SLOTS - 1, selectedSlotIndex));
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

  function equipSpellToSlot(slotIndex, spellId) {
    const idx = Math.max(0, Math.min(MAX_SPELL_SLOTS - 1, Math.trunc(Number(slotIndex))));
    if (!Number.isInteger(idx) || !spellId) return;
    selectedSlotIndex = idx;
    emitToClient('viccs:spells:ui:assign', { slotIndex: idx, spellId });
  }

  function buildMetaLine(spell) {
    const parts = [
      spell.category || 'Arcana',
      `Mana ${spell.manaCost || 0}`,
      ...(Number(spell.manaDrainPerSecond) > 0 ? [`Dreno ${spell.manaDrainPerSecond}/s`] : []),
      `Recarga ${spell.cooldownSeconds || 0}s`,
      ...(Number(spell.damage) > 0 ? [`Dano ${spell.damage}`] : []),
      ...(Number(spell.healAmount) > 0 ? [`Cura ${spell.healAmount}`] : []),
    ];
    return parts.join(' • ');
  }

  function render() {
    if (state?.house && window.ViccsOrnaments?.applyHouseTheme) {
      window.ViccsOrnaments.applyHouseTheme(state.house);
    }
    overlayEl.classList.toggle('hidden', !state.open);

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
      card.dataset.slotIndex = String(idx);
      card.addEventListener('click', () => {
        selectedSlotIndex = idx;
        render();
      });

      // Drag-and-drop target
      card.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
        card.classList.add('drop-over');
      });
      card.addEventListener('dragleave', () => {
        card.classList.remove('drop-over');
      });
      card.addEventListener('drop', (ev) => {
        ev.preventDefault();
        card.classList.remove('drop-over');
        const spellId = (ev.dataTransfer && ev.dataTransfer.getData('text/plain')) || draggedSpellId;
        draggedSpellId = null;
        if (spellId) equipSpellToSlot(idx, spellId);
      });

      const num = document.createElement('span');
      num.className = 'slot-num';
      num.textContent = `Espaço ${slot.slot || idx + 1}`;
      card.appendChild(num);

      if (slot.empty || !slot.spellId) {
        const emptyLabel = document.createElement('span');
        emptyLabel.className = 'slot-name';
        emptyLabel.textContent = 'Arraste ou clique';
        card.appendChild(emptyLabel);
      } else {
        const img = document.createElement('img');
        img.className = 'slot-icon';
        img.src = slot.icon || FALLBACK_ICON;
        img.alt = slot.name || slot.spellId;
        img.onerror = () => {
          img.onerror = null;
          img.src = FALLBACK_ICON;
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

    const learned = Array.isArray(state.learned) ? state.learned : [];
    const equippableSpells = [];
    const fixedNativeSpells = [];
    learned.forEach((spell) => {
      if (isSpellEquippable(spell)) equippableSpells.push(spell);
      else fixedNativeSpells.push(spell);
    });

    countBadgeEl.textContent = `${equippableSpells.length} equipável(is)`;

    learnedGridEl.innerHTML = '';
    equippableSpells.forEach((spell) => {
      const card = document.createElement('div');
      const equippedSlot = Number(spell.equippedSlot || 0);
      card.className = `learned-card${equippedSlot > 0 ? ' is-equipped' : ''}`;
      card.draggable = true;
      card.dataset.spellId = spell.id;
      card.title = 'Clique para equipar ou arraste para um espaço 1–4';

      card.addEventListener('dragstart', (ev) => {
        draggedSpellId = spell.id;
        card.classList.add('dragging');
        if (ev.dataTransfer) {
          ev.dataTransfer.setData('text/plain', spell.id);
          ev.dataTransfer.effectAllowed = 'move';
        }
      });
      card.addEventListener('dragend', () => {
        draggedSpellId = null;
        card.classList.remove('dragging');
        slotsRowEl.querySelectorAll('.slot-card.drop-over').forEach((el) => el.classList.remove('drop-over'));
      });
      // Equipar em 1 clique no card (slot selecionado ou próximo vazio)
      card.addEventListener('click', () => {
        const targetIdx = resolvePreferredSlotIndex(slots);
        equipSpellToSlot(targetIdx, spell.id);
      });

      const img = document.createElement('img');
      img.src = spell.icon || FALLBACK_ICON;
      img.alt = spell.name || spell.id;
      img.draggable = false;
      img.onerror = () => {
        img.onerror = null;
        img.src = FALLBACK_ICON;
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
      meta.textContent = buildMetaLine(spell);
      info.appendChild(meta);

      const desc = document.createElement('p');
      desc.className = 'learned-desc';
      desc.textContent = spell.description || '';
      info.appendChild(desc);

      const quickRow = document.createElement('div');
      quickRow.className = 'quick-slot-row';
      const label = document.createElement('span');
      label.className = 'quick-slot-label';
      label.textContent = 'Espaço:';
      quickRow.appendChild(label);

      for (let i = 0; i < MAX_SPELL_SLOTS; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `quick-slot-btn${equippedSlot === i + 1 ? ' is-active' : ''}`;
        btn.textContent = String(i + 1);
        btn.title = `Equipar ${spell.name || spell.id} no Conjunto ${activeLoadoutRoman} · Espaço ${i + 1}`;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          equipSpellToSlot(i, spell.id);
        });
        quickRow.appendChild(btn);
      }

      info.appendChild(quickRow);
      card.appendChild(info);
      learnedGridEl.appendChild(card);
    });

    if (nativeFixedSectionEl && nativeFixedGridEl && nativeFixedBadgeEl) {
      nativeFixedSectionEl.classList.toggle('hidden', fixedNativeSpells.length === 0);
      nativeFixedBadgeEl.textContent = `${fixedNativeSpells.length} fixo(s)`;
      nativeFixedGridEl.innerHTML = '';
      fixedNativeSpells.forEach((spell) => {
        const card = document.createElement('div');
        card.className = 'native-fixed-card';

        const img = document.createElement('img');
        img.src = spell.icon || FALLBACK_ICON;
        img.alt = spell.name || spell.id;
        img.onerror = () => {
          img.onerror = null;
          img.src = FALLBACK_ICON;
        };
        card.appendChild(img);

        const info = document.createElement('div');
        info.className = 'learned-info';

        const title = document.createElement('h3');
        title.textContent = spell.name || spell.id;
        const keyBadge = document.createElement('span');
        keyBadge.className = 'native-key-badge';
        keyBadge.textContent = getNativeShortcut(spell);
        title.appendChild(keyBadge);
        info.appendChild(title);

        const meta = document.createElement('p');
        meta.className = 'learned-meta';
        meta.textContent = buildMetaLine(spell);
        info.appendChild(meta);

        const desc = document.createElement('p');
        desc.className = 'learned-desc';
        desc.textContent = spell.description || '';
        info.appendChild(desc);

        card.appendChild(info);
        nativeFixedGridEl.appendChild(card);
      });
    }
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
