// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Modo Decoração HUD App
// Arquivo: ui/decorate/app.js
// Protocolo CEF dual: window.mafiahub / callEvent + postMessage / DOM
// ═══════════════════════════════════════════════════════════════

(function () {
    'use strict';

    const FALLBACK_ICON = 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Collections_Conjurations.png';

    const TOOL_LABELS = {
        move: 'Mover',
        rotate: 'Girar',
        elevate: 'Elevar',
        copy: 'Copiar',
        sell: 'Vender',
    };

    const QUICK_SAMPLES = {
        mobilia: [
            { id: 'chest_reinforced', label: 'Baú Reforçado', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_Chests.png' },
            { id: 'candelabra_gold', label: 'Candelabro Real', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancLights.png' },
            { id: 'cauldron_brass', label: 'Caldeirão Latão', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_PotionsCategory.png' },
            { id: 'bookcase_arcane', label: 'Estante Arcana', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFurniture.png' },
        ],
        iluminacao: [
            { id: 'candelabra_gold', label: 'Candelabro Real', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancLights.png' },
            { id: 'lantern_brass', label: 'Lanterna Mágica', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancLights.png' },
            { id: 'sconce_hall', label: 'Arandela Salão', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancWallHangings.png' },
        ],
        decoracao: [
            { id: 'rug_persian', label: 'Tapete Persa', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancFloorCoverings.png' },
            { id: 'statue_owl', label: 'Estátua Coruja', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancStatues.png' },
            { id: 'art_frame', label: 'Quadro Antigo', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_SancArtwork.png' },
            { id: 'plant_fern', label: 'Vaso Botânico', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_HerbologyCategory.png' },
        ],
        pocoes_alquimia: [
            { id: 'cauldron_brass', label: 'Caldeirão Latão', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_PotionsCategory.png' },
            { id: 'potions_rack', label: 'Suporte Poções', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_PotionsCategory.png' },
            { id: 'herb_pot', label: 'Vaso Ervas', icon: 'fw://resources/viccs-housing/ui/assets/hl/UI_T_HerbologyCategory.png' },
        ],
    };

    const state = {
        tierLabel: 'Casa de Entrada',
        placedCount: 14,
        maxProps: 60,
        prestigeScore: 420,
        gridEnabled: true,
        gridSizeCm: 50,
        canUndo: false,
        canRedo: false,
        tool: 'move',
        category: 'mobilia',
        drawerOpen: true,
        selectedQuickId: null,
        showGizmo: false,
        catalogByCategory: {},
    };

    // Detecta ?preview=1 para renderizar fundo escuro e gizmo em testes headless
    const params = new URLSearchParams(window.location.search || '');
    if (params.get('preview') === '1') {
        document.body.classList.add('is-preview');
        state.showGizmo = true;
    }

    const els = {
        tierLabel: document.getElementById('tierLabel'),
        propCount: document.getElementById('propCount'),
        prestigeScore: document.getElementById('prestigeScore'),
        btnGrid: document.getElementById('btnGrid'),
        btnUndo: document.getElementById('btnUndo'),
        btnRedo: document.getElementById('btnRedo'),
        btnBack: document.getElementById('btnBack'),
        quickDrawer: document.getElementById('quickDrawer'),
        btnToggleDrawer: document.getElementById('btnToggleDrawer'),
        drawerItems: document.getElementById('drawerItems'),
        btnOpenCatalog: document.getElementById('btnOpenCatalog'),
        toolButtons: document.getElementById('toolButtons'),
        categoryTabs: document.getElementById('categoryTabs'),
        gizmoStage: document.getElementById('gizmoStage'),
        gizmoLabel: document.getElementById('gizmoLabel'),
        toastMsg: document.getElementById('toastMsg'),
    };

    let toastTimer = null;

    function showToast(message) {
        if (!els.toastMsg || !message) return;
        els.toastMsg.textContent = String(message);
        els.toastMsg.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            els.toastMsg.hidden = true;
        }, 2200);
    }

    // Bridge CEF dual compatível com mafiahub / callEvent / postMessage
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
            window.postMessage({ source: 'viccs-housing-decorate', event: eventName, payload }, '*');
        } catch (_) { }
    }

    function createFallbackIconSvg() {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 32 32');
        svg.setAttribute('width', '34');
        svg.setAttribute('height', '34');
        svg.setAttribute('fill', 'none');
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M16 4L27 10.5V21.5L16 28L5 21.5V10.5L16 4Z');
        path.setAttribute('stroke', '#D89B35');
        path.setAttribute('stroke-width', '1.6');
        const inner = document.createElementNS(ns, 'path');
        inner.setAttribute('d', 'M5 10.5L16 17L27 10.5M16 17V28');
        inner.setAttribute('stroke', '#F5D276');
        inner.setAttribute('stroke-width', '1.2');
        svg.appendChild(path);
        svg.appendChild(inner);
        return svg;
    }

    function renderDrawer() {
        if (!els.drawerItems) return;
        const list = (state.catalogByCategory[state.category] && state.catalogByCategory[state.category].length > 0)
            ? state.catalogByCategory[state.category]
            : (QUICK_SAMPLES[state.category] || QUICK_SAMPLES.mobilia);

        els.drawerItems.replaceChildren();

        for (const item of list.slice(0, 6)) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'drawer-item' + (state.selectedQuickId === item.id ? ' is-selected' : '');
            btn.setAttribute('role', 'listitem');
            btn.setAttribute('title', item.label);

            const thumb = document.createElement('div');
            thumb.className = 'drawer-thumb';

            const img = document.createElement('img');
            img.alt = item.label;
            img.src = item.icon || FALLBACK_ICON;
            img.onerror = () => {
                if (img.dataset.triedFallback !== '1' && FALLBACK_ICON && img.src !== FALLBACK_ICON) {
                    img.dataset.triedFallback = '1';
                    img.src = FALLBACK_ICON;
                } else {
                    thumb.replaceChildren(createFallbackIconSvg());
                }
            };
            thumb.appendChild(img);

            const name = document.createElement('span');
            name.className = 'drawer-item-name';
            name.textContent = item.label;

            btn.appendChild(thumb);
            btn.appendChild(name);
            btn.addEventListener('click', () => {
                state.selectedQuickId = item.id;
                state.showGizmo = true;
                renderDrawer();
                renderGizmo();
                emitEvent('housing:decorate:quickPlace', { propId: item.id, category: state.category });
                showToast(`Selecionado: ${item.label}`);
            });

            els.drawerItems.appendChild(btn);
        }
    }

    function renderGizmo() {
        if (!els.gizmoStage) return;
        els.gizmoStage.hidden = !state.showGizmo;
        if (els.gizmoLabel) {
            const label = TOOL_LABELS[state.tool] || 'Mover';
            const snapText = state.gridEnabled ? `Grade ${state.gridSizeCm} cm` : 'Livre';
            els.gizmoLabel.textContent = `${label} · ${snapText}`;
        }
    }

    function render() {
        if (els.tierLabel) els.tierLabel.textContent = String(state.tierLabel).toUpperCase();
        if (els.propCount) els.propCount.textContent = `${state.placedCount}/${state.maxProps} PEÇAS`;
        if (els.prestigeScore) els.prestigeScore.textContent = String(state.prestigeScore);

        if (els.btnGrid) {
            els.btnGrid.classList.toggle('is-active', Boolean(state.gridEnabled));
            els.btnGrid.setAttribute('aria-pressed', String(Boolean(state.gridEnabled)));
        }
        if (els.btnUndo) els.btnUndo.disabled = !state.canUndo;
        if (els.btnRedo) els.btnRedo.disabled = !state.canRedo;

        if (els.quickDrawer) {
            els.quickDrawer.classList.toggle('is-collapsed', !state.drawerOpen);
        }
        if (els.btnToggleDrawer) {
            els.btnToggleDrawer.setAttribute('aria-expanded', String(state.drawerOpen));
        }

        if (els.toolButtons) {
            for (const btn of els.toolButtons.querySelectorAll('[data-tool]')) {
                const active = btn.dataset.tool === state.tool;
                btn.classList.toggle('is-active', active);
                btn.setAttribute('aria-pressed', String(active));
            }
        }

        if (els.categoryTabs) {
            for (const btn of els.categoryTabs.querySelectorAll('[data-category]')) {
                const active = btn.dataset.category === state.category;
                btn.classList.toggle('is-active', active);
                btn.setAttribute('aria-selected', String(active));
            }
        }

        renderDrawer();
        renderGizmo();
    }

    function applySnapshot(patch) {
        if (!patch || typeof patch !== 'object') return;
        if (patch.house && typeof patch.house === 'object') {
            if (patch.house.tierLabel) state.tierLabel = patch.house.tierLabel;
            if (Number.isFinite(Number(patch.house.maxProps))) state.maxProps = Number(patch.house.maxProps);
            if (Number.isFinite(Number(patch.house.prestigeScore))) state.prestigeScore = Number(patch.house.prestigeScore);
        }
        if (patch.tierLabel) state.tierLabel = patch.tierLabel;
        if (Number.isFinite(Number(patch.placedCount))) state.placedCount = Number(patch.placedCount);
        if (Number.isFinite(Number(patch.maxProps))) state.maxProps = Number(patch.maxProps);
        if (Number.isFinite(Number(patch.prestigeScore))) state.prestigeScore = Number(patch.prestigeScore);
        if (typeof patch.gridEnabled === 'boolean') state.gridEnabled = patch.gridEnabled;
        if (Number.isFinite(Number(patch.gridSizeCm))) state.gridSizeCm = Number(patch.gridSizeCm);
        if (typeof patch.canUndo === 'boolean') state.canUndo = patch.canUndo;
        if (typeof patch.canRedo === 'boolean') state.canRedo = patch.canRedo;
        if (typeof patch.tool === 'string') state.tool = patch.tool;
        if (typeof patch.category === 'string') state.category = patch.category;
        if (patch.catalogByCategory && typeof patch.catalogByCategory === 'object') {
            state.catalogByCategory = patch.catalogByCategory;
        }
        if (typeof patch.hasPreview === 'boolean' || patch.selectedItem) {
            state.showGizmo = Boolean(patch.hasPreview || patch.selectedItem || params.get('preview') === '1');
        }
        render();
    }

    // Bind de eventos de UI
    els.btnBack?.addEventListener('click', () => {
        emitEvent('housing:decorate:exit', {});
        showToast('Saindo do Modo Decoração');
    });

    els.btnGrid?.addEventListener('click', () => {
        state.gridEnabled = !state.gridEnabled;
        render();
        emitEvent('housing:decorate:grid', { enabled: state.gridEnabled });
        showToast(state.gridEnabled ? 'Grade ativada' : 'Posicionamento livre');
    });

    els.btnUndo?.addEventListener('click', () => {
        if (!state.canUndo) return;
        emitEvent('housing:decorate:undo', {});
    });

    els.btnRedo?.addEventListener('click', () => {
        if (!state.canRedo) return;
        emitEvent('housing:decorate:redo', {});
    });

    els.btnToggleDrawer?.addEventListener('click', () => {
        state.drawerOpen = !state.drawerOpen;
        render();
    });

    els.btnOpenCatalog?.addEventListener('click', () => {
        emitEvent('housing:catalog:open', { category: state.category });
        showToast('Abrindo Catálogo de Mobília');
    });

    els.toolButtons?.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-tool]');
        if (!btn) return;
        const tool = btn.dataset.tool;
        state.tool = tool;
        render();
        emitEvent('housing:decorate:tool', { tool });
    });

    els.categoryTabs?.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-category]');
        if (!btn) return;
        const category = btn.dataset.category;
        state.category = category;
        state.drawerOpen = true;
        render();
        emitEvent('housing:decorate:category', { category });
    });

    window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
            emitEvent('housing:decorate:exit', {});
            return;
        }
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !ev.shiftKey) {
            if (state.canUndo) emitEvent('housing:decorate:undo', {});
            return;
        }
        if ((ev.ctrlKey || ev.metaKey) && (ev.key.toLowerCase() === 'y' || (ev.shiftKey && ev.key.toLowerCase() === 'z'))) {
            if (state.canRedo) emitEvent('housing:decorate:redo', {});
            return;
        }
        if (ev.key.toLowerCase() === 'g') {
            state.gridEnabled = !state.gridEnabled;
            render();
            emitEvent('housing:decorate:grid', { enabled: state.gridEnabled });
        }
    });

    // Escuta eventos vindos do CEF / postMessage / CustomEvent
    function handleIncoming(eventName, rawPayload) {
        let data = rawPayload;
        if (typeof rawPayload === 'string') {
            try { data = JSON.parse(rawPayload); } catch (_) { data = {}; }
        }
        if (eventName === 'housing:decorate:state' || eventName === 'housing:decorate:open') {
            applySnapshot(data);
        } else if (eventName === 'housing:decorate:toast' && data?.message) {
            showToast(data.message);
        }
    }

    try {
        if (window.mafiahub && typeof window.mafiahub.onEvent === 'function') {
            window.mafiahub.onEvent('housing:decorate:state', (p) => handleIncoming('housing:decorate:state', p));
            window.mafiahub.onEvent('housing:decorate:open', (p) => handleIncoming('housing:decorate:open', p));
            window.mafiahub.onEvent('housing:decorate:toast', (p) => handleIncoming('housing:decorate:toast', p));
        }
    } catch (_) { }

    window.addEventListener('message', (ev) => {
        const d = ev.data;
        if (d && typeof d === 'object' && typeof d.event === 'string') {
            handleIncoming(d.event, d.payload);
        }
    });

    window.addEventListener('housing:decorate:state', (ev) => handleIncoming('housing:decorate:state', ev.detail));
    window.addEventListener('housing:decorate:open', (ev) => handleIncoming('housing:decorate:open', ev.detail));
    window.addEventListener('housing:decorate:toast', (ev) => handleIncoming('housing:decorate:toast', ev.detail));
    window.addEventListener('viccs:housing:decorate:state', (ev) => handleIncoming('housing:decorate:state', ev.detail));
    window.addEventListener('viccs:housing:decorate:open', (ev) => handleIncoming('housing:decorate:open', ev.detail));

    render();
})();
