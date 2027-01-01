// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Atlas Cartográfico 2D Medieval (HL Identity)
// Canvas 2D renderer 4K + medalhões Nano Banana + zoom/pan/rotas
// Arquivo: ui/worldmap/app.js
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const Proj = global.ViccsWorldMapProjection;
    const TileLayer = global.ViccsWorldMapTileLayer || null;

    const $ = (id) => document.getElementById(id);
    const canvas = $('wm-canvas');
    const ctx = canvas ? canvas.getContext('2d') : null;

    const VALID_CATEGORIES = new Set([
        'quest',
        'npc',
        'shop',
        'bank',
        'mail',
        'travel',
        'landmark',
        'danger',
        'house',
        'magic',
        'potion',
        'lifeskill',
        'nodes',
        'player',
        'waypoint',
    ]);

    const ICON_CATEGORY_MAP = {
        quest: 'quest',
        star: 'quest',
        npc: 'npc',
        shop: 'shop',
        bank: 'bank',
        gringotts: 'bank',
        mail: 'mail',
        post: 'mail',
        owl: 'mail',
        correio: 'mail',
        travel: 'travel',
        broom: 'travel',
        danger: 'danger',
        skull: 'danger',
        landmark: 'landmark',
        flag: 'landmark',
        location: 'landmark',
        house: 'house',
        wand: 'magic',
        scroll: 'magic',
        magic: 'magic',
        potion: 'potion',
        lifeskill: 'lifeskill',
        herbology: 'lifeskill',
        forage: 'lifeskill',
        gathering: 'lifeskill',
        station: 'lifeskill',
        crafting: 'lifeskill',
        node: 'nodes',
        nodes: 'nodes',
    };

    const CATEGORY_LABELS = {
        quest: 'Missão Ativa',
        npc: 'NPC do Mundo',
        shop: 'Loja Oficial',
        bank: 'Gringottes',
        mail: 'Correio',
        travel: 'Chama de Flu',
        landmark: 'Local Oficial',
        danger: 'Perigo & Masmorra',
        house: 'Casa & Salão',
        magic: 'Magia & Segredo',
        potion: 'Poções & Botânica',
        lifeskill: 'Ofícios',
        nodes: 'Nós Descobertos',
        player: 'Jogador',
        waypoint: 'Seu Waypoint',
    };

    const NODE_SKILL_LABELS = {
        woodcutting: 'Corte de Madeira',
        mining: 'Mineração',
        herbology: 'Herbologia',
    };

    const GLYPH_MAP = {
        quest: '!',
        star: '*',
        npc: 'o',
        shop: '$',
        wand: 'M',
        magic: 'M',
        bank: 'B',
        mail: 'C',
        house: 'H',
        danger: 'X',
        skull: 'X',
        flag: 'F',
        scroll: 'S',
        potion: 'P',
        lifeskill: 'O',
        nodes: 'N',
        broom: '>',
        travel: 'T',
        landmark: 'L',
        waypoint: 'O',
        player: '^',
    };

    const BLIP_ICON_FILES = {
        quest: 'blip_quest.png',
        shop: 'blip_shop.png',
        bank: 'blip_bank.png',
        mail: 'blip_mail.png',
        travel: 'blip_travel.png',
        danger: 'blip_danger.png',
        landmark: 'blip_landmark.png',
        npc: 'UI_T_MiniMap_RelationshipConversation.png',
        house: 'blip_house.png',
        magic: 'blip_magic.png',
        potion: 'blip_potion.png',
        lifeskill: 'blip_lifeskill.png',
        nodes: 'blip_nodes.png',
    };

    const ZONE_DEFAULT_COLORS = {
        safe: '#D89B35',
        caution: '#C98A2B',
        danger: '#A62626',
        dangerous: '#A62626',
        lethal: '#6B1F4E',
    };

    const PAPER_LEGEND_CATS = [
        'landmark',
        'travel',
        'shop',
        'bank',
        'mail',
        'lifeskill',
        'nodes',
        'danger',
        'quest',
    ];

    const state = {
        open: false,
        mapId: 'overland',
        floor: 'all',
        playerAreaId: 'Overland',
        playerMapPath: '',
        minimapState: null,
        playerPos: null,
        playerYaw: 0,
        playerHouse: 'gryffindor',
        isStaff: false,
        search: '',
        category: 'all',
        hiddenCategories: new Set(),
        selectedId: null,
        hoveredId: null,
        waypoint: null,
        config: {
            showNativeMapIcons: false,
            showLocations: true,
            showQuests: true,
            showCustomBlips: true,
            showNpcs: true,
            showZones: true,
        },
        discoveredNodeIds: null,
        sources: {
            quests: [],
            custom: [],
            locations: [],
            npcs: [],
            native: [],
            players: [],
            zones: [],
        },
        camera: {
            centerU: 0.5,
            centerV: 0.5,
            zoom: 1,
        },
        drag: null,
        renderedPins: [],
        images: {},
        blipImages: {},
        customIconImages: {},
        tileCache: null,
        cursorWorld: null,
    };

    let tileRedrawTimer = null;
    function scheduleTileRedraw() {
        if (!state.open || tileRedrawTimer) return;
        tileRedrawTimer = setTimeout(() => {
            tileRedrawTimer = null;
            if (state.open) draw();
        }, 16);
    }

    function getTileCache() {
        if (!TileLayer) return null;
        if (!state.tileCache) {
            state.tileCache = TileLayer.createTileCache({
                maxEntries: TileLayer.DEFAULT_LRU_MAX_ENTRIES,
                onTileLoad: () => scheduleTileRedraw(),
            });
        }
        return state.tileCache;
    }

    function resolveActiveTilePyramid(spec, floorId = 'all') {
        if (!TileLayer || !spec) return null;
        const raw = (floorId && floorId !== 'all' && spec.floorTilePyramids?.[floorId])
            ? spec.floorTilePyramids[floorId]
            : spec.tilePyramid;
        return TileLayer.normalizeTilePyramid(raw);
    }

    function resolveBlipCategory(entry) {
        const rawCat = String(entry?.category || '').trim().toLowerCase();
        if (VALID_CATEGORIES.has(rawCat)) return rawCat;
        if (rawCat === 'location') return 'landmark';
        const iconKey = String(entry?.icon || '').trim().toLowerCase();
        return ICON_CATEGORY_MAP[iconKey] || 'landmark';
    }

    function resolveBlipIconKey(entry) {
        const iconKey = String(entry?.icon || '').trim().toLowerCase();
        if (BLIP_ICON_FILES[iconKey]) return iconKey;
        const cat = resolveBlipCategory(entry);
        if (BLIP_ICON_FILES[cat]) return cat;
        return ICON_CATEGORY_MAP[iconKey] || (cat === 'npc' ? 'npc' : 'landmark');
    }

    function isDirectIconUrl(icon) {
        const raw = String(icon || '').trim();
        return /^(?:fw|https?):\/\//i.test(raw) || raw.startsWith('data:image/');
    }

    function getDirectIconImage(url) {
        const clean = String(url || '').trim();
        if (!clean || typeof Image !== 'function') return null;
        if (!state.customIconImages[clean]) {
            const img = new Image();
            img.onload = () => { if (state.open) draw(); };
            img.onerror = () => { img._failed = true; };
            img.src = clean;
            state.customIconImages[clean] = img;
        }
        return state.customIconImages[clean];
    }

    function preloadCustomIcons(entries) {
        if (!Array.isArray(entries)) return;
        for (const e of entries) {
            if (isDirectIconUrl(e?.icon)) getDirectIconImage(e.icon);
        }
    }

    function formatNodeSkillLabel(blip) {
        const raw = String(blip?.skillId || blip?.skill || '').trim().toLowerCase();
        if (NODE_SKILL_LABELS[raw]) return NODE_SKILL_LABELS[raw];
        if (blip?.skillLabel) return String(blip.skillLabel).trim();
        const icon = String(blip?.icon || '');
        if (/WoodResource/i.test(icon)) return 'Corte de Madeira';
        if (/Moonstone/i.test(icon)) return 'Mineração';
        if (/Dittany|Mallowsweet|Fluxweed/i.test(icon)) return 'Herbologia';
        return 'Ofício';
    }

    function resolveBlipImageSrc(entry) {
        if (isDirectIconUrl(entry?.icon)) return String(entry.icon).trim();
        const key = resolveBlipIconKey(entry);
        const file = BLIP_ICON_FILES[key] || 'blip_landmark.png';
        return `fw://resources/viccs-ui/ui/assets/maps/blips/${file}`;
    }

    function applyHouseTheme(house) {
        const clean = String(house || '').trim().toLowerCase();
        const valid = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(clean)
            ? clean
            : 'gryffindor';
        state.playerHouse = valid;
        try {
            if (typeof document?.documentElement?.setAttribute === 'function') {
                document.documentElement.setAttribute('data-house-theme', valid);
            }
            const emblem = $('wm-house-emblem');
            if (emblem) {
                emblem.src = global.ViccsOrnaments?.houseEmblemUrl
                    ? global.ViccsOrnaments.houseEmblemUrl(house)
                    : (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(String(house || '').trim().toLowerCase())
                        ? `fw://resources/viccs-ui/ui/assets/emblemas/${String(house).trim().toLowerCase()}.png`
                        : 'fw://resources/viccs-ui/ui/assets/seals/hogwarts-crest.png');
            }
        } catch (_) { }
    }

    function initOrnaments() {
        try {
            if (!global.ViccsOrnaments) return;
            global.ViccsOrnaments.injectFrameCorners?.($('wm-shell'));
            global.ViccsOrnaments.injectFrameCorners?.($('wm-inspector'));
            const divHost = $('wm-divider-host');
            if (divHost && typeof divHost.appendChild === 'function' && global.ViccsOrnaments.createDivider) {
                divHost.innerHTML = '';
                divHost.appendChild(global.ViccsOrnaments.createDivider());
            }
        } catch (_) { }
    }

    function emitGame(eventName, payload = {}) {
        const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
        try {
            if (typeof global.callEvent === 'function') {
                global.callEvent(eventName, serialized);
                return;
            }
            if (global.hmp && typeof global.hmp.emit === 'function') {
                global.hmp.emit(eventName, serialized);
            }
        } catch (_) { }
    }

    function onGame(eventName, fn) {
        try {
            if (typeof global.addEventListener === 'function') {
                global.addEventListener(eventName, (ev) => {
                    const detail = ev && 'detail' in ev ? ev.detail : ev;
                    fn(detail);
                });
            }
            if (global.hmp && typeof global.hmp.on === 'function') {
                global.hmp.on(eventName, fn);
            }
        } catch (_) { }
    }

    function parseJson(raw, fallback = null) {
        if (raw && typeof raw === 'object') return raw;
        if (typeof raw !== 'string') return fallback;
        try {
            return JSON.parse(raw);
        } catch (_) {
            return fallback;
        }
    }

    function preloadMapImages() {
        if (typeof Image !== 'function') return;
        const specs = typeof Proj.getVisibleMaps === 'function'
            ? Proj.getVisibleMaps()
            : Object.values(Proj.WORLD_MAPS || {}).filter((s) => s && !s.isTacticalGrid && !s.hidden);
        const cache = getTileCache();
        for (const spec of specs) {
            if (!spec || !spec.id) continue;
            const key = spec.id;
            const pyramid = resolveActiveTilePyramid(spec, 'all');
            if (pyramid && cache) {
                // Only preload base z=0 tiles — never download the full 4K legacy JPG eagerly
                TileLayer.preloadBaseLevel(cache, key, pyramid);
            } else if (spec.image && (!state.images[key] || state.images[key].src !== spec.image)) {
                const img = new Image();
                img.onload = () => { if (state.open) draw(); };
                img.src = spec.image;
                state.images[key] = img;
            }
            if (spec.floorImages) {
                for (const [fk, fSrc] of Object.entries(spec.floorImages)) {
                    if (!fSrc || fk === 'all') continue;
                    const fKey = `${key}:${fk}`;
                    const fPyramid = resolveActiveTilePyramid(spec, fk);
                    if (fPyramid && cache) {
                        TileLayer.preloadBaseLevel(cache, fKey, fPyramid);
                        continue;
                    }
                    if (state.images[fKey] && state.images[fKey].src === fSrc) continue;
                    const fImg = new Image();
                    fImg.onload = () => { if (state.open) draw(); };
                    fImg.src = fSrc;
                    state.images[fKey] = fImg;
                }
            }
        }
        for (const [cat, file] of Object.entries(BLIP_ICON_FILES)) {
            if (state.blipImages[cat]) continue;
            const bImg = new Image();
            bImg.onload = () => { if (state.open) draw(); };
            bImg.src = `fw://resources/viccs-ui/ui/assets/maps/blips/${file}`;
            state.blipImages[cat] = bImg;
        }
    }

    function syncRegionTabsFromConfig() {
        const tabsEl = $('wm-region-tabs');
        if (!tabsEl || typeof Proj.getVisibleMaps !== 'function') return;
        const visibleSpecs = Proj.getVisibleMaps();
        const existingBtns = typeof tabsEl.querySelectorAll === 'function'
            ? [...tabsEl.querySelectorAll('.wm-region-btn')]
            : [];
        const existingById = new Map(existingBtns.map((b) => [b.dataset?.mapId, b]));
        for (const spec of visibleSpecs) {
            if (!spec || !spec.id) continue;
            let btn = existingById.get(spec.id);
            if (!btn && typeof document?.createElement === 'function' && typeof tabsEl.appendChild === 'function') {
                btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'wm-region-btn';
                btn.dataset.mapId = spec.id;
                btn.textContent = spec.navLabel || spec.label || spec.id;
                btn.addEventListener('click', () => setMapRegion(spec.id, false));
                tabsEl.appendChild(btn);
            } else if (btn && spec.navLabel) {
                btn.textContent = spec.navLabel;
            }
        }
    }

    function getCurrentMapSpec() {
        return Proj.getMapSpec(state.mapId);
    }

    function getAnchorForCurrentMap() {
        return null;
    }

    function isWithinCurrentMapBounds(pos) {
        const spec = getCurrentMapSpec();
        if (!spec || spec.isTacticalGrid || !pos) return true;
        const uv = Proj.projectWorldToUV(pos.x, pos.y, spec);
        return uv.u >= -0.02 && uv.u <= 1.02 && uv.v >= -0.02 && uv.v <= 1.02;
    }

    function matchesCurrentMapView(entry) {
        if (!entry?.position) return false;
        const entryMapId = entry.mapId || Proj.resolveMapId(entry.areaId || state.playerAreaId, entry.position, { detail: true });
        if (state.mapId === 'tactical_grid') {
            return entryMapId === 'tactical_grid' || (entry.areaId && entry.areaId === state.playerAreaId);
        }
        if (state.mapId === 'hogwarts') {
            const inCastle = entryMapId === 'hogwarts' || Proj.inMapGeofence(entry.position, 'hogwarts');
            if (!inCastle || !isWithinCurrentMapBounds(entry.position)) return false;
            if (state.floor && state.floor !== 'all' && entry.floor && entry.sourceType !== 'quest' && entry.category !== 'quest') {
                return entry.floor === state.floor;
            }
            return true;
        }
        if (state.mapId === 'hogsmeade') {
            return (entryMapId === 'hogsmeade' || (Proj.isOverlandFamily(entryMapId) && Proj.inMapGeofence(entry.position, 'hogsmeade')))
                && isWithinCurrentMapBounds(entry.position);
        }
        if (state.mapId === 'overland') {
            return Proj.isOverlandFamily(entryMapId) && isWithinCurrentMapBounds(entry.position);
        }
        return entryMapId === state.mapId && isWithinCurrentMapBounds(entry.position);
    }

    function collectBlipsForCurrentMap() {
        const list = [];
        const cfg = state.config || {};
        const addItem = (entry, sourceType) => {
            if (!matchesCurrentMapView(entry)) return;
            const semanticCat = resolveBlipCategory(entry);
            // Protege nós de ofícios não descobertos contra vazamento no radar global
            if ((semanticCat === 'nodes' || semanticCat === 'lifeskill' || entry?.requiresDiscovery) && (entry?.nodeId || entry?.requiresDiscovery) && !entry?.alwaysVisible) {
                if (!state.discoveredNodeIds) return;
                const key = String(entry.nodeId || entry.id || '').trim();
                if (!key || !state.discoveredNodeIds.has(key)) return;
            }
            list.push({
                ...entry,
                sourceType,
                category: semanticCat,
                mapId: state.mapId,
            });
        };

        if (cfg.showQuests !== false) {
            for (const q of state.sources.quests) addItem(q, 'quest');
        }
        if (cfg.showNpcs !== false) {
            for (const n of state.sources.npcs) addItem(n, 'npc');
        }
        if (state.waypoint) {
            addItem({
                id: '__waypoint__',
                category: 'waypoint',
                icon: 'waypoint',
                color: '#d946ef',
                label: state.waypoint.label || 'Marcador Pessoal',
                description: 'Rota definida manualmente no mapa.',
                mapId: state.waypoint.mapId,
                areaId: state.waypoint.areaId,
                position: state.waypoint.position,
                priority: 100,
            }, 'waypoint');
        }
        if (cfg.showCustomBlips !== false) {
            for (const c of state.sources.custom) addItem(c, 'admin');
        }
        if (cfg.showLocations !== false) {
            for (const l of state.sources.locations) addItem(l, 'location');
        }
        if (cfg.showNativeMapIcons === true) {
            for (const n of state.sources.native) addItem(n, 'native');
        }
        for (const p of state.sources.players) addItem(p, 'player');

        list.sort((a, b) => (b.priority || 0) - (a.priority || 0));
        return list;
    }

    function matchesFilter(blip, catFilter, searchStr) {
        if (blip.id !== '__waypoint__' && state.hiddenCategories && state.hiddenCategories.has(blip.category)) {
            return false;
        }
        if (catFilter && catFilter !== 'all') {
            if (blip.category !== catFilter) return false;
        }
        if (searchStr) {
            const hay = `${blip.label || ''} ${blip.description || ''} ${blip.areaId || ''} ${CATEGORY_LABELS[blip.category] || ''}`.toLowerCase();
            if (!hay.includes(searchStr)) return false;
        }
        return true;
    }

    function updateFilterCounts(allForMap) {
        const counts = {
            all: allForMap.length,
            quest: 0,
            npc: 0,
            shop: 0,
            bank: 0,
            mail: 0,
            travel: 0,
            landmark: 0,
            danger: 0,
            house: 0,
            magic: 0,
            potion: 0,
            lifeskill: 0,
            nodes: 0,
            player: 0,
        };
        for (const b of allForMap) {
            if (counts[b.category] !== undefined) counts[b.category]++;
        }
        for (const [k, v] of Object.entries(counts)) {
            const el = $(`wm-cnt-${k}`);
            if (el) el.textContent = String(v);
        }
        for (const k of PAPER_LEGEND_CATS) {
            const lEl = $(`wm-lcnt-${k}`);
            if (lEl) lEl.textContent = String(counts[k] || 0);
        }
        const legendButtons = typeof document?.querySelectorAll === 'function'
            ? document.querySelectorAll('.wm-paper-legend-item')
            : [];
        legendButtons.forEach((btn) => {
            const cat = btn.dataset?.legendCat;
            const hidden = Boolean(cat && state.hiddenCategories?.has(cat));
            btn.classList?.toggle('is-off', hidden);
            if (typeof btn.setAttribute === 'function') {
                btn.setAttribute('aria-pressed', hidden ? 'false' : 'true');
            }
        });
    }

    function formatDist(pos) {
        if (!state.playerPos || !pos) return '';
        const sameSpace = Proj.isSameWorldSpace
            ? Proj.isSameWorldSpace(state.playerAreaId, state.mapId)
            : (Proj.resolveMapId(state.playerAreaId) === state.mapId);
        if (!sameSpace) return '';
        const info = Proj.computeBearingInfo(state.playerPos, pos, getCurrentMapSpec());
        if (!info || info.meters === null) return '';
        return `${info.meters} m · ${info.cardinal}`;
    }

    function renderLegendAndInspector() {
        const allForMap = collectBlipsForCurrentMap();
        updateFilterCounts(allForMap);

        const searchStr = String(state.search || '').trim().toLowerCase();
        const filtered = allForMap.filter((b) => matchesFilter(b, state.category, searchStr));

        const listEl = $('wm-legend-list');
        if (listEl) {
            listEl.innerHTML = '';
            if (filtered.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'wm-legend-empty';
                empty.textContent = 'Nenhum marcador encontrado nesta região ou filtro.';
                listEl.appendChild(empty);
            } else {
                const frag = document.createDocumentFragment();
                for (const blip of filtered) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `wm-legend-item${state.selectedId === blip.id ? ' selected' : ''}`;

                    const dot = document.createElement('span');
                    dot.className = 'wm-legend-dot';
                    if (blip.id === '__waypoint__' || blip.category === 'player' || (blip.category === 'npc' && !isDirectIconUrl(blip.icon) && !BLIP_ICON_FILES[resolveBlipIconKey(blip)])) {
                        dot.style.background = blip.color || '#6D1B2A';
                        dot.style.border = `1.5px solid ${blip.borderColor || '#D89B35'}`;
                        dot.style.color = '#F5D276';
                        dot.textContent = GLYPH_MAP[blip.icon] || GLYPH_MAP[blip.category] || 'o';
                    } else if (typeof document.createElement === 'function') {
                        const img = document.createElement('img');
                        img.src = resolveBlipImageSrc(blip);
                        img.alt = '';
                        img.onerror = () => {
                            img.remove();
                            dot.style.background = blip.color || '#d4af37';
                            dot.textContent = GLYPH_MAP[blip.icon] || GLYPH_MAP[blip.category] || 'L';
                        };
                        dot.appendChild(img);
                    } else {
                        dot.style.background = blip.color || '#d4af37';
                        dot.textContent = GLYPH_MAP[blip.icon] || GLYPH_MAP[blip.category] || 'L';
                    }

                    const info = document.createElement('div');
                    info.className = 'wm-legend-info';
                    const nm = document.createElement('div');
                    nm.className = 'wm-legend-name';
                    nm.textContent = blip.label || blip.id;
                    const sub = document.createElement('div');
                    sub.className = 'wm-legend-sub';
                    if (blip.category === 'npc') {
                        sub.textContent = blip.npcRole || 'NPC do Mundo';
                    } else if (blip.category === 'nodes') {
                        const skillLabel = formatNodeSkillLabel(blip);
                        sub.textContent = blip.tierLabel ? `${skillLabel} · ${blip.tierLabel}` : skillLabel;
                    } else {
                        sub.textContent = CATEGORY_LABELS[blip.category] || 'Marco';
                    }
                    info.append(nm, sub);

                    const dist = document.createElement('span');
                    dist.className = 'wm-legend-dist';
                    dist.textContent = formatDist(blip.position);

                    btn.append(dot, info, dist);
                    btn.addEventListener('click', () => {
                        state.selectedId = blip.id;
                        focusOnPosition(blip.position, Math.max(state.camera.zoom, 2.0));
                        renderLegendAndInspector();
                        draw();
                    });
                    frag.appendChild(btn);
                }
                listEl.appendChild(frag);
            }
        }

        const wpPill = $('wm-waypoint-pill');
        const wpText = $('wm-waypoint-text');
        if (wpPill && wpText) {
            if (state.waypoint) {
                const d = formatDist(state.waypoint.position);
                const lbl = String(state.waypoint.label || '').trim();
                wpText.textContent = d
                    ? (lbl ? `Rota · ${lbl} · ${d}` : `Rota · ${d}`)
                    : (lbl || 'Rota ativa');
                wpPill.classList.remove('hidden');
            } else {
                wpPill.classList.add('hidden');
            }
        }

        const insp = $('wm-inspector');
        const selected = allForMap.find((b) => b.id === state.selectedId) || null;
        if (insp) {
            if (!selected) {
                insp.classList.add('hidden');
            } else {
                insp.classList.remove('hidden');
                const inspIcon = $('wm-insp-icon');
                if (inspIcon) {
                    const inspKey = resolveBlipIconKey(selected);
                    const hasDirect = isDirectIconUrl(selected.icon);
                    if (selected.id === '__waypoint__' || selected.category === 'player' || (!hasDirect && !BLIP_ICON_FILES[inspKey])) {
                        inspIcon.classList.add('hidden');
                    } else {
                        inspIcon.onerror = () => inspIcon.classList.add('hidden');
                        inspIcon.src = resolveBlipImageSrc(selected);
                        inspIcon.classList.remove('hidden');
                    }
                }
                if ($('wm-insp-cat')) {
                    if (selected.category === 'npc') {
                        $('wm-insp-cat').textContent = `NPC · ${selected.npcRole || 'Personagem'}`;
                    } else if (selected.category === 'nodes') {
                        $('wm-insp-cat').textContent = `Nó Descoberto · ${formatNodeSkillLabel(selected)}`;
                    } else {
                        $('wm-insp-cat').textContent = CATEGORY_LABELS[selected.category] || 'Marco';
                    }
                }
                if ($('wm-insp-title')) $('wm-insp-title').textContent = selected.label || selected.id;
                if ($('wm-insp-desc')) {
                    if (selected.description) {
                        $('wm-insp-desc').textContent = selected.description;
                    } else if (selected.category === 'nodes') {
                        const skillLabel = formatNodeSkillLabel(selected);
                        $('wm-insp-desc').textContent = `Nó de ${skillLabel} descoberto${selected.procedural ? ' (Silvestre)' : ''}.`;
                    } else {
                        $('wm-insp-desc').textContent = 'Localização oficial no mundo bruxo.';
                    }
                }
                const dist = formatDist(selected.position);
                const coords = `X: ${Math.round(selected.position.x)} · Y: ${Math.round(selected.position.y)}`;
                const metaParts = [];
                if (selected.category === 'nodes' && selected.tierLabel) metaParts.push(selected.tierLabel);
                if (dist) metaParts.push(dist);
                metaParts.push(coords);
                if ($('wm-insp-meta')) $('wm-insp-meta').textContent = metaParts.join(' · ');

                const routeBtn = $('wm-insp-route');
                if (routeBtn) {
                    const isSameWp = selected.id === '__waypoint__';
                    routeBtn.textContent = isSameWp ? 'Remover Rota' : 'Marcar Rota';
                }
                const tpBtn = $('wm-insp-teleport');
                if (tpBtn) {
                    tpBtn.classList.toggle('hidden', !state.isStaff);
                }
            }
        }
    }

    function getMapDrawBox() {
        const spec = getCurrentMapSpec();
        const aspect = Number(spec?.aspect) || 1;
        if (!canvas) {
            return { drawW: 600 * aspect, drawH: 600, size: 600 * aspect, ox: 0, oy: 0, width: 600, height: 600 };
        }
        const w = canvas.clientWidth || canvas.width || 800;
        const h = canvas.clientHeight || canvas.height || 600;
        const fitH = Math.min((w * 0.94) / aspect, h * 0.94);
        const drawH = fitH * state.camera.zoom;
        const drawW = drawH * aspect;
        const ox = (w / 2) - state.camera.centerU * drawW;
        const oy = (h / 2) - state.camera.centerV * drawH;
        return { drawW, drawH, size: drawW, ox, oy, width: w, height: h };
    }

    function focusOnPosition(pos, nextZoom = null) {
        if (!pos) return;
        const uv = Proj.projectWorldToUV(pos.x, pos.y, getCurrentMapSpec(), getAnchorForCurrentMap());
        state.camera.centerU = uv.clampedU;
        state.camera.centerV = uv.clampedV;
        if (Number.isFinite(Number(nextZoom))) {
            state.camera.zoom = Math.max(0.6, Math.min(6.5, Number(nextZoom)));
        }
    }

    function resetCameraView(centerOnPlayer = false) {
        const sameSpace = state.playerPos && (Proj.isSameWorldSpace
            ? Proj.isSameWorldSpace(state.playerAreaId, state.mapId)
            : (Proj.resolveMapId(state.playerAreaId, state.playerPos) === state.mapId));
        if (centerOnPlayer && sameSpace) {
            const defZoom = state.mapId === 'overland' ? 1.55 : (state.mapId === 'diagon_alley' ? 1.35 : 1.75);
            focusOnPosition(state.playerPos, defZoom);
            return;
        }
        state.camera.centerU = 0.5;
        state.camera.centerV = 0.5;
        state.camera.zoom = 1.0;
    }

    function drawMarkerShape(x, y, blip, isSelected, isHovered) {
        const iconKey = resolveBlipIconKey(blip);
        const directSprite = (blip.id !== '__waypoint__' && blip.category !== 'player' && isDirectIconUrl(blip.icon))
            ? getDirectIconImage(blip.icon)
            : null;
        const fallbackSprite = (blip.id !== '__waypoint__' && blip.category !== 'player') ? state.blipImages[iconKey] : null;
        const baseRadius = isSelected ? 15 : (isHovered ? 13.5 : (blip.category === 'quest' ? 13 : (blip.category === 'nodes' ? 12.5 : 11.5)));
        const fill = blip.color || '#d4af37';

        ctx.save();
        ctx.translate(x, y);

        if (blip.category === 'quest' || blip.id === '__waypoint__') {
            ctx.beginPath();
            ctx.arc(0, 0, baseRadius + 5, 0, Math.PI * 2);
            ctx.strokeStyle = fill;
            ctx.globalAlpha = 0.4;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.globalAlpha = 1;
        }

        if (isSelected || isHovered) {
            ctx.beginPath();
            ctx.arc(0, 0, baseRadius + 3.5, 0, Math.PI * 2);
            ctx.strokeStyle = '#fff5d6';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        if (directSprite && !directSprite._failed && directSprite.complete && directSprite.naturalWidth > 0 && typeof ctx.drawImage === 'function') {
            const innerR = Math.max(4, baseRadius - 1.2);
            const drawSz = innerR * 1.92;
            ctx.beginPath();
            ctx.arc(0, 0, baseRadius, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(10, 8, 8, 0.92)';
            ctx.fill();
            ctx.save();
            if (typeof ctx.clip === 'function') {
                ctx.beginPath();
                ctx.arc(0, 0, innerR, 0, Math.PI * 2);
                ctx.clip();
            }
            ctx.drawImage(directSprite, -drawSz / 2, -drawSz / 2, drawSz, drawSz);
            ctx.restore();
            ctx.beginPath();
            ctx.arc(0, 0, baseRadius, 0, Math.PI * 2);
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = fill;
            ctx.stroke();
            ctx.restore();
            return baseRadius;
        }

        if (fallbackSprite && fallbackSprite.complete && fallbackSprite.naturalWidth > 0 && typeof ctx.drawImage === 'function') {
            const clipR = baseRadius * 0.98;
            const drawSz = clipR * 2.04;
            ctx.beginPath();
            ctx.arc(0, 0, clipR, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(10, 8, 8, 0.78)';
            ctx.fill();
            ctx.save();
            if (typeof ctx.clip === 'function') {
                ctx.beginPath();
                ctx.arc(0, 0, clipR, 0, Math.PI * 2);
                ctx.clip();
            }
            ctx.drawImage(fallbackSprite, -drawSz / 2, -drawSz / 2, drawSz, drawSz);
            ctx.restore();
            ctx.restore();
            return baseRadius;
        }

        const radius = isSelected ? 12 : (isHovered ? 11 : 9.5);
        if (blip.category === 'quest') {
            ctx.beginPath();
            ctx.moveTo(0, -radius - 1);
            ctx.lineTo(radius + 1, 0);
            ctx.lineTo(0, radius + 1);
            ctx.lineTo(-radius - 1, 0);
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = '#0A0808';
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.lineWidth = 1.9;
            ctx.strokeStyle = blip.borderColor || (blip.category === 'npc' ? '#D89B35' : '#0A0808');
            ctx.stroke();
        }

        const glyph = GLYPH_MAP[blip.icon] || GLYPH_MAP[blip.category] || 'L';
        ctx.fillStyle = '#0A0808';
        ctx.font = `700 ${Math.round(radius * 1.1)}px Segoe UI, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, 0, 0.5);

        ctx.restore();
        return radius;
    }

    function updateScaleBar(box) {
        const spec = getCurrentMapSpec();
        const cmPerPx = (spec.worldWidthCm || 18000) / Math.max(1, box.size);
        const metersFor80Px = (80 * cmPerPx) / 100;
        const niceSteps = [10, 25, 50, 100, 200, 350, 500, 1000];
        let chosen = niceSteps[niceSteps.length - 1];
        for (const s of niceSteps) {
            if (s >= metersFor80Px * 0.7) {
                chosen = s;
                break;
            }
        }
        const barPx = Math.max(28, Math.min(130, Math.round((chosen * 100) / cmPerPx)));
        const lineEl = $('wm-scale-line');
        const lblEl = $('wm-scale-label');
        if (lineEl) lineEl.style.width = `${barPx}px`;
        if (lblEl) lblEl.textContent = `${chosen} m`;
    }

    function resolveZoneStrokeColor(zone) {
        const explicit = String(zone?.color || '').trim();
        if (explicit) return explicit;
        const cat = String(zone?.category || 'safe').trim().toLowerCase();
        return ZONE_DEFAULT_COLORS[cat] || '#8E2428';
    }

    function getZoneBoxCorners(center, length, width, headingDeg = 0) {
        const cx = Number(center?.x) || 0;
        const cy = Number(center?.y) || 0;
        const hl = Math.max(10, Number(length) || 200) * 0.5;
        const hw = Math.max(10, Number(width) || 200) * 0.5;
        const rad = (Number(headingDeg) || 0) * (Math.PI / 180);
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        return [
            { x: cx + (-hl * cos) - (-hw * sin), y: cy + (-hl * sin) + (-hw * cos) },
            { x: cx + (hl * cos) - (-hw * sin), y: cy + (hl * sin) + (-hw * cos) },
            { x: cx + (hl * cos) - (hw * sin), y: cy + (hl * sin) + (hw * cos) },
            { x: cx + (-hl * cos) - (hw * sin), y: cy + (-hl * sin) + (hw * cos) },
        ];
    }

    function matchesCurrentMapZone(zone) {
        if (!zone || typeof zone !== 'object') return false;
        const shape = String(zone.shape || zone.kind || zone.type || 'polygon').trim().toLowerCase();
        const refPos = zone.center
            || (Array.isArray(zone.points) && zone.points[0] ? zone.points[0] : null);
        if (!refPos || !Number.isFinite(Number(refPos.x)) || !Number.isFinite(Number(refPos.y))) return false;
        if (shape === 'polygon' && (!Array.isArray(zone.points) || zone.points.length < 3)) return false;
        if ((shape === 'circle' || shape === 'sphere') && !(Number(zone.radius ?? zone.radiusCm) > 0)) return false;
        const zoneMapId = zone.mapId || Proj.resolveMapId(zone.areaId || state.playerAreaId, refPos, { detail: true });
        if (state.mapId === 'tactical_grid') {
            return zoneMapId === 'tactical_grid' || (zone.areaId && zone.areaId === state.playerAreaId);
        }
        if (state.mapId === 'hogwarts') {
            return (zoneMapId === 'hogwarts' || Proj.inMapGeofence(refPos, 'hogwarts')) && isWithinCurrentMapBounds(refPos);
        }
        if (state.mapId === 'hogsmeade') {
            return (zoneMapId === 'hogsmeade' || (Proj.isOverlandFamily(zoneMapId) && Proj.inMapGeofence(refPos, 'hogsmeade')))
                && isWithinCurrentMapBounds(refPos);
        }
        if (state.mapId === 'overland') {
            return Proj.isOverlandFamily(zoneMapId) && isWithinCurrentMapBounds(refPos);
        }
        return zoneMapId === state.mapId && isWithinCurrentMapBounds(refPos);
    }

    function drawZonesOverlay(box, spec, anchor, cssW, cssH) {
        if (state.config?.showZones === false) return 0;
        const zones = Array.isArray(state.sources.zones) ? state.sources.zones : [];
        if (!zones.length) return 0;

        let rendered = 0;
        for (const zone of zones) {
            if (!matchesCurrentMapZone(zone)) continue;
            const rawShape = String(zone.shape || zone.kind || zone.type || 'polygon').trim().toLowerCase();
            const shape = (rawShape === 'sphere' || rawShape === 'circle' || rawShape === 'cylinder')
                ? 'circle'
                : (rawShape === 'box' || rawShape === 'rect' || rawShape === 'rectangle' ? 'box' : 'polygon');
            const color = resolveZoneStrokeColor(zone);
            const isDanger = zone.category === 'danger' || zone.category === 'dangerous' || zone.category === 'lethal';
            let labelX = 0;
            let labelY = 0;
            let maxDim = 0;

            ctx.save();
            if (shape === 'circle') {
                const uv = Proj.projectWorldToUV(zone.center.x, zone.center.y, spec, anchor);
                const cx = box.ox + uv.u * box.drawW;
                const cy = box.oy + uv.v * box.drawH;
                const radCm = Number(zone.radius ?? zone.radiusCm) || 0;
                const radPx = Math.max(8, (radCm / (spec.worldWidthCm || 18000)) * box.drawW);
                if (cx + radPx < -40 || cy + radPx < -40 || cx - radPx > cssW + 40 || cy - radPx > cssH + 40) {
                    ctx.restore();
                    continue;
                }
                ctx.beginPath();
                ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.globalAlpha = isDanger ? 0.14 : 0.10;
                ctx.fill();
                ctx.globalAlpha = isDanger ? 0.86 : 0.72;
                ctx.lineWidth = isDanger ? 2.1 : 1.7;
                ctx.setLineDash([7, 5]);
                ctx.strokeStyle = color;
                ctx.stroke();
                labelX = cx;
                labelY = cy;
                maxDim = radPx * 2;
            } else {
                const worldPts = shape === 'box'
                    ? getZoneBoxCorners(zone.center, zone.length, zone.width, zone.heading)
                    : zone.points;
                if (!Array.isArray(worldPts) || worldPts.length < 3) {
                    ctx.restore();
                    continue;
                }
                let minX = Infinity;
                let maxX = -Infinity;
                let minY = Infinity;
                let maxY = -Infinity;
                let sumX = 0;
                let sumY = 0;
                const screenPts = worldPts.map((pt) => {
                    const uv = Proj.projectWorldToUV(pt.x, pt.y, spec, anchor);
                    const sx = box.ox + uv.u * box.drawW;
                    const sy = box.oy + uv.v * box.drawH;
                    if (sx < minX) minX = sx;
                    if (sx > maxX) maxX = sx;
                    if (sy < minY) minY = sy;
                    if (sy > maxY) maxY = sy;
                    sumX += sx;
                    sumY += sy;
                    return { x: sx, y: sy };
                });
                if (maxX < -40 || maxY < -40 || minX > cssW + 40 || minY > cssH + 40) {
                    ctx.restore();
                    continue;
                }
                ctx.beginPath();
                ctx.moveTo(screenPts[0].x, screenPts[0].y);
                for (let i = 1; i < screenPts.length; i += 1) {
                    ctx.lineTo(screenPts[i].x, screenPts[i].y);
                }
                ctx.closePath();
                ctx.fillStyle = color;
                ctx.globalAlpha = isDanger ? 0.22 : 0.10;
                ctx.fill();
                ctx.globalAlpha = isDanger ? 0.92 : 0.72;
                ctx.lineWidth = isDanger ? 2.5 : 1.7;
                ctx.setLineDash([8, 5]);
                ctx.strokeStyle = color;
                ctx.stroke();
                labelX = sumX / screenPts.length;
                labelY = sumY / screenPts.length;
                maxDim = Math.max(maxX - minX, maxY - minY);
            }
            ctx.restore();

            // Progressive disclosure: zoom distante mostra regiões maiores; zoom próximo revela subáreas
            const title = String(zone.name || zone.label || '').trim().toUpperCase();
            const showZoneTitle = title && (
                state.camera.zoom >= 1.35
                || maxDim >= 82
                || (isDanger && maxDim >= 42)
            );
            if (showZoneTitle) {
                const fontSize = Math.max(10, Math.min(14, Math.round(10 + state.camera.zoom * 1.15)));
                ctx.save();
                ctx.font = `700 ${fontSize}px "Cinzel", Georgia, serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.lineWidth = 3.5;
                ctx.strokeStyle = 'rgba(244, 231, 198, 0.90)';
                ctx.strokeText(title, labelX, labelY);
                ctx.fillStyle = isDanger ? '#5D1518' : '#351F10';
                ctx.fillText(title, labelX, labelY);
                if (state.camera.zoom >= 1.85 && zone.subtitle) {
                    ctx.font = 'italic 600 10.5px "EB Garamond", Georgia, serif';
                    ctx.lineWidth = 2.8;
                    ctx.strokeStyle = 'rgba(244, 231, 198, 0.86)';
                    ctx.strokeText(String(zone.subtitle), labelX, labelY + fontSize + 3);
                    ctx.fillStyle = '#4A2B18';
                    ctx.fillText(String(zone.subtitle), labelX, labelY + fontSize + 3);
                }
                ctx.restore();
            }

            rendered += 1;
        }
        return rendered;
    }

    function draw() {
        if (!canvas || !ctx || !state.open) return;
        const dpr = Math.max(1, Math.min(2, global.devicePixelRatio || 1));
        const cssW = canvas.clientWidth || 800;
        const cssH = canvas.clientHeight || 600;
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
            canvas.width = Math.round(cssW * dpr);
            canvas.height = Math.round(cssH * dpr);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#0A0808';
        ctx.fillRect(0, 0, cssW, cssH);

        const box = getMapDrawBox();
        const spec = getCurrentMapSpec();
        const anchor = getAnchorForCurrentMap();
        const activeFloor = spec.id === 'hogwarts' && state.floor && state.floor !== 'all' ? state.floor : 'all';
        const imgKey = activeFloor !== 'all' ? `${spec.id}:${activeFloor}` : spec.id;
        const img = state.images[imgKey] || state.images[spec.id] || null;
        const tilePyramid = resolveActiveTilePyramid(spec, activeFloor);
        const tileCache = tilePyramid ? getTileCache() : null;

        // Papel cartográfico dentro da moldura dourada do sistema VICCS
        ctx.save();
        if (typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
            ctx.beginPath();
            ctx.rect(box.ox, box.oy, box.drawW, box.drawH);
            ctx.clip();
        }

        let mapDrawn = false;
        if (tilePyramid && tileCache) {
            const tileResult = TileLayer.drawTiledMap(ctx, {
                cache: tileCache,
                mapKey: imgKey,
                pyramid: tilePyramid,
                box,
                viewportW: cssW,
                viewportH: cssH,
                dpr,
                fallbackImage: img,
                prefetchRing: 1,
            });
            mapDrawn = tileResult.drawnTargetTiles > 0 || tileResult.fallbackUsed;
            if (!mapDrawn) {
                ctx.fillStyle = '#18140d';
                ctx.fillRect(box.ox, box.oy, box.drawW, box.drawH);
            }
        } else if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, box.ox, box.oy, box.drawW, box.drawH);
            mapDrawn = true;
        } else {
            ctx.fillStyle = '#18140d';
            ctx.fillRect(box.ox, box.oy, box.drawW, box.drawH);
        }

        if (spec.isTacticalGrid || !mapDrawn) {
            ctx.strokeStyle = 'rgba(216, 155, 53, 0.16)';
            ctx.lineWidth = 1;
            const cells = 12;
            for (let i = 0; i <= cells; i++) {
                const gx = box.ox + (box.drawW * i) / cells;
                const gy = box.oy + (box.drawH * i) / cells;
                ctx.beginPath();
                ctx.moveTo(gx, box.oy);
                ctx.lineTo(gx, box.oy + box.drawH);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(box.ox, gy);
                ctx.lineTo(box.ox + box.drawW, gy);
                ctx.stroke();
            }
        }

        // Grade cartográfica sutil
        ctx.strokeStyle = 'rgba(34, 24, 12, 0.12)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 6; i++) {
            const gx = box.ox + (box.drawW * i) / 6;
            const gy = box.oy + (box.drawH * i) / 6;
            ctx.beginPath();
            ctx.moveTo(gx, box.oy);
            ctx.lineTo(gx, box.oy + box.drawH);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(box.ox, gy);
            ctx.lineTo(box.ox + box.drawW, gy);
            ctx.stroke();
        }

        // Vinheta quente de pergaminho sobre a folha de mapa
        if (typeof ctx.createRadialGradient === 'function') {
            const vcx = box.ox + box.drawW * 0.5;
            const vcy = box.oy + box.drawH * 0.5;
            const vr = Math.max(box.drawW, box.drawH) * 0.68;
            const grad = ctx.createRadialGradient(vcx, vcy, vr * 0.42, vcx, vcy, vr);
            grad.addColorStop(0, 'rgba(245, 228, 188, 0)');
            grad.addColorStop(1, 'rgba(46, 26, 12, 0.34)');
            ctx.fillStyle = grad;
            ctx.fillRect(box.ox, box.oy, box.drawW, box.drawH);
        }
        ctx.restore();

        // Moldura dupla arcana em volta da folha de mapa
        ctx.strokeStyle = 'rgba(216, 155, 53, 0.62)';
        ctx.lineWidth = 2;
        ctx.strokeRect(box.ox, box.oy, box.drawW, box.drawH);
        ctx.strokeStyle = 'rgba(142, 36, 40, 0.32)';
        ctx.lineWidth = 1;
        ctx.strokeRect(box.ox - 5, box.oy - 5, box.drawW + 10, box.drawH + 10);

        // Nomes caligráficos sutis das regiões de Hogwarts Legacy em Terras Altas (1:1)
        // Progressive disclosure: em zoom distante destaca regiões principais sem poluir
        if (spec.id === 'overland' && Array.isArray(Proj.HIGHLAND_REGION_CENTERS)) {
            const majorOnly = state.camera.zoom < 1.25;
            const majorSet = new Set([
                'Floresta Proibida',
                'Vale de Hogsmeade',
                'Vale de Hogwarts',
                'Região de Feldcroft',
                'Costa de Poidsear',
                'Costa de Clagmar',
            ]);
            ctx.save();
            const rFont = Math.max(10.5, Math.min(13.5, Math.round(10 + state.camera.zoom * 1.1)));
            ctx.font = `700 ${rFont}px "Cinzel", Georgia, serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (const reg of Proj.HIGHLAND_REGION_CENTERS) {
                if (majorOnly && !majorSet.has(reg.label)) continue;
                const rUv = Proj.projectWorldToUV(reg.x, reg.y, spec);
                const rx = box.ox + rUv.u * box.drawW;
                const ry = box.oy + rUv.v * box.drawH;
                if (rx < -80 || ry < -20 || rx > cssW + 80 || ry > cssH + 20) continue;
                ctx.lineWidth = 3.2;
                ctx.strokeStyle = 'rgba(244, 231, 198, 0.86)';
                ctx.strokeText(reg.label.toUpperCase(), rx, ry);
                ctx.fillStyle = 'rgba(48, 22, 14, 0.90)';
                ctx.fillText(reg.label.toUpperCase(), rx, ry);
            }
            ctx.restore();
        }

        // 0. Zonas reais (viccs-zones) projetadas sobre o mapa medieval
        drawZonesOverlay(box, spec, anchor, cssW, cssH);

        const searchStr = String(state.search || '').trim().toLowerCase();
        const visibleBlips = collectBlipsForCurrentMap().filter((b) => matchesFilter(b, state.category, searchStr));

        // 1. Círculos de Raio (Área de Exploração / Evento)
        for (const blip of visibleBlips) {
            const radCm = Number(blip.radiusCm) || 0;
            if (radCm <= 0) continue;
            const uv = Proj.projectWorldToUV(blip.position.x, blip.position.y, spec, anchor);
            const sx = box.ox + uv.u * box.drawW;
            const sy = box.oy + uv.v * box.drawH;
            const radPx = (radCm / (spec.worldWidthCm || 18000)) * box.drawW;
            ctx.save();
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(8, radPx), 0, Math.PI * 2);
            ctx.fillStyle = blip.color || '#f5c451';
            ctx.globalAlpha = 0.16;
            ctx.fill();
            ctx.globalAlpha = 0.76;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = blip.color || '#f5c451';
            ctx.stroke();
            ctx.restore();
        }

        // 2. Linha de Rota para Missão / Waypoint se jogador estiver no mesmo espaço mundial
        const sameMapPlayer = state.playerPos && (Proj.isSameWorldSpace
            ? Proj.isSameWorldSpace(state.playerAreaId, state.mapId)
            : (Proj.resolveMapId(state.playerAreaId, state.playerPos) === state.mapId));
        if (sameMapPlayer) {
            const pUv = Proj.projectWorldToUV(state.playerPos.x, state.playerPos.y, spec, anchor);
            const px = box.ox + pUv.u * box.drawW;
            const py = box.oy + pUv.v * box.drawH;

            const routeTarget = state.waypoint?.position
                ? { pos: state.waypoint.position, color: '#e879f9' }
                : (state.sources.quests[0]?.position ? { pos: state.sources.quests[0].position, color: '#f5c451' } : null);

            if (routeTarget) {
                const tUv = Proj.projectWorldToUV(routeTarget.pos.x, routeTarget.pos.y, spec, anchor);
                const tx = box.ox + tUv.u * box.drawW;
                const ty = box.oy + tUv.v * box.drawH;
                ctx.save();
                ctx.setLineDash([7, 5]);
                ctx.lineWidth = 2.4;
                ctx.strokeStyle = routeTarget.color;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(tx, ty);
                ctx.stroke();
                ctx.restore();
            }
        }

        // 3. Marcadores / Blips HL
        state.renderedPins = [];
        for (const blip of visibleBlips) {
            const uv = Proj.projectWorldToUV(blip.position.x, blip.position.y, spec, anchor);
            const sx = box.ox + uv.u * box.drawW;
            const sy = box.oy + uv.v * box.drawH;
            if (sx < -40 || sy < -40 || sx > cssW + 40 || sy > cssH + 40) continue;

            const isSel = state.selectedId === blip.id;
            const isHov = state.hoveredId === blip.id;
            const rad = drawMarkerShape(sx, sy, blip, isSel, isHov);
            state.renderedPins.push({ blip, x: sx, y: sy, r: rad + 6 });

            const showLabel = isSel
                || isHov
                || blip.category === 'quest'
                || (blip.category === 'nodes' && (state.category === 'nodes' || state.camera.zoom >= 1.35))
                || (blip.category === 'npc' && state.camera.zoom >= 1.2)
                || blip.sourceType === 'admin'
                || blip.id === '__waypoint__'
                || state.camera.zoom >= 1.65;
            if (showLabel) {
                const txt = String(blip.label || '');
                if (txt) {
                    ctx.save();
                    ctx.font = '600 11px "Cinzel", Georgia, serif';
                    const tw = Math.ceil(ctx.measureText(txt).width) + 16;
                    const lx = Math.max(8, Math.min(cssW - tw - 8, sx - tw / 2));
                    const ly = Math.max(8, sy - rad - 24);
                    ctx.fillStyle = 'rgba(10, 8, 8, 0.94)';
                    ctx.strokeStyle = isSel ? '#F5D276' : 'rgba(216, 155, 53, 0.45)';
                    ctx.lineWidth = 1;
                    ctx.fillRect(lx, ly, tw, 19);
                    ctx.strokeRect(lx, ly, tw, 19);
                    ctx.fillStyle = '#f3ede2';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(txt, lx + tw / 2, ly + 9.5);
                    ctx.restore();
                }
            }
        }

        // 4. Jogador Local (Seta Dourada)
        if (sameMapPlayer) {
            const pUv = Proj.projectWorldToUV(state.playerPos.x, state.playerPos.y, spec, anchor);
            const px = box.ox + pUv.u * box.drawW;
            const py = box.oy + pUv.v * box.drawH;
            const angDeg = Proj.yawToScreenDeg(state.playerYaw, spec);
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate((angDeg * Math.PI) / 180);

            ctx.beginPath();
            ctx.arc(0, 0, 15, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(245, 210, 118, 0.25)';
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.lineTo(7, 8);
            ctx.lineTo(0, 4);
            ctx.lineTo(-7, 8);
            ctx.closePath();
            ctx.fillStyle = '#fff5cf';
            ctx.fill();
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = '#0A0808';
            ctx.stroke();
            ctx.restore();
        }

        updateScaleBar(box);
    }

    function syncFloorBar() {
        const floorBar = $('wm-floor-bar');
        if (!floorBar) return;
        const isCastle = state.mapId === 'hogwarts';
        floorBar.classList.toggle('hidden', !isCastle);
        if (!isCastle) return;
        const playerFloor = (state.playerPos && Proj.inMapGeofence(state.playerPos, 'hogwarts') && Proj.resolveHogwartsFloor)
            ? Proj.resolveHogwartsFloor(state.playerPos.z)
            : null;
        floorBar.querySelectorAll('.wm-floor-btn').forEach((btn) => {
            const f = btn.dataset.floor || 'all';
            btn.classList.toggle('active', f === state.floor);
            btn.classList.toggle('is-here', Boolean(playerFloor && f === playerFloor));
        });
    }

    function setMapRegion(mapId, centerOnPlayer = false, floorOverride = null) {
        state.mapId = mapId;
        if (floorOverride) {
            state.floor = floorOverride;
        } else if (mapId === 'hogwarts' && centerOnPlayer && state.playerPos && Proj.inMapGeofence(state.playerPos, 'hogwarts') && Proj.resolveHogwartsFloor) {
            state.floor = Proj.resolveHogwartsFloor(state.playerPos.z);
        } else if (mapId !== 'hogwarts') {
            state.floor = 'all';
        }
        const spec = getCurrentMapSpec();
        if ($('wm-map-title')) $('wm-map-title').textContent = spec.label;

        const buttons = document.querySelectorAll('.wm-region-btn');
        const currentHere = Proj.resolveMapId(state.playerAreaId, state.playerPos, {
            detail: true,
            minimapState: state.minimapState,
            mapPath: state.playerMapPath,
        });
        for (const btn of buttons) {
            const id = btn.dataset.mapId;
            btn.classList.toggle('active', id === state.mapId);
            btn.classList.toggle('is-here', id === currentHere);
        }

        syncFloorBar();
        state.selectedId = null;
        resetCameraView(centerOnPlayer);
        renderLegendAndInspector();
        draw();
    }

    function screenToWorld(clientX, clientY) {
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        const box = getMapDrawBox();
        const u = (sx - box.ox) / Math.max(1, box.drawW);
        const v = (sy - box.oy) / Math.max(1, box.drawH);
        return {
            sx,
            sy,
            u,
            v,
            world: Proj.unprojectUVToWorld(u, v, getCurrentMapSpec(), getAnchorForCurrentMap()),
        };
    }

    function findPinAt(sx, sy) {
        for (let i = state.renderedPins.length - 1; i >= 0; i--) {
            const p = state.renderedPins[i];
            if (Math.hypot(sx - p.x, sy - p.y) <= p.r) {
                return p.blip;
            }
        }
        return null;
    }

    function setWaypoint(pos, label = 'Marcador Pessoal') {
        if (!pos) {
            state.waypoint = null;
            emitGame('viccs:ui:worldmap:waypoint:clear', {});
        } else {
            const areaId = state.mapId === 'diagon_alley'
                ? 'Sil_LondonDungeon_DungeonMap'
                : (Proj.isOverlandFamily(state.mapId) ? 'Overland' : state.playerAreaId);
            const wp = {
                mapId: state.mapId,
                areaId,
                label,
                position: { x: Number(pos.x), y: Number(pos.y), z: Number(pos.z) || 0 },
            };
            state.waypoint = wp;
            emitGame('viccs:ui:worldmap:waypoint:set', wp);
        }
        renderLegendAndInspector();
        draw();
    }

    function bindUiEvents() {
        $('wm-close-btn')?.addEventListener('click', () => emitGame('viccs:ui:worldmap:close', {}));
        $('wm-clear-wp-btn')?.addEventListener('click', () => setWaypoint(null));
        $('wm-insp-close')?.addEventListener('click', () => {
            state.selectedId = null;
            renderLegendAndInspector();
            draw();
        });
        $('wm-insp-route')?.addEventListener('click', () => {
            const all = collectBlipsForCurrentMap();
            const sel = all.find((b) => b.id === state.selectedId);
            if (!sel) return;
            if (sel.id === '__waypoint__') {
                setWaypoint(null);
            } else {
                setWaypoint(sel.position, sel.label || 'Destino');
            }
        });
        $('wm-insp-teleport')?.addEventListener('click', () => {
            if (!state.isStaff) return;
            const all = collectBlipsForCurrentMap();
            const sel = all.find((b) => b.id === state.selectedId);
            if (!sel?.position) return;
            emitGame('viccs:ui:worldmap:staffTeleport', {
                label: sel.label,
                areaId: sel.areaId,
                mapId: sel.mapId,
                position: sel.position,
            });
        });

        $('wm-sidebar-toggle')?.addEventListener('click', () => {
            const sb = $('wm-sidebar');
            const btn = $('wm-sidebar-toggle');
            if (!sb) return;
            const next = !sb.classList.contains('collapsed');
            sb.classList.toggle('collapsed', next);
            if (btn) btn.textContent = next ? '›' : '‹';
            setTimeout(() => draw(), 210);
        });

        $('wm-search')?.addEventListener('input', (e) => {
            state.search = String(e.target.value || '');
            renderLegendAndInspector();
            draw();
        });

        document.querySelectorAll('.wm-filter-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cat = btn.dataset.cat || 'all';
                state.category = cat;
                if (cat !== 'all' && state.hiddenCategories?.has(cat)) {
                    state.hiddenCategories.delete(cat);
                }
                document.querySelectorAll('.wm-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
                renderLegendAndInspector();
                draw();
            });
        });

        // Legenda Flutuante em Pergaminho: recolher/expandir e alternar visibilidade com 1 clique
        $('wm-paper-legend-toggle')?.addEventListener('click', () => {
            const panel = $('wm-paper-legend');
            const tBtn = $('wm-paper-legend-toggle');
            if (!panel) return;
            const collapsed = panel.classList.toggle('collapsed');
            if (tBtn) {
                tBtn.textContent = collapsed ? '+' : '−';
                tBtn.setAttribute?.('aria-expanded', collapsed ? 'false' : 'true');
            }
        });

        document.querySelectorAll('.wm-paper-legend-item').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cat = btn.dataset?.legendCat;
                if (!cat) return;
                if (state.hiddenCategories.has(cat)) {
                    state.hiddenCategories.delete(cat);
                } else {
                    state.hiddenCategories.add(cat);
                }
                renderLegendAndInspector();
                draw();
            });
        });

        document.querySelectorAll('.wm-region-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                setMapRegion(btn.dataset.mapId || 'overland', false);
            });
        });

        document.querySelectorAll('.wm-floor-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.floor = btn.dataset.floor || 'all';
                syncFloorBar();
                renderLegendAndInspector();
                draw();
            });
        });

        $('wm-zoom-in')?.addEventListener('click', () => {
            state.camera.zoom = Math.min(6.5, state.camera.zoom * 1.28);
            draw();
        });
        $('wm-zoom-out')?.addEventListener('click', () => {
            state.camera.zoom = Math.max(0.6, state.camera.zoom / 1.28);
            draw();
        });
        $('wm-center-me')?.addEventListener('click', () => {
            const here = Proj.resolveMapId(state.playerAreaId, state.playerPos, { detail: true });
            if (here !== state.mapId) setMapRegion(here, true);
            else {
                resetCameraView(true);
                draw();
            }
        });
        $('wm-reset-view')?.addEventListener('click', () => {
            resetCameraView(false);
            draw();
        });

        if (canvas) {
            canvas.addEventListener('mousedown', (e) => {
                if (e.button === 0) {
                    state.drag = {
                        startX: e.clientX,
                        startY: e.clientY,
                        startCenterU: state.camera.centerU,
                        startCenterV: state.camera.centerV,
                        moved: false,
                    };
                    canvas.classList.add('dragging');
                }
            });

            global.addEventListener('mousemove', (e) => {
                if (!state.open) return;
                if (state.drag) {
                    const dx = e.clientX - state.drag.startX;
                    const dy = e.clientY - state.drag.startY;
                    if (Math.hypot(dx, dy) > 4) state.drag.moved = true;
                    const box = getMapDrawBox();
                    state.camera.centerU = Math.max(-0.2, Math.min(1.2, state.drag.startCenterU - dx / Math.max(1, box.drawW)));
                    state.camera.centerV = Math.max(-0.2, Math.min(1.2, state.drag.startCenterV - dy / Math.max(1, box.drawH)));
                    draw();
                    return;
                }
                const pt = screenToWorld(e.clientX, e.clientY);
                if (pt) {
                    state.cursorWorld = pt.world;
                    if ($('wm-coords-label')) {
                        $('wm-coords-label').textContent = `X: ${Math.round(pt.world.x)} · Y: ${Math.round(pt.world.y)}`;
                    }
                    const hit = findPinAt(pt.sx, pt.sy);
                    const nextHover = hit ? hit.id : null;
                    if (nextHover !== state.hoveredId) {
                        state.hoveredId = nextHover;
                        canvas.style.cursor = hit ? 'pointer' : 'grab';
                        draw();
                    }
                }
            });

            global.addEventListener('mouseup', (e) => {
                if (e.button === 0 && state.drag) {
                    const wasMoved = state.drag.moved;
                    state.drag = null;
                    canvas.classList.remove('dragging');
                    if (!wasMoved) {
                        const pt = screenToWorld(e.clientX, e.clientY);
                        if (pt) {
                            const hit = findPinAt(pt.sx, pt.sy);
                            state.selectedId = hit ? hit.id : null;
                            renderLegendAndInspector();
                            draw();
                        }
                    }
                }
            });

            canvas.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                const pt = screenToWorld(e.clientX, e.clientY);
                if (!pt) return;
                const hit = findPinAt(pt.sx, pt.sy);
                if (hit?.id === '__waypoint__') {
                    setWaypoint(null);
                } else if (hit?.position) {
                    state.selectedId = hit.id;
                    setWaypoint(hit.position, hit.label || 'Destino');
                } else {
                    setWaypoint(pt.world, 'Marcador Pessoal');
                }
            });

            canvas.addEventListener('wheel', (e) => {
                e.preventDefault();
                const factor = e.deltaY < 0 ? 1.16 : (1 / 1.16);
                const prevZoom = state.camera.zoom;
                const nextZoom = Math.max(0.6, Math.min(6.5, prevZoom * factor));
                if (nextZoom === prevZoom) return;

                const ptBefore = screenToWorld(e.clientX, e.clientY);
                state.camera.zoom = nextZoom;
                if (ptBefore) {
                    const rect = canvas.getBoundingClientRect();
                    const sx = e.clientX - rect.left;
                    const sy = e.clientY - rect.top;
                    const boxAfter = getMapDrawBox();
                    state.camera.centerU = ptBefore.u - (sx - boxAfter.width / 2) / Math.max(1, boxAfter.drawW);
                    state.camera.centerV = ptBefore.v - (sy - boxAfter.height / 2) / Math.max(1, boxAfter.drawH);
                }
                draw();
            }, { passive: false });
        }

        global.addEventListener('keydown', (e) => {
            if (!state.open) return;
            const activeTag = document.activeElement?.tagName?.toLowerCase();
            if (e.key === 'Escape') {
                if (activeTag === 'input') {
                    document.activeElement.blur();
                } else {
                    emitGame('viccs:ui:worldmap:close', {});
                }
                return;
            }
            if ((e.key === 'm' || e.key === 'M') && activeTag !== 'input') {
                emitGame('viccs:ui:worldmap:close', {});
            }
        });

        global.addEventListener('resize', () => {
            if (state.open) draw();
        });
    }

    onGame('viccs:ui:theme', (raw) => {
        const d = parseJson(raw, {});
        if (d.house) applyHouseTheme(d.house);
    });

    onGame('viccs:ui:worldmap:open', (raw) => {
        const d = parseJson(raw, {});
        state.open = true;
        document.body.classList.remove('wm-hidden');

        if (d.worldMaps && typeof d.worldMaps === 'object' && typeof Proj.configure === 'function') {
            Proj.configure(d.worldMaps);
            preloadMapImages();
            syncRegionTabsFromConfig();
        }
        if (d.playerHouse) applyHouseTheme(d.playerHouse);
        if (d.config) state.config = { ...state.config, ...d.config };
        if (typeof d.isStaff === 'boolean') state.isStaff = d.isStaff;
        if (d.playerAreaId) state.playerAreaId = String(d.playerAreaId);
        if ('playerMapPath' in d) state.playerMapPath = String(d.playerMapPath || '');
        if ('minimapState' in d) state.minimapState = d.minimapState || null;
        if (d.playerPos) state.playerPos = d.playerPos;
        if (Number.isFinite(Number(d.playerYaw))) state.playerYaw = Number(d.playerYaw);
        if ('waypoint' in d) state.waypoint = d.waypoint || null;
        if (Array.isArray(d.quests)) state.sources.quests = d.quests;
        if (Array.isArray(d.custom)) {
            state.sources.custom = d.custom;
            preloadCustomIcons(d.custom);
        }
        if (Array.isArray(d.locations)) state.sources.locations = d.locations;
        if (Array.isArray(d.npcs)) state.sources.npcs = d.npcs;
        if (Array.isArray(d.native)) state.sources.native = d.native;
        if (Array.isArray(d.players)) state.sources.players = d.players;
        if (Array.isArray(d.zones)) state.sources.zones = d.zones;
        if (Array.isArray(d.discoveredNodeIds)) {
            state.discoveredNodeIds = new Set(d.discoveredNodeIds.map((x) => String(x || '').trim()).filter(Boolean));
        }

        const targetMap = d.mapId || Proj.resolveMapId(state.playerAreaId, state.playerPos, {
            detail: true,
            minimapState: state.minimapState,
            mapPath: state.playerMapPath,
        });
        setMapRegion(targetMap, true);
    });

    onGame('viccs:ui:worldmap:update', (raw) => {
        const d = parseJson(raw, {});
        if (d.worldMaps && typeof d.worldMaps === 'object' && typeof Proj.configure === 'function') {
            Proj.configure(d.worldMaps);
            preloadMapImages();
            syncRegionTabsFromConfig();
        }
        if (d.playerHouse && d.playerHouse !== state.playerHouse) applyHouseTheme(d.playerHouse);
        if (d.playerAreaId) state.playerAreaId = String(d.playerAreaId);
        if ('playerMapPath' in d) state.playerMapPath = String(d.playerMapPath || '');
        if ('minimapState' in d) state.minimapState = d.minimapState || null;
        if (d.playerPos) state.playerPos = d.playerPos;
        if (Number.isFinite(Number(d.playerYaw))) state.playerYaw = Number(d.playerYaw);
        if ('waypoint' in d) state.waypoint = d.waypoint || null;
        if (Array.isArray(d.quests)) state.sources.quests = d.quests;
        if (Array.isArray(d.custom)) {
            state.sources.custom = d.custom;
            preloadCustomIcons(d.custom);
        }
        if (Array.isArray(d.locations)) state.sources.locations = d.locations;
        if (Array.isArray(d.npcs)) state.sources.npcs = d.npcs;
        if (Array.isArray(d.native)) state.sources.native = d.native;
        if (Array.isArray(d.players)) state.sources.players = d.players;
        if (Array.isArray(d.zones)) state.sources.zones = d.zones;
        if (Array.isArray(d.discoveredNodeIds)) {
            state.discoveredNodeIds = new Set(d.discoveredNodeIds.map((x) => String(x || '').trim()).filter(Boolean));
        }
        if (state.open) {
            renderLegendAndInspector();
            draw();
        }
    });

    onGame('viccs:ui:worldmap:zones', (raw) => {
        const d = parseJson(raw, {});
        if (Array.isArray(d.zones)) {
            state.sources.zones = d.zones;
            if (state.open) draw();
        }
    });

    onGame('viccs:ui:worldmap:close', () => {
        state.open = false;
        state.drag = null;
        document.body.classList.add('wm-hidden');
    });

    initOrnaments();
    preloadMapImages();
    bindUiEvents();
    emitGame('viccs:ui:worldmap:ready', {});
}(window));
