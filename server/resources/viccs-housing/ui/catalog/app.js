// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Catálogo de Mobília App
// Arquivo: ui/catalog/app.js
// Protocolo CEF dual: window.mafiahub / callEvent + postMessage / DOM
// ═══════════════════════════════════════════════════════════════

(function () {
    'use strict';

    const FALLBACK_ICON = 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Collections_Conjurations.png';

    const DEFAULT_CATEGORIES = [
        { id: 'all', label: 'Tudo', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Collections_Conjurations.png' },
        { id: 'mobilia', label: 'Mobília', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurniture.png' },
        { id: 'cadeiras', label: 'Cadeiras', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurnitureChairs.png' },
        { id: 'mesas', label: 'Mesas', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurnitureTables.png' },
        { id: 'camas', label: 'Camas', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurniture.png' },
        { id: 'estantes_livros', label: 'Estantes', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurniture.png' },
        { id: 'iluminacao', label: 'Iluminação', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancLights.png' },
        { id: 'pocoes_alquimia', label: 'Poções', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_PotionsCategory.png' },
        { id: 'plantas_herbologia', label: 'Herbologia', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_HerbologyCategory.png' },
        { id: 'decoracao', label: 'Decoração', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancDecorations.png' },
        { id: 'tapetes_brasoes', label: 'Tapetes', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFloorCoverings.png' },
        { id: 'baus_recipientes', label: 'Baús', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Chests.png' },
    ];

    const FUNCTIONAL_LABELS = {
        bed: 'Descanso',
        study: 'Estudo',
        crafting: 'Ofício',
        storage: 'Baú',
        social: 'Social',
        decor: 'Decor',
    };

    const RARITY_LABELS = {
        common: 'Comum · Loja',
        uncommon: 'Incomum · Loja',
        rare: 'Raro · Marcenaria',
        collectible: 'Colecionável · Troca',
        cosmetic: 'Cosmético · Cristais',
    };

    const WEIGHT_LABELS = {
        leve: 'Leve',
        medio: 'Médio',
        alto: 'Alto',
    };

    const SAMPLE_ITEMS = [
        {
            id: 'armchair_velvet_01',
            name: 'Poltrona de Veludo',
            category: 'cadeiras',
            origin: 'shop',
            rarity: 'common',
            functionalTag: 'social',
            price: 450,
            currency: 'galleons',
            prestigeScore: 15,
            weight: 'leve',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurnitureChairs.png',
            description: 'Poltrona estofada em veludo carmesim com braços torneados em madeira escura.',
        },
        {
            id: 'bed_canopy_01',
            name: 'Cama Dossel em Mogno',
            category: 'camas',
            origin: 'crafting',
            rarity: 'rare',
            functionalTag: 'bed',
            price: 1200,
            currency: 'galleons',
            prestigeScore: 35,
            weight: 'alto',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurniture.png',
            description: 'Cama luxuosa de dossel entalhada em mogno maciço, adornada com cortinas de veludo carmesim que garantem um descanso reparador.',
        },
        {
            id: 'desk_oak_01',
            name: 'Escrivaninha Carvalho',
            category: 'mesas',
            origin: 'shop',
            rarity: 'common',
            functionalTag: 'study',
            price: 680,
            currency: 'galleons',
            prestigeScore: 20,
            weight: 'medio',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurnitureTables.png',
            description: 'Mesa robusta de carvalho ideal para pergaminhos, tinteiro e sessões de estudo.',
        },
        {
            id: 'bookcase_arcane_01',
            name: 'Estante Arcana',
            category: 'estantes_livros',
            origin: 'crafting',
            rarity: 'rare',
            functionalTag: 'study',
            price: 850,
            currency: 'galleons',
            prestigeScore: 25,
            weight: 'medio',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurniture.png',
            description: 'Estante alta de madeira envelhecida para exibir tomos e manuscritos raros.',
        },
        {
            id: 'cauldron_brass_01',
            name: 'Caldeirão de Latão',
            category: 'pocoes_alquimia',
            origin: 'shop',
            rarity: 'uncommon',
            functionalTag: 'crafting',
            price: 520,
            currency: 'galleons',
            prestigeScore: 18,
            weight: 'medio',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_PotionsCategory.png',
            description: 'Caldeirão clássico de latão reforçado, essencial para preparo de poções na moradia.',
        },
        {
            id: 'potions_rack_01',
            name: 'Suporte de Poções',
            category: 'pocoes_alquimia',
            origin: 'shop',
            rarity: 'common',
            functionalTag: 'crafting',
            price: 340,
            currency: 'galleons',
            prestigeScore: 12,
            weight: 'leve',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_PotionsCategory.png',
            description: 'Prateleira compacta para organizar frascos, infusões e ingredientes.',
        },
        {
            id: 'rug_persian_01',
            name: 'Tapete Persa Bordô',
            category: 'tapetes_brasoes',
            origin: 'shop',
            rarity: 'common',
            functionalTag: 'decor',
            price: 410,
            currency: 'galleons',
            prestigeScore: 15,
            weight: 'leve',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFloorCoverings.png',
            description: 'Tapete tecido com bordados geométricos em carmesim e dourado.',
        },
        {
            id: 'chest_reinforced_01',
            name: 'Baú Reforçado',
            category: 'baus_recipientes',
            origin: 'crafting',
            rarity: 'rare',
            functionalTag: 'storage',
            price: 600,
            currency: 'galleons',
            prestigeScore: 10,
            weight: 'medio',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Chests.png',
            description: 'Baú de carvalho com ferragens forjadas para ampliar o armazenamento da moradia.',
        },
        {
            id: 'lantern_astral_01',
            name: 'Lustre Astral Dourado',
            category: 'iluminacao',
            origin: 'cosmetic',
            rarity: 'cosmetic',
            functionalTag: 'decor',
            price: 180,
            currency: 'crystals',
            prestigeScore: 22,
            weight: 'medio',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancCosmetic.png',
            description: 'Peça ornamental exclusiva adquirida com Cristais. Ilumina o salão com brilho suave.',
        },
        {
            id: 'fern_pot_01',
            name: 'Vaso de Herbologia',
            category: 'plantas_herbologia',
            origin: 'shop',
            rarity: 'common',
            functionalTag: 'decor',
            price: 290,
            currency: 'galleons',
            prestigeScore: 11,
            weight: 'leve',
            icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_HerbologyCategory.png',
            description: 'Vaso cerâmico com folhagem mágica cultivada em estufa.',
        },
    ];

    const state = {
        categories: DEFAULT_CATEGORIES.slice(),
        items: SAMPLE_ITEMS.slice(),
        activeCategory: 'all',
        activeOrigin: 'all',
        search: '',
        selectedId: SAMPLE_ITEMS[1].id,
    };

    const els = {
        searchInput: document.getElementById('searchInput'),
        btnClose: document.getElementById('btnClose'),
        categoryStrip: document.getElementById('categoryStrip'),
        originFilters: document.getElementById('originFilters'),
        resultsCounter: document.getElementById('resultsCounter'),
        catalogGrid: document.getElementById('catalogGrid'),
        catalogEmpty: document.getElementById('catalogEmpty'),
        detailImageWrap: document.getElementById('detailImageWrap'),
        detailImage: document.getElementById('detailImage'),
        detailTitle: document.getElementById('detailTitle'),
        detailRarityPill: document.getElementById('detailRarityPill'),
        detailTagPill: document.getElementById('detailTagPill'),
        detailPrestigePill: document.getElementById('detailPrestigePill'),
        detailWeightPill: document.getElementById('detailWeightPill'),
        detailDescription: document.getElementById('detailDescription'),
        detailCosmeticNote: document.getElementById('detailCosmeticNote'),
        detailPriceRow: document.getElementById('detailPriceRow'),
        detailPriceIcon: document.getElementById('detailPriceIcon'),
        detailPriceValue: document.getElementById('detailPriceValue'),
        detailPriceCurrency: document.getElementById('detailPriceCurrency'),
        btnPlace: document.getElementById('btnPlace'),
    };

    function emitEvent(eventName, payload = {}) {
        const serialized = JSON.stringify(payload);
        try {
            if (window.mafiahub && typeof window.mafiahub.callEvent === 'function') {
                window.mafiahub.callEvent(eventName, serialized);
                return;
            }
        } catch (_) { }
        try {
            if (typeof window.callEvent === 'function') {
                window.callEvent(eventName, serialized);
                return;
            }
        } catch (_) { }
        try {
            window.postMessage({ source: 'viccs-housing-catalog', event: eventName, payload }, '*');
        } catch (_) { }
    }

    function formatNumber(val) {
        const n = Number(val || 0);
        try {
            return n.toLocaleString('pt-BR');
        } catch (_) {
            return String(n);
        }
    }

    function createSvgIcon(kind, className = 'mini-ico') {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 16 16');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('class', className);
        svg.setAttribute('aria-hidden', 'true');

        if (kind === 'coin') {
            const c = document.createElementNS(ns, 'circle');
            c.setAttribute('cx', '8');
            c.setAttribute('cy', '8');
            c.setAttribute('r', '6.2');
            c.setAttribute('fill', '#D89B35');
            c.setAttribute('stroke', '#F5D276');
            c.setAttribute('stroke-width', '1.1');
            const inner = document.createElementNS(ns, 'circle');
            inner.setAttribute('cx', '8');
            inner.setAttribute('cy', '8');
            inner.setAttribute('r', '3.3');
            inner.setAttribute('stroke', '#7D4214');
            inner.setAttribute('stroke-width', '0.9');
            svg.appendChild(c);
            svg.appendChild(inner);
        } else if (kind === 'crystal') {
            const p = document.createElementNS(ns, 'path');
            p.setAttribute('d', 'M8 1.5L13 6L8 14.5L3 6L8 1.5Z');
            p.setAttribute('fill', '#4FC3C7');
            p.setAttribute('stroke', '#BDF5F7');
            p.setAttribute('stroke-width', '1');
            svg.appendChild(p);
        } else if (kind === 'prestige') {
            const p = document.createElementNS(ns, 'path');
            p.setAttribute('d', 'M8 1.8L9.8 6.2L14.2 8L9.8 9.8L8 14.2L6.2 9.8L1.8 8L6.2 6.2L8 1.8Z');
            p.setAttribute('fill', '#F5D276');
            svg.appendChild(p);
        } else {
            const p = document.createElementNS(ns, 'path');
            p.setAttribute('d', 'M8 2L13.5 5.2V10.8L8 14L2.5 10.8V5.2L8 2Z');
            p.setAttribute('stroke', '#D89B35');
            p.setAttribute('stroke-width', '1.3');
            svg.appendChild(p);
        }
        return svg;
    }

    function normalizeWeight(item) {
        const raw = String(item.weight || item.propWeight || '').toLowerCase();
        if (raw === 'alto' || raw === 'heavy' || raw === 'high') return 'alto';
        if (raw === 'medio' || raw === 'médio' || raw === 'medium') return 'medio';
        if (raw === 'leve' || raw === 'light' || raw === 'low') return 'leve';
        const score = Number(item.prestigeScore || 0);
        if (score >= 30) return 'alto';
        if (score >= 16) return 'medio';
        return 'leve';
    }

    function isCosmeticItem(item) {
        return item.origin === 'cosmetic' || item.rarity === 'cosmetic' || item.currency === 'crystals';
    }

    function getFilteredItems() {
        const q = state.search.trim().toLowerCase();
        return state.items.filter((item) => {
            if (state.activeCategory !== 'all' && item.category !== state.activeCategory) {
                return false;
            }
            if (state.activeOrigin !== 'all') {
                const origin = item.origin || (item.rarity === 'rare' ? 'crafting' : item.rarity === 'cosmetic' ? 'cosmetic' : 'shop');
                if (state.activeOrigin === 'shop' && origin !== 'shop') return false;
                if (state.activeOrigin === 'crafting' && origin !== 'crafting') return false;
                if (state.activeOrigin === 'cosmetic' && origin !== 'cosmetic') return false;
            }
            if (q) {
                const hay = `${item.name || ''} ${item.description || ''} ${item.category || ''} ${FUNCTIONAL_LABELS[item.functionalTag] || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }

    function attachImgWithFallback(imgEl, src, alt, containerEl, sizePx = 88) {
        imgEl.alt = alt || '';
        imgEl.dataset.triedFallback = '0';
        imgEl.src = src || FALLBACK_ICON;
        imgEl.onerror = () => {
            if (imgEl.dataset.triedFallback !== '1' && imgEl.src !== FALLBACK_ICON) {
                imgEl.dataset.triedFallback = '1';
                imgEl.src = FALLBACK_ICON;
            } else if (containerEl) {
                const svg = createSvgIcon('box', 'h-icon-fallback');
                svg.setAttribute('width', String(sizePx));
                svg.setAttribute('height', String(sizePx));
                containerEl.replaceChildren(svg);
            }
        };
    }

    function renderCategories() {
        if (!els.categoryStrip) return;
        els.categoryStrip.replaceChildren();

        for (const cat of state.categories) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cat-chip' + (state.activeCategory === cat.id ? ' is-active' : '');
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', String(state.activeCategory === cat.id));

            if (cat.icon) {
                const ico = document.createElement('img');
                ico.className = 'cat-chip-ico';
                ico.alt = '';
                ico.src = cat.icon;
                ico.onerror = () => { ico.style.display = 'none'; };
                btn.appendChild(ico);
            }

            const label = document.createElement('span');
            label.textContent = cat.shortLabel || cat.label;
            btn.appendChild(label);

            btn.addEventListener('click', () => {
                state.activeCategory = cat.id;
                renderCategories();
                renderGrid();
            });

            els.categoryStrip.appendChild(btn);
        }
    }

    function renderOriginFilters() {
        if (!els.originFilters) return;
        for (const btn of els.originFilters.querySelectorAll('[data-origin]')) {
            const active = btn.dataset.origin === state.activeOrigin;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        }
    }

    function renderDetail(item) {
        if (!item) {
            els.detailTitle.textContent = 'Selecione uma peça';
            els.detailDescription.textContent = 'Escolha uma peça no catálogo para visualizar descrição, origem, prestígio e função dentro da sua moradia.';
            els.detailCosmeticNote.hidden = true;
            els.btnPlace.disabled = true;
            els.detailPriceValue.textContent = '0';
            els.detailPriceCurrency.textContent = 'Galeões';
            els.detailPriceIcon.replaceChildren(createSvgIcon('coin'));
            return;
        }

        const cosmetic = isCosmeticItem(item);
        const rarity = cosmetic ? 'cosmetic' : (item.rarity || 'common');
        const weightKey = normalizeWeight(item);

        els.detailImageWrap.replaceChildren();
        const img = document.createElement('img');
        attachImgWithFallback(img, item.icon, item.name, els.detailImageWrap, 96);
        els.detailImageWrap.appendChild(img);

        els.detailTitle.textContent = item.name || 'Peça sem nome';

        els.detailRarityPill.className = `h-pill h-pill-${rarity}`;
        els.detailRarityPill.textContent = RARITY_LABELS[rarity] || 'Comum · Loja';

        els.detailTagPill.textContent = FUNCTIONAL_LABELS[item.functionalTag] || 'Decor';
        els.detailPrestigePill.textContent = `+${Number(item.prestigeScore || 0)} Prestígio`;
        els.detailWeightPill.dataset.weight = weightKey;
        els.detailWeightPill.textContent = WEIGHT_LABELS[weightKey] || 'Leve';

        els.detailDescription.textContent = item.description || 'Peça de mobília disponível para decoração da sua moradia.';
        els.detailCosmeticNote.hidden = !cosmetic;

        els.detailPriceRow.classList.toggle('is-crystal', cosmetic);
        els.detailPriceIcon.replaceChildren(createSvgIcon(cosmetic ? 'crystal' : 'coin'));
        els.detailPriceValue.textContent = formatNumber(item.price || 0);
        els.detailPriceCurrency.textContent = cosmetic ? 'Cristais' : 'Galeões';
        els.btnPlace.disabled = false;
    }

    function renderGrid() {
        const list = getFilteredItems();
        els.resultsCounter.textContent = `${list.length} ${list.length === 1 ? 'peça' : 'peças'}`;

        els.catalogGrid.replaceChildren();
        if (list.length === 0) {
            els.catalogEmpty.hidden = false;
            renderDetail(null);
            return;
        }
        els.catalogEmpty.hidden = true;

        let selected = list.find((it) => it.id === state.selectedId);
        if (!selected) {
            selected = list[0];
            state.selectedId = selected.id;
        }

        for (const item of list) {
            const cosmetic = isCosmeticItem(item);
            const weightKey = normalizeWeight(item);
            const isSel = item.id === state.selectedId;

            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'prop-card'
                + (isSel ? ' is-selected' : '')
                + (cosmetic ? ' is-cosmetic' : '');
            card.setAttribute('role', 'option');
            card.setAttribute('aria-selected', String(isSel));

            const thumb = document.createElement('div');
            thumb.className = 'card-thumb';
            const img = document.createElement('img');
            attachImgWithFallback(img, item.icon, item.name, thumb, 54);
            thumb.appendChild(img);

            const tagRow = document.createElement('div');
            tagRow.className = 'card-tag-row';
            const tagPill = document.createElement('span');
            tagPill.className = 'h-pill h-pill-tag';
            tagPill.textContent = FUNCTIONAL_LABELS[item.functionalTag] || 'Decor';
            tagRow.appendChild(tagPill);

            const nameEl = document.createElement('div');
            nameEl.className = 'card-name';
            nameEl.textContent = item.name || item.id;

            const stats = document.createElement('div');
            stats.className = 'card-stats';

            const priceEl = document.createElement('span');
            priceEl.className = 'card-price' + (cosmetic ? ' is-crystal' : '');
            priceEl.appendChild(createSvgIcon(cosmetic ? 'crystal' : 'coin'));
            priceEl.appendChild(document.createTextNode(formatNumber(item.price || 0)));

            const scoreEl = document.createElement('span');
            scoreEl.className = 'card-score';
            scoreEl.appendChild(createSvgIcon('prestige'));
            scoreEl.appendChild(document.createTextNode(`+${Number(item.prestigeScore || 0)}`));

            const weightEl = document.createElement('span');
            weightEl.className = 'h-pill h-pill-weight';
            weightEl.dataset.weight = weightKey;
            weightEl.textContent = WEIGHT_LABELS[weightKey] || 'Leve';

            stats.appendChild(priceEl);
            stats.appendChild(scoreEl);
            stats.appendChild(weightEl);

            card.appendChild(thumb);
            card.appendChild(tagRow);
            card.appendChild(nameEl);
            card.appendChild(stats);

            card.addEventListener('click', () => {
                state.selectedId = item.id;
                for (const other of els.catalogGrid.querySelectorAll('.prop-card')) {
                    other.classList.remove('is-selected');
                    other.setAttribute('aria-selected', 'false');
                }
                card.classList.add('is-selected');
                card.setAttribute('aria-selected', 'true');
                renderDetail(item);
            });

            els.catalogGrid.appendChild(card);
        }

        renderDetail(selected);
    }

    function applyData(payload) {
        if (!payload || typeof payload !== 'object') return;
        if (Array.isArray(payload.categories) && payload.categories.length > 0) {
            const hasAll = payload.categories.some((c) => c.id === 'all');
            state.categories = hasAll
                ? payload.categories.slice()
                : [{ id: 'all', label: 'Tudo', icon: FALLBACK_ICON }, ...payload.categories];
        }
        if (Array.isArray(payload.items)) {
            state.items = payload.items.slice();
        }
        if (typeof payload.category === 'string') {
            state.activeCategory = payload.category;
        }
        if (typeof payload.origin === 'string') {
            state.activeOrigin = payload.origin;
        }
        if (typeof payload.selectedId === 'string') {
            state.selectedId = payload.selectedId;
        }
        renderCategories();
        renderOriginFilters();
        renderGrid();
    }

    // Bindings
    els.searchInput?.addEventListener('input', (ev) => {
        state.search = ev.target.value || '';
        renderGrid();
    });

    els.originFilters?.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-origin]');
        if (!btn) return;
        state.activeOrigin = btn.dataset.origin || 'all';
        renderOriginFilters();
        renderGrid();
    });

    els.btnClose?.addEventListener('click', () => {
        emitEvent('housing:catalog:close', {});
    });

    els.btnPlace?.addEventListener('click', () => {
        const item = state.items.find((it) => it.id === state.selectedId);
        if (!item) return;
        emitEvent('housing:catalog:place', { propId: item.id, item });
    });

    window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
            emitEvent('housing:catalog:close', {});
        }
    });

    function handleIncoming(eventName, rawPayload) {
        let data = rawPayload;
        if (typeof rawPayload === 'string') {
            try { data = JSON.parse(rawPayload); } catch (_) { data = {}; }
        }
        if (eventName === 'housing:catalog:data' || eventName === 'housing:catalog:open') {
            applyData(data);
        }
    }

    try {
        if (window.mafiahub && typeof window.mafiahub.onEvent === 'function') {
            window.mafiahub.onEvent('housing:catalog:data', (p) => handleIncoming('housing:catalog:data', p));
            window.mafiahub.onEvent('housing:catalog:open', (p) => handleIncoming('housing:catalog:open', p));
        }
    } catch (_) { }

    window.addEventListener('message', (ev) => {
        const d = ev.data;
        if (d && typeof d === 'object' && typeof d.event === 'string') {
            handleIncoming(d.event, d.payload);
        }
    });

    window.addEventListener('housing:catalog:data', (ev) => handleIncoming('housing:catalog:data', ev.detail));
    window.addEventListener('housing:catalog:open', (ev) => handleIncoming('housing:catalog:open', ev.detail));
    window.addEventListener('viccs:housing:catalog:data', (ev) => handleIncoming('housing:catalog:data', ev.detail));
    window.addEventListener('viccs:housing:catalog:open', (ev) => handleIncoming('housing:catalog:open', ev.detail));

    renderCategories();
    renderOriginFilters();
    renderGrid();
})();
