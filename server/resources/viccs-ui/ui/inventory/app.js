'use strict';

(() => {
    const SAFE_PIN_KEY = 'viccs_accio_safe_pins_v1';
    const HL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/items';
    const DEFAULT_ICON = `${HL_ICON_BASE}/item-generic.png`;
    const ITEM_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/items';
    const NATIVE_SLOT_ICONS = Object.freeze({
        head: `${ITEM_ICON_BASE}/gear-head.png`,
        face: `${ITEM_ICON_BASE}/gear-face.png`,
        neck: `${ITEM_ICON_BASE}/gear-neck.png`,
        hand: `${ITEM_ICON_BASE}/gear-hand.png`,
        back: `${ITEM_ICON_BASE}/gear-back.png`,
        outfit: `${ITEM_ICON_BASE}/gear-outfit.png`,
    });
    const CUSTOM_ITEM_ICONS = Object.freeze({
        sealed_letter: `${ITEM_ICON_BASE}/carta-selada.png`,
        instructions_letter: `${ITEM_ICON_BASE}/carta-selada.png`,
        evidence_bag: `${ITEM_ICON_BASE}/bolsa-evidencias.png`,
        cauldron_cake: `${HL_ICON_BASE}/cauldron-cake.png`,
        chocolate_frog: `${HL_ICON_BASE}/chocolate-frog.png`,
        cornish_pasty: `${HL_ICON_BASE}/cornish-pasty.png`,
        pumpkin_juice: `${HL_ICON_BASE}/pumpkin-juice.png`,
        butterbeer: `${HL_ICON_BASE}/butterbeer.png`,
        spring_water_flask: `${HL_ICON_BASE}/spring-water-flask.png`,
        diagon_apprentice_wand: `${HL_ICON_BASE}/apprentice-wand.png`,
        diagon_pewter_cauldron: `${HL_ICON_BASE}/pewter-cauldron.png`,
        diagon_spellbook_y1: `${HL_ICON_BASE}/spellbook-y1.png`,
        diagon_school_robes: `${HL_ICON_BASE}/school-robe.png`,
        portkey_hogsmeade: `${HL_ICON_BASE}/portkey-hogsmeade.png`,
        galleons: `${HL_ICON_BASE}/galleons.png`,
        knuts: `${HL_ICON_BASE}/galleons.png`,
    });
    const SLOT_DEFS = [
        { id: 'Head', label: 'Cabeça', col: 'left' },
        { id: 'Face', label: 'Rosto', col: 'left' },
        { id: 'Neck', label: 'Pescoço', col: 'left' },
        { id: 'Hand', label: 'Mãos', col: 'left' },
        { id: 'Outfit', label: 'Roupa', col: 'right' },
        { id: 'Back', label: 'Capa / Túnica', col: 'right' },
        { id: 'Wand', label: 'Estilo da Varinha', col: 'right', isWand: true },
    ];

    const headerTitleEl = document.getElementById('inv-title');
    const crestEl = document.getElementById('inv-crest');
    const slotsBadgeEl = document.getElementById('inv-slots-badge');
    const weightBadgeEl = document.getElementById('inv-weight-badge');
    const modeInvBtn = document.getElementById('mode-inventory');
    const modeEqBtn = document.getElementById('mode-equipment');
    const viewInvEl = document.getElementById('view-inventory');
    const viewEqEl = document.getElementById('view-equipment');

    const invSearchEl = document.getElementById('inv-search');
    const invCatListEl = document.getElementById('inv-cat-list');
    const invCapTextEl = document.getElementById('inv-cap-text');
    const invCapBarEl = document.getElementById('inv-cap-bar');
    const safeGridEl = document.getElementById('inv-safe-grid');
    const tarkovGridEl = document.getElementById('inv-tarkov-grid');
    const invCountLabelEl = document.getElementById('inv-count-label');

    const inspectEmptyEl = document.getElementById('inv-inspect-empty');
    const inspectCardEl = document.getElementById('inv-inspect-card');
    const insSourceEl = document.getElementById('ins-source');
    const insStage25dEl = document.getElementById('ins-stage-25d');
    const insHeroImgEl = document.getElementById('ins-hero-img');
    const insNameEl = document.getElementById('ins-name');
    const insDescEl = document.getElementById('ins-desc');
    const insMetaGridEl = document.getElementById('ins-meta-grid');
    const insBtnSafe = document.getElementById('ins-btn-safe');
    const insBtnUse = document.getElementById('ins-btn-use');

    const eqSlotTabsEl = document.getElementById('eq-slot-tabs');
    const eqSearchEl = document.getElementById('eq-search');
    const eqCatalogListEl = document.getElementById('eq-catalog-list');
    const eqLoadMoreBtn = document.getElementById('eq-load-more');
    const eqSlotsLeftEl = document.getElementById('eq-slots-left');
    const eqSlotsRightEl = document.getElementById('eq-slots-right');
    const avatarHostEl = document.getElementById('inv-avatar-host');
    const statusMsgEl = document.getElementById('inv-status-msg');

    for (const frame of document.querySelectorAll?.('[data-frame]') || []) {
        window.ViccsOrnaments?.injectFrameCorners?.(frame);
    }

    function send(event, payload = {}) {
        try {
            if (typeof callEvent === 'function') {
                callEvent(event, JSON.stringify(payload));
            }
        } catch (_) { }
    }

    function loadSafePins() {
        try {
            const raw = window.localStorage?.getItem(SAFE_PIN_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
        } catch (_) {
            return [];
        }
    }

    function saveSafePins(pins) {
        try {
            window.localStorage?.setItem(SAFE_PIN_KEY, JSON.stringify(pins.slice(0, 4)));
        } catch (_) { }
    }

    function itemKey(item) {
        if (!item) return '';
        if (item.source === 'native') return `n:${item.itemId || ''}:${item.variation || ''}`;
        return `c:${item.name || item.label || ''}:${item.slot || ''}`;
    }

    function safeIcon(url, item = null) {
        if (item && typeof item === 'object') {
            const customName = String(item.name || '').trim().toLowerCase();
            if (CUSTOM_ITEM_ICONS[customName]) return CUSTOM_ITEM_ICONS[customName];

            const itemId = String(item.itemId || '').trim();
            const prefix = itemId.split('_')[0].toLowerCase();
            if (NATIVE_SLOT_ICONS[prefix]) return NATIVE_SLOT_ICONS[prefix];

            const holder = String(item.holder || '').trim().toLowerCase();
            for (const [slotKey, iconPath] of Object.entries(NATIVE_SLOT_ICONS)) {
                if (holder.includes(slotKey)) return iconPath;
            }
        }
        const raw = String(url || '').trim();
        if (!raw || raw.includes('/hmp-inventory/icons/')) return DEFAULT_ICON;
        return /^(?:https?|fw):\/\//i.test(raw) ? raw : DEFAULT_ICON;
    }

    const state = {
        mode: 'inventory',
        house: 'gryffindor',
        data: { title: 'Inventário', items: [], custom: [], native: [], usedSlots: 0, weight: 0, container: { slots: 24, maxWeight: 50 } },
        category: 'Todos',
        query: '',
        selectedKey: '',
        safePins: loadSafePins(),
        equipment: {
            slots: ['Head', 'Face', 'Neck', 'Hand', 'Back', 'Outfit'],
            equipped: {},
            availableBySlot: {},
            wandStyle: '',
            wandStyles: [],
            wandEquipped: false,
        },
        eqFilter: 'Outfit',
        eqSearch: '',
        eqLimit: 60,
        statusTimer: null,
        avatarCtrl: null,
    };

    function getAvatar() {
        if (!state.avatarCtrl && window.ViccsAvatarHole?.attach && avatarHostEl) {
            state.avatarCtrl = window.ViccsAvatarHole.attach(avatarHostEl, {
                owner: 'inventory',
                framing: 'full',
                yaw: -15,
                surround: '#090e17',
                allowStageOverflow: true,
                holeInset: { top: 34, right: 14, bottom: 44, left: 14 },
                settleMs: 110,
                hintText: 'Arraste ou A / D para girar',
            });
        }
        return state.avatarCtrl;
    }

    function showStatus(msg) {
        if (!statusMsgEl) return;
        if (state.statusTimer) clearTimeout(state.statusTimer);
        if (!msg) {
            statusMsgEl.classList.add('hidden');
            statusMsgEl.textContent = '';
            return;
        }
        statusMsgEl.textContent = String(msg);
        statusMsgEl.classList.remove('hidden');
        state.statusTimer = setTimeout(() => {
            state.statusTimer = null;
            statusMsgEl.classList.add('hidden');
        }, 4200);
    }

    function applyTheme(house) {
        if (!house) return;
        state.house = String(house).toLowerCase();
        const url = window.ViccsOrnaments?.houseEmblemUrl
            ? window.ViccsOrnaments.houseEmblemUrl(state.house)
            : `fw://resources/viccs-ui/ui/assets/emblemas/${state.house}.png`;
        if (crestEl) crestEl.src = url;
        state.avatarCtrl?.updateFallbackHouse?.(state.house);
    }

    function computeCategories() {
        const items = Array.isArray(state.data.items) ? state.data.items : [];
        const map = new Map([
            ['Todos', items.length],
            ['Personalizados', items.filter((i) => i.source !== 'native').length],
            ['Do Jogo', items.filter((i) => i.source === 'native').length],
        ]);
        for (const item of items) {
            const cat = String(item.category || 'Diversos');
            map.set(cat, (map.get(cat) || 0) + 1);
        }
        return [...map.entries()];
    }

    function filteredItems() {
        const items = Array.isArray(state.data.items) ? state.data.items : [];
        return items.filter((i) => {
            const catOk = state.category === 'Todos'
                || (state.category === 'Personalizados' && i.source !== 'native')
                || (state.category === 'Do Jogo' && i.source === 'native')
                || i.category === state.category;
            if (!catOk) return false;
            if (!state.query) return true;
            const hay = `${i.label || ''} ${i.name || ''} ${i.itemId || ''} ${i.category || ''}`.toLowerCase();
            return hay.includes(state.query);
        });
    }

    function findSelectedItem() {
        const items = Array.isArray(state.data.items) ? state.data.items : [];
        return items.find((i) => itemKey(i) === state.selectedKey) || null;
    }

    function createCell(item, isSafeCell = false) {
        const cell = document.createElement('button');
        cell.type = 'button';
        const k = itemKey(item);
        const occupied = Boolean(item);
        cell.className = [
            'grid-cell',
            occupied ? 'is-occupied' : '',
            isSafeCell ? 'is-safe-cell' : '',
            occupied && k === state.selectedKey ? 'is-selected' : '',
        ].filter(Boolean).join(' ');

        if (!occupied) {
            cell.disabled = true;
            const emptyLbl = document.createElement('span');
            emptyLbl.className = 'cell-tag';
            emptyLbl.textContent = isSafeCell ? 'SEGURO' : '';
            cell.appendChild(emptyLbl);
            return cell;
        }

        const tag = document.createElement('span');
        tag.className = 'cell-tag';
        tag.textContent = isSafeCell ? 'SEG' : (item.source === 'native' ? 'NAT' : 'SRV');

        const img = document.createElement('img');
        img.className = 'cell-icon';
        img.src = safeIcon(item.icon, item);
        img.onerror = () => {
            if (img.src !== DEFAULT_ICON) img.src = DEFAULT_ICON;
        };
        img.alt = '';

        const name = document.createElement('span');
        name.className = 'cell-name';
        name.textContent = String(item.label || item.name || 'Item');

        const qty = document.createElement('span');
        qty.className = 'cell-qty';
        qty.textContent = `×${Number(item.amount || 1)}`;

        cell.append(tag, img, name, qty);
        cell.addEventListener('click', () => {
            state.selectedKey = k;
            renderInventoryView();
        });
        return cell;
    }

    function renderInventoryView() {
        const used = Number(state.data.usedSlots || 0);
        const total = Math.max(used, Number(state.data.container?.slots || 24));
        const wt = Number(state.data.weight || 0).toFixed(1);
        const maxWt = Number(state.data.container?.maxWeight || 0);

        if (headerTitleEl) headerTitleEl.textContent = state.data.title || 'Inventário';
        if (slotsBadgeEl) slotsBadgeEl.textContent = `${used} / ${total} espaços`;
        if (weightBadgeEl) weightBadgeEl.textContent = maxWt > 0 ? `${wt} / ${maxWt.toFixed(1)} kg` : `${wt} kg`;
        if (invCapTextEl) invCapTextEl.textContent = `${used}/${total}`;
        if (invCapBarEl) invCapBarEl.style.width = `${Math.min(100, Math.round((used / Math.max(1, total)) * 100))}%`;

        // Categories
        if (invCatListEl) {
            const cats = computeCategories();
            const catBtns = cats.map(([name, count]) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `cat-btn ${name === state.category ? 'is-active' : ''}`.trim();
                const l = document.createElement('span');
                l.textContent = name;
                const r = document.createElement('strong');
                r.textContent = String(count);
                btn.append(l, r);
                btn.addEventListener('click', () => {
                    state.category = name;
                    renderInventoryView();
                });
                return btn;
            });
            invCatListEl.replaceChildren(...catBtns);
        }

        // Safe Compartment (up to 4 slots)
        const allItems = Array.isArray(state.data.items) ? state.data.items : [];
        const safeItems = [];
        for (const pin of state.safePins) {
            const hit = allItems.find((i) => itemKey(i) === pin);
            if (hit && !safeItems.includes(hit)) safeItems.push(hit);
        }
        for (const i of allItems) {
            if (safeItems.length >= 4) break;
            if (i.metadata?.safe === true && !safeItems.includes(i)) safeItems.push(i);
        }
        const safeNodes = [];
        for (let idx = 0; idx < 4; idx++) {
            safeNodes.push(createCell(safeItems[idx] || null, true));
        }
        safeGridEl?.replaceChildren(...safeNodes);

        // Tarkov Backpack Grid
        const visible = filteredItems();
        if (invCountLabelEl) invCountLabelEl.textContent = `${visible.length} item(ns) exibido(s)`;
        const gridCount = state.category === 'Todos' && !state.query
            ? Math.min(60, Math.max(visible.length, total))
            : visible.length;

        const bagNodes = [];
        for (let idx = 0; idx < gridCount; idx++) {
            bagNodes.push(createCell(visible[idx] || null, false));
        }
        if (bagNodes.length === 0) {
            const emptyDiv = document.createElement('div');
            emptyDiv.className = 'zone-hint';
            emptyDiv.textContent = 'Nenhum item encontrado com este filtro.';
            bagNodes.push(emptyDiv);
        }
        tarkovGridEl?.replaceChildren(...bagNodes);

        renderInspectPane();
    }

    function renderInspectPane() {
        const selected = findSelectedItem();
        if (!selected) {
            inspectEmptyEl?.classList.remove('hidden');
            inspectCardEl?.classList.add('hidden');
            return;
        }
        inspectEmptyEl?.classList.add('hidden');
        inspectCardEl?.classList.remove('hidden');

        if (insSourceEl) insSourceEl.textContent = selected.source === 'native' ? 'ITEM NATIVO (HOGWARTS)' : 'ITEM DO SERVIDOR';
        if (insHeroImgEl) {
            insHeroImgEl.src = safeIcon(selected.icon, selected);
            insHeroImgEl.onerror = () => {
                if (insHeroImgEl.src !== DEFAULT_ICON) insHeroImgEl.src = DEFAULT_ICON;
            };
        }
        if (insNameEl) insNameEl.textContent = selected.label || selected.name || 'Item';
        if (insDescEl) insDescEl.textContent = selected.description || 'Objeto catalogado no baú do bruxo.';

        const stats = [
            { label: 'Quantidade', value: `×${selected.amount || 1}` },
            { label: 'Categoria', value: selected.category || 'Geral' },
            ...(selected.weight ? [{ label: 'Peso Unit.', value: `${Number(selected.weight).toFixed(2)} kg` }] : []),
            ...(selected.slot ? [{ label: 'Espaço', value: `#${selected.slot}` }] : []),
        ];
        const statNodes = stats.map((st) => {
            const box = document.createElement('div');
            box.className = 'ins-stat';
            const k = document.createElement('span');
            k.textContent = st.label;
            const v = document.createElement('strong');
            v.textContent = st.value;
            box.append(k, v);
            return box;
        });
        insMetaGridEl?.replaceChildren(...statNodes);

        const k = itemKey(selected);
        const isPinned = state.safePins.includes(k);
        if (insBtnSafe) {
            insBtnSafe.textContent = isPinned ? 'Remover do Seguro' : 'Fixar no Seguro';
            insBtnSafe.onclick = () => {
                if (isPinned) {
                    state.safePins = state.safePins.filter((x) => x !== k);
                } else {
                    state.safePins = [k, ...state.safePins].slice(0, 4);
                }
                saveSafePins(state.safePins);
                renderInventoryView();
            };
        }

        if (insBtnUse) {
            insBtnUse.classList.toggle('hidden', !selected.usable);
            insBtnUse.onclick = () => {
                send('use', selected.source === 'native'
                    ? { source: 'native', itemId: selected.itemId, variation: selected.variation || '' }
                    : { source: 'custom', slot: selected.slot, name: selected.name });
            };
        }
    }

    function renderEquipmentView() {
        const eq = state.equipment || {};

        // Slot tabs in left wardrobe column
        const tabDefs = SLOT_DEFS.map((d) => ({ id: d.id, label: d.label.split(' ')[0] }));
        const tabNodes = tabDefs.map((t) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `eq-slot-chip ${state.eqFilter === t.id ? 'is-active' : ''}`.trim();
            btn.textContent = t.label;
            btn.addEventListener('click', () => {
                state.eqFilter = t.id;
                state.eqLimit = 60;
                renderEquipmentView();
            });
            return btn;
        });
        eqSlotTabsEl?.replaceChildren(...tabNodes);

        // Catalog list for active slot (Gear or Wand styles)
        let rows = [];
        if (state.eqFilter === 'Wand') {
            const allStyles = Array.isArray(eq.wandStyles) ? eq.wandStyles : [];
            const filtered = state.eqSearch
                ? allStyles.filter((s) => String(s).toLowerCase().includes(state.eqSearch))
                : allStyles;
            const sliced = filtered.slice(0, state.eqLimit);
            rows = sliced.map((styleId) => {
                const isEquipped = styleId === eq.wandStyle;
                return {
                    title: styleId,
                    sub: 'Estilo de Varinha Nativo',
                    isEquipped,
                    onClick: () => {
                        showStatus(`Aplicando estilo de varinha: ${styleId}...`);
                        send('equipment:apply', { kind: 'wand', style: styleId });
                    },
                };
            });
            eqLoadMoreBtn?.classList.toggle('hidden', filtered.length <= state.eqLimit);
            if (eqLoadMoreBtn) {
                eqLoadMoreBtn.onclick = () => {
                    state.eqLimit += 80;
                    renderEquipmentView();
                };
            }
        } else {
            eqLoadMoreBtn?.classList.add('hidden');
            const gearList = Array.isArray(eq.availableBySlot?.[state.eqFilter]) ? eq.availableBySlot[state.eqFilter] : [];
            const equippedSlot = eq.equipped?.[state.eqFilter] || null;
            const filtered = state.eqSearch
                ? gearList.filter((g) => `${g.itemId || ''} ${g.variation || ''}`.toLowerCase().includes(state.eqSearch))
                : gearList;

            rows = filtered.slice(0, state.eqLimit).map((g) => {
                const isEquipped = Boolean(equippedSlot && equippedSlot.itemId === g.itemId && (!g.variation || equippedSlot.variation === g.variation));
                return {
                    title: g.variation || g.itemId,
                    sub: `${state.eqFilter} • ${g.itemId}`,
                    isEquipped,
                    onClick: () => {
                        showStatus(`Equipando ${g.variation || g.itemId}...`);
                        send('equipment:apply', {
                            kind: 'gear',
                            slot: state.eqFilter,
                            itemId: g.itemId,
                            variation: g.variation || null,
                        });
                    },
                };
            });
        }

        const catNodes = rows.length
            ? rows.map((row) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `eq-item-row ${row.isEquipped ? 'is-equipped' : ''}`.trim();
                const meta = document.createElement('div');
                meta.className = 'eq-item-meta';
                const t = document.createElement('span');
                t.className = 'eq-item-title';
                t.textContent = row.title;
                const s = document.createElement('span');
                s.className = 'eq-item-sub';
                s.textContent = row.sub;
                meta.append(t, s);
                const tag = document.createElement('span');
                tag.className = 'viccs-badge';
                tag.textContent = row.isEquipped ? 'Em Uso' : 'Equipar';
                btn.append(meta, tag);
                btn.addEventListener('click', row.onClick);
                return btn;
            })
            : [(() => {
                const empty = document.createElement('div');
                empty.className = 'zone-hint';
                empty.textContent = 'Nenhum item encontrado para este espaço.';
                return empty;
            })()];

        eqCatalogListEl?.replaceChildren(...catNodes);

        // Surrounding Slots around Live 3D Avatar
        const leftNodes = [];
        const rightNodes = [];
        for (const def of SLOT_DEFS) {
            const box = document.createElement('div');
            box.className = `eq-slot-box ${state.eqFilter === def.id ? 'is-active' : ''}`.trim();

            const kicker = document.createElement('span');
            kicker.className = 'eq-slot-kicker';
            kicker.textContent = def.label;

            const current = def.isWand
                ? (eq.wandStyle || 'Padrão de Hogwarts')
                : (eq.equipped?.[def.id]?.variation || eq.equipped?.[def.id]?.itemId || 'Vazio');

            const val = document.createElement('strong');
            val.className = 'eq-slot-val';
            val.textContent = current;

            box.append(kicker, val);

            if (!def.isWand && eq.equipped?.[def.id]) {
                const clr = document.createElement('button');
                clr.type = 'button';
                clr.className = 'eq-unequip-btn';
                clr.title = `Desequipar ${def.label}`;
                clr.textContent = '×';
                clr.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    showStatus(`Removendo ${def.label}...`);
                    send('equipment:apply', { kind: 'gear', slot: def.id, itemId: null });
                });
                box.appendChild(clr);
            }

            box.addEventListener('click', () => {
                state.eqFilter = def.id;
                state.eqLimit = 60;
                renderEquipmentView();
            });

            if (def.col === 'left') leftNodes.push(box);
            else rightNodes.push(box);
        }

        eqSlotsLeftEl?.replaceChildren(...leftNodes);
        eqSlotsRightEl?.replaceChildren(...rightNodes);
    }

    function setMode(nextMode) {
        state.mode = nextMode === 'equipment' ? 'equipment' : 'inventory';
        const isEq = state.mode === 'equipment';

        modeInvBtn?.classList.toggle('is-active', !isEq);
        modeInvBtn?.setAttribute('aria-selected', !isEq ? 'true' : 'false');
        modeEqBtn?.classList.toggle('is-active', isEq);
        modeEqBtn?.setAttribute('aria-selected', isEq ? 'true' : 'false');

        viewInvEl?.classList.toggle('hidden', isEq);
        viewEqEl?.classList.toggle('hidden', !isEq);

        if (isEq) {
            send('equipment:query');
            renderEquipmentView();
            getAvatar()?.open({ house: state.house, framing: 'full', yaw: -15, settleMs: 90, subText: 'Sincronizando modelo 3D...' });
        } else {
            state.avatarCtrl?.hide?.();
            renderInventoryView();
        }
    }

    function closeView() {
        state.avatarCtrl?.hide?.();
        send('close', {});
    }

    // Subtle 2.5D CSS inspect card tilt on mouse hover (zero GPU/WebGL)
    insStage25dEl?.addEventListener('mousemove', (ev) => {
        if (typeof insStage25dEl.getBoundingClientRect !== 'function') return;
        const rect = insStage25dEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((ev.clientY - rect.top) / rect.height - 0.5) * 2;
        insStage25dEl.style.transform = `perspective(640px) rotateY(${(nx * 10).toFixed(1)}deg) rotateX(${(-ny * 10).toFixed(1)}deg)`;
    });
    insStage25dEl?.addEventListener('mouseleave', () => {
        if (insStage25dEl?.style) insStage25dEl.style.transform = '';
    });

    modeInvBtn?.addEventListener('click', () => setMode('inventory'));
    modeEqBtn?.addEventListener('click', () => setMode('equipment'));
    document.getElementById('inv-refresh')?.addEventListener('click', () => send('refresh', {}));
    document.getElementById('inv-close')?.addEventListener('click', closeView);
    invSearchEl?.addEventListener('input', (ev) => {
        state.query = String(ev.target.value || '').trim().toLowerCase();
        renderInventoryView();
    });
    eqSearchEl?.addEventListener('input', (ev) => {
        state.eqSearch = String(ev.target.value || '').trim().toLowerCase();
        state.eqLimit = 60;
        renderEquipmentView();
    });

    window.addEventListener('keydown', (ev) => {
        if (ev.key === 'F10') {
            ev.preventDefault();
            send('nativeSettings', {});
            return;
        }
        if (ev.key === 'Escape') {
            ev.preventDefault();
            closeView();
            return;
        }
        const tag = String(ev.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        const k = String(ev.key || '').toLowerCase();
        if (k === 'i' && !ev.repeat) {
            ev.preventDefault();
            closeView();
            return;
        }
        if (k === 'q' || k === 'e') {
            ev.preventDefault();
            setMode(state.mode === 'inventory' ? 'equipment' : 'inventory');
            return;
        }
        if (state.mode === 'equipment' && (k === 'a' || k === 'd')) {
            ev.preventDefault();
            state.avatarCtrl?.rotateBy?.(k === 'a' ? -24 : 24);
        } else if (state.mode === 'equipment' && k === 'r') {
            ev.preventDefault();
            state.avatarCtrl?.setYaw?.(18);
        }
    });

    window.addEventListener('model', (ev) => {
        state.data = ev.detail || { items: [], container: {} };
        if (state.mode === 'inventory') renderInventoryView();
    });
    window.addEventListener('viccs:theme', (ev) => applyTheme(ev.detail?.house));
    window.addEventListener('actionError', (ev) => showStatus(ev.detail?.message || 'Não foi possível concluir esta ação.'));
    window.addEventListener('viccs:equipment:snapshot', (ev) => {
        state.equipment = { ...state.equipment, ...(ev.detail || {}) };
        if (state.mode === 'equipment') renderEquipmentView();
    });
    window.addEventListener('viccs:equipment:result', (ev) => {
        const res = ev.detail || {};
        if (!res.ok) {
            showStatus(res.reason || 'Falha ao atualizar aparência.');
        } else {
            showStatus(res.kind === 'wand' ? `Varinha alterada: ${res.style}` : 'Equipamento atualizado no personagem.');
        }
    });

    send('ready');
    renderInventoryView();
})();

