'use strict';

(() => {
    const SAFE_PIN_KEY = 'viccs_accio_safe_pins_v1';
    const HL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/items';
    const BROOM_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/brooms';
    const DEFAULT_ICON = `${HL_ICON_BASE}/item-generic.png`;
    const ITEM_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/items';
    const GridEngine = window.ViccsInventoryGrid || (typeof ViccsInventoryGrid !== 'undefined' ? ViccsInventoryGrid : null);
    const EquipmentAssets = window.ViccsEquipmentAssets || (typeof ViccsEquipmentAssets !== 'undefined' ? ViccsEquipmentAssets : null);
    let cellPx = 50;
    let gapPx = 4;
    const BROOM_ID_PATTERN = /^(?:native:)?(?:mount_)?broom[a-z0-9_]*$/i;
    const BROOM_ICONS = Object.freeze({
        broommoontrimmer: `${BROOM_ICON_BASE}/moontrimmer.jpg`,
        moontrimmer: `${BROOM_ICON_BASE}/moontrimmer.jpg`,
        broomyewweaver: `${BROOM_ICON_BASE}/yewweaver.jpg`,
        broomwindwisp: `${BROOM_ICON_BASE}/windwisp.jpg`,
        broomemberdash: `${BROOM_ICON_BASE}/emberdash.jpg`,
        broomlicketyswift: `${BROOM_ICON_BASE}/licketyswift.jpg`,
        broombrightspark: `${BROOM_ICON_BASE}/brightspark.jpg`,
        broomnightdancer: `${BROOM_ICON_BASE}/nightdancer.jpg`,
        broomwildfire: `${BROOM_ICON_BASE}/wildfire.jpg`,
        broomsilverarrow: `${BROOM_ICON_BASE}/silverarrow.jpg`,
    });

    const HOUSE_PT = Object.freeze({
        gryffindor: 'GRIFINÓRIA',
        slytherin: 'SONSERINA',
        ravenclaw: 'CORVINAL',
        hufflepuff: 'LUFA-LUFA',
    });

    const RARITY_LABELS = Object.freeze({
        common: 'Comum',
        uncommon: 'Incomum',
        rare: 'Raro',
        arcane: 'Arcano',
        legendary: 'Lendário',
    });

    const QUALITY_LABELS = Object.freeze({
        common: 'Comum',
        fine: 'Boa',
        superior: 'Superior',
        masterwork: 'Obra-prima',
    });

    const STAGE_LABELS = Object.freeze({
        raw: 'Bruto',
        refined: 'Refinado',
        final: 'Final',
        none: '',
    });

    const SORT_LABELS = Object.freeze({
        default: 'Padrão',
        category: 'Categoria',
        name: 'Nome',
        weight: 'Peso',
        rarity: 'Raridade/Qualidade',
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
        { id: 'Broom', label: 'Vassoura', col: 'right', isBroom: true },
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
    const stagePillsEl = document.getElementById('inv-stage-pills');
    const sortSelectEl = document.getElementById('inv-sort-select');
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
    const gridScrollEl = document.querySelector?.('.inv-grid-scroll') || gridStageEl?.parentElement?.parentElement || null;
    const gridBgCellsEl = document.getElementById('inv-tarkov-cells');
    const ghostBoxEl = document.getElementById('inv-ghost-box');
    const tarkovItemsEl = document.getElementById('inv-tarkov-items');
    const invCountLabelEl = document.getElementById('inv-count-label');
    const filtersPaneEl = document.getElementById('inv-filters-pane');
    const inspectPaneEl = document.getElementById('inv-inspect-pane');
    const toggleFiltersBtn = document.getElementById('inv-toggle-filters');
    const toggleInspectBtn = document.getElementById('inv-toggle-inspect');

    const inspectEmptyEl = document.getElementById('inv-inspect-empty');
    const inspectCardEl = document.getElementById('inv-inspect-card');
    const insSourceEl = document.getElementById('ins-source');
    const insSizeBadgeEl = document.getElementById('ins-size-badge');
    const insStage25dEl = document.getElementById('ins-stage-25d');
    const insDurabilityWrapEl = document.getElementById('ins-durability-wrap');
    const insDurabilityTextEl = document.getElementById('ins-durability-text');
    const insDurabilityBarEl = document.getElementById('ins-durability-bar');
    const insHeroImgEl = document.getElementById('ins-hero-img');
    const insNameEl = document.getElementById('ins-name');
    const insDescEl = document.getElementById('ins-desc');
    const insMetaGridEl = document.getElementById('ins-meta-grid');
    const insBtnRotate = document.getElementById('ins-btn-rotate');
    const insBtnSafe = document.getElementById('ins-btn-safe');
    const insDropRowEl = document.getElementById('ins-drop-row');
    const insDropQtyWrapEl = document.getElementById('ins-drop-qty-wrap');
    const insDropQtyDecBtn = document.getElementById('ins-drop-qty-dec');
    const insDropQtyInputEl = document.getElementById('ins-drop-qty');
    const insDropQtyIncBtn = document.getElementById('ins-drop-qty-inc');
    const insDropQtyAllBtn = document.getElementById('ins-drop-qty-all');
    const insBtnDrop = document.getElementById('ins-btn-drop');
    const insDropHintEl = document.getElementById('ins-drop-hint');
    const insBtnEquip = document.getElementById('ins-btn-equip');
    const insBtnUse = document.getElementById('ins-btn-use');
    const insBroomNoteEl = document.getElementById('ins-broom-note');

    const eqSlotTabsEl = document.getElementById('eq-slot-tabs');
    const eqSearchEl = document.getElementById('eq-search');
    const eqCatalogListEl = document.getElementById('eq-catalog-list');
    const eqLoadMoreBtn = document.getElementById('eq-load-more');
    const eqCompareBarEl = document.getElementById('eq-compare-bar');
    const eqCompareHintEl = document.getElementById('eq-compare-hint');
    const eqCmpCurIconEl = document.getElementById('eq-cmp-cur-icon');
    const eqCmpCurNameEl = document.getElementById('eq-cmp-cur-name');
    const eqCmpCurMetaEl = document.getElementById('eq-cmp-cur-meta');
    const eqCmpSelIconEl = document.getElementById('eq-cmp-sel-icon');
    const eqCmpSelNameEl = document.getElementById('eq-cmp-sel-name');
    const eqCmpSelMetaEl = document.getElementById('eq-cmp-sel-meta');
    const eqSlotsLeftEl = document.getElementById('eq-slots-left');
    const eqSlotsRightEl = document.getElementById('eq-slots-right');
    const avatarHostEl = document.getElementById('inv-avatar-host');
    const statusMsgEl = document.getElementById('inv-status-msg');
    const invToastEl = document.getElementById('inv-toast');
    const invToastTextEl = document.getElementById('inv-toast-text');

    const EQ_SLOT_ALIASES = Object.freeze({
        head: 'Head',
        face: 'Face',
        neck: 'Neck',
        hand: 'Hand',
        outfit: 'Outfit',
        back: 'Back',
    });
    const KNOWN_WEARABLES = Object.freeze({
        diagon_school_robes: {
            slot: 'Back',
            nativeGearId: 'Back_001_Basic',
            label: 'Túnica Escolar Simples',
            icon: `${HL_ICON_BASE}/school-robe.png`,
            category: 'Equipamentos',
        },
    });
    const EMPTY_SLOT_ICON_FALLBACKS = Object.freeze({
        Head: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Headwear.png',
        Face: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Face.png',
        Neck: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Neck.png',
        Hand: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Jewelry.png',
        Outfit: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Outfit.png',
        Back: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Back.png',
        Wand: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Wand.png',
        Broom: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Empty_Broom.png',
    });
    const EQ_APPLY_TIMEOUT_MS = 3500;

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

    function readCssPx(varName, fallback) {
        try {
            if (typeof window.getComputedStyle !== 'function' || !document?.documentElement) return fallback;
            const raw = window.getComputedStyle(document.documentElement).getPropertyValue(varName);
            const val = parseFloat(raw);
            return Number.isFinite(val) && val > 0 ? val : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function applyResponsiveGridMetrics(cols = 10) {
        const safeCols = Math.max(4, Number(cols) || 10);
        const vpW = Number(window?.innerWidth) || 0;
        const baseGap = vpW > 0 && vpW <= 1180 ? 3 : 4;
        let nextCell = vpW > 0
            ? (vpW <= 900 ? 38 : (vpW <= 1180 ? 40 : (vpW <= 1400 ? 46 : 52)))
            : readCssPx('--inv-cell', 50);

        const scrollWidth = Number(gridScrollEl?.clientWidth) || 0;
        if (scrollWidth > 0) {
            const padAndFrame = vpW > 0 && vpW <= 1180 ? 36 : 48;
            const availW = Math.max(220, scrollWidth - padAndFrame);
            const fitCell = Math.floor((availW - (safeCols - 1) * baseGap) / safeCols);
            nextCell = Math.max(28, Math.min(54, fitCell));
        } else {
            nextCell = Math.max(28, Math.min(54, nextCell));
        }

        cellPx = nextCell;
        gapPx = baseGap;
        document?.documentElement?.style?.setProperty?.('--inv-cell', `${cellPx}px`);
        document?.documentElement?.style?.setProperty?.('--inv-gap', `${gapPx}px`);
        return { cellPx, gapPx };
    }

    function isCompactViewport() {
        const vpW = Number(window?.innerWidth) || 0;
        return vpW > 0 && vpW <= 900;
    }

    function setMobilePaneOpen(pane, open) {
        if (pane === 'filters') {
            filtersPaneEl?.classList?.toggle?.('is-mobile-open', Boolean(open));
            toggleFiltersBtn?.setAttribute?.('aria-expanded', open ? 'true' : 'false');
        } else if (pane === 'inspect') {
            inspectPaneEl?.classList?.toggle?.('is-mobile-open', Boolean(open));
            toggleInspectBtn?.setAttribute?.('aria-expanded', open ? 'true' : 'false');
        }
    }

    function isBroomItemClient(item) {
        if (!item || typeof item !== 'object') return false;
        const kind = String(item.kind || '').trim().toLowerCase();
        if (kind === 'mount') return true;
        const holder = String(item.holder || '').trim().toLowerCase();
        if (holder === 'broomstorage' || holder === 'activebroom') return true;
        const itemId = String(item.itemId || '').trim().toLowerCase();
        const name = String(item.name || '').trim().toLowerCase();
        return BROOM_ID_PATTERN.test(itemId) || BROOM_ID_PATTERN.test(name) || name === 'moontrimmer';
    }

    function isWiggenweldItemClient(item) {
        if (!item || typeof item !== 'object') return false;
        if (item.source !== 'native') return false;
        const itemId = String(item.itemId || '').trim().toLowerCase();
        const name = String(item.name || '').trim().toLowerCase();
        const holder = String(item.holder || '').trim().toLowerCase();
        return itemId === 'woundcleaning'
            || name === 'native:wiggenweld_potion'
            || name === 'native:woundcleaning'
            || (holder === 'healthpotionstorage' && (!itemId || itemId === 'woundcleaning'));
    }

    function translateInventoryActionError(rawMessage) {
        const msg = String(rawMessage || '').trim();
        if (!msg) return 'Não foi possível concluir esta ação.';
        const upper = msg.toUpperCase();
        if (upper.includes('USE_DECLINED')) return 'O jogo recusou usar a poção agora (verifique se está com vida cheia ou em menu).';
        if (upper.includes('USE_UNAVAILABLE')) return 'Uso de item indisponível no jogo neste momento.';
        if (upper.includes('USE_MISSING_ITEM')) return 'Você não possui este item no inventário do jogo.';
        if (upper.includes('USE_TIMEOUT')) return 'Tempo esgotado aguardando o jogo consumir o item.';
        if (upper.includes('USE_IN_PROGRESS')) return 'Já existe outro uso de item em andamento; aguarde.';
        if (upper.includes('USE_INVALID_RESULT')) return 'O jogo retornou uma resposta inválida ao usar o item.';
        if (upper.includes('NATIVE_USE_COUNT_MISMATCH')) return 'A contagem do inventário não confirmou o consumo de 1 unidade.';
        if (upper.includes('NATIVE_APPLY_FAILED')) return 'O jogo recusou aplicar a alteração no inventário.';
        if (upper.includes('NATIVE_APPLY_TIMEOUT')) return 'Tempo esgotado aguardando confirmação do inventário.';
        if (upper.includes('HMP_INVENTORY_NOT_USABLE') || upper.includes('CANNOT BE USED')) return 'Este item não pode ser usado pelo inventário.';
        if (upper.includes('HMP_INVENTORY_SLOT_EMPTY')) return 'Este espaço do inventário está vazio.';
        if (upper.includes('PLAYER_DISCONNECTED')) return 'Jogador desconectado durante a ação.';
        return msg;
    }

    function isBroomEquippedClient(item) {
        if (!item || typeof item !== 'object') return false;
        const holder = String(item.holder || '').trim().toLowerCase();
        return holder === 'activebroom' || item.equipped === true;
    }

    function resolveBroomSummary() {
        if (state.gridState?.brooms && Array.isArray(state.gridState.brooms.owned)) {
            return state.gridState.brooms;
        }
        const ownedMap = new Map();
        const equippedKeys = [];
        const duplicateKeys = [];
        for (const item of Array.isArray(state.data.items) ? state.data.items : []) {
            if (!isBroomItemClient(item)) continue;
            const k = itemKey(item);
            const activeHolder = String(item.holder || '').trim().toLowerCase() === 'activebroom';
            const equipped = isBroomEquippedClient(item);
            if (ownedMap.has(k)) {
                if (!duplicateKeys.includes(k)) duplicateKeys.push(k);
                const prev = ownedMap.get(k);
                if (activeHolder && !prev.equipped) {
                    prev.holder = item.holder;
                    prev.equipped = true;
                    if (!equippedKeys.includes(k)) equippedKeys.unshift(k);
                }
                continue;
            }
            const entry = {
                key: k,
                source: item.source === 'native' ? 'native' : 'custom',
                itemId: item.itemId || null,
                name: item.name || item.itemId || 'broom',
                label: item.label || item.itemId || item.name || 'Vassoura',
                holder: item.holder || null,
                variation: item.variation || null,
                amount: Math.max(1, Number(item.amount || 1)),
                icon: item.icon || '',
                equipped,
            };
            ownedMap.set(k, entry);
            if (entry.equipped) {
                if (activeHolder) equippedKeys.unshift(k);
                else equippedKeys.push(k);
            }
        }
        const owned = [...ownedMap.values()];
        const equippedKey = equippedKeys[0] || null;
        return {
            owned,
            count: owned.length,
            equippedKey,
            equippedItem: equippedKey ? ownedMap.get(equippedKey) : null,
            hasConflict: equippedKeys.length > 1,
            duplicateKeys,
            capability: {
                canEquipServerSide: false,
                knownStorageHolder: 'BroomStorage',
                knownEquippedHolder: 'ActiveBroom',
                unknownEquippedHolder: false,
                missingContract: 'player.inventory.move(itemId, { fromHolder: "BroomStorage", toHolder: "ActiveBroom", count: 1 }, callback)',
                reason: 'Aguardando confirmação da capacidade de troca do servidor; até lá, troque a vassoura pelo menu nativo do jogo.',
            },
        };
    }

    function safeIcon(url, item = null) {
        if (item && typeof item === 'object') {
            const customName = String(item.name || '').trim().toLowerCase();
            if (CUSTOM_ITEM_ICONS[customName]) return CUSTOM_ITEM_ICONS[customName];
            if (BROOM_ICONS[customName]) return BROOM_ICONS[customName];
            if (customName.startsWith('native:') && BROOM_ICONS[customName.slice(7)]) return BROOM_ICONS[customName.slice(7)];
            if (customName.includes('expander') || customName.includes('mochila')) return `${HL_ICON_BASE}/magic-bag-expander.png`;

            const itemId = String(item.itemId || '').trim();
            const itemIdLower = itemId.toLowerCase();
            if (BROOM_ICONS[itemIdLower]) return BROOM_ICONS[itemIdLower];
            if (isBroomItemClient(item)) return `${BROOM_ICON_BASE}/moontrimmer.jpg`;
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

    const warnedIconFailures = new Set();
    function warnAndFallbackIcon(imgEl, itemName, fallbackUrl = DEFAULT_ICON) {
        const failedSrc = String(imgEl?.getAttribute?.('src') || imgEl?.src || '').trim();
        const safeName = String(itemName || 'item').trim() || 'item';
        const dedupeKey = `${safeName}|${failedSrc}`;
        if (failedSrc && !warnedIconFailures.has(dedupeKey)) {
            warnedIconFailures.add(dedupeKey);
            try {
                console.warn('[inventory] ícone falhou:', safeName, failedSrc);
            } catch (_) { }
        }
        const target = fallbackUrl || DEFAULT_ICON;
        if (imgEl && imgEl.src !== target) {
            imgEl.onerror = null;
            imgEl.src = target;
        }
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

    function playEquipChime(kind = 'equip') {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!consumeChimeCtx) consumeChimeCtx = new Ctx();
            if (consumeChimeCtx.state === 'suspended') {
                void consumeChimeCtx.resume().catch(() => {});
            }
            const now = consumeChimeCtx.currentTime;
            const presets = {
                equip: { freqs: [523.25, 659.25, 783.99], type: 'triangle', step: 0.05, dur: 0.2, peak: 0.048 },
                unequip: { freqs: [587.33, 440.0], type: 'sine', step: 0.055, dur: 0.19, peak: 0.04 },
                error: { freqs: [196.0, 155.56], type: 'sawtooth', step: 0.075, dur: 0.14, peak: 0.03 },
            };
            const p = presets[kind] || presets.equip;
            p.freqs.forEach((hz, idx) => {
                const start = now + idx * p.step;
                const osc = consumeChimeCtx.createOscillator();
                const gain = consumeChimeCtx.createGain();
                osc.type = p.type;
                osc.frequency.setValueAtTime(hz, start);
                gain.gain.setValueAtTime(0.0001, start);
                gain.gain.exponentialRampToValueAtTime(p.peak, start + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, start + p.dur);
                osc.connect(gain);
                gain.connect(consumeChimeCtx.destination);
                osc.start(start);
                osc.stop(start + p.dur + 0.02);
            });
        } catch (_) { }
    }

    function normEqKey(v) {
        return String(v || '').trim().toLowerCase();
    }

    function getEmptySlotIcon(slotId) {
        if (EquipmentAssets?.resolveEmptySlotIcon) {
            return EquipmentAssets.resolveEmptySlotIcon(slotId);
        }
        return EMPTY_SLOT_ICON_FALLBACKS[slotId] || EMPTY_SLOT_ICON_FALLBACKS.Outfit;
    }

    function normalizeEquippedSlot(raw, slotId = '') {
        if (raw === null || raw === undefined || raw === false) return null;
        if (typeof raw === 'string') {
            const trimmed = raw.trim();
            if (!trimmed) return null;
            return {
                slot: slotId || null,
                itemId: trimmed,
                nativeGearId: trimmed,
                sourceKey: null,
                name: null,
                variation: null,
                label: null,
                icon: '',
            };
        }
        if (typeof raw === 'object') {
            const id = String(raw.itemId || raw.nativeGearId || '').trim();
            const srcKey = String(raw.sourceKey || raw.name || '').trim();
            const label = raw.label ? String(raw.label).trim() : null;
            const variation = raw.variation ? String(raw.variation).trim() : null;
            if (!id && !srcKey && !label) return null;
            return {
                ...raw,
                slot: slotId || raw.slot || null,
                itemId: id || srcKey || null,
                nativeGearId: String(raw.nativeGearId || id || '').trim() || null,
                sourceKey: srcKey || null,
                name: raw.name ? String(raw.name).trim() : (srcKey || null),
                variation: variation || null,
                label,
                icon: String(raw.icon || '').trim(),
            };
        }
        return null;
    }

    function normalizeEquippedMap(rawMap) {
        const out = {};
        if (!rawMap || typeof rawMap !== 'object') return out;
        for (const [k, v] of Object.entries(rawMap)) {
            const normSlot = EQ_SLOT_ALIASES[normEqKey(k)] || k;
            const entry = normalizeEquippedSlot(v, normSlot);
            if (entry) out[normSlot] = entry;
        }
        return out;
    }

    function getNormalizedEquipped(slotId) {
        const raw = state.equipment?.equipped?.[slotId];
        return normalizeEquippedSlot(raw, slotId);
    }

    function isGearEntryEquipped(entry, equippedSlot) {
        const eq = normalizeEquippedSlot(equippedSlot);
        if (!entry || !eq) return false;
        const gSrc = normEqKey(entry.sourceKey || entry.name);
        const eqSrc = normEqKey(eq.sourceKey || eq.name);
        if (gSrc && eqSrc && gSrc === eqSrc) return true;
        const gId = normEqKey(entry.nativeGearId || entry.itemId);
        const eqId = normEqKey(eq.nativeGearId || eq.itemId);
        if (!gId || !eqId || gId !== eqId) return false;
        const gVar = normEqKey(entry.variation);
        const eqVar = normEqKey(eq.variation);
        // Se g.variation existir e equippedSlot.variation estiver vazio/ausente, ainda dá match pelo itemId normalizado
        if (!gVar || !eqVar) return true;
        return gVar === eqVar;
    }

    function resolveWearableMeta(invItem) {
        if (!invItem || typeof invItem !== 'object') return null;
        if (isBroomItemClient(invItem)) return null;
        const rawName = normEqKey(invItem.name || invItem.item || invItem.sourceKey);
        const known = KNOWN_WEARABLES[rawName] || KNOWN_WEARABLES[normEqKey(invItem.itemId)];
        const rawSlot = invItem.metadata?.equipSlot || invItem.equipSlot || known?.slot || '';
        const targetSlot = EQ_SLOT_ALIASES[normEqKey(rawSlot)] || null;
        const hasNativeGearId = Boolean(invItem.metadata?.nativeGearId || invItem.nativeGearId);
        const isWearable = Boolean(
            known
            || normEqKey(invItem.kind) === 'gear'
            || invItem.metadata?.wearable === true
            || (rawSlot && targetSlot)
            || (hasNativeGearId && targetSlot)
        );
        if (!isWearable || !targetSlot) return null;
        const nativeGearId = String(invItem.metadata?.nativeGearId || invItem.nativeGearId || known?.nativeGearId || invItem.itemId || invItem.name || '').trim();
        const sourceKey = String(invItem.sourceKey || invItem.name || invItem.item || known?.nativeGearId || nativeGearId).trim();
        return {
            slot: targetSlot,
            itemId: nativeGearId,
            nativeGearId,
            sourceKey,
            name: sourceKey,
            label: String(invItem.metadata?.gearLabel || invItem.gearLabel || invItem.label || known?.label || nativeGearId).trim(),
            icon: invItem.icon || known?.icon || '',
            category: invItem.category || known?.category || 'Equipamentos',
            variation: invItem.variation || null,
            isCustomWearable: true,
        };
    }

    function rowKeyForGear(slot, itemId, variation, sourceKey) {
        return `${slot}|${normEqKey(sourceKey || itemId)}|${normEqKey(variation)}`;
    }

    const state = {
        mode: 'inventory',
        house: 'gryffindor',
        data: { title: 'Inventário', items: [], custom: [], native: [], usedSlots: 0, weight: 0, container: { slots: 50, maxWeight: 35 } },
        gridState: {
            characterName: '',
            grid: { cols: 10, baseRows: 5, maxRows: 10, rows: 5, renderRows: 5, totalCells: 50, occupiedCells: 0, bonusRows: 0, appliedExpansions: 0, maxExpansions: 5 },
            weight: { usedKg: 0, maxKg: 35, freeKg: 35, ratio: 0, overloaded: false },
            categories: ['Todos', 'Consumíveis', 'Poções', 'Equipamentos', 'Ferramentas', 'Feitiços & Livros', 'Missão & Cartas', 'Colecionáveis', 'Materiais', 'Ingredientes & Outros'],
            placements: {},
            itemSpecs: {},
            safePins: loadSafePins(),
        },
        category: 'Todos',
        stage: 'all',
        sortBy: 'default',
        query: '',
        selectedKey: '',
        dropQty: 1,
        dropQtyKey: '',
        safePins: loadSafePins(),
        consumingKeys: new Set(),
        pendingUseKey: '',
        pendingUseTimer: null,
        pendingPotionKey: '',
        pendingPotionTimer: null,
        pendingBroomKey: '',
        pendingBroomTimer: null,
        lastActionSeq: 0,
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
        pendingEquip: null,
        eqDrag: null,
        eqCompareItem: null,
        eqSlotAnim: {},
        eqErrorRowKey: '',
        eqErrorRowTimer: null,
        statusTimer: null,
        toastTimer: null,
        toastHideTimer: null,
        avatarCtrl: null,
    };

    let lastInvModeLog = '';
    function logInventoryAvatarDiag(reason, extra = {}) {
        try {
            if (typeof console?.info === 'function') {
                console.info(`[viccs-avatar-hole][inventory] ${reason} ${JSON.stringify(extra)}`);
            }
        } catch (_) { }
    }

    function getAvatar() {
        if (!state.avatarCtrl) {
            if (!window.ViccsAvatarHole?.attach || !avatarHostEl) {
                logInventoryAvatarDiag('attach_missing', {
                    hasHelper: Boolean(window.ViccsAvatarHole?.attach),
                    hasHost: Boolean(avatarHostEl),
                });
                return null;
            }
            state.avatarCtrl = window.ViccsAvatarHole.attach(avatarHostEl, {
                owner: 'inventory',
                framing: 'full',
                yaw: -15,
                surround: '#0A0808',
                backdrop: { match: false, color: '#0A0808' },
                readyTimeoutMs: 5000,
                boundsRetryMs: 450,
                stateLogThrottleMs: 1500,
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

    function showToast(msg, kind = 'info', durationMs = 2800) {
        if (!invToastEl || !invToastTextEl) return;
        if (state.toastTimer) {
            clearTimeout(state.toastTimer);
            state.toastTimer = null;
        }
        if (state.toastHideTimer) {
            clearTimeout(state.toastHideTimer);
            state.toastHideTimer = null;
        }
        if (!msg) {
            invToastEl.classList?.add('hidden');
            invToastEl.classList?.remove('is-leaving', 'is-equip', 'is-unequip', 'is-error', 'is-info');
            invToastTextEl.textContent = '';
            return;
        }
        invToastTextEl.textContent = String(msg);
        invToastEl.classList?.remove('hidden', 'is-leaving', 'is-equip', 'is-unequip', 'is-error', 'is-info');
        invToastEl.classList?.add(`is-${kind}`);
        state.toastTimer = setTimeout(() => {
            state.toastTimer = null;
            invToastEl.classList?.add('is-leaving');
            state.toastHideTimer = setTimeout(() => {
                state.toastHideTimer = null;
                invToastEl.classList?.add('hidden');
                invToastEl.classList?.remove('is-leaving');
            }, 240);
        }, durationMs);
    }

    function clearPendingEquipState() {
        if (state.pendingEquip?.timer) {
            clearTimeout(state.pendingEquip.timer);
        }
        state.pendingEquip = null;
    }

    function triggerSlotAnim(slot, cls, durationMs = 640) {
        if (!slot || !cls) return;
        const prev = state.eqSlotAnim[slot];
        if (prev?.timer) clearTimeout(prev.timer);
        const timer = setTimeout(() => {
            if (state.eqSlotAnim[slot]?.cls === cls) {
                delete state.eqSlotAnim[slot];
                if (state.mode === 'equipment') renderEquipmentView();
            }
        }, durationMs);
        state.eqSlotAnim[slot] = { cls, timer };
    }

    function triggerRowErrorShake(rowKey) {
        if (state.eqErrorRowTimer) {
            clearTimeout(state.eqErrorRowTimer);
            state.eqErrorRowTimer = null;
        }
        state.eqErrorRowKey = rowKey || '';
        if (!rowKey) return;
        state.eqErrorRowTimer = setTimeout(() => {
            state.eqErrorRowTimer = null;
            state.eqErrorRowKey = '';
            if (state.mode === 'equipment') renderEquipmentView();
        }, 480);
    }

    function clearEqDragState() {
        state.eqDrag = null;
        for (const el of eqCatalogListEl?.querySelectorAll?.('.is-drag-source') || []) {
            el.classList?.remove('is-drag-source');
        }
        for (const el of document.querySelectorAll?.('.eq-slot-box') || []) {
            el.classList?.remove('is-drop-compatible', 'is-drop-over', 'is-drop-dimmed');
        }
    }

    function applyGearEquipment({ slot, itemId, nativeGearId, sourceKey, variation, label, unequip = false }) {
        if (!slot) return;
        if (state.pendingEquip) {
            showStatus('Aguarde a confirmação do equipamento anterior...');
            return;
        }
        const effId = unequip ? null : (nativeGearId || itemId || null);
        const friendlyLabel = label || (effId
            ? (EquipmentAssets?.formatGearLabel ? EquipmentAssets.formatGearLabel(slot, effId, variation, null) : effId)
            : (EquipmentAssets?.SLOT_FRIENDLY_LABELS?.[slot] || slot));
        const rowKey = rowKeyForGear(slot, effId || itemId, variation, sourceKey);

        const timer = setTimeout(() => {
            clearPendingEquipState();
            const msg = 'Tempo esgotado ao aguardar o servidor para atualizar o equipamento.';
            showStatus(msg);
            showToast(msg, 'error', 3200);
            playEquipChime('error');
            triggerSlotAnim(slot, 'is-error-shake', 460);
            if (state.mode === 'equipment') renderEquipmentView();
            else renderInspectPane();
        }, EQ_APPLY_TIMEOUT_MS);

        state.pendingEquip = {
            slot,
            itemId: effId,
            origItemId: nativeGearId || itemId || null,
            sourceKey: unequip ? null : (sourceKey || null),
            variation: unequip ? null : (variation || null),
            label: friendlyLabel,
            rowKey,
            action: unequip ? 'unequip' : 'equip',
            timer,
        };

        showStatus(unequip ? `Removendo ${friendlyLabel}...` : `Equipando ${friendlyLabel}...`);
        send('equipment:apply', {
            kind: 'gear',
            slot,
            itemId: effId,
            sourceKey: unequip ? null : (sourceKey || null),
            variation: unequip ? null : (variation || null),
        });
        if (state.mode === 'equipment') renderEquipmentView();
        else renderInspectPane();
    }

    function updateEqComparePanel(selInfo) {
        if (!eqCompareBarEl) return;
        if (!selInfo || state.eqFilter === 'Wand' || state.eqFilter === 'Broom') {
            eqCompareBarEl.classList?.add('hidden');
            return;
        }
        const slot = selInfo.slot || state.eqFilter;
        const eqGear = getNormalizedEquipped(slot);
        eqCompareBarEl.classList?.remove('hidden');

        if (eqCompareHintEl) {
            eqCompareHintEl.textContent = selInfo.isEquipped
                ? 'Já equipado neste slot'
                : (eqGear ? 'Substitui o item atual' : 'Ocupa slot vazio');
        }

        if (eqGear) {
            const curLabel = EquipmentAssets?.formatGearLabel
                ? EquipmentAssets.formatGearLabel(slot, eqGear.nativeGearId || eqGear.itemId, eqGear.variation, eqGear.label)
                : (eqGear.label || eqGear.nativeGearId || eqGear.itemId || slot);
            const curCustom = eqGear.icon ? safeIcon(eqGear.icon, eqGear) : '';
            const curIcon = (curCustom && curCustom !== DEFAULT_ICON)
                ? curCustom
                : (EquipmentAssets?.resolveGearIcon
                    ? EquipmentAssets.resolveGearIcon(slot, eqGear.nativeGearId || eqGear.itemId).src
                    : getEmptySlotIcon(slot));
            if (eqCmpCurIconEl) {
                eqCmpCurIconEl.src = curIcon;
                eqCmpCurIconEl.classList?.remove('is-empty-slot');
                eqCmpCurIconEl.onerror = () => warnAndFallbackIcon(eqCmpCurIconEl, curLabel, getEmptySlotIcon(slot));
            }
            if (eqCmpCurNameEl) eqCmpCurNameEl.textContent = curLabel;
            if (eqCmpCurMetaEl) eqCmpCurMetaEl.textContent = 'Equipado';
        } else {
            if (eqCmpCurIconEl) {
                eqCmpCurIconEl.src = getEmptySlotIcon(slot);
                eqCmpCurIconEl.classList?.add('is-empty-slot');
            }
            if (eqCmpCurNameEl) eqCmpCurNameEl.textContent = 'Vazio';
            if (eqCmpCurMetaEl) eqCmpCurMetaEl.textContent = 'Slot livre';
        }

        if (eqCmpSelIconEl) {
            eqCmpSelIconEl.src = selInfo.icon || getEmptySlotIcon(slot);
            eqCmpSelIconEl.classList?.remove('is-empty-slot');
            eqCmpSelIconEl.onerror = () => warnAndFallbackIcon(eqCmpSelIconEl, selInfo.title, getEmptySlotIcon(slot));
        }
        if (eqCmpSelNameEl) eqCmpSelNameEl.textContent = selInfo.title || '—';
        if (eqCmpSelMetaEl) {
            const origin = selInfo.isCustomWearable ? 'Mochila' : 'Armário';
            const statusText = selInfo.isEquipped ? 'Em Uso' : 'Pronto p/ equipar';
            eqCmpSelMetaEl.textContent = `${origin} • ${statusText}`;
        }
    }

    function applyTheme(house) {
        if (!house) return;
        state.house = String(house).toLowerCase();
        const valid = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(state.house);
        document.documentElement.setAttribute('data-house-theme', valid ? state.house : 'gryffindor');
        if (houseLabelEl) houseLabelEl.textContent = HOUSE_PT[state.house] || 'Sem Casa';
        const url = window.ViccsOrnaments?.houseEmblemUrl
            ? window.ViccsOrnaments.houseEmblemUrl(state.house)
            : (valid
                ? `fw://resources/viccs-ui/ui/assets/emblemas/${state.house}.png`
                : 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png');
        if (crestEl) crestEl.src = url;
        state.avatarCtrl?.updateFallbackHouse?.(state.house);
    }

    function resolveClientSpec(item) {
        const k = itemKey(item);
        const fromSrv = state.gridState.itemSpecs?.[k];
        if (fromSrv) {
            return {
                stage: 'none',
                tier: null,
                quality: null,
                maxStack: null,
                durability: null,
                maxDurability: null,
                broken: false,
                ...fromSrv,
            };
        }
        return GridEngine
            ? GridEngine.resolveItemSpec(item, {})
            : {
                w: 1,
                h: 1,
                weightKg: Number(item?.weightKg ?? item?.weight) || 0.25,
                rotatable: false,
                category: 'Ingredientes & Outros',
                rarity: 'common',
                stage: 'none',
                tier: null,
                quality: null,
                maxStack: null,
                durability: null,
                maxDurability: null,
                broken: false,
                label: item?.label || 'Item',
            };
    }

    function computeSortedDisplayPlacements(items, cols, rows) {
        const safeCols = Math.max(4, Number(cols) || 10);
        let effectiveRows = Math.max(2, Number(rows) || 5);
        const decorated = items.map((item) => ({
            ...item,
            spec: resolveClientSpec(item),
        }));
        const ordered = GridEngine?.sortInventoryItems
            ? GridEngine.sortInventoryItems(decorated, state.sortBy, {})
            : decorated;
        const map = {};
        for (const entry of ordered) {
            const k = itemKey(entry);
            if (!k) continue;
            const spec = entry.spec;
            let spot = GridEngine?.findFirstFreeSpot
                ? GridEngine.findFirstFreeSpot(map, safeCols, effectiveRows, spec, false)
                : { x: 0, y: 0, rotated: false };
            while (!spot) {
                effectiveRows += 1;
                spot = GridEngine.findFirstFreeSpot(map, safeCols, effectiveRows, spec, false);
            }
            map[k] = {
                key: k,
                x: spot.x,
                y: spot.y,
                w: spec.w,
                h: spec.h,
                rotated: Boolean(spot.rotated),
            };
        }
        return { placements: map, effectiveRows, orderedItems: ordered };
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
        if (state.stage && state.stage !== 'all') {
            const itemStage = GridEngine?.normalizeStage
                ? GridEngine.normalizeStage(spec.stage ?? item?.metadata?.stage ?? item?.stage)
                : String(spec.stage || 'none').toLowerCase();
            if (itemStage !== state.stage) return false;
        }
        if (!state.query) return true;
        const tierToken = Number(spec.tier) > 0 ? `t${spec.tier}` : '';
        const stageLabel = STAGE_LABELS[spec.stage] || '';
        const qualityLabel = QUALITY_LABELS[spec.quality] || '';
        const rarityLabel = RARITY_LABELS[spec.rarity] || '';
        const hay = `${spec.label || ''} ${item.label || ''} ${item.name || ''} ${item.itemId || ''} ${spec.category || ''} ${tierToken} ${stageLabel} ${qualityLabel} ${rarityLabel}`.toLowerCase();
        return hay.includes(state.query);
    }

    function computeCategories(items) {
        const list = Array.isArray(state.gridState.categories) && state.gridState.categories.length
            ? state.gridState.categories
            : ['Todos', 'Consumíveis', 'Poções', 'Equipamentos', 'Ferramentas', 'Feitiços & Livros', 'Missão & Cartas', 'Colecionáveis', 'Materiais', 'Ingredientes & Outros'];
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

    function getRadialSlotForItem(item) {
        if (!item) return null;
        const bindings = Array.isArray(state.gridState?.radialBindings) ? state.gridState.radialBindings : [];
        if (!bindings.length) return null;
        const k = itemKey(item);
        const itemIdLow = String(item.itemId || '').trim().toLowerCase();
        const varLow = String(item.variation || '').trim().toLowerCase();
        for (const b of bindings) {
            const slot = Number(b?.slot);
            if (!Number.isInteger(slot) || slot < 4 || slot > 8) continue;
            if (b.key && String(b.key) === k) return slot;
            if (itemIdLow && b.itemId && String(b.itemId).trim().toLowerCase() === itemIdLow
                && String(b.variation || '').trim().toLowerCase() === varLow) {
                return slot;
            }
        }
        return null;
    }

    function createSafeCell(item, safeIdx = 0) {
        const cell = document.createElement('button');
        cell.type = 'button';
        if (cell.dataset) cell.dataset.safeSlot = String(safeIdx);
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
        img.onerror = () => warnAndFallbackIcon(img, item.name || item.itemId || spec.label || item.label);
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
            if (isWiggenweldItemClient(item) || item.usable) triggerUseItem(item);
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

    function clearPendingPotionState() {
        if (state.pendingPotionTimer) {
            clearTimeout(state.pendingPotionTimer);
            state.pendingPotionTimer = null;
        }
        state.pendingPotionKey = '';
    }

    function triggerWiggenweldUse(item) {
        if (!item) return;
        const k = itemKey(item);
        if (state.pendingPotionKey) {
            showStatus('Aguarde a confirmação do uso da poção anterior...');
            return;
        }
        state.pendingPotionKey = k;
        state.pendingPotionTimer = setTimeout(() => {
            clearPendingPotionState();
            showStatus('Sem resposta do servidor ao usar Poção Wiggenweld. Tente novamente.');
            if (state.mode === 'inventory') renderInspectPane();
        }, 8500);

        send('invgrid:action', {
            action: 'potion:use',
            key: k,
            itemId: item.itemId || 'WoundCleaning',
            variation: item.variation || '',
        });
        showStatus('Usando Poção Wiggenweld...');
        if (state.mode === 'inventory') renderInspectPane();
    }

    function triggerUseItem(item) {
        if (!item) return;
        if (isWiggenweldItemClient(item)) {
            triggerWiggenweldUse(item);
            return;
        }
        if (!item.usable) return;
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

    function clearPendingBroomState() {
        if (state.pendingBroomTimer) {
            clearTimeout(state.pendingBroomTimer);
            state.pendingBroomTimer = null;
        }
        state.pendingBroomKey = '';
    }

    function triggerBroomAction(item, wantEquip = true) {
        if (!item) return;
        const broomSummary = resolveBroomSummary();
        if (!broomSummary.capability?.canEquipServerSide) {
            showStatus(broomSummary.capability?.reason || 'Troca de vassoura indisponível neste servidor: use o menu nativo do jogo.');
            return;
        }
        const k = itemKey(item);
        if (state.pendingBroomKey) {
            showStatus('Aguarde a confirmação da troca de vassoura anterior...');
            return;
        }
        state.pendingBroomKey = k;
        state.pendingBroomTimer = setTimeout(() => {
            clearPendingBroomState();
            showStatus('Sem resposta do servidor ao trocar vassoura. Tente novamente.');
            if (state.mode === 'inventory') renderInspectPane();
            else renderEquipmentView();
        }, 8500);

        send('invgrid:action', {
            action: wantEquip ? 'broom:equip' : 'broom:unequip',
            key: k,
            itemId: item.itemId || '',
            variation: item.variation || '',
        });
        const label = item.label || item.itemId || item.name || 'vassoura';
        showStatus(wantEquip ? `Equipando ${label}...` : `Guardando ${label}...`);
        if (state.mode === 'inventory') renderInspectPane();
        else renderEquipmentView();
    }

    function clearSafeDropHighlights() {
        safeGridEl?.classList?.remove?.('is-safe-drop-target');
        for (const el of safeGridEl?.querySelectorAll?.('.is-drop-hover') || []) {
            el.classList?.remove?.('is-drop-hover');
        }
    }

    function cancelActiveDrag() {
        if (state.drag?.proxyEl) {
            state.drag.proxyEl.remove();
        }
        if (ghostBoxEl) ghostBoxEl.classList.add('hidden');
        clearSafeDropHighlights();
        state.drag = null;
    }

    function hitTestSafeDropZone(clientX, clientY) {
        if (!safeGridEl || typeof safeGridEl.getBoundingClientRect !== 'function') return null;
        const rect = safeGridEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
            return null;
        }
        const cells = safeGridEl.querySelectorAll?.('[data-safe-slot]') || [];
        let slotIndex = 0;
        for (const cell of cells) {
            if (typeof cell.getBoundingClientRect !== 'function') continue;
            const cr = cell.getBoundingClientRect();
            if (clientX >= cr.left && clientX <= cr.right && clientY >= cr.top && clientY <= cr.bottom) {
                slotIndex = Number(cell.dataset?.safeSlot || 0);
                return { slotIndex, cellEl: cell };
            }
        }
        return { slotIndex, cellEl: null };
    }

    function updateGhostForPointer(clientX, clientY) {
        const d = state.drag;
        if (!d || !gridStageEl || !ghostBoxEl) return;

        const safeHit = hitTestSafeDropZone(clientX, clientY);
        if (safeHit) {
            d.safeDrop = true;
            d.safeSlotIndex = safeHit.slotIndex;
            d.valid = true;
            ghostBoxEl.classList.add('hidden');
            clearSafeDropHighlights();
            safeGridEl?.classList?.add?.('is-safe-drop-target');
            safeHit.cellEl?.classList?.add?.('is-drop-hover');
            if (d.proxyEl) {
                d.proxyEl.style.left = `${clientX - 28}px`;
                d.proxyEl.style.top = `${clientY - 28}px`;
                d.proxyEl.style.width = '56px';
                d.proxyEl.style.height = '56px';
                d.proxyEl.classList.remove('is-rotated');
            }
            return;
        }

        d.safeDrop = false;
        d.safeSlotIndex = -1;
        clearSafeDropHighlights();

        const rect = gridStageEl.getBoundingClientRect();
        const step = cellPx + gapPx;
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

        const wPx = dim.width * cellPx + (dim.width - 1) * gapPx;
        const hPx = dim.height * cellPx + (dim.height - 1) * gapPx;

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
        const wPx = dim.width * cellPx + (dim.width - 1) * gapPx;
        const hPx = dim.height * cellPx + (dim.height - 1) * gapPx;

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
        const target = {
            key: d.key,
            x: d.targetX,
            y: d.targetY,
            rotated: d.rotated,
            valid: d.valid,
            safeDrop: Boolean(d.safeDrop),
        };
        cancelActiveDrag();

        if (wasMoved && target.safeDrop) {
            send('invgrid:action', {
                action: 'safe',
                key: target.key,
                safe: true,
            });
            return;
        }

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

        const savedPlacements = ensureClientPlacements(items);
        let occupiedCells = 0;
        for (const p of Object.values(savedPlacements)) {
            occupiedCells += (Number(p.w) || 1) * (Number(p.h) || 1);
        }

        const isVisualSorted = Boolean(state.sortBy && state.sortBy !== 'default');
        const sortedView = isVisualSorted
            ? computeSortedDisplayPlacements(items, cols, totalRows)
            : null;
        const placements = sortedView ? sortedView.placements : savedPlacements;
        const renderRows = sortedView ? Math.max(totalRows, sortedView.effectiveRows) : totalRows;
        const renderItems = sortedView ? sortedView.orderedItems : items;

        if (slotsBadgeEl) slotsBadgeEl.textContent = `${occupiedCells} / ${totalCells} cél.`;
        if (weightBadgeEl) weightBadgeEl.textContent = `${Number(weightInfo.usedKg || 0).toFixed(1)} / ${Number(weightInfo.maxKg || 35).toFixed(1)} kg`;
        if (gridDimsEl) gridDimsEl.textContent = `${cols}×${g.rows || renderRows}`;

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

        // Stage pills sync
        if (stagePillsEl) {
            for (const pill of stagePillsEl.querySelectorAll?.('.stage-pill') || []) {
                const active = String(pill.dataset?.stage || 'all') === state.stage;
                pill.classList.toggle('is-active', active);
                pill.setAttribute?.('aria-pressed', active ? 'true' : 'false');
            }
        }
        if (sortSelectEl && sortSelectEl.value !== state.sortBy) {
            sortSelectEl.value = state.sortBy;
        }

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
        const mergedPins = Array.isArray(gs.safePins) ? gs.safePins : state.safePins;
        if (Array.isArray(gs.safePins)) {
            state.safePins = [...gs.safePins];
            try { window.localStorage?.setItem(SAFE_PIN_KEY, JSON.stringify(state.safePins)); } catch (_) { }
        }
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
            safeNodes.push(createSafeCell(safeItems[idx] || null, idx));
        }
        safeGridEl?.replaceChildren(...safeNodes);

        // Background matrix slots
        document?.documentElement?.style?.setProperty?.('--inv-cols', String(cols));
        document?.documentElement?.style?.setProperty?.('--inv-rows', String(renderRows));
        applyResponsiveGridMetrics(cols);
        if (gridBgCellsEl) {
            const bgNodes = [];
            const totalSlots = cols * renderRows;
            for (let idx = 0; idx < totalSlots; idx++) {
                const rowIdx = Math.floor(idx / cols);
                const cell = document.createElement('div');
                cell.className = `bg-slot ${rowIdx >= baseRows ? 'is-bonus-row' : ''}`.trim();
                bgNodes.push(cell);
            }
            gridBgCellsEl.replaceChildren(...bgNodes);
        }

        // Multi-cell Tarkov Tiles
        const step = cellPx + gapPx;
        const tileNodes = [];
        let matchingCount = 0;

        for (const item of renderItems) {
            const k = itemKey(item);
            const spec = resolveClientSpec(item);
            const matched = itemMatchesFilter(item, spec);
            if (matched) matchingCount++;

            const p = placements[k] || { x: 0, y: 0, w: spec.w, h: spec.h, rotated: false };
            const dim = GridEngine
                ? GridEngine.getEffectiveDimensions(spec, Boolean(p.rotated))
                : { width: p.rotated ? spec.h : spec.w, height: p.rotated ? spec.w : spec.h };

            const isBroom = isBroomItemClient(item);
            const broomEquipped = isBroom && isBroomEquippedClient(item);
            const radialSlot = isBroom ? null : getRadialSlotForItem(item);
            const tierNum = Number(spec.tier) > 0 ? Math.trunc(Number(spec.tier)) : 0;
            const maxDur = Number(spec.maxDurability) > 0 ? Number(spec.maxDurability) : 0;
            const curDur = maxDur > 0 ? Math.max(0, Math.min(maxDur, Number(spec.durability ?? maxDur))) : 0;
            const isBroken = Boolean(spec.broken === true || (maxDur > 0 && curDur <= 0));
            const widthPx = dim.width * cellPx + (dim.width - 1) * gapPx;
            const heightPx = dim.height * cellPx + (dim.height - 1) * gapPx;
            const isNarrow = dim.width === 1 || widthPx <= 62;
            const isCompactTile = (dim.width === 1 && dim.height === 1) || heightPx <= 56;
            const raritySlug = String(spec.rarity || 'common').toLowerCase();
            const tile = document.createElement('div');
            if (tile.dataset) tile.dataset.itemKey = k;
            tile.className = [
                'tarkov-item',
                `rarity-${raritySlug}`,
                `size-${dim.width}x${dim.height}`,
                tierNum > 0 ? 'has-tier' : '',
                isBroken ? 'is-broken' : '',
                isNarrow ? 'is-narrow' : '',
                isCompactTile ? 'is-compact-tile' : '',
                k === state.selectedKey ? 'is-selected' : '',
                broomEquipped ? 'is-equipped-broom' : '',
                radialSlot ? 'is-radial-bound' : '',
                p.rotated ? 'is-rotated' : '',
                !matched ? 'is-dimmed' : '',
                state.consumingKeys.has(k) ? 'is-consuming' : '',
            ].filter(Boolean).join(' ');

            tile.style.left = `${Number(p.x || 0) * step}px`;
            tile.style.top = `${Number(p.y || 0) * step}px`;
            tile.style.width = `${widthPx}px`;
            tile.style.height = `${heightPx}px`;
            const titleParts = [
                spec.label,
                tierNum > 0 ? `T${tierNum}` : '',
                STAGE_LABELS[spec.stage] || '',
                QUALITY_LABELS[spec.quality] || '',
                `${dim.width}×${dim.height}`,
                `${(spec.weightKg * Math.max(1, Number(item.amount || 1))).toFixed(2)} kg`,
                maxDur > 0 ? `Dur. ${Math.round(curDur)}/${Math.round(maxDur)}` : '',
                isBroken ? 'QUEBRADA' : '',
                broomEquipped ? 'Em Uso' : '',
                radialSlot ? `Equipado no radial, slot ${radialSlot}` : '',
            ].filter(Boolean);
            tile.title = titleParts.join(' • ');

            const headBar = document.createElement('div');
            headBar.className = 'tile-head';

            const dimSpan = document.createElement('span');
            dimSpan.className = 'tile-dim';
            dimSpan.textContent = `${dim.width}×${dim.height}`;
            headBar.appendChild(dimSpan);

            if (tierNum > 0) {
                const tierSpan = document.createElement('span');
                tierSpan.className = `tile-tier-badge tier-${tierNum}`;
                tierSpan.textContent = `T${tierNum}`;
                tierSpan.title = `Tier ${tierNum}`;
                headBar.appendChild(tierSpan);
            }

            if (radialSlot) {
                const radSpan = document.createElement('span');
                radSpan.className = 'tile-radial-badge';
                radSpan.textContent = `TAB ${radialSlot}`;
                radSpan.title = `Equipado no radial, slot ${radialSlot}`;
                headBar.appendChild(radSpan);
            }

            if (broomEquipped) {
                const eqSpan = document.createElement('span');
                eqSpan.className = 'tile-equipped-badge';
                eqSpan.textContent = isNarrow ? 'USO' : 'EM USO';
                headBar.appendChild(eqSpan);
            }
            if (p.rotated) {
                const rotSpan = document.createElement('span');
                rotSpan.className = 'tile-rot-badge';
                rotSpan.textContent = '↻';
                headBar.appendChild(rotSpan);
            }

            const iconWrap = document.createElement('div');
            iconWrap.className = 'tile-icon-wrap';

            const img = document.createElement('img');
            img.className = 'tile-icon';
            img.src = safeIcon(item.icon, item);
            img.onerror = () => warnAndFallbackIcon(img, item.name || item.itemId || spec.label || item.label);
            img.alt = '';
            iconWrap.appendChild(img);

            if (isBroken) {
                const brokenBadge = document.createElement('span');
                brokenBadge.className = 'tile-broken-badge';
                brokenBadge.textContent = 'QUEBRADA';
                iconWrap.appendChild(brokenBadge);
            }

            const footBar = document.createElement('div');
            footBar.className = 'tile-foot';

            const totalWt = spec.weightKg * Math.max(1, Number(item.amount || 1));
            const wtSpan = document.createElement('span');
            wtSpan.className = 'tile-weight';
            wtSpan.textContent = isNarrow && totalWt >= 10
                ? `${totalWt.toFixed(0)}kg`
                : (isNarrow ? `${totalWt.toFixed(1)}` : `${totalWt.toFixed(1)}kg`);
            wtSpan.title = `${totalWt.toFixed(2)} kg`;

            const qtySpan = document.createElement('span');
            qtySpan.className = 'tile-qty';
            qtySpan.textContent = `×${Number(item.amount || 1)}`;

            footBar.append(wtSpan, qtySpan);
            tile.append(headBar, iconWrap, footBar);

            if (maxDur > 0) {
                const durPct = Math.max(0, Math.min(100, Math.round((curDur / maxDur) * 100)));
                const durTrack = document.createElement('div');
                durTrack.className = 'tile-durability-track';
                durTrack.title = `Durabilidade: ${Math.round(curDur)} / ${Math.round(maxDur)}`;
                const durFill = document.createElement('div');
                durFill.className = [
                    'tile-durability-fill',
                    isBroken || durPct <= 20 ? 'is-danger' : (durPct <= 50 ? 'is-warn' : ''),
                ].filter(Boolean).join(' ');
                durFill.style.width = `${durPct}%`;
                durTrack.appendChild(durFill);
                tile.appendChild(durTrack);
            }

            tile.addEventListener('pointerdown', (ev) => {
                if (!matched) return;
                state.selectedKey = k;
                if (isVisualSorted) {
                    showStatus('Volte a ordenação para Padrão para mover itens manualmente.');
                    return;
                }
                beginTileDrag(ev, item, spec, p, tile);
            });
            tile.addEventListener('click', () => {
                state.selectedKey = k;
                if (isCompactViewport()) setMobilePaneOpen('inspect', true);
                renderInventoryView();
            });
            tile.addEventListener('dblclick', () => {
                if (isBroom) {
                    triggerBroomAction(item, !broomEquipped);
                } else if (isWiggenweldItemClient(item) || item.usable) {
                    triggerUseItem(item);
                }
            });
            tileNodes.push(tile);
        }
        tarkovItemsEl?.replaceChildren(...tileNodes);

        if (invCountLabelEl) {
            const sortHint = isVisualSorted ? ` • Ordem: ${SORT_LABELS[state.sortBy] || state.sortBy}` : '';
            const stageHint = state.stage !== 'all' ? ` • ${STAGE_LABELS[state.stage] || state.stage}` : '';
            invCountLabelEl.textContent = state.category === 'Todos' && !state.query && state.stage === 'all'
                ? `${items.length} item(ns) • ${isVisualSorted ? `Visualização ordenada (${SORT_LABELS[state.sortBy] || state.sortBy})` : 'Arraste ou pressione R'}`
                : `${matchingCount}/${items.length} em "${state.category}"${stageHint}${sortHint}`;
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
            insHeroImgEl.onerror = () => warnAndFallbackIcon(insHeroImgEl, selected.name || selected.itemId || spec.label || selected.label);
        }
        if (insNameEl) insNameEl.textContent = spec.label || selected.label || selected.name || 'Item';
        if (insDescEl) insDescEl.textContent = selected.description || 'Objeto catalogado na mochila do bruxo.';

        const isBroom = isBroomItemClient(selected);
        const broomEquipped = isBroom && isBroomEquippedClient(selected);
        const selectedRadialSlot = isBroom ? null : getRadialSlotForItem(selected);
        const rarityKey = String(spec.rarity || 'common').toLowerCase();
        const rarityLabel = RARITY_LABELS[rarityKey] || rarityKey;
        const qualityLabel = spec.quality ? (QUALITY_LABELS[spec.quality] || spec.quality) : '';
        const stageLabel = spec.stage && spec.stage !== 'none' ? (STAGE_LABELS[spec.stage] || spec.stage) : '';
        const tierNum = Number(spec.tier) > 0 ? Math.trunc(Number(spec.tier)) : 0;
        const maxStack = Number(spec.maxStack) > 0 ? Math.trunc(Number(spec.maxStack)) : 0;
        const maxDur = Number(spec.maxDurability) > 0 ? Number(spec.maxDurability) : 0;
        const curDur = maxDur > 0 ? Math.max(0, Math.min(maxDur, Number(spec.durability ?? maxDur))) : 0;
        const isBroken = Boolean(spec.broken === true || (maxDur > 0 && curDur <= 0));

        if (insDurabilityWrapEl && insDurabilityTextEl && insDurabilityBarEl) {
            if (maxDur > 0) {
                const durPct = Math.max(0, Math.min(100, Math.round((curDur / maxDur) * 100)));
                insDurabilityWrapEl.classList.remove('hidden');
                insDurabilityTextEl.textContent = `${Math.round(curDur)} / ${Math.round(maxDur)}${isBroken ? ' (Quebrada)' : ''}`;
                insDurabilityBarEl.style.width = `${durPct}%`;
                insDurabilityBarEl.classList.toggle('is-warn', !isBroken && durPct > 20 && durPct <= 50);
                insDurabilityBarEl.classList.toggle('is-danger', isBroken || durPct <= 20);
            } else {
                insDurabilityWrapEl.classList.add('hidden');
            }
        }

        const stats = [
            { label: 'Raridade', value: rarityLabel, cls: `ins-rarity-${rarityKey}` },
        ];
        if (qualityLabel) stats.push({ label: 'Qualidade', value: qualityLabel });
        if (stageLabel) stats.push({ label: 'Estágio', value: stageLabel });
        if (tierNum > 0) stats.push({ label: 'Tier', value: `T${tierNum}` });
        stats.push(
            { label: 'Peso Unit. / Total', value: `${spec.weightKg.toFixed(2)} / ${(spec.weightKg * qty).toFixed(2)} kg` },
            { label: 'Stack', value: maxStack > 0 ? `×${qty} / ${maxStack}` : `×${qty}` },
        );
        if (maxDur > 0) {
            stats.push({
                label: 'Durabilidade',
                value: `${Math.round(curDur)} / ${Math.round(maxDur)}${isBroken ? ' • QUEBRADA' : ''}`,
                cls: isBroken ? 'is-broken-stat' : '',
            });
        }
        stats.push(
            { label: 'Dimensão', value: `${dim.width}×${dim.height} células` },
            { label: 'Rotação', value: spec.rotatable ? 'Livre (Tecla R)' : 'Fixa' },
        );
        if (selectedRadialSlot) {
            stats.push({ label: 'Radial (TAB)', value: `Equipado no radial, slot ${selectedRadialSlot}` });
        }
        if (isBroom) {
            stats.push(
                { label: 'Estado', value: broomEquipped ? 'Equipada (Em Uso)' : 'Guardada' },
                { label: 'Compartimento', value: selected.holder || (broomEquipped ? 'ActiveBroom' : 'BroomStorage') },
            );
        }
        const statNodes = stats.map((st) => {
            const box = document.createElement('div');
            box.className = ['ins-stat', st.cls || ''].filter(Boolean).join(' ');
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

        const mergedPins = Array.isArray(state.gridState.safePins) ? state.gridState.safePins : state.safePins;
        const isPinned = mergedPins.includes(k);
        if (insBtnSafe) {
            insBtnSafe.textContent = isPinned ? 'Soltar Seguro' : 'Fixar Seguro';
            insBtnSafe.onclick = () => {
                const nextSafe = !isPinned;
                send('invgrid:action', { action: 'safe', key: k, safe: nextSafe });
            };
        }

        // Largar item no chao (drop atomico, sem window.prompt)
        const isNonDroppable = Boolean(
            selected.droppable === false
            || selected.metadata?.droppable === false
            || selected.metadata?.nonDroppable === true
        );
        const dropBlockReason = isPinned
            ? 'Fixado no Seguro — solte do Seguro antes de largar.'
            : (broomEquipped
                ? 'Desequipe a vassoura antes de largar no chão.'
                : (isNonDroppable ? 'Este item não pode ser largado no chão.' : ''));
        if (state.dropQtyKey !== k) {
            state.dropQtyKey = k;
            state.dropQty = 1;
        }
        const clampDropQty = (rawVal) => {
            const parsed = Math.trunc(Number(rawVal));
            if (!Number.isFinite(parsed) || parsed < 1) return 1;
            return Math.min(qty, parsed);
        };
        state.dropQty = clampDropQty(state.dropQty);
        const syncDropQtyUi = () => {
            if (insDropQtyInputEl) {
                insDropQtyInputEl.min = '1';
                insDropQtyInputEl.max = String(qty);
                insDropQtyInputEl.value = String(state.dropQty);
                insDropQtyInputEl.disabled = Boolean(dropBlockReason);
            }
            if (insDropQtyDecBtn) insDropQtyDecBtn.disabled = Boolean(dropBlockReason) || state.dropQty <= 1;
            if (insDropQtyIncBtn) insDropQtyIncBtn.disabled = Boolean(dropBlockReason) || state.dropQty >= qty;
            if (insDropQtyAllBtn) insDropQtyAllBtn.disabled = Boolean(dropBlockReason) || qty <= 1;
            if (insBtnDrop) {
                insBtnDrop.title = dropBlockReason || `Largar ${state.dropQty}× no chão`;
                insBtnDrop.textContent = qty > 1 && !dropBlockReason ? `Largar (${state.dropQty})` : 'Largar';
            }
        };
        if (insDropRowEl) insDropRowEl.classList?.remove?.('hidden');
        if (insDropQtyWrapEl) {
            insDropQtyWrapEl.classList?.toggle?.('hidden', qty <= 1 || Boolean(dropBlockReason));
        }
        if (insDropQtyDecBtn) {
            insDropQtyDecBtn.onclick = () => {
                state.dropQty = clampDropQty(state.dropQty - 1);
                syncDropQtyUi();
            };
        }
        if (insDropQtyIncBtn) {
            insDropQtyIncBtn.onclick = () => {
                state.dropQty = clampDropQty(state.dropQty + 1);
                syncDropQtyUi();
            };
        }
        if (insDropQtyAllBtn) {
            insDropQtyAllBtn.onclick = () => {
                state.dropQty = qty;
                syncDropQtyUi();
            };
        }
        if (insDropQtyInputEl) {
            insDropQtyInputEl.oninput = () => {
                const raw = String(insDropQtyInputEl.value || '').trim();
                if (!raw) return;
                state.dropQty = clampDropQty(raw);
                if (insBtnDrop && !dropBlockReason) {
                    insBtnDrop.title = `Largar ${state.dropQty}× no chão`;
                    insBtnDrop.textContent = qty > 1 ? `Largar (${state.dropQty})` : 'Largar';
                }
            };
            insDropQtyInputEl.onchange = () => {
                state.dropQty = clampDropQty(insDropQtyInputEl.value);
                syncDropQtyUi();
            };
        }
        syncDropQtyUi();
        if (insBtnDrop) {
            insBtnDrop.disabled = Boolean(dropBlockReason);
            insBtnDrop.title = dropBlockReason || `Largar ${state.dropQty}× no chão`;
            insBtnDrop.textContent = qty > 1 && !dropBlockReason ? `Largar (${state.dropQty})` : 'Largar';
            insBtnDrop.onclick = () => {
                if (dropBlockReason) {
                    showStatus(dropBlockReason);
                    return;
                }
                const chosenQty = clampDropQty(insDropQtyInputEl ? insDropQtyInputEl.value : state.dropQty);
                state.dropQty = chosenQty;
                send('invgrid:action', { action: 'drop', key: k, quantity: chosenQty });
                showStatus(`Largando ${chosenQty}× ${spec.label || selected.label || 'item'} no chão...`);
            };
        }
        if (insDropHintEl) {
            insDropHintEl.textContent = dropBlockReason;
            insDropHintEl.classList?.toggle?.('hidden', !dropBlockReason);
        }

        if (insBroomNoteEl) {
            insBroomNoteEl.classList.add('hidden');
            insBroomNoteEl.textContent = '';
        }

        if (insBtnEquip) {
            const wearable = resolveWearableMeta(selected);
            if (wearable) {
                const eqSlot = getNormalizedEquipped(wearable.slot);
                const isEquippedNow = isGearEntryEquipped(wearable, eqSlot);
                const isApplyingThis = state.pendingEquip && state.pendingEquip.slot === wearable.slot;
                insBtnEquip.classList?.remove('hidden');
                insBtnEquip.classList?.toggle('is-equipped-action', isEquippedNow);
                insBtnEquip.classList?.toggle('is-applying', Boolean(isApplyingThis));
                insBtnEquip.disabled = Boolean(state.pendingEquip);
                insBtnEquip.textContent = isApplyingThis
                    ? (state.pendingEquip.action === 'unequip' ? 'Removendo...' : 'Equipando...')
                    : (isEquippedNow ? 'Equipado (Remover)' : 'Equipar');
                insBtnEquip.title = isEquippedNow
                    ? `Remover ${wearable.label} do espaço ${EquipmentAssets?.SLOT_FRIENDLY_LABELS?.[wearable.slot] || wearable.slot}`
                    : `Equipar ${wearable.label} em ${EquipmentAssets?.SLOT_FRIENDLY_LABELS?.[wearable.slot] || wearable.slot}`;
                insBtnEquip.onclick = () => {
                    applyGearEquipment({
                        slot: wearable.slot,
                        itemId: wearable.itemId,
                        nativeGearId: wearable.nativeGearId,
                        sourceKey: wearable.sourceKey,
                        variation: wearable.variation,
                        label: wearable.label,
                        unequip: isEquippedNow,
                    });
                };
            } else {
                insBtnEquip.classList?.add('hidden');
                insBtnEquip.classList?.remove('is-equipped-action', 'is-applying');
                insBtnEquip.disabled = false;
                insBtnEquip.onclick = null;
            }
        }

        if (insBtnUse) {
            insBtnUse.disabled = false;
            if (isBroom) {
                const broomSummary = resolveBroomSummary();
                const cap = broomSummary.capability || {};
                if (cap.canEquipServerSide) {
                    const isBusy = Boolean(state.pendingBroomKey);
                    insBtnUse.classList.remove('hidden');
                    insBtnUse.disabled = isBusy;
                    insBtnUse.textContent = isBusy
                        ? 'Aguardando servidor...'
                        : (broomEquipped ? 'Guardar Vassoura' : 'Equipar Vassoura');
                    insBtnUse.onclick = () => triggerBroomAction(selected, !broomEquipped);
                    if (insBroomNoteEl && broomSummary.hasConflict) {
                        insBroomNoteEl.textContent = 'Aviso: mais de uma vassoura reportada como equipada pelo host.';
                        insBroomNoteEl.classList.remove('hidden');
                    }
                } else {
                    insBtnUse.classList.add('hidden');
                    insBtnUse.onclick = null;
                    if (insBroomNoteEl) {
                        insBroomNoteEl.textContent = cap.reason || 'Troque a vassoura pelo menu nativo do jogo até o host expor player.inventory.move().';
                        insBroomNoteEl.classList.remove('hidden');
                    }
                }
            } else if (isWiggenweldItemClient(selected)) {
                const isBusy = Boolean(state.pendingPotionKey);
                insBtnUse.classList.remove('hidden');
                insBtnUse.disabled = isBusy;
                insBtnUse.textContent = isBusy ? 'Usando poção...' : 'Usar Poção';
                insBtnUse.onclick = () => triggerWiggenweldUse(selected);
            } else {
                insBtnUse.textContent = 'Usar / Consumir';
                insBtnUse.classList.toggle('hidden', !selected.usable);
                insBtnUse.onclick = () => triggerUseItem(selected);
            }

            // Equipar consumível/usável nos slots livres 4..8 do Menu Radial (TAB)
            const insRadialBox = document.getElementById('ins-radial-box');
            const insRadialSlots = document.getElementById('ins-radial-slots');
            const canBindRadial = !isBroom && (isWiggenweldItemClient(selected) || selected.usable === true);
            if (insRadialBox && insRadialSlots) {
                insRadialBox.classList.toggle('hidden', !canBindRadial);
                if (canBindRadial) {
                    const key = GridEngine.itemInstanceKey(selected);
                    const nodes = [];
                    for (let slot = 4; slot <= 8; slot++) {
                        const isBoundHere = selectedRadialSlot === slot;
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = `ins-radial-chip${isBoundHere ? ' is-bound' : ''}`;
                        btn.textContent = String(slot);
                        btn.setAttribute?.('aria-pressed', isBoundHere ? 'true' : 'false');
                        btn.title = isBoundHere
                            ? `Equipado no radial, slot ${slot} — clique para remover`
                            : `Equipar ${selected.label || selected.name} no espaço ${slot} do radial (TAB)`;
                        btn.addEventListener('click', () => {
                            if (isBoundHere) {
                                send('invgrid:action', { action: 'radial:clear', slot });
                                return;
                            }
                            send('invgrid:action', {
                                action: 'radial:assign',
                                slot,
                                key,
                                itemId: selected.itemId || selected.name || null,
                                source: selected.source === 'native' ? 'native' : 'custom',
                                variation: selected.variation || '',
                            });
                        });
                        nodes.push(btn);
                    }
                    insRadialSlots.replaceChildren(...nodes);
                }
            }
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
                state.eqCompareItem = null;
                clearEqDragState();
                renderEquipmentView();
            });
            return btn;
        });
        eqSlotTabsEl?.replaceChildren(...tabNodes);

        // Catalog list for active slot (Gear, Wand styles, or read-only Broom slot)
        const broomSummary = resolveBroomSummary();
        let rows = [];
        let broomBanner = null;
        let hasMoreGear = false;
        let remainingGearCount = 0;
        if (state.eqFilter === 'Broom') {
            eqLoadMoreBtn?.classList.add('hidden');
            updateEqComparePanel(null);
            const cap = broomSummary.capability || {};
            const canEquip = cap.canEquipServerSide === true;
            const note = document.createElement('div');
            note.className = 'eq-broom-note';
            const headline = document.createElement('strong');
            headline.textContent = canEquip
                ? 'Troca direta de vassoura (ActiveBroom ↔ BroomStorage)'
                : 'Troca de vassoura via menu do jogo';
            const body = document.createElement('span');
            body.textContent = cap.reason || 'A troca de vassoura ativa requer o menu nativo de equipamentos/montaria do jogo.';
            note.append(headline, body);
            if (broomSummary.hasConflict) {
                const warn = document.createElement('span');
                warn.textContent = 'Aviso: mais de uma vassoura reportada como equipada pelo host.';
                note.appendChild(warn);
            }
            if (broomSummary.duplicateKeys?.length) {
                const dup = document.createElement('span');
                dup.textContent = `Diagnóstico: ${broomSummary.duplicateKeys.length} chave(s) duplicada(s) detectada(s) (nenhum item removido).`;
                note.appendChild(dup);
            }
            if (!canEquip) {
                const tech = document.createElement('details');
                const sum = document.createElement('summary');
                sum.textContent = 'Contrato técnico pendente';
                const code = document.createElement('code');
                code.textContent = cap.missingContract || 'player.inventory.move(itemId, { fromHolder: "BroomStorage", toHolder: "ActiveBroom", count: 1 }, callback)';
                tech.append(sum, code);
                note.appendChild(tech);
            }
            broomBanner = note;

            const filteredBrooms = state.eqSearch
                ? broomSummary.owned.filter((b) => `${b.label || ''} ${b.itemId || ''} ${b.name || ''}`.toLowerCase().includes(state.eqSearch))
                : broomSummary.owned;

            rows = filteredBrooms.map((b) => {
                const isEq = Boolean(b.equipped);
                const isBusy = Boolean(state.pendingBroomKey);
                return {
                    title: b.label || b.itemId || b.name,
                    sub: `${b.holder || (isEq ? 'ActiveBroom' : 'BroomStorage')} • ${b.itemId || b.name}`,
                    icon: safeIcon(b.icon, b),
                    badgeText: isEq ? 'Em Uso' : (canEquip ? 'Equipar' : 'Guardada'),
                    isEquipped: isEq,
                    isReadOnly: !canEquip,
                    disabled: canEquip && isBusy,
                    onClick: () => {
                        if (!canEquip) {
                            showStatus('Troca de vassoura indisponível via API do servidor: use o menu nativo do jogo.');
                            return;
                        }
                        triggerBroomAction(b, !isEq);
                    },
                };
            });
        } else if (state.eqFilter === 'Wand') {
            eqLoadMoreBtn?.classList.add('hidden');
            updateEqComparePanel(null);
            const note = document.createElement('div');
            note.className = 'eq-broom-note';
            const headline = document.createElement('strong');
            headline.textContent = 'Aparência definida no Olivaras';
            const body = document.createElement('span');
            body.textContent = 'A aparência da varinha é escolhida no Olivaras e não pode ser alterada depois.';
            note.append(headline, body);
            broomBanner = note;

            const wandLabel = EquipmentAssets?.formatWandStyleLabel
                ? EquipmentAssets.formatWandStyleLabel(eq.wandStyle)
                : (eq.wandStyle || 'Estilo da Varinha');
            const wandIcon = EquipmentAssets?.resolveWandStyleIcon
                ? EquipmentAssets.resolveWandStyleIcon(eq.wandStyle)
                : { src: 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_Category_WandStyle.png', isFallback: true };

            rows = eq.wandStyle
                ? [{
                    title: wandLabel,
                    sub: 'Estilo atual da varinha (somente leitura)',
                    icon: wandIcon.src,
                    badgeText: 'Definida',
                    isEquipped: true,
                    isReadOnly: true,
                    readOnlyDescription: 'Somente leitura — definida no Olivaras',
                    onClick: () => {
                        showStatus('A aparência da varinha é escolhida no Olivaras e não pode ser alterada depois.');
                    },
                }]
                : [];
        } else {
            const mergedMap = [];
            const matchesGearEntry = (a, b) => {
                const aSrc = normEqKey(a.sourceKey || a.name);
                const bSrc = normEqKey(b.sourceKey || b.name);
                if (aSrc && bSrc && aSrc === bSrc) return true;
                const aId = normEqKey(a.nativeGearId || a.itemId);
                const bId = normEqKey(b.nativeGearId || b.itemId);
                if (!aId || !bId || aId !== bId) return false;
                const aVar = normEqKey(a.variation);
                const bVar = normEqKey(b.variation);
                if (!aVar || !bVar) return true;
                return aVar === bVar;
            };
            const pushDeduped = (entry) => {
                if (!entry || typeof entry !== 'object') return;
                const idx = mergedMap.findIndex((existing) => matchesGearEntry(existing, entry));
                if (idx >= 0) {
                    mergedMap[idx] = {
                        ...mergedMap[idx],
                        itemId: mergedMap[idx].itemId || entry.nativeGearId || entry.itemId,
                        nativeGearId: mergedMap[idx].nativeGearId || entry.nativeGearId || entry.itemId,
                        sourceKey: mergedMap[idx].sourceKey || entry.sourceKey || entry.name,
                        name: mergedMap[idx].name || entry.sourceKey || entry.name,
                        label: mergedMap[idx].label || entry.label,
                        icon: mergedMap[idx].icon || entry.icon,
                        isCustomWearable: Boolean(mergedMap[idx].isCustomWearable || entry.isCustomWearable),
                    };
                } else {
                    mergedMap.push({ ...entry });
                }
            };

            const baseGearList = Array.isArray(eq.availableBySlot?.[state.eqFilter]) ? eq.availableBySlot[state.eqFilter] : [];
            for (const g of baseGearList) pushDeduped(g);

            const ownedSlotList = Array.isArray(eq.ownedGearBySlot?.[state.eqFilter]) ? eq.ownedGearBySlot[state.eqFilter] : [];
            for (const g of ownedSlotList) pushDeduped(g);

            for (const invItem of Array.isArray(state.data.items) ? state.data.items : []) {
                if (!invItem || typeof invItem !== 'object') continue;
                if (Number(invItem.amount ?? 1) <= 0) continue;
                const wearable = resolveWearableMeta(invItem);
                if (!wearable || wearable.slot !== state.eqFilter) continue;
                pushDeduped(wearable);
            }

            const equippedSlot = getNormalizedEquipped(state.eqFilter);
            const filtered = state.eqSearch
                ? mergedMap.filter((g) => {
                    const label = EquipmentAssets?.formatGearLabel
                        ? EquipmentAssets.formatGearLabel(state.eqFilter, g.nativeGearId || g.itemId, g.variation, g.label)
                        : (g.label || g.nativeGearId || g.itemId || '');
                    return `${label} ${g.itemId || ''} ${g.nativeGearId || ''} ${g.sourceKey || ''} ${g.variation || ''}`.toLowerCase().includes(state.eqSearch);
                })
                : mergedMap;

            remainingGearCount = Math.max(0, filtered.length - state.eqLimit);
            hasMoreGear = remainingGearCount > 0;
            if (eqLoadMoreBtn) {
                eqLoadMoreBtn.classList?.toggle('hidden', !hasMoreGear);
                if (hasMoreGear) {
                    eqLoadMoreBtn.textContent = `Carregar mais estilos (${remainingGearCount} restante${remainingGearCount === 1 ? '' : 's'})`;
                }
            }

            rows = filtered.slice(0, state.eqLimit).map((g) => {
                const effId = g.nativeGearId || g.itemId;
                const isEquipped = isGearEntryEquipped(g, equippedSlot);
                const gearLabel = (g.isCustomWearable && g.label)
                    ? g.label
                    : (EquipmentAssets?.formatGearLabel
                        ? EquipmentAssets.formatGearLabel(state.eqFilter, effId, g.variation, g.label)
                        : (g.label || effId || 'Equipamento'));
                const customIcon = g.icon ? safeIcon(g.icon, g) : '';
                const gearIcon = (g.isCustomWearable && customIcon && customIcon !== DEFAULT_ICON)
                    ? { src: customIcon, isFallback: false }
                    : (EquipmentAssets?.resolveGearIcon
                        ? EquipmentAssets.resolveGearIcon(state.eqFilter, effId)
                        : { src: customIcon || DEFAULT_ICON, isFallback: !customIcon });
                const friendlyCat = EquipmentAssets?.SLOT_FRIENDLY_LABELS?.[state.eqFilter] || state.eqFilter;
                const rk = rowKeyForGear(state.eqFilter, effId, g.variation, g.sourceKey || g.name);
                const isApplyingRow = Boolean(
                    state.pendingEquip
                    && state.pendingEquip.slot === state.eqFilter
                    && (
                        state.pendingEquip.rowKey === rk
                        || (state.pendingEquip.action === 'unequip' && isEquipped)
                    )
                );
                const isErrorRow = Boolean(state.eqErrorRowKey && state.eqErrorRowKey === rk);
                return {
                    rowKey: rk,
                    slot: state.eqFilter,
                    itemId: effId,
                    nativeGearId: g.nativeGearId || effId,
                    sourceKey: g.sourceKey || g.name || null,
                    variation: g.variation || null,
                    isCustomWearable: Boolean(g.isCustomWearable),
                    title: gearLabel,
                    sub: friendlyCat,
                    icon: gearIcon.src,
                    isEquipped,
                    isApplying: isApplyingRow,
                    isErrorShake: isErrorRow,
                    isDraggable: true,
                    badgeText: isApplyingRow
                        ? (state.pendingEquip?.action === 'unequip' ? 'Removendo' : 'Aplicando')
                        : (isEquipped ? 'Em Uso' : 'Equipar'),
                    onClick: () => {
                        state.eqCompareItem = {
                            slot: state.eqFilter,
                            title: gearLabel,
                            icon: gearIcon.src,
                            isEquipped,
                            isCustomWearable: Boolean(g.isCustomWearable),
                        };
                        updateEqComparePanel(state.eqCompareItem);
                        if (isEquipped) {
                            showStatus(`${gearLabel} já está equipado. Duplo clique para remover.`);
                            return;
                        }
                        applyGearEquipment({
                            slot: state.eqFilter,
                            itemId: effId,
                            nativeGearId: g.nativeGearId || effId,
                            sourceKey: g.sourceKey || g.name || null,
                            variation: g.variation || null,
                            label: gearLabel,
                            unequip: false,
                        });
                    },
                    onDblClick: () => {
                        applyGearEquipment({
                            slot: state.eqFilter,
                            itemId: effId,
                            nativeGearId: g.nativeGearId || effId,
                            sourceKey: g.sourceKey || g.name || null,
                            variation: g.variation || null,
                            label: gearLabel,
                            unequip: isEquipped,
                        });
                    },
                };
            });

            if (state.eqCompareItem && state.eqCompareItem.slot === state.eqFilter) {
                const match = rows.find((r) => r.title === state.eqCompareItem.title);
                if (match) {
                    state.eqCompareItem = {
                        ...state.eqCompareItem,
                        isEquipped: match.isEquipped,
                    };
                }
                updateEqComparePanel(state.eqCompareItem);
            } else if (!state.eqCompareItem) {
                updateEqComparePanel(null);
            }
        }

        const catNodes = rows.length
            ? rows.map((row) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = [
                    'eq-item-row',
                    row.isEquipped ? 'is-equipped' : '',
                    row.isApplying ? 'is-applying' : '',
                    row.isErrorShake ? 'is-error-shake' : '',
                ].filter(Boolean).join(' ');
                if (btn.dataset && row.rowKey) btn.dataset.rowKey = row.rowKey;
                if (btn.dataset && row.slot) btn.dataset.slot = row.slot;
                if (row.disabled || row.isApplying) btn.disabled = true;
                if (row.isReadOnly) {
                    btn.setAttribute?.('aria-description', row.readOnlyDescription || 'Somente leitura — troque pelo menu nativo do jogo');
                }
                if (row.isDraggable && !row.disabled && !row.isApplying) {
                    btn.draggable = true;
                    btn.setAttribute?.('draggable', 'true');
                    btn.addEventListener?.('dragstart', (ev) => {
                        state.eqDrag = {
                            slot: row.slot,
                            itemId: row.itemId,
                            nativeGearId: row.nativeGearId,
                            sourceKey: row.sourceKey,
                            variation: row.variation,
                            label: row.title,
                        };
                        btn.classList?.add('is-drag-source');
                        try {
                            ev.dataTransfer?.setData?.('text/plain', `${row.slot}:${row.itemId || ''}`);
                            if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
                        } catch (_) { }
                        for (const slotEl of document.querySelectorAll?.('.eq-slot-box') || []) {
                            const slotName = slotEl.dataset?.slot || '';
                            if (slotName === row.slot) {
                                slotEl.classList?.add('is-drop-compatible');
                                slotEl.classList?.remove('is-drop-dimmed');
                            } else {
                                slotEl.classList?.add('is-drop-dimmed');
                                slotEl.classList?.remove('is-drop-compatible');
                            }
                        }
                    });
                    btn.addEventListener?.('dragend', () => {
                        clearEqDragState();
                    });
                }

                const meta = document.createElement('div');
                meta.className = 'eq-item-meta';
                if (row.icon) {
                    const icon = document.createElement('img');
                    icon.className = 'eq-row-icon';
                    icon.src = row.icon;
                    icon.alt = '';
                    icon.onerror = () => warnAndFallbackIcon(icon, row.title, row.slot ? getEmptySlotIcon(row.slot) : DEFAULT_ICON);
                    meta.appendChild(icon);
                }
                const textWrap = document.createElement('div');
                textWrap.className = 'eq-item-text';
                const t = document.createElement('span');
                t.className = 'eq-item-title';
                t.textContent = row.title;
                const s = document.createElement('span');
                s.className = 'eq-item-sub';
                s.textContent = row.sub;
                textWrap.append(t, s);
                meta.appendChild(textWrap);
                const tag = document.createElement('span');
                tag.className = 'viccs-badge';
                tag.textContent = row.badgeText || (row.isEquipped ? 'Em Uso' : 'Equipar');
                btn.append(meta, tag);
                if (row.slot && !row.isReadOnly) {
                    const previewCompare = () => {
                        const info = {
                            slot: row.slot,
                            title: row.title,
                            icon: row.icon,
                            isEquipped: row.isEquipped,
                            isCustomWearable: row.isCustomWearable,
                        };
                        state.eqCompareItem = info;
                        updateEqComparePanel(info);
                    };
                    btn.addEventListener?.('mouseenter', previewCompare);
                    btn.addEventListener?.('focus', previewCompare);
                }
                btn.addEventListener('click', row.onClick);
                if (row.onDblClick) {
                    btn.addEventListener('dblclick', (ev) => {
                        ev.preventDefault?.();
                        row.onDblClick();
                    });
                }
                return btn;
            })
            : [(() => {
                const empty = document.createElement('div');
                empty.className = 'zone-hint';
                empty.textContent = state.eqFilter === 'Broom'
                    ? 'Nenhuma vassoura detectada em BroomStorage.'
                    : (state.eqFilter === 'Wand'
                        ? 'A aparência da varinha será definida ao escolher sua varinha no Olivaras.'
                        : 'Nenhum item encontrado para este espaço.');
                return empty;
            })()];

        eqCatalogListEl?.replaceChildren(...(broomBanner ? [broomBanner, ...catNodes] : catNodes));

        // Surrounding Slots around Live 3D Avatar
        const leftNodes = [];
        const rightNodes = [];
        const broomCanEquip = broomSummary.capability?.canEquipServerSide === true;
        for (const def of SLOT_DEFS) {
            let current = 'Vazio';
            let thumbInfo = null;
            let isFilled = false;
            let badgeText = '';
            let badgeReadOnly = false;
            const eqGear = (!def.isBroom && !def.isWand) ? getNormalizedEquipped(def.id) : null;

            if (def.isBroom) {
                isFilled = Boolean(broomSummary.equippedItem);
                current = broomSummary.equippedItem?.label
                    || (broomSummary.count > 0 ? `${broomSummary.count} vassoura(s) guardada(s)` : 'Vazio');
                thumbInfo = broomSummary.equippedItem
                    ? { src: safeIcon(broomSummary.equippedItem.icon, broomSummary.equippedItem), isFallback: false, isEmpty: false }
                    : { src: getEmptySlotIcon('Broom'), isFallback: false, isEmpty: true };
                if (isFilled) {
                    badgeText = 'Em Uso';
                    badgeReadOnly = !broomCanEquip;
                }
            } else if (def.isWand) {
                isFilled = Boolean(eq.wandStyle);
                current = eq.wandStyle
                    ? (EquipmentAssets?.formatWandStyleLabel
                        ? EquipmentAssets.formatWandStyleLabel(eq.wandStyle)
                        : eq.wandStyle)
                    : 'Padrão de Hogwarts';
                thumbInfo = eq.wandStyle
                    ? (EquipmentAssets?.resolveWandStyleIcon
                        ? { ...EquipmentAssets.resolveWandStyleIcon(eq.wandStyle), isEmpty: false }
                        : { src: getEmptySlotIcon('Wand'), isFallback: true, isEmpty: false })
                    : { src: getEmptySlotIcon('Wand'), isFallback: false, isEmpty: true };
                if (isFilled) {
                    badgeText = 'Definida';
                    badgeReadOnly = true;
                }
            } else if (eqGear) {
                isFilled = true;
                current = EquipmentAssets?.formatGearLabel
                    ? EquipmentAssets.formatGearLabel(def.id, eqGear.nativeGearId || eqGear.itemId, eqGear.variation, eqGear.label)
                    : (eqGear.label || eqGear.nativeGearId || eqGear.itemId || def.label);
                const eqCustomIcon = eqGear.icon ? safeIcon(eqGear.icon, eqGear) : '';
                thumbInfo = (eqCustomIcon && eqCustomIcon !== DEFAULT_ICON)
                    ? { src: eqCustomIcon, isFallback: false, isEmpty: false }
                    : (EquipmentAssets?.resolveGearIcon
                        ? { ...EquipmentAssets.resolveGearIcon(def.id, eqGear.nativeGearId || eqGear.itemId), isEmpty: false }
                        : { src: getEmptySlotIcon(def.id), isFallback: true, isEmpty: false });
                badgeText = 'Equipado';
            } else {
                thumbInfo = { src: getEmptySlotIcon(def.id), isFallback: false, isEmpty: true };
            }

            const isApplyingSlot = Boolean(state.pendingEquip && state.pendingEquip.slot === def.id);
            const animCls = state.eqSlotAnim[def.id]?.cls || '';
            const isReadOnlySlot = Boolean(def.isWand || (def.isBroom && !broomCanEquip));

            const box = document.createElement('div');
            if (box.dataset) box.dataset.slot = def.id;
            box.tabIndex = 0;
            box.setAttribute?.('role', 'button');
            box.setAttribute?.('aria-label', `${def.label}: ${current}${badgeText ? ` (${badgeText})` : ''}`);
            box.className = [
                'eq-slot-box',
                isFilled ? 'is-filled' : 'is-empty',
                state.eqFilter === def.id ? 'is-active' : '',
                isReadOnlySlot ? 'is-readonly' : '',
                isApplyingSlot ? 'is-applying' : '',
                animCls,
            ].filter(Boolean).join(' ');

            const kicker = document.createElement('span');
            kicker.className = 'eq-slot-kicker';
            kicker.textContent = def.label;

            const mainWrap = document.createElement('div');
            mainWrap.className = 'eq-slot-main';
            if (thumbInfo?.src) {
                const thumb = document.createElement('img');
                thumb.className = [
                    'eq-slot-thumb',
                    thumbInfo.isEmpty ? 'is-empty-slot' : '',
                    thumbInfo.isFallback && !thumbInfo.isEmpty ? 'is-fallback' : '',
                ].filter(Boolean).join(' ');
                thumb.src = thumbInfo.src;
                thumb.alt = '';
                thumb.onerror = () => warnAndFallbackIcon(thumb, def.id, getEmptySlotIcon(def.id));
                mainWrap.appendChild(thumb);
            }

            const copyWrap = document.createElement('div');
            copyWrap.className = 'eq-slot-copy';
            copyWrap.appendChild(kicker);

            const val = document.createElement('strong');
            val.className = 'eq-slot-val';
            val.textContent = current;
            copyWrap.appendChild(val);

            if (def.isWand) {
                const sub = document.createElement('span');
                sub.className = 'eq-slot-sub';
                sub.textContent = 'Somente leitura • Olivaras';
                copyWrap.appendChild(sub);
            } else if (def.isBroom) {
                const sub = document.createElement('span');
                sub.className = 'eq-slot-sub';
                sub.textContent = broomCanEquip
                    ? (broomSummary.equippedItem
                        ? `ActiveBroom • ${broomSummary.count} poss.`
                        : `BroomStorage • ${broomSummary.count} poss.`)
                    : (broomSummary.equippedItem
                        ? `Menu do jogo • ${broomSummary.count} poss.`
                        : 'Somente leitura • Menu do jogo');
                copyWrap.appendChild(sub);
            } else if (badgeText) {
                const badge = document.createElement('span');
                badge.className = `eq-slot-badge${badgeReadOnly ? ' is-readonly' : ''}`;
                badge.textContent = badgeText;
                copyWrap.appendChild(badge);
            }

            if ((def.isWand || def.isBroom) && badgeText) {
                const badge = document.createElement('span');
                badge.className = `eq-slot-badge${badgeReadOnly ? ' is-readonly' : ''}`;
                badge.textContent = badgeText;
                copyWrap.appendChild(badge);
            }

            mainWrap.appendChild(copyWrap);
            box.appendChild(mainWrap);

            if (!def.isWand && !def.isBroom && eqGear) {
                const clr = document.createElement('button');
                clr.type = 'button';
                clr.className = 'eq-unequip-btn';
                clr.title = `Desequipar ${def.label}`;
                clr.setAttribute?.('aria-label', `Desequipar ${def.label}`);
                clr.textContent = '×';
                clr.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    applyGearEquipment({
                        slot: def.id,
                        itemId: eqGear.itemId,
                        nativeGearId: eqGear.nativeGearId,
                        sourceKey: eqGear.sourceKey,
                        variation: eqGear.variation,
                        label: current,
                        unequip: true,
                    });
                });
                box.appendChild(clr);
            }

            // Drag & drop target handlers for gear slots
            if (!def.isWand && !def.isBroom) {
                box.addEventListener?.('dragover', (ev) => {
                    if (!state.eqDrag || state.eqDrag.slot !== def.id) return;
                    ev.preventDefault?.();
                    try {
                        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
                    } catch (_) { }
                    box.classList?.add('is-drop-over');
                });
                box.addEventListener?.('dragleave', () => {
                    box.classList?.remove('is-drop-over');
                });
                box.addEventListener?.('drop', (ev) => {
                    ev.preventDefault?.();
                    box.classList?.remove('is-drop-over');
                    const payload = state.eqDrag;
                    clearEqDragState();
                    if (!payload || payload.slot !== def.id) return;
                    applyGearEquipment({
                        slot: payload.slot,
                        itemId: payload.itemId,
                        nativeGearId: payload.nativeGearId,
                        sourceKey: payload.sourceKey,
                        variation: payload.variation,
                        label: payload.label,
                        unequip: false,
                    });
                });
            }

            box.addEventListener('click', () => {
                state.eqFilter = def.id;
                state.eqLimit = 60;
                state.eqCompareItem = null;
                renderEquipmentView();
            });
            box.addEventListener?.('keydown', (ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault?.();
                    state.eqFilter = def.id;
                    state.eqLimit = 60;
                    state.eqCompareItem = null;
                    renderEquipmentView();
                }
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
            const ctrl = getAvatar();
            if (lastInvModeLog !== 'equipment') {
                lastInvModeLog = 'equipment';
                logInventoryAvatarDiag('mode', { mode: 'equipment', hasCtrl: Boolean(ctrl) });
            }
            ctrl?.open({ house: state.house, framing: 'full', yaw: -15, settleMs: 90, subText: 'Sincronizando modelo 3D...' });
        } else {
            if (lastInvModeLog !== 'inventory') {
                lastInvModeLog = 'inventory';
                logInventoryAvatarDiag('mode', { mode: 'inventory', hasCtrl: Boolean(state.avatarCtrl) });
            }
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
    toggleFiltersBtn?.addEventListener('click', () => {
        const nextOpen = !filtersPaneEl?.classList?.contains?.('is-mobile-open');
        setMobilePaneOpen('filters', nextOpen);
    });
    toggleInspectBtn?.addEventListener('click', () => {
        const nextOpen = !inspectPaneEl?.classList?.contains?.('is-mobile-open');
        setMobilePaneOpen('inspect', nextOpen);
    });

    let resizeRaf = null;
    window.addEventListener('resize', () => {
        const sync = () => {
            resizeRaf = null;
            if (state.mode === 'inventory') {
                renderInventoryView();
            } else {
                state.avatarCtrl?.syncBounds?.();
            }
        };
        if (typeof window.requestAnimationFrame === 'function') {
            if (resizeRaf) return;
            resizeRaf = window.requestAnimationFrame(sync);
        } else {
            sync();
        }
    });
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
    stagePillsEl?.addEventListener('click', (ev) => {
        const btn = ev.target?.closest?.('.stage-pill');
        if (!btn) return;
        const nextStage = String(btn.dataset?.stage || 'all').trim().toLowerCase();
        state.stage = nextStage || 'all';
        renderInventoryView();
    });
    sortSelectEl?.addEventListener('change', (ev) => {
        const nextSort = String(ev.target?.value || 'default').trim().toLowerCase();
        state.sortBy = nextSort || 'default';
        cancelActiveDrag();
        renderInventoryView();
    });
    eqSearchEl?.addEventListener('input', (ev) => {
        state.eqSearch = String(ev.target.value || '').trim().toLowerCase();
        state.eqLimit = 60;
        renderEquipmentView();
    });
    eqLoadMoreBtn?.addEventListener('click', () => {
        state.eqLimit += 60;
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
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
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
        if (next.lastAction && typeof next.lastAction === 'object') {
            const seq = Number(next.lastAction.seq) || 0;
            if (seq > state.lastActionSeq) {
                state.lastActionSeq = seq;
                if (next.lastAction.action === 'potion:use') {
                    clearPendingPotionState();
                } else {
                    clearPendingBroomState();
                }
                if (next.lastAction.message) showStatus(next.lastAction.message);
                if (next.lastAction.ok && (next.lastAction.action === 'broom:equip' || next.lastAction.action === 'broom:unequip')) {
                    playUiMicroChime(true);
                }
            }
        }
        if (state.selectedKey && !(next.items || state.data.items || []).some((it) => itemKey(it) === state.selectedKey)) {
            state.selectedKey = '';
        }
        if (state.mode === 'inventory') renderInventoryView();
        else renderEquipmentView();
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
        clearPendingPotionState();
        showStatus(translateInventoryActionError(ev.detail?.message));
        if (state.mode === 'inventory') renderInventoryView();
    });
    window.addEventListener('viccs:equipment:snapshot', (ev) => {
        const detail = ev.detail || {};
        const nextEquipped = detail.equipped !== undefined
            ? normalizeEquippedMap(detail.equipped)
            : normalizeEquippedMap(state.equipment.equipped);
        state.equipment = {
            ...state.equipment,
            ...detail,
            equipped: nextEquipped,
        };
        if (state.mode === 'equipment') renderEquipmentView();
        else renderInspectPane();
    });
    window.addEventListener('viccs:equipment:result', (ev) => {
        const res = ev.detail || {};
        const pending = state.pendingEquip;
        clearPendingEquipState();
        const slot = EQ_SLOT_ALIASES[normEqKey(res.slot)] || res.slot || pending?.slot || null;
        const itemLabel = String(
            res.label
            || res.gearLabel
            || (res.itemId && EquipmentAssets?.formatGearLabel
                ? EquipmentAssets.formatGearLabel(slot, res.itemId, res.variation, null)
                : '')
            || pending?.label
            || (slot ? (EquipmentAssets?.SLOT_FRIENDLY_LABELS?.[slot] || slot) : 'item')
        ).trim();

        if (res.ok !== true) {
            const errMsg = res.message || res.reason || 'Não foi possível equipar este item.';
            showStatus(errMsg);
            showToast(errMsg, 'error', 3400);
            playEquipChime('error');
            if (slot) triggerSlotAnim(slot, 'is-error-shake', 480);
            const errKey = pending?.rowKey || (slot ? rowKeyForGear(slot, res.itemId, res.variation, res.sourceKey) : '');
            if (errKey) triggerRowErrorShake(errKey);
            if (state.mode === 'equipment') renderEquipmentView();
            else renderInspectPane();
            return;
        }

        if (res.kind === 'wand') {
            const wandMsg = `Varinha alterada: ${res.style}`;
            showStatus(wandMsg);
            showToast(wandMsg, 'equip', 2800);
            playEquipChime('equip');
            if (state.mode === 'equipment') renderEquipmentView();
            return;
        }

        const isUnequip = res.unequipped === true;
        if (slot) {
            const nextEquipped = { ...(state.equipment.equipped || {}) };
            if (isUnequip) {
                delete nextEquipped[slot];
            } else {
                const normItem = normalizeEquippedSlot({
                    itemId: res.itemId || pending?.origItemId || res.nativeGearId || null,
                    nativeGearId: res.nativeGearId || res.itemId || pending?.origItemId || null,
                    sourceKey: res.sourceKey || pending?.sourceKey || null,
                    variation: res.variation ?? pending?.variation ?? null,
                    label: res.label || res.gearLabel || pending?.label || null,
                    icon: res.icon || '',
                }, slot);
                if (normItem) nextEquipped[slot] = normItem;
            }
            state.equipment = { ...state.equipment, equipped: nextEquipped };
        }

        if (isUnequip) {
            const msg = `Removido: ${itemLabel}`;
            showStatus(msg);
            showToast(msg, 'unequip', 2600);
            playEquipChime('unequip');
            if (slot) triggerSlotAnim(slot, 'is-unequip-fade', 540);
        } else {
            const msg = `Equipado: ${itemLabel}`;
            showStatus(msg);
            showToast(msg, 'equip', 2800);
            playEquipChime('equip');
            if (slot) triggerSlotAnim(slot, 'is-equip-flash', 640);
        }

        if (state.mode === 'equipment') renderEquipmentView();
        else renderInspectPane();
    });

    send('ready');
    send('invgrid:action', { action: 'request' });
    renderInventoryView();
})();

