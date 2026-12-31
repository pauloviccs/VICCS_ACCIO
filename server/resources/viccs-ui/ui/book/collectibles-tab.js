// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Página "Guia de Colecionáveis" do Livro do Aluno
// Contrato: window.ViccsCollectiblesTab = { render(container, payload, onAction) }
// Arquivo: ui/book/collectibles-tab.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(function (root) {
    const HL_BASE = 'fw://resources/viccs-ui/ui/assets/hl/';
    const ICON_COLLECTIONS = `${HL_BASE}icons/UI_T_FG_Collections.png`;
    const ICON_INDEX_BORDER = `${HL_BASE}icons/UI_T_FG_IndexIconBorder.png`;
    const ICON_PAGES = `${HL_BASE}icons/UI_T_PagesofAncientMagic.png`;
    const ICON_CHALLENGES = `${HL_BASE}challenges/UI_T_FGC_Ancient_Magic.png`;
    const ICON_CHEST = `${HL_BASE}challenges/UI_T_TreasureChest.png`;
    const ICON_FALLBACK = `${HL_BASE}collectibles/UI_T_Collections_Generic.png`;

    const SVG_NS = 'http://www.w3.org/2000/svg';

    const FILTER_DEFS = Object.freeze([
        { id: 'all', label: 'Todos', cls: '' },
        { id: 'collected', label: 'Coletados', cls: '' },
        { id: 'missing', label: 'Faltando', cls: '' },
        { id: 'revelio', label: 'Revelio', cls: 'is-method-revelio' },
        { id: 'accio', label: 'Accio', cls: 'is-method-accio' },
    ]);

    const RARITY_MAP = Object.freeze({
        common: { label: 'Comum', cls: 'is-rarity-common' },
        comum: { label: 'Comum', cls: 'is-rarity-common' },
        uncommon: { label: 'Incomum', cls: 'is-rarity-uncommon' },
        incomum: { label: 'Incomum', cls: 'is-rarity-uncommon' },
        rare: { label: 'Raro', cls: 'is-rarity-rare' },
        raro: { label: 'Raro', cls: 'is-rarity-rare' },
        epic: { label: 'Épico', cls: 'is-rarity-epic' },
        epico: { label: 'Épico', cls: 'is-rarity-epic' },
        legendary: { label: 'Lendário', cls: 'is-rarity-legendary' },
        lendario: { label: 'Lendário', cls: 'is-rarity-legendary' },
        arcane: { label: 'Arcano', cls: 'is-rarity-legendary' },
        arcano: { label: 'Arcano', cls: 'is-rarity-legendary' },
        mythic: { label: 'Mítico', cls: 'is-rarity-legendary' },
    });

    const mountedViews = new WeakMap();

    let dateFormatter = null;
    try {
        dateFormatter = new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });
    } catch (_) {
        dateFormatter = null;
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function svgIcon(kind, className) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        if (className) svg.setAttribute('class', className);
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        if (kind === 'search') {
            const c = document.createElementNS(SVG_NS, 'circle');
            c.setAttribute('cx', '11');
            c.setAttribute('cy', '11');
            c.setAttribute('r', '7');
            const l = document.createElementNS(SVG_NS, 'line');
            l.setAttribute('x1', '16.5');
            l.setAttribute('y1', '16.5');
            l.setAttribute('x2', '21');
            l.setAttribute('y2', '21');
            svg.append(c, l);
        } else if (kind === 'check') {
            const p = document.createElementNS(SVG_NS, 'polyline');
            p.setAttribute('points', '4 12.5 9.5 18 20 6');
            svg.appendChild(p);
        } else if (kind === 'lock') {
            const r = document.createElementNS(SVG_NS, 'rect');
            r.setAttribute('x', '5');
            r.setAttribute('y', '11');
            r.setAttribute('width', '14');
            r.setAttribute('height', '10');
            r.setAttribute('rx', '2');
            const path = document.createElementNS(SVG_NS, 'path');
            path.setAttribute('d', 'M8 11V8a4 4 0 0 1 8 0v3');
            svg.append(r, path);
        } else if (kind === 'close') {
            const l1 = document.createElementNS(SVG_NS, 'line');
            l1.setAttribute('x1', '6');
            l1.setAttribute('y1', '6');
            l1.setAttribute('x2', '18');
            l1.setAttribute('y2', '18');
            const l2 = document.createElementNS(SVG_NS, 'line');
            l2.setAttribute('x1', '18');
            l2.setAttribute('y1', '6');
            l2.setAttribute('x2', '6');
            l2.setAttribute('y2', '18');
            svg.append(l1, l2);
        }
        return svg;
    }

    function resolveIconUrl(rawInput, fallback = ICON_FALLBACK) {
        const raw = String(rawInput || '').trim();
        if (!raw) return fallback;
        if (raw.startsWith('fw://') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) {
            return raw;
        }
        if (raw.startsWith('/')) return `${HL_BASE}${raw.replace(/^\/+/, '')}`;
        return `${HL_BASE}collectibles/${raw}`;
    }

    function createSafeImg(src, className, alt = '') {
        const img = document.createElement('img');
        if (className) img.className = className;
        img.alt = alt;
        img.decoding = 'async';
        img.addEventListener('error', () => {
            if (img.dataset.fallbackApplied === '1') return;
            img.dataset.fallbackApplied = '1';
            img.src = ICON_FALLBACK;
        });
        setImgSrcSafe(img, src);
        return img;
    }

    function setImgSrcSafe(img, src) {
        const resolved = resolveIconUrl(src, ICON_FALLBACK);
        if (!img || img.dataset.rawSrc === resolved) return;
        img.dataset.rawSrc = resolved;
        img.dataset.fallbackApplied = '0';
        img.src = resolved;
    }

    function clampPct(done, total, explicitPct) {
        const explicit = Number(explicitPct);
        if (explicitPct !== undefined && explicitPct !== null && Number.isFinite(explicit)) {
            return Math.max(0, Math.min(100, Math.round(explicit)));
        }
        const t = Math.max(0, Number(total) || 0);
        if (t <= 0) return 0;
        const d = Math.max(0, Math.min(t, Number(done) || 0));
        return Math.max(0, Math.min(100, Math.round((d / t) * 100)));
    }

    function setBarProgress(fillEl, pct, markComplete) {
        if (!fillEl) return;
        const safe = Math.max(0, Math.min(100, Number(pct) || 0));
        fillEl.style.transform = `scaleX(${(safe / 100).toFixed(4)})`;
        if (markComplete !== undefined) {
            fillEl.classList.toggle('is-complete', Boolean(markComplete));
        }
    }

    function normalizeMethod(rawMethod) {
        const m = String(rawMethod || '').trim().toLowerCase();
        if (m === 'revelio') return { id: 'revelio', label: 'Revelio' };
        if (m === 'accio') return { id: 'accio', label: 'Accio' };
        return null;
    }

    function normalizeRarity(rawRarity) {
        const key = String(rawRarity || '').trim().toLowerCase();
        if (!key) return null;
        return RARITY_MAP[key] || { label: String(rawRarity).trim(), cls: 'is-rarity-common' };
    }

    function formatDatePtBr(value) {
        if (value === null || value === undefined || value === '') return '';
        const date = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(date.getTime())) {
            const raw = String(value).trim();
            return raw.length <= 24 ? raw : '';
        }
        if (dateFormatter) return dateFormatter.format(date);
        const d = String(date.getDate()).padStart(2, '0');
        const m = String(date.getMonth() + 1).padStart(2, '0');
        return `${d}/${m}/${date.getFullYear()}`;
    }

    function normalizeText(value) {
        return String(value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function normalizePayload(payload) {
        const rawCategories = Array.isArray(payload?.categories) ? payload.categories : [];
        const categories = [];
        const allEntries = [];
        const allChallenges = [];
        const seenChallengeIds = new Set();

        let sumDone = 0;
        let sumTotal = 0;

        for (const rawCat of rawCategories) {
            if (!rawCat || typeof rawCat !== 'object') continue;
            const catId = String(rawCat.id || '').trim();
            if (!catId) continue;
            const catLabel = String(rawCat.label || catId).trim();
            const catIcon = resolveIconUrl(rawCat.icon, ICON_COLLECTIONS);

            const rawEntries = Array.isArray(rawCat.entries) ? rawCat.entries : [];
            const entries = rawEntries
                .filter((e) => e && typeof e === 'object' && e.key !== undefined && e.key !== null)
                .map((e) => {
                    const key = String(e.key).trim();
                    const unlocked = Boolean(e.unlocked);
                    const count = unlocked ? Math.max(1, Math.trunc(Number(e.count) || 1)) : 0;
                    const method = normalizeMethod(e.method);
                    const rarity = normalizeRarity(e.rarity);
                    const item = {
                        uid: `${catId}::${key}`,
                        key,
                        categoryId: catId,
                        categoryLabel: catLabel,
                        label: String(e.label || key).trim(),
                        icon: resolveIconUrl(e.icon, ICON_FALLBACK),
                        unlocked,
                        count,
                        kind: e.kind ? String(e.kind).trim() : '',
                        method,
                        region: e.region ? String(e.region).trim() : '',
                        hint: e.hint ? String(e.hint).trim() : '',
                        description: e.description ? String(e.description).trim() : '',
                        rarity,
                        firstDiscoveredAt: e.firstDiscoveredAt ? formatDatePtBr(e.firstDiscoveredAt) : '',
                        source: e.source ? String(e.source).trim() : '',
                    };
                    allEntries.push(item);
                    return item;
                });

            const done = Number.isFinite(Number(rawCat.done))
                ? Math.max(0, Math.trunc(Number(rawCat.done)))
                : entries.filter((e) => e.unlocked).length;
            const total = Number.isFinite(Number(rawCat.total))
                ? Math.max(0, Math.trunc(Number(rawCat.total)))
                : entries.length;
            const pct = clampPct(done, total, rawCat.pct);
            const completed = Boolean(rawCat.completed ?? (total > 0 && done >= total));

            sumDone += done;
            sumTotal += total;

            const rawChallenges = Array.isArray(rawCat.challenges) ? rawCat.challenges : [];
            const catChallenges = rawChallenges
                .filter((ch) => ch && typeof ch === 'object' && ch.id)
                .map((ch) => {
                    const current = Math.max(0, Math.trunc(Number(ch.current) || 0));
                    const target = Math.max(1, Math.trunc(Number(ch.target) || 1));
                    const normalized = {
                        id: String(ch.id).trim(),
                        category: String(ch.category || catId).trim(),
                        title: String(ch.title || ch.id).trim(),
                        description: String(ch.description || '').trim(),
                        icon: resolveIconUrl(ch.icon, ICON_CHALLENGES),
                        current: Math.min(current, target),
                        target,
                        pct: clampPct(current, target, ch.pct),
                        xpReward: Math.max(0, Math.trunc(Number(ch.xpReward) || 0)),
                        completed: Boolean(ch.completed ?? current >= target),
                        claimed: Boolean(ch.claimed),
                    };
                    if (!seenChallengeIds.has(normalized.id)) {
                        seenChallengeIds.add(normalized.id);
                        allChallenges.push(normalized);
                    }
                    return normalized;
                });

            categories.push({
                id: catId,
                label: catLabel,
                icon: catIcon,
                done,
                total,
                pct,
                completed,
                entries,
                challenges: catChallenges,
            });
        }

        const rawTopChallenges = Array.isArray(payload?.challenges?.items) ? payload.challenges.items : [];
        for (const ch of rawTopChallenges) {
            if (!ch || typeof ch !== 'object' || !ch.id) continue;
            const id = String(ch.id).trim();
            if (seenChallengeIds.has(id)) continue;
            seenChallengeIds.add(id);
            const current = Math.max(0, Math.trunc(Number(ch.current) || 0));
            const target = Math.max(1, Math.trunc(Number(ch.target) || 1));
            allChallenges.push({
                id,
                category: String(ch.category || '').trim(),
                title: String(ch.title || id).trim(),
                description: String(ch.description || '').trim(),
                icon: resolveIconUrl(ch.icon, ICON_CHALLENGES),
                current: Math.min(current, target),
                target,
                pct: clampPct(current, target, ch.pct),
                xpReward: Math.max(0, Math.trunc(Number(ch.xpReward) || 0)),
                completed: Boolean(ch.completed ?? current >= target),
                claimed: Boolean(ch.claimed),
            });
        }

        const overallDone = Number.isFinite(Number(payload?.overall?.done))
            ? Math.max(0, Math.trunc(Number(payload.overall.done)))
            : sumDone;
        const overallTotal = Number.isFinite(Number(payload?.overall?.total))
            ? Math.max(0, Math.trunc(Number(payload.overall.total)))
            : sumTotal;
        const overallPct = clampPct(overallDone, overallTotal, payload?.overall?.pct);

        const chDone = Number.isFinite(Number(payload?.challenges?.done))
            ? Math.max(0, Math.trunc(Number(payload.challenges.done)))
            : allChallenges.filter((c) => c.completed).length;
        const chTotal = Number.isFinite(Number(payload?.challenges?.total))
            ? Math.max(0, Math.trunc(Number(payload.challenges.total)))
            : allChallenges.length;

        const fieldGuidePages = Math.max(0, Math.trunc(Number(payload?.fieldGuide?.pages) || 0));
        const chestsOpened = Math.max(0, Math.trunc(Number(payload?.chestsOpened) || 0));

        return {
            overall: { done: overallDone, total: overallTotal, pct: overallPct },
            categories,
            allEntries,
            challenges: { done: chDone, total: chTotal, items: allChallenges },
            fieldGuidePages,
            chestsOpened,
        };
    }

    function getLockedDisplayTitle(entry) {
        if (entry.categoryId === 'field_guide' || entry.kind === 'page') return 'Página Oculta';
        return '???';
    }

    function entryMatchesFilters(entry, state, normalizedQuery) {
        if (state.selectedCategoryId !== 'all' && entry.categoryId !== state.selectedCategoryId) {
            return false;
        }
        if (state.statusFilter === 'collected' && !entry.unlocked) return false;
        if (state.statusFilter === 'missing' && entry.unlocked) return false;
        if (state.statusFilter === 'revelio' && entry.method?.id !== 'revelio') return false;
        if (state.statusFilter === 'accio' && entry.method?.id !== 'accio') return false;

        if (!normalizedQuery) return true;

        const parts = [
            entry.unlocked ? entry.label : getLockedDisplayTitle(entry),
            entry.region,
            entry.hint,
            entry.method?.label || '',
            entry.categoryLabel,
            entry.kind,
        ];
        if (entry.unlocked) {
            parts.push(entry.description, entry.source, entry.rarity?.label || '');
        }
        const haystack = normalizeText(parts.join(' '));
        return haystack.includes(normalizedQuery);
    }

    function notify(view, action, data) {
        if (typeof view.onAction === 'function') {
            try {
                view.onAction(action, data);
            } catch (err) {
                console.warn('[collectibles-tab] erro em onAction:', err);
            }
        }
    }

    function buildStatPill(iconSrc, labelText, valueText) {
        const pill = el('div', 'ct-stat-pill');
        const img = createSafeImg(iconSrc, '', '');
        const copy = el('div', 'ct-stat-pill-copy');
        const label = el('span', 'ct-stat-pill-label', labelText);
        const val = el('span', 'ct-stat-pill-val', valueText);
        copy.append(label, val);
        pill.append(img, copy);
        return { pill, val };
    }

    function ensureMountedView(container) {
        const existing = mountedViews.get(container);
        if (existing && existing.rootEl.parentNode === container) {
            return existing;
        }

        const state = {
            selectedCategoryId: 'all',
            statusFilter: 'all',
            searchQuery: '',
            selectedEntryUid: null,
        };

        const rootEl = el('section', 'ct-root');
        rootEl.setAttribute('aria-label', 'Guia de Colecionáveis');

        // ── Hero Geral ──
        const hero = el('header', 'ct-hero');
        const heroMain = el('div', 'ct-hero-main');
        const heroEmblem = el('div', 'ct-hero-emblem');
        heroEmblem.appendChild(createSafeImg(ICON_COLLECTIONS, '', ''));

        const heroCopy = el('div', 'ct-hero-copy');
        heroCopy.appendChild(el('span', 'ct-eyebrow', 'Guia de Campo • Registro Bruxo'));
        const heroTitleRow = el('div', 'ct-hero-title-row');
        const heroTitle = el('h2', 'ct-hero-title', 'Acervo do Bruxo');
        const heroStat = el('span', 'ct-hero-stat');
        const heroDoneStrong = el('strong', '', '0 / 0');
        const heroPctSpan = el('span', '', '0%');
        heroStat.append(heroDoneStrong, heroPctSpan);
        heroTitleRow.append(heroTitle, heroStat);

        const heroTrack = el('div', 'ct-progress-track');
        heroTrack.setAttribute('role', 'progressbar');
        heroTrack.setAttribute('aria-label', 'Progresso geral do Acervo do Bruxo');
        heroTrack.setAttribute('aria-valuemin', '0');
        heroTrack.setAttribute('aria-valuemax', '100');
        const heroFill = el('div', 'ct-progress-fill');
        heroTrack.appendChild(heroFill);
        heroCopy.append(heroTitleRow, heroTrack);
        heroMain.append(heroEmblem, heroCopy);

        const heroPills = el('div', 'ct-hero-pills');
        const pagesPill = buildStatPill(ICON_PAGES, 'Páginas do Guia', '0');
        const challengesPill = buildStatPill(ICON_CHALLENGES, 'Desafios', '0/0');
        const chestsPill = buildStatPill(ICON_CHEST, 'Baús', '0');
        heroPills.append(pagesPill.pill, challengesPill.pill, chestsPill.pill);
        hero.append(heroMain, heroPills);

        // ── Abas de Categoria ──
        const tabsBar = el('nav', 'ct-tabs');
        tabsBar.setAttribute('aria-label', 'Categorias de colecionáveis');

        // ── Barra de Busca e Filtros ──
        const toolbar = el('div', 'ct-toolbar');
        const searchWrap = el('div', 'ct-search-wrap');
        searchWrap.appendChild(svgIcon('search', 'ct-search-icon'));
        const searchInput = el('input', 'ct-search-input');
        searchInput.type = 'search';
        searchInput.placeholder = 'Buscar por nome, região, pista ou método...';
        searchInput.setAttribute('aria-label', 'Buscar colecionáveis');
        searchInput.autocomplete = 'off';
        const searchClear = el('button', 'ct-search-clear');
        searchClear.type = 'button';
        searchClear.setAttribute('aria-label', 'Limpar busca');
        searchClear.hidden = true;
        searchClear.appendChild(svgIcon('close', ''));
        searchWrap.append(searchInput, searchClear);

        const filterGroup = el('div', 'ct-filter-group');
        filterGroup.setAttribute('role', 'group');
        filterGroup.setAttribute('aria-label', 'Filtros de colecionáveis');
        const filterButtons = new Map();

        const resultsMeta = el('span', 'ct-results-meta', '0 itens');
        toolbar.append(searchWrap, filterGroup, resultsMeta);

        // ── Área Principal: Grade + Detalhe ──
        const workspace = el('div', 'ct-workspace');
        const gridColumn = el('div', 'ct-grid-column');
        const gridEl = el('div', 'ct-grid');
        gridEl.setAttribute('role', 'list');

        const filterEmptyEl = el('div', 'ct-empty');
        filterEmptyEl.setAttribute('role', 'status');
        filterEmptyEl.hidden = true;
        filterEmptyEl.appendChild(createSafeImg(ICON_FALLBACK, 'ct-empty-icon', ''));
        filterEmptyEl.appendChild(el('h3', 'ct-empty-title', 'Nenhum registro encontrado'));
        filterEmptyEl.appendChild(el('p', 'ct-empty-text', 'Ajuste a busca ou troque os filtros para visualizar outros registros desta categoria.'));
        const clearFiltersBtn = el('button', 'ct-btn', 'Limpar filtros');
        clearFiltersBtn.type = 'button';
        filterEmptyEl.appendChild(clearFiltersBtn);
        gridColumn.append(gridEl, filterEmptyEl);

        const detailEl = el('aside', 'ct-detail');
        detailEl.setAttribute('aria-label', 'Detalhes do colecionável');
        detailEl.hidden = true;

        workspace.append(gridColumn, detailEl);

        // ── Desafios da Categoria ──
        const challengesSection = el('section', 'ct-challenges');
        challengesSection.setAttribute('aria-label', 'Desafios da categoria');
        challengesSection.hidden = true;
        const chHead = el('div', 'ct-challenges-head');
        const chTitleWrap = el('div', '');
        const chEyebrow = el('span', 'ct-eyebrow', 'Metas do Guia de Campo');
        const chTitle = el('h3', 'ct-challenges-title', 'Desafios');
        chTitleWrap.append(chEyebrow, chTitle);
        const chMeta = el('span', 'ct-results-meta', '0/0');
        chHead.append(chTitleWrap, chMeta);
        const chGrid = el('div', 'ct-challenges-grid');
        challengesSection.append(chHead, chGrid);

        // ── Estado de Payload Vazio/Erro ──
        const errorEmptyEl = el('div', 'ct-empty');
        errorEmptyEl.setAttribute('role', 'status');
        errorEmptyEl.hidden = true;
        errorEmptyEl.appendChild(createSafeImg(ICON_COLLECTIONS, 'ct-empty-icon', ''));
        const errorTitle = el('h3', 'ct-empty-title', 'Acervo indisponível');
        const errorText = el('p', 'ct-empty-text', '');
        errorEmptyEl.append(errorTitle, errorText);

        rootEl.append(hero, errorEmptyEl, tabsBar, toolbar, workspace, challengesSection);

        const view = {
            container,
            state,
            rootEl,
            hero,
            heroDoneStrong,
            heroPctSpan,
            heroTrack,
            heroFill,
            pagesVal: pagesPill.val,
            challengesVal: challengesPill.val,
            chestsVal: chestsPill.val,
            tabsBar,
            tabNodes: new Map(),
            toolbar,
            searchInput,
            searchClear,
            filterButtons,
            resultsMeta,
            workspace,
            gridEl,
            cardNodes: new Map(),
            filterEmptyEl,
            detailEl,
            challengesSection,
            chTitle,
            chMeta,
            chGrid,
            errorEmptyEl,
            errorTitle,
            errorText,
            data: null,
            onAction: null,
            lastDetailUid: null,
            lastDetailUnlocked: null,
        };

        for (const def of FILTER_DEFS) {
            const btn = el('button', `ct-filter-chip ${def.cls}`.trim(), def.label);
            btn.type = 'button';
            btn.setAttribute('aria-pressed', 'false');
            btn.addEventListener('click', () => {
                if (view.state.statusFilter === def.id) return;
                view.state.statusFilter = def.id;
                updateFiltersUI(view);
                updateGridAndDetail(view);
                notify(view, 'filter', { filter: def.id });
            });
            filterGroup.appendChild(btn);
            filterButtons.set(def.id, btn);
        }

        searchInput.addEventListener('input', () => {
            view.state.searchQuery = searchInput.value;
            searchClear.hidden = searchInput.value.length === 0;
            updateGridAndDetail(view);
        });

        searchClear.addEventListener('click', () => {
            view.state.searchQuery = '';
            searchInput.value = '';
            searchClear.hidden = true;
            updateGridAndDetail(view);
            searchInput.focus();
        });

        clearFiltersBtn.addEventListener('click', () => {
            view.state.searchQuery = '';
            view.state.statusFilter = 'all';
            searchInput.value = '';
            searchClear.hidden = true;
            updateFiltersUI(view);
            updateGridAndDetail(view);
            notify(view, 'clear-filters', { categoryId: view.state.selectedCategoryId });
        });

        rootEl.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape' && view.state.selectedEntryUid) {
                ev.stopPropagation();
                closeDetail(view, true);
            }
        });

        if (container.firstChild) container.replaceChildren(rootEl);
        else container.appendChild(rootEl);

        mountedViews.set(container, view);
        return view;
    }

    function createTabNode(view, catId) {
        const btn = el('button', 'ct-tab');
        btn.type = 'button';
        btn.dataset.catId = catId;
        btn.setAttribute('aria-pressed', 'false');

        const top = el('div', 'ct-tab-top');
        const iconImg = createSafeImg(ICON_COLLECTIONS, 'ct-tab-icon', '');
        const meta = el('div', 'ct-tab-meta');
        const label = el('span', 'ct-tab-label', '');
        const countRow = el('div', 'ct-tab-count-row');
        const countText = el('span', '', '0/0');
        const seal = el('span', 'ct-tab-done-seal');
        seal.append(svgIcon('check', ''), el('span', '', '100%'));
        seal.hidden = true;
        countRow.append(countText, seal);
        meta.append(label, countRow);
        top.append(iconImg, meta);

        const track = el('div', 'ct-progress-track is-compact');
        const fill = el('div', 'ct-progress-fill');
        track.appendChild(fill);
        btn.append(top, track);

        btn.addEventListener('click', () => {
            if (view.state.selectedCategoryId === catId) return;
            view.state.selectedCategoryId = catId;
            updateTabsUI(view);
            updateGridAndDetail(view);
            updateChallengesUI(view);
            notify(view, 'select-category', { categoryId: catId });
        });

        return { btn, iconImg, label, countText, seal, fill };
    }

    function updateTabsUI(view) {
        const data = view.data;
        if (!data) return;

        const descriptors = [
            {
                id: 'all',
                label: 'Todas',
                icon: ICON_COLLECTIONS,
                done: data.overall.done,
                total: data.overall.total,
                pct: data.overall.pct,
                completed: data.overall.total > 0 && data.overall.done >= data.overall.total,
            },
            ...data.categories,
        ];

        const validIds = new Set(descriptors.map((d) => d.id));
        if (!validIds.has(view.state.selectedCategoryId)) {
            view.state.selectedCategoryId = 'all';
        }

        descriptors.forEach((desc, idx) => {
            let ref = view.tabNodes.get(desc.id);
            if (!ref) {
                ref = createTabNode(view, desc.id);
                view.tabNodes.set(desc.id, ref);
            }
            const isActive = view.state.selectedCategoryId === desc.id;
            ref.btn.classList.toggle('is-active', isActive);
            ref.btn.classList.toggle('is-completed', desc.completed);
            ref.btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            setImgSrcSafe(ref.iconImg, desc.icon);
            ref.label.textContent = desc.label;
            ref.countText.textContent = `${desc.done}/${desc.total}`;
            ref.seal.hidden = !desc.completed;
            setBarProgress(ref.fill, desc.pct, desc.completed);

            if (view.tabsBar.children[idx] !== ref.btn) {
                view.tabsBar.insertBefore(ref.btn, view.tabsBar.children[idx] || null);
            }
        });

        for (const [id, ref] of view.tabNodes.entries()) {
            if (!validIds.has(id)) {
                ref.btn.remove();
                view.tabNodes.delete(id);
            }
        }
    }

    function updateFiltersUI(view) {
        for (const [id, btn] of view.filterButtons.entries()) {
            const active = view.state.statusFilter === id;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        view.searchClear.hidden = view.state.searchQuery.length === 0;
    }

    function createCardNode(view, uid) {
        const btn = el('button', 'ct-card');
        btn.type = 'button';
        btn.dataset.uid = uid;
        btn.setAttribute('role', 'listitem');
        btn.setAttribute('aria-pressed', 'false');

        const stage = el('div', 'ct-card-stage');
        const ornament = createSafeImg(ICON_INDEX_BORDER, 'ct-card-border-ornament', '');
        const iconImg = createSafeImg(ICON_FALLBACK, 'ct-card-icon', '');
        const countBadge = el('span', 'ct-card-count', '');
        countBadge.hidden = true;
        const lockBadge = el('span', 'ct-card-lock-badge');
        lockBadge.appendChild(svgIcon('lock', ''));
        lockBadge.hidden = true;
        stage.append(ornament, iconImg, countBadge, lockBadge);

        const body = el('div', 'ct-card-body');
        const titleEl = el('h3', 'ct-card-title', '');
        const chipsEl = el('div', 'ct-card-chips');
        const hintEl = el('p', 'ct-card-hint', '');
        hintEl.hidden = true;
        const metaEl = el('div', 'ct-card-meta');
        metaEl.hidden = true;
        body.append(titleEl, chipsEl, hintEl, metaEl);
        btn.append(stage, body);

        const ref = {
            btn,
            iconImg,
            countBadge,
            lockBadge,
            titleEl,
            chipsEl,
            hintEl,
            metaEl,
            entry: null,
            sig: '',
        };

        btn.addEventListener('click', () => {
            const entry = ref.entry;
            if (!entry) return;
            if (view.state.selectedEntryUid === entry.uid) {
                closeDetail(view, false);
                return;
            }
            view.state.selectedEntryUid = entry.uid;
            syncSelectionClasses(view);
            renderDetailPanel(view, entry, true);
            notify(view, 'select-entry', {
                categoryId: entry.categoryId,
                key: entry.key,
                unlocked: entry.unlocked,
            });
        });

        return ref;
    }

    function updateCardNode(ref, entry) {
        ref.entry = entry;
        const sig = [
            entry.unlocked ? 1 : 0,
            entry.label,
            entry.icon,
            entry.count,
            entry.method?.id || '',
            entry.rarity?.label || '',
            entry.region,
            entry.hint,
            entry.firstDiscoveredAt,
            entry.categoryId,
        ].join('|');

        if (ref.sig === sig) return;
        ref.sig = sig;

        ref.btn.classList.toggle('is-unlocked', entry.unlocked);
        ref.btn.classList.toggle('is-locked', !entry.unlocked);
        setImgSrcSafe(ref.iconImg, entry.icon);
        ref.iconImg.alt = entry.unlocked ? entry.label : 'Registro não descoberto';

        if (entry.unlocked) {
            ref.lockBadge.hidden = true;
            if (entry.count > 1) {
                ref.countBadge.textContent = `x${entry.count}`;
                ref.countBadge.hidden = false;
            } else {
                ref.countBadge.hidden = true;
            }
            ref.titleEl.textContent = entry.label;
        } else {
            ref.countBadge.hidden = true;
            ref.lockBadge.hidden = false;
            ref.titleEl.textContent = getLockedDisplayTitle(entry);
        }

        const chips = [];
        if (!entry.unlocked) {
            chips.push(el('span', 'ct-chip is-locked', 'Faltando'));
        }
        if (entry.method) {
            chips.push(el('span', `ct-chip is-method-${entry.method.id}`, entry.method.label));
        }
        if (entry.unlocked && entry.rarity) {
            chips.push(el('span', `ct-chip ${entry.rarity.cls}`, entry.rarity.label));
        }
        ref.chipsEl.replaceChildren(...chips);
        ref.chipsEl.hidden = chips.length === 0;

        if (!entry.unlocked && entry.hint) {
            ref.hintEl.textContent = entry.hint;
            ref.hintEl.hidden = false;
        } else {
            ref.hintEl.hidden = true;
        }

        const metaLines = [];
        if (entry.region) {
            const line = el('span', '');
            line.append(el('strong', '', 'Região: '), document.createTextNode(entry.region));
            metaLines.push(line);
        }
        if (entry.unlocked && entry.firstDiscoveredAt) {
            const line = el('span', '');
            line.append(el('strong', '', 'Descoberto: '), document.createTextNode(entry.firstDiscoveredAt));
            metaLines.push(line);
        }
        ref.metaEl.replaceChildren(...metaLines);
        ref.metaEl.hidden = metaLines.length === 0;
    }

    function syncSelectionClasses(view) {
        for (const [uid, ref] of view.cardNodes.entries()) {
            const selected = view.state.selectedEntryUid === uid && !ref.btn.hidden;
            ref.btn.classList.toggle('is-selected', selected);
            ref.btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
        }
    }

    function closeDetail(view, restoreFocus) {
        const prevUid = view.state.selectedEntryUid;
        view.state.selectedEntryUid = null;
        view.lastDetailUid = null;
        view.lastDetailUnlocked = null;
        view.lastDetailSig = null;
        view.detailEl.hidden = true;
        view.detailEl.replaceChildren();
        view.workspace.classList.remove('has-detail');
        syncSelectionClasses(view);
        if (restoreFocus && prevUid) {
            const prevRef = view.cardNodes.get(prevUid);
            prevRef?.btn?.focus?.();
        }
    }

    function buildDetailRow(term, value) {
        const row = el('div', 'ct-detail-row');
        row.append(el('dt', '', term), el('dd', '', value));
        return row;
    }

    function renderDetailPanel(view, entry, forceAnimate) {
        if (!entry) {
            closeDetail(view, false);
            return;
        }

        const detailSig = [
            entry.uid,
            entry.unlocked ? 1 : 0,
            entry.label,
            entry.icon,
            entry.count,
            entry.method?.id || '',
            entry.rarity?.label || '',
            entry.region,
            entry.hint,
            entry.description,
            entry.firstDiscoveredAt,
            entry.source,
        ].join('|');

        if (!forceAnimate && view.lastDetailSig === detailSig && !view.detailEl.hidden) {
            return;
        }

        const shouldAnimate = forceAnimate
            || view.lastDetailUid !== entry.uid
            || view.lastDetailUnlocked !== entry.unlocked;
        view.lastDetailUid = entry.uid;
        view.lastDetailUnlocked = entry.unlocked;
        view.lastDetailSig = detailSig;

        view.workspace.classList.add('has-detail');
        view.detailEl.hidden = false;
        view.detailEl.classList.toggle('is-unlocked', entry.unlocked);
        view.detailEl.classList.toggle('is-locked', !entry.unlocked);

        if (shouldAnimate) {
            view.detailEl.style.animation = 'none';
            void view.detailEl.offsetWidth;
            view.detailEl.style.animation = '';
        }

        const head = el('div', 'ct-detail-head');
        const titleWrap = el('div', 'ct-detail-title-wrap');
        titleWrap.append(
            el('span', 'ct-eyebrow', entry.categoryLabel),
            el('h3', 'ct-detail-title', entry.unlocked ? entry.label : 'Registro não descoberto'),
        );
        const closeBtn = el('button', 'ct-detail-close');
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Fechar detalhes');
        closeBtn.appendChild(svgIcon('close', ''));
        closeBtn.addEventListener('click', () => closeDetail(view, true));
        head.append(titleWrap, closeBtn);

        const stage = el('div', 'ct-detail-stage');
        stage.append(
            el('span', 'ct-detail-halo'),
            el('span', 'ct-detail-ring'),
            createSafeImg(entry.icon, 'ct-detail-icon', entry.unlocked ? entry.label : 'Silhueta desconhecida'),
        );

        const badges = el('div', 'ct-detail-badges');
        if (entry.unlocked) {
            badges.appendChild(el('span', 'ct-chip is-collected', 'Coletado'));
        } else {
            badges.appendChild(el('span', 'ct-chip is-locked', 'Faltando'));
        }
        if (entry.method) {
            badges.appendChild(el('span', `ct-chip is-method-${entry.method.id}`, entry.method.label));
        }
        if (entry.unlocked && entry.rarity) {
            badges.appendChild(el('span', `ct-chip ${entry.rarity.cls}`, entry.rarity.label));
        }
        if (entry.unlocked && entry.count > 1) {
            badges.appendChild(el('span', 'ct-chip', `x${entry.count}`));
        }

        const list = el('dl', 'ct-detail-list');
        list.appendChild(buildDetailRow('Categoria', entry.categoryLabel));
        if (entry.region) list.appendChild(buildDetailRow('Região', entry.region));
        if (entry.method) {
            list.appendChild(buildDetailRow(entry.unlocked ? 'Método' : 'Método sugerido', entry.method.label));
        }
        if (entry.unlocked) {
            if (entry.rarity) list.appendChild(buildDetailRow('Raridade', entry.rarity.label));
            if (entry.firstDiscoveredAt) list.appendChild(buildDetailRow('Descoberto em', entry.firstDiscoveredAt));
            list.appendChild(buildDetailRow('Registros', String(entry.count)));
            if (entry.source) list.appendChild(buildDetailRow('Origem', entry.source));
        }

        const blocks = [head, stage, badges, list];

        if (entry.unlocked && entry.description) {
            const descBox = el('div', 'ct-detail-box');
            descBox.append(
                el('span', 'ct-detail-box-label', 'Registro de Campo'),
                el('p', 'ct-detail-box-text', entry.description),
            );
            blocks.push(descBox);
        }

        if (entry.hint) {
            const hintBox = el('div', 'ct-detail-box');
            hintBox.append(
                el('span', 'ct-detail-box-label', entry.unlocked ? 'Pista original' : 'Pista sem spoiler'),
                el('p', 'ct-detail-box-text is-hint', entry.hint),
            );
            blocks.push(hintBox);
        } else if (!entry.unlocked) {
            const hintBox = el('div', 'ct-detail-box');
            hintBox.append(
                el('span', 'ct-detail-box-label', 'Exploração'),
                el('p', 'ct-detail-box-text is-hint', 'Explore Hogwarts, Hogsmeade e as Terras Altas usando Revelio ou Accio para revelar este registro.'),
            );
            blocks.push(hintBox);
        }

        view.detailEl.replaceChildren(...blocks);
    }

    function updateGridAndDetail(view) {
        const data = view.data;
        if (!data) return;

        const q = normalizeText(view.state.searchQuery.trim());
        const visible = data.allEntries.filter((entry) => entryMatchesFilters(entry, view.state, q));
        const liveUids = new Set();

        visible.forEach((entry, idx) => {
            liveUids.add(entry.uid);
            let ref = view.cardNodes.get(entry.uid);
            if (!ref) {
                ref = createCardNode(view, entry.uid);
                view.cardNodes.set(entry.uid, ref);
            }
            ref.btn.hidden = false;
            updateCardNode(ref, entry);
            if (view.gridEl.children[idx] !== ref.btn) {
                view.gridEl.insertBefore(ref.btn, view.gridEl.children[idx] || null);
            }
        });

        for (const [uid, ref] of view.cardNodes.entries()) {
            if (!liveUids.has(uid)) {
                ref.btn.hidden = true;
            }
        }

        view.resultsMeta.textContent = visible.length === 1 ? '1 item' : `${visible.length} itens`;
        view.gridEl.hidden = visible.length === 0;
        view.filterEmptyEl.hidden = visible.length > 0;

        const selectedEntry = view.state.selectedEntryUid
            ? visible.find((e) => e.uid === view.state.selectedEntryUid) || null
            : null;

        if (selectedEntry) {
            renderDetailPanel(view, selectedEntry, false);
        } else if (view.state.selectedEntryUid) {
            const existsGlobal = data.allEntries.find((e) => e.uid === view.state.selectedEntryUid);
            if (!existsGlobal || !entryMatchesFilters(existsGlobal, view.state, q)) {
                closeDetail(view, false);
            }
        } else {
            view.workspace.classList.remove('has-detail');
            view.detailEl.hidden = true;
        }

        syncSelectionClasses(view);
    }

    function updateChallengesUI(view) {
        const data = view.data;
        if (!data) return;

        let list = [];
        let heading = 'Desafios da Categoria';

        if (view.state.selectedCategoryId === 'all') {
            list = data.challenges.items;
            heading = 'Desafios do Guia';
        } else {
            const cat = data.categories.find((c) => c.id === view.state.selectedCategoryId);
            list = cat ? cat.challenges : [];
            heading = cat ? `Desafios — ${cat.label}` : 'Desafios da Categoria';
        }

        if (!Array.isArray(list) || list.length === 0) {
            view.challengesSection.hidden = true;
            view.chGrid.replaceChildren();
            return;
        }

        const doneCount = list.filter((c) => c.completed).length;
        view.chTitle.textContent = heading;
        view.chMeta.textContent = `${doneCount}/${list.length} concluídos`;
        view.challengesSection.hidden = false;

        const cards = list.map((ch) => {
            const card = el('article', `ct-ch-card${ch.completed ? ' is-completed' : ''}`);
            card.appendChild(createSafeImg(ch.icon, 'ct-ch-icon', ''));

            const body = el('div', 'ct-ch-body');
            const top = el('div', 'ct-ch-top');
            top.appendChild(el('h4', 'ct-ch-title', ch.title));
            if (ch.xpReward > 0) {
                top.appendChild(el('span', 'ct-ch-xp', `+${ch.xpReward} XP`));
            }
            body.appendChild(top);
            if (ch.description) {
                body.appendChild(el('p', 'ct-ch-desc', ch.description));
            }

            const track = el('div', 'ct-progress-track is-compact');
            const fill = el('div', 'ct-progress-fill');
            setBarProgress(fill, ch.pct, ch.completed);
            track.appendChild(fill);

            const statusText = ch.claimed
                ? 'Resgatado'
                : (ch.completed ? 'Concluído' : `${ch.pct}%`);
            const meta = el('div', 'ct-ch-meta');
            meta.append(
                el('span', '', `${ch.current}/${ch.target}`),
                el('span', '', statusText),
            );
            body.append(track, meta);
            card.appendChild(body);
            return card;
        });

        view.chGrid.replaceChildren(...cards);
    }

    function render(container, payload = {}, onAction = null) {
        if (!container) return;
        const view = ensureMountedView(container);
        view.onAction = typeof onAction === 'function' ? onAction : null;

        const isObject = Boolean(payload && typeof payload === 'object');
        const isEmpty = !isObject || Object.keys(payload).length === 0;
        const isFailed = isObject && payload.ok === false;

        if (isEmpty || isFailed) {
            view.errorTitle.textContent = isFailed ? 'Falha ao carregar o Acervo' : 'Aguardando dados do Acervo';
            view.errorText.textContent = isFailed
                ? String(payload.reason || payload.message || 'Não foi possível consultar seu progresso de colecionáveis agora.')
                : 'Seu progresso de colecionáveis ainda não foi carregado. Feche e reabra o livro ou tente novamente em instantes.';
            view.errorEmptyEl.hidden = false;
            view.tabsBar.hidden = true;
            view.toolbar.hidden = true;
            view.workspace.hidden = true;
            view.challengesSection.hidden = true;
            view.heroDoneStrong.textContent = '0 / 0';
            view.heroPctSpan.textContent = '0%';
            setBarProgress(view.heroFill, 0, false);
            view.pagesVal.textContent = '0';
            view.challengesVal.textContent = '0/0';
            view.chestsVal.textContent = '0';
            return;
        }

        const data = normalizePayload(payload);
        view.data = data;

        view.errorEmptyEl.hidden = true;
        view.tabsBar.hidden = false;
        view.toolbar.hidden = false;
        view.workspace.hidden = false;

        // Hero
        view.heroDoneStrong.textContent = `${data.overall.done} / ${data.overall.total}`;
        view.heroPctSpan.textContent = `${data.overall.pct}%`;
        view.heroTrack.setAttribute('aria-valuenow', String(data.overall.pct));
        setBarProgress(view.heroFill, data.overall.pct, data.overall.total > 0 && data.overall.done >= data.overall.total);

        view.pagesVal.textContent = String(data.fieldGuidePages);
        view.challengesVal.textContent = `${data.challenges.done}/${data.challenges.total}`;
        view.chestsVal.textContent = String(data.chestsOpened);

        // Mantém valor do input de busca sincronizado sem perder foco
        if (document.activeElement !== view.searchInput && view.searchInput.value !== view.state.searchQuery) {
            view.searchInput.value = view.state.searchQuery;
        }

        updateTabsUI(view);
        updateFiltersUI(view);
        updateGridAndDetail(view);
        updateChallengesUI(view);
    }

    const api = {
        render,
    };

    if (root) {
        root.ViccsCollectiblesTab = api;
    }
    if (typeof module !== 'undefined' && module && module.exports) {
        module.exports = api;
    }
}(typeof window !== 'undefined' ? window : globalThis));
