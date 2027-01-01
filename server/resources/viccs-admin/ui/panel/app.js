// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Painel Administrativo CEF (App)
// Arquivo: ui/panel/app.js
// ═══════════════════════════════════════════════════════════════

(function () {
    'use strict';

    const overlay = document.getElementById('admin-overlay');
    const panel = document.getElementById('admin-panel');
    const emblem = document.getElementById('admin-emblem');
    const subtitle = document.getElementById('admin-subtitle');
    const dividerHost = document.getElementById('admin-divider');
    const quickPills = document.getElementById('quick-pills');
    const feedbackEl = document.getElementById('admin-feedback');
    const kbdShortcut = document.getElementById('kbd-shortcut');

    const tabButtons = [...document.querySelectorAll('.tab-btn')];
    const tabPanels = {
        powers: document.getElementById('tab-powers'),
        teleports: document.getElementById('tab-teleports'),
        players: document.getElementById('tab-players'),
        coords: document.getElementById('tab-coords'),
        inspect: document.getElementById('tab-inspect'),
        gringotts: document.getElementById('tab-gringotts'),
        blips: document.getElementById('tab-blips'),
        director: document.getElementById('tab-director'),
    };

    const badgeGod = document.getElementById('badge-god');
    const badgeNoclip = document.getElementById('badge-noclip');
    const badgeWall = document.getElementById('badge-wall');
    const badgeDirector = document.getElementById('badge-director');
    const btnToggleGod = document.getElementById('btn-toggle-god');
    const btnToggleNoclip = document.getElementById('btn-toggle-noclip');
    const btnToggleWall = document.getElementById('btn-toggle-wall');
    const btnToggleDirector = document.getElementById('btn-toggle-director');
    const directorFovWarning = document.getElementById('director-fov-warning');
    const inpDirectorFov = document.getElementById('inp-director-fov');
    const lblDirectorFov = document.getElementById('lbl-director-fov');
    const inpDirectorSpeed = document.getElementById('inp-director-speed');
    const lblDirectorSpeed = document.getElementById('lbl-director-speed');
    const inpDirectorSmoothing = document.getElementById('inp-director-smoothing');
    const lblDirectorSmoothing = document.getElementById('lbl-director-smoothing');
    const chkDirectorHideHud = document.getElementById('chk-director-hide-hud');
    const chkDirectorInvisible = document.getElementById('chk-director-invisible');
    const chkDirectorLockTarget = document.getElementById('chk-director-lock-target');
    const selDirectorTarget = document.getElementById('sel-director-target');
    const directorPresetBtns = [...document.querySelectorAll('[data-director-preset]')];

    const inpNoclipSpeed = document.getElementById('inp-noclip-speed');
    const lblNoclipSpeed = document.getElementById('lbl-noclip-speed');
    const chkNoclipHide = document.getElementById('chk-noclip-hide');
    const inpWallRange = document.getElementById('inp-wall-range');
    const lblWallRange = document.getElementById('lbl-wall-range');
    const inpWallFov = document.getElementById('inp-wall-fov');
    const lblWallFov = document.getElementById('lbl-wall-fov');
    const chkWallLabels = document.getElementById('chk-wall-labels');

    const inpPlayerSearch = document.getElementById('inp-player-search');
    const btnReviveAll = document.getElementById('btn-revive-all');
    const playersCount = document.getElementById('players-count');
    const playersList = document.getElementById('players-list');
    const cardSchoolAdmin = document.getElementById('card-school-admin');
    const schoolCount = document.getElementById('school-count');
    const inpSchoolSearch = document.getElementById('inp-school-search');
    const btnSchoolSearch = document.getElementById('btn-school-search');
    const schoolListEl = document.getElementById('school-list');
    const coordsGrid = document.getElementById('coords-grid');
    const btnCopyAllCoords = document.getElementById('btn-copy-all-coords');
    const inpTpX = document.getElementById('inp-tp-x');
    const inpTpY = document.getElementById('inp-tp-y');
    const inpTpZ = document.getElementById('inp-tp-z');
    const inpTpPaste = document.getElementById('inp-tp-paste');
    const chkTpMeters = document.getElementById('chk-tp-meters');
    const selTpCoordsTarget = document.getElementById('sel-tp-coords-target');
    const btnTpCoords = document.getElementById('btn-tp-coords');
    const badgeWaypoint = document.getElementById('badge-waypoint');
    const lblWaypointInfo = document.getElementById('lbl-waypoint-info');
    const btnTpWaypoint = document.getElementById('btn-tp-waypoint');
    const selInspectPlayer = document.getElementById('sel-inspect-player');
    const inpInspectFilter = document.getElementById('inp-inspect-filter');
    const inspectContent = document.getElementById('inspect-content');

    const inpGringottsSearch = document.getElementById('inp-gringotts-search');
    const selGringottsCharacter = document.getElementById('sel-gringotts-character');
    const btnGringottsConsult = document.getElementById('btn-gringotts-consult');
    const btnGringottsRefresh = document.getElementById('btn-gringotts-refresh');
    const gringottsCount = document.getElementById('gringotts-count');
    const gringottsCharName = document.getElementById('gringotts-char-name');
    const gringottsCharMeta = document.getElementById('gringotts-char-meta');
    const gringottsOnlinePill = document.getElementById('gringotts-online-pill');
    const gringottsBalance = document.getElementById('gringotts-balance');
    const gringottsAccountNumber = document.getElementById('gringotts-account-number');
    const gringottsHouseLabel = document.getElementById('gringotts-house-label');
    const inpGringottsAmount = document.getElementById('inp-gringotts-amount');
    const inpGringottsReason = document.getElementById('inp-gringotts-reason');
    const btnGringottsGive = document.getElementById('btn-gringotts-give');
    const btnGringottsTake = document.getElementById('btn-gringotts-take');
    const gringottsCharactersList = document.getElementById('gringotts-characters-list');

    const badgeCurrentArea = document.getElementById('badge-current-area');
    const selTpPresetTarget = document.getElementById('sel-tp-preset-target');
    const selTestWandTarget = document.getElementById('sel-test-wand-target');
    const chkTestWandSkip = document.getElementById('chk-test-wand-skip');
    const btnTestWandCeremony = document.getElementById('btn-test-wand-ceremony');
    const btnToggleNativeMenu = document.getElementById('btn-toggle-native-menu');
    const cardPolyzoneSuper = document.getElementById('card-polyzone-super');
    const btnOpenPolyzone = document.getElementById('btn-open-polyzone');
    const cardBuilder = document.getElementById('card-builder');
    const btnOpenBuilder = document.getElementById('btn-open-builder');
    const cardQuestsEditor = document.getElementById('card-quests-editor');
    const btnOpenQuestsEditor = document.getElementById('btn-open-quests-editor');
    const cardBuilderRequestsSuper = document.getElementById('card-builder-requests-super');
    const badgeBuilderRequestsCount = document.getElementById('badge-builder-requests-count');
    const btnRefreshBuilderRequests = document.getElementById('btn-refresh-builder-requests');
    const builderRequestsList = document.getElementById('builder-requests-list');
    const builderGateBackdrop = document.getElementById('builder-gate-modal-backdrop');
    const builderGateModalEl = document.getElementById('builder-gate-modal');
    const builderGateDivider = document.getElementById('builder-gate-divider');
    const btnCloseBuilderGate = document.getElementById('btn-close-builder-gate');
    const inpBuilderPin = document.getElementById('inp-builder-pin');
    const btnBuilderUnlock = document.getElementById('btn-builder-unlock');
    const inpBuilderReqPin = document.getElementById('inp-builder-req-pin');
    const inpBuilderReqReason = document.getElementById('inp-builder-req-reason');
    const btnBuilderRequest = document.getElementById('btn-builder-request');
    const builderMyReqPill = document.getElementById('builder-my-req-pill');
    const builderMyReqDetail = document.getElementById('builder-my-req-detail');
    const builderGateFeedback = document.getElementById('builder-gate-feedback');
    const btnOpenSpellsModal = document.getElementById('btn-open-spells-modal');
    const spellsModalBackdrop = document.getElementById('spells-modal-backdrop');
    const spellsModalEl = document.getElementById('spells-modal');
    const selSpellsTarget = document.getElementById('sel-spells-target');
    const btnRefreshPlayerSpells = document.getElementById('btn-refresh-player-spells');
    const btnCloseSpellsModal = document.getElementById('btn-close-spells-modal');
    const inpSpellsSearch = document.getElementById('inp-spells-search');
    const spellsFilterChips = document.getElementById('spells-filter-chips');
    const spellsModalGrid = document.getElementById('spells-modal-grid');
    const spellsModalSummary = document.getElementById('spells-modal-summary');
    const spellsModalCount = document.getElementById('spells-modal-count');
    const spellsModalFeedback = document.getElementById('spells-modal-feedback');
    const btnTpReturnHogwarts = document.getElementById('btn-tp-return-hogwarts');
    const inpTpSearch = document.getElementById('inp-tp-search');
    const tpCatalogCount = document.getElementById('tp-catalog-count');
    const tpCategoryFilters = document.getElementById('tp-category-filters');
    const tpCatalogGrid = document.getElementById('tp-catalog-grid');

    let isOpen = false;
    let activeTab = 'powers';
    let capabilities = new Set();
    let actorRoleKey = 'user';
    let isBootstrapped = false;
    let roleOptions = [
        { key: 'user', label: 'Usuário', isStaff: false, rank: 0 },
        { key: 'student', label: 'Estudante', isStaff: false, rank: 1 },
        { key: 'mod', label: 'Moderador', isStaff: true, rank: 2 },
        { key: 'admin', label: 'Administrador', isStaff: true, rank: 3 },
        { key: 'super_admin', label: 'Super Admin', isStaff: true, rank: 4 },
    ];
    let states = { godMode: false, noclip: false, wallLines: false, directorCam: false };
    const DIRECTOR_PRESETS = {
        portrait: { id: 'portrait', label: 'Retrato', fov: 45, speed: 1200, smoothing: 75 },
        medium: { id: 'medium', label: 'Plano Médio', fov: 60, speed: 2200, smoothing: 55 },
        aerial: { id: 'aerial', label: 'Aérea', fov: 85, speed: 6000, smoothing: 40 },
        duel: { id: 'duel', label: 'Duelo', fov: 72, speed: 3200, smoothing: 30 },
    };
    let directorSettings = {
        fov: 65,
        speed: 2200,
        smoothing: 45,
        hideHud: false,
        invisible: true,
        lockTarget: false,
        targetId: null,
        presetId: null,
    };
    let directorRuntime = {
        fovSupported: true,
        directFovApi: false,
        cameraPoseApi: false,
        warning: null,
    };
    let players = [];
    let maxPlayers = null;
    let coordsData = null;
    let waypointData = null;
    let teleportCatalog = [];
    let activeTeleportCategory = 'all';
    let isTraveling = false;
    let inspectionData = null;
    let feedbackTimer = null;
    let pendingResetTargetId = null;
    let pendingResetTimer = null;
    let spellsModalOpen = false;
    let spellsCatalogCache = [];
    let playerSpellsData = null;
    let activeSpellFilter = 'all';
    let spellsFeedbackTimer = null;
    let builderGateOpen = false;
    let builderGateFeedbackTimer = null;
    let myBuilderRequest = null;
    let builderRequests = [];
    let gringottsCharacters = [];
    let selectedGringottsCharId = null;
    let gringottsDetail = null;
    let mapBlips = [];
    let mapBlipIcons = [];
    let schoolCatalog = [];
    let schoolEntries = [];

    const inpBlipId = document.getElementById('inp-blip-id');
    const blipsFormMode = document.getElementById('blips-form-mode');
    const inpBlipLabel = document.getElementById('inp-blip-label');
    const inpBlipDesc = document.getElementById('inp-blip-desc');
    const selBlipArea = document.getElementById('sel-blip-area');
    const selBlipAudience = document.getElementById('sel-blip-audience');
    const inpBlipX = document.getElementById('inp-blip-x');
    const inpBlipY = document.getElementById('inp-blip-y');
    const inpBlipZ = document.getElementById('inp-blip-z');
    const selBlipIcon = document.getElementById('sel-blip-icon');
    const inpBlipColor = document.getElementById('inp-blip-color');
    const inpBlipRadius = document.getElementById('inp-blip-radius');
    const chkBlipEnabled = document.getElementById('chk-blip-enabled');
    const inpBlipsSearch = document.getElementById('inp-blips-search');
    const blipsListEl = document.getElementById('blips-list');
    const blipsCountEl = document.getElementById('blips-count');

    if (window.ViccsOrnaments) {
        window.ViccsOrnaments.injectFrameCorners(panel);
        if (spellsModalEl) window.ViccsOrnaments.injectFrameCorners(spellsModalEl);
        if (builderGateModalEl) window.ViccsOrnaments.injectFrameCorners(builderGateModalEl);
        if (dividerHost) dividerHost.replaceWith(window.ViccsOrnaments.createDivider());
        if (builderGateDivider) builderGateDivider.replaceWith(window.ViccsOrnaments.createDivider());
    }

    function send(eventName, payload = {}) {
        try {
            if (typeof callEvent === 'function') {
                callEvent(eventName, JSON.stringify(payload));
            }
        } catch (_) {}
    }

    function showFeedback(message, isError = false) {
        if (!message) return;
        if (feedbackTimer) clearTimeout(feedbackTimer);
        feedbackEl.textContent = String(message);
        feedbackEl.classList.toggle('error', Boolean(isError));
        feedbackEl.classList.remove('hidden');
        feedbackTimer = setTimeout(() => {
            feedbackEl.classList.add('hidden');
        }, 4500);

        if (spellsModalOpen && spellsModalFeedback) {
            if (spellsFeedbackTimer) clearTimeout(spellsFeedbackTimer);
            spellsModalFeedback.textContent = String(message);
            spellsModalFeedback.classList.toggle('error', Boolean(isError));
            spellsModalFeedback.classList.remove('hidden');
            spellsFeedbackTimer = setTimeout(() => {
                spellsModalFeedback.classList.add('hidden');
            }, 4500);
        }

        if (builderGateOpen && builderGateFeedback) {
            if (builderGateFeedbackTimer) clearTimeout(builderGateFeedbackTimer);
            builderGateFeedback.textContent = String(message);
            builderGateFeedback.classList.toggle('error', Boolean(isError));
            builderGateFeedback.classList.remove('hidden');
            builderGateFeedbackTimer = setTimeout(() => {
                builderGateFeedback.classList.add('hidden');
            }, 4500);
        }
    }

    function copyTextSafe(text) {
        if (!text) return false;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                void navigator.clipboard.writeText(text);
            }
        } catch (_) {}
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (_) {
            return false;
        }
    }

    function applyHouse(house) {
        if (!house) return;
        if (window.ViccsOrnaments) {
            emblem.src = window.ViccsOrnaments.houseEmblemUrl(house);
            emblem.classList.remove('hidden');
        } else {
            document.documentElement.setAttribute('data-house-theme', String(house).toLowerCase());
        }
    }

    function switchTab(tabId) {
        activeTab = tabPanels[tabId] ? tabId : 'powers';
        for (const btn of tabButtons) {
            btn.setAttribute('aria-selected', String(btn.dataset.tab === activeTab));
        }
        for (const [id, el] of Object.entries(tabPanels)) {
            el.classList.toggle('hidden', id !== activeTab);
        }
        if (activeTab === 'players') {
            send('action', { action: 'refresh-players' });
            send('action', { action: 'school-list', query: inpSchoolSearch ? inpSchoolSearch.value.trim() : '' });
        }
        if (activeTab === 'teleports') {
            send('action', { action: 'refresh-players' });
            renderTeleports();
        }
        if (activeTab === 'coords') send('action', { action: 'refresh-coords' });
        if (activeTab === 'gringotts') {
            renderGringotts();
            send('action', { action: 'gringotts-list' });
        }
        if (activeTab === 'blips') {
            populateBlipIconSelect();
            renderBlips();
            send('action', { action: 'blips-list' });
            send('action', { action: 'refresh-coords' });
        }
        if (activeTab === 'director') {
            send('action', { action: 'refresh-players' });
            renderDirector();
        }
    }

    const BLIP_GLYPHS = {
        star: '★', quest: '!', shop: '$', wand: '✦', bank: '⛁', house: '⌂',
        danger: '☠', flag: '⚑', scroll: '📜', potion: '⚗', broom: '↣', travel: '✧', landmark: '◆', magic: '✦',
    };

    const BLIP_ICON_FILES = {
        quest: 'blip_quest.png',
        star: 'blip_quest.png',
        shop: 'blip_shop.png',
        bank: 'blip_shop.png',
        travel: 'blip_travel.png',
        broom: 'blip_travel.png',
        danger: 'blip_danger.png',
        landmark: 'blip_landmark.png',
        flag: 'blip_landmark.png',
        house: 'blip_house.png',
        wand: 'blip_magic.png',
        scroll: 'blip_magic.png',
        magic: 'blip_magic.png',
        potion: 'blip_potion.png',
    };

    const BLIP_CATEGORY_LABELS = {
        quest: 'Missão / Evento',
        shop: 'Loja / Comércio',
        travel: 'Chama de Flu / Viagem',
        danger: 'Masmorra / Perigo',
        landmark: 'Ponto de Interesse',
        house: 'Casa / Salão Comunal',
        magic: 'Magia / Segredo',
        potion: 'Poção / Herbologia',
    };

    function resolveBlipIconImageUrl(iconId, category) {
        const key = String(iconId || category || 'landmark').trim().toLowerCase();
        const file = BLIP_ICON_FILES[key] || BLIP_ICON_FILES[String(category || '').trim().toLowerCase()] || 'blip_landmark.png';
        return `fw://resources/viccs-ui/ui/assets/maps/blips/${file}`;
    }

    function getBlipIconMeta(iconId) {
        const list = mapBlipIcons.length > 0 ? mapBlipIcons : [
            { id: 'quest', category: 'quest', label: 'Missão / Evento', color: '#f5c451' },
            { id: 'shop', category: 'shop', label: 'Loja / Comércio', color: '#5eead4' },
            { id: 'travel', category: 'travel', label: 'Chama de Flu / Viagem', color: '#34d399' },
            { id: 'danger', category: 'danger', label: 'Masmorra / Perigo', color: '#f87171' },
            { id: 'landmark', category: 'landmark', label: 'Ponto de Interesse / Marco', color: '#d4af37' },
            { id: 'house', category: 'house', label: 'Casa / Salão Comunal', color: '#60a5fa' },
            { id: 'wand', category: 'magic', label: 'Magia / Segredo Arcano', color: '#c084fc' },
            { id: 'potion', category: 'potion', label: 'Poção / Herbologia', color: '#a3e635' },
            { id: 'bank', category: 'shop', label: 'Banco / Gringotts', color: '#facc15' },
            { id: 'star', category: 'quest', label: 'Destaque / Evento Especial', color: '#f5c451' },
            { id: 'flag', category: 'landmark', label: 'Bandeira / Território', color: '#e6c675' },
            { id: 'scroll', category: 'magic', label: 'Pergaminho / Relíquia', color: '#c084fc' },
            { id: 'broom', category: 'travel', label: 'Voo / Quadribol', color: '#38bdf8' },
        ];
        return list.find((item) => item.id === iconId) || null;
    }

    function populateBlipIconSelect() {
        if (!selBlipIcon) return;
        const existingOpts = selBlipIcon.options;
        if (!existingOpts || existingOpts.length > 0) return;
        const list = mapBlipIcons.length > 0 ? mapBlipIcons : [
            { id: 'quest', category: 'quest', label: 'Missão / Evento' },
            { id: 'shop', category: 'shop', label: 'Loja / Comércio' },
            { id: 'travel', category: 'travel', label: 'Chama de Flu / Viagem' },
            { id: 'danger', category: 'danger', label: 'Masmorra / Perigo' },
            { id: 'landmark', category: 'landmark', label: 'Ponto de Interesse / Marco' },
            { id: 'house', category: 'house', label: 'Casa / Salão Comunal' },
            { id: 'wand', category: 'magic', label: 'Magia / Segredo Arcano' },
            { id: 'potion', category: 'potion', label: 'Poção / Herbologia' },
            { id: 'bank', category: 'shop', label: 'Banco / Gringotts' },
            { id: 'star', category: 'quest', label: 'Destaque / Evento Especial' },
            { id: 'flag', category: 'landmark', label: 'Bandeira / Território' },
            { id: 'scroll', category: 'magic', label: 'Pergaminho / Relíquia' },
            { id: 'broom', category: 'travel', label: 'Voo / Quadribol' },
        ];
        for (const ic of list) {
            const opt = document.createElement('option');
            opt.value = ic.id;
            opt.textContent = ic.label;
            selBlipIcon.appendChild(opt);
        }
    }

    function resetBlipForm() {
        if (inpBlipId) inpBlipId.value = '';
        if (blipsFormMode) blipsFormMode.textContent = 'Novo Marcador';
        if (inpBlipLabel) inpBlipLabel.value = '';
        if (inpBlipDesc) inpBlipDesc.value = '';
        if (selBlipArea) selBlipArea.value = 'Overland';
        if (selBlipAudience) selBlipAudience.value = 'all';
        if (inpBlipX) inpBlipX.value = '';
        if (inpBlipY) inpBlipY.value = '';
        if (inpBlipZ) inpBlipZ.value = '0';
        if (selBlipIcon) selBlipIcon.value = 'quest';
        if (inpBlipColor) inpBlipColor.value = '#f5c451';
        if (inpBlipRadius) inpBlipRadius.value = '0';
        if (chkBlipEnabled) chkBlipEnabled.checked = true;
    }

    function loadBlipIntoForm(b) {
        if (!b) return;
        populateBlipIconSelect();
        if (inpBlipId) inpBlipId.value = b.id || '';
        if (blipsFormMode) blipsFormMode.textContent = `Editando · ${b.id}`;
        if (inpBlipLabel) inpBlipLabel.value = b.label || '';
        if (inpBlipDesc) inpBlipDesc.value = b.description || '';
        if (selBlipArea) {
            const area = String(b.areaId || 'Overland');
            if (selBlipArea.options && ![...selBlipArea.options].some((o) => o.value === area)) {
                const extra = document.createElement('option');
                extra.value = area;
                extra.textContent = area;
                selBlipArea.appendChild(extra);
            }
            selBlipArea.value = area;
        }
        if (selBlipAudience) selBlipAudience.value = b.audience || 'all';
        if (inpBlipX) inpBlipX.value = String(b.position?.x ?? 0);
        if (inpBlipY) inpBlipY.value = String(b.position?.y ?? 0);
        if (inpBlipZ) inpBlipZ.value = String(b.position?.z ?? 0);
        if (selBlipIcon) selBlipIcon.value = b.icon || 'star';
        if (inpBlipColor) inpBlipColor.value = b.color || '#f5c451';
        if (inpBlipRadius) inpBlipRadius.value = String(Math.round((Number(b.radiusCm) || 0) / 100));
        if (chkBlipEnabled) chkBlipEnabled.checked = b.enabled !== false;
    }

    function renderBlips() {
        if (!blipsListEl) return;
        const query = String(inpBlipsSearch?.value || '').trim().toLowerCase();
        const filtered = (mapBlips || []).filter((b) => {
            if (!query) return true;
            return `${b.label || ''} ${b.description || ''} ${b.areaId || ''} ${b.icon || ''}`.toLowerCase().includes(query);
        });
        if (blipsCountEl) blipsCountEl.textContent = String(filtered.length);
        blipsListEl.textContent = '';

        if (!filtered.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum blip personalizado encontrado.';
            blipsListEl.appendChild(empty);
            return;
        }

        for (const b of filtered) {
            const row = document.createElement('div');
            row.className = `blip-row${b.enabled === false ? ' disabled' : ''}`;

            const left = document.createElement('div');
            left.className = 'blip-row-left';

            const dot = document.createElement('span');
            dot.className = 'blip-dot';
            dot.style.background = `radial-gradient(circle, rgba(18, 22, 34, 0.92), ${b.color || '#d4af37'}55)`;
            const img = document.createElement('img');
            img.src = resolveBlipIconImageUrl(b.icon, b.category);
            img.alt = '';
            img.onerror = () => {
                img.remove();
                dot.style.background = b.color || '#f5c451';
                dot.textContent = BLIP_GLYPHS[b.icon] || '★';
            };
            dot.appendChild(img);

            const info = document.createElement('div');
            info.className = 'gringotts-char-row-main';
            const title = document.createElement('span');
            title.className = 'gringotts-char-row-name';
            title.textContent = `${b.label}${b.enabled === false ? ' (Desativado)' : ''}`;
            const meta = document.createElement('span');
            meta.className = 'gringotts-char-row-sub';
            const radM = Math.round((Number(b.radiusCm) || 0) / 100);
            const catLbl = BLIP_CATEGORY_LABELS[b.category] || 'Ponto de Interesse';
            meta.textContent = `${catLbl} · ${b.areaId} · X:${Math.round(b.position?.x || 0)} Y:${Math.round(b.position?.y || 0)}${radM > 0 ? ` · Raio ${radM}m` : ''} · ${b.audience || 'all'}`;
            info.append(title, meta);
            left.append(dot, info);

            const actions = document.createElement('div');
            actions.className = 'blip-row-actions';

            const btnEdit = document.createElement('button');
            btnEdit.type = 'button';
            btnEdit.className = 'btn-secondary btn-compact';
            btnEdit.textContent = 'Editar';
            btnEdit.addEventListener('click', () => loadBlipIntoForm(b));

            const btnTp = document.createElement('button');
            btnTp.type = 'button';
            btnTp.className = 'btn-secondary btn-compact';
            btnTp.textContent = 'Ir';
            btnTp.addEventListener('click', () => {
                send('action', {
                    action: 'blips-teleport',
                    x: b.position?.x,
                    y: b.position?.y,
                    z: b.position?.z || 300,
                    areaId: b.areaId,
                });
            });

            const btnDel = document.createElement('button');
            btnDel.type = 'button';
            btnDel.className = 'btn-warning btn-compact';
            btnDel.textContent = 'Excluir';
            btnDel.addEventListener('click', () => {
                send('action', { action: 'blips-delete', id: b.id });
            });

            actions.append(btnEdit, btnTp, btnDel);
            row.append(left, actions);
            blipsListEl.appendChild(row);
        }
    }

    function renderDirector() {
        const canDirector = capabilities.has('admin.director_cam');
        const active = Boolean(states.directorCam);

        if (badgeDirector) {
            badgeDirector.textContent = active ? 'Ativo' : 'Desligado';
            badgeDirector.classList.toggle('active', active);
        }
        if (btnToggleDirector) {
            btnToggleDirector.textContent = active ? 'Desativar Director Cam' : 'Ativar Director Cam';
            btnToggleDirector.classList.toggle('is-active', active);
            btnToggleDirector.disabled = !canDirector;
        }
        if (inpDirectorFov) inpDirectorFov.value = String(directorSettings.fov);
        if (lblDirectorFov) lblDirectorFov.textContent = `${Math.round(Number(directorSettings.fov) || 65)}°`;
        if (inpDirectorSpeed) inpDirectorSpeed.value = String(directorSettings.speed);
        if (lblDirectorSpeed) lblDirectorSpeed.textContent = `${Math.round(Number(directorSettings.speed) || 2200)} cm/s`;
        if (inpDirectorSmoothing) inpDirectorSmoothing.value = String(directorSettings.smoothing);
        if (lblDirectorSmoothing) lblDirectorSmoothing.textContent = `${Math.round(Number(directorSettings.smoothing) || 0)}%`;
        if (chkDirectorHideHud) {
            chkDirectorHideHud.checked = Boolean(directorSettings.hideHud);
            chkDirectorHideHud.disabled = !canDirector;
        }
        if (chkDirectorInvisible) {
            chkDirectorInvisible.checked = Boolean(directorSettings.invisible);
            chkDirectorInvisible.disabled = !canDirector;
        }
        if (chkDirectorLockTarget) {
            chkDirectorLockTarget.checked = Boolean(directorSettings.lockTarget);
            chkDirectorLockTarget.disabled = !canDirector;
        }
        if (selDirectorTarget) {
            selDirectorTarget.disabled = !canDirector;
        }
        if (inpDirectorFov) inpDirectorFov.disabled = !canDirector;
        if (inpDirectorSpeed) inpDirectorSpeed.disabled = !canDirector;
        if (inpDirectorSmoothing) inpDirectorSmoothing.disabled = !canDirector;

        for (const btn of directorPresetBtns) {
            btn.disabled = !canDirector;
            btn.classList.toggle('is-active', btn.dataset.directorPreset === directorSettings.presetId);
        }

        if (directorFovWarning) {
            const showWarn = directorRuntime.fovSupported === false || Boolean(directorRuntime.warning);
            directorFovWarning.classList.toggle('hidden', !showWarn);
            if (showWarn && directorRuntime.warning) {
                const span = directorFovWarning.querySelector('span');
                if (span) span.textContent = directorRuntime.warning;
            }
        }
    }

    function readDirectorSettingsFromInputs() {
        const targetRaw = selDirectorTarget ? Number(selDirectorTarget.value) : NaN;
        return {
            fov: Math.max(30, Math.min(120, Math.round(Number(inpDirectorFov?.value ?? directorSettings.fov) || 65))),
            speed: Math.max(250, Math.min(10000, Math.round(Number(inpDirectorSpeed?.value ?? directorSettings.speed) || 2200))),
            smoothing: Math.max(0, Math.min(100, Math.round(Number(inpDirectorSmoothing?.value ?? directorSettings.smoothing) || 0))),
            hideHud: Boolean(chkDirectorHideHud?.checked),
            invisible: Boolean(chkDirectorInvisible?.checked),
            lockTarget: Boolean(chkDirectorLockTarget?.checked),
            targetId: Number.isFinite(targetRaw) && targetRaw > 0 ? targetRaw : null,
            presetId: directorSettings.presetId || null,
        };
    }

    function renderStates() {
        const setBadge = (el, active) => {
            if (!el) return;
            el.textContent = active ? 'Ativo' : 'Desligado';
            el.classList.toggle('active', Boolean(active));
        };
        setBadge(badgeGod, states.godMode);
        setBadge(badgeNoclip, states.noclip);
        setBadge(badgeWall, states.wallLines);

        btnToggleGod.textContent = states.godMode ? 'Desativar God Powers' : 'Ativar God Powers';
        btnToggleNoclip.textContent = states.noclip ? 'Desativar NoClip' : 'Ativar NoClip';
        btnToggleWall.textContent = states.wallLines ? 'Desativar Wall Lines' : 'Ativar Wall Lines';

        btnToggleGod.disabled = !capabilities.has('admin.god');
        btnToggleNoclip.disabled = !capabilities.has('admin.noclip');
        btnToggleWall.disabled = !capabilities.has('admin.walllines');
        const directorTabBtn = tabButtons.find((b) => b?.dataset?.tab === 'director');
        if (directorTabBtn) {
            directorTabBtn.classList.toggle('hidden', !capabilities.has('admin.director_cam'));
        }
        renderDirector();
        if (btnTestWandCeremony) {
            btnTestWandCeremony.disabled = !capabilities.has('admin.quests.testWand');
        }
        if (btnOpenSpellsModal) {
            btnOpenSpellsModal.disabled = !capabilities.has('admin.spells.manage');
        }
        const canOpenPolyzone = (isBootstrapped || actorRoleKey === 'super_admin') && capabilities.has('admin.zones.manage');
        if (cardPolyzoneSuper) {
            cardPolyzoneSuper.classList.toggle('hidden', !canOpenPolyzone);
        }
        if (btnOpenPolyzone) {
            btnOpenPolyzone.disabled = !canOpenPolyzone;
        }
        const canOpenBuilder = capabilities.has('admin.panel');
        if (cardBuilder) {
            cardBuilder.classList.toggle('hidden', !canOpenBuilder);
        }
        if (btnOpenBuilder) {
            btnOpenBuilder.disabled = !canOpenBuilder;
        }
        const canQuestsEditor = capabilities.has('admin.quests.manage');
        if (cardQuestsEditor) {
            cardQuestsEditor.classList.toggle('hidden', !canQuestsEditor);
        }
        if (btnOpenQuestsEditor) {
            btnOpenQuestsEditor.disabled = !canQuestsEditor;
        }
        const canReviewBuilder = isBootstrapped || actorRoleKey === 'super_admin';
        if (cardBuilderRequestsSuper) {
            cardBuilderRequestsSuper.classList.toggle('hidden', !canReviewBuilder);
        }
        const canGringotts = capabilities.has('admin.gringotts.manage');
        if (cardSchoolAdmin) {
            cardSchoolAdmin.classList.toggle('hidden', !capabilities.has('admin.school.manage'));
        }
        const grgTabBtn = tabButtons.find((b) => b?.dataset?.tab === 'gringotts');
        if (grgTabBtn) grgTabBtn.classList.toggle('hidden', !canGringotts);
        if (btnGringottsGive) btnGringottsGive.disabled = !canGringotts;
        if (btnGringottsTake) btnGringottsTake.disabled = !canGringotts;
        if (btnGringottsConsult) btnGringottsConsult.disabled = !canGringotts;

        quickPills.textContent = '';
        const items = [
            { label: 'God', on: states.godMode },
            { label: 'NoClip', on: states.noclip },
            { label: 'Wall', on: states.wallLines },
            { label: 'Director', on: states.directorCam },
        ];
        for (const it of items) {
            const span = document.createElement('span');
            span.className = `state-pill${it.on ? ' active' : ''}`;
            span.textContent = `${it.label}: ${it.on ? 'ON' : 'OFF'}`;
            quickPills.appendChild(span);
        }
    }

    function renderPlayers() {
        const query = String(inpPlayerSearch.value || '').trim().toLowerCase();
        const filtered = players.filter((p) => {
            if (!query) return true;
            const hay = `${p.playerId} ${p.nickname} ${p.characterName || ''} ${p.characterId || ''} ${p.houseLabel || ''} ${p.areaId || ''}`.toLowerCase();
            return hay.includes(query);
        });

        playersCount.textContent = maxPlayers
            ? `${filtered.length} de ${players.length}/${maxPlayers} jogador(es) online`
            : `${filtered.length} de ${players.length} jogador(es) online`;
        playersList.textContent = '';

        // Atualiza selects das abas Inspecionar, Teleporte por Coordenadas e Teleports de Mapas
        const prevSelected = selInspectPlayer.value;
        const prevTpTarget = selTpCoordsTarget ? selTpCoordsTarget.value : '';
        const prevPresetTarget = selTpPresetTarget ? selTpPresetTarget.value : '';
        const prevWandTarget = selTestWandTarget ? selTestWandTarget.value : '';
        const prevSpellsTarget = selSpellsTarget ? selSpellsTarget.value : '';
        const prevDirectorTarget = selDirectorTarget ? selDirectorTarget.value : String(directorSettings.targetId || '');
        selInspectPlayer.textContent = '';
        if (selTpCoordsTarget) selTpCoordsTarget.textContent = '';
        if (selTpPresetTarget) selTpPresetTarget.textContent = '';
        if (selTestWandTarget) selTestWandTarget.textContent = '';
        if (selSpellsTarget) selSpellsTarget.textContent = '';
        if (selDirectorTarget) {
            selDirectorTarget.textContent = '';
            const noneOpt = document.createElement('option');
            noneOpt.value = '';
            noneOpt.textContent = 'Nenhum alvo selecionado';
            selDirectorTarget.appendChild(noneOpt);
        }
        for (const p of players) {
            const opt = document.createElement('option');
            opt.value = String(p.playerId);
            opt.textContent = `#${p.playerId} · ${p.characterName || p.nickname}${p.characterId ? ` (Char #${p.characterId})` : ' (Sem personagem)'}`;
            selInspectPlayer.appendChild(opt);

            if (selTpCoordsTarget) {
                const tpOpt = document.createElement('option');
                tpOpt.value = String(p.playerId);
                tpOpt.textContent = `${p.isSelf ? 'Você' : (p.characterName || p.nickname)} (#${p.playerId})`;
                selTpCoordsTarget.appendChild(tpOpt);
            }
            if (selTpPresetTarget) {
                const presetOpt = document.createElement('option');
                presetOpt.value = String(p.playerId);
                presetOpt.textContent = `${p.isSelf ? 'Você' : (p.characterName || p.nickname)} (#${p.playerId})`;
                selTpPresetTarget.appendChild(presetOpt);
            }
            if (selTestWandTarget) {
                const wandOpt = document.createElement('option');
                wandOpt.value = String(p.playerId);
                wandOpt.textContent = `${p.isSelf ? 'Você' : (p.characterName || p.nickname)} (#${p.playerId})`;
                selTestWandTarget.appendChild(wandOpt);
            }
            if (selSpellsTarget) {
                const spOpt = document.createElement('option');
                spOpt.value = String(p.playerId);
                spOpt.textContent = `${p.isSelf ? 'Você · ' : ''}${p.characterName || p.nickname} (#${p.playerId})`;
                selSpellsTarget.appendChild(spOpt);
            }
            if (selDirectorTarget) {
                const dirOpt = document.createElement('option');
                dirOpt.value = String(p.playerId);
                dirOpt.textContent = `${p.isSelf ? 'Você · ' : ''}${p.characterName || p.nickname} (#${p.playerId})`;
                selDirectorTarget.appendChild(dirOpt);
            }
        }
        if (selDirectorTarget) {
            if (prevDirectorTarget && players.some((p) => String(p.playerId) === prevDirectorTarget)) {
                selDirectorTarget.value = prevDirectorTarget;
            } else {
                selDirectorTarget.value = '';
            }
        }
        if (prevSelected && players.some((p) => String(p.playerId) === prevSelected)) {
            selInspectPlayer.value = prevSelected;
        }
        if (selTpCoordsTarget && prevTpTarget && players.some((p) => String(p.playerId) === prevTpTarget)) {
            selTpCoordsTarget.value = prevTpTarget;
        }
        if (selTpPresetTarget && prevPresetTarget && players.some((p) => String(p.playerId) === prevPresetTarget)) {
            selTpPresetTarget.value = prevPresetTarget;
        }
        if (selTestWandTarget && prevWandTarget && players.some((p) => String(p.playerId) === prevWandTarget)) {
            selTestWandTarget.value = prevWandTarget;
        }
        if (selSpellsTarget) {
            if (playerSpellsData?.targetPlayerId && players.some((p) => Number(p.playerId) === Number(playerSpellsData.targetPlayerId))) {
                selSpellsTarget.value = String(playerSpellsData.targetPlayerId);
            } else if (prevSpellsTarget && players.some((p) => String(p.playerId) === prevSpellsTarget)) {
                selSpellsTarget.value = prevSpellsTarget;
            }
        }
        renderTeleports();

        if (!filtered.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum jogador encontrado com esse filtro.';
            playersList.appendChild(empty);
            return;
        }

        const canTpTo = capabilities.has('admin.teleport.to');
        const canTpMe = capabilities.has('admin.teleport.me');
        const canInspect = capabilities.has('admin.inspect.inventory');
        const canRevive = capabilities.has('admin.revive');
        const canResetCreation = capabilities.has('admin.characters.resetCreation');
        const canManageRoles = capabilities.has('admin.roles.manage');
        const canManageSpells = capabilities.has('admin.spells.manage');
        if (btnReviveAll) btnReviveAll.disabled = !capabilities.has('admin.revive.all') || !players.length;

        const isActorSuper = isBootstrapped || actorRoleKey === 'super_admin';

        for (const p of filtered) {
            const row = document.createElement('article');
            row.className = 'player-row';

            const info = document.createElement('div');
            info.className = 'player-main';

            const nameRow = document.createElement('div');
            nameRow.className = 'player-name-row';

            const nameEl = document.createElement('div');
            nameEl.className = 'player-name';
            nameEl.textContent = `${p.characterName || p.nickname} (#${p.playerId})${p.isSelf ? ' · Você' : ''}`;

            const targetRoleKey = String(p.roleKey || 'user');
            const roleBadge = document.createElement('span');
            roleBadge.className = `state-pill role-pill role-${targetRoleKey}`;
            roleBadge.textContent = p.roleLabel || 'Usuário';

            nameRow.append(nameEl, roleBadge);

            const metaEl = document.createElement('div');
            metaEl.className = 'player-meta';
            const flags = [
                p.houseLabel,
                p.characterId ? `Char #${p.characterId}` : 'Sem personagem',
                p.areaId || 'Sem área',
                `VW ${p.virtualWorld}`,
                `${p.ping}ms`,
            ];
            if (p.discordId) flags.push(`Discord ${p.discordId}`);
            if (p.dead) flags.push('CAÍDO');
            if (p.godActive) flags.push('GOD');
            if (p.noclipActive) flags.push('NOCLIP');
            metaEl.textContent = flags.join(' · ');

            info.append(nameRow, metaEl);

            const actions = document.createElement('div');
            actions.className = 'player-actions';

            const mkBtn = (label, cls, disabled, onClick) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = `${cls} btn-compact`;
                b.textContent = label;
                b.disabled = Boolean(disabled);
                b.addEventListener('click', onClick);
                return b;
            };

            actions.appendChild(mkBtn('Ir até', 'btn-secondary', !canTpTo || p.isSelf, () => {
                send('action', { action: 'teleport-to', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn('Trazer até mim', 'btn-secondary', !canTpMe || p.isSelf, () => {
                send('action', { action: 'teleport-me', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn(p.dead ? 'Reviver (Caído)' : 'Reviver & Curar', 'btn-secondary', !canRevive, () => {
                send('action', { action: 'revive-player', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn('Inspecionar', 'btn-primary', !canInspect || !p.characterId, () => {
                selInspectPlayer.value = String(p.playerId);
                switchTab('inspect');
                send('action', { action: 'inspect-inventory', targetId: p.playerId });
            }));
            actions.appendChild(mkBtn('Magias', 'btn-primary', !canManageSpells || !p.characterId, () => {
                openSpellsModal(p.playerId);
            }));

            if (canManageRoles && !p.isSelf) {
                const targetLockedForActor = !isActorSuper && (targetRoleKey === 'admin' || targetRoleKey === 'super_admin');
                const roleGroup = document.createElement('div');
                roleGroup.className = 'role-assign-group';

                const selRole = document.createElement('select');
                selRole.className = 'arcane-select role-select';
                selRole.setAttribute('aria-label', `Cargo de ${p.characterName || p.nickname}`);
                selRole.disabled = targetLockedForActor;
                for (const r of roleOptions) {
                    const opt = document.createElement('option');
                    opt.value = r.key;
                    opt.textContent = r.label;
                    if (!isActorSuper && (r.key === 'admin' || r.key === 'super_admin')) {
                        opt.disabled = true;
                    }
                    if (r.key === targetRoleKey) opt.selected = true;
                    selRole.appendChild(opt);
                }

                const btnApplyRole = mkBtn('Aplicar Cargo', 'btn-primary', targetLockedForActor, () => {
                    send('action', {
                        action: 'set-player-role',
                        targetId: p.playerId,
                        roleKey: selRole.value,
                    });
                });
                roleGroup.append(selRole, btnApplyRole);
                actions.appendChild(roleGroup);
            }

            const isConfirmingReset = Number(pendingResetTargetId) === Number(p.playerId);
            actions.appendChild(mkBtn(
                isConfirmingReset ? 'Confirmar Reset?' : 'Reiniciar Criação',
                isConfirmingReset ? 'btn-warning confirming' : 'btn-warning',
                !canResetCreation,
                () => {
                    if (Number(pendingResetTargetId) !== Number(p.playerId)) {
                        pendingResetTargetId = p.playerId;
                        if (pendingResetTimer) clearTimeout(pendingResetTimer);
                        pendingResetTimer = setTimeout(() => {
                            pendingResetTargetId = null;
                            renderPlayers();
                        }, 6000);
                        renderPlayers();
                        showFeedback(`Clique novamente em "Confirmar Reset?" para reiniciar a criação de ${p.characterName || p.nickname} (#${p.playerId}) mantendo a chave do site vinculada.`, false);
                        return;
                    }
                    pendingResetTargetId = null;
                    if (pendingResetTimer) {
                        clearTimeout(pendingResetTimer);
                        pendingResetTimer = null;
                    }
                    send('action', { action: 'reset-character-creation', targetId: p.playerId });
                },
            ));

            row.append(info, actions);
            playersList.appendChild(row);
        }
    }

    function renderWaypoint() {
        const canWaypoint = capabilities.has('admin.teleport.waypoint');
        const hasWp = Boolean(waypointData && Number.isFinite(Number(waypointData.x)));
        if (badgeWaypoint) {
            badgeWaypoint.textContent = hasWp ? 'Marcado' : 'Sem Marcação';
            badgeWaypoint.classList.toggle('active', hasWp);
        }
        if (lblWaypointInfo) {
            if (!hasWp) {
                lblWaypointInfo.textContent = 'Nenhuma marcação ativa no mapa do jogo.';
            } else {
                const x = Math.round(Number(waypointData.x) * 100) / 100;
                const y = Math.round(Number(waypointData.y) * 100) / 100;
                const z = Math.round(Number(waypointData.z) * 100) / 100;
                const details = [
                    waypointData.target ? `Ícone: ${waypointData.target}` : 'Ponto livre no mapa',
                    waypointData.areaId ? `Área: ${waypointData.areaId}` : null,
                    `(${x}, ${y}, ${z})`,
                ].filter(Boolean);
                lblWaypointInfo.textContent = details.join(' · ');
            }
        }
        if (btnTpWaypoint) {
            btnTpWaypoint.disabled = !canWaypoint || !hasWp;
        }
        if (btnTpCoords) {
            btnTpCoords.disabled = !capabilities.has('admin.teleport.coords');
        }
        syncCopyAllCoordsButton();
    }

    function tryApplyQuickPaste(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return;
        let x;
        let y;
        let z;
        if (text.startsWith('{')) {
            try {
                const parsed = JSON.parse(text);
                const pos = parsed.position && typeof parsed.position === 'object' ? parsed.position : parsed;
                x = Number(pos.x);
                y = Number(pos.y);
                z = Number(pos.z);
            } catch (_) {}
        } else {
            const parts = text.split(/[\s,;]+/).filter(Boolean);
            if (parts.length >= 3) {
                x = Number(parts[0]);
                y = Number(parts[1]);
                z = Number(parts[2]);
            }
        }
        if ([x, y, z].every(Number.isFinite)) {
            inpTpX.value = String(x);
            inpTpY.value = String(y);
            inpTpZ.value = String(z);
        }
    }

    function formatAllCoordsCopyText(data, waypoint) {
        const blocks = [];
        const entries = Array.isArray(data?.entries) ? data.entries : [];
        for (const entry of entries) {
            if (!entry?.copyText) continue;
            blocks.push(`[${entry.label || entry.id}]\n${entry.copyText}`);
        }
        if (waypoint?.active && waypoint?.position) {
            blocks.push(`[Marcação no Mapa]\n${JSON.stringify({
                position: waypoint.position,
                areaId: waypoint.areaId || null,
            })}`);
        }
        return blocks.join('\n\n');
    }

    function syncCopyAllCoordsButton() {
        if (!btnCopyAllCoords) return;
        btnCopyAllCoords.disabled = !formatAllCoordsCopyText(coordsData, waypointData);
    }

    function renderCoords() {
        renderWaypoint();
        syncCopyAllCoordsButton();
        coordsGrid.textContent = '';
        const entries = coordsData?.entries || [];
        if (!entries.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Aguardando telemetria de coordenadas...';
            coordsGrid.appendChild(empty);
            return;
        }

        for (const entry of entries) {
            const card = document.createElement('article');
            card.className = 'coord-card';

            const head = document.createElement('div');
            head.className = 'coord-head';

            const lbl = document.createElement('span');
            lbl.className = 'coord-label';
            lbl.textContent = entry.label;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-secondary btn-copy';
            btn.textContent = 'Copiar';
            btn.disabled = !entry.copyText;
            btn.addEventListener('click', () => {
                const ok = copyTextSafe(entry.copyText);
                btn.textContent = ok ? 'Copiado!' : 'Selecionado';
                showFeedback(`${entry.label} copiado para a área de transferência.`);
                setTimeout(() => { btn.textContent = 'Copiar'; }, 1400);
            });

            head.append(lbl, btn);

            const val = document.createElement('pre');
            val.className = 'coord-value';
            val.textContent = entry.value || '-';

            card.append(head, val);
            coordsGrid.appendChild(card);
        }
    }

    function renderInspect() {
        inspectContent.textContent = '';
        if (!inspectionData || !inspectionData.target) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Selecione um jogador conectado e clique em Inspecionar.';
            inspectContent.appendChild(empty);
            return;
        }

        const t = inspectionData.target;
        const s = inspectionData.summary || {};
        const filter = String(inpInspectFilter.value || '').trim().toLowerCase();

        const summaryGrid = document.createElement('div');
        summaryGrid.className = 'inspect-summary';
        const stats = [
            ['Personagem', `${t.characterName || t.nickname} (#${t.playerId})`],
            ['Casa / CharID', `${t.houseLabel} · Char #${t.characterId || '-'}`],
            ['Slots & Peso', `${s.usedSlots}/${s.totalSlots} slots · ${s.weight || 0}/${s.maxWeight || 0} kg`],
            ['Gringotes / Varinha', `${s.galleons !== null ? `${s.galleons} Galeões` : '—'} · ${s.wandSummary || 'Sem varinha'}`],
        ];
        for (const [k, v] of stats) {
            const box = document.createElement('div');
            box.className = 'stat-box';
            const sk = document.createElement('span');
            sk.textContent = k;
            const sv = document.createElement('strong');
            sv.textContent = v;
            box.append(sk, sv);
            summaryGrid.appendChild(box);
        }
        inspectContent.appendChild(summaryGrid);

        const cols = document.createElement('div');
        cols.className = 'inspect-columns';

        const buildSection = (title, items, mapper) => {
            const sec = document.createElement('section');
            sec.className = 'inspect-section';
            const h3 = document.createElement('h3');
            const filtered = items.filter((it) => {
                if (!filter) return true;
                return JSON.stringify(it).toLowerCase().includes(filter);
            });
            h3.textContent = `${title} (${filtered.length})`;
            sec.appendChild(h3);

            const list = document.createElement('div');
            list.className = 'item-list';
            if (!filtered.length) {
                const emp = document.createElement('div');
                emp.className = 'empty-box';
                emp.textContent = 'Nenhum item encontrado.';
                list.appendChild(emp);
            } else {
                for (const item of filtered) {
                    const mapped = mapper(item);
                    const row = document.createElement('div');
                    row.className = 'item-row';
                    const left = document.createElement('div');
                    const titleEl = document.createElement('div');
                    titleEl.className = 'item-title';
                    titleEl.textContent = mapped.title;
                    const subEl = document.createElement('div');
                    subEl.className = 'item-sub';
                    subEl.textContent = mapped.sub;
                    left.append(titleEl, subEl);
                    const qty = document.createElement('span');
                    qty.className = 'item-qty';
                    qty.textContent = mapped.qty;
                    row.append(left, qty);
                    list.appendChild(row);
                }
            }
            sec.appendChild(list);
            return sec;
        };

        cols.appendChild(buildSection('Itens Customizados', inspectionData.custom || [], (item) => ({
            title: `${item.label} (${item.name})`,
            sub: `Slot ${item.slot} · ${item.category} · ${item.weight} kg`,
            qty: `x${item.amount}`,
        })));

        cols.appendChild(buildSection('Itens Nativos & Vestes', inspectionData.native || [], (item) => ({
            title: `${item.label}`,
            sub: `${item.itemId} · ${item.holder}${item.variation ? ` · ${item.variation}` : ''}${item.equipped ? ' · EQUIPADO' : ''}`,
            qty: `x${item.amount}`,
        })));

        inspectContent.appendChild(cols);
    }

    function foldText(str) {
        return String(str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function getSelectedPresetTargetPlayer() {
        const targetId = selTpPresetTarget?.value ? Number(selTpPresetTarget.value) : null;
        if (targetId) {
            const found = players.find((p) => Number(p.playerId) === targetId);
            if (found) return found;
        }
        return players.find((p) => p.isSelf) || players[0] || null;
    }

    function triggerPresetTeleport(presetId) {
        if (!presetId || isTraveling) return;
        isTraveling = true;
        renderTeleports();
        send('action', {
            action: 'teleport-preset',
            presetId,
            targetId: selTpPresetTarget?.value ? Number(selTpPresetTarget.value) : null,
        });
    }

    function renderTeleports() {
        if (!tpCatalogGrid) return;

        const canMaps = capabilities.has('admin.teleport.maps');
        const targetPlayer = getSelectedPresetTargetPlayer();
        const currentArea = targetPlayer?.areaId || coordsData?.raw?.areaId || 'Desconhecida';
        if (badgeCurrentArea) {
            badgeCurrentArea.textContent = `Área: ${currentArea}`;
            badgeCurrentArea.classList.toggle('active', String(currentArea).toLowerCase() === 'overland');
        }
        if (btnTpReturnHogwarts) {
            btnTpReturnHogwarts.disabled = !canMaps || isTraveling;
            btnTpReturnHogwarts.textContent = isTraveling ? 'Viajando...' : 'Voltar para Hogwarts';
        }

        const list = Array.isArray(teleportCatalog) ? teleportCatalog : [];
        const categoryOrder = [
            { id: 'all', label: 'Todos' },
            { id: 'special', label: 'Azkaban, Beco & Gringotes' },
            { id: 'trials', label: 'Provas & História' },
            { id: 'corridors', label: 'Corredores & Minas' },
            { id: 'dungeons', label: 'Tumbas, Castelos & Cavernas' },
            { id: 'hogwarts', label: 'Hogwarts & Hogsmeade' },
            { id: 'arenas', label: 'Arenas' },
        ];

        const counts = new Map();
        counts.set('all', list.length);
        for (const item of list) {
            counts.set(item.category, (counts.get(item.category) || 0) + 1);
        }

        if (tpCategoryFilters) {
            tpCategoryFilters.textContent = '';
            for (const cat of categoryOrder) {
                const cnt = counts.get(cat.id) || 0;
                if (cat.id !== 'all' && cnt === 0) continue;
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = `filter-chip${activeTeleportCategory === cat.id ? ' active' : ''}`;
                chip.setAttribute('aria-pressed', String(activeTeleportCategory === cat.id));
                chip.textContent = `${cat.label} (${cnt})`;
                chip.addEventListener('click', () => {
                    activeTeleportCategory = cat.id;
                    renderTeleports();
                });
                tpCategoryFilters.appendChild(chip);
            }
        }

        const query = foldText(inpTpSearch?.value || '');
        const filtered = list.filter((item) => {
            if (activeTeleportCategory !== 'all' && item.category !== activeTeleportCategory) {
                return false;
            }
            if (!query) return true;
            const hay = foldText([
                item.id,
                item.name,
                item.subtitle,
                item.categoryLabel,
                item.areaId,
                item.map,
                item.place,
                item.coordSummary,
                ...(item.tags || []),
            ].filter(Boolean).join(' '));
            return hay.includes(query);
        });

        const categoryRank = {
            special: 0,
            trials: 1,
            corridors: 2,
            dungeons: 3,
            hogwarts: 4,
            arenas: 5,
        };
        const ordered = [...filtered].sort((a, b) => {
            if (activeTeleportCategory === 'all') {
                const ra = categoryRank[a.category] ?? 9;
                const rb = categoryRank[b.category] ?? 9;
                if (ra !== rb) return ra - rb;
            }
            if (a.isReturnHome !== b.isReturnHome) return a.isReturnHome ? -1 : 1;
            return 0;
        });

        if (tpCatalogCount) {
            tpCatalogCount.textContent = `${ordered.length} de ${list.length} localidade(s)`;
        }

        tpCatalogGrid.textContent = '';
        if (!ordered.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhuma localidade encontrada para este filtro.';
            tpCatalogGrid.appendChild(empty);
            return;
        }

        for (const item of ordered) {
            const card = document.createElement('article');
            card.className = `tp-dest-card${item.isReturnHome ? ' is-home' : ''}`;

            const head = document.createElement('div');
            head.className = 'tp-dest-head';

            const titleEl = document.createElement('h3');
            titleEl.className = 'tp-dest-title';
            titleEl.textContent = item.name;

            const badges = document.createElement('div');
            badges.className = 'tp-dest-badges';

            const catBadge = document.createElement('span');
            catBadge.className = 'state-pill';
            catBadge.textContent = item.areaId || (item.method === 'place' ? 'RootLevel' : 'Mapa');
            badges.appendChild(catBadge);

            if (item.requiresMod) {
                const modBadge = document.createElement('span');
                modBadge.className = 'state-pill warn';
                modBadge.textContent = item.requiresMod.label;
                badges.appendChild(modBadge);
            }

            if (item.isReturnHome) {
                const homeBadge = document.createElement('span');
                homeBadge.className = 'state-pill active';
                homeBadge.textContent = 'Hogwarts';
                badges.appendChild(homeBadge);
            }

            head.append(titleEl, badges);

            const descEl = document.createElement('p');
            descEl.className = 'tp-dest-desc';
            descEl.textContent = item.subtitle || item.categoryLabel;

            const specEl = document.createElement('pre');
            specEl.className = 'tp-dest-spec';
            const pathLine = item.map ? item.map : `travelToPlace("${item.place}")`;
            specEl.textContent = `${pathLine}\n${item.coordSummary}`;

            const footer = document.createElement('div');
            footer.className = 'tp-dest-footer';

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'btn-secondary btn-copy';
            copyBtn.textContent = item.position ? 'Copiar XYZ' : 'Copiar Path';
            copyBtn.addEventListener('click', () => {
                const copyValue = item.position ? JSON.stringify(item.position) : (item.map || item.place || '');
                const ok = copyTextSafe(copyValue);
                copyBtn.textContent = ok ? 'Copiado!' : 'Selecionado';
                showFeedback(`${item.name}: ${copyValue} copiado.`);
                setTimeout(() => {
                    copyBtn.textContent = item.position ? 'Copiar XYZ' : 'Copiar Path';
                }, 1400);
            });

            const goBtn = document.createElement('button');
            goBtn.type = 'button';
            goBtn.className = 'btn-primary btn-compact btn-tp-go';
            goBtn.textContent = isTraveling ? 'Aguarde...' : 'Teleportar';
            goBtn.disabled = !canMaps || isTraveling;
            goBtn.addEventListener('click', () => triggerPresetTeleport(item.id));

            footer.append(copyBtn, goBtn);
            card.append(head, descEl, specEl, footer);
            tpCatalogGrid.appendChild(card);
        }
    }

    function renderGringottsDetail() {
        const canGrg = capabilities.has('admin.gringotts.manage');
        const d = gringottsDetail || gringottsCharacters.find((c) => Number(c.characterId) === Number(selectedGringottsCharId)) || null;
        if (!d) {
            if (gringottsCharName) gringottsCharName.textContent = 'Selecione um Personagem';
            if (gringottsCharMeta) gringottsCharMeta.textContent = 'Escolha um personagem criado na lista (somente personagens ativos).';
            if (gringottsOnlinePill) {
                gringottsOnlinePill.textContent = 'Offline';
                gringottsOnlinePill.classList.remove('active');
            }
            if (gringottsBalance) gringottsBalance.textContent = '— Galeões';
            if (gringottsAccountNumber) gringottsAccountNumber.textContent = 'Cofre: —';
            if (gringottsHouseLabel) gringottsHouseLabel.textContent = 'Casa: —';
            if (btnGringottsGive) btnGringottsGive.disabled = true;
            if (btnGringottsTake) btnGringottsTake.disabled = true;
            return;
        }
        if (gringottsCharName) gringottsCharName.textContent = `${d.name} (Char #${d.characterId})`;
        if (gringottsCharMeta) {
            const metaParts = [
                d.accountId ? `Conta #${d.accountId}` : null,
                d.slot ? `Slot ${d.slot}` : null,
                d.online && d.playerId ? `Online (#${d.playerId})` : 'Offline (banco atualizado diretamente)',
            ].filter(Boolean);
            gringottsCharMeta.textContent = metaParts.join(' · ');
        }
        if (gringottsOnlinePill) {
            gringottsOnlinePill.textContent = d.online ? 'Online' : 'Offline';
            gringottsOnlinePill.classList.toggle('active', Boolean(d.online));
        }
        if (gringottsBalance) gringottsBalance.textContent = `${Number(d.balance || 0)} Galeões`;
        if (gringottsAccountNumber) gringottsAccountNumber.textContent = `Cofre: ${d.bankAccountNumber || (d.bankAccountId ? `GRG-${String(d.bankAccountId).padStart(6, '0')}` : 'Ativo')}`;
        if (gringottsHouseLabel) gringottsHouseLabel.textContent = `Casa: ${d.houseLabel || 'Sem Casa'}`;
        if (btnGringottsGive) btnGringottsGive.disabled = !canGrg;
        if (btnGringottsTake) btnGringottsTake.disabled = !canGrg || Number(d.balance || 0) <= 0;
    }

    function renderGringotts() {
        if (!selGringottsCharacter || !gringottsCharactersList) return;
        const q = String(inpGringottsSearch?.value || '').trim().toLowerCase();
        const filtered = gringottsCharacters.filter((c) => {
            if (!q) return true;
            return `${c.characterId} ${c.name} ${c.houseLabel} ${c.bankAccountNumber || ''}`.toLowerCase().includes(q);
        });
        if (gringottsCount) {
            gringottsCount.textContent = `${filtered.length} de ${gringottsCharacters.length} personagem(ns) ativos`;
        }

        const prevId = selectedGringottsCharId ? String(selectedGringottsCharId) : String(selGringottsCharacter.value || '');
        selGringottsCharacter.textContent = '';
        for (const c of filtered) {
            const opt = document.createElement('option');
            opt.value = String(c.characterId);
            opt.textContent = `${c.online ? '● ' : ''}${c.name} (#${c.characterId}) · ${c.houseLabel} · ${c.balance} G`;
            selGringottsCharacter.appendChild(opt);
        }
        if (filtered.length > 0) {
            const keep = filtered.some((c) => String(c.characterId) === prevId);
            const nextId = keep ? Number(prevId) : Number(filtered[0].characterId);
            selectedGringottsCharId = nextId;
            selGringottsCharacter.value = String(nextId);
        } else {
            selectedGringottsCharId = null;
        }
        try { window.ViccsOrnaments?.enhanceSelects?.(document); } catch (_) { }

        gringottsCharactersList.textContent = '';
        if (!filtered.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = gringottsCharacters.length
                ? 'Nenhum personagem ativo corresponde à busca.'
                : 'Nenhum personagem criado ativo encontrado.';
            gringottsCharactersList.appendChild(empty);
            renderGringottsDetail();
            return;
        }

        for (const c of filtered) {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = `gringotts-char-row${Number(selectedGringottsCharId) === Number(c.characterId) ? ' is-selected' : ''}`;
            const main = document.createElement('div');
            main.className = 'gringotts-char-row-main';
            const nameEl = document.createElement('span');
            nameEl.className = 'gringotts-char-row-name';
            nameEl.textContent = `${c.online ? '● ' : ''}${c.name}`;
            const subEl = document.createElement('span');
            subEl.className = 'gringotts-char-row-sub';
            subEl.textContent = `Char #${c.characterId} · ${c.houseLabel}${c.online ? ' · Online' : ' · Offline'}`;
            main.append(nameEl, subEl);
            const balEl = document.createElement('span');
            balEl.className = 'gringotts-char-row-bal';
            balEl.textContent = `${Number(c.balance || 0)} G`;
            row.append(main, balEl);
            row.addEventListener('click', () => {
                selectedGringottsCharId = Number(c.characterId);
                if (selGringottsCharacter) selGringottsCharacter.value = String(c.characterId);
                try { window.ViccsOrnaments?.enhanceSelects?.(document); } catch (_) { }
                gringottsDetail = c;
                renderGringottsDetail();
                renderGringotts();
                send('action', { action: 'gringotts-inspect', characterId: c.characterId });
            });
            gringottsCharactersList.appendChild(row);
        }
        renderGringottsDetail();
    }

    function openPanel(data) {
        const payload = data || {};
        applyHouse(payload.house);
        capabilities = new Set(Array.isArray(payload.capabilities) ? payload.capabilities : []);
        actorRoleKey = String(payload.roleKey || 'user');
        isBootstrapped = Boolean(payload.isBootstrapped);
        if (Array.isArray(payload.roleOptions) && payload.roleOptions.length) {
            roleOptions = payload.roleOptions;
        }
        states = { ...states, ...(payload.states || {}) };
        if (payload.director && typeof payload.director === 'object') {
            directorSettings = { ...directorSettings, ...payload.director };
        }
        if (payload.directorRuntime && typeof payload.directorRuntime === 'object') {
            directorRuntime = { ...directorRuntime, ...payload.directorRuntime };
        }
        players = Array.isArray(payload.players) ? payload.players : [];
        maxPlayers = Number.isFinite(Number(payload.maxPlayers)) && Number(payload.maxPlayers) > 0
            ? Math.floor(Number(payload.maxPlayers))
            : null;
        coordsData = payload.coords || coordsData;
        waypointData = payload.waypoint !== undefined ? payload.waypoint : waypointData;
        if (Array.isArray(payload.teleportCatalog)) teleportCatalog = payload.teleportCatalog;
        if (Array.isArray(payload.spellsCatalog)) spellsCatalogCache = payload.spellsCatalog;
        if (Array.isArray(payload.gringottsCharacters)) {
            gringottsCharacters = payload.gringottsCharacters;
            gringottsDetail = gringottsCharacters.find((c) => Number(c.characterId) === Number(selectedGringottsCharId)) || gringottsCharacters[0] || null;
        }
        if (Array.isArray(payload.mapBlipIcons)) mapBlipIcons = payload.mapBlipIcons;
        if (Array.isArray(payload.mapBlips)) mapBlips = payload.mapBlips;
        myBuilderRequest = payload.myBuilderRequest || null;
        if (Array.isArray(payload.builderRequests)) builderRequests = payload.builderRequests;
        isTraveling = false;
        if (payload.inspection) inspectionData = payload.inspection;

        subtitle.textContent = `Cargo ativo: ${payload.roleLabel || 'Equipe'} · ${players.length} conectado(s)`;
        if (payload.settings) {
            inpNoclipSpeed.value = String(payload.settings.noclipSpeed || 4500);
            lblNoclipSpeed.textContent = inpNoclipSpeed.value;
            chkNoclipHide.checked = payload.settings.noclipHide !== false;

            const rangeM = Math.round((Number(payload.settings.wallMaxRangeCm) || 25000) / 100);
            inpWallRange.value = String(rangeM);
            lblWallRange.textContent = String(rangeM);

            inpWallFov.value = String(payload.settings.wallFovDeg || 90);
            lblWallFov.textContent = inpWallFov.value;
            chkWallLabels.checked = payload.settings.wallShowLabels !== false;
            kbdShortcut.textContent = payload.settings.shortcutKey || 'F4';
        }

        renderStates();
        renderBuilderRequests();
        renderMyBuilderRequest();
        renderPlayers();
        renderTeleports();
        renderCoords();
        renderInspect();
        renderGringotts();
        populateBlipIconSelect();
        renderBlips();
        switchTab(payload.initialTab || activeTab);

        isOpen = true;
        overlay.classList.remove('hidden');
    }

    function openSpellsModal(targetPlayerId = null) {
        if (!capabilities.has('admin.spells.manage') || !spellsModalBackdrop) return;
        const defaultTarget = players.find((p) => p.isSelf)?.playerId || players[0]?.playerId || null;
        const resolvedId = Number(targetPlayerId || selSpellsTarget?.value || defaultTarget || 0);
        spellsModalOpen = true;
        spellsModalBackdrop.classList.remove('hidden');
        if (selSpellsTarget && resolvedId > 0) {
            selSpellsTarget.value = String(resolvedId);
        }
        renderSpellsModal();
        if (resolvedId > 0) {
            send('action', { action: 'get-player-spells', targetId: resolvedId });
        }
    }

    function closeSpellsModal() {
        spellsModalOpen = false;
        if (spellsModalBackdrop) spellsModalBackdrop.classList.add('hidden');
    }

    function openBuilderGateModal() {
        if (!capabilities.has('admin.panel') || !builderGateBackdrop) return;
        builderGateOpen = true;
        if (inpBuilderPin) inpBuilderPin.value = '';
        if (builderGateFeedback) builderGateFeedback.classList.add('hidden');
        renderMyBuilderRequest();
        builderGateBackdrop.classList.remove('hidden');
        setTimeout(() => {
            try { inpBuilderPin?.focus(); } catch (_) {}
        }, 40);
    }

    function closeBuilderGateModal() {
        builderGateOpen = false;
        if (builderGateBackdrop) builderGateBackdrop.classList.add('hidden');
    }

    function renderMyBuilderRequest() {
        if (!builderMyReqPill || !builderMyReqDetail) return;
        if (!myBuilderRequest) {
            builderMyReqPill.classList.add('hidden');
            builderMyReqDetail.classList.add('hidden');
            return;
        }
        const statusMap = {
            pending: { label: 'Pedido Pendente', cls: 'state-pill warn' },
            approved: { label: 'Senha Aprovada!', cls: 'state-pill active' },
            rejected: { label: 'Pedido Recusado', cls: 'state-pill' },
        };
        const st = statusMap[myBuilderRequest.status] || statusMap.pending;
        builderMyReqPill.className = st.cls;
        builderMyReqPill.textContent = st.label;
        builderMyReqPill.classList.remove('hidden');

        builderMyReqDetail.textContent = `Último pedido (#${myBuilderRequest.id}): senha cadastrada **** · ${myBuilderRequest.reason || 'Acesso ao Build Mode'}`;
        builderMyReqDetail.classList.remove('hidden');
    }

    function renderBuilderRequests() {
        if (!builderRequestsList) return;
        const canReview = isBootstrapped || actorRoleKey === 'super_admin';
        if (!canReview) return;

        const pendingCount = builderRequests.filter((r) => r.status === 'pending').length;
        if (badgeBuilderRequestsCount) {
            badgeBuilderRequestsCount.textContent = `${pendingCount} pendente(s) · ${builderRequests.length} total`;
            badgeBuilderRequestsCount.classList.toggle('warn', pendingCount > 0);
        }

        builderRequestsList.textContent = '';
        if (!builderRequests.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum requerimento de acesso ao Build Mode registrado até o momento.';
            builderRequestsList.appendChild(empty);
            return;
        }

        for (const req of builderRequests) {
            const row = document.createElement('div');
            row.className = `builder-req-row ${req.status || 'pending'}`;
            row.setAttribute('role', 'listitem');

            const info = document.createElement('div');
            info.className = 'builder-req-info';

            const title = document.createElement('div');
            title.className = 'builder-req-title';
            const strongName = document.createElement('strong');
            strongName.textContent = req.accountName || 'Equipe';
            const rolePill = document.createElement('span');
            rolePill.className = 'state-pill';
            rolePill.textContent = `${req.roleLabel || req.roleKey || 'Staff'}`;
            const pinBadge = document.createElement('span');
            pinBadge.className = 'pin-badge';
            pinBadge.textContent = `Senha: ${req.requestedPin || '----'}`;
            const statusPill = document.createElement('span');
            statusPill.className = req.status === 'approved' ? 'state-pill active' : (req.status === 'pending' ? 'state-pill warn' : 'state-pill');
            statusPill.textContent = req.status === 'approved' ? 'Aprovado' : (req.status === 'rejected' ? 'Recusado' : 'Pendente');
            title.append(strongName, rolePill, pinBadge, statusPill);

            const meta = document.createElement('div');
            meta.className = 'builder-req-meta';
            meta.textContent = `Pedido #${req.id} · Conta ID: ${req.accountId ?? '—'} · Sessão #${req.playerId ?? '—'} · Personagem: ${req.characterName || 'Sem Personagem'} (#${req.characterId ?? '—'}) · Casa: ${req.houseLabel || 'Sem Casa'}`;

            const reason = document.createElement('div');
            reason.className = 'builder-req-reason';
            reason.textContent = req.reason || 'Solicitou acesso ao Build Mode pelo Painel F4.';

            info.append(title, meta, reason);
            row.appendChild(info);

            const actions = document.createElement('div');
            actions.className = 'builder-req-actions';
            if (req.status !== 'approved') {
                const btnApprove = document.createElement('button');
                btnApprove.type = 'button';
                btnApprove.className = 'btn-primary btn-compact';
                btnApprove.textContent = 'Aprovar Senha';
                btnApprove.addEventListener('click', () => {
                    send('action', { action: 'review-builder-request', requestId: req.id, decision: 'approved' });
                });
                actions.appendChild(btnApprove);
            }
            if (req.status !== 'rejected') {
                const btnReject = document.createElement('button');
                btnReject.type = 'button';
                btnReject.className = 'btn-secondary btn-compact';
                btnReject.textContent = req.status === 'approved' ? 'Revogar' : 'Recusar';
                btnReject.addEventListener('click', () => {
                    send('action', { action: 'review-builder-request', requestId: req.id, decision: 'rejected' });
                });
                actions.appendChild(btnReject);
            }
            row.appendChild(actions);
            builderRequestsList.appendChild(row);
        }
    }

    function renderSpellsModal() {
        if (!spellsModalGrid || !spellsFilterChips) return;
        const catalog = Array.isArray(playerSpellsData?.catalog) && playerSpellsData.catalog.length
            ? playerSpellsData.catalog
            : spellsCatalogCache;
        const learnedSet = new Set((playerSpellsData?.learnedIds || []).map((s) => String(s).toLowerCase()));
        const targetId = Number(playerSpellsData?.targetPlayerId || selSpellsTarget?.value || 0);
        const canEditTarget = capabilities.has('admin.spells.manage') && targetId > 0 && Boolean(playerSpellsData?.characterId);

        if (spellsModalSummary) {
            spellsModalSummary.textContent = playerSpellsData?.targetName
                ? `Alvo: ${playerSpellsData.targetName}${playerSpellsData.isSelf ? ' (Você)' : ''} · ${learnedSet.size} feitiço(s) aprendido(s)`
                : 'Carregando grimório do jogador...';
        }

        const categories = [...new Set(catalog.map((s) => String(s.category || 'Avançada')))];
        const filterDefs = [
            { id: 'all', label: `Todos (${catalog.length})` },
            { id: 'learned', label: `Aprendidos (${catalog.filter((s) => learnedSet.has(s.id.toLowerCase())).length})` },
            { id: 'locked', label: `Bloqueados (${catalog.filter((s) => !learnedSet.has(s.id.toLowerCase())).length})` },
            ...categories.map((cat) => ({ id: `cat:${cat}`, label: cat })),
        ];

        spellsFilterChips.textContent = '';
        for (const f of filterDefs) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = `filter-chip spell-filter-chip${activeSpellFilter === f.id ? ' active' : ''}`;
            chip.textContent = f.label;
            chip.addEventListener('click', () => {
                activeSpellFilter = f.id;
                renderSpellsModal();
            });
            spellsFilterChips.appendChild(chip);
        }

        const q = foldText(inpSpellsSearch?.value || '');
        const visibleSpells = catalog.filter((sp) => {
            const isLearned = learnedSet.has(sp.id.toLowerCase());
            if (activeSpellFilter === 'learned' && !isLearned) return false;
            if (activeSpellFilter === 'locked' && isLearned) return false;
            if (activeSpellFilter.startsWith('cat:') && String(sp.category || 'Avançada') !== activeSpellFilter.slice(4)) {
                return false;
            }
            if (!q) return true;
            const hay = foldText(`${sp.id} ${sp.name} ${sp.category} ${sp.description || ''} ${sp.manaCost || 0}`);
            return hay.includes(q);
        });

        visibleSpells.sort((a, b) => {
            const aOn = learnedSet.has(a.id.toLowerCase()) ? 0 : 1;
            const bOn = learnedSet.has(b.id.toLowerCase()) ? 0 : 1;
            if (aOn !== bOn) return aOn - bOn;
            return a.name.localeCompare(b.name, 'pt-BR');
        });

        if (spellsModalCount) {
            spellsModalCount.textContent = `${visibleSpells.length} de ${catalog.length} feitiço(s) exibido(s)`;
        }

        spellsModalGrid.textContent = '';
        if (!visibleSpells.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum feitiço encontrado para este filtro.';
            spellsModalGrid.appendChild(empty);
            return;
        }

        for (const sp of visibleSpells) {
            const isLearned = learnedSet.has(sp.id.toLowerCase());
            const card = document.createElement('article');
            card.className = `spell-admin-card${isLearned ? ' is-learned' : ''}`;
            card.setAttribute('role', 'listitem');

            const head = document.createElement('div');
            head.className = 'spell-admin-head';

            const iconBox = document.createElement('div');
            iconBox.className = 'spell-admin-icon-box';
            const fallbackGlyph = document.createElement('span');
            fallbackGlyph.className = 'spell-admin-glyph hidden';
            fallbackGlyph.textContent = sp.name.slice(0, 2).toUpperCase();
            const img = document.createElement('img');
            img.className = 'spell-admin-icon';
            img.src = sp.icon || '';
            img.alt = sp.name;
            img.addEventListener('error', () => {
                img.classList.add('hidden');
                fallbackGlyph.classList.remove('hidden');
            });
            if (!sp.icon) {
                img.classList.add('hidden');
                fallbackGlyph.classList.remove('hidden');
            }
            iconBox.append(img, fallbackGlyph);

            const titleCol = document.createElement('div');
            titleCol.className = 'spell-admin-titles';
            const nameEl = document.createElement('h3');
            nameEl.className = 'spell-admin-name';
            nameEl.textContent = sp.name;

            const metaLine = document.createElement('div');
            metaLine.className = 'spell-admin-meta';
            const catSpan = document.createElement('span');
            catSpan.textContent = sp.category || 'Arcana';
            const statusPill = document.createElement('span');
            statusPill.className = `state-pill${isLearned ? ' active' : ''}`;
            statusPill.textContent = isLearned ? 'Aprendido' : 'Bloqueado';
            metaLine.append(catSpan, statusPill);

            titleCol.append(nameEl, metaLine);
            head.append(iconBox, titleCol);

            const descEl = document.createElement('p');
            descEl.className = 'spell-admin-desc';
            descEl.textContent = sp.description || 'Feitiço disponível no mundo bruxo.';

            const footer = document.createElement('div');
            footer.className = 'spell-admin-footer';

            const statsSpan = document.createElement('span');
            statsSpan.className = 'spell-admin-stats';
            statsSpan.textContent = `${Number(sp.manaCost) || 0} Mana · ${Number(sp.cooldownSeconds) || 0}s CD`;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = isLearned ? 'btn-warning btn-compact spell-admin-btn' : 'btn-primary btn-compact spell-admin-btn';
            btn.textContent = isLearned ? 'Remover Acesso' : 'Ensinar Feitiço';
            btn.disabled = !canEditTarget;
            btn.addEventListener('click', () => {
                send('action', {
                    action: 'manage-player-spell',
                    targetId,
                    spellId: sp.id,
                    mode: isLearned ? 'revoke' : 'grant',
                });
            });

            footer.append(statsSpan, btn);
            card.append(head, descEl, footer);
            spellsModalGrid.appendChild(card);
        }
    }

    function closePanel(notifyClient = true) {
        if (spellsModalOpen) closeSpellsModal();
        if (builderGateOpen) closeBuilderGateModal();
        if (!isOpen) return;
        isOpen = false;
        overlay.classList.add('hidden');
        if (notifyClient) send('close');
    }

    for (const btn of tabButtons) {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    }

    document.getElementById('btn-admin-close').addEventListener('click', () => closePanel(true));

    btnToggleGod.addEventListener('click', () => {
        send('action', { action: 'toggle-god', enabled: !states.godMode });
    });

    btnToggleNoclip.addEventListener('click', () => {
        send('action', {
            action: 'toggle-noclip',
            enabled: !states.noclip,
            speed: Number(inpNoclipSpeed.value) || 4500,
            hideFromPlayers: chkNoclipHide.checked,
        });
    });

    btnToggleWall.addEventListener('click', () => {
        send('action', {
            action: 'toggle-wall',
            enabled: !states.wallLines,
            maxRangeCm: (Number(inpWallRange.value) || 250) * 100,
            fovDeg: Number(inpWallFov.value) || 90,
            showLabels: chkWallLabels.checked,
        });
    });

    inpNoclipSpeed.addEventListener('input', () => {
        lblNoclipSpeed.textContent = inpNoclipSpeed.value;
    });

    const syncWallVisuals = () => {
        lblWallRange.textContent = inpWallRange.value;
        lblWallFov.textContent = inpWallFov.value;
        if (states.wallLines) {
            send('action', {
                action: 'update-wall-settings',
                maxRangeCm: (Number(inpWallRange.value) || 250) * 100,
                fovDeg: Number(inpWallFov.value) || 90,
                showLabels: chkWallLabels.checked,
            });
        }
    };
    inpWallRange.addEventListener('input', syncWallVisuals);
    inpWallFov.addEventListener('input', syncWallVisuals);
    chkWallLabels.addEventListener('change', syncWallVisuals);

    let directorUpdateTimer = null;
    const flushDirectorUpdate = () => {
        if (directorUpdateTimer) {
            clearTimeout(directorUpdateTimer);
            directorUpdateTimer = null;
        }
        send('action', { action: 'update-director', settings: directorSettings });
    };
    const pushDirectorUpdate = (clearPreset = false, immediate = false) => {
        if (clearPreset) directorSettings.presetId = null;
        directorSettings = readDirectorSettingsFromInputs();
        renderDirector();
        if (immediate) {
            flushDirectorUpdate();
            return;
        }
        if (directorUpdateTimer) clearTimeout(directorUpdateTimer);
        directorUpdateTimer = setTimeout(flushDirectorUpdate, 80);
    };

    if (btnToggleDirector) {
        btnToggleDirector.addEventListener('click', () => {
            directorSettings = readDirectorSettingsFromInputs();
            send('action', {
                action: 'toggle-director',
                enabled: !states.directorCam,
                settings: directorSettings,
            });
        });
    }
    if (inpDirectorFov) {
        inpDirectorFov.addEventListener('input', () => pushDirectorUpdate(true, false));
        inpDirectorFov.addEventListener('change', () => pushDirectorUpdate(true, true));
    }
    if (inpDirectorSpeed) {
        inpDirectorSpeed.addEventListener('input', () => pushDirectorUpdate(true, false));
        inpDirectorSpeed.addEventListener('change', () => pushDirectorUpdate(true, true));
    }
    if (inpDirectorSmoothing) {
        inpDirectorSmoothing.addEventListener('input', () => pushDirectorUpdate(true, false));
        inpDirectorSmoothing.addEventListener('change', () => pushDirectorUpdate(true, true));
    }
    if (chkDirectorHideHud) chkDirectorHideHud.addEventListener('change', () => pushDirectorUpdate(false, true));
    if (chkDirectorInvisible) chkDirectorInvisible.addEventListener('change', () => pushDirectorUpdate(false, true));
    if (chkDirectorLockTarget) chkDirectorLockTarget.addEventListener('change', () => pushDirectorUpdate(false, true));
    if (selDirectorTarget) selDirectorTarget.addEventListener('change', () => pushDirectorUpdate(false, true));
    for (const btn of directorPresetBtns) {
        btn.addEventListener('click', () => {
            const preset = DIRECTOR_PRESETS[btn.dataset.directorPreset];
            if (!preset) return;
            directorSettings = {
                ...readDirectorSettingsFromInputs(),
                fov: preset.fov,
                speed: preset.speed,
                smoothing: preset.smoothing,
                presetId: preset.id,
            };
            renderDirector();
            send('action', { action: 'update-director', settings: directorSettings });
            showFeedback(`Preset cinematográfico "${preset.label}" aplicado (FOV ${preset.fov}°).`);
        });
    }

    inpPlayerSearch.addEventListener('input', renderPlayers);
    if (btnReviveAll) {
        btnReviveAll.addEventListener('click', () => {
            send('action', { action: 'revive-all' });
        });
    }
    document.getElementById('btn-refresh-players').addEventListener('click', () => {
        send('action', { action: 'refresh-players' });
        send('action', { action: 'school-list', query: inpSchoolSearch ? inpSchoolSearch.value.trim() : '' });
    });
    if (btnSchoolSearch) {
        btnSchoolSearch.addEventListener('click', () => {
            send('action', { action: 'school-list', query: inpSchoolSearch ? inpSchoolSearch.value.trim() : '' });
        });
    }
    if (inpSchoolSearch) {
        inpSchoolSearch.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                send('action', { action: 'school-list', query: inpSchoolSearch.value.trim() });
            }
        });
    }
    document.getElementById('btn-refresh-coords').addEventListener('click', () => {
        send('action', { action: 'refresh-coords' });
    });
    if (btnCopyAllCoords) {
        btnCopyAllCoords.addEventListener('click', () => {
            const payloadText = formatAllCoordsCopyText(coordsData, waypointData);
            if (!payloadText) {
                showFeedback('Nenhuma coordenada disponível para copiar.', true);
                return;
            }
            const ok = copyTextSafe(payloadText);
            btnCopyAllCoords.textContent = ok ? 'Copiado!' : 'Selecionado';
            showFeedback('Todas as coordenadas disponíveis foram copiadas para a área de transferência.');
            setTimeout(() => { btnCopyAllCoords.textContent = 'Copiar Todas'; }, 1400);
        });
    }
    if (inpTpPaste) {
        inpTpPaste.addEventListener('input', () => tryApplyQuickPaste(inpTpPaste.value));
    }
    if (btnTpCoords) {
        btnTpCoords.addEventListener('click', () => {
            const rawPaste = String(inpTpPaste?.value || '').trim();
            const hasManual = inpTpX?.value !== '' && inpTpY?.value !== '' && inpTpZ?.value !== '';
            const coords = hasManual
                ? { x: Number(inpTpX.value), y: Number(inpTpY.value), z: Number(inpTpZ.value) }
                : rawPaste;
            send('action', {
                action: 'teleport-coords',
                coords,
                inMeters: Boolean(chkTpMeters?.checked),
                targetId: selTpCoordsTarget?.value ? Number(selTpCoordsTarget.value) : null,
            });
        });
    }
    if (btnTpWaypoint) {
        btnTpWaypoint.addEventListener('click', () => {
            send('action', { action: 'teleport-waypoint' });
        });
    }
    if (btnTpReturnHogwarts) {
        btnTpReturnHogwarts.addEventListener('click', () => {
            triggerPresetTeleport('hogwarts-courtyard');
        });
    }
    if (btnTestWandCeremony) {
        btnTestWandCeremony.addEventListener('click', () => {
            send('action', {
                action: 'test-ollivanders-wand',
                targetId: selTestWandTarget?.value ? Number(selTestWandTarget.value) : null,
                skipMinigame: Boolean(chkTestWandSkip?.checked),
            });
        });
    }
    if (btnToggleNativeMenu) {
        btnToggleNativeMenu.addEventListener('click', () => {
            send('nativeSettings');
        });
    }
    if (btnOpenPolyzone) {
        btnOpenPolyzone.addEventListener('click', () => {
            send('action', { action: 'open-polyzone' });
        });
    }
    if (btnOpenBuilder) {
        btnOpenBuilder.addEventListener('click', () => {
            openBuilderGateModal();
        });
    }
    if (btnOpenQuestsEditor) {
        btnOpenQuestsEditor.addEventListener('click', () => {
            send('action', { action: 'open-quests-editor' });
        });
    }
    if (btnCloseBuilderGate) {
        btnCloseBuilderGate.addEventListener('click', () => closeBuilderGateModal());
    }
    if (builderGateBackdrop) {
        builderGateBackdrop.addEventListener('click', (e) => {
            if (e.target === builderGateBackdrop) closeBuilderGateModal();
        });
    }
    if (btnBuilderUnlock) {
        btnBuilderUnlock.addEventListener('click', () => {
            send('action', { action: 'unlock-builder', pin: String(inpBuilderPin?.value || '').trim() });
        });
    }
    if (inpBuilderPin) {
        inpBuilderPin.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                send('action', { action: 'unlock-builder', pin: String(inpBuilderPin.value || '').trim() });
            }
        });
    }
    if (btnBuilderRequest) {
        btnBuilderRequest.addEventListener('click', () => {
            send('action', {
                action: 'request-builder-access',
                requestedPin: String(inpBuilderReqPin?.value || '').trim(),
                reason: String(inpBuilderReqReason?.value || '').trim(),
            });
        });
    }
    if (btnRefreshBuilderRequests) {
        btnRefreshBuilderRequests.addEventListener('click', () => {
            send('action', { action: 'refresh-builder-requests' });
        });
    }
    if (btnOpenSpellsModal) {
        btnOpenSpellsModal.addEventListener('click', () => openSpellsModal(null));
    }
    if (btnCloseSpellsModal) {
        btnCloseSpellsModal.addEventListener('click', () => closeSpellsModal());
    }
    if (spellsModalBackdrop) {
        spellsModalBackdrop.addEventListener('click', (e) => {
            if (e.target === spellsModalBackdrop) closeSpellsModal();
        });
    }
    if (selSpellsTarget) {
        selSpellsTarget.addEventListener('change', () => {
            const id = Number(selSpellsTarget.value);
            if (id > 0) send('action', { action: 'get-player-spells', targetId: id });
        });
    }
    if (btnRefreshPlayerSpells) {
        btnRefreshPlayerSpells.addEventListener('click', () => {
            const id = Number(selSpellsTarget?.value || 0);
            if (id > 0) send('action', { action: 'get-player-spells', targetId: id });
        });
    }
    if (inpSpellsSearch) {
        inpSpellsSearch.addEventListener('input', renderSpellsModal);
    }
    if (inpTpSearch) {
        inpTpSearch.addEventListener('input', renderTeleports);
    }
    if (selTpPresetTarget) {
        selTpPresetTarget.addEventListener('change', renderTeleports);
    }
    document.getElementById('btn-inspect-load').addEventListener('click', () => {
        const id = Number(selInspectPlayer.value);
        if (id > 0) send('action', { action: 'inspect-inventory', targetId: id });
    });
    inpInspectFilter.addEventListener('input', renderInspect);

    if (inpGringottsSearch) {
        inpGringottsSearch.addEventListener('input', renderGringotts);
    }
    if (selGringottsCharacter) {
        selGringottsCharacter.addEventListener('change', () => {
            const cid = Number(selGringottsCharacter.value);
            if (!cid) return;
            selectedGringottsCharId = cid;
            gringottsDetail = gringottsCharacters.find((c) => Number(c.characterId) === cid) || null;
            renderGringottsDetail();
            renderGringotts();
            send('action', { action: 'gringotts-inspect', characterId: cid });
        });
    }
    if (btnGringottsConsult) {
        btnGringottsConsult.addEventListener('click', () => {
            const cid = Number(selGringottsCharacter?.value || selectedGringottsCharId);
            if (!cid) {
                showFeedback('Selecione um personagem criado primeiro.', true);
                return;
            }
            send('action', { action: 'gringotts-inspect', characterId: cid });
        });
    }
    if (btnGringottsRefresh) {
        btnGringottsRefresh.addEventListener('click', () => {
            send('action', { action: 'gringotts-list' });
        });
    }
    for (const chip of document.querySelectorAll('.gringotts-chip')) {
        chip.addEventListener('click', () => {
            if (inpGringottsAmount) inpGringottsAmount.value = String(chip.dataset.grgAmt || '50');
        });
    }
    if (btnGringottsGive) {
        btnGringottsGive.addEventListener('click', () => {
            const cid = Number(selGringottsCharacter?.value || selectedGringottsCharId);
            const amount = Math.trunc(Number(inpGringottsAmount?.value || 0));
            if (!cid) return showFeedback('Selecione um personagem na lista.', true);
            if (!Number.isFinite(amount) || amount <= 0) return showFeedback('Informe uma quantidade positiva de Galeões.', true);
            send('action', {
                action: 'gringotts-give',
                characterId: cid,
                amount,
                reason: String(inpGringottsReason?.value || '').trim(),
            });
        });
    }
    if (btnGringottsTake) {
        btnGringottsTake.addEventListener('click', () => {
            const cid = Number(selGringottsCharacter?.value || selectedGringottsCharId);
            const amount = Math.trunc(Number(inpGringottsAmount?.value || 0));
            if (!cid) return showFeedback('Selecione um personagem na lista.', true);
            if (!Number.isFinite(amount) || amount <= 0) return showFeedback('Informe uma quantidade positiva de Galeões.', true);
            send('action', {
                action: 'gringotts-take',
                characterId: cid,
                amount,
                reason: String(inpGringottsReason?.value || '').trim(),
            });
        });
    }

    window.addEventListener('viccs:admin:gringottsList', (e) => {
        if (Array.isArray(e.detail?.characters)) {
            gringottsCharacters = e.detail.characters;
            renderGringotts();
        }
    });
    window.addEventListener('viccs:admin:gringottsDetail', (e) => {
        if (e.detail?.detail) {
            gringottsDetail = e.detail.detail;
            selectedGringottsCharId = Number(gringottsDetail.characterId);
            const idx = gringottsCharacters.findIndex((c) => Number(c.characterId) === selectedGringottsCharId);
            if (idx >= 0) gringottsCharacters[idx] = { ...gringottsCharacters[idx], ...gringottsDetail };
            renderGringotts();
        }
    });

    document.getElementById('btn-blips-refresh')?.addEventListener('click', () => {
        send('action', { action: 'blips-list' });
    });
    document.getElementById('btn-blip-new')?.addEventListener('click', () => {
        resetBlipForm();
    });
    document.getElementById('btn-blip-use-pos')?.addEventListener('click', () => {
        const pos = coordsData?.position;
        if (!pos) return showFeedback('Posição atual indisponível no momento.', true);
        if (inpBlipX) inpBlipX.value = String(Math.round(Number(pos.x) * 100) / 100);
        if (inpBlipY) inpBlipY.value = String(Math.round(Number(pos.y) * 100) / 100);
        if (inpBlipZ) inpBlipZ.value = String(Math.round(Number(pos.z) * 100) / 100);
        if (selBlipArea && coordsData?.areaId) {
            const area = String(coordsData.areaId);
            if (selBlipArea.options && ![...selBlipArea.options].some((o) => o.value === area)) {
                const extra = document.createElement('option');
                extra.value = area;
                extra.textContent = area;
                selBlipArea.appendChild(extra);
            }
            selBlipArea.value = area;
        }
        showFeedback('Coordenadas da sua posição atual preenchidas no editor.');
    });
    document.getElementById('btn-blip-use-aim')?.addEventListener('click', () => {
        const aim = coordsData?.raycast?.hit ? coordsData.raycast : coordsData?.raycast?.position;
        const pos = aim?.position || aim;
        if (!pos || !Number.isFinite(Number(pos.x))) {
            return showFeedback('Mire em alguma superfície dentro de 150m e tente novamente.', true);
        }
        if (inpBlipX) inpBlipX.value = String(Math.round(Number(pos.x) * 100) / 100);
        if (inpBlipY) inpBlipY.value = String(Math.round(Number(pos.y) * 100) / 100);
        if (inpBlipZ) inpBlipZ.value = String(Math.round(Number(pos.z) * 100) / 100);
        if (selBlipArea && coordsData?.areaId) selBlipArea.value = String(coordsData.areaId);
        showFeedback('Coordenadas do ponto da mira preenchidas no editor.');
    });
    document.querySelectorAll('.blips-swatch').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (inpBlipColor && btn.dataset.color) inpBlipColor.value = btn.dataset.color;
        });
    });
    inpBlipsSearch?.addEventListener('input', () => renderBlips());
    selBlipIcon?.addEventListener('change', () => {
        const meta = getBlipIconMeta(selBlipIcon.value);
        if (meta?.color && inpBlipColor && !String(inpBlipId?.value || '').trim()) {
            inpBlipColor.value = meta.color;
        }
    });
    document.getElementById('btn-blip-save')?.addEventListener('click', () => {
        const chosenIcon = String(selBlipIcon?.value || 'quest').trim();
        const meta = getBlipIconMeta(chosenIcon);
        const blip = {
            id: String(inpBlipId?.value || '').trim() || undefined,
            label: String(inpBlipLabel?.value || '').trim(),
            description: String(inpBlipDesc?.value || '').trim(),
            areaId: String(selBlipArea?.value || 'Overland').trim(),
            audience: String(selBlipAudience?.value || 'all').trim(),
            x: Number(inpBlipX?.value),
            y: Number(inpBlipY?.value),
            z: Number(inpBlipZ?.value) || 0,
            icon: chosenIcon,
            category: meta?.category || undefined,
            color: String(inpBlipColor?.value || meta?.color || '#f5c451').trim(),
            radiusCm: Math.max(0, Math.round((Number(inpBlipRadius?.value) || 0) * 100)),
            enabled: Boolean(chkBlipEnabled?.checked),
        };
        send('action', { action: 'blips-save', blip });
    });

    function renderSchoolDirectory() {
        const canSchool = capabilities.has('admin.school.manage');
        if (cardSchoolAdmin) cardSchoolAdmin.classList.toggle('hidden', !canSchool);
        if (!schoolListEl || !canSchool) return;

        schoolListEl.textContent = '';
        if (schoolCount) schoolCount.textContent = `${schoolEntries.length} personagem(ns)`;

        if (!schoolEntries.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-box';
            empty.textContent = 'Nenhum personagem encontrado. Busque por nome ou aguarde jogadores online.';
            schoolListEl.appendChild(empty);
            return;
        }

        for (const entry of schoolEntries) {
            const row = document.createElement('div');
            row.className = 'school-row';
            row.setAttribute('role', 'listitem');

            const main = document.createElement('div');
            main.className = 'school-row-main';

            const head = document.createElement('div');
            head.className = 'player-name-row';
            const nameEl = document.createElement('div');
            nameEl.className = 'player-name';
            nameEl.textContent = `${entry.name} (Char #${entry.characterId})`;
            const statusPill = document.createElement('span');
            statusPill.className = `state-pill${entry.online ? ' active' : ''}`;
            statusPill.textContent = entry.online ? `Online #${entry.playerId}` : 'Offline';
            head.append(nameEl, statusPill);

            if (entry.isTeacher) {
                const tPill = document.createElement('span');
                tPill.className = 'state-pill active';
                tPill.textContent = 'Professor(a)';
                head.appendChild(tPill);
            }

            const meta = document.createElement('div');
            meta.className = 'player-meta';
            meta.textContent = [
                entry.houseLabel || 'Sem Casa',
                `${entry.academicYear || 1}º Ano`,
                entry.profession?.label ? `Profissão: ${entry.profession.label}` : 'Sem profissão',
                entry.isTeacher && entry.teacherSubjects?.length ? `Matérias: ${entry.teacherSubjects.join(', ')}` : null,
            ].filter(Boolean).join(' · ');

            main.append(head, meta);

            const controls = document.createElement('div');
            controls.className = 'school-row-controls';

            const subjInp = document.createElement('input');
            subjInp.type = 'text';
            subjInp.className = 'arcane-input school-subj-input';
            subjInp.placeholder = 'Matérias (opcional, vírgula)';
            subjInp.value = Array.isArray(entry.teacherSubjects) ? entry.teacherSubjects.join(', ') : '';

            const btnTeacher = document.createElement('button');
            btnTeacher.type = 'button';
            btnTeacher.className = `${entry.isTeacher ? 'btn-warning' : 'btn-primary'} btn-compact`;
            btnTeacher.textContent = entry.isTeacher ? 'Remover Professor' : 'Tornar Professor';
            btnTeacher.addEventListener('click', () => {
                send('action', {
                    action: 'school-set-teacher',
                    characterId: entry.characterId,
                    displayName: entry.name,
                    active: !entry.isTeacher,
                    subjects: subjInp.value,
                    query: inpSchoolSearch ? inpSchoolSearch.value.trim() : '',
                });
            });

            const selProf = document.createElement('select');
            selProf.className = 'arcane-select school-prof-select';
            selProf.setAttribute('aria-label', `Profissão de ${entry.name}`);
            const optNone = document.createElement('option');
            optNone.value = '';
            optNone.textContent = 'Sem profissão';
            selProf.appendChild(optNone);
            for (const p of schoolCatalog) {
                const o = document.createElement('option');
                o.value = p.id;
                o.textContent = p.label;
                if (entry.profession?.id === p.id) o.selected = true;
                selProf.appendChild(o);
            }

            const btnProf = document.createElement('button');
            btnProf.type = 'button';
            btnProf.className = 'btn-secondary btn-compact';
            btnProf.textContent = 'Salvar Profissão';
            btnProf.addEventListener('click', () => {
                send('action', {
                    action: 'school-set-profession',
                    characterId: entry.characterId,
                    professionId: selProf.value,
                    query: inpSchoolSearch ? inpSchoolSearch.value.trim() : '',
                });
            });

            controls.append(subjInp, btnTeacher, selProf, btnProf);
            row.append(main, controls);
            schoolListEl.appendChild(row);
        }
    }

    window.addEventListener('viccs:admin:schoolData', (e) => {
        if (Array.isArray(e.detail?.catalog)) schoolCatalog = e.detail.catalog;
        if (Array.isArray(e.detail?.entries)) schoolEntries = e.detail.entries;
        renderSchoolDirectory();
    });

    window.addEventListener('viccs:admin:blips', (e) => {
        if (Array.isArray(e.detail?.icons)) mapBlipIcons = e.detail.icons;
        if (Array.isArray(e.detail?.blips)) mapBlips = e.detail.blips;
        populateBlipIconSelect();
        renderBlips();
    });

    window.addEventListener('viccs:admin:open', (e) => openPanel(e.detail));
    window.addEventListener('viccs:admin:close', () => closePanel(false));
    window.addEventListener('viccs:admin:theme', (e) => applyHouse(e.detail?.house));
    window.addEventListener('viccs:admin:players', (e) => {
        players = Array.isArray(e.detail?.players) ? e.detail.players : [];
        if (e.detail && 'maxPlayers' in e.detail) {
            const mp = Number(e.detail.maxPlayers);
            maxPlayers = Number.isFinite(mp) && mp > 0 ? Math.floor(mp) : null;
        }
        renderPlayers();
    });
    window.addEventListener('viccs:admin:coords', (e) => {
        if (e.detail?.coords) coordsData = e.detail.coords;
        if (e.detail && 'waypoint' in e.detail) waypointData = e.detail.waypoint;
        if (e.detail?.coords || (e.detail && 'waypoint' in e.detail)) renderCoords();
    });
    window.addEventListener('viccs:admin:waypoint', (e) => {
        if (e.detail && 'waypoint' in e.detail) {
            waypointData = e.detail.waypoint;
            renderWaypoint();
        }
    });
    window.addEventListener('viccs:admin:inspect', (e) => {
        if (e.detail?.inspection) {
            inspectionData = e.detail.inspection;
            renderInspect();
        }
    });
    window.addEventListener('viccs:admin:builderRequests', (e) => {
        builderRequests = Array.isArray(e.detail?.requests) ? e.detail.requests : [];
        renderBuilderRequests();
    });
    window.addEventListener('viccs:admin:myBuilderRequest', (e) => {
        myBuilderRequest = e.detail?.request || null;
        renderMyBuilderRequest();
    });
    window.addEventListener('viccs:admin:playerSpells', (e) => {
        if (e.detail?.playerSpells) {
            playerSpellsData = e.detail.playerSpells;
            if (Array.isArray(playerSpellsData.catalog) && playerSpellsData.catalog.length) {
                spellsCatalogCache = playerSpellsData.catalog;
            }
            if (selSpellsTarget && playerSpellsData.targetPlayerId) {
                selSpellsTarget.value = String(playerSpellsData.targetPlayerId);
            }
            renderSpellsModal();
        }
    });
    window.addEventListener('viccs:admin:directorStatus', (e) => {
        if (e.detail && typeof e.detail === 'object') {
            directorRuntime = { ...directorRuntime, ...e.detail };
            renderDirector();
        }
    });
    window.addEventListener('viccs:admin:feedback', (e) => {
        const d = e.detail || {};
        if (!d.pending && isTraveling) {
            isTraveling = false;
            renderTeleports();
        }
        if (d.director && typeof d.director === 'object') {
            directorSettings = { ...directorSettings, ...d.director };
        }
        if (d.states) {
            states = { ...states, ...d.states };
            renderStates();
        }
        if (d.message) showFeedback(d.message, d.ok === false);
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'F10' && isOpen) {
            e.preventDefault();
            send('nativeSettings');
            return;
        }
        if (e.key === 'Escape' && isOpen) {
            e.preventDefault();
            if (builderGateOpen) {
                closeBuilderGateModal();
            } else if (spellsModalOpen) {
                closeSpellsModal();
            } else {
                closePanel(true);
            }
        }
    });

    send('ready');
})();

