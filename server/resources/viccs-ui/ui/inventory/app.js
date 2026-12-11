'use strict';

(() => {
    const SAFE_PIN_KEY = 'viccs_accio_safe_pins_v1';
    const HL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/items';
    const DEFAULT_ICON = `${HL_ICON_BASE}/item-generic.png`;
    const ITEM_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/items';
    const GridEngine = window.ViccsInventoryGrid || (typeof ViccsInventoryGrid !== 'undefined' ? ViccsInventoryGrid : null);
    const CELL_PX = 50;
    const GAP_PX = 4;

    const HOUSE_PT = Object.freeze({
        gryffindor: 'GRIFINÓRIA',
        slytherin: 'SONSERINA',
        ravenclaw: 'CORVINAL',
        hufflepuff: 'LUFA-LUFA',
    });

    const NATIVE_SLOT_ICONS = Object.freeze({
        head: `${ITEM_ICON_BASE}/gear-head.png`,
        face: `${ITEM_ICON_BASE}/gear-face.png`,
        neck: `${ITEM_ICON_BASE}/gear-neck.png`,
        hand: `${ITEM_ICON_BASE}/gear-hand.png`,
        back: `${ITEM_ICON_BASE}/gear-back.png`,
        outfit: `${ITEM_ICON_BASE}/gear-outfit.png`,
    });
    const HL_COLLECTIBLE_BASE = 'fw://resources/viccs-ui/ui/assets/hl/collectibles';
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
        diagon_cauldron: `${HL_ICON_BASE}/pewter-cauldron.png`,
        diagon_spellbook_y1: `${HL_ICON_BASE}/spellbook-y1.png`,
        diagon_school_robes: `${HL_ICON_BASE}/school-robe.png`,
        magic_bag_expander: `${HL_ICON_BASE}/magic-bag-expander.png`,
        portkey_hogsmeade: `${HL_ICON_BASE}/portkey-hogsmeade.png`,
        galleons: `${HL_ICON_BASE}/galleons.png`,
        knuts: `${HL_ICON_BASE}/galleons.png`,
        demiguise_moon: `${HL_COLLECTIBLE_BASE}/demiguise-moon.jpg`,
        daedalian_key: `${HL_COLLECTIBLE_BASE}/daedalian-key.jpg`,
        house_token: `${HL_COLLECTIBLE_BASE}/house-token.jpg`,
        field_guide_page: `${HL_COLLECTIBLE_BASE}/field-guide-page.jpg`,
        gobstone_set: `${HL_COLLECTIBLE_BASE}/gobstone.jpg`,
        astronomy_chart: `${HL_COLLECTIBLE_BASE}/astronomy-chart.png`,
        treasure_map: 'fw://resources/viccs-ui/ui/assets/hl/icons/map.png',
        ancient_magic_trace: 'fw://resources/viccs-ui/ui/assets/hl/icons/ancient-magic.png',
        landing_platform_crest: `${HL_COLLECTIBLE_BASE}/landing-crest.png`,
        merlin_trial_stone: `${HL_COLLECTIBLE_BASE}/merlin-stone.png`,
        conjuration_recipe: `${HL_COLLECTIBLE_BASE}/conjuration-scroll.png`,
        infamous_foe_trophy: `${HL_COLLECTIBLE_BASE}/foe-trophy.jpg`,
        wand_handle_collectible: 'fw://resources/viccs-ui/ui/assets/wands/cutouts/orbicular-gold.png',
        moonstone: `${HL_ICON_BASE}/moonstone.png`,
        ashwinder_eggs: `${HL_ICON_BASE}/ashwinder-eggs.png`,
        horklump_juice: `${HL_ICON_BASE}/horklump-juice.png`,
        lacewing_flies: `${HL_ICON_BASE}/lacewing-flies.png`,
        leech_juice: `${HL_ICON_BASE}/leech-juice.png`,
        mallowsweet: `${HL_ICON_BASE}/mallowsweet.png`,
        leaping_toadstool_caps: `${HL_COLLECTIBLE_BASE}/leaping-toadstool.jpg`,
        dittany_leaves: `${HL_COLLECTIBLE_BASE}/dittany-leaves.jpg`,
        fluxweed_stem: `${HL_COLLECTIBLE_BASE}/fluxweed-stem.png`,
        knotgrass_sprig: `${HL_COLLECTIBLE_BASE}/knotgrass-sprig.png`,
        shrivelfig_fruit: `${HL_COLLECTIBLE_BASE}/shrivelfig-fruit.png`,
        chomping_cabbage: `${HL_ICON_BASE}/chomping-cabbage.jpg`,
        mandrake: `${HL_ICON_BASE}/mandrake.jpg`,
        venomous_tentacula: `${HL_ICON_BASE}/venomous-tentacula.jpg`,
        spider_fang: `${HL_COLLECTIBLE_BASE}/spider-fang.png`,
        troll_bogeys: `${HL_COLLECTIBLE_BASE}/troll-bogeys.png`,
        dugbog_tongue: `${HL_COLLECTIBLE_BASE}/dugbog-tongue.jpg`,
        mongrel_fur: `${HL_COLLECTIBLE_BASE}/mongrel-fur.jpg`,
        stench_of_the_dead: `${HL_COLLECTIBLE_BASE}/stench-of-the-dead.jpg`,
        diricawl_feather: `${HL_COLLECTIBLE_BASE}/diricawl-feather.jpg`,
        fwooper_feather: `${HL_COLLECTIBLE_BASE}/fwooper-feather.jpg`,
        giant_purple_toad_warts: `${HL_COLLECTIBLE_BASE}/toad-warts.png`,
        graphorn_horn: `${HL_COLLECTIBLE_BASE}/graphorn-horn.png`,
        hippogriff_feather: `${HL_COLLECTIBLE_BASE}/hippogriff-feather.png`,
        jobberknoll_feather: `${HL_COLLECTIBLE_BASE}/jobberknoll-feather.jpg`,
        kneazle_fur: `${HL_COLLECTIBLE_BASE}/kneazle-fur.jpg`,
        mooncalf_fur: `${HL_COLLECTIBLE_BASE}/mooncalf-fur.jpg`,
        niffler_fur: `${HL_COLLECTIBLE_BASE}/niffler-fur.png`,
        phoenix_feather: `${HL_COLLECTIBLE_BASE}/phoenix-feather.png`,
        puffskein_fur: `${HL_COLLECTIBLE_BASE}/puffskein-fur.png`,
        thestral_hair: `${HL_COLLECTIBLE_BASE}/thestral-hair.png`,
        unicorn_hair: `${HL_COLLECTIBLE_BASE}/unicorn-hair.png`,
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
    const houseLabelEl = document.getElementById('inv-house-label');
    const crestEl = document.getElementById('inv-crest');
    const slotsBadgeEl = document.getElementById('inv-slots-badge');
    const weightBadgeEl = document.getElementById('inv-weight-badge');
    const organizeBtn = document.getElementById('inv-organize');
    const modeInvBtn = document.getElementById('mode-inventory');
    const modeEqBtn = document.getElementById('mode-equipment');
    const viewInvEl = document.getElementById('view-inventory');
    const viewEqEl = document.getElementById('view-equipment');

    const invSearchEl = document.getElementById('inv-search');
    const invCatListEl = document.getElementById('inv-cat-list');
    const invCapTextEl = document.getElementById('inv-cap-text');
    const invCapBarEl = document.getElementById('inv-cap-bar');
    const weightDetailEl = document.getElementById('inv-weight-detail');
    const weightFreeEl = document.getElementById('inv-weight-free');
    const weightBarEl = document.getElementById('inv-weight-bar');
    const expansionTagEl = document.getElementById('inv-expansion-tag');
    const safeGridEl = document.getElementById('inv-safe-grid');
    const gridDimsEl = document.getElementById('inv-grid-dims');
    const gridStageEl = document.getElementById('inv-grid-stage');
    const gridBgCellsEl = document.getElementById('inv-tarkov-cells');
    const ghostBoxEl = document.getElementById('inv-ghost-box');
    const tarkovItemsEl = document.getElementById('inv-tarkov-items');
    const invCountLabelEl = document.getElementById('inv-count-label');

    const inspectEmptyEl = document.getElementById('inv-inspect-empty');
    const inspectCardEl = document.getElementById('inv-inspect-card');
    const insSourceEl = document.getElementById('ins-source');
    const insSizeBadgeEl = document.getElementById('ins-size-badge');
    const insStage25dEl = document.getElementById('ins-stage-25d');
    const insHeroImgEl = document.getElementById('ins-hero-img');
    const insNameEl = document.getElementById('ins-name');
    const insDescEl = document.getElementById('ins-desc');
    const insMetaGridEl = document.getElementById('ins-meta-grid');
    const insBtnRotate = document.getElementById('ins-btn-rotate');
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

    function itemKey(item) {
        return GridEngine ? GridEngine.itemInstanceKey(item) : (
            item?.source === 'native'
                ? `n:${item.itemId || ''}:${item.variation || ''}`
                : `c:${item?.name || item?.label || ''}:${item?.slot || ''}`
        );
    }

    function safeIcon(url, item = null) {
        if (item && typeof item === 'object') {
            const customName = String(item.name || '').trim().toLowerCase();
            if (CUSTOM_ITEM_ICONS[customName]) return CUSTOM_ITEM_ICONS[customName];
            if (customName.includes('expander') || customName.includes('mochila')) return `${HL_ICON_BASE}/magic-bag-expander.png`;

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

    let consumeChimeCtx = null;
    function playUiMicroChime(isExpander = false) {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!consumeChimeCtx) consumeChimeCtx = new Ctx();
            if (consumeChimeCtx.state === 'suspended') {
                void consumeChimeCtx.resume().catch(() => {});
            }
            const now = consumeChimeCtx.currentTime;
            const freqs = isExpander ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880.0];
            freqs.forEach((hz, idx) => {
                const osc = consumeChimeCtx.createOscillator();
                const gain = consumeChimeCtx.createGain();
                osc.type = isExpander ? 'triangle' : 'sine';
                osc.frequency.setValueAtTime(hz, now + idx * 0.055);
                gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
                gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.055 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.24);
                osc.connect(gain);
                gain.connect(consumeChimeCtx.destination);
                osc.start(now + idx * 0.055);
                osc.stop(now + idx * 0.055 + 0.26);
            });
        } catch (_) { }
    }

    const state = {
        mode: 'inventory',
        house: 'gryffindor',
        data: { title: 'Inventário', items: [], custom: [], native: [], usedSlots: 0, weight: 0, container: { slots: 50, maxWeight: 35 } },
        gridState: {
            characterName: '',
            grid: { cols: 10, baseRows: 5, maxRows: 10, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 0, bonusRows: 0, appliedExpansions: 0, maxExpansions: 5 },
            weight: { usedKg: 0, maxKg: 35, freeKg: 35, ratio: 0, overloaded: false },
            categories: ['Todos', 'Consumíveis', 'Poções', 'Equipamentos', 'Feitiços & Livros', 'Missão & Cartas', 'Ingredientes & Outros'],
            placements: {},
            itemSpecs: {},
            safePins: loadSafePins(),
        },
        category: 'Todos',
        query: '',
        selectedKey: '',
        safePins: loadSafePins(),
        consumingKeys: new Set(),
        pendingUseKey: '',
        pendingUseTimer: null,
        drag: null,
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
        document.documentElement.setAttribute('data-house-theme', state.house);
        if (houseLabelEl) houseLabelEl.textContent = HOUSE_PT[state.house] || state.house.toUpperCase();
        const url = window.ViccsOrnaments?.houseEmblemUrl
            ? window.ViccsOrnaments.houseEmblemUrl(state.house)
            : `fw://resources/viccs-ui/ui/assets/emblemas/${state.house}.png`;
        if (crestEl) crestEl.src = url;
        state.avatarCtrl?.updateFallbackHouse?.(state.house);
    }

    function resolveClientSpec(item) {
        const k = itemKey(item);
        const fromSrv = state.gridState.itemSpecs?.[k];
        if (fromSrv) return fromSrv;
        return GridEngine ? GridEngine.resolveItemSpec(item, {}) : { w: 1, h: 1, weightKg: Number(item?.weight) || 0.25, rotatable: false, category: 'Ingredientes & Outros', rarity: 'common', label: item?.label || 'Item' };
    }

    function ensureClientPlacements(items) {
        const g = state.gridState.grid || { cols: 10, renderRows: 5 };
        if (Object.keys(state.gridState.placements || {}).length > 0 || !GridEngine) {
            return state.gridState.placements || {};
        }
        const reconciled = GridEngine.reconcilePlacements(items, {}, g.cols || 10, g.rows || 5, {});
        state.gridState.placements = reconciled.placements;
        return reconciled.placements;
    }

    function itemMatchesFilter(item, spec) {
        const catOk = state.category === 'Todos' || spec.category === state.category;
        if (!catOk) return false;
        if (!state.query) return true;
        const hay = `${spec.label || ''} ${item.label || ''} ${item.name || ''} ${item.itemId || ''} ${spec.category || ''}`.toLowerCase();
        return hay.includes(state.query);
    }

    function computeCategories(items) {
        const list = Array.isArray(state.gridState.categories) && state.gridState.categories.length
            ? state.gridState.categories
            : ['Todos', 'Consumíveis', 'Poções', 'Equipamentos', 'Feitiços & Livros', 'Missão & Cartas', 'Ingredientes & Outros'];
        const counts = new Map(list.map((c) => [c, 0]));
        counts.set('Todos', items.length);
        for (const item of items) {
            const spec = resolveClientSpec(item);
            counts.set(spec.category, (counts.get(spec.category) || 0) + 1);
        }
        return [...counts.entries()];
    }

    function findSelectedItem() {
        const items = Array.isArray(state.data.items) ? state.data.items : [];
        return items.find((i) => itemKey(i) === state.selectedKey) || null;
    }

    function createSafeCell(item) {
        const cell = document.createElement('button');
        cell.type = 'button';
        const k = itemKey(item);
        const occupied = Boolean(item);
        cell.className = [
            'grid-cell',
            'is-safe-cell',
            occupied ? 'is-occupied' : '',
            occupied && k === state.selectedKey ? 'is-selected' : '',
        ].filter(Boolean).join(' ');

        if (!occupied) {
            cell.disabled = true;
            const emptyLbl = document.createElement('span');
            emptyLbl.className = 'cell-tag';
            emptyLbl.textContent = 'SEGURO';
            cell.appendChild(emptyLbl);
            return cell;
        }

        const spec = resolveClientSpec(item);
        const img = document.createElement('img');
        img.className = 'cell-icon';
        img.src = safeIcon(item.icon, item);
        img.onerror = () => { if (img.src !== DEFAULT_ICON) img.src = DEFAULT_ICON; };
        img.alt = '';

        const name = document.createElement('span');
        name.className = 'cell-name';
        name.textContent = String(spec.label || item.label || item.name || 'Item');

        const qty = document.createElement('span');
        qty.className = 'cell-qty';
        qty.textContent = `×${Number(item.amount || 1)}`;

        cell.append(img, name, qty);
        cell.addEventListener('click', () => {
            state.selectedKey = k;
            renderInventoryView();
        });
        cell.addEventListener('dblclick', () => {
            if (item.usable) triggerUseItem(item);
        });
        return cell;
    }

    function spawnConsumeFloatingText(tileEl, text) {
        if (!tarkovItemsEl || !tileEl) return;
        const badge = document.createElement('span');
        badge.className = 'tarkov-consume-float';
        badge.textContent = text || '-1';
        badge.style.left = `${(parseFloat(tileEl.style.left) || 0) + (parseFloat(tileEl.style.width) || 50) / 2}px`;
        badge.style.top = `${(parseFloat(tileEl.style.top) || 0) + (parseFloat(tileEl.style.height) || 50) / 2}px`;
        tarkovItemsEl.appendChild(badge);
        setTimeout(() => badge.remove(), 950);
    }

    function clearPendingConsumeState() {
        if (state.pendingUseTimer) {
            clearTimeout(state.pendingUseTimer);
            state.pendingUseTimer = null;
        }
        if (state.pendingUseKey) {
            state.consumingKeys.delete(state.pendingUseKey);
            state.pendingUseKey = '';
        }
        state.consumingKeys.clear();
        for (const el of tarkovItemsEl?.querySelectorAll?.('.is-consuming') || []) {
            el.classList.remove('is-consuming');
        }
        for (const badge of tarkovItemsEl?.querySelectorAll?.('.tarkov-consume-float') || []) {
            badge.remove();
        }
    }

    function triggerUseItem(item) {
        if (!item || !item.usable) return;
        const k = itemKey(item);
        const spec = resolveClientSpec(item);
        const isExpander = String(item.name || '').toLowerCase() === 'magic_bag_expander';
        if (state.pendingUseTimer) {
            clearTimeout(state.pendingUseTimer);
            state.pendingUseTimer = null;
        }
        state.pendingUseKey = k;
        state.consumingKeys.add(k);

        const tileEl = tarkovItemsEl?.querySelector?.(`[data-item-key="${CSS.escape(k)}"]`);
        if (tileEl) {
            tileEl.classList.add('is-consuming');
            spawnConsumeFloatingText(tileEl, isExpander ? '+Espaços' : '-1');
        }
        playUiMicroChime(isExpander);

        state.pendingUseTimer = setTimeout(() => {
            state.pendingUseTimer = null;
            if (state.pendingUseKey === k) state.pendingUseKey = '';
            if (Number(item.amount || 1) <= 1 && state.selectedKey === k) {
                state.selectedKey = '';
            }
            state.consumingKeys.delete(k);
        }, 580);

        send('use', item.source === 'native'
            ? { source: 'native', itemId: item.itemId, variation: item.variation || '' }
            : { source: 'custom', slot: item.slot, name: item.name });
        showStatus(`Usando ${spec.label}...`);
    }

    function cancelActiveDrag() {
        if (state.drag?.proxyEl) {
            state.drag.proxyEl.remove();
        }
        if (ghostBoxEl) ghostBoxEl.classList.add('hidden');
        state.drag = null;
    }

    function updateGhostForPointer(clientX, clientY) {
        const d = state.drag;
        if (!d || !gridStageEl || !ghostBoxEl) return;
        const rect = gridStageEl.getBoundingClientRect();
        const step = CELL_PX + GAP_PX;
        const g = state.gridState.grid || { cols: 10, rows: 5, renderRows: 5 };
        const cols = Number(g.cols) || 10;
        const rows = Math.max(Number(g.rows) || 5, Number(g.renderRows) || 5);
        const dim = GridEngine
            ? GridEngine.getEffectiveDimensions(d.spec, d.rotated)
            : { width: d.rotated ? d.spec.h : d.spec.w, height: d.rotated ? d.spec.w : d.spec.h };

        const relX = clientX - rect.left - 8 - d.offsetPxX;
        const relY = clientY - rect.top - 8 - d.offsetPxY;
        const cellX = Math.max(0, Math.min(cols - dim.width, Math.round(relX / step)));
        const cellY = Math.max(0, Math.min(rows - dim.height, Math.round(relY / step)));

        const valid = GridEngine
            ? GridEngine.canPlaceItem(state.gridState.placements, cols, rows, { x: cellX, y: cellY, width: dim.width, height: dim.height }, d.key)
            : true;

        d.targetX = cellX;
        d.targetY = cellY;
        d.valid = valid;

        const wPx = dim.width * CELL_PX + (dim.width - 1) * GAP_PX;
        const hPx = dim.height * CELL_PX + (dim.height - 1) * GAP_PX;

        ghostBoxEl.style.left = `${8 + cellX * step}px`;
        ghostBoxEl.style.top = `${8 + cellY * step}px`;
        ghostBoxEl.style.width = `${wPx}px`;
        ghostBoxEl.style.height = `${hPx}px`;
        ghostBoxEl.classList.remove('hidden');
        ghostBoxEl.classList.toggle('is-invalid', !valid);

        if (d.proxyEl) {
            d.proxyEl.style.left = `${clientX - wPx / 2}px`;
            d.proxyEl.style.top = `${clientY - hPx / 2}px`;
            d.proxyEl.style.width = `${wPx}px`;
            d.proxyEl.style.height = `${hPx}px`;
            d.proxyEl.classList.toggle('is-rotated', Boolean(d.rotated));
        }
    }

    function beginTileDrag(ev, item, spec, placement, tileEl) {
        if (ev.button !== 0) return;
        const k = itemKey(item);
        const dim = GridEngine
            ? GridEngine.getEffectiveDimensions(spec, Boolean(placement.rotated))
            : { width: spec.w, height: spec.h };
        const wPx = dim.width * CELL_PX + (dim.width - 1) * GAP_PX;
        const hPx = dim.height * CELL_PX + (dim.height - 1) * GAP_PX;

        const proxy = document.createElement('div');
        proxy.className = `tarkov-drag-proxy ${placement.rotated ? 'is-rotated' : ''}`.trim();
        const img = document.createElement('img');
        img.src = safeIcon(item.icon, item);
        proxy.appendChild(img);
        document.body.appendChild(proxy);

        state.drag = {
            key: k,
            item,
            spec,
            rotated: Boolean(placement.rotated),
            startClientX: ev.clientX,
            startClientY: ev.clientY,
            lastClientX: ev.clientX,
            lastClientY: ev.clientY,
            offsetPxX: Math.min(wPx - 12, Math.max(12, ev.offsetX || wPx / 2)),
            offsetPxY: Math.min(hPx - 12, Math.max(12, ev.offsetY || hPx / 2)),
            targetX: placement.x,
            targetY: placement.y,
            valid: true,
            moved: false,
            tileEl,
            proxyEl: proxy,
        };
        proxy.style.display = 'none';
    }

    window.addEventListener('pointermove', (ev) => {
        const d = state.drag;
        if (!d) return;
        d.lastClientX = ev.clientX;
        d.lastClientY = ev.clientY;
        const dist = Math.hypot(ev.clientX - d.startClientX, ev.clientY - d.startClientY);
        if (!d.moved && dist >= 6) {
            d.moved = true;
            d.tileEl?.classList?.add('is-dragging');
            if (d.proxyEl) d.proxyEl.style.display = 'grid';
        }
        if (d.moved) {
            updateGhostForPointer(ev.clientX, ev.clientY);
        }
    });

    window.addEventListener('pointerup', () => {
        const d = state.drag;
        if (!d) return;
        d.tileEl?.classList?.remove('is-dragging');
        const wasMoved = d.moved;
        const target = { key: d.key, x: d.targetX, y: d.targetY, rotated: d.rotated, valid: d.valid };
        cancelActiveDrag();

        if (wasMoved && target.valid) {
            state.gridState.placements[target.key] = {
                ...state.gridState.placements[target.key],
                x: target.x,
                y: target.y,
                rotated: target.rotated,
            };
            renderInventoryView();
            send('invgrid:action', {
                action: 'place',
                key: target.key,
                x: target.x,
                y: target.y,
                rotated: target.rotated,
            });
        } else if (wasMoved && !target.valid) {
            showStatus('Espaço bloqueado ou ocupado na grade.');
        }
    });

    function renderInventoryView() {
        const items = Array.isArray(state.data.items) ? state.data.items : [];
        const gs = state.gridState || {};
        const g = gs.grid || { cols: 10, baseRows: 5, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 0, appliedExpansions: 0, maxExpansions: 5 };
        const cols = Math.max(6, Number(g.cols) || 10);
        const baseRows = Math.max(3, Number(g.baseRows) || 5);
        const totalRows = Math.max(Number(g.rows) || 5, Number(g.renderRows) || 5);
        const totalCells = cols * Number(g.rows || 5);

        const weightInfo = GridEngine
            ? (gs.weight || GridEngine.computeWeightSummary(items, {}, 0))
            : { usedKg: Number(state.data.weight || 0), maxKg: 35, freeKg: 35, ratio: 0 };

        const charTitle = gs.characterName || state.data.title || 'Bruxo(a)';
        if (headerTitleEl) headerTitleEl.textContent = charTitle;

        const placements = ensureClientPlacements(items);
        let occupiedCells = 0;
        for (const p of Object.values(placements)) {
            occupiedCells += (Number(p.w) || 1) * (Number(p.h) || 1);
        }

        if (slotsBadgeEl) slotsBadgeEl.textContent = `${occupiedCells} / ${totalCells} cél.`;
        if (weightBadgeEl) weightBadgeEl.textContent = `${Number(weightInfo.usedKg || 0).toFixed(1)} / ${Number(weightInfo.maxKg || 35).toFixed(1)} kg`;
        if (gridDimsEl) gridDimsEl.textContent = `${cols}×${g.rows || totalRows}`;

        if (weightDetailEl) weightDetailEl.textContent = `${Number(weightInfo.usedKg || 0).toFixed(1)} / ${Number(weightInfo.maxKg || 35).toFixed(1)} kg`;
        if (weightFreeEl) weightFreeEl.textContent = `${Number(weightInfo.freeKg || 0).toFixed(1)} kg livres`;
        if (weightBarEl) {
            const pct = Math.min(100, Math.round((Number(weightInfo.ratio) || 0) * 100));
            weightBarEl.style.width = `${pct}%`;
            weightBarEl.classList.toggle('is-warn', pct >= 75 && pct < 95);
            weightBarEl.classList.toggle('is-danger', pct >= 95);
        }
        if (expansionTagEl) {
            const applied = Number(g.appliedExpansions || 0);
            const maxExp = Number(g.maxExpansions || 5);
            expansionTagEl.textContent = applied > 0 ? `+${applied}/${maxExp} Extensões` : 'Mochila Base';
        }
        if (invCapTextEl) invCapTextEl.textContent = `${occupiedCells}/${totalCells}`;
        if (invCapBarEl) invCapBarEl.style.width = `${Math.min(100, Math.round((occupiedCells / Math.max(1, totalCells)) * 100))}%`;

        // Categories
        if (invCatListEl) {
            const cats = computeCategories(items);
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
        const serverPins = Array.isArray(gs.safePins) ? gs.safePins : [];
        const mergedPins = serverPins.length > 0 ? serverPins : state.safePins;
        const safeItems = [];
        for (const pin of mergedPins) {
            const hit = items.find((i) => itemKey(i) === pin);
            if (hit && !safeItems.includes(hit)) safeItems.push(hit);
        }
        for (const i of items) {
            if (safeItems.length >= 4) break;
            if (i.metadata?.safe === true && !safeItems.includes(i)) safeItems.push(i);
        }
        const safeNodes = [];
        for (let idx = 0; idx < 4; idx++) {
            safeNodes.push(createSafeCell(safeItems[idx] || null));
        }
        safeGridEl?.replaceChildren(...safeNodes);

        // Background matrix slots
        document?.documentElement?.style?.setProperty?.('--inv-cols', String(cols));
        document?.documentElement?.style?.setProperty?.('--inv-rows', String(totalRows));
        if (gridBgCellsEl) {
            const bgNodes = [];
            const totalSlots = cols * totalRows;
            for (let idx = 0; idx < totalSlots; idx++) {
                const rowIdx = Math.floor(idx / cols);
                const cell = document.createElement('div');
                cell.className = `bg-slot ${rowIdx >= baseRows ? 'is-bonus-row' : ''}`.trim();
                bgNodes.push(cell);
            }
            gridBgCellsEl.replaceChildren(...bgNodes);
        }

        // Multi-cell Tarkov Tiles
        const step = CELL_PX + GAP_PX;
        const tileNodes = [];
        let matchingCount = 0;

        for (const item of items) {
            const k = itemKey(item);
            const spec = resolveClientSpec(item);
            const matched = itemMatchesFilter(item, spec);
            if (matched) matchingCount++;

            const p = placements[k] || { x: 0, y: 0, w: spec.w, h: spec.h, rotated: false };
            const dim = GridEngine
                ? GridEngine.getEffectiveDimensions(spec, Boolean(p.rotated))
                : { width: p.rotated ? spec.h : spec.w, height: p.rotated ? spec.w : spec.h };

            const tile = document.createElement('div');
            if (tile.dataset) tile.dataset.itemKey = k;
            tile.className = [
                'tarkov-item',
                `rarity-${spec.rarity || 'common'}`,
                k === state.selectedKey ? 'is-selected' : '',
                p.rotated ? 'is-rotated' : '',
                !matched ? 'is-dimmed' : '',
                state.consumingKeys.has(k) ? 'is-consuming' : '',
            ].filter(Boolean).join(' ');

            tile.style.left = `${Number(p.x || 0) * step}px`;
            tile.style.top = `${Number(p.y || 0) * step}px`;
            tile.style.width = `${dim.width * CELL_PX + (dim.width - 1) * GAP_PX}px`;
            tile.style.height = `${dim.height * CELL_PX + (dim.height - 1) * GAP_PX}px`;
            tile.title = `${spec.label} (${dim.width}×${dim.height} • ${(spec.weightKg * Math.max(1, Number(item.amount || 1))).toFixed(2)} kg)`;

            const dimSpan = document.createElement('span');
            dimSpan.className = 'tile-dim';
            dimSpan.textContent = `${dim.width}×${dim.height}`;

            const img = document.createElement('img');
            img.className = 'tile-icon';
            img.src = safeIcon(item.icon, item);
            img.onerror = () => { if (img.src !== DEFAULT_ICON) img.src = DEFAULT_ICON; };
            img.alt = '';

            const wtSpan = document.createElement('span');
            wtSpan.className = 'tile-weight';
            wtSpan.textContent = `${(spec.weightKg * Math.max(1, Number(item.amount || 1))).toFixed(1)}kg`;

            const qtySpan = document.createElement('span');
            qtySpan.className = 'tile-qty';
            qtySpan.textContent = `×${Number(item.amount || 1)}`;

            tile.append(dimSpan, img, wtSpan, qtySpan);
            if (p.rotated) {
                const rotSpan = document.createElement('span');
                rotSpan.className = 'tile-rot-badge';
                rotSpan.textContent = '↻';
                tile.appendChild(rotSpan);
            }

            tile.addEventListener('pointerdown', (ev) => {
                if (!matched) return;
                state.selectedKey = k;
                beginTileDrag(ev, item, spec, p, tile);
            });
            tile.addEventListener('click', () => {
                state.selectedKey = k;
                renderInventoryView();
            });
            tile.addEventListener('dblclick', () => {
                if (item.usable) triggerUseItem(item);
            });
            tileNodes.push(tile);
        }
        tarkovItemsEl?.replaceChildren(...tileNodes);

        if (invCountLabelEl) {
            invCountLabelEl.textContent = state.category === 'Todos' && !state.query
                ? `${items.length} item(ns) • Arraste ou pressione R`
                : `${matchingCount}/${items.length} em "${state.category}"`;
        }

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

        const k = itemKey(selected);
        const spec = resolveClientSpec(selected);
        const placement = state.gridState.placements?.[k] || { w: spec.w, h: spec.h, rotated: false };
        const dim = GridEngine
            ? GridEngine.getEffectiveDimensions(spec, Boolean(placement.rotated))
            : { width: spec.w, height: spec.h };
        const qty = Math.max(1, Number(selected.amount || 1));

        if (insSourceEl) insSourceEl.textContent = `${spec.category.toUpperCase()} • ${selected.source === 'native' ? 'NATIVO' : 'ARCANUM'}`;
        if (insSizeBadgeEl) insSizeBadgeEl.textContent = `${dim.width}×${dim.height}${placement.rotated ? ' ↻' : ''}`;
        if (insHeroImgEl) {
            insHeroImgEl.src = safeIcon(selected.icon, selected);
            insHeroImgEl.onerror = () => { if (insHeroImgEl.src !== DEFAULT_ICON) insHeroImgEl.src = DEFAULT_ICON; };
        }
        if (insNameEl) insNameEl.textContent = spec.label || selected.label || selected.name || 'Item';
        if (insDescEl) insDescEl.textContent = selected.description || 'Objeto catalogado na mochila do bruxo.';

        const stats = [
            { label: 'Quantidade', value: `×${qty}` },
            { label: 'Peso Unit. / Total', value: `${spec.weightKg.toFixed(2)} / ${(spec.weightKg * qty).toFixed(2)} kg` },
            { label: 'Dimensão', value: `${dim.width}×${dim.height} células` },
            { label: 'Rotação', value: spec.rotatable ? 'Livre (Tecla R)' : 'Fixa' },
        ];
        const statNodes = stats.map((st) => {
            const box = document.createElement('div');
            box.className = 'ins-stat';
            const kl = document.createElement('span');
            kl.textContent = st.label;
            const v = document.createElement('strong');
            v.textContent = st.value;
            box.append(kl, v);
            return box;
        });
        insMetaGridEl?.replaceChildren(...statNodes);

        if (insBtnRotate) {
            insBtnRotate.disabled = !spec.rotatable;
            insBtnRotate.onclick = () => send('invgrid:action', { action: 'rotate', key: k });
        }

        const mergedPins = (state.gridState.safePins?.length ? state.gridState.safePins : state.safePins) || [];
        const isPinned = mergedPins.includes(k);
        if (insBtnSafe) {
            insBtnSafe.textContent = isPinned ? 'Soltar Seguro' : 'Fixar Seguro';
            insBtnSafe.onclick = () => {
                const nextSafe = !isPinned;
                if (nextSafe) {
                    state.safePins = [k, ...state.safePins.filter((x) => x !== k)].slice(0, 4);
                } else {
                    state.safePins = state.safePins.filter((x) => x !== k);
                }
                try { window.localStorage?.setItem(SAFE_PIN_KEY, JSON.stringify(state.safePins)); } catch (_) { }
                send('invgrid:action', { action: 'safe', key: k, safe: nextSafe });
                renderInventoryView();
            };
        }

        if (insBtnUse) {
            insBtnUse.classList.toggle('hidden', !selected.usable);
            insBtnUse.onclick = () => triggerUseItem(selected);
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
        cancelActiveDrag();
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
    organizeBtn?.addEventListener('click', () => {
        cancelActiveDrag();
        send('invgrid:action', { action: 'organize' });
        showStatus('Organizando itens por tamanho na mochila...');
    });
    document.getElementById('inv-refresh')?.addEventListener('click', () => {
        send('refresh', {});
        send('invgrid:action', { action: 'request' });
    });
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
            cancelActiveDrag();
            send('nativeSettings', {});
            return;
        }
        if (ev.key === 'Escape') {
            ev.preventDefault();
            if (state.drag) {
                cancelActiveDrag();
                return;
            }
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
        if (state.mode === 'inventory' && k === 'r' && !ev.repeat) {
            ev.preventDefault();
            if (state.drag) {
                if (!state.drag.spec?.rotatable) {
                    showStatus('Este item não pode ser rotacionado.');
                    return;
                }
                state.drag.rotated = !state.drag.rotated;
                updateGhostForPointer(state.drag.lastClientX ?? state.drag.startClientX, state.drag.lastClientY ?? state.drag.startClientY);
                return;
            }
            if (state.selectedKey) {
                send('invgrid:action', { action: 'rotate', key: state.selectedKey });
            }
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
        send('invgrid:action', { action: 'request' });
    });

    window.addEventListener('viccs:inventory:grid:state', (ev) => {
        const next = ev.detail;
        if (!next || typeof next !== 'object') return;
        state.gridState = {
            ...state.gridState,
            ...next,
        };
        if (Array.isArray(next.items)) {
            state.data = {
                ...state.data,
                title: next.characterName || state.data.title,
                items: next.items,
            };
        }
        if (next.house) applyTheme(next.house);
        if (state.selectedKey && !(next.items || state.data.items || []).some((it) => itemKey(it) === state.selectedKey)) {
            state.selectedKey = '';
        }
        if (state.mode === 'inventory') renderInventoryView();
    });

    window.addEventListener('viccs:inventory:consumed', (ev) => {
        const info = ev.detail || {};
        if (!info.consumed) return;
        const k = String(info.key || '');
        if (k) {
            state.consumingKeys.add(k);
            const tileEl = tarkovItemsEl?.querySelector?.(`[data-item-key="${CSS.escape(k)}"]`);
            if (tileEl) {
                tileEl.classList.add('is-consuming');
                spawnConsumeFloatingText(tileEl, info.floatingText || '-1');
            }
            setTimeout(() => state.consumingKeys.delete(k), 600);
        }
        playUiMicroChime(Boolean(info.isExpander));
        showStatus(`${info.label || 'Item'} utilizado (${info.floatingText || '-1'}).`);
    });

    window.addEventListener('viccs:inventory:expanded', () => {
        if (gridStageEl) {
            gridStageEl.classList.add('is-expanded-flash');
            setTimeout(() => gridStageEl.classList.remove('is-expanded-flash'), 1200);
        }
        showStatus('Mochila Mágica expandida em tempo real!');
    });

    window.addEventListener('viccs:theme', (ev) => applyTheme(ev.detail?.house));
    window.addEventListener('actionError', (ev) => {
        clearPendingConsumeState();
        showStatus(ev.detail?.message || 'Não foi possível concluir esta ação.');
        if (state.mode === 'inventory') renderInventoryView();
    });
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
    send('invgrid:action', { action: 'request' });
    renderInventoryView();
})();

