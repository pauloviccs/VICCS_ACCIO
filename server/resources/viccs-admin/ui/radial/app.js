// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Menu Radial Administrativo CEF (App)
// Arquivo: ui/radial/app.js
// Bridge ArcaneMP: callEvent() / window CustomEvent('viccs:admin:radial:*')
// ═══════════════════════════════════════════════════════════════

(function () {
    'use strict';

    const FAV_STORAGE_KEY = 'accio_admin_radial_favs_v1';
    const MAX_RING_FAVS = 8;
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const CX = 280;
    const CY = 280;
    const OUTER_R = 248;
    const INNER_R = 106;
    const ARC_R = 254;
    const NODE_R_PCT = 32.6;
    const DEADZONE_RATIO = 0.21;

    const ICON_BASE = '../assets/hl/';

    const ACTIONS_DEF = [
        {
            id: 'noclip',
            label: 'NoClip',
            shortLabel: 'NoClip',
            mode: 'direct',
            modeLabel: 'Toggle Direto',
            desc: 'Ativa ou desativa voo livre atravessando estruturas.',
            icon: 'UI_T_Item_BroomHouse.png',
            glyph: false,
            cap: 'admin.noclip',
            keywords: 'voar voo noclip atravessar vassoura camera livre',
        },
        {
            id: 'teleport-me',
            label: 'Teleportar alguém',
            shortLabel: 'Trazer Jogador',
            mode: 'player',
            modeLabel: 'Escolher Alvo',
            desc: 'Traz um jogador online diretamente até sua posição.',
            icon: 'UI_T_accio.png',
            glyph: true,
            cap: 'admin.teleport.me',
            keywords: 'teleportar alguem trazer puxar tp me accio jogador',
        },
        {
            id: 'teleport-to',
            label: 'Teleportar para alguém',
            shortLabel: 'Ir até Jogador',
            mode: 'player',
            modeLabel: 'Escolher Alvo',
            desc: 'Leva você até a localização atual de um jogador.',
            icon: 'UI_T_Portkey.png',
            glyph: false,
            cap: 'admin.teleport.to',
            keywords: 'teleportar para alguem ir ate tp to chave portal jogador',
        },
        {
            id: 'teleport-preset',
            label: 'Teleports rápidos',
            shortLabel: 'Teleports Rápidos',
            mode: 'teleport',
            modeLabel: 'Catálogo',
            desc: 'Viagem rápida para Beco Diagonal e destinos oficiais.',
            icon: 'UI_T_FastTravel_Large.png',
            glyph: true,
            cap: 'admin.teleport.maps',
            keywords: 'teleports rapidos viagem mapa beco diagonal hogwarts hogsmeade azkaban flu',
        },
        {
            id: 'gringotts-give',
            label: 'Dar Galeões',
            shortLabel: 'Dar Galeões',
            mode: 'galleons',
            modeLabel: 'Economia',
            desc: 'Credita Galeões diretamente no cofre de um jogador.',
            icon: 'UI_T_Galleons.png',
            glyph: false,
            cap: 'admin.gringotts.manage',
            keywords: 'dar galeoes dinheiro ouro economia gringotes gringotts moeda cofre',
        },
        {
            id: 'give-item',
            label: 'Dar itens',
            shortLabel: 'Dar Itens',
            mode: 'item',
            modeLabel: 'Inventário',
            desc: 'Entrega itens do catálogo (qtd 1-99) com motivo obrigatório.',
            icon: 'UI_T_FG_Inventory.png',
            glyph: false,
            cap: 'admin.items.give',
            keywords: 'dar itens item inventario pocao entrega bau',
        },
        {
            id: 'revive-player',
            label: 'Reviver alguém',
            shortLabel: 'Reviver',
            mode: 'player',
            modeLabel: 'Escolher Alvo',
            desc: 'Revive e recupera um jogador caído ou online.',
            icon: 'UI_T_PhoenixFeather.png',
            glyph: false,
            cap: 'admin.revive',
            keywords: 'reviver alguem ressuscitar fenix levantar caido',
        },
        {
            id: 'heal-self',
            label: 'Curar a si',
            shortLabel: 'Curar a Si',
            mode: 'direct',
            modeLabel: 'Ação Direta',
            desc: 'Restaura imediatamente sua vida e vitais completos.',
            icon: 'UI_T_WoundCleaning.png',
            glyph: false,
            cap: 'admin.heal',
            keywords: 'curar si proprio vida pocao heal self mim',
        },
        {
            id: 'heal-player',
            label: 'Curar alguém',
            shortLabel: 'Curar Alguém',
            mode: 'player',
            modeLabel: 'Escolher Alvo',
            desc: 'Restaura a vida e vitais de um jogador selecionado.',
            icon: 'UI_T_HealthMeterIcon.png',
            glyph: false,
            cap: 'admin.heal',
            keywords: 'curar alguem vida jogador heal player saude',
        },
        {
            id: 'heal-all',
            label: 'Curar todos',
            shortLabel: 'Curar Todos',
            mode: 'confirm-heal-all',
            modeLabel: 'Confirmação',
            desc: 'Restaura todos os jogadores online em 1 confirmação.',
            icon: 'UI_T_FelixFelicis.png',
            glyph: false,
            cap: 'admin.heal.all',
            keywords: 'curar todos servidor massa grupo heal all geral',
        },
        {
            id: 'open-builder',
            label: 'Build Mode',
            shortLabel: 'Build Mode',
            mode: 'direct',
            modeLabel: 'Ferramenta',
            desc: 'Abre o modo construtor para posicionar objetos e cenários.',
            icon: 'UI_T_Conjuration.png',
            glyph: true,
            cap: 'admin.panel',
            keywords: 'build mode construtor construcao objetos conjuracao decorar',
        },
        {
            id: 'open-quests-editor',
            label: 'Quest Editor',
            shortLabel: 'Quest Editor',
            mode: 'direct',
            modeLabel: 'Ferramenta',
            desc: 'Abre o painel de gestão e edição de missões.',
            icon: 'UI_T_FG_QuestLog.png',
            glyph: false,
            cap: 'admin.quests.manage',
            keywords: 'quest editor missoes quests historia narrativa',
        },
        {
            id: 'open-polyzone',
            label: 'PolyZone Studio',
            shortLabel: 'PolyZone',
            mode: 'direct',
            modeLabel: 'Super Admin',
            desc: 'Abre o estúdio de zonas e perímetros (Super Admin).',
            icon: 'UI_T_FG_Map.png',
            glyph: false,
            cap: 'admin.zones.manage',
            requireSuperAdmin: true,
            keywords: 'polyzone studio zonas area perimetro mapa super admin',
        },
    ];

    const DEFAULT_FAVS = [
        'noclip',
        'teleport-me',
        'teleport-to',
        'teleport-preset',
        'gringotts-give',
        'give-item',
        'revive-player',
        'heal-player',
    ];

    // ── ELEMENTOS DOM ──
    const overlay = document.getElementById('radial-overlay');
    const stage = document.getElementById('radial-stage');
    const roleBadge = document.getElementById('radial-role-badge');
    const statePillsEl = document.getElementById('radial-state-pills');
    const searchInput = document.getElementById('radial-search-input');
    const btnSearchClear = document.getElementById('btn-search-clear');
    const btnToggleAll = document.getElementById('btn-toggle-all');
    const lblToggleAll = document.getElementById('lbl-toggle-all');

    const catalogDrawer = document.getElementById('radial-catalog-drawer');
    const catalogTitle = document.getElementById('catalog-drawer-title');
    const catalogFavCounter = document.getElementById('catalog-fav-counter');
    const catalogList = document.getElementById('catalog-drawer-list');
    const btnCloseCatalog = document.getElementById('btn-close-catalog');

    const wheel = document.getElementById('radial-wheel');
    const ticksLayer = document.getElementById('radial-ticks-layer');
    const sectorsLayer = document.getElementById('radial-sectors-layer');
    const nodesLayer = document.getElementById('radial-nodes-layer');
    const emptyRing = document.getElementById('radial-empty-ring');

    const centerIdle = document.getElementById('radial-center-idle');
    const centerCount = document.getElementById('radial-center-count');
    const centerPreview = document.getElementById('radial-center-preview');
    const previewMode = document.getElementById('preview-mode');
    const previewTitle = document.getElementById('preview-title');
    const previewDesc = document.getElementById('preview-desc');
    const crestImg = document.getElementById('radial-crest');

    const subpanel = document.getElementById('radial-subpanel');
    const subpanelIcon = document.getElementById('subpanel-icon');
    const subpanelEyebrow = document.getElementById('subpanel-eyebrow');
    const subpanelTitle = document.getElementById('subpanel-title');
    const subpanelBody = document.getElementById('subpanel-body');
    const btnSubpanelClose = document.getElementById('btn-subpanel-close');

    const feedbackEl = document.getElementById('radial-feedback');
    const keyHintEl = document.getElementById('radial-key-hint');
    const footerFavsEl = document.getElementById('radial-footer-favs');
    const btnRefresh = document.getElementById('btn-radial-refresh');
    const btnOpenF4 = document.getElementById('btn-open-f4');
    const btnClose = document.getElementById('btn-radial-close');

    // ── ESTADO ──
    let isOpen = false;
    let roleKey = 'user';
    let roleLabel = 'Equipe VICCS';
    let isBootstrapped = false;
    let capabilities = new Set();
    let players = [];
    let teleportCatalog = [];
    let itemCatalog = [];
    let states = { god: false, noclip: false, directorCam: false };
    let radialKey = 'F6';
    let selfPlayerId = null;
    let selfCharacterId = null;
    let currentFavStorageKey = FAV_STORAGE_KEY;
    let lastEscAt = 0;

    let favoriteIds = loadFavorites();
    let hoveredIndex = -1;
    let catalogOpen = false;
    let activeSubpanelId = null;
    let feedbackTimer = null;

    // Estado transitório dos sub-painéis
    const spState = {
        playerQuery: '',
        teleportQuery: '',
        teleportPickTarget: false,
        teleportTargetId: null,
        galleonsQuery: '',
        galleonsTargetId: null,
        galleonsAmount: '100',
        galleonsReason: '',
        itemPlayerQuery: '',
        itemTargetId: null,
        itemQuery: '',
        itemSelectedKey: null,
        itemAmount: 1,
        itemReason: '',
    };

    // ── BRIDGE CEF (MESMA CONVENÇÃO DE panel/app.js) ──
    function send(eventName, payload = {}) {
        try {
            if (typeof callEvent === 'function') {
                callEvent(eventName, JSON.stringify(payload));
            }
        } catch (_) {}
    }

    function parseDetail(raw) {
        if (raw && typeof raw === 'object') return raw;
        if (typeof raw === 'string') {
            try {
                return JSON.parse(raw);
            } catch (_) {
                return {};
            }
        }
        return {};
    }

    function foldText(str) {
        return String(str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function normalizeTheme(theme) {
        const slug = String(theme || '').trim().toLowerCase();
        const allowed = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'];
        return allowed.includes(slug) ? slug : 'gryffindor';
    }

    function getFavStorageKey() {
        const cid = Number(selfCharacterId || 0);
        if (Number.isSafeInteger(cid) && cid > 0) return `${FAV_STORAGE_KEY}:char:${cid}`;
        const pid = Number(selfPlayerId || 0);
        if (Number.isSafeInteger(pid) && pid > 0) return `${FAV_STORAGE_KEY}:player:${pid}`;
        return FAV_STORAGE_KEY;
    }

    function loadFavorites() {
        try {
            currentFavStorageKey = getFavStorageKey();
            const raw = window.localStorage.getItem(currentFavStorageKey);
            if (!raw) return [...DEFAULT_FAVS];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [...DEFAULT_FAVS];
            const validIds = new Set(ACTIONS_DEF.map((a) => a.id));
            const unique = [];
            for (const id of parsed) {
                const s = String(id || '');
                if (validIds.has(s) && !unique.includes(s)) unique.push(s);
                if (unique.length >= MAX_RING_FAVS) break;
            }
            return unique.length > 0 ? unique : [...DEFAULT_FAVS];
        } catch (_) {
            return [...DEFAULT_FAVS];
        }
    }

    function saveFavorites() {
        try {
            currentFavStorageKey = getFavStorageKey();
            window.localStorage.setItem(currentFavStorageKey, JSON.stringify(favoriteIds.slice(0, MAX_RING_FAVS)));
        } catch (_) {}
    }

    function hasCap(cap) {
        if (!cap) return true;
        return capabilities.has('*') || capabilities.has(cap);
    }

    function isSuperAdmin() {
        return roleKey === 'super_admin' || isBootstrapped === true;
    }

    function getPermittedActions() {
        return ACTIONS_DEF.filter((def) => {
            if (!hasCap(def.cap)) return false;
            if (def.requireSuperAdmin && !isSuperAdmin()) return false;
            return true;
        });
    }

    function getRingActions() {
        const permitted = getPermittedActions();
        const permittedMap = new Map(permitted.map((a) => [a.id, a]));
        const ring = [];
        for (const id of favoriteIds) {
            const def = permittedMap.get(id);
            if (def && !ring.some((r) => r.id === def.id)) {
                ring.push(def);
                if (ring.length >= MAX_RING_FAVS) break;
            }
        }
        // Completa até 8 setores apenas se o admin tiver menos favoritos válidos salvos
        if (ring.length < Math.min(MAX_RING_FAVS, permitted.length)) {
            for (const def of permitted) {
                if (!ring.some((r) => r.id === def.id)) {
                    ring.push(def);
                    if (ring.length >= MAX_RING_FAVS) break;
                }
            }
        }
        return ring;
    }

    function getActionDef(id) {
        return ACTIONS_DEF.find((a) => a.id === id) || null;
    }

    function isActionActiveState(id) {
        if (id === 'noclip') return Boolean(states.noclip);
        return false;
    }

    function normalizeStates(rawStates) {
        if (!rawStates || typeof rawStates !== 'object') return;
        if ('god' in rawStates || 'godMode' in rawStates) {
            states.god = Boolean(rawStates.god ?? rawStates.godMode);
        }
        if ('noclip' in rawStates) {
            states.noclip = Boolean(rawStates.noclip);
        }
        if ('directorCam' in rawStates || 'director' in rawStates) {
            states.directorCam = Boolean(rawStates.directorCam ?? rawStates.director);
        }
    }

    function getPlayerDisplayName(p) {
        if (!p) return 'Jogador';
        return String(p.characterName || p.nickname || p.name || `Jogador #${p.playerId}`);
    }

    function getPlayerId(p) {
        return Number(p?.playerId ?? p?.id ?? 0);
    }

    function getSelfPlayer() {
        return players.find((p) => Boolean(p?.isSelf)) || null;
    }

    function normalizeTeleportItem(t) {
        if (!t || typeof t !== 'object') return null;
        const id = String(t.id || t.presetId || t.place || t.name || '').trim();
        if (!id) return null;
        const name = String(t.name || t.label || id).trim();
        const subtitle = String(t.subtitle || t.description || t.categoryLabel || '').trim();
        const tags = Array.isArray(t.tags) ? t.tags.join(' ') : '';
        const haystack = foldText(`${id} ${name} ${subtitle} ${tags} ${t.areaId || ''}`);
        const isDiagon = haystack.includes('diagon') || haystack.includes('beco diagonal') || id === 'diagon-alley';
        return {
            id,
            name,
            subtitle,
            categoryLabel: String(t.categoryLabel || t.category || 'Destino'),
            isDiagon,
            haystack,
        };
    }

    function getTeleportList() {
        const mapped = [];
        const seen = new Set();
        for (const raw of teleportCatalog) {
            const item = normalizeTeleportItem(raw);
            if (!item || seen.has(item.id)) continue;
            seen.add(item.id);
            mapped.push(item);
        }
        if (!mapped.some((m) => m.isDiagon)) {
            mapped.unshift({
                id: 'diagon-alley',
                name: 'Beco Diagonal',
                subtitle: 'Destino rápido principal — Londres Bruxa.',
                categoryLabel: 'Destaque',
                isDiagon: true,
                haystack: 'beco diagonal diagon-alley diagon alley londres',
            });
        }
        mapped.sort((a, b) => {
            if (a.isDiagon !== b.isDiagon) return a.isDiagon ? -1 : 1;
            return a.name.localeCompare(b.name, 'pt-BR');
        });
        return mapped;
    }

    function normalizeCatalogItem(it, idx) {
        if (!it) return null;
        if (typeof it === 'string') {
            const s = it.trim();
            if (!s) return null;
            return {
                key: s,
                id: s,
                name: s,
                label: s,
                category: 'Item',
                haystack: foldText(s),
            };
        }
        const name = String(it.name || it.itemName || it.id || '').trim();
        const label = String(it.label || it.displayName || name || `Item ${idx + 1}`).trim();
        const id = String(it.id || it.itemId || name || label).trim();
        if (!id && !name) return null;
        const category = String(it.category || it.categoryLabel || it.type || 'Geral').trim();
        return {
            key: `${id}|${name}`,
            id,
            name: name || id,
            label,
            category,
            haystack: foldText(`${id} ${name} ${label} ${category}`),
        };
    }

    function getItemList() {
        const out = [];
        for (let i = 0; i < itemCatalog.length; i += 1) {
            const norm = normalizeCatalogItem(itemCatalog[i], i);
            if (norm) out.push(norm);
        }
        out.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
        return out;
    }

    function showFeedback(message, isError = false) {
        const text = String(message || '').trim();
        if (!text) return;
        if (feedbackTimer) clearTimeout(feedbackTimer);
        feedbackEl.textContent = text;
        feedbackEl.classList.toggle('is-error', Boolean(isError));
        feedbackEl.classList.remove('hidden');
        feedbackTimer = setTimeout(() => {
            feedbackEl.classList.add('hidden');
        }, 4200);
    }

    // ── DESENHO DO ANEL SVG ──
    function svgEl(tag, attrs = {}) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
            el.setAttribute(k, String(v));
        }
        return el;
    }

    function polarToCartesian(cx, cy, r, angleDeg) {
        const rad = ((angleDeg - 90) * Math.PI) / 180;
        return {
            x: cx + r * Math.cos(rad),
            y: cy + r * Math.sin(rad),
        };
    }

    function buildSectorPath(startDeg, endDeg, innerR, outerR) {
        const p1 = polarToCartesian(CX, CY, outerR, startDeg);
        const p2 = polarToCartesian(CX, CY, outerR, endDeg);
        const p3 = polarToCartesian(CX, CY, innerR, endDeg);
        const p4 = polarToCartesian(CX, CY, innerR, startDeg);
        const largeArc = endDeg - startDeg > 180 ? 1 : 0;
        return [
            `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
            `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
            `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
            `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
            'Z',
        ].join(' ');
    }

    function buildArcPath(startDeg, endDeg, r) {
        const p1 = polarToCartesian(CX, CY, r, startDeg);
        const p2 = polarToCartesian(CX, CY, r, endDeg);
        const largeArc = endDeg - startDeg > 180 ? 1 : 0;
        return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }

    function renderTicksOnce() {
        if (ticksLayer.childNodes.length > 0) return;
        for (let i = 0; i < 64; i += 1) {
            const angle = (i * 360) / 64;
            const isMajor = i % 8 === 0;
            const r1 = isMajor ? 250 : 254;
            const r2 = isMajor ? 261 : 259;
            const p1 = polarToCartesian(CX, CY, r1, angle);
            const p2 = polarToCartesian(CX, CY, r2, angle);
            ticksLayer.appendChild(svgEl('line', {
                x1: p1.x.toFixed(2),
                y1: p1.y.toFixed(2),
                x2: p2.x.toFixed(2),
                y2: p2.y.toFixed(2),
                stroke: isMajor ? '#F5D276' : 'rgba(216,155,53,0.42)',
                'stroke-width': isMajor ? '1.6' : '1',
            }));
        }
    }

    function renderStatePills() {
        statePillsEl.textContent = '';
        const defs = [
            { label: 'God', on: states.god },
            { label: 'NoClip', on: states.noclip },
            { label: 'Director', on: states.directorCam },
        ];
        for (const d of defs) {
            const pill = document.createElement('span');
            pill.className = `state-pill${d.on ? ' is-on' : ''}`;
            pill.textContent = `${d.label}: ${d.on ? 'ON' : 'OFF'}`;
            statePillsEl.appendChild(pill);
        }
    }

    function renderHeaderMeta() {
        roleBadge.textContent = roleLabel || 'Equipe VICCS';
        keyHintEl.textContent = String(radialKey || 'ALT').toUpperCase();
        const permitted = getPermittedActions();
        const ring = getRingActions();
        lblToggleAll.textContent = `Todas (${permitted.length})`;
        const favCountLabel = `${ring.length} / ${MAX_RING_FAVS} no anel`;
        catalogFavCounter.textContent = favCountLabel;
        footerFavsEl.textContent = `${ring.length} ${ring.length === 1 ? 'favorito' : 'favoritos'} no anel`;
        centerCount.textContent = `${permitted.length} ações disponíveis`;
        renderStatePills();
    }

    function updateHoverVisuals(ring) {
        const sectorPaths = sectorsLayer.querySelectorAll('.radial-sector-path');
        const sectorArcs = sectorsLayer.querySelectorAll('.radial-sector-arc');
        const nodes = nodesLayer.querySelectorAll('.radial-node');

        sectorPaths.forEach((el, idx) => {
            el.classList.toggle('is-hovered', idx === hoveredIndex);
        });
        sectorArcs.forEach((el, idx) => {
            el.classList.toggle('is-hovered', idx === hoveredIndex);
        });
        nodes.forEach((el, idx) => {
            el.classList.toggle('is-hovered', idx === hoveredIndex);
        });

        const hoveredDef = hoveredIndex >= 0 && hoveredIndex < ring.length ? ring[hoveredIndex] : null;
        if (hoveredDef) {
            centerIdle.classList.add('hidden');
            centerPreview.classList.remove('hidden');
            previewMode.textContent = hoveredDef.modeLabel;
            previewTitle.textContent = hoveredDef.label;
            previewDesc.textContent = hoveredDef.desc;
        } else {
            centerPreview.classList.add('hidden');
            centerIdle.classList.remove('hidden');
        }
    }

    function renderRing() {
        renderTicksOnce();
        sectorsLayer.textContent = '';
        nodesLayer.textContent = '';

        const ring = getRingActions();
        if (ring.length === 0) {
            wheel.classList.add('hidden');
            emptyRing.classList.remove('hidden');
            return;
        }

        wheel.classList.remove('hidden');
        emptyRing.classList.add('hidden');

        if (hoveredIndex >= ring.length) hoveredIndex = -1;

        const count = ring.length;
        const step = 360 / count;
        const gap = count === 1 ? 0 : 1.8;

        for (let i = 0; i < count; i += 1) {
            const def = ring[i];
            const startDeg = i * step - step / 2 + gap / 2;
            const endDeg = i * step + step / 2 - gap / 2;
            const isOn = isActionActiveState(def.id);

            if (count === 1) {
                const full = svgEl('circle', {
                    cx: CX,
                    cy: CY,
                    r: (OUTER_R + INNER_R) / 2,
                    fill: 'none',
                    stroke: isOn ? '#D89B35' : 'rgba(34,10,12,0.88)',
                    'stroke-width': OUTER_R - INNER_R,
                    class: `radial-sector-path${isOn ? ' is-active-state' : ''}`,
                });
                sectorsLayer.appendChild(full);
            } else {
                const wedge = svgEl('path', {
                    d: buildSectorPath(startDeg, endDeg, INNER_R, OUTER_R),
                    class: `radial-sector-path${isOn ? ' is-active-state' : ''}`,
                });
                sectorsLayer.appendChild(wedge);

                const arc = svgEl('path', {
                    d: buildArcPath(startDeg + 1, endDeg - 1, ARC_R),
                    class: `radial-sector-arc${isOn ? ' is-active-state' : ''}`,
                });
                sectorsLayer.appendChild(arc);
            }

            const centerAngleRad = ((i * step - 90) * Math.PI) / 180;
            const xPct = 50 + NODE_R_PCT * Math.cos(centerAngleRad);
            const yPct = 50 + NODE_R_PCT * Math.sin(centerAngleRad);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'radial-node';
            btn.setAttribute('role', 'menuitem');
            btn.setAttribute('data-action-id', def.id);
            btn.setAttribute('aria-label', def.label);
            btn.style.left = `${xPct.toFixed(2)}%`;
            btn.style.top = `${yPct.toFixed(2)}%`;

            const keyBadge = document.createElement('span');
            keyBadge.className = 'radial-node-key';
            keyBadge.textContent = String(i + 1);
            btn.appendChild(keyBadge);

            const img = document.createElement('img');
            img.className = `radial-node-icon${def.glyph ? ' is-glyph' : ''}`;
            img.src = `${ICON_BASE}${def.icon}`;
            img.alt = '';
            img.draggable = false;
            btn.appendChild(img);

            const label = document.createElement('span');
            label.className = 'radial-node-label';
            label.textContent = def.shortLabel;
            btn.appendChild(label);

            if (isOn) {
                const badge = document.createElement('span');
                badge.className = 'radial-node-badge';
                badge.textContent = 'Ativo';
                btn.appendChild(badge);
            }

            btn.addEventListener('mouseenter', () => {
                hoveredIndex = i;
                updateHoverVisuals(getRingActions());
            });
            btn.addEventListener('focus', () => {
                hoveredIndex = i;
                updateHoverVisuals(getRingActions());
            });
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                triggerAction(def.id);
            });

            nodesLayer.appendChild(btn);
        }

        updateHoverVisuals(ring);
    }

    // Highlight angular acompanhando o mouse com deadzone
    wheel.addEventListener('mousemove', (e) => {
        const ring = getRingActions();
        if (!isOpen || ring.length === 0) return;
        const rect = wheel.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        const radius = rect.width / 2;

        if (dist < radius * DEADZONE_RATIO || dist > radius * 1.03) {
            if (hoveredIndex !== -1) {
                hoveredIndex = -1;
                updateHoverVisuals(ring);
            }
            return;
        }

        // 0° no topo (12h), crescendo em sentido horário
        let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (deg < 0) deg += 360;
        const step = 360 / ring.length;
        const shifted = (deg + step / 2) % 360;
        const idx = Math.floor(shifted / step);

        if (idx !== hoveredIndex && idx >= 0 && idx < ring.length) {
            hoveredIndex = idx;
            updateHoverVisuals(ring);
        }
    });

    wheel.addEventListener('mouseleave', () => {
        if (hoveredIndex !== -1) {
            hoveredIndex = -1;
            updateHoverVisuals(getRingActions());
        }
    });

    wheel.addEventListener('click', (e) => {
        if (e.target.closest('.radial-node')) return;
        const ring = getRingActions();
        if (hoveredIndex >= 0 && hoveredIndex < ring.length) {
            triggerAction(ring[hoveredIndex].id);
        }
    });

    // ── FAVORITOS & CATÁLOGO / BUSCA INSTANTÂNEA ──
    function toggleFavorite(actionId) {
        const permitted = getPermittedActions();
        if (!permitted.some((a) => a.id === actionId)) return;

        const existingIdx = favoriteIds.indexOf(actionId);
        if (existingIdx >= 0) {
            favoriteIds.splice(existingIdx, 1);
            saveFavorites();
            renderAll();
            showFeedback('Ação removida dos favoritos do anel.');
            return;
        }

        const permittedSet = new Set(permitted.map((p) => p.id));
        const pinnedCount = favoriteIds.filter((id) => permittedSet.has(id)).length;
        if (pinnedCount >= MAX_RING_FAVS || favoriteIds.length >= MAX_RING_FAVS) {
            showFeedback('Limite de 8 favoritos atingido. Desmarque uma estrela antes de fixar outra.', true);
            return;
        }

        favoriteIds.push(actionId);
        saveFavorites();
        renderAll();
        showFeedback('Ação fixada no anel radial.');
    }

    function setCatalogOpen(open) {
        catalogOpen = Boolean(open);
        catalogDrawer.classList.toggle('hidden', !catalogOpen);
        btnToggleAll.setAttribute('aria-expanded', catalogOpen ? 'true' : 'false');
        if (catalogOpen) renderCatalogDrawer();
    }

    function renderCatalogDrawer() {
        const permitted = getPermittedActions();
        const query = foldText(searchInput.value);
        btnSearchClear.classList.toggle('hidden', !searchInput.value);

        const matches = query
            ? permitted.filter((a) => foldText(`${a.label} ${a.shortLabel} ${a.desc} ${a.keywords} ${a.modeLabel}`).includes(query))
            : permitted;

        catalogTitle.textContent = query
            ? `Resultados para "${searchInput.value.trim()}" (${matches.length})`
            : `Ações Rápidas Permitidas (${permitted.length})`;

        catalogList.textContent = '';
        if (matches.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'catalog-empty';
            empty.textContent = 'Nenhuma ação encontrada para essa busca.';
            catalogList.appendChild(empty);
            return;
        }

        const ringSet = new Set(favoriteIds);
        for (const def of matches) {
            const row = document.createElement('div');
            row.className = 'catalog-row';

            const runBtn = document.createElement('button');
            runBtn.type = 'button';
            runBtn.className = 'catalog-row-run';

            const img = document.createElement('img');
            img.className = `catalog-row-icon${def.glyph ? ' is-glyph' : ''}`;
            img.src = `${ICON_BASE}${def.icon}`;
            img.alt = '';
            img.draggable = false;

            const textWrap = document.createElement('div');
            textWrap.className = 'catalog-row-text';

            const title = document.createElement('span');
            title.className = 'catalog-row-title';
            title.textContent = def.label;

            const sub = document.createElement('span');
            sub.className = 'catalog-row-sub';
            const statusSuffix = def.id === 'noclip' ? (states.noclip ? ' (Ativo)' : ' (Inativo)') : '';
            sub.textContent = `${def.modeLabel}${statusSuffix}`;

            textWrap.append(title, sub);
            runBtn.append(img, textWrap);
            runBtn.addEventListener('click', () => {
                setCatalogOpen(false);
                triggerAction(def.id);
            });

            const favBtn = document.createElement('button');
            const isFav = ringSet.has(def.id);
            favBtn.type = 'button';
            favBtn.className = `catalog-row-fav${isFav ? ' is-fav' : ''}`;
            favBtn.setAttribute('aria-label', isFav ? `Remover ${def.label} dos favoritos` : `Fixar ${def.label} no anel`);
            favBtn.setAttribute('title', isFav ? 'Desfixar do anel' : 'Fixar no anel');
            const star = document.createElement('span');
            star.className = `css-star${isFav ? ' is-active' : ''}`;
            star.setAttribute('aria-hidden', 'true');
            favBtn.appendChild(star);
            favBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleFavorite(def.id);
            });

            row.append(runBtn, favBtn);
            catalogList.appendChild(row);
        }
    }

    // ── EXECUÇÃO DE AÇÕES ──
    function triggerAction(actionId) {
        const def = getActionDef(actionId);
        if (!def) return;
        const permitted = getPermittedActions();
        if (!permitted.some((a) => a.id === actionId)) {
            showFeedback('Você não possui permissão para esta ação.', true);
            return;
        }

        if (actionId === 'noclip') {
            send('action', { action: 'toggle-noclip', enabled: !states.noclip });
            return;
        }
        if (actionId === 'heal-self') {
            const self = getSelfPlayer();
            send('action', {
                action: 'heal-player',
                targetId: self ? getPlayerId(self) : null,
                self: true,
            });
            return;
        }
        if (actionId === 'open-builder') {
            send('action', { action: 'open-builder' });
            return;
        }
        if (actionId === 'open-quests-editor') {
            send('action', { action: 'open-quests-editor' });
            return;
        }
        if (actionId === 'open-polyzone') {
            send('action', { action: 'open-polyzone' });
            return;
        }

        openSubpanel(actionId);
    }

    // ── SUB-PAINÉIS COMPACTOS ──
    function closeSubpanel() {
        activeSubpanelId = null;
        subpanel.classList.add('hidden');
        stage.classList.remove('has-subpanel');
        subpanelBody.textContent = '';
    }

    function openSubpanel(actionId) {
        const def = getActionDef(actionId);
        if (!def) return;
        activeSubpanelId = actionId;
        subpanelIcon.src = `${ICON_BASE}${def.icon}`;
        subpanelIcon.className = `subpanel-icon${def.glyph ? ' is-glyph' : ''}`;
        subpanelEyebrow.textContent = def.modeLabel;
        subpanelTitle.textContent = def.label;
        subpanel.classList.remove('hidden');
        stage.classList.add('has-subpanel');

        // Defaults inteligentes ao abrir
        if (actionId === 'gringotts-give' && !spState.galleonsTargetId && players.length > 0) {
            const first = players[0];
            spState.galleonsTargetId = getPlayerId(first);
        }
        if (actionId === 'give-item' && !spState.itemTargetId && players.length > 0) {
            const first = players[0];
            spState.itemTargetId = getPlayerId(first);
        }
        renderSubpanel();
    }

    function filterPlayers(query, { sortDeadFirst = false, excludeSelf = false } = {}) {
        const q = foldText(query);
        let list = players.filter((p) => {
            if (excludeSelf && p.isSelf) return false;
            if (!q) return true;
            const hay = foldText(`${getPlayerId(p)} ${getPlayerDisplayName(p)} ${p.nickname || ''} ${p.houseLabel || ''} ${p.house || ''}`);
            return hay.includes(q);
        });
        if (sortDeadFirst) {
            list = [...list].sort((a, b) => {
                if (Boolean(a.dead) !== Boolean(b.dead)) return a.dead ? -1 : 1;
                return getPlayerId(a) - getPlayerId(b);
            });
        }
        return list;
    }

    function createPlayerRow(p, { selected = false, onClick, actionHint = null }) {
        const pid = getPlayerId(p);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `sp-item${selected ? ' is-selected' : ''}${p.dead ? ' is-dead' : ''}`;

        const main = document.createElement('div');
        main.className = 'sp-item-main';

        const title = document.createElement('span');
        title.className = 'sp-item-title';
        title.textContent = `${getPlayerDisplayName(p)} (#${pid})`;

        const meta = document.createElement('span');
        meta.className = 'sp-item-meta';
        const parts = [];
        if (p.isSelf) parts.push('Você');
        if (p.houseLabel) parts.push(p.houseLabel);
        if (p.characterId) parts.push(`Char #${p.characterId}`);
        meta.textContent = parts.join(' / ') || 'Online';

        main.append(title, meta);

        const tag = document.createElement('span');
        tag.className = `sp-tag${p.dead ? ' is-dead' : ' is-ok'}`;
        tag.textContent = p.dead ? 'Caído' : (actionHint || 'Online');

        btn.append(main, tag);
        btn.addEventListener('click', () => onClick(p));
        return btn;
    }

    function renderSubpanel() {
        if (!activeSubpanelId) return;
        const def = getActionDef(activeSubpanelId);
        if (!def) return closeSubpanel();
        subpanelBody.textContent = '';

        if (activeSubpanelId === 'teleport-me' || activeSubpanelId === 'teleport-to' || activeSubpanelId === 'revive-player' || activeSubpanelId === 'heal-player') {
            renderSimplePlayerSubpanel(activeSubpanelId);
            return;
        }
        if (activeSubpanelId === 'teleport-preset') {
            renderTeleportSubpanel();
            return;
        }
        if (activeSubpanelId === 'gringotts-give') {
            renderGalleonsSubpanel();
            return;
        }
        if (activeSubpanelId === 'give-item') {
            renderGiveItemSubpanel();
            return;
        }
        if (activeSubpanelId === 'heal-all') {
            renderHealAllSubpanel();
        }
    }

    function renderSimplePlayerSubpanel(actionId) {
        const excludeSelf = actionId === 'teleport-me' || actionId === 'teleport-to';
        const sortDeadFirst = actionId === 'revive-player';
        const hintMap = {
            'teleport-me': 'Trazer',
            'teleport-to': 'Ir até',
            'revive-player': 'Reviver',
            'heal-player': 'Curar',
        };

        const lbl = document.createElement('label');
        lbl.className = 'sp-label';
        lbl.textContent = 'Selecione o jogador';
        const note = document.createElement('span');
        note.className = 'sp-label-note';
        note.textContent = `${players.length} online`;
        lbl.appendChild(note);

        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'sp-input';
        inp.placeholder = 'Filtrar por nome, ID ou casa...';
        inp.value = spState.playerQuery;

        const listEl = document.createElement('div');
        listEl.className = 'sp-list is-tall';

        const populate = () => {
            listEl.textContent = '';
            const rows = filterPlayers(inp.value, { sortDeadFirst, excludeSelf });
            if (rows.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'sp-empty';
                empty.textContent = excludeSelf
                    ? 'Nenhum outro jogador online no momento.'
                    : 'Nenhum jogador encontrado.';
                listEl.appendChild(empty);
                return;
            }
            for (const p of rows) {
                listEl.appendChild(createPlayerRow(p, {
                    actionHint: hintMap[actionId],
                    onClick: (target) => {
                        send('action', { action: actionId, targetId: getPlayerId(target) });
                        showFeedback(`Comando "${hintMap[actionId]}" enviado para ${getPlayerDisplayName(target)}.`);
                    },
                }));
            }
        };

        inp.addEventListener('input', () => {
            spState.playerQuery = inp.value;
            populate();
        });

        populate();
        subpanelBody.append(lbl, inp, listEl);
    }

    function renderTeleportSubpanel() {
        const targetObj = spState.teleportTargetId
            ? players.find((p) => getPlayerId(p) === Number(spState.teleportTargetId))
            : null;

        const targetBar = document.createElement('div');
        targetBar.className = 'sp-target-toggle';
        const targetText = document.createElement('span');
        const targetStrong = document.createElement('strong');
        targetStrong.textContent = targetObj ? `${getPlayerDisplayName(targetObj)} (#${getPlayerId(targetObj)})` : 'Você mesmo';
        targetText.append('Alvo: ', targetStrong);

        const targetBtn = document.createElement('button');
        targetBtn.type = 'button';
        targetBtn.className = 'sp-inline-link';
        targetBtn.textContent = spState.teleportPickTarget ? 'Ocultar' : 'Trocar alvo';
        targetBtn.addEventListener('click', () => {
            spState.teleportPickTarget = !spState.teleportPickTarget;
            renderSubpanel();
        });
        targetBar.append(targetText, targetBtn);
        subpanelBody.appendChild(targetBar);

        if (spState.teleportPickTarget) {
            const pList = document.createElement('div');
            pList.className = 'sp-list is-compact';

            const selfRow = document.createElement('button');
            selfRow.type = 'button';
            selfRow.className = `sp-item${!spState.teleportTargetId ? ' is-selected' : ''}`;
            selfRow.innerHTML = '<div class="sp-item-main"><span class="sp-item-title">Você mesmo</span><span class="sp-item-meta">Mover seu próprio personagem</span></div><span class="sp-tag">Padrão</span>';
            selfRow.addEventListener('click', () => {
                spState.teleportTargetId = null;
                spState.teleportPickTarget = false;
                renderSubpanel();
            });
            pList.appendChild(selfRow);

            for (const p of players) {
                pList.appendChild(createPlayerRow(p, {
                    selected: Number(spState.teleportTargetId) === getPlayerId(p),
                    actionHint: 'Alvo',
                    onClick: (target) => {
                        spState.teleportTargetId = getPlayerId(target);
                        spState.teleportPickTarget = false;
                        renderSubpanel();
                    },
                }));
            }
            subpanelBody.appendChild(pList);
        }

        const lbl = document.createElement('label');
        lbl.className = 'sp-label';
        lbl.textContent = 'Destinos rápidos';

        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'sp-input';
        inp.placeholder = 'Filtrar Beco Diagonal, Hogwarts, Azkaban...';
        inp.value = spState.teleportQuery;

        const listEl = document.createElement('div');
        listEl.className = 'sp-list is-tall';

        const populate = () => {
            listEl.textContent = '';
            const q = foldText(inp.value);
            const all = getTeleportList();
            const filtered = q ? all.filter((d) => d.haystack.includes(q)) : all;
            if (filtered.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'sp-empty';
                empty.textContent = 'Nenhum destino encontrado para esse filtro.';
                listEl.appendChild(empty);
                return;
            }
            for (const dest of filtered) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `sp-item${dest.isDiagon ? ' is-featured' : ''}`;

                const main = document.createElement('div');
                main.className = 'sp-item-main';

                const title = document.createElement('span');
                title.className = 'sp-item-title';
                if (dest.isDiagon) {
                    const pin = document.createElement('span');
                    pin.className = 'css-pin';
                    pin.setAttribute('aria-hidden', 'true');
                    title.appendChild(pin);
                }
                const titleTxt = document.createElement('span');
                titleTxt.textContent = dest.name;
                title.appendChild(titleTxt);

                const meta = document.createElement('span');
                meta.className = 'sp-item-meta';
                meta.textContent = dest.subtitle || dest.categoryLabel;

                main.append(title, meta);

                const tag = document.createElement('span');
                tag.className = 'sp-tag';
                tag.textContent = dest.isDiagon ? 'Destaque' : 'Ir';

                btn.append(main, tag);
                btn.addEventListener('click', () => {
                    send('action', {
                        action: 'teleport-preset',
                        presetId: dest.id,
                        targetId: spState.teleportTargetId ? Number(spState.teleportTargetId) : null,
                    });
                    showFeedback(`Teleportando para ${dest.name}...`);
                });
                listEl.appendChild(btn);
            }
        };

        inp.addEventListener('input', () => {
            spState.teleportQuery = inp.value;
            populate();
        });

        populate();
        subpanelBody.append(lbl, inp, listEl);
    }

    function renderGalleonsSubpanel() {
        const lblPlayer = document.createElement('label');
        lblPlayer.className = 'sp-label';
        lblPlayer.textContent = 'Jogador beneficiado';

        const inpFilter = document.createElement('input');
        inpFilter.type = 'text';
        inpFilter.className = 'sp-input';
        inpFilter.placeholder = 'Filtrar jogador...';
        inpFilter.value = spState.galleonsQuery;

        const listEl = document.createElement('div');
        listEl.className = 'sp-list is-compact';

        const lblAmt = document.createElement('label');
        lblAmt.className = 'sp-label';
        lblAmt.textContent = 'Valor em Galeões';

        const chips = document.createElement('div');
        chips.className = 'sp-chips';
        const inpAmt = document.createElement('input');
        inpAmt.type = 'number';
        inpAmt.min = '1';
        inpAmt.step = '1';
        inpAmt.className = 'sp-input';
        inpAmt.placeholder = 'Quantidade de Galeões';
        inpAmt.value = spState.galleonsAmount;

        const presetAmounts = [10, 50, 100, 500, 1000];
        const syncChipState = () => {
            chips.querySelectorAll('.sp-chip').forEach((c) => {
                c.classList.toggle('is-active', Number(c.dataset.val) === Number(inpAmt.value));
            });
        };
        for (const val of presetAmounts) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'sp-chip';
            chip.dataset.val = String(val);
            chip.textContent = `+${val}`;
            chip.addEventListener('click', () => {
                inpAmt.value = String(val);
                spState.galleonsAmount = String(val);
                syncChipState();
                validate();
            });
            chips.appendChild(chip);
        }

        const lblReason = document.createElement('label');
        lblReason.className = 'sp-label';
        lblReason.textContent = 'Motivo';
        const reasonNote = document.createElement('span');
        reasonNote.className = 'sp-label-note';
        reasonNote.textContent = 'Recomendado';
        lblReason.appendChild(reasonNote);

        const inpReason = document.createElement('input');
        inpReason.type = 'text';
        inpReason.maxLength = 120;
        inpReason.className = 'sp-input';
        inpReason.placeholder = 'Ex: Premiação de evento';
        inpReason.value = spState.galleonsReason;

        const validation = document.createElement('p');
        validation.className = 'sp-validation';

        const actions = document.createElement('div');
        actions.className = 'sp-actions';
        const btnSubmit = document.createElement('button');
        btnSubmit.type = 'button';
        btnSubmit.className = 'sp-btn-primary';
        btnSubmit.textContent = 'Dar Galeões';
        actions.appendChild(btnSubmit);

        const populatePlayers = () => {
            listEl.textContent = '';
            const rows = filterPlayers(inpFilter.value);
            if (rows.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'sp-empty';
                empty.textContent = 'Nenhum jogador encontrado.';
                listEl.appendChild(empty);
                return;
            }
            for (const p of rows) {
                const pid = getPlayerId(p);
                listEl.appendChild(createPlayerRow(p, {
                    selected: Number(spState.galleonsTargetId) === pid,
                    actionHint: 'Selecionar',
                    onClick: (target) => {
                        spState.galleonsTargetId = getPlayerId(target);
                        populatePlayers();
                        validate();
                    },
                }));
            }
        };

        const validate = () => {
            const amount = Math.floor(Number(inpAmt.value));
            const target = players.find((p) => getPlayerId(p) === Number(spState.galleonsTargetId));
            if (!target) {
                btnSubmit.disabled = true;
                validation.textContent = 'Selecione um jogador para creditar Galeões.';
                validation.className = 'sp-validation';
                return false;
            }
            if (!Number.isFinite(amount) || amount <= 0) {
                btnSubmit.disabled = true;
                validation.textContent = 'Informe uma quantidade positiva de Galeões.';
                validation.className = 'sp-validation';
                return false;
            }
            btnSubmit.disabled = false;
            validation.textContent = `Destino: ${getPlayerDisplayName(target)} (+${amount} Galeões)`;
            validation.className = 'sp-validation is-ok';
            return true;
        };

        inpFilter.addEventListener('input', () => {
            spState.galleonsQuery = inpFilter.value;
            populatePlayers();
        });
        inpAmt.addEventListener('input', () => {
            spState.galleonsAmount = inpAmt.value;
            syncChipState();
            validate();
        });
        inpReason.addEventListener('input', () => {
            spState.galleonsReason = inpReason.value;
        });
        btnSubmit.addEventListener('click', () => {
            if (!validate()) return;
            const target = players.find((p) => getPlayerId(p) === Number(spState.galleonsTargetId));
            const amount = Math.floor(Number(inpAmt.value));
            const reason = String(inpReason.value || '').trim() || 'Ajuste rápido via Menu Radial';
            send('action', {
                action: 'gringotts-give',
                targetId: getPlayerId(target),
                characterId: target.characterId || null,
                amount,
                reason,
            });
            showFeedback(`Enviado +${amount} Galeões para ${getPlayerDisplayName(target)}.`);
        });

        populatePlayers();
        syncChipState();
        validate();
        subpanelBody.append(lblPlayer, inpFilter, listEl, lblAmt, chips, inpAmt, lblReason, inpReason, validation, actions);
    }

    function renderGiveItemSubpanel() {
        const allItems = getItemList();

        const lblPlayer = document.createElement('label');
        lblPlayer.className = 'sp-label';
        lblPlayer.textContent = 'Jogador destinatário';

        const inpPlayer = document.createElement('input');
        inpPlayer.type = 'text';
        inpPlayer.className = 'sp-input';
        inpPlayer.placeholder = 'Filtrar jogador...';
        inpPlayer.value = spState.itemPlayerQuery;

        const playerListEl = document.createElement('div');
        playerListEl.className = 'sp-list is-compact';

        const lblItem = document.createElement('label');
        lblItem.className = 'sp-label';
        lblItem.textContent = 'Item do catálogo';
        const itemCountNote = document.createElement('span');
        itemCountNote.className = 'sp-label-note';
        itemCountNote.textContent = `${allItems.length} itens`;
        lblItem.appendChild(itemCountNote);

        const inpItem = document.createElement('input');
        inpItem.type = 'text';
        inpItem.className = 'sp-input';
        inpItem.placeholder = 'Buscar item por nome ou categoria...';
        inpItem.value = spState.itemQuery;

        const itemListEl = document.createElement('div');
        itemListEl.className = 'sp-list is-compact';

        const lblQty = document.createElement('label');
        lblQty.className = 'sp-label';
        lblQty.textContent = 'Quantidade';
        const qtyNote = document.createElement('span');
        qtyNote.className = 'sp-label-note';
        qtyNote.textContent = '1 a 99';
        lblQty.appendChild(qtyNote);

        const stepper = document.createElement('div');
        stepper.className = 'sp-stepper';
        const btnMinus = document.createElement('button');
        btnMinus.type = 'button';
        btnMinus.className = 'sp-step-btn';
        btnMinus.textContent = '-';
        const inpQty = document.createElement('input');
        inpQty.type = 'number';
        inpQty.min = '1';
        inpQty.max = '99';
        inpQty.step = '1';
        inpQty.className = 'sp-input';
        inpQty.value = String(spState.itemAmount);
        const btnPlus = document.createElement('button');
        btnPlus.type = 'button';
        btnPlus.className = 'sp-step-btn';
        btnPlus.textContent = '+';
        stepper.append(btnMinus, inpQty, btnPlus);

        const lblReason = document.createElement('label');
        lblReason.className = 'sp-label';
        lblReason.textContent = 'Motivo obrigatório';
        const reasonCount = document.createElement('span');
        reasonCount.className = 'sp-label-note';
        lblReason.appendChild(reasonCount);

        const inpReason = document.createElement('input');
        inpReason.type = 'text';
        inpReason.maxLength = 140;
        inpReason.className = 'sp-input';
        inpReason.placeholder = 'Mínimo 3 caracteres (ex: reposição de aula)';
        inpReason.value = spState.itemReason;

        const validation = document.createElement('p');
        validation.className = 'sp-validation';

        const actions = document.createElement('div');
        actions.className = 'sp-actions';
        const btnSubmit = document.createElement('button');
        btnSubmit.type = 'button';
        btnSubmit.className = 'sp-btn-primary';
        btnSubmit.textContent = 'Entregar Item';
        actions.appendChild(btnSubmit);

        const clampQty = (raw) => Math.max(1, Math.min(99, Math.floor(Number(raw) || 1)));

        const populatePlayers = () => {
            playerListEl.textContent = '';
            const rows = filterPlayers(inpPlayer.value);
            if (rows.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'sp-empty';
                empty.textContent = 'Nenhum jogador encontrado.';
                playerListEl.appendChild(empty);
                return;
            }
            for (const p of rows) {
                const pid = getPlayerId(p);
                playerListEl.appendChild(createPlayerRow(p, {
                    selected: Number(spState.itemTargetId) === pid,
                    actionHint: 'Alvo',
                    onClick: (target) => {
                        spState.itemTargetId = getPlayerId(target);
                        populatePlayers();
                        validate();
                    },
                }));
            }
        };

        const populateItems = () => {
            itemListEl.textContent = '';
            const q = foldText(inpItem.value);
            const filtered = q ? allItems.filter((it) => it.haystack.includes(q)) : allItems;
            const visible = filtered.slice(0, 60);

            if (visible.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'sp-empty';
                empty.textContent = allItems.length === 0
                    ? 'Catálogo de itens indisponível. Clique em Atualizar.'
                    : 'Nenhum item encontrado para essa busca.';
                itemListEl.appendChild(empty);
                return;
            }

            for (const it of visible) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `sp-item${spState.itemSelectedKey === it.key ? ' is-selected' : ''}`;

                const main = document.createElement('div');
                main.className = 'sp-item-main';
                const title = document.createElement('span');
                title.className = 'sp-item-title';
                title.textContent = it.label;
                const meta = document.createElement('span');
                meta.className = 'sp-item-meta';
                meta.textContent = `${it.category} (${it.name})`;
                main.append(title, meta);

                const tag = document.createElement('span');
                tag.className = 'sp-tag';
                tag.textContent = spState.itemSelectedKey === it.key ? 'OK' : 'Usar';

                btn.append(main, tag);
                btn.addEventListener('click', () => {
                    spState.itemSelectedKey = it.key;
                    populateItems();
                    validate();
                });
                itemListEl.appendChild(btn);
            }
        };

        const validate = () => {
            const target = players.find((p) => getPlayerId(p) === Number(spState.itemTargetId));
            const selectedItem = allItems.find((it) => it.key === spState.itemSelectedKey);
            const reason = String(inpReason.value || '').trim();
            const qty = Math.floor(Number(inpQty.value));
            reasonCount.textContent = `${reason.length}/3+ caracteres`;

            if (!target) {
                btnSubmit.disabled = true;
                validation.textContent = 'Selecione um jogador destinatário.';
                validation.className = 'sp-validation';
                return false;
            }
            if (!selectedItem) {
                btnSubmit.disabled = true;
                validation.textContent = 'Selecione um item do catálogo.';
                validation.className = 'sp-validation';
                return false;
            }
            if (!Number.isFinite(qty) || qty < 1 || qty > 99) {
                btnSubmit.disabled = true;
                validation.textContent = 'A quantidade deve estar entre 1 e 99.';
                validation.className = 'sp-validation';
                return false;
            }
            if (reason.length < 3) {
                btnSubmit.disabled = true;
                validation.textContent = 'Informe um motivo obrigatório com pelo menos 3 caracteres.';
                validation.className = 'sp-validation';
                return false;
            }

            btnSubmit.disabled = false;
            validation.textContent = `Pronto: ${qty}x ${selectedItem.label} para ${getPlayerDisplayName(target)}`;
            validation.className = 'sp-validation is-ok';
            return true;
        };

        btnMinus.addEventListener('click', () => {
            const next = clampQty((Number(inpQty.value) || 1) - 1);
            inpQty.value = String(next);
            spState.itemAmount = next;
            validate();
        });
        btnPlus.addEventListener('click', () => {
            const next = clampQty((Number(inpQty.value) || 1) + 1);
            inpQty.value = String(next);
            spState.itemAmount = next;
            validate();
        });
        inpQty.addEventListener('input', () => {
            const raw = inpQty.value;
            if (raw === '') {
                validate();
                return;
            }
            const next = Math.max(1, Math.min(99, Math.floor(Number(raw) || 1)));
            spState.itemAmount = next;
            validate();
        });
        inpQty.addEventListener('blur', () => {
            const next = clampQty(inpQty.value);
            inpQty.value = String(next);
            spState.itemAmount = next;
            validate();
        });
        inpPlayer.addEventListener('input', () => {
            spState.itemPlayerQuery = inpPlayer.value;
            populatePlayers();
        });
        inpItem.addEventListener('input', () => {
            spState.itemQuery = inpItem.value;
            populateItems();
        });
        inpReason.addEventListener('input', () => {
            spState.itemReason = inpReason.value;
            validate();
        });
        btnSubmit.addEventListener('click', () => {
            if (!validate()) return;
            const target = players.find((p) => getPlayerId(p) === Number(spState.itemTargetId));
            const selectedItem = allItems.find((it) => it.key === spState.itemSelectedKey);
            const qty = clampQty(inpQty.value);
            const reason = String(inpReason.value || '').trim();
            send('action', {
                action: 'give-item',
                targetId: getPlayerId(target),
                characterId: target.characterId || null,
                itemId: selectedItem.id,
                itemName: selectedItem.name,
                quantity: qty,
                amount: qty,
                reason,
            });
            showFeedback(`Entregando ${qty}x ${selectedItem.label} para ${getPlayerDisplayName(target)}.`);
        });

        populatePlayers();
        populateItems();
        validate();
        subpanelBody.append(lblPlayer, inpPlayer, playerListEl, lblItem, inpItem, itemListEl, lblQty, stepper, lblReason, inpReason, validation, actions);
    }

    function renderHealAllSubpanel() {
        const box = document.createElement('div');
        box.className = 'sp-confirm-box';
        const p = document.createElement('p');
        p.textContent = 'Deseja restaurar completamente a vida e os vitais de todos os jogadores online agora?';
        const stat = document.createElement('span');
        stat.className = 'sp-confirm-stat';
        stat.textContent = `${players.length} ${players.length === 1 ? 'jogador online' : 'jogadores online'} no momento.`;
        box.append(p, stat);

        const actions = document.createElement('div');
        actions.className = 'sp-actions';
        const btnCancel = document.createElement('button');
        btnCancel.type = 'button';
        btnCancel.className = 'sp-btn-secondary';
        btnCancel.textContent = 'Cancelar';
        btnCancel.addEventListener('click', () => closeSubpanel());

        const btnConfirm = document.createElement('button');
        btnConfirm.type = 'button';
        btnConfirm.className = 'sp-btn-primary';
        btnConfirm.textContent = 'Curar Todos Agora';
        btnConfirm.addEventListener('click', () => {
            send('action', { action: 'heal-all' });
            showFeedback('Cura em massa enviada para todos os jogadores online.');
            closeSubpanel();
        });

        actions.append(btnCancel, btnConfirm);
        subpanelBody.append(box, actions);
    }

    function renderAll() {
        renderHeaderMeta();
        renderRing();
        if (catalogOpen) renderCatalogDrawer();
        if (activeSubpanelId) {
            const permitted = getPermittedActions();
            if (!permitted.some((a) => a.id === activeSubpanelId)) {
                closeSubpanel();
            } else {
                renderSubpanel();
            }
        }
    }

    // ── CICLO DE ABERTURA / FECHAMENTO ──
    function applyPayloadState(data, { isOpenEvent = false } = {}) {
        if (!data || typeof data !== 'object') return;
        const nextTheme = data.theme || data.house;
        if (nextTheme) {
            document.documentElement.setAttribute('data-house-theme', normalizeTheme(nextTheme));
        }
        if ('roleKey' in data) roleKey = String(data.roleKey || 'user');
        if ('roleLabel' in data) roleLabel = String(data.roleLabel || 'Equipe VICCS');
        if ('isBootstrapped' in data) isBootstrapped = Boolean(data.isBootstrapped);
        if ('selfPlayerId' in data) {
            const pid = Number(data.selfPlayerId || 0);
            selfPlayerId = Number.isSafeInteger(pid) && pid > 0 ? pid : null;
        }
        if ('selfCharacterId' in data) {
            const cid = Number(data.selfCharacterId || 0);
            selfCharacterId = Number.isSafeInteger(cid) && cid > 0 ? cid : null;
        }
        if (Array.isArray(data.players)) {
            players = data.players;
            if (!selfCharacterId) {
                const selfRow = players.find((p) => p && p.isSelf);
                const rowCid = Number(selfRow?.characterId || 0);
                if (Number.isSafeInteger(rowCid) && rowCid > 0) selfCharacterId = rowCid;
            }
        }
        const nextFavKey = getFavStorageKey();
        if (nextFavKey !== currentFavStorageKey) {
            favoriteIds = loadFavorites();
        }
        if (Array.isArray(data.capabilities)) {
            capabilities = new Set(data.capabilities.map((c) => String(c)));
        }
        if (Array.isArray(data.teleportCatalog)) teleportCatalog = data.teleportCatalog;
        if (Array.isArray(data.itemCatalog)) itemCatalog = data.itemCatalog;
        if (data.states) normalizeStates(data.states);
        const nextKey = data.radialKey || (data.radialShortcut && data.radialShortcut.key);
        if (nextKey) radialKey = String(nextKey).toUpperCase();

        if (isOpenEvent) {
            if (data.allowed === false) {
                closeRadial(false);
                return;
            }
            isOpen = true;
            hoveredIndex = -1;
            searchInput.value = '';
            setCatalogOpen(false);
            closeSubpanel();
            overlay.classList.remove('hidden');
        }
        renderAll();
    }

    function closeRadial(notifyClient = true) {
        if (!isOpen && overlay.classList.contains('hidden')) return;
        isOpen = false;
        hoveredIndex = -1;
        setCatalogOpen(false);
        closeSubpanel();
        overlay.classList.add('hidden');
        if (feedbackTimer) {
            clearTimeout(feedbackTimer);
            feedbackEl.classList.add('hidden');
        }
        if (notifyClient) send('close', {});
    }

    // Fallback de brasão caso hogwarts-crest.png falhe
    if (crestImg) {
        crestImg.addEventListener('error', () => {
            if (!crestImg.dataset.fallbackTried) {
                crestImg.dataset.fallbackTried = '1';
                crestImg.src = 'fw://resources/viccs-ui/ui/assets/seals/ministry-of-magic-seal.png';
            } else {
                crestImg.classList.add('hidden');
            }
        });
    }

    // ── LISTENERS DE CONTROLES ──
    searchInput.addEventListener('focus', () => {
        if (!catalogOpen) setCatalogOpen(true);
    });
    searchInput.addEventListener('input', () => {
        if (!catalogOpen) setCatalogOpen(true);
        else renderCatalogDrawer();
    });
    btnSearchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchInput.focus();
        renderCatalogDrawer();
    });
    btnToggleAll.addEventListener('click', () => {
        setCatalogOpen(!catalogOpen);
    });
    btnCloseCatalog.addEventListener('click', () => {
        setCatalogOpen(false);
    });
    btnSubpanelClose.addEventListener('click', () => {
        closeSubpanel();
    });
    btnRefresh.addEventListener('click', () => {
        send('refresh', {});
        showFeedback('Atualizando jogadores e catálogo...');
    });
    btnOpenF4.addEventListener('click', () => {
        send('action', { action: 'open-panel' });
    });
    btnClose.addEventListener('click', () => {
        closeRadial(true);
    });

    // Fecha drawer ao clicar fora no fundo escuro
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            if (catalogOpen) {
                setCatalogOpen(false);
            } else if (activeSubpanelId) {
                closeSubpanel();
            } else {
                closeRadial(true);
            }
        }
    });

    function handleEscapeStep() {
        if (!isOpen) return;
        const now = Date.now();
        if (now - lastEscAt < 120) return;
        lastEscAt = now;
        if (catalogOpen) {
            setCatalogOpen(false);
        } else if (activeSubpanelId) {
            closeSubpanel();
        } else {
            closeRadial(true);
        }
    }

    window.addEventListener('keydown', (e) => {
        if (!isOpen) return;

        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        const isTyping = tag === 'input' || tag === 'textarea';

        if (e.key === 'Escape') {
            e.preventDefault();
            handleEscapeStep();
            return;
        }

        if (e.key === '/' && !isTyping) {
            e.preventDefault();
            searchInput.focus();
            setCatalogOpen(true);
            return;
        }

        if (!isTyping && e.key >= '1' && e.key <= '8') {
            const idx = Number(e.key) - 1;
            const ring = getRingActions();
            if (idx >= 0 && idx < ring.length) {
                e.preventDefault();
                triggerAction(ring[idx].id);
            }
        }
    });

    // ── EVENTOS VINDOS DO CLIENT (CONTRATO WAVE 1.20.3.0.0.14a) ──
    window.addEventListener('viccs:admin:radial:open', (e) => {
        applyPayloadState(parseDetail(e.detail), { isOpenEvent: true });
    });
    window.addEventListener('viccs:admin:radial:state', (e) => {
        applyPayloadState(parseDetail(e.detail), { isOpenEvent: false });
    });
    window.addEventListener('viccs:admin:radial:sync', (e) => {
        applyPayloadState(parseDetail(e.detail), { isOpenEvent: false });
    });
    window.addEventListener('viccs:admin:theme', (e) => {
        const d = parseDetail(e.detail);
        const nextTheme = d.house || d.theme;
        if (nextTheme) {
            document.documentElement.setAttribute('data-house-theme', normalizeTheme(nextTheme));
        }
    });
    window.addEventListener('viccs:admin:radial:feedback', (e) => {
        const d = parseDetail(e.detail);
        if (d.states) {
            normalizeStates(d.states);
            renderHeaderMeta();
            renderRing();
        }
        if (d.message) showFeedback(d.message, d.ok === false);
    });
    window.addEventListener('viccs:admin:radial:esc', () => {
        handleEscapeStep();
    });
    window.addEventListener('viccs:admin:radial:close', () => {
        closeRadial(false);
    });

    send('ready', {});
})();
