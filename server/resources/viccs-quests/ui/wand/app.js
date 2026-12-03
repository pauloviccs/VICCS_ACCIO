'use strict';

(function () {
    const minigameEl = document.getElementById('wand-minigame');
    const panelEl = document.getElementById('wand-panel');
    const dividerSlot = document.getElementById('wand-divider');
    const canonicalBadge = document.getElementById('wand-canonical-badge');
    const btnCancel = document.getElementById('btn-wand-cancel');
    const btnConfirm = document.getElementById('btn-confirm-wand');
    const btnNextStep = document.getElementById('btn-next-step');
    const btnRestoreCanonical = document.getElementById('btn-restore-canonical');

    const stepBtns = Array.from(document.querySelectorAll('.step-btn'));
    const stepPanels = {
        style: document.getElementById('step-style'),
        craft: document.getElementById('step-craft'),
        core: document.getElementById('step-core'),
    };

    const inpStyleSearch = document.getElementById('inp-style-search');
    const styleFamilyChips = document.getElementById('style-family-chips');
    const styleGrid = document.getElementById('style-grid');
    const styleCatTitle = document.getElementById('style-cat-title');
    const styleCounter = document.getElementById('style-counter');
    const btnStylePrev = document.getElementById('btn-style-prev');
    const btnStyleNext = document.getElementById('btn-style-next');
    const stylePager = document.getElementById('style-pager');
    const btnPagePrev = document.getElementById('btn-page-prev');
    const btnPageNext = document.getElementById('btn-page-next');
    const lblPageInfo = document.getElementById('lbl-page-info');
    const lblActiveStyle = document.getElementById('lbl-active-style');

    const valWood = document.getElementById('val-wood');
    const valLength = document.getElementById('val-length');
    const valFlex = document.getElementById('val-flex');
    const dotsWood = document.getElementById('dots-wood');
    const dotsLength = document.getElementById('dots-length');
    const dotsFlex = document.getElementById('dots-flex');

    const coreCardsGrid = document.getElementById('core-cards-grid');
    const coreRareRow = document.getElementById('core-rare-row');
    const coreRareChips = document.getElementById('core-rare-chips');
    const coreDescBox = document.getElementById('core-desc-box');

    const summaryTitle = document.getElementById('summary-title');
    const summarySub = document.getElementById('summary-sub');

    const btnCamLeft = document.getElementById('btn-cam-rot-left');
    const btnCamRight = document.getElementById('btn-cam-rot-right');
    const btnCamFraming = document.getElementById('btn-cam-framing');
    const btnWandWave = document.getElementById('btn-wand-wave');

    const cutsceneOverlay = document.getElementById('cutscene-overlay');
    const cutsceneSubtitle = document.getElementById('cutscene-subtitle');
    const subtitleSpeaker = document.getElementById('subtitle-speaker');
    const subtitleText = document.getElementById('subtitle-text');

    if (window.ViccsOrnaments) {
        window.ViccsOrnaments.injectFrameCorners(panelEl);
        if (dividerSlot) dividerSlot.appendChild(window.ViccsOrnaments.createDivider());
    }

    const STEPS = ['style', 'craft', 'core'];
    const PAGE_SIZE = 50;
    const ROMAN_HASTES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    let isOpen = false;
    let activeStep = 'style';
    let framingMode = 'body';
    let payload = null;
    let stylesList = [];
    let styleFamilyFilter = 'Todos';
    let stylePage = 0;
    let lastFilteredEntries = [];
    let selected = {
        styleId: '',
        wood: 'Carvalho Inglês',
        core: 'Pena de Fênix',
        length: '11 polegadas',
        flexibility: 'Firme',
    };

    function send(name, data = {}) {
        try {
            if (typeof callEvent === 'function') {
                callEvent(name, JSON.stringify(data));
            }
        } catch (_) { }
    }

    function classifyStyleEntry(rawStyle, idx = 0) {
        const id = String(rawStyle || '').trim();
        const lower = id.toLowerCase();
        const typeMatch = id.match(/^T(\d+)_M(\d+)_H(\d+)_M(\d+)$/i);
        let family = 'Clássicas';
        if (typeMatch) {
            const typeNum = Number(typeMatch[1]);
            const roman = ROMAN_HASTES[typeNum] || String(typeNum + 1);
            family = `Haste ${roman}`;
        } else if (lower.includes('natural')) {
            family = 'Natural';
        } else if (lower.includes('spiral') || lower.includes('crooked') || lower.includes('soft')) {
            family = 'Espiral';
        } else if (lower.includes('ring')) {
            family = 'Anelada';
        } else if (lower.includes('notch')) {
            family = 'Entalhada';
        } else if (lower.includes('stalk')) {
            family = 'Haste';
        } else if (lower.includes('default') || lower.includes('elder') || lower.includes('wand') || lower.includes('classic')) {
            family = 'Clássicas';
        } else {
            family = 'Especiais';
        }

        const matHexPalette = ['#5e4531', '#826445', '#b8945e', '#322b26', '#7a3b2e', '#a9a295', '#3e4d3a', '#4d3a55'];
        let swatch = '#7a5c42';
        if (typeMatch) {
            const mIdx = (Number(typeMatch[2]) + Number(typeMatch[4])) % matHexPalette.length;
            swatch = matHexPalette[mIdx];
        } else if (lower.includes('grey') || lower.includes('gray') || lower.includes('ash') || lower.includes('silver')) swatch = '#8c9096';
        else if (lower.includes('black') || lower.includes('dark') || lower.includes('ebon')) swatch = '#262930';
        else if (lower.includes('buff') || lower.includes('light') || lower.includes('pale') || lower.includes('cream')) swatch = '#ccb38a';
        else if (lower.includes('honey') || lower.includes('warm') || lower.includes('gold')) swatch = '#b88446';
        else if (lower.includes('red') || lower.includes('crimson') || lower.includes('cherry')) swatch = '#7d332c';

        const seqNum = idx + 1;
        const padNum = String(seqNum).padStart(stylesList.length >= 100 ? 3 : 2, '0');
        return { id, num: seqNum, padNum, family, swatch };
    }

    function applyStylePick(entry) {
        if (!entry?.id) return;
        selected.styleId = entry.id;
        send('wand:previewStyle', { styleId: entry.id });
        renderStyleStep({ preservePage: false });
        updateSummary();
    }

    function renderStyleStep({ preservePage = true } = {}) {
        const entries = stylesList.map((raw, i) => classifyStyleEntry(raw, i));
        const families = ['Todos', ...Array.from(new Set(entries.map((e) => e.family)))];
        if (!families.includes(styleFamilyFilter)) styleFamilyFilter = 'Todos';

        styleFamilyChips.replaceChildren(...families.map((fam) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `chip-btn ${fam === styleFamilyFilter ? 'active' : ''}`.trim();
            b.textContent = fam;
            b.addEventListener('click', () => {
                styleFamilyFilter = fam;
                stylePage = 0;
                renderStyleStep({ preservePage: true });
            });
            return b;
        }));

        const qRaw = String(inpStyleSearch?.value || '').trim().toLowerCase();
        const q = qRaw.startsWith('#') ? qRaw.slice(1).trim() : qRaw;
        const filtered = entries.filter((entry) => {
            if (styleFamilyFilter !== 'Todos' && entry.family !== styleFamilyFilter) return false;
            if (!q) return true;
            return String(entry.num) === q
                || entry.padNum.includes(q)
                || entry.family.toLowerCase().includes(q)
                || entry.id.toLowerCase().includes(q);
        });
        lastFilteredEntries = filtered;

        const selectedGlobal = entries.find((e) => e.id === selected.styleId);
        if (lblActiveStyle) {
            lblActiveStyle.textContent = selectedGlobal
                ? `Modelo #${selectedGlobal.padNum}`
                : (entries.length ? 'Selecione' : 'Padrão');
        }

        const activeFilteredIdx = filtered.findIndex((e) => e.id === selected.styleId);
        if (styleCatTitle) {
            styleCatTitle.textContent = styleFamilyFilter === 'Todos' ? 'Todos os Modelos' : styleFamilyFilter;
        }
        if (styleCounter) {
            const displayIdx = activeFilteredIdx >= 0 ? activeFilteredIdx + 1 : (filtered.length ? 1 : 0);
            const digits = filtered.length >= 100 ? 3 : 2;
            styleCounter.textContent = `${String(displayIdx).padStart(digits, '0')}/${String(filtered.length).padStart(digits, '0')}`;
        }

        if (!filtered.length) {
            if (stylePager) stylePager.classList.add('hidden');
            const empty = document.createElement('div');
            empty.className = 'core-desc-box';
            empty.textContent = entries.length
                ? 'Nenhum modelo corresponde ao filtro digitado.'
                : 'Aguardando modelos nativos da varinha neste cliente; seus atributos abaixo continuam ativos.';
            styleGrid.replaceChildren(empty);
            return;
        }

        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        if (!preservePage && activeFilteredIdx >= 0) {
            stylePage = Math.floor(activeFilteredIdx / PAGE_SIZE);
        }
        stylePage = Math.max(0, Math.min(totalPages - 1, stylePage));
        const pageStart = stylePage * PAGE_SIZE;
        const pageItems = filtered.slice(pageStart, pageStart + PAGE_SIZE);

        if (stylePager) {
            stylePager.classList.toggle('hidden', totalPages <= 1);
            if (lblPageInfo) lblPageInfo.textContent = `Página ${stylePage + 1} / ${totalPages}`;
        }

        const nodes = pageItems.map((entry, idxInPage) => {
            const localNum = pageStart + idxInPage + 1;
            const labelNum = String(localNum).padStart(filtered.length >= 100 ? 3 : 2, '0');
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `tile-btn ${entry.id === selected.styleId ? 'is-active' : ''}`.trim();
            tile.title = `${entry.family} · Modelo #${labelNum}`;

            const dot = document.createElement('span');
            dot.className = 'tile-swatch-dot';
            dot.style.background = entry.swatch;

            const numSpan = document.createElement('span');
            numSpan.textContent = labelNum;

            tile.append(dot, numSpan);
            tile.addEventListener('click', () => applyStylePick(entry));
            return tile;
        });
        styleGrid.replaceChildren(...nodes);
    }

    function renderTrackDots(container, items, currentValue, canonicalValue, onPick) {
        const list = Array.isArray(items) ? items : [];
        const nodes = list.map((item) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.title = item;
            dot.className = `track-dot ${item === currentValue ? 'active' : ''} ${item === canonicalValue ? 'canonical' : ''}`.trim();
            dot.addEventListener('click', () => onPick(item));
            return dot;
        });
        container.replaceChildren(...nodes);
    }

    function renderCraftStep() {
        const cat = payload?.catalog || {};
        const canonical = payload?.canonical || {};
        valWood.textContent = selected.wood;
        valLength.textContent = selected.length;
        valFlex.textContent = selected.flexibility;

        renderTrackDots(dotsWood, cat.woods, selected.wood, canonical.wood, (val) => {
            selected.wood = val;
            renderCraftStep();
            updateSummary();
        });
        renderTrackDots(dotsLength, cat.lengths, selected.length, canonical.length, (val) => {
            selected.length = val;
            renderCraftStep();
            updateSummary();
        });
        renderTrackDots(dotsFlex, cat.flexibilities, selected.flexibility, canonical.flexibility, (val) => {
            selected.flexibility = val;
            renderCraftStep();
            updateSummary();
        });
    }

    function createCoreSvg(accent) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 36 36');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        if (accent === 'dragon') {
            path.setAttribute('d', 'M18 4C12 9 9 15 11 21c2 5 6 8 7 11 1-3 5-6 7-11 2-6-1-12-7-17zm0 8v12m-4-6l4 4 4-4');
        } else if (accent === 'unicorn') {
            path.setAttribute('d', 'M18 3l2.5 10.5L31 18l-10.5 4.5L18 33l-2.5-10.5L5 18l10.5-4.5z');
        } else {
            path.setAttribute('d', 'M18 4c5 4 8 10 6 16-1.5 4-4 7-6 12-2-5-4.5-8-6-12-2-6 1-12 6-16zm0 6c-2 4-2 8 0 13');
        }
        svg.appendChild(path);
        return svg;
    }

    function renderCoreStep() {
        const cores = Array.isArray(payload?.catalog?.cores) ? payload.catalog.cores : [];
        const classic = cores.slice(0, 3);
        const rare = cores.slice(3);

        coreCardsGrid.replaceChildren(...classic.map((core) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `core-card ${selected.core === core.id ? 'is-active' : ''}`.trim();

            const sigil = document.createElement('div');
            sigil.className = 'core-sigil';
            sigil.appendChild(createCoreSvg(core.accent));

            const title = document.createElement('div');
            title.className = 'core-card-title';
            title.textContent = core.label;

            const tag = document.createElement('div');
            tag.className = 'core-card-tag';
            tag.textContent = core.id === payload?.canonical?.core ? '★ Da sua Ficha' : 'Núcleo Clássico';

            card.append(sigil, title, tag);
            card.addEventListener('click', () => {
                selected.core = core.id;
                send('wand:uiTick', {});
                renderCoreStep();
                updateSummary();
            });
            return card;
        }));

        if (rare.length) {
            coreRareRow.classList.remove('hidden');
            coreRareChips.replaceChildren(...rare.map((core) => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = `chip-btn ${selected.core === core.id ? 'active' : ''}`.trim();
                chip.textContent = core.id === payload?.canonical?.core ? `★ ${core.label}` : core.label;
                chip.addEventListener('click', () => {
                    selected.core = core.id;
                    send('wand:uiTick', {});
                    renderCoreStep();
                    updateSummary();
                });
                return chip;
            }));
        } else {
            coreRareRow.classList.add('hidden');
        }

        const activeCore = cores.find((c) => c.id === selected.core) || cores[0];
        coreDescBox.textContent = activeCore?.description || 'Selecione o núcleo que melhor ressoa com o seu bruxo.';
    }

    function updateSummary() {
        summaryTitle.textContent = `Varinha de ${selected.wood}`;
        summarySub.textContent = `${selected.core} · ${selected.length} · ${selected.flexibility}`;
    }

    function switchStep(nextStep) {
        activeStep = STEPS.includes(nextStep) ? nextStep : 'style';
        stepBtns.forEach((btn) => {
            const on = btn.dataset.step === activeStep;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        Object.entries(stepPanels).forEach(([key, el]) => {
            el?.classList?.toggle('hidden', key !== activeStep);
        });
        const idx = STEPS.indexOf(activeStep);
        if (btnNextStep) {
            btnNextStep.textContent = idx < STEPS.length - 1 ? 'Avançar' : 'Voltar ao Início';
        }
    }

    function cycleCatalog(target, dir) {
        const cat = payload?.catalog || {};
        const arr = target === 'wood' ? cat.woods : (target === 'length' ? cat.lengths : cat.flexibilities);
        if (!Array.isArray(arr) || !arr.length) return;
        const field = target === 'flexibility' ? 'flexibility' : target;
        const curIdx = Math.max(0, arr.indexOf(selected[field]));
        const nextIdx = (curIdx + dir + arr.length) % arr.length;
        selected[field] = arr[nextIdx];
        send('wand:uiTick', {});
        renderCraftStep();
        updateSummary();
    }

    function openMinigame(data) {
        payload = data || {};
        stylesList = Array.isArray(data?.styles) ? data.styles : [];
        window.ViccsOrnaments?.applyHouseTheme?.(data?.house || 'gryffindor');
        cutsceneOverlay.classList.add('hidden');
        cutsceneSubtitle.classList.add('hidden');

        const init = data?.initial || {};
        const canonical = data?.canonical || {};
        selected = {
            styleId: String(init.styleId || data?.currentStyle || stylesList[0] || ''),
            wood: String(init.wood || canonical.wood || 'Carvalho Inglês'),
            core: String(init.core || canonical.core || 'Pena de Fênix'),
            length: String(init.length || canonical.length || '11 polegadas'),
            flexibility: String(init.flexibility || canonical.flexibility || 'Firme'),
        };

        canonicalBadge.textContent = `Ficha Canônica: ${canonical.wood || '—'}, ${canonical.core || '—'} (${canonical.length || '—'})`;
        btnCancel.classList.toggle('hidden', !data?.testMode);

        stylePage = 0;
        isOpen = true;
        framingMode = 'body';
        btnCamFraming.classList.remove('active');
        btnCamFraming.textContent = '✦ Foco na Varinha';
        minigameEl.classList.remove('hidden');

        renderStyleStep({ preservePage: false });
        renderCraftStep();
        renderCoreStep();
        updateSummary();
        switchStep('style');
    }

    function closeAll() {
        isOpen = false;
        minigameEl.classList.add('hidden');
        cutsceneOverlay.classList.add('hidden');
        cutsceneSubtitle.classList.add('hidden');
    }

    stepBtns.forEach((btn) => btn.addEventListener('click', () => switchStep(btn.dataset.step)));
    document.querySelectorAll('.arrow-btn').forEach((btn) => {
        btn.addEventListener('click', () => cycleCatalog(btn.dataset.target, Number(btn.dataset.dir) || 1));
    });
    inpStyleSearch?.addEventListener('input', () => {
        stylePage = 0;
        renderStyleStep({ preservePage: true });
    });

    btnStylePrev?.addEventListener('click', () => {
        if (!lastFilteredEntries.length) return;
        const curIdx = lastFilteredEntries.findIndex((e) => e.id === selected.styleId);
        const nextIdx = curIdx <= 0 ? lastFilteredEntries.length - 1 : curIdx - 1;
        applyStylePick(lastFilteredEntries[nextIdx]);
    });

    btnStyleNext?.addEventListener('click', () => {
        if (!lastFilteredEntries.length) return;
        const curIdx = lastFilteredEntries.findIndex((e) => e.id === selected.styleId);
        const nextIdx = curIdx >= lastFilteredEntries.length - 1 ? 0 : curIdx + 1;
        applyStylePick(lastFilteredEntries[nextIdx]);
    });

    btnPagePrev?.addEventListener('click', () => {
        stylePage = Math.max(0, stylePage - 1);
        renderStyleStep({ preservePage: true });
    });

    btnPageNext?.addEventListener('click', () => {
        const totalPages = Math.max(1, Math.ceil(lastFilteredEntries.length / PAGE_SIZE));
        stylePage = Math.min(totalPages - 1, stylePage + 1);
        renderStyleStep({ preservePage: true });
    });

    btnRestoreCanonical?.addEventListener('click', () => {
        const canonical = payload?.canonical || {};
        selected.wood = canonical.wood || selected.wood;
        selected.core = canonical.core || selected.core;
        selected.length = canonical.length || selected.length;
        selected.flexibility = canonical.flexibility || selected.flexibility;
        renderCraftStep();
        renderCoreStep();
        updateSummary();
    });

    btnNextStep?.addEventListener('click', () => {
        const idx = STEPS.indexOf(activeStep);
        switchStep(STEPS[(idx + 1) % STEPS.length]);
    });

    btnConfirm?.addEventListener('click', () => {
        minigameEl.classList.add('hidden');
        isOpen = false;
        send('wand:confirm', { ...selected });
    });

    btnCancel?.addEventListener('click', () => {
        closeAll();
        send('wand:cancel', {});
    });

    btnCamLeft?.addEventListener('click', () => send('wand:cameraRotate', { deltaYaw: -25 }));
    btnCamRight?.addEventListener('click', () => send('wand:cameraRotate', { deltaYaw: 25 }));
    btnWandWave?.addEventListener('click', () => send('wand:flourishPreview', {}));
    btnCamFraming?.addEventListener('click', () => {
        framingMode = framingMode === 'body' ? 'hand' : 'body';
        btnCamFraming.classList.toggle('active', framingMode === 'hand');
        btnCamFraming.textContent = framingMode === 'hand' ? '✦ Corpo Inteiro' : '✦ Foco na Varinha';
        send('wand:cameraFraming', { framing: framingMode });
    });

    window.addEventListener('viccs:quests:wandMinigame:render', (ev) => openMinigame(ev.detail));
    window.addEventListener('viccs:quests:wandMinigame:styles', (ev) => {
        const d = ev.detail || {};
        if (Array.isArray(d.styles)) stylesList = d.styles;
        if (!selected.styleId && d.currentStyle) selected.styleId = String(d.currentStyle);
        if (isOpen) renderStyleStep({ preservePage: false });
    });
    window.addEventListener('viccs:quests:wandCutscene:subtitle', (ev) => {
        const d = ev.detail || {};
        minigameEl.classList.add('hidden');
        isOpen = false;
        if (!d.visible) {
            cutsceneOverlay.classList.add('hidden');
            cutsceneSubtitle.classList.add('hidden');
            return;
        }
        cutsceneOverlay.classList.remove('hidden');
        if (d.text) {
            subtitleSpeaker.textContent = d.speaker ? `${d.speaker}:` : '';
            subtitleText.textContent = String(d.text);
            cutsceneSubtitle.classList.remove('hidden');
        } else {
            cutsceneSubtitle.classList.add('hidden');
        }
    });
    window.addEventListener('viccs:quests:wandMinigame:close', () => closeAll());

    window.addEventListener('keydown', (ev) => {
        if (!isOpen) return;
        const tag = String(ev.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        const k = String(ev.key || '').toLowerCase();
        if (k === 'a') {
            ev.preventDefault();
            send('wand:cameraRotate', { deltaYaw: -20 });
        } else if (k === 'd') {
            ev.preventDefault();
            send('wand:cameraRotate', { deltaYaw: 20 });
        } else if (k === 'escape' && payload?.testMode) {
            ev.preventDefault();
            closeAll();
            send('wand:cancel', {});
        }
    });

    send('ready');
})();

