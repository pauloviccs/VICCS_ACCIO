// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Studio CEF App
// Arquivo: ui/studio/app.js
// Descrição: Lógica completa das 5 abas (Props, Gizmo, NPCs,
//            Diálogos/Recompensas e Mundo) com enhanceSelects().
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const Art = global.ViccsBuilderCatalogArt || {};
    const Constants = global.ViccsBuilderConstants || {};

    const CATEGORY_TO_LEGACY_SVG = Object.freeze({
        'Artes das Trevas': 'Artes das Trevas & Curiosidades',
        'Baús & Recipientes': 'Baús & Recipientes',
        'Estantes & Livros': 'Biblioteca & Estudo',
        'Decoração': 'Decoração Geral',
        'Iluminação': 'Iluminação & Braseiros',
        'Cadeiras': 'Mobília · Cadeiras & Bancos',
        'Camas': 'Mobília · Camas',
        'Mesas': 'Mobília · Mesas & Armários',
        'Mobília': 'Mobília · Mesas & Armários',
        'Plantas & Herbologia': 'Plantas & Vasos',
        'Poções & Alquimia': 'Poções & Ingredientes',
        'Quadribol & Troféus': 'Quadribol & Troféus',
        'Natureza / Pedras / Árvores': 'Recursos & Colheita',
        'Tapetes & Brasões': 'Tapetes, Tapeçarias & Brasões',
        'Estruturas / Arquitetura': 'Decoração Geral',
    });

    const COST_META = Constants.PROP_VISUAL_COSTS || {
        leve: { id: 'leve', label: 'Leve' },
        medio: { id: 'medio', label: 'Médio' },
        alto: { id: 'alto', label: 'Alto' },
    };

    function normalizeSearchText(raw) {
        return String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    function enrichCatalogItem(raw) {
        if (!raw || !raw.id || !raw.model) return null;
        const legacyCategory = String(raw.legacyCategory || raw.category || 'Decoração Geral');
        const category = raw.legacyCategory
            ? String(raw.category || 'Decoração')
            : (Constants.classifyPropCategory ? Constants.classifyPropCategory({ ...raw, legacyCategory }) : String(raw.category || 'Decoração'));
        const computed = (raw.visualCost && Number.isFinite(Number(raw.costScore)))
            ? { visualCost: String(raw.visualCost), costScore: Number(raw.costScore) }
            : (Constants.computePropVisualCost ? Constants.computePropVisualCost(raw) : { visualCost: 'medio', costScore: 50 });
        const tags = Array.isArray(raw.tags)
            ? raw.tags.map((t) => String(t).toLowerCase())
            : [];
        return {
            ...raw,
            id: String(raw.id),
            label: String(raw.label || raw.id),
            category,
            legacyCategory,
            tags,
            model: String(raw.model),
            visualCost: computed.visualCost,
            costScore: computed.costScore,
        };
    }

    const baseLocalCatalog = Array.isArray(Constants.PROP_CATALOG)
        ? Constants.PROP_CATALOG.map(enrichCatalogItem).filter(Boolean)
        : [];
    const baseLocalCategories = Array.isArray(Constants.PROP_CATEGORIES) && Constants.PROP_CATEGORIES.length > 0
        ? [...Constants.PROP_CATEGORIES]
        : [...new Set(baseLocalCatalog.map((it) => it.category))];

    const state = {
        activeTab: 'props',
        mode: 'panel',
        scope: null,
        gizmoMode: 'translate',
        gizmoSpace: 'world',
        flyMode: false,
        allPropsCatalog: baseLocalCatalog,
        catalogCostFilter: '',
        catalog: { total: baseLocalCatalog.length, categories: baseLocalCategories, items: baseLocalCatalog },
        selectedCatalog: null,
        props: [],
        levelOverrides: [],
        selectedProp: null,
        npcs: [],
        npcDraft: createBlankNpc(null),
        dialogues: [],
        dlgDraft: createBlankDialogue(),
        selectedNodeId: 'n1',
        shops: [],
        shopDraft: createBlankShop(),
        shopItemsCatalog: { total: 0, categories: [], items: [] },
        catalogs: {
            items: { total: 0, categories: [], list: [] },
            spells: [],
            groups: [],
            eras: [],
            flags: [],
            houses: [
                { id: 'gryffindor', label: 'Grifinória' },
                { id: 'slytherin', label: 'Sonserina' },
                { id: 'ravenclaw', label: 'Corvinal' },
                { id: 'hufflepuff', label: 'Lufa-Lufa' },
            ],
            sfx: [],
            vfx: [],
            npcRoles: [],
            interactionModes: [],
            externalShops: [],
        },
        presets: { characters: [], archetypes: [], beasts: [], curatedAnimations: [], roles: [], behaviors: [] },
        animations: { total: 0, items: [] },
        stats: {},
    };

    function emitToClient(eventName, payload) {
        try {
            if (typeof global.callEvent === 'function') {
                global.callEvent(eventName, JSON.stringify(payload || {}));
            }
        } catch (_) { }
    }

    function enhanceSelectsSafe() {
        try {
            global.ViccsOrnaments?.enhanceSelects?.(document);
        } catch (_) { }
    }

    function setFeedback(ok, message) {
        const el = $('studio-feedback');
        if (!el) return;
        el.textContent = String(message || '');
        el.classList.remove('ok', 'error');
        if (ok === true) el.classList.add('ok');
        if (ok === false) el.classList.add('error');
    }

    function createBlankNpc(scopeOverride = null) {
        const sc = scopeOverride && typeof scopeOverride === 'object' ? scopeOverride : null;
        return {
            npcId: `npc_${String(Date.now()).slice(-5)}`,
            name: 'Novo Personagem',
            title: 'Habitante',
            role: 'generic',
            showNametag: true,
            enabled: true,
            engine: 'human',
            modelId: 'EleazarFig',
            coatColor: 'Default',
            gender: 'male',
            look: null,
            wand: false,
            prop: null,
            position: sc?.position ? { ...sc.position } : { x: 366784, y: -461527, z: -82610 },
            map: sc?.map || 'Overland',
            areaId: sc?.areaId ?? null,
            virtualWorld: Number(sc?.virtualWorld) || 0,
            yaw: 0,
            scale: 1,
            disposition: 'friendly',
            behavior: { type: 'idle', waypoints: [] },
            animations: { mode: 'loop', items: [], playOnlyWhenPlayersNear: true },
            interaction: { primaryAction: 'auto', interactAnim: 'none', interactAnimOptIn: false, promptLabel: 'Falar com Novo Personagem', radius: 240, promptDistance: 210, requiredHouse: '', requiredGroup: '' },
            links: { dialogueId: '', shopId: '' },
            audio: { onOpenCue: '', onCloseCue: '', onTradeCue: '' },
            vfx: { onOpenVfx: '', onTradeVfx: '' },
        };
    }

    function createBlankShop(npc = null) {
        const suffix = String(Date.now()).slice(-5);
        return {
            shopId: npc?.npcId ? `shop_${npc.npcId}`.slice(0, 48) : `shop_${suffix}`,
            label: npc?.name ? `Loja de ${npc.name}` : 'Nova Loja Arcana',
            description: '',
            currency: 'galleons',
            npcId: npc?.npcId || null,
            linkNpcId: npc?.npcId || null,
            enabled: true,
            greeting: 'Bem-vindo(a)! Veja o que tenho no estoque hoje.',
            thanksBuyMsg: 'Obrigado pela compra! Faça bom uso.',
            thanksSellMsg: 'Negócio fechado! Aqui estão os seus Galeões.',
            openCue: 'UI_Menu_Open',
            buyCue: 'fgb_magic_item_pickup_Play',
            sellCue: 'fgb_magic_item_pickup_Play',
            errorCue: 'UI_Vendor_Not_Enough_Money',
            openVfx: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
            tradeVfx: '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
            thanksAnim: 'none',
            requiredHouse: '',
            requiredGroup: '',
            offers: [],
        };
    }

    function createBlankDialogue() {
        return {
            dialogueId: `dlg_${String(Date.now()).slice(-5)}`,
            label: 'Novo Diálogo',
            start: 'n1',
            nodes: {
                n1: {
                    speaker: '{npc.name}',
                    text: 'Saudações, {player.name}! Em que posso ajudar hoje?',
                    anim: '',
                    options: [
                        { id: 'o_presente', label: 'Aceitar lembrança', conditions: [{ type: 'notClaimed', value: '', amount: 0 }], rewards: [{ type: 'galleons', amount: 5 }], once: true, cooldownMs: 0, next: null, end: true },
                        { id: 'o_sair', label: 'Até logo.', conditions: [], rewards: [], once: false, cooldownMs: 0, next: null, end: true },
                    ],
                },
            },
        };
    }

    // Tabs
    const tabBtns = [...document.querySelectorAll('.tab-btn')];
    const tabPanels = {
        props: $('tab-props'),
        transform: $('tab-transform'),
        npcs: $('tab-npcs'),
        dialogues: $('tab-dialogues'),
        shops: $('tab-shops'),
        world: $('tab-world'),
    };

    function switchTab(tabId) {
        state.activeTab = tabId;
        for (const b of tabBtns) b.setAttribute('aria-selected', String(b.dataset.tab === tabId));
        for (const [k, el] of Object.entries(tabPanels)) el?.classList.toggle('hidden', k !== tabId);
        enhanceSelectsSafe();
    }
    for (const b of tabBtns) b.addEventListener('click', () => switchTab(b.dataset.tab));

    // Header / Ornaments
    if (global.ViccsOrnaments) {
        global.ViccsOrnaments.injectFrameCorners?.($('studio-panel'));
        $('studio-divider')?.appendChild(global.ViccsOrnaments.createDivider());
    }

    function renderQuickPills() {
        const host = $('quick-pills');
        if (!host) return;
        host.textContent = '';
        const items = [
            { label: `Props: ${state.stats.totalProps || state.props.length}`, on: true },
            { label: `NPCs: ${state.npcs.length}`, on: state.npcs.length > 0 },
            { label: state.flyMode ? 'Voo: ON' : 'Voo: OFF', on: state.flyMode },
        ];
        for (const it of items) {
            const sp = document.createElement('span');
            sp.className = `state-pill${it.on ? ' active' : ''}`;
            sp.textContent = it.label;
            host.appendChild(sp);
        }
    }

    // ═══ ABA 1: PROPS & CATÁLOGO VISUAL ═════════════════════════════════════
    function mergeServerCatalogItems(serverItems) {
        if (!Array.isArray(serverItems) || serverItems.length === 0) return;
        const byId = new Map((state.allPropsCatalog || []).map((it) => [it.id.toLowerCase(), it]));
        const byModel = new Set((state.allPropsCatalog || []).map((it) => it.model.toLowerCase()));
        for (const raw of serverItems) {
            const enriched = enrichCatalogItem(raw);
            if (!enriched) continue;
            const idKey = enriched.id.toLowerCase();
            const modelKey = enriched.model.toLowerCase();
            if (byId.has(idKey)) {
                const existing = byId.get(idKey);
                if (enriched.renderRisk && !existing.renderRisk) existing.renderRisk = enriched.renderRisk;
                if (raw.validated === false) existing.validated = false;
                continue;
            }
            if (byModel.has(modelKey)) continue;
            byId.set(idKey, enriched);
            byModel.add(modelKey);
        }
        state.allPropsCatalog = [...byId.values()];
        state.catalog.total = state.allPropsCatalog.length;
        state.catalog.categories = Array.isArray(Constants.PROP_CATEGORIES) && Constants.PROP_CATEGORIES.length > 0
            ? Constants.PROP_CATEGORIES.filter((c) => state.allPropsCatalog.some((x) => x.category === c))
            : [...new Set(state.allPropsCatalog.map((x) => x.category))].sort();
        for (const item of state.allPropsCatalog) {
            if (!state.catalog.categories.includes(item.category)) {
                state.catalog.categories.push(item.category);
            }
        }
    }

    function resolveArtForProp(item) {
        const mappedCat = CATEGORY_TO_LEGACY_SVG[item?.category] || item?.legacyCategory || item?.category;
        const probeItem = item?.iconHint
            ? { ...item, id: item.iconHint, category: mappedCat }
            : { ...item, category: mappedCat };
        const fallback = Art.categoryFallback ? Art.categoryFallback(mappedCat) : '';
        const resolved = Art.resolvePropArt ? Art.resolvePropArt(probeItem) : { src: fallback, fallback, isNativeIcon: false, isHlPropIcon: false };
        if (!resolved.isHlPropIcon && item?.iconHint && Art.resolvePropArt) {
            const retry = Art.resolvePropArt({ id: item.iconHint, label: item.label, category: mappedCat, model: item.model });
            if (retry?.isHlPropIcon) return retry;
        }
        return resolved.src ? resolved : { ...resolved, src: fallback, fallback };
    }

    function getFilteredCatalog(ignoreCost = false) {
        const all = state.allPropsCatalog.length > 0 ? state.allPropsCatalog : (state.catalog.items || []);
        const q = normalizeSearchText($('inp-cat-search')?.value || '').trim();
        const catFilter = String($('sel-cat-filter')?.value || '').trim();
        const costFilter = ignoreCost ? '' : String(state.catalogCostFilter || '').trim();

        return all.filter((item) => {
            if (catFilter && item.category !== catFilter && item.legacyCategory !== catFilter) return false;
            if (costFilter && item.visualCost !== costFilter) return false;
            if (!q) return true;
            const tagsText = Array.isArray(item.tags) ? item.tags.join(' ') : '';
            const hay = normalizeSearchText(`${item.label || ''} ${item.id || ''} ${item.category || ''} ${item.legacyCategory || ''} ${item.model || ''} ${tagsText}`);
            return hay.includes(q);
        });
    }

    function updateCostFilterPills(scopeItems) {
        const bar = $('cat-cost-bar');
        if (!bar) return;
        const counts = { all: scopeItems.length, leve: 0, medio: 0, alto: 0 };
        for (const it of scopeItems) {
            if (it.visualCost === 'leve') counts.leve += 1;
            else if (it.visualCost === 'alto') counts.alto += 1;
            else counts.medio += 1;
        }
        const labels = {
            '': `Todos (${counts.all})`,
            leve: `Leve (${counts.leve})`,
            medio: `Médio (${counts.medio})`,
            alto: `Alto (${counts.alto})`,
        };
        const btns = bar.querySelectorAll ? [...bar.querySelectorAll('.cost-pill')] : [];
        for (const btn of btns) {
            const key = String(btn.dataset?.cost || '');
            const isActive = key === String(state.catalogCostFilter || '');
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
            if (labels[key] !== undefined) btn.textContent = labels[key];
        }
    }

    function renderCategoryChips() {
        const bar = $('cat-chips-bar');
        const catSel = $('sel-cat-filter');
        if (!bar) return;
        const activeCat = catSel?.value || '';
        const categories = Array.isArray(state.catalog.categories) ? state.catalog.categories : [];
        bar.textContent = '';

        const makeChip = (val, label, iconSrc) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = `cat-chip${activeCat === val ? ' active' : ''}`;
            if (iconSrc) {
                const img = document.createElement('img');
                img.src = iconSrc;
                img.alt = '';
                chip.appendChild(img);
            }
            const span = document.createElement('span');
            span.textContent = label;
            chip.appendChild(span);
            chip.addEventListener('click', () => {
                if (catSel) catSel.value = val;
                enhanceSelectsSafe();
                renderCategoryChips();
                renderCatalog();
            });
            return chip;
        };

        bar.appendChild(makeChip('', 'Todas', null));
        for (const cat of categories) {
            const short = cat.replace(/^Mobília ·\s*/i, '').replace(/\s*\/.*/, '').trim();
            const legacyCat = CATEGORY_TO_LEGACY_SVG[cat] || cat;
            const thumb = Art.categoryFallback ? Art.categoryFallback(legacyCat) : null;
            bar.appendChild(makeChip(cat, short || cat, thumb));
        }
    }

    function renderCatalog() {
        const listEl = $('catalog-list');
        const countEl = $('catalog-count');
        const catSel = $('sel-cat-filter');
        const armedPill = $('armed-asset-pill');
        if (!listEl) return;

        if (armedPill) {
            if (state.selectedCatalog) {
                armedPill.textContent = `Armado: ${Art.formatDisplayLabel ? Art.formatDisplayLabel(state.selectedCatalog.label) : state.selectedCatalog.label}`;
                armedPill.classList.add('active');
            } else {
                armedPill.textContent = 'Nenhum selecionado';
                armedPill.classList.remove('active');
            }
        }

        if (catSel && Array.isArray(state.catalog.categories) && catSel.options.length <= 1) {
            const cur = catSel.value;
            catSel.textContent = '';
            const allOpt = document.createElement('option');
            allOpt.value = '';
            allOpt.textContent = 'Todas as Categorias';
            catSel.appendChild(allOpt);
            for (const c of state.catalog.categories) {
                const o = document.createElement('option');
                o.value = c;
                o.textContent = c;
                catSel.appendChild(o);
            }
            catSel.value = cur;
        }
        renderCategoryChips();

        const allTotal = state.allPropsCatalog.length > 0 ? state.allPropsCatalog.length : (state.catalog.total || (state.catalog.items || []).length);
        const scopeNoCost = getFilteredCatalog(true);
        updateCostFilterPills(scopeNoCost);

        const riskRank = (item) => (item?.renderRisk === 'blueprint' ? 2 : (item?.renderRisk ? 1 : 0));
        const items = getFilteredCatalog(false).sort((a, b) => {
            const r = riskRank(a) - riskRank(b);
            if (r !== 0) return r;
            return String(a.label || '').localeCompare(String(b.label || ''), 'pt-BR');
        });
        if (countEl) countEl.textContent = `exibindo ${items.length} de ${allTotal} props`;
        listEl.textContent = '';

        if (items.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'catalog-empty';
            const msg = document.createElement('p');
            msg.textContent = 'Nenhum prop encontrado com os filtros atuais.';
            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = 'btn-secondary btn-compact';
            resetBtn.textContent = 'Limpar filtros';
            resetBtn.addEventListener('click', () => {
                if ($('inp-cat-search')) $('inp-cat-search').value = '';
                if ($('sel-cat-filter')) $('sel-cat-filter').value = '';
                state.catalogCostFilter = '';
                enhanceSelectsSafe();
                renderCatalog();
            });
            empty.appendChild(msg);
            empty.appendChild(resetBtn);
            listEl.appendChild(empty);
            return;
        }

        for (const item of items) {
            const card = document.createElement('div');
            card.className = `asset-card${state.selectedCatalog?.id === item.id ? ' selected' : ''}`;
            card.setAttribute('role', 'button');
            card.tabIndex = 0;

            const thumbWrap = document.createElement('div');
            const art = resolveArtForProp(item);
            const isSvgFallback = !art.isNativeIcon || /\.svg(?:[?#].*)?$/i.test(String(art.src || ''));
            thumbWrap.className = `asset-thumb-wrap${art.isHlPropIcon ? ' is-hl-prop' : (isSvgFallback ? ' is-fallback' : '')}`;
            const img = document.createElement('img');
            img.className = `asset-thumb${art.isHlPropIcon ? ' is-hl-prop-img' : (isSvgFallback ? ' is-fallback-svg' : '')}`;
            img.alt = item.label || item.id;
            img.src = art.src || art.fallback || '';
            img.onerror = () => {
                if (art.fallback && img.src !== art.fallback) {
                    img.src = art.fallback;
                    img.classList.remove('is-hl-prop-img');
                    img.classList.add('is-fallback-svg');
                    thumbWrap.classList.remove('is-hl-prop');
                    thumbWrap.classList.add('is-fallback');
                    badge.textContent = 'Categoria';
                    badge.classList.add('is-fallback');
                }
            };
            thumbWrap.appendChild(img);

            const badge = document.createElement('span');
            badge.className = `asset-badge${art.isNativeIcon ? ' is-native' : ' is-fallback'}`;
            if (item.renderRisk === 'sublevel') {
                badge.textContent = 'Subnível HL';
                badge.style.borderColor = 'rgba(240, 178, 72, 0.7)';
                badge.style.color = '#f5cb75';
            } else if (item.renderRisk === 'blueprint') {
                badge.textContent = 'Blueprint';
                badge.style.borderColor = 'rgba(240, 178, 72, 0.7)';
                badge.style.color = '#f5cb75';
            } else {
                badge.textContent = art.isNativeIcon ? 'HL Asset' : (item.validated === false ? 'Testar' : 'Categoria');
            }
            thumbWrap.appendChild(badge);

            const costKey = item.visualCost === 'leve' || item.visualCost === 'alto' ? item.visualCost : 'medio';
            const costInfo = COST_META[costKey] || { label: costKey === 'leve' ? 'Leve' : (costKey === 'alto' ? 'Alto' : 'Médio') };
            const costBadge = document.createElement('span');
            costBadge.className = `cost-badge cost-${costKey}`;
            costBadge.textContent = costInfo.label;
            costBadge.title = `Custo visual: ${costInfo.label} (score ${item.costScore ?? 50}/100)`;
            thumbWrap.appendChild(costBadge);

            card.appendChild(thumbWrap);

            const body = document.createElement('div');
            body.className = 'asset-card-body';
            const t = document.createElement('div');
            t.className = 'asset-title';
            t.title = item.model;
            t.textContent = Art.formatDisplayLabel ? Art.formatDisplayLabel(item.label) : item.label;
            const sub = document.createElement('div');
            sub.className = 'asset-cat';
            sub.textContent = item.category;
            body.appendChild(t);
            body.appendChild(sub);
            card.appendChild(body);

            const actions = document.createElement('div');
            actions.className = 'asset-actions';
            const status = document.createElement('span');
            status.className = 'section-meta';
            status.textContent = item.renderRisk === 'sublevel'
                ? 'Subnível HL'
                : (item.renderRisk === 'blueprint' ? 'Blueprint' : (item.validated === false ? 'Não testado' : 'Pronto'));
            const quickPlace = document.createElement('button');
            quickPlace.type = 'button';
            quickPlace.className = 'btn-secondary btn-compact';
            quickPlace.textContent = state.selectedCatalog?.id === item.id ? 'Colocar' : 'Usar';
            quickPlace.addEventListener('click', (ev) => {
                ev.stopPropagation();
                state.selectedCatalog = item;
                emitToClient('viccs:builder:ui:selectCatalog', item);
                emitToClient('viccs:builder:ui:placeAim', { catalogId: item.id, model: item.model, label: item.label });
                renderCatalog();
            });
            actions.appendChild(status);
            actions.appendChild(quickPlace);
            card.appendChild(actions);

            const selectCard = () => {
                state.selectedCatalog = item;
                emitToClient('viccs:builder:ui:selectCatalog', item);
                renderCatalog();
                if (item.renderRisk === 'sublevel') {
                    setFeedback(true, `Asset '${item.label}' armado! Atenção: asset de subnível de Hogwarts — pode ficar invisível fora da sala original.`);
                } else if (item.renderRisk === 'blueprint') {
                    setFeedback(true, `Asset '${item.label}' armado! Atenção: Blueprint UE pode não renderizar em todos os mapas.`);
                } else {
                    setFeedback(true, `Asset '${item.label}' armado! Clique em "Mira no Mundo" e aponte, ou clique "Colocar".`);
                }
            };
            card.addEventListener('click', selectCard);
            card.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    selectCard();
                }
            });
            listEl.appendChild(card);
        }
        enhanceSelectsSafe();
    }

    function renderNearbyProps() {
        const listEl = $('nearby-props-list');
        const countEl = $('nearby-props-count');
        const q = String($('inp-nearby-search')?.value || '').trim().toLowerCase();
        const filtered = (state.props || []).filter((p) => {
            if (!q) return true;
            return `${p.propId} ${p.label} ${p.catalogId} ${p.model} ${p.sourceLevelKey || ''}`.toLowerCase().includes(q);
        });
        const hiddenOverrides = (state.levelOverrides || []).filter((o) => {
            if (o.action === 'replace') return false;
            if (!q) return true;
            return `${o.overrideKey} ${o.actorName || ''} ${o.levelName || ''}`.toLowerCase().includes(q);
        });
        countEl.textContent = `${filtered.length} prop(s) · ${hiddenOverrides.length} oculto(s) do mapa`;
        listEl.textContent = '';

        for (const p of filtered) {
            const row = document.createElement('div');
            row.className = `list-item${state.selectedProp?.propId === p.propId ? ' selected' : ''}`;
            row.setAttribute('role', 'button');
            row.tabIndex = 0;

            const art = Art.resolvePropArt ? Art.resolvePropArt({ id: p.catalogId, label: p.label, model: p.model, category: '' }) : null;
            if (art?.src) {
                const img = document.createElement('img');
                img.className = 'list-thumb';
                img.src = art.src;
                img.alt = '';
                img.onerror = () => { if (art.fallback) img.src = art.fallback; };
                row.appendChild(img);
            }

            const main = document.createElement('div');
            main.className = 'list-item-main';
            main.style.flex = '1';
            const t = document.createElement('span');
            t.className = 'list-item-title';
            t.textContent = `${p.label || p.catalogId}${p.sourceLevelKey ? ' [Mundo HL]' : ''}`;
            const sub = document.createElement('span');
            sub.className = 'list-item-sub';
            sub.textContent = `X ${Math.round(p.position.x)} Y ${Math.round(p.position.y)} Z ${Math.round(p.position.z)} · rev ${p.rev}`;
            main.appendChild(t);
            main.appendChild(sub);
            row.appendChild(main);

            if (p.sourceLevelKey) {
                const restoreBtn = document.createElement('button');
                restoreBtn.type = 'button';
                restoreBtn.className = 'btn-secondary btn-compact';
                restoreBtn.textContent = 'Restaurar';
                restoreBtn.title = 'Remover edição e restaurar o prop original do mapa';
                restoreBtn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    emitToClient('viccs:builder:levelObject:restore', { overrideKey: p.sourceLevelKey });
                });
                row.appendChild(restoreBtn);
            }

            const tag = document.createElement('span');
            tag.className = 'state-pill';
            tag.textContent = p.locked ? 'Travado' : 'Gizmo';
            row.appendChild(tag);

            row.addEventListener('click', () => {
                selectPropForEdit(p);
                switchTab('transform');
            });
            listEl.appendChild(row);
        }

        if (hiddenOverrides.length > 0) {
            const hdr = document.createElement('div');
            hdr.className = 'nearby-group-header';
            hdr.textContent = `Props Nativos Ocultos (${hiddenOverrides.length})`;
            listEl.appendChild(hdr);

            for (const ov of hiddenOverrides) {
                const row = document.createElement('div');
                row.className = 'list-item';
                const main = document.createElement('div');
                main.className = 'list-item-main';
                main.style.flex = '1';
                const t = document.createElement('span');
                t.className = 'list-item-title';
                t.textContent = ov.actorName || ov.overrideKey;
                const sub = document.createElement('span');
                sub.className = 'list-item-sub';
                sub.textContent = `${ov.levelName || 'Mundo'} · ${ov.overrideKey}`;
                main.appendChild(t);
                main.appendChild(sub);
                row.appendChild(main);

                const btnRes = document.createElement('button');
                btnRes.type = 'button';
                btnRes.className = 'btn-secondary btn-compact';
                btnRes.textContent = 'Restaurar';
                btnRes.addEventListener('click', () => {
                    emitToClient('viccs:builder:levelObject:restore', { overrideKey: ov.overrideKey });
                });
                row.appendChild(btnRes);
                listEl.appendChild(row);
            }
        }
    }

    // ═══ ABA 2: TRANSFORMAÇÃO ═══════════════════════════════════════════════
    function selectPropForEdit(p) {
        state.selectedProp = p ? JSON.parse(JSON.stringify(p)) : null;
        emitToClient('viccs:builder:ui:selectProp', { propId: p?.propId || null, prop: p });
        fillTransformFields();
        renderNearbyProps();
    }

    function fillTransformFields() {
        const p = state.selectedProp;
        $('sel-prop-subtitle').textContent = p ? `${p.label || p.catalogId} · ID: ${p.propId} · rev ${p.rev}` : 'Nenhum prop selecionado';
        if (!p) return;
        $('inp-prop-label').value = p.label || '';
        $('inp-prop-group').value = p.groupId || '';
        $('inp-prop-x').value = p.position?.x ?? 0;
        $('inp-prop-y').value = p.position?.y ?? 0;
        $('inp-prop-z').value = p.position?.z ?? 0;
        $('inp-prop-pitch').value = p.rotation?.pitch ?? 0;
        $('inp-prop-yaw').value = p.rotation?.yaw ?? 0;
        $('inp-prop-roll').value = p.rotation?.roll ?? 0;
        $('inp-prop-sx').value = p.scale?.x ?? 1;
        $('inp-prop-sy').value = p.scale?.y ?? 1;
        $('inp-prop-sz').value = p.scale?.z ?? 1;
        $('chk-prop-collision').checked = p.collision !== false;
        $('chk-prop-locked').checked = Boolean(p.locked);
    }

    function readTransformFields() {
        if (!state.selectedProp) return null;
        return {
            ...state.selectedProp,
            label: $('inp-prop-label').value.trim(),
            groupId: $('inp-prop-group').value.trim() || null,
            position: {
                x: Number($('inp-prop-x').value),
                y: Number($('inp-prop-y').value),
                z: Number($('inp-prop-z').value),
            },
            rotation: {
                pitch: Number($('inp-prop-pitch').value),
                yaw: Number($('inp-prop-yaw').value),
                roll: Number($('inp-prop-roll').value),
            },
            scale: {
                x: Number($('inp-prop-sx').value),
                y: Number($('inp-prop-sy').value),
                z: Number($('inp-prop-sz').value),
            },
            collision: $('chk-prop-collision').checked,
            locked: $('chk-prop-locked').checked,
        };
    }

    // ═══ ABA 3: NPCS & ANIMAÇÕES ════════════════════════════════════════════
    function getPresetListForEngine(eng) {
        if (eng === 'archetype') return state.presets.archetypes || [];
        if (eng === 'beast') return state.presets.beasts || [];
        return state.presets.characters || [];
    }

    function syncBeastOptions(entry) {
        const box = $('npc-beast-opts');
        const eng = $('sel-npc-engine')?.value;
        if (!box) return;
        const isBeast = eng === 'beast';
        box.classList.toggle('hidden', !isBeast);
        if (!isBeast) return;
        const coatSel = $('sel-npc-coat');
        if (coatSel) {
            const colors = Array.isArray(entry?.colors) && entry.colors.length ? entry.colors : ['Default'];
            const cur = state.npcDraft.coatColor || 'Default';
            coatSel.textContent = '';
            for (const c of colors) {
                const o = document.createElement('option');
                o.value = c;
                o.textContent = c === 'Default' ? 'Pelagem Padrão' : c;
                coatSel.appendChild(o);
            }
            coatSel.value = colors.includes(cur) ? cur : colors[0];
        }
        const genSel = $('sel-npc-gender');
        if (genSel) genSel.value = state.npcDraft.gender === 'female' ? 'female' : 'male';
    }

    function inferRoleFromPreset(entry, eng) {
        if (eng === 'beast') return 'creature';
        const g = String(entry?.group || '').toLowerCase();
        if (g.includes('professor')) return 'professor';
        if (g.includes('comerciante')) return 'shopkeeper';
        if (g.includes('autoridade') || g.includes('monitor') || g.includes('guard')) return 'guard';
        if (g.includes('criatura') || g.includes('goblin') || g.includes('bruxo') || g.includes('chefe')) return 'creature';
        return 'generic';
    }

    function applyNpcPresetSelection(entry, eng, autoFillFields = false) {
        if (!entry) return;
        state.npcDraft.modelId = entry.id;
        const sel = $('sel-npc-model');
        if (sel) sel.value = entry.id;

        if (autoFillFields) {
            const curName = String($('inp-npc-name')?.value || '').trim();
            const isDefaultName = !curName || curName === 'Novo Personagem' || getPresetListForEngine(eng).some((p) => p.label === curName);
            if (isDefaultName) {
                $('inp-npc-name').value = entry.label;
                $('inp-npc-title').value = entry.group || (eng === 'beast' ? 'Fera Mágica' : 'Hogwarts Legacy');
                $('inp-npc-prompt').value = eng === 'beast' ? `Interagir com ${entry.label}` : `Falar com ${entry.label}`;
            }
            const roleSel = $('sel-npc-role');
            const suggestedRole = inferRoleFromPreset(entry, eng);
            if (roleSel && [...roleSel.options].some((o) => o.value === suggestedRole)) {
                roleSel.value = suggestedRole;
            }
            if (eng === 'human' && (!state.npcDraft.animations?.items || state.npcDraft.animations.items.length === 0)) {
                const defaultIdle = (state.presets.curatedAnimations || []).find((a) => a.loop !== false);
                if (defaultIdle) {
                    state.npcDraft.animations = { mode: 'loop', items: [{ ...defaultIdle }], playOnlyWhenPlayersNear: true };
                    renderNpcAnimItems();
                }
            }
        }
        syncBeastOptions(entry);
        renderNpcPresetGallery();
        enhanceSelectsSafe();
    }

    function renderNpcPresetGallery() {
        const gallery = $('npc-preset-gallery');
        const groupSel = $('sel-npc-preset-group');
        const eng = $('sel-npc-engine')?.value || 'human';
        const list = getPresetListForEngine(eng);

        if (groupSel) {
            const groups = [...new Set(list.map((x) => x.group || 'Oficiais HL'))];
            const prev = groupSel.value;
            groupSel.textContent = '';
            const allO = document.createElement('option');
            allO.value = '';
            allO.textContent = `Todos os Grupos (${list.length})`;
            groupSel.appendChild(allO);
            for (const g of groups) {
                const o = document.createElement('option');
                o.value = g;
                o.textContent = g;
                groupSel.appendChild(o);
            }
            groupSel.value = groups.includes(prev) ? prev : '';
        }

        if (!gallery) return;
        const normalizeSearch = (str) => String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const q = normalizeSearch($('inp-npc-preset-search')?.value || '').trim();
        const grpFilter = groupSel?.value || '';
        const selectedId = $('sel-npc-model')?.value || state.npcDraft.modelId;

        const filtered = list.filter((entry) => {
            if (grpFilter && (entry.group || 'Oficiais HL') !== grpFilter) return false;
            if (!q) return true;
            return normalizeSearch(`${entry.id} ${entry.label} ${entry.group || ''}`).includes(q);
        });

        gallery.textContent = '';
        for (const entry of filtered) {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `npc-preset-card${selectedId === entry.id ? ' selected' : ''}`;
            const art = Art.resolveNpcArt ? Art.resolveNpcArt(entry, eng) : { src: '', fallback: '' };
            const img = document.createElement('img');
            img.className = 'npc-preset-thumb';
            img.src = art.src || art.fallback || '';
            img.alt = '';
            img.onerror = () => { if (art.fallback && img.src !== art.fallback) img.src = art.fallback; };
            card.appendChild(img);

            const info = document.createElement('div');
            info.className = 'npc-preset-info';
            const n = document.createElement('span');
            n.className = 'npc-preset-name';
            n.textContent = entry.label;
            const g = document.createElement('span');
            g.className = 'npc-preset-group';
            g.textContent = `${entry.group || 'HL'} · ${entry.id}`;
            info.appendChild(n);
            info.appendChild(g);
            card.appendChild(info);

            card.addEventListener('click', () => {
                applyNpcPresetSelection(entry, eng, true);
                setFeedback(true, `Modelo oficial '${entry.label}' selecionado (${eng}).`);
            });
            gallery.appendChild(card);
        }
    }

    function populateNpcModelPicker() {
        const eng = $('sel-npc-engine').value;
        const sel = $('sel-npc-model');
        if (!sel) return;
        const list = getPresetListForEngine(eng);
        const cur = state.npcDraft.modelId;
        sel.textContent = '';
        for (const entry of list) {
            const o = document.createElement('option');
            o.value = entry.id;
            o.textContent = `[${entry.group || 'HL'}] ${entry.label}`;
            sel.appendChild(o);
        }
        if (cur && [...sel.options].some((o) => o.value === cur)) sel.value = cur;
        else if (list[0]) sel.value = list[0].id;
        const activeEntry = list.find((e) => e.id === sel.value) || list[0];
        syncBeastOptions(activeEntry);
        renderNpcPresetGallery();
        enhanceSelectsSafe();
    }

    function populateAnimPicker() {
        const sel = $('sel-anim-picker');
        if (!sel) return;
        const items = state.animations.items || [];
        sel.textContent = '';
        const groups = new Map();
        for (const a of items) {
            const cat = String(a.category || 'Animações HL');
            if (!groups.has(cat)) groups.set(cat, []);
            groups.get(cat).push(a);
        }
        for (const [cat, list] of groups.entries()) {
            const optGroup = document.createElement('optgroup');
            optGroup.label = cat;
            for (const a of list) {
                const o = document.createElement('option');
                o.value = a.clip;
                o.textContent = a.label || a.id;
                o.dataset.animId = a.id;
                o.dataset.animLabel = a.label;
                o.dataset.loop = String(a.loop !== false);
                o.dataset.dur = String(a.durationMs || 0);
                optGroup.appendChild(o);
            }
            sel.appendChild(optGroup);
        }
        enhanceSelectsSafe();
    }

    function renderNpcAnimItems() {
        const host = $('npc-anim-items');
        if (!host) return;
        host.textContent = '';
        const items = state.npcDraft.animations?.items || [];
        items.forEach((a, idx) => {
            const row = document.createElement('div');
            row.className = 'chip-row';
            const durMs = Math.max(1200, Number(a.durationMs) || 4500);
            const txt = document.createElement('span');
            txt.textContent = `${idx + 1}. ${a.label || a.id} · ${(durMs / 1000).toFixed(1)}s`;
            const ctrls = document.createElement('span');
            ctrls.className = 'row-checks';
            const dec = document.createElement('button');
            dec.type = 'button';
            dec.className = 'btn-secondary btn-compact';
            dec.title = 'Diminuir duração (-1s)';
            dec.textContent = '-1s';
            dec.addEventListener('click', () => {
                a.durationMs = Math.max(1200, durMs - 1000);
                renderNpcAnimItems();
            });
            const inc = document.createElement('button');
            inc.type = 'button';
            inc.className = 'btn-secondary btn-compact';
            inc.title = 'Aumentar duração (+1s)';
            inc.textContent = '+1s';
            inc.addEventListener('click', () => {
                a.durationMs = Math.min(30000, durMs + 1000);
                renderNpcAnimItems();
            });
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn-secondary btn-compact';
            del.textContent = 'Remover';
            del.addEventListener('click', () => {
                state.npcDraft.animations.items.splice(idx, 1);
                renderNpcAnimItems();
            });
            ctrls.appendChild(dec);
            ctrls.appendChild(inc);
            ctrls.appendChild(del);
            row.appendChild(txt);
            row.appendChild(ctrls);
            host.appendChild(row);
        });
    }

    function renderNpcList() {
        const listEl = $('npc-list');
        const q = String($('inp-npc-search')?.value || '').trim().toLowerCase();
        listEl.textContent = '';
        for (const n of state.npcs || []) {
            if (q && !`${n.npcId} ${n.name} ${n.modelId}`.toLowerCase().includes(q)) continue;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `list-item${state.npcDraft.npcId === n.npcId ? ' selected' : ''}`;
            const main = document.createElement('div');
            main.className = 'list-item-main';
            const t = document.createElement('span');
            t.className = 'list-item-title';
            t.textContent = n.name;
            const sub = document.createElement('span');
            sub.className = 'list-item-sub';
            sub.textContent = `${n.npcId} · ${n.modelId}`;
            main.appendChild(t);
            main.appendChild(sub);
            btn.appendChild(main);
            btn.addEventListener('click', () => loadNpcIntoForm(n));
            listEl.appendChild(btn);
        }
    }

    function getKnownItems() {
        const byId = new Map();
        for (const list of [state.catalogs?.items?.list, state.shopItemsCatalog?.items]) {
            for (const item of (Array.isArray(list) ? list : [])) {
                if (item?.id && !byId.has(item.id)) byId.set(item.id, item);
            }
        }
        return [...byId.values()];
    }

    function getKnownSpells() {
        const list = Array.isArray(state.catalogs?.spells) ? state.catalogs.spells : [];
        if (list.length) return list;
        return [
            { id: 'lumos', label: 'Lumos', category: 'utility' },
            { id: 'revelio', label: 'Revelio', category: 'utility' },
            { id: 'accio', label: 'Accio', category: 'force' },
            { id: 'protego', label: 'Protego', category: 'defense' },
        ];
    }

    function getKnownFlags() {
        const list = Array.isArray(state.catalogs?.flags) ? state.catalogs.flags : [];
        const byId = new Map(list.map((f) => [f.id, f]));
        for (const dlg of state.dialogues || []) {
            for (const n of Object.values(dlg?.nodes || {})) {
                for (const opt of (n?.options || [])) {
                    for (const c of (opt?.conditions || [])) {
                        if (c?.type === 'flag' && c.value && !byId.has(c.value)) {
                            byId.set(c.value, { id: c.value, label: `${c.value} (em diálogo)` });
                        }
                    }
                    for (const r of (opt?.rewards || [])) {
                        if (r?.type === 'flag' && r.flagKey && !byId.has(r.flagKey)) {
                            byId.set(r.flagKey, { id: r.flagKey, label: `${r.flagKey} (recompensa)` });
                        }
                    }
                }
            }
        }
        return [...byId.values()];
    }

    function getKnownSfx() {
        const list = Array.isArray(state.catalogs?.sfx) ? state.catalogs.sfx : [];
        if (list.length) return list;
        return [
            { id: 'UI_Menu_Open', label: 'Abertura Arcana (Menu / Loja)' },
            { id: 'UI_Notification_General', label: 'Sino de Notificação' },
            { id: 'fgb_magic_item_pickup_Play', label: 'Item Mágico Adquirido / Compra / Venda' },
        ];
    }

    function getKnownVfx() {
        const list = Array.isArray(state.catalogs?.vfx) ? state.catalogs.vfx : [];
        if (list.length) return list;
        return [
            { id: 'vfx_none', label: 'Nenhum VFX', assetPath: '' },
            { id: 'vfx_fireflies', label: 'Vagalumes Dourados (Loja)', assetPath: '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies' },
            { id: 'vfx_accio_aoe', label: 'Aura Accio (Troca / Item)', assetPath: '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE' },
        ];
    }

    function getKnownGroups() {
        const list = Array.isArray(state.catalogs?.groups) ? state.catalogs.groups : [];
        if (list.length) return list;
        return [
            { id: 'user', label: 'Bruxo(a) / Jogador' },
            { id: 'student', label: 'Estudante' },
            { id: 'prefect', label: 'Monitor(a)' },
            { id: 'professor', label: 'Professor(a)' },
            { id: 'admin', label: 'Administrador(a)' },
        ];
    }

    function getKnownEras() {
        const list = Array.isArray(state.catalogs?.eras) ? state.catalogs.eras : [];
        if (list.length) return list;
        return [
            { id: '1890', label: '1890 — Ano Letivo Base' },
            { id: 'modern', label: 'Era Moderna' },
        ];
    }

    function getAllShopChoices() {
        const list = [];
        const seen = new Set();
        for (const s of state.shops || []) {
            if (!s?.shopId || seen.has(s.shopId)) continue;
            seen.add(s.shopId);
            list.push({
                shopId: s.shopId,
                label: `${s.label} (${(s.offers || []).length} ofertas)`,
                external: false,
            });
        }
        for (const ext of (state.catalogs?.externalShops || [])) {
            if (!ext?.shopId || seen.has(ext.shopId)) continue;
            seen.add(ext.shopId);
            list.push({
                shopId: ext.shopId,
                label: `${ext.label} [${ext.resource}]`,
                external: true,
            });
        }
        return list;
    }

    function getAllLocationBehaviorChoices() {
        const raw = Array.isArray(state.catalogs?.locationInteractions)
            ? state.catalogs.locationInteractions
            : [];
        return raw.map((loc) => ({
            value: String(loc.id || ''),
            label: String(loc.label || loc.id || ''),
            category: String(loc.category || 'Experiências (viccs-locations)'),
            description: String(loc.description || ''),
            suggestedPrompt: String(loc.suggestedPrompt || ''),
        })).filter((entry) => entry.value);
    }

    function populateSimpleSelect(sel, entries, { emptyLabel = null, currentValue = '', preserveMissing = true, groupByCategory = false } = {}) {
        if (!sel) return;
        const target = String(currentValue ?? '');
        sel.textContent = '';
        if (emptyLabel !== null) {
            const none = document.createElement('option');
            none.value = '';
            none.textContent = emptyLabel;
            sel.appendChild(none);
        }
        const values = new Set(['']);
        const appendEntry = (container, entry) => {
            const v = String(entry.value ?? entry.id ?? '');
            values.add(v);
            const o = document.createElement('option');
            o.value = v;
            o.textContent = String(entry.label || v);
            container.appendChild(o);
        };

        if (groupByCategory && entries.some((e) => e && e.category)) {
            const byGroup = new Map();
            for (const entry of entries) {
                const grpName = String(entry.category || 'Outros').trim() || 'Outros';
                if (!byGroup.has(grpName)) byGroup.set(grpName, []);
                byGroup.get(grpName).push(entry);
            }
            for (const [grpName, groupEntries] of byGroup.entries()) {
                const og = document.createElement('optgroup');
                og.label = grpName;
                for (const entry of groupEntries) appendEntry(og, entry);
                sel.appendChild(og);
            }
        } else {
            for (const entry of entries) appendEntry(sel, entry);
        }

        if (preserveMissing && target && !values.has(target)) {
            const extra = document.createElement('option');
            extra.value = target;
            extra.textContent = `${target} (salvo)`;
            sel.appendChild(extra);
        }
        sel.value = target;
    }

    function fillNpcDialogueSelect() {
        const sel = $('sel-npc-dialogue');
        if (!sel) return;
        const cur = state.npcDraft.links?.dialogueId || '';
        populateSimpleSelect(
            sel,
            (state.dialogues || []).map((d) => ({ value: d.dialogueId, label: `${d.label} (${d.dialogueId})` })),
            { emptyLabel: '(Sem diálogo vinculado)', currentValue: cur },
        );
        enhanceSelectsSafe();
    }

    function fillNpcShopSelect() {
        const sel = $('sel-npc-shop');
        if (!sel) return;
        const cur = state.npcDraft.links?.shopId || '';
        populateSimpleSelect(
            sel,
            getAllShopChoices().map((s) => ({ value: s.shopId, label: s.label })),
            { emptyLabel: '(Nenhuma loja vinculada)', currentValue: cur },
        );
    }

    function fillNpcFunctionSelects() {
        const modes = Array.isArray(state.catalogs?.interactionModes) && state.catalogs.interactionModes.length
            ? state.catalogs.interactionModes
            : [
                { id: 'auto', label: 'Automático (Diálogo > Localização > Loja)' },
                { id: 'shop', label: 'Abrir Loja Diretamente' },
                { id: 'dialogue', label: 'Somente Diálogo' },
                { id: 'dialogue_then_shop', label: 'Diálogo com Acesso à Loja' },
                { id: 'location_behavior', label: 'Experiência / Comportamento (viccs-locations)' },
            ];
        populateSimpleSelect(
            $('sel-npc-primary-action'),
            modes.map((m) => ({ value: m.id, label: m.label })),
            { currentValue: state.npcDraft.interaction?.primaryAction || 'auto' },
        );
        const locChoices = getAllLocationBehaviorChoices();
        populateSimpleSelect(
            $('sel-npc-location-behavior'),
            locChoices,
            { emptyLabel: '(Nenhum comportamento vinculado)', currentValue: state.npcDraft.links?.locationBehaviorId || '', groupByCategory: true },
        );
        const interactAnimList = Array.isArray(state.catalogs?.interactAnimations) && state.catalogs.interactAnimations.length
            ? state.catalogs.interactAnimations
            : [
                { id: 'none', label: 'Nenhuma · Manter postura atual (Padrão seguro)', category: 'Sem Animação' },
                { id: 'gesture_greet_ronen', label: 'Saudação · Aceno em Caminhada (Corpo Inteiro · Opcional)', category: 'Gestos & Diálogo' },
                ...(Array.isArray(state.presets?.curatedAnimations) ? state.presets.curatedAnimations : []),
            ];
        populateSimpleSelect(
            $('sel-npc-interact-anim'),
            interactAnimList.map((a) => ({ value: a.id, label: a.label, category: a.category || 'Gestos & Diálogo' })),
            { currentValue: state.npcDraft.interaction?.interactAnim || 'none', groupByCategory: true },
        );
        populateSimpleSelect(
            $('sel-npc-group'),
            getKnownGroups().map((g) => ({ value: g.id, label: g.label })),
            { emptyLabel: 'Qualquer Jogador', currentValue: state.npcDraft.interaction?.requiredGroup || '' },
        );
        const sfxChoices = getKnownSfx().map((s) => ({
            value: s.id,
            label: `${s.label} (${s.id})`,
            category: s.category || 'Efeitos Sonoros HL',
        }));
        populateSimpleSelect(
            $('sel-npc-audio-open'),
            sfxChoices,
            { emptyLabel: '(Padrão automático)', currentValue: state.npcDraft.audio?.onOpenCue || '', groupByCategory: true },
        );
        populateSimpleSelect(
            $('sel-npc-audio-trade'),
            sfxChoices,
            { emptyLabel: '(Usar som da loja)', currentValue: state.npcDraft.audio?.onTradeCue || '', groupByCategory: true },
        );
        const vfxChoices = getKnownVfx().filter((v) => v.assetPath).map((v) => ({
            value: v.assetPath,
            label: v.label,
            category: v.category || 'VFX Mágicos HL',
        }));
        populateSimpleSelect(
            $('sel-npc-vfx-open'),
            vfxChoices,
            { emptyLabel: '(Nenhum VFX ao abrir)', currentValue: state.npcDraft.vfx?.onOpenVfx || '', groupByCategory: true },
        );
        populateSimpleSelect(
            $('sel-npc-vfx-trade'),
            vfxChoices,
            { emptyLabel: '(Usar VFX da loja)', currentValue: state.npcDraft.vfx?.onTradeVfx || '', groupByCategory: true },
        );
        fillNpcShopSelect();
    }

    function loadNpcIntoForm(n) {
        state.npcDraft = JSON.parse(JSON.stringify(n));
        if (!state.npcDraft.animations) state.npcDraft.animations = { mode: 'loop', items: [] };
        if (!state.npcDraft.behavior) state.npcDraft.behavior = { type: 'idle', waypoints: [] };
        $('inp-npc-id').value = state.npcDraft.npcId || '';
        $('inp-npc-name').value = state.npcDraft.name || '';
        $('inp-npc-title').value = state.npcDraft.title || '';
        $('sel-npc-engine').value = state.npcDraft.engine || 'human';
        populateNpcModelPicker();
        $('sel-npc-model').value = state.npcDraft.modelId || 'EleazarFig';
        const matchedEntry = getPresetListForEngine($('sel-npc-engine').value).find((e) => e.id === $('sel-npc-model').value);
        syncBeastOptions(matchedEntry);
        renderNpcPresetGallery();
        $('sel-npc-role').value = state.npcDraft.role || 'generic';
        $('inp-npc-x').value = state.npcDraft.position?.x ?? 0;
        $('inp-npc-y').value = state.npcDraft.position?.y ?? 0;
        $('inp-npc-z').value = state.npcDraft.position?.z ?? 0;
        $('inp-npc-yaw').value = state.npcDraft.yaw ?? 0;
        $('inp-npc-scale').value = state.npcDraft.scale ?? 1;
        $('chk-npc-enabled').checked = state.npcDraft.enabled !== false;
        $('sel-npc-behavior').value = state.npcDraft.behavior?.type || 'idle';
        $('sel-npc-disposition').value = state.npcDraft.disposition || 'friendly';
        fillNpcDialogueSelect();
        fillNpcFunctionSelects();
        $('inp-npc-prompt').value = state.npcDraft.interaction?.promptLabel || '';
        $('inp-npc-radius').value = state.npcDraft.interaction?.radius ?? 240;
        $('inp-npc-prompt-dist').value = state.npcDraft.interaction?.promptDistance ?? 210;
        $('sel-npc-house').value = state.npcDraft.interaction?.requiredHouse || '';
        $('chk-npc-nametag').checked = state.npcDraft.showNametag !== false;
        $('chk-npc-wand').checked = Boolean(state.npcDraft.wand);
        $('sel-npc-anim-mode').value = state.npcDraft.animations?.mode || 'loop';
        if ($('chk-npc-anim-smooth')) {
            $('chk-npc-anim-smooth').checked = state.npcDraft.animations?.smoothTransitions !== false;
        }
        $('npc-wp-count').textContent = String(state.npcDraft.behavior?.waypoints?.length || 0);
        renderNpcAnimItems();
        renderNpcList();
        enhanceSelectsSafe();
    }

    function readNpcForm() {
        return {
            ...state.npcDraft,
            npcId: $('inp-npc-id').value.trim(),
            name: $('inp-npc-name').value.trim(),
            title: $('inp-npc-title').value.trim(),
            engine: $('sel-npc-engine').value,
            modelId: $('sel-npc-model').value,
            coatColor: $('sel-npc-coat')?.value || 'Default',
            gender: $('sel-npc-gender')?.value || 'male',
            role: $('sel-npc-role').value,
            position: {
                x: Number($('inp-npc-x').value),
                y: Number($('inp-npc-y').value),
                z: Number($('inp-npc-z').value),
            },
            yaw: Number($('inp-npc-yaw').value),
            scale: Number($('inp-npc-scale').value) || 1,
            enabled: $('chk-npc-enabled').checked,
            disposition: $('sel-npc-disposition').value,
            showNametag: $('chk-npc-nametag').checked,
            wand: $('chk-npc-wand').checked,
            behavior: {
                ...state.npcDraft.behavior,
                type: $('sel-npc-behavior').value,
            },
            animations: {
                ...state.npcDraft.animations,
                mode: $('sel-npc-anim-mode').value,
                smoothTransitions: $('chk-npc-anim-smooth') ? $('chk-npc-anim-smooth').checked : true,
            },
            interaction: {
                ...state.npcDraft.interaction,
                primaryAction: $('sel-npc-primary-action')?.value || 'auto',
                interactAnim: $('sel-npc-interact-anim')?.value || 'none',
                interactAnimOptIn: ($('sel-npc-interact-anim')?.value || 'none') !== 'none',
                promptLabel: $('inp-npc-prompt').value.trim(),
                radius: Number($('inp-npc-radius').value) || 240,
                promptDistance: Number($('inp-npc-prompt-dist').value) || 210,
                requiredHouse: $('sel-npc-house').value || null,
                requiredGroup: $('sel-npc-group')?.value || null,
            },
            links: {
                dialogueId: $('sel-npc-dialogue').value || null,
                shopId: $('sel-npc-shop')?.value || null,
                locationBehaviorId: $('sel-npc-location-behavior')?.value || null,
            },
            audio: {
                onOpenCue: $('sel-npc-audio-open')?.value || null,
                onCloseCue: state.npcDraft.audio?.onCloseCue || null,
                onTradeCue: $('sel-npc-audio-trade')?.value || null,
            },
            vfx: {
                onOpenVfx: $('sel-npc-vfx-open')?.value || null,
                onTradeVfx: $('sel-npc-vfx-trade')?.value || null,
            },
        };
    }

    function createInlineItemPicker(initialItemId, onChange) {
        const wrap = document.createElement('div');
        wrap.className = 'item-picker-inline';

        const inpSearch = document.createElement('input');
        inpSearch.type = 'search';
        inpSearch.className = 'arcane-input';
        inpSearch.placeholder = 'Filtrar item...';

        const sel = document.createElement('select');
        sel.className = 'arcane-select';

        const populate = (q = '') => {
            const ql = String(q || '').trim().toLowerCase();
            const items = getKnownItems().filter((it) => !ql || `${it.label} ${it.id} ${it.category}`.toLowerCase().includes(ql)).slice(0, 80);
            populateSimpleSelect(
                sel,
                items.map((it) => ({ value: it.id, label: `${it.label} — ${it.category} [${it.id}]` })),
                { currentValue: sel.value || initialItemId || items[0]?.id || '' },
            );
            enhanceSelectsSafe();
        };

        let debounce = null;
        inpSearch.addEventListener('input', () => {
            populate(inpSearch.value);
            const q = inpSearch.value.trim();
            if (q.length >= 2) {
                clearTimeout(debounce);
                debounce = setTimeout(() => {
                    emitToClient('viccs:builder:items:query', { query: q, limit: 80 });
                }, 180);
            }
        });
        sel.addEventListener('change', () => onChange?.(sel.value));
        populate('');
        wrap.append(inpSearch, sel);
        return { wrap, sel };
    }

    function createFlagPicker(initialFlag, onChange) {
        const wrap = document.createElement('div');
        wrap.className = 'grid-2';

        const flags = getKnownFlags();
        const isKnown = !initialFlag || flags.some((f) => f.id === initialFlag);

        const sel = document.createElement('select');
        sel.className = 'arcane-select';
        populateSimpleSelect(
            sel,
            [
                ...flags.map((f) => ({ value: f.id, label: f.label })),
                { value: '__custom__', label: '+ Digitar nova flag...' },
            ],
            { currentValue: isKnown ? (initialFlag || flags[0]?.id || '') : '__custom__', preserveMissing: false },
        );

        const customInp = document.createElement('input');
        customInp.type = 'text';
        customInp.className = 'arcane-input mono-input';
        customInp.placeholder = 'nome_da_flag';
        customInp.value = initialFlag || '';
        customInp.classList.toggle('hidden', isKnown);

        sel.addEventListener('change', () => {
            if (sel.value === '__custom__') {
                customInp.classList.remove('hidden');
                customInp.focus();
                onChange?.(customInp.value.trim() || 'nova_flag');
            } else {
                customInp.classList.add('hidden');
                onChange?.(sel.value);
            }
        });
        customInp.addEventListener('input', () => onChange?.(customInp.value.trim()));

        wrap.append(sel, customInp);
        return wrap;
    }

    function populateDialogueNodeSelectors(node) {
        const speakerEntries = [
            { value: '{npc.name}', label: 'Automático — Nome do NPC ({npc.name})', category: 'Padrões' },
            { value: '{player.name}', label: 'Jogador Atual ({player.name})', category: 'Padrões' },
        ];
        const seenSpeakers = new Set(['{npc.name}', '{player.name}']);
        for (const n of state.npcs || []) {
            const speakerName = String(n?.name || '').trim();
            if (!speakerName || seenSpeakers.has(speakerName)) continue;
            seenSpeakers.add(speakerName);
            speakerEntries.push({
                value: speakerName,
                label: `${speakerName} (${n.npcId})`,
                category: 'NPCs Criados',
            });
        }
        populateSimpleSelect($('inp-node-speaker'), speakerEntries, {
            currentValue: node?.speaker || '{npc.name}',
            preserveMissing: true,
            groupByCategory: true,
        });

        const curated = Array.isArray(state.presets?.curatedAnimations) ? state.presets.curatedAnimations : [];
        const animRows = Array.isArray(state.animations?.items) ? state.animations.items : [];
        const animEntries = [];
        const seenAnims = new Set();
        for (const a of [...curated, ...animRows]) {
            const val = a.id || a.clip;
            if (!val || seenAnims.has(val)) continue;
            seenAnims.add(val);
            animEntries.push({
                value: val,
                label: a.label || val,
                category: a.category || 'Animações HL',
            });
        }
        populateSimpleSelect($('sel-node-anim'), animEntries, {
            emptyLabel: '(Sem animação específica)',
            currentValue: node?.anim || '',
            groupByCategory: true,
        });
        populateSimpleSelect(
            $('sel-node-sfx'),
            getKnownSfx().map((s) => ({ value: s.id, label: `${s.label} (${s.id})`, category: s.category || 'Efeitos Sonoros HL' })),
            { emptyLabel: '(Sem som especial neste nó)', currentValue: node?.audioCue || '', groupByCategory: true },
        );
        populateSimpleSelect(
            $('sel-node-vfx'),
            getKnownVfx().filter((v) => v.assetPath).map((v) => ({ value: v.assetPath, label: v.label, category: v.category || 'VFX HL' })),
            { emptyLabel: '(Nenhum VFX neste nó)', currentValue: node?.vfx || '', groupByCategory: true },
        );
    }

    // ═══ ABA 4: DIÁLOGOS & RECOMPENSAS ══════════════════════════════════════
    function renderDialogueList() {
        const host = $('dialogue-list');
        if (!host) return;
        host.textContent = '';
        for (const d of state.dialogues || []) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `list-item${state.dlgDraft.dialogueId === d.dialogueId ? ' selected' : ''}`;
            const main = document.createElement('div');
            main.className = 'list-item-main';
            const t = document.createElement('span');
            t.className = 'list-item-title';
            t.textContent = d.label;
            const sub = document.createElement('span');
            sub.className = 'list-item-sub';
            sub.textContent = `${d.dialogueId} · ${Object.keys(d.nodes || {}).length} nó(s)`;
            main.appendChild(t);
            main.appendChild(sub);
            btn.appendChild(main);
            btn.addEventListener('click', () => loadDialogueIntoEditor(d));
            host.appendChild(btn);
        }
    }

    function loadDialogueIntoEditor(d) {
        state.dlgDraft = JSON.parse(JSON.stringify(d));
        const nodeKeys = Object.keys(state.dlgDraft.nodes || {});
        state.selectedNodeId = state.dlgDraft.nodes?.[state.dlgDraft.start] ? state.dlgDraft.start : (nodeKeys[0] || 'n1');
        $('inp-dlg-id').value = state.dlgDraft.dialogueId || '';
        $('inp-dlg-label').value = state.dlgDraft.label || '';
        syncDialogueNodeSelectors();
        renderDialogueList();
    }

    function syncDialogueNodeSelectors() {
        const nodeKeys = Object.keys(state.dlgDraft.nodes || {});
        for (const selId of ['sel-dlg-start', 'sel-dlg-node']) {
            const sel = $(selId);
            if (!sel) continue;
            sel.textContent = '';
            for (const k of nodeKeys) {
                const o = document.createElement('option');
                o.value = k;
                o.textContent = k;
                sel.appendChild(o);
            }
        }
        $('sel-dlg-start').value = state.dlgDraft.start || nodeKeys[0] || 'n1';
        $('sel-dlg-node').value = state.selectedNodeId;
        renderSelectedNode();
    }

    function renderSelectedNode() {
        const node = state.dlgDraft.nodes?.[state.selectedNodeId];
        if (!node) return;
        $('inp-node-text').value = node.text || '';
        populateDialogueNodeSelectors(node);
        $('inp-node-speaker').value = node.speaker || '{npc.name}';

        const optHost = $('dlg-options-editor');
        optHost.textContent = '';
        const nodeKeys = Object.keys(state.dlgDraft.nodes || {});

        (node.options || []).forEach((opt, idx) => {
            const card = document.createElement('div');
            card.className = 'option-card';

            const top = document.createElement('div');
            top.className = 'grid-3';

            const inpLbl = document.createElement('input');
            inpLbl.type = 'text';
            inpLbl.className = 'arcane-input';
            inpLbl.value = opt.label || '';
            inpLbl.placeholder = 'Texto da opção';
            inpLbl.addEventListener('input', () => { opt.label = inpLbl.value; });

            const selNext = document.createElement('select');
            selNext.className = 'arcane-select';
            const endOpt = document.createElement('option');
            endOpt.value = '__END__';
            endOpt.textContent = '→ Encerrar Diálogo';
            selNext.appendChild(endOpt);
            for (const nk of nodeKeys) {
                const no = document.createElement('option');
                no.value = nk;
                no.textContent = `→ Ir para: ${nk}`;
                selNext.appendChild(no);
            }
            selNext.value = opt.end ? '__END__' : (opt.next || '__END__');
            selNext.addEventListener('change', () => {
                if (selNext.value === '__END__') { opt.end = true; opt.next = null; }
                else { opt.end = false; opt.next = selNext.value; }
            });

            const btnDelOpt = document.createElement('button');
            btnDelOpt.type = 'button';
            btnDelOpt.className = 'btn-secondary btn-compact';
            btnDelOpt.textContent = 'Remover Opção';
            btnDelOpt.addEventListener('click', () => {
                node.options.splice(idx, 1);
                renderSelectedNode();
            });

            top.appendChild(inpLbl);
            top.appendChild(selNext);
            top.appendChild(btnDelOpt);
            card.appendChild(top);

            const flagsRow = document.createElement('div');
            flagsRow.className = 'row-checks';
            const lblOnce = document.createElement('label');
            lblOnce.className = 'check-row';
            const chkOnce = document.createElement('input');
            chkOnce.type = 'checkbox';
            chkOnce.checked = Boolean(opt.once);
            chkOnce.addEventListener('change', () => { opt.once = chkOnce.checked; });
            const spOnce = document.createElement('span');
            spOnce.textContent = 'Resgate único (once)';
            lblOnce.append(chkOnce, spOnce);

            const lblOpenShop = document.createElement('label');
            lblOpenShop.className = 'check-row';
            const chkOpenShop = document.createElement('input');
            chkOpenShop.type = 'checkbox';
            chkOpenShop.checked = Boolean(opt.openShop);
            const selOptShop = document.createElement('select');
            selOptShop.className = `arcane-select compact-select${opt.openShop ? '' : ' hidden'}`;
            populateSimpleSelect(
                selOptShop,
                getAllShopChoices().map((s) => ({ value: s.shopId, label: s.label })),
                { emptyLabel: 'Usar loja do NPC', currentValue: opt.shopId || '' },
            );
            chkOpenShop.addEventListener('change', () => {
                opt.openShop = chkOpenShop.checked;
                if (chkOpenShop.checked) {
                    opt.locationBehaviorId = null;
                }
                renderSelectedNode();
            });
            selOptShop.addEventListener('change', () => { opt.shopId = selOptShop.value || null; });
            const spOpenShop = document.createElement('span');
            spOpenShop.textContent = 'Abrir Loja';
            lblOpenShop.append(chkOpenShop, spOpenShop);

            const hasLocBehavior = Boolean(opt.locationBehaviorId);
            const lblOptLoc = document.createElement('label');
            lblOptLoc.className = 'check-row';
            const chkOptLoc = document.createElement('input');
            chkOptLoc.type = 'checkbox';
            chkOptLoc.checked = hasLocBehavior;
            const locChoices = getAllLocationBehaviorChoices();
            const selOptLoc = document.createElement('select');
            selOptLoc.className = `arcane-select compact-select${hasLocBehavior ? '' : ' hidden'}`;
            populateSimpleSelect(
                selOptLoc,
                locChoices,
                {
                    emptyLabel: '(Selecionar interação de viccs-locations)',
                    currentValue: opt.locationBehaviorId || '',
                    groupByCategory: true,
                },
            );
            chkOptLoc.addEventListener('change', () => {
                if (chkOptLoc.checked) {
                    opt.openShop = false;
                    opt.locationBehaviorId = opt.locationBehaviorId || locChoices[0]?.value || null;
                    if (opt.locationBehaviorId && (!opt.label || opt.label === 'Continuar')) {
                        const matched = locChoices.find((entry) => entry.value === opt.locationBehaviorId);
                        if (matched?.suggestedPrompt) opt.label = matched.suggestedPrompt;
                    }
                } else {
                    opt.locationBehaviorId = null;
                }
                renderSelectedNode();
            });
            selOptLoc.addEventListener('change', () => {
                opt.locationBehaviorId = selOptLoc.value || null;
            });
            const spOptLoc = document.createElement('span');
            spOptLoc.textContent = 'Interação (viccs-locations)';
            lblOptLoc.append(chkOptLoc, spOptLoc);

            const btnAddCond = document.createElement('button');
            btnAddCond.type = 'button';
            btnAddCond.className = 'btn-secondary btn-compact';
            btnAddCond.textContent = '+ Condição';
            btnAddCond.addEventListener('click', () => {
                if (!Array.isArray(opt.conditions)) opt.conditions = [];
                opt.conditions.push({ type: 'house', value: 'gryffindor', amount: 1, negate: false });
                renderSelectedNode();
            });

            const btnAddReward = document.createElement('button');
            btnAddReward.type = 'button';
            btnAddReward.className = 'btn-secondary btn-compact';
            btnAddReward.textContent = '+ Recompensa';
            btnAddReward.addEventListener('click', () => {
                if (!Array.isArray(opt.rewards)) opt.rewards = [];
                opt.rewards.push({ type: 'galleons', amount: 5 });
                renderSelectedNode();
            });

            flagsRow.append(lblOnce, lblOpenShop, selOptShop, lblOptLoc, selOptLoc, btnAddCond, btnAddReward);
            card.appendChild(flagsRow);

            // Lista estruturada de Condições (sem memorizar IDs)
            (opt.conditions || []).forEach((cond, cIdx) => {
                const cRow = document.createElement('div');
                cRow.className = 'reward-cond-row';

                const selCType = document.createElement('select');
                selCType.className = 'arcane-select';
                populateSimpleSelect(selCType, [
                    { value: 'house', label: 'Cond: Casa específica' },
                    { value: 'hasItem', label: 'Cond: Possuir Item' },
                    { value: 'hasSpell', label: 'Cond: Conhecer Feitiço' },
                    { value: 'flag', label: 'Cond: Flag de Progresso' },
                    { value: 'minGalleons', label: 'Cond: Mínimo Galeões' },
                    { value: 'group', label: 'Cond: Cargo / Grupo' },
                    { value: 'era', label: 'Cond: Era Histórica' },
                    { value: 'notClaimed', label: 'Cond: Único / Cooldown' },
                ], { currentValue: cond.type || 'house', preserveMissing: false });
                selCType.addEventListener('change', () => {
                    cond.type = selCType.value;
                    if (cond.type === 'house') cond.value = 'gryffindor';
                    else if (cond.type === 'hasSpell') cond.value = getKnownSpells()[0]?.id || 'lumos';
                    else if (cond.type === 'hasItem') {
                        cond.value = getKnownItems()[0]?.id || 'sealed_letter';
                        cond.amount = Math.max(1, Number(cond.amount) || 1);
                    } else if (cond.type === 'flag') cond.value = getKnownFlags()[0]?.id || 'conheceu_npc';
                    else if (cond.type === 'group') cond.value = getKnownGroups()[0]?.id || 'student';
                    else if (cond.type === 'era') cond.value = getKnownEras()[0]?.id || '1890';
                    else if (cond.type === 'minGalleons') cond.amount = Math.max(1, Number(cond.amount) || 10);
                    renderSelectedNode();
                });

                const valHost = document.createElement('div');
                if (cond.type === 'house') {
                    const selH = document.createElement('select');
                    selH.className = 'arcane-select';
                    populateSimpleSelect(selH, state.catalogs?.houses || [], { currentValue: cond.value || 'gryffindor' });
                    selH.addEventListener('change', () => { cond.value = selH.value; });
                    valHost.appendChild(selH);
                } else if (cond.type === 'hasSpell') {
                    const selSp = document.createElement('select');
                    selSp.className = 'arcane-select';
                    populateSimpleSelect(
                        selSp,
                        getKnownSpells().map((s) => ({ value: s.id, label: `${s.label} (${s.id})` })),
                        { currentValue: cond.value || 'lumos' },
                    );
                    selSp.addEventListener('change', () => { cond.value = selSp.value; });
                    valHost.appendChild(selSp);
                } else if (cond.type === 'hasItem') {
                    const grid = document.createElement('div');
                    grid.style.cssText = 'display:grid; grid-template-columns:minmax(0,1fr) 74px; gap:6px;';
                    const { wrap } = createInlineItemPicker(cond.value || 'sealed_letter', (val) => { cond.value = val; });
                    const qtyInp = document.createElement('input');
                    qtyInp.type = 'number';
                    qtyInp.min = '1';
                    qtyInp.className = 'arcane-input mono-input';
                    qtyInp.value = String(Math.max(1, Number(cond.amount) || 1));
                    qtyInp.addEventListener('input', () => { cond.amount = Math.max(1, Number(qtyInp.value) || 1); });
                    grid.append(wrap, qtyInp);
                    valHost.appendChild(grid);
                } else if (cond.type === 'flag') {
                    valHost.appendChild(createFlagPicker(cond.value || 'conheceu_npc', (val) => { cond.value = val; }));
                } else if (cond.type === 'group') {
                    const selG = document.createElement('select');
                    selG.className = 'arcane-select';
                    populateSimpleSelect(
                        selG,
                        getKnownGroups().map((g) => ({ value: g.id, label: g.label })),
                        { currentValue: cond.value || 'student' },
                    );
                    selG.addEventListener('change', () => { cond.value = selG.value; });
                    valHost.appendChild(selG);
                } else if (cond.type === 'era') {
                    const selE = document.createElement('select');
                    selE.className = 'arcane-select';
                    populateSimpleSelect(selE, getKnownEras(), { currentValue: cond.value || '1890' });
                    selE.addEventListener('change', () => { cond.value = selE.value; });
                    valHost.appendChild(selE);
                } else if (cond.type === 'minGalleons') {
                    const gInp = document.createElement('input');
                    gInp.type = 'number';
                    gInp.min = '1';
                    gInp.className = 'arcane-input mono-input';
                    gInp.value = String(Math.max(1, Number(cond.amount) || 10));
                    gInp.addEventListener('input', () => { cond.amount = Math.max(0, Number(gInp.value) || 0); });
                    valHost.appendChild(gInp);
                } else {
                    const pill = document.createElement('span');
                    pill.className = 'section-meta';
                    pill.textContent = 'Resgate único/cooldown automático no banco';
                    valHost.appendChild(pill);
                }

                const lblNeg = document.createElement('label');
                lblNeg.className = 'check-row';
                const chkNeg = document.createElement('input');
                chkNeg.type = 'checkbox';
                chkNeg.checked = Boolean(cond.negate);
                chkNeg.addEventListener('change', () => { cond.negate = chkNeg.checked; });
                const spNeg = document.createElement('span');
                spNeg.textContent = 'NÃO';
                lblNeg.append(chkNeg, spNeg);

                const btnDelC = document.createElement('button');
                btnDelC.type = 'button';
                btnDelC.className = 'btn-secondary btn-compact';
                btnDelC.textContent = 'Remover Cond';
                btnDelC.addEventListener('click', () => {
                    opt.conditions.splice(cIdx, 1);
                    renderSelectedNode();
                });

                cRow.append(selCType, valHost, lblNeg, btnDelC);
                card.appendChild(cRow);
            });

            // Recompensas desta opção (100% em listas amigáveis — sem digitar item:qtd!)
            (opt.rewards || []).forEach((rew, rIdx) => {
                const rRow = document.createElement('div');
                rRow.className = 'reward-cond-row';

                const selType = document.createElement('select');
                selType.className = 'arcane-select';
                populateSimpleSelect(selType, [
                    { value: 'galleons', label: 'Recompensa: Galeões' },
                    { value: 'xp', label: 'Recompensa: XP (Missão / Etapa)' },
                    { value: 'item', label: 'Recompensa: Item (Lista)' },
                    { value: 'spell', label: 'Recompensa: Ensinar Feitiço' },
                    { value: 'housePoints', label: 'Recompensa: Pontos da Casa' },
                    { value: 'flag', label: 'Recompensa: Flag Progresso' },
                    { value: 'notify', label: 'Recompensa: Notificação' },
                ], { currentValue: rew.type || 'galleons', preserveMissing: false });
                selType.addEventListener('change', () => {
                    rew.type = selType.value;
                    if (rew.type === 'item') {
                        rew.itemId = rew.itemId || getKnownItems()[0]?.id || 'sealed_letter';
                        rew.count = Math.max(1, Number(rew.count) || 1);
                    } else if (rew.type === 'xp') {
                        rew.scope = rew.scope === 'quest' ? 'quest' : 'step';
                        rew.amount = Math.max(1, Number(rew.amount) || 80);
                    } else if (rew.type === 'spell') {
                        rew.spellId = rew.spellId || getKnownSpells()[0]?.id || 'lumos';
                    } else if (rew.type === 'flag') {
                        rew.flagKey = rew.flagKey || getKnownFlags()[0]?.id || 'conheceu_npc';
                    } else if (rew.type === 'housePoints') {
                        rew.house = rew.house || 'player';
                        rew.amount = Math.max(1, Number(rew.amount) || 5);
                    }
                    renderSelectedNode();
                });

                const valHost = document.createElement('div');
                if (rew.type === 'galleons') {
                    const inpG = document.createElement('input');
                    inpG.type = 'number';
                    inpG.min = '1';
                    inpG.max = '50';
                    inpG.className = 'arcane-input mono-input';
                    inpG.value = String(rew.amount || 5);
                    inpG.addEventListener('input', () => { rew.amount = Math.max(1, Number(inpG.value) || 1); });
                    valHost.appendChild(inpG);
                } else if (rew.type === 'xp') {
                    const grid = document.createElement('div');
                    grid.style.cssText = 'display:grid; grid-template-columns:minmax(0,1fr) 92px; gap:6px;';
                    const selScope = document.createElement('select');
                    selScope.className = 'arcane-select';
                    populateSimpleSelect(selScope, [
                        { value: 'step', label: 'XP por Etapa (máx 200)' },
                        { value: 'quest', label: 'XP Quest Completa (máx 500)' },
                    ], { currentValue: rew.scope === 'quest' ? 'quest' : 'step', preserveMissing: false });
                    selScope.addEventListener('change', () => {
                        rew.scope = selScope.value === 'quest' ? 'quest' : 'step';
                        inpXp.max = rew.scope === 'quest' ? '500' : '200';
                    });
                    const inpXp = document.createElement('input');
                    inpXp.type = 'number';
                    inpXp.min = '1';
                    inpXp.max = rew.scope === 'quest' ? '500' : '200';
                    inpXp.className = 'arcane-input mono-input';
                    inpXp.value = String(Math.max(1, Number(rew.amount) || 80));
                    inpXp.addEventListener('input', () => {
                        const cap = rew.scope === 'quest' ? 500 : 200;
                        rew.amount = Math.max(1, Math.min(cap, Number(inpXp.value) || 1));
                    });
                    grid.append(selScope, inpXp);
                    valHost.appendChild(grid);
                } else if (rew.type === 'housePoints') {
                    const grid = document.createElement('div');
                    grid.style.cssText = 'display:grid; grid-template-columns:minmax(0,1fr) 82px; gap:6px;';
                    const selH = document.createElement('select');
                    selH.className = 'arcane-select';
                    populateSimpleSelect(selH, [
                        { id: 'player', label: 'Casa do Jogador' },
                        ...(state.catalogs?.houses || []),
                    ], { currentValue: rew.house || 'player', preserveMissing: false });
                    selH.addEventListener('change', () => { rew.house = selH.value; });
                    const inpPts = document.createElement('input');
                    inpPts.type = 'number';
                    inpPts.min = '1';
                    inpPts.max = '10';
                    inpPts.className = 'arcane-input mono-input';
                    inpPts.value = String(rew.amount || 5);
                    inpPts.addEventListener('input', () => { rew.amount = Math.max(1, Number(inpPts.value) || 1); });
                    grid.append(selH, inpPts);
                    valHost.appendChild(grid);
                } else if (rew.type === 'item') {
                    const grid = document.createElement('div');
                    grid.style.cssText = 'display:grid; grid-template-columns:minmax(0,1fr) 74px; gap:6px;';
                    const { wrap } = createInlineItemPicker(rew.itemId || 'sealed_letter', (val) => { rew.itemId = val; });
                    const inpQ = document.createElement('input');
                    inpQ.type = 'number';
                    inpQ.min = '1';
                    inpQ.max = '5';
                    inpQ.className = 'arcane-input mono-input';
                    inpQ.value = String(Math.max(1, Number(rew.count) || 1));
                    inpQ.addEventListener('input', () => { rew.count = Math.max(1, Number(inpQ.value) || 1); });
                    grid.append(wrap, inpQ);
                    valHost.appendChild(grid);
                } else if (rew.type === 'spell') {
                    const selSp = document.createElement('select');
                    selSp.className = 'arcane-select';
                    populateSimpleSelect(
                        selSp,
                        getKnownSpells().map((s) => ({ value: s.id, label: `${s.label} (${s.id})` })),
                        { currentValue: rew.spellId || 'lumos' },
                    );
                    selSp.addEventListener('change', () => { rew.spellId = selSp.value; });
                    valHost.appendChild(selSp);
                } else if (rew.type === 'flag') {
                    valHost.appendChild(createFlagPicker(rew.flagKey || 'conheceu_npc', (val) => { rew.flagKey = val; }));
                } else {
                    const grid = document.createElement('div');
                    grid.style.cssText = 'display:grid; grid-template-columns:minmax(0,1fr) 120px; gap:6px;';
                    const inpMsg = document.createElement('input');
                    inpMsg.type = 'text';
                    inpMsg.className = 'arcane-input';
                    inpMsg.value = rew.message || '';
                    inpMsg.placeholder = 'Mensagem da notificação';
                    inpMsg.addEventListener('input', () => { rew.message = inpMsg.value; });
                    const selTone = document.createElement('select');
                    selTone.className = 'arcane-select';
                    populateSimpleSelect(selTone, [
                        { id: 'success', label: 'Sucesso' },
                        { id: 'info', label: 'Informação' },
                        { id: 'warning', label: 'Aviso' },
                        { id: 'error', label: 'Alerta' },
                    ], { currentValue: rew.tone || 'success', preserveMissing: false });
                    selTone.addEventListener('change', () => { rew.tone = selTone.value; });
                    grid.append(inpMsg, selTone);
                    valHost.appendChild(grid);
                }

                const spacer = document.createElement('span');
                const btnDelR = document.createElement('button');
                btnDelR.type = 'button';
                btnDelR.className = 'btn-secondary btn-compact';
                btnDelR.textContent = 'Remover Reward';
                btnDelR.addEventListener('click', () => {
                    opt.rewards.splice(rIdx, 1);
                    renderSelectedNode();
                });

                rRow.append(selType, valHost, spacer, btnDelR);
                card.appendChild(rRow);
            });

            optHost.appendChild(card);
        });
        enhanceSelectsSafe();
    }

    // ═══ ABA 5: CRIAR LOJAS (CREATE A SHOP) ═════════════════════════════════
    function renderShopList() {
        const host = $('shop-list');
        if (!host) return;
        const q = String($('inp-shop-list-search')?.value || '').trim().toLowerCase();
        host.textContent = '';
        for (const s of state.shops || []) {
            if (q && !`${s.shopId} ${s.label} ${s.npcId || ''}`.toLowerCase().includes(q)) continue;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `list-item${state.shopDraft.shopId === s.shopId ? ' selected' : ''}`;
            const main = document.createElement('div');
            main.className = 'list-item-main';
            const t = document.createElement('span');
            t.className = 'list-item-title';
            t.textContent = s.label;
            const sub = document.createElement('span');
            sub.className = 'list-item-sub';
            sub.textContent = `${s.shopId} · ${(s.offers || []).length} oferta(s)`;
            main.append(t, sub);
            btn.appendChild(main);
            btn.addEventListener('click', () => loadShopIntoEditor(s));
            host.appendChild(btn);
        }
    }

    function fillShopFormSelects(s) {
        populateSimpleSelect(
            $('sel-shop-link-npc'),
            (state.npcs || []).map((n) => ({ value: n.npcId, label: `${n.name} (${n.npcId})` })),
            { emptyLabel: '(Não vincular a um NPC agora)', currentValue: s.linkNpcId || s.npcId || '' },
        );
        const sfxChoices = getKnownSfx().map((c) => ({
            value: c.id,
            label: `${c.label} (${c.id})`,
            category: c.category || 'Efeitos Sonoros HL',
        }));
        populateSimpleSelect($('sel-shop-open-cue'), sfxChoices, { currentValue: s.openCue || 'UI_Menu_Open', groupByCategory: true });
        populateSimpleSelect($('sel-shop-buy-cue'), sfxChoices, { currentValue: s.buyCue || 'fgb_magic_item_pickup_Play', groupByCategory: true });
        populateSimpleSelect($('sel-shop-sell-cue'), sfxChoices, { currentValue: s.sellCue || 'fgb_magic_item_pickup_Play', groupByCategory: true });
        const vfxChoices = getKnownVfx().map((v) => ({ value: v.assetPath || '', label: v.label, category: v.category || 'VFX HL' }));
        populateSimpleSelect($('sel-shop-trade-vfx'), vfxChoices, {
            currentValue: s.tradeVfx || '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
            groupByCategory: true,
        });
        const curated = Array.isArray(state.presets?.curatedAnimations) ? state.presets.curatedAnimations : [];
        populateSimpleSelect(
            $('sel-shop-thanks-anim'),
            curated.map((a) => ({ value: a.id, label: a.label, category: a.category || 'Gestos HL' })),
            { emptyLabel: '(Nenhuma · Manter postura)', currentValue: s.thanksAnim && s.thanksAnim !== 'none' ? s.thanksAnim : '', groupByCategory: true },
        );
        populateSimpleSelect(
            $('sel-shop-house'),
            state.catalogs?.houses || [],
            { emptyLabel: 'Qualquer Casa', currentValue: s.requiredHouse || '' },
        );
        populateSimpleSelect(
            $('sel-shop-group'),
            getKnownGroups().map((g) => ({ value: g.id, label: g.label })),
            { emptyLabel: 'Qualquer Jogador', currentValue: s.requiredGroup || '' },
        );
        populateSimpleSelect(
            $('sel-shop-cat-filter'),
            (state.shopItemsCatalog?.categories || []).map((c) => ({ value: c.name, label: `${c.name} (${c.count})` })),
            { emptyLabel: 'Todas categorias', currentValue: $('sel-shop-cat-filter')?.value || '', preserveMissing: false },
        );
    }

    function renderShopItemPicker() {
        const host = $('shop-item-picker-list');
        const countEl = $('shop-item-cat-count');
        if (!host) return;
        const source = state.shopItemsCatalog?.items?.length ? state.shopItemsCatalog : { items: getKnownItems(), total: getKnownItems().length };
        const q = String($('inp-shop-cat-search')?.value || '').trim().toLowerCase();
        const cat = String($('sel-shop-cat-filter')?.value || '').trim().toLowerCase();
        const filtered = (source.items || []).filter((it) => {
            if (cat && String(it.category || '').toLowerCase() !== cat) return false;
            if (!q) return true;
            return `${it.label} ${it.id} ${it.category}`.toLowerCase().includes(q);
        });
        if (countEl) countEl.textContent = `${filtered.length} exibido(s) de ${source.total || filtered.length}`;
        host.textContent = '';

        for (const item of filtered.slice(0, 60)) {
            const row = document.createElement('div');
            row.className = 'shop-pick-row';
            const meta = document.createElement('div');
            meta.className = 'shop-pick-meta';
            const img = document.createElement('img');
            img.src = item.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';
            img.alt = '';
            const txt = document.createElement('div');
            txt.className = 'shop-pick-text';
            const strong = document.createElement('strong');
            strong.textContent = item.label || item.id;
            const sub = document.createElement('span');
            sub.textContent = `${item.category}${item.referenceValue ? ` · Ref: ${item.referenceValue} G` : ''}`;
            txt.append(strong, sub);
            meta.append(img, txt);

            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'btn-secondary btn-compact';
            addBtn.textContent = '+ Adicionar';
            addBtn.addEventListener('click', () => {
                if (!Array.isArray(state.shopDraft.offers)) state.shopDraft.offers = [];
                if (state.shopDraft.offers.length >= 24) {
                    setFeedback(false, 'Limite máximo de 24 ofertas por loja atingido.');
                    return;
                }
                const ref = Math.max(5, Number(item.referenceValue) || 20);
                state.shopDraft.offers.push({
                    id: `of_${state.shopDraft.offers.length + 1}_${String(item.id).replace(/[^a-z0-9_]/gi, '_').slice(0, 30)}`,
                    item: item.id,
                    label: item.label || item.id,
                    description: item.description || '',
                    icon: item.icon || '',
                    category: item.category || 'Miscellaneous',
                    buyPrice: ref,
                    sellPrice: null,
                    stock: null,
                    maxQuantity: 20,
                });
                renderShopOffersEditor();
            });
            row.append(meta, addBtn);
            host.appendChild(row);
        }
    }

    function renderShopOffersEditor() {
        const host = $('shop-offers-editor');
        const counter = $('shop-offers-counter');
        const offers = Array.isArray(state.shopDraft.offers) ? state.shopDraft.offers : [];
        if (counter) counter.textContent = `${offers.length} / 24 ofertas configuradas (moeda: Galeões)`;
        if (!host) return;
        host.textContent = '';

        if (offers.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'section-meta';
            empty.textContent = 'Nenhum item na prateleira ainda. Clique "+ Adicionar" na lista ao lado para escolher o que o NPC vende e/ou compra.';
            host.appendChild(empty);
            return;
        }

        const itemsMap = new Map(getKnownItems().map((it) => [it.id.toLowerCase(), it]));
        offers.forEach((offer, idx) => {
            const def = itemsMap.get(String(offer.item || '').toLowerCase());
            const card = document.createElement('div');
            card.className = 'shop-offer-card';

            const head = document.createElement('div');
            head.className = 'shop-offer-head';
            const meta = document.createElement('div');
            meta.className = 'shop-pick-meta';
            const img = document.createElement('img');
            img.src = offer.icon || def?.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';
            img.alt = '';
            const txt = document.createElement('div');
            txt.className = 'shop-pick-text';
            const title = document.createElement('strong');
            title.textContent = offer.label || def?.label || offer.item;
            const sub = document.createElement('span');
            sub.textContent = `${offer.item} · ${offer.category || def?.category || 'Item'}`;
            txt.append(title, sub);
            meta.append(img, txt);

            const modeSel = document.createElement('select');
            modeSel.className = 'arcane-select compact-select';
            const currentMode = offer.buyPrice !== null && offer.sellPrice !== null
                ? 'both'
                : (offer.sellPrice !== null ? 'buy_from_player' : 'sell_to_player');
            populateSimpleSelect(modeSel, [
                { value: 'sell_to_player', label: 'NPC Vende ao Jogador' },
                { value: 'buy_from_player', label: 'NPC Compra do Jogador' },
                { value: 'both', label: 'Compra & Vende' },
            ], { currentValue: currentMode, preserveMissing: false });

            const btnRem = document.createElement('button');
            btnRem.type = 'button';
            btnRem.className = 'btn-secondary btn-compact btn-danger';
            btnRem.textContent = 'Remover';
            btnRem.addEventListener('click', () => {
                offers.splice(idx, 1);
                renderShopOffersEditor();
            });
            head.append(meta, modeSel, btnRem);

            const fields = document.createElement('div');
            fields.className = 'shop-offer-fields';

            const mkNumField = (labelTxt, value, disabled, onInput) => {
                const f = document.createElement('div');
                f.className = 'field-row';
                const lbl = document.createElement('label');
                lbl.textContent = labelTxt;
                const inp = document.createElement('input');
                inp.type = 'number';
                inp.min = '0';
                inp.className = 'arcane-input mono-input';
                inp.disabled = Boolean(disabled);
                inp.value = value !== null && value !== undefined ? String(value) : '';
                inp.addEventListener('input', () => onInput(inp.value));
                f.append(lbl, inp);
                return f;
            };

            const buyDisabled = currentMode === 'buy_from_player';
            const sellDisabled = currentMode === 'sell_to_player';
            fields.appendChild(mkNumField('Preço Venda (G)', buyDisabled ? '' : (offer.buyPrice ?? 20), buyDisabled, (v) => {
                offer.buyPrice = v === '' ? null : Math.max(0, Math.trunc(Number(v) || 0));
            }));
            fields.appendChild(mkNumField('NPC Paga (G)', sellDisabled ? '' : (offer.sellPrice ?? 10), sellDisabled, (v) => {
                offer.sellPrice = v === '' ? null : Math.max(0, Math.trunc(Number(v) || 0));
            }));

            const stockBox = document.createElement('div');
            stockBox.className = 'field-row';
            const stockLbl = document.createElement('label');
            stockLbl.textContent = offer.stock === null || offer.stock === undefined ? 'Estoque (Ilimitado)' : 'Estoque Inicial';
            const stockWrap = document.createElement('div');
            stockWrap.style.cssText = 'display:flex; gap:4px; align-items:center;';
            const chkInf = document.createElement('input');
            chkInf.type = 'checkbox';
            chkInf.title = 'Estoque Ilimitado';
            chkInf.checked = offer.stock === null || offer.stock === undefined;
            const inpStock = document.createElement('input');
            inpStock.type = 'number';
            inpStock.min = '0';
            inpStock.className = 'arcane-input mono-input';
            inpStock.disabled = chkInf.checked;
            inpStock.value = chkInf.checked ? '' : String(offer.stock);
            inpStock.placeholder = '∞';
            chkInf.addEventListener('change', () => {
                offer.stock = chkInf.checked ? null : Math.max(0, Math.trunc(Number(inpStock.value) || 25));
                renderShopOffersEditor();
            });
            inpStock.addEventListener('input', () => {
                offer.stock = Math.max(0, Math.trunc(Number(inpStock.value) || 0));
            });
            stockWrap.append(chkInf, inpStock);
            stockBox.append(stockLbl, stockWrap);
            fields.appendChild(stockBox);

            fields.appendChild(mkNumField('Máx / Troca', offer.maxQuantity || 20, false, (v) => {
                offer.maxQuantity = Math.max(1, Math.min(999, Math.trunc(Number(v) || 1)));
            }));

            modeSel.addEventListener('change', () => {
                const m = modeSel.value;
                if (m === 'sell_to_player') {
                    offer.buyPrice = offer.buyPrice ?? (def?.referenceValue || 20);
                    offer.sellPrice = null;
                } else if (m === 'buy_from_player') {
                    offer.buyPrice = null;
                    offer.sellPrice = offer.sellPrice ?? Math.max(1, Math.round((def?.referenceValue || 20) * 0.5));
                } else {
                    offer.buyPrice = offer.buyPrice ?? (def?.referenceValue || 20);
                    offer.sellPrice = offer.sellPrice ?? Math.max(1, Math.round((offer.buyPrice || 20) * 0.5));
                }
                renderShopOffersEditor();
            });

            card.append(head, fields);
            host.appendChild(card);
        });
        enhanceSelectsSafe();
    }

    function loadShopIntoEditor(s) {
        state.shopDraft = JSON.parse(JSON.stringify(s || createBlankShop()));
        $('inp-shop-label').value = state.shopDraft.label || '';
        $('inp-shop-id').value = state.shopDraft.shopId || '';
        $('inp-shop-greeting').value = state.shopDraft.greeting || '';
        $('inp-shop-thanks-buy').value = state.shopDraft.thanksBuyMsg || '';
        $('inp-shop-thanks-sell').value = state.shopDraft.thanksSellMsg || '';
        $('chk-shop-enabled').checked = state.shopDraft.enabled !== false;
        fillShopFormSelects(state.shopDraft);
        renderShopList();
        renderShopItemPicker();
        renderShopOffersEditor();
        enhanceSelectsSafe();
    }

    function readShopForm() {
        const linkedNpcId = $('sel-shop-link-npc')?.value || null;
        return {
            ...state.shopDraft,
            shopId: $('inp-shop-id').value.trim(),
            label: $('inp-shop-label').value.trim(),
            npcId: linkedNpcId,
            linkNpcId: linkedNpcId,
            greeting: $('inp-shop-greeting').value.trim(),
            thanksBuyMsg: $('inp-shop-thanks-buy').value.trim(),
            thanksSellMsg: $('inp-shop-thanks-sell').value.trim(),
            openCue: $('sel-shop-open-cue')?.value || 'UI_Menu_Open',
            buyCue: $('sel-shop-buy-cue')?.value || 'fgb_magic_item_pickup_Play',
            sellCue: $('sel-shop-sell-cue')?.value || 'fgb_magic_item_pickup_Play',
            tradeVfx: $('sel-shop-trade-vfx')?.value ?? '',
            thanksAnim: $('sel-shop-thanks-anim')?.value || 'none',
            requiredHouse: $('sel-shop-house')?.value || null,
            requiredGroup: $('sel-shop-group')?.value || null,
            enabled: $('chk-shop-enabled').checked,
        };
    }

    function renderWorldStats() {
        const grid = $('world-stats-grid');
        if (!grid) return;
        const s = state.stats || {};
        grid.textContent = '';
        const cards = [
            ['Props Persistidos', s.totalProps ?? state.props.length],
            ['Props Ativos em Memória', s.activeRuntimeProps ?? 0],
            ['Props Nativos Editados/Ocultos', s.totalLevelOverrides ?? state.levelOverrides.length],
            ['NPCs Persistidos', s.totalNpcs ?? state.npcs.length],
            ['NPCs Ativos na Cena', s.activeRuntimeNpcs ?? 0],
            ['Árvores de Diálogo', s.totalDialogues ?? state.dialogues.length],
            ['Lojas & Comércios', s.totalShops ?? state.shops.length],
            ['Células Espaciais Ativas', s.activeCells ?? 0],
        ];
        for (const [lbl, val] of cards) {
            const tile = document.createElement('div');
            tile.className = 'stat-tile';
            tile.innerHTML = `<div class="section-meta">${lbl}</div><div class="stat-val">${Number(val) || 0}</div>`;
            grid.appendChild(tile);
        }
    }

    // Bindings gerais
    $('btn-close-studio').addEventListener('click', () => emitToClient('viccs:builder:ui:close', {}));
    $('btn-mode-aim').addEventListener('click', () => emitToClient('viccs:builder:ui:setMode', { mode: 'aim' }));
    $('btn-fly-mode').addEventListener('click', () => emitToClient('viccs:builder:ui:toggleFly', {}));
    $('btn-mode-gizmo').addEventListener('click', () => {
        if (!state.selectedProp) { setFeedback(false, 'Selecione ou coloque um prop antes de abrir o Gizmo.'); return; }
        emitToClient('viccs:builder:ui:setMode', { mode: 'gizmo' });
    });

    // Catálogo & Props (busca instantânea local sobre todo o catálogo real + merge com servidor)
    $('inp-cat-search').addEventListener('input', () => renderCatalog());
    $('sel-cat-filter').addEventListener('change', () => {
        renderCategoryChips();
        renderCatalog();
    });
    const costBarEl = $('cat-cost-bar');
    if (costBarEl && typeof costBarEl.querySelectorAll === 'function') {
        for (const btn of [...costBarEl.querySelectorAll('.cost-pill')]) {
            btn.addEventListener('click', () => {
                state.catalogCostFilter = String(btn.dataset?.cost || '');
                renderCatalog();
            });
        }
    }
    $('inp-nearby-search').addEventListener('input', renderNearbyProps);
    $('btn-refresh-world').addEventListener('click', () => emitToClient('viccs:builder:studio:refresh', {}));

    $('btn-place-aim').addEventListener('click', () => {
        const item = state.selectedCatalog || state.catalog.items?.[0];
        if (!item) { setFeedback(false, 'Nenhum asset selecionado.'); return; }
        emitToClient('viccs:builder:ui:placeAim', { catalogId: item.id, model: item.model, label: item.label });
    });
    $('btn-probe-mesh').addEventListener('click', () => {
        const m = $('inp-custom-mesh').value.trim();
        if (m) emitToClient('viccs:builder:prop:probe', { target: m });
    });
    $('btn-place-custom').addEventListener('click', () => {
        const m = $('inp-custom-mesh').value.trim();
        if (!m) return;
        emitToClient('viccs:builder:ui:placeAim', { catalogId: 'custom_mesh', model: m, label: m.split('.').pop() });
    });

    // Transformação
    $('btn-gizmo-translate').addEventListener('click', () => emitToClient('viccs:builder:ui:setGizmo', { gizmoMode: 'translate' }));
    $('btn-gizmo-rotate').addEventListener('click', () => emitToClient('viccs:builder:ui:setGizmo', { gizmoMode: 'rotate' }));
    $('btn-gizmo-scale').addEventListener('click', () => emitToClient('viccs:builder:ui:setGizmo', { gizmoMode: 'scale' }));
    $('sel-gizmo-space').addEventListener('change', () => emitToClient('viccs:builder:ui:setGizmo', { gizmoSpace: $('sel-gizmo-space').value }));
    $('btn-snap-ground').addEventListener('click', () => emitToClient('viccs:builder:ui:snapGround', {}));
    $('btn-open-gizmo-direct').addEventListener('click', () => {
        if (!state.selectedProp) { setFeedback(false, 'Nenhum prop selecionado.'); return; }
        emitToClient('viccs:builder:ui:selectProp', { propId: state.selectedProp.propId, prop: state.selectedProp, openGizmo: true });
    });
    $('btn-save-prop').addEventListener('click', () => {
        const payload = readTransformFields();
        if (payload) emitToClient('viccs:builder:prop:commit', payload);
    });
    $('btn-duplicate-prop').addEventListener('click', () => {
        if (state.selectedProp?.propId) emitToClient('viccs:builder:prop:duplicate', { propId: state.selectedProp.propId });
    });
    $('btn-remove-prop').addEventListener('click', () => {
        if (state.selectedProp?.propId) emitToClient('viccs:builder:prop:remove', { propId: state.selectedProp.propId });
    });
    $('btn-undo').addEventListener('click', () => emitToClient('viccs:builder:prop:undo', {}));
    $('btn-redo').addEventListener('click', () => emitToClient('viccs:builder:prop:redo', {}));

    // NPCs
    $('sel-npc-engine').addEventListener('change', () => {
        populateNpcModelPicker();
        const eng = $('sel-npc-engine').value;
        const first = getPresetListForEngine(eng)[0];
        if (first) applyNpcPresetSelection(first, eng, true);
    });
    $('sel-npc-model').addEventListener('change', () => {
        const eng = $('sel-npc-engine').value;
        const entry = getPresetListForEngine(eng).find((e) => e.id === $('sel-npc-model').value);
        if (entry) applyNpcPresetSelection(entry, eng, true);
    });
    $('inp-npc-preset-search')?.addEventListener('input', renderNpcPresetGallery);
    $('sel-npc-preset-group')?.addEventListener('change', renderNpcPresetGallery);
    $('inp-npc-search').addEventListener('input', renderNpcList);
    $('btn-new-npc').addEventListener('click', () => loadNpcIntoForm(createBlankNpc(state.scope)));
    $('btn-npc-my-pos').addEventListener('click', () => emitToClient('viccs:builder:ui:captureMyPose', {}));
    $('btn-npc-copy-look').addEventListener('click', () => emitToClient('viccs:builder:npc:captureLook', {}));
    $('btn-npc-add-waypoint').addEventListener('click', () => emitToClient('viccs:builder:ui:captureMyPose', { forWaypoint: true }));
    $('btn-npc-clear-waypoints').addEventListener('click', () => {
        state.npcDraft.behavior.waypoints = [];
        $('npc-wp-count').textContent = '0';
    });
    let animSearchTimer = null;
    $('inp-anim-search').addEventListener('input', () => {
        clearTimeout(animSearchTimer);
        animSearchTimer = setTimeout(() => {
            emitToClient('viccs:builder:anim:query', { query: $('inp-anim-search').value.trim(), limit: 50 });
        }, 180);
    });
    $('btn-add-anim').addEventListener('click', () => {
        const sel = $('sel-anim-picker');
        const opt = sel?.selectedOptions?.[0];
        if (!opt || !opt.value) return;
        if (!Array.isArray(state.npcDraft.animations.items)) state.npcDraft.animations.items = [];
        state.npcDraft.animations.items.push({
            id: opt.dataset.animId || 'anim',
            label: opt.dataset.animLabel || opt.textContent,
            clip: opt.value,
            loop: opt.dataset.loop !== 'false',
            durationMs: Number(opt.dataset.dur || 0),
        });
        renderNpcAnimItems();
    });
    $('btn-preview-anim').addEventListener('click', () => {
        const id = $('inp-npc-id').value.trim();
        if (!(state.npcs || []).some((n) => n.npcId === id)) {
            setFeedback(false, 'Salve o NPC antes de testar a animação no mundo.');
            return;
        }
        const clip = $('sel-anim-picker')?.value;
        if (!clip) return;
        emitToClient('viccs:builder:npc:previewAnim', { npcId: id, clip, loop: true });
    });
    $('btn-open-npc-gizmo')?.addEventListener('click', () => {
        const id = $('inp-npc-id').value.trim();
        const existing = (state.npcs || []).find((n) => n.npcId === id);
        if (!existing) {
            setFeedback(false, 'Salve ou selecione um NPC existente antes de abrir o Gizmo 3D.');
            return;
        }
        emitToClient('viccs:builder:ui:selectNpc', { npcId: existing.npcId, npc: existing, openGizmo: true });
    });
    $('btn-save-npc').addEventListener('click', () => emitToClient('viccs:builder:npc:save', readNpcForm()));
    $('btn-delete-npc').addEventListener('click', () => {
        const id = $('inp-npc-id').value.trim();
        if (id) emitToClient('viccs:builder:npc:remove', { npcId: id });
    });

    $('sel-npc-role')?.addEventListener('change', () => {
        if ($('sel-npc-role').value === 'shopkeeper' && !$('sel-npc-dialogue')?.value && !$('sel-npc-location-behavior')?.value) {
            if ($('sel-npc-primary-action')) $('sel-npc-primary-action').value = 'shop';
            enhanceSelectsSafe();
        }
    });
    $('sel-npc-location-behavior')?.addEventListener('change', () => {
        const chosenId = $('sel-npc-location-behavior')?.value || '';
        const list = Array.isArray(state.catalogs?.locationInteractions) ? state.catalogs.locationInteractions : [];
        const entry = list.find((item) => item.id === chosenId) || null;
        if (chosenId) {
            if ($('sel-npc-primary-action')) $('sel-npc-primary-action').value = 'location_behavior';
            const promptEl = $('inp-npc-prompt');
            const curPrompt = String(promptEl?.value || '').trim();
            const isAutoPrompt = !curPrompt || curPrompt === 'Conversar' || list.some((item) => item.suggestedPrompt === curPrompt);
            if (promptEl && entry?.suggestedPrompt && isAutoPrompt) {
                promptEl.value = entry.suggestedPrompt;
            }
            if (entry?.description) {
                setFeedback(true, `${entry.label}: ${entry.description}`);
            }
        } else if ($('sel-npc-primary-action')?.value === 'location_behavior') {
            $('sel-npc-primary-action').value = 'auto';
        }
        enhanceSelectsSafe();
    });
    $('chk-npc-anim-smooth')?.addEventListener('change', () => {
        if (!state.npcDraft.animations) state.npcDraft.animations = { mode: 'loop', items: [] };
        state.npcDraft.animations.smoothTransitions = $('chk-npc-anim-smooth').checked;
    });
    $('btn-npc-open-shop-editor')?.addEventListener('click', () => {
        const curShopId = $('sel-npc-shop')?.value || '';
        const existingShop = (state.shops || []).find((s) => s.shopId === curShopId);
        const npcObj = readNpcForm();
        if (existingShop) {
            loadShopIntoEditor({ ...existingShop, linkNpcId: npcObj.npcId });
        } else {
            loadShopIntoEditor(createBlankShop(npcObj));
        }
        switchTab('shops');
    });
    $('btn-preview-interact-anim')?.addEventListener('click', () => {
        const id = $('inp-npc-id').value.trim();
        if (!(state.npcs || []).some((n) => n.npcId === id)) {
            setFeedback(false, 'Salve o NPC antes de testar a animação de interação no mundo.');
            return;
        }
        const chosen = $('sel-npc-interact-anim')?.value || 'none';
        if (chosen === 'none') {
            setFeedback(true, 'Animação de interação definida como Nenhuma.');
            return;
        }
        emitToClient('viccs:builder:npc:previewAnim', { npcId: id, clip: chosen, loop: false });
    });
    $('btn-preview-npc-fx')?.addEventListener('click', () => {
        const interactAnim = $('sel-npc-interact-anim')?.value;
        emitToClient('viccs:builder:fx:preview', {
            npcId: $('inp-npc-id').value.trim(),
            anim: interactAnim && interactAnim !== 'none' ? interactAnim : null,
            cue: $('sel-npc-audio-open')?.value || 'UI_Notification_General',
            vfx: $('sel-npc-vfx-open')?.value || '/Game/VFX/Niagara/AmbientFX/VFX_NS_Fireflies.VFX_NS_Fireflies',
        });
    });

    // Diálogos
    $('btn-new-dialogue').addEventListener('click', () => loadDialogueIntoEditor(createBlankDialogue()));
    $('sel-dlg-node').addEventListener('change', () => {
        state.selectedNodeId = $('sel-dlg-node').value;
        renderSelectedNode();
    });
    $('sel-dlg-start').addEventListener('change', () => { state.dlgDraft.start = $('sel-dlg-start').value; });
    $('inp-node-speaker').addEventListener('change', () => {
        if (state.dlgDraft.nodes[state.selectedNodeId]) state.dlgDraft.nodes[state.selectedNodeId].speaker = $('inp-node-speaker').value;
    });
    $('sel-node-anim')?.addEventListener('change', () => {
        if (state.dlgDraft.nodes[state.selectedNodeId]) state.dlgDraft.nodes[state.selectedNodeId].anim = $('sel-node-anim').value;
    });
    $('sel-node-sfx')?.addEventListener('change', () => {
        if (state.dlgDraft.nodes[state.selectedNodeId]) state.dlgDraft.nodes[state.selectedNodeId].audioCue = $('sel-node-sfx').value;
    });
    $('sel-node-vfx')?.addEventListener('change', () => {
        if (state.dlgDraft.nodes[state.selectedNodeId]) state.dlgDraft.nodes[state.selectedNodeId].vfx = $('sel-node-vfx').value;
    });
    $('btn-preview-node-fx')?.addEventListener('click', () => {
        const node = state.dlgDraft.nodes?.[state.selectedNodeId];
        if (!node) return;
        emitToClient('viccs:builder:fx:preview', {
            npcId: $('inp-npc-id')?.value?.trim() || state.npcDraft?.npcId || null,
            anim: $('sel-node-anim')?.value || null,
            cue: $('sel-node-sfx')?.value || null,
            vfx: $('sel-node-vfx')?.value || null,
        });
    });
    $('inp-node-text').addEventListener('input', () => {
        if (state.dlgDraft.nodes[state.selectedNodeId]) state.dlgDraft.nodes[state.selectedNodeId].text = $('inp-node-text').value;
    });
    $('btn-add-node').addEventListener('click', () => {
        const k = `n${Object.keys(state.dlgDraft.nodes).length + 1}`;
        state.dlgDraft.nodes[k] = {
            speaker: '{npc.name}',
            text: 'Continuação da conversa...',
            anim: '',
            options: [{ id: 'o_fim', label: 'Entendido.', conditions: [], rewards: [], once: false, cooldownMs: 0, next: null, end: true }],
        };
        state.selectedNodeId = k;
        syncDialogueNodeSelectors();
    });
    $('btn-del-node').addEventListener('click', () => {
        const keys = Object.keys(state.dlgDraft.nodes);
        if (keys.length <= 1) { setFeedback(false, 'O diálogo precisa ter ao menos 1 nó.'); return; }
        delete state.dlgDraft.nodes[state.selectedNodeId];
        state.selectedNodeId = Object.keys(state.dlgDraft.nodes)[0];
        syncDialogueNodeSelectors();
    });
    $('btn-add-option').addEventListener('click', () => {
        const node = state.dlgDraft.nodes[state.selectedNodeId];
        if (!node) return;
        if (!Array.isArray(node.options)) node.options = [];
        if (node.options.length >= 6) { setFeedback(false, 'Máximo de 6 opções por nó.'); return; }
        node.options.push({
            id: `o_${node.options.length + 1}`,
            label: 'Nova escolha',
            conditions: [],
            rewards: [],
            once: false,
            cooldownMs: 0,
            next: null,
            end: true,
        });
        renderSelectedNode();
    });
    $('btn-save-dialogue').addEventListener('click', () => {
        state.dlgDraft.dialogueId = $('inp-dlg-id').value.trim();
        state.dlgDraft.label = $('inp-dlg-label').value.trim();
        emitToClient('viccs:builder:dialogue:save', state.dlgDraft);
    });
    $('btn-delete-dialogue').addEventListener('click', () => {
        const id = $('inp-dlg-id').value.trim();
        if (id) emitToClient('viccs:builder:dialogue:remove', { dialogueId: id });
    });
    $('btn-test-dialogue').addEventListener('click', () => {
        const id = $('inp-dlg-id').value.trim();
        emitToClient('viccs:builder:dialogue:test', { dialogueId: id, speakerName: state.npcDraft.name });
    });

    $('btn-export-world').addEventListener('click', () => emitToClient('viccs:builder:export', {}));

    // Lojas (Create a Shop)
    $('btn-new-shop')?.addEventListener('click', () => loadShopIntoEditor(createBlankShop()));
    $('inp-shop-list-search')?.addEventListener('input', renderShopList);
    $('inp-shop-label')?.addEventListener('input', () => {
        if (!state.shops.some((s) => s.shopId === $('inp-shop-id').value.trim())) {
            const slug = $('inp-shop-label').value.trim().toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 42);
            if (slug) $('inp-shop-id').value = `shop_${slug}`;
        }
    });
    let shopCatTimer = null;
    $('inp-shop-cat-search')?.addEventListener('input', () => {
        renderShopItemPicker();
        clearTimeout(shopCatTimer);
        shopCatTimer = setTimeout(() => {
            emitToClient('viccs:builder:items:query', {
                query: $('inp-shop-cat-search').value.trim(),
                category: $('sel-shop-cat-filter')?.value || '',
                limit: 120,
            });
        }, 180);
    });
    $('sel-shop-cat-filter')?.addEventListener('change', () => {
        emitToClient('viccs:builder:items:query', {
            query: $('inp-shop-cat-search')?.value?.trim() || '',
            category: $('sel-shop-cat-filter').value,
            limit: 120,
        });
        renderShopItemPicker();
    });
    $('btn-clear-shop-offers')?.addEventListener('click', () => {
        state.shopDraft.offers = [];
        renderShopOffersEditor();
    });
    $('btn-save-shop')?.addEventListener('click', () => emitToClient('viccs:builder:shop:save', readShopForm()));
    $('btn-delete-shop')?.addEventListener('click', () => {
        const id = $('inp-shop-id').value.trim();
        if (id) emitToClient('viccs:builder:shop:remove', { shopId: id });
    });
    $('btn-test-shop')?.addEventListener('click', () => {
        const id = $('inp-shop-id').value.trim();
        const npcId = $('sel-shop-link-npc')?.value || null;
        emitToClient('viccs:builder:shop:test', { shopId: id, npcId, speakerName: $('inp-shop-label').value.trim() });
    });
    $('btn-preview-shop-fx')?.addEventListener('click', () => {
        const thanksAnim = $('sel-shop-thanks-anim')?.value;
        emitToClient('viccs:builder:fx:preview', {
            npcId: $('sel-shop-link-npc')?.value || null,
            anim: thanksAnim && thanksAnim !== 'none' ? thanksAnim : null,
            cue: $('sel-shop-buy-cue')?.value || 'fgb_magic_item_pickup_Play',
            vfx: $('sel-shop-trade-vfx')?.value || '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE',
        });
    });

    // Mensagens do Client V8
    window.addEventListener('viccs:builder:studio:data', (ev) => {
        const d = ev?.detail || {};
        if (d.catalog) {
            if (Array.isArray(d.catalog.items)) mergeServerCatalogItems(d.catalog.items);
            if (state.allPropsCatalog.length === 0) state.catalog = d.catalog;
        }
        if (d.catalogs) {
            state.catalogs = d.catalogs;
            if (d.catalogs.items) {
                state.shopItemsCatalog = {
                    total: d.catalogs.items.total || 0,
                    categories: d.catalogs.items.categories || [],
                    items: d.catalogs.items.list || [],
                };
            }
        }
        if (d.animations) state.animations = d.animations;
        if (Array.isArray(d.props)) state.props = d.props;
        if (Array.isArray(d.levelOverrides)) state.levelOverrides = d.levelOverrides;
        if (Array.isArray(d.npcs)) state.npcs = d.npcs;
        if (Array.isArray(d.dialogues)) state.dialogues = d.dialogues;
        if (Array.isArray(d.shops)) state.shops = d.shops;
        if (d.presets) {
            state.presets = d.presets;
            const roleSel = $('sel-npc-role');
            if (roleSel && roleSel.options.length === 0) {
                for (const [rv, rl] of [
                    ['generic', 'Cidadão / Figurante'],
                    ['professor', 'Professor(a)'],
                    ['shopkeeper', 'Comerciante'],
                    ['questgiver', 'Missões'],
                    ['guard', 'Guarda / Monitor'],
                    ['creature', 'Criatura / Fera Mágica'],
                ]) {
                    const o = document.createElement('option');
                    o.value = rv;
                    o.textContent = rl;
                    roleSel.appendChild(o);
                }
            }
            const behSel = $('sel-npc-behavior');
            if (behSel && behSel.options.length === 0) {
                for (const [bv, bl] of [
                    ['idle', 'Parado (Idle)'],
                    ['wander', 'Vagar (Wander)'],
                    ['patrol', 'Patrulha por Pontos'],
                ]) {
                    const o = document.createElement('option');
                    o.value = bv;
                    o.textContent = bl;
                    behSel.appendChild(o);
                }
            }
        }
        if (d.stats) state.stats = d.stats;
        if (d.scope) {
            state.scope = d.scope;
            const isUnsavedDraft = !(state.npcs || []).some((n) => n.npcId === state.npcDraft.npcId);
            if (isUnsavedDraft && d.scope.position) {
                state.npcDraft.position = { ...d.scope.position };
                state.npcDraft.map = d.scope.map || state.npcDraft.map || 'Overland';
                state.npcDraft.areaId = d.scope.areaId ?? null;
                state.npcDraft.virtualWorld = Number(d.scope.virtualWorld) || 0;
            }
        }
        renderQuickPills();
        renderCatalog();
        renderNearbyProps();
        populateNpcModelPicker();
        populateAnimPicker();
        loadNpcIntoForm(state.npcDraft);
        loadDialogueIntoEditor(state.dialogues[0] || state.dlgDraft);
        loadShopIntoEditor(state.shops[0] || state.shopDraft);
        renderWorldStats();
    });

    window.addEventListener('viccs:builder:ui:catalogResult', (ev) => {
        const res = ev?.detail || {};
        if (Array.isArray(res.items)) mergeServerCatalogItems(res.items);
        if (state.allPropsCatalog.length === 0) state.catalog = res || state.catalog;
        renderCatalog();
    });
    window.addEventListener('viccs:builder:ui:animResult', (ev) => {
        state.animations = ev?.detail || state.animations;
        populateAnimPicker();
    });
    window.addEventListener('viccs:builder:ui:propPlaced', (ev) => {
        const p = ev?.detail?.prop;
        if (p) {
            state.props = [p, ...state.props.filter((x) => x.propId !== p.propId)];
            if (ev?.detail?.override) {
                state.levelOverrides = [
                    ev.detail.override,
                    ...state.levelOverrides.filter((o) => o.overrideKey !== ev.detail.override.overrideKey),
                ];
            }
            selectPropForEdit(p);
            renderQuickPills();
        }
    });
    window.addEventListener('viccs:builder:ui:worldSync', (ev) => {
        const d = ev?.detail || {};
        if (Array.isArray(d.props)) state.props = d.props;
        if (Array.isArray(d.levelOverrides)) state.levelOverrides = d.levelOverrides;
        renderNearbyProps();
        renderQuickPills();
        renderWorldStats();
    });
    window.addEventListener('viccs:builder:ui:selectedProp', (ev) => {
        if (ev?.detail?.prop) {
            state.selectedProp = ev.detail.prop;
            fillTransformFields();
        }
    });
    window.addEventListener('viccs:builder:ui:selectedNpc', (ev) => {
        if (ev?.detail?.npc) {
            const npc = ev.detail.npc;
            if (Array.isArray(state.npcs)) {
                const idx = state.npcs.findIndex((x) => x.npcId === npc.npcId);
                if (idx >= 0) state.npcs[idx] = npc;
            }
            loadNpcIntoForm(npc);
        }
    });
    window.addEventListener('viccs:builder:ui:propRemoved', (ev) => {
        const id = ev?.detail?.propId;
        state.props = state.props.filter((x) => x.propId !== id);
        if (state.selectedProp?.propId === id) state.selectedProp = null;
        fillTransformFields();
        renderNearbyProps();
        renderQuickPills();
    });
    window.addEventListener('viccs:builder:ui:npcSaved', (ev) => {
        if (Array.isArray(ev?.detail?.npcs)) state.npcs = ev.detail.npcs;
        if (ev?.detail?.npc) loadNpcIntoForm(ev.detail.npc);
        populateDialogueNodeSelectors(state.dlgDraft.nodes?.[state.selectedNodeId]);
        renderQuickPills();
        renderWorldStats();
        enhanceSelectsSafe();
    });
    window.addEventListener('viccs:builder:ui:npcRemoved', (ev) => {
        if (Array.isArray(ev?.detail?.npcs)) state.npcs = ev.detail.npcs;
        renderNpcList();
        populateDialogueNodeSelectors(state.dlgDraft.nodes?.[state.selectedNodeId]);
        renderQuickPills();
        enhanceSelectsSafe();
    });
    window.addEventListener('viccs:builder:ui:lookCaptured', (ev) => {
        if (ev?.detail?.look) {
            state.npcDraft.look = ev.detail.look;
        }
    });
    window.addEventListener('viccs:builder:ui:myPose', (ev) => {
        const d = ev?.detail;
        if (!d?.position) return;
        if (d.forWaypoint) {
            if (!Array.isArray(state.npcDraft.behavior.waypoints)) state.npcDraft.behavior.waypoints = [];
            state.npcDraft.behavior.waypoints.push({ ...d.position, wait: 2, gait: 'walk' });
            $('npc-wp-count').textContent = String(state.npcDraft.behavior.waypoints.length);
            return;
        }
        $('inp-npc-x').value = d.position.x;
        $('inp-npc-y').value = d.position.y;
        $('inp-npc-z').value = d.position.z;
        $('inp-npc-yaw').value = d.yaw ?? 0;
        if (state.scope) {
            state.npcDraft.map = state.scope.map || state.npcDraft.map || 'Overland';
            state.npcDraft.areaId = state.scope.areaId ?? state.npcDraft.areaId ?? null;
            state.npcDraft.virtualWorld = Number(state.scope.virtualWorld) || 0;
        }
    });
    window.addEventListener('viccs:builder:ui:dialogueSaved', (ev) => {
        if (Array.isArray(ev?.detail?.dialogues)) state.dialogues = ev.detail.dialogues;
        if (ev?.detail?.dialogue) loadDialogueIntoEditor(ev.detail.dialogue);
        fillNpcDialogueSelect();
        renderWorldStats();
    });
    window.addEventListener('viccs:builder:ui:dialogueRemoved', (ev) => {
        if (Array.isArray(ev?.detail?.dialogues)) state.dialogues = ev.detail.dialogues;
        loadDialogueIntoEditor(state.dialogues[0] || createBlankDialogue());
        fillNpcDialogueSelect();
    });
    window.addEventListener('viccs:builder:ui:itemsResult', (ev) => {
        const res = ev?.detail || {};
        const incoming = Array.isArray(res.items) ? res.items : [];
        state.shopItemsCatalog = {
            total: res.total || 0,
            categories: res.categories || state.shopItemsCatalog.categories || [],
            items: incoming,
        };
        if (state.catalogs?.items?.list && incoming.length) {
            const existing = new Set(state.catalogs.items.list.map((x) => x.id));
            for (const it of incoming) {
                if (it?.id && !existing.has(it.id)) state.catalogs.items.list.push(it);
            }
        }
        renderShopItemPicker();
    });
    window.addEventListener('viccs:builder:ui:shopSaved', (ev) => {
        if (Array.isArray(ev?.detail?.shops)) state.shops = ev.detail.shops;
        if (ev?.detail?.shop) loadShopIntoEditor(ev.detail.shop);
        fillNpcShopSelect();
        renderWorldStats();
        enhanceSelectsSafe();
    });
    window.addEventListener('viccs:builder:ui:shopRemoved', (ev) => {
        if (Array.isArray(ev?.detail?.shops)) state.shops = ev.detail.shops;
        loadShopIntoEditor(state.shops[0] || createBlankShop());
        fillNpcShopSelect();
        renderWorldStats();
        enhanceSelectsSafe();
    });
    window.addEventListener('viccs:builder:ui:modeChanged', (ev) => {
        const d = ev?.detail || {};
        state.mode = d.mode || state.mode;
        state.flyMode = Boolean(d.flyMode);
        renderQuickPills();
    });
    window.addEventListener('viccs:builder:ui:feedback', (ev) => {
        setFeedback(ev?.detail?.ok, ev?.detail?.message);
    });
    window.addEventListener('viccs:builder:theme', (ev) => {
        if (ev?.detail?.theme) document.documentElement.setAttribute('data-house-theme', ev.detail.theme);
    });

    window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
            ev.preventDefault();
            emitToClient('viccs:builder:ui:close', {});
        }
    });

    enhanceSelectsSafe();
    if (state.allPropsCatalog.length > 0) renderCatalog();
    if (Art.loadPropIconMap) {
        Art.loadPropIconMap().then(() => {
            if (state.allPropsCatalog.length > 0 || (state.catalog?.items || []).length > 0) renderCatalog();
            if ((state.props || []).length > 0 || (state.levelOverrides || []).length > 0) renderNearbyProps();
        });
    }
    emitToClient('viccs:builder:studio:ready', {});
})(typeof globalThis !== 'undefined' ? globalThis : this);

