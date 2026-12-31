// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Interface Premium de Estação de Ofício
// Eventos: CustomEvent('lifeskill:station', { detail })
// API: window.ViccsStationUI = { render, show, hide, setProgress, showResult }
// Arquivo: viccs-lifeskills/ui/station/app.js
// ═══════════════════════════════════════════════════════════════

(function (root) {
    'use strict';

    const HL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

    const SKILL_LABELS_PT = Object.freeze({
        herbology: 'Herbologia',
        potions: 'Poções',
        mining: 'Mineração',
        blacksmithing: 'Forja',
        woodcutting: 'Corte de Madeira',
        lenha: 'Corte de Madeira',
        carpentry: 'Marcenaria',
    });

    function localizeSkillLabel(raw) {
        const clean = String(raw || '').trim();
        if (!clean) return 'Ofício';
        return SKILL_LABELS_PT[clean.toLowerCase()] || clean;
    }

    const $ = (id) => document.getElementById(id);

    const state = {
        open: false,
        station: null,
        recipes: [],
        selectedRecipeId: null,
        search: '',
        filter: 'all',
        quantity: 1,
        crafting: false,
        progressPct: 0,
        progressTimer: null,
        onCraft: null,
    };

    // Caches DOM para reconciliação in-place (zero rebuild de <img> fw://)
    const recipeCardMap = new Map();
    const detailIngMap = new Map();
    let recipeEmptyEl = null;
    let detailIngEmptyEl = null;
    let qualityRefs = null;
    let resultRefs = null;
    let enterTimer = null;
    let enterExpected = 0;
    let enterDone = 0;

    function resolveIcon(input, fallback = 'UI_T_Sanc_MaterialRefiner.png') {
        const raw = String(input || '').trim();
        if (!raw) return `${HL_ICON_BASE}${fallback}`;
        if (/^(?:fw|https?):\/\//i.test(raw) || raw.startsWith('data:')) {
            return raw;
        }
        return `${HL_ICON_BASE}${raw}`;
    }

    function setImgSrc(img, src, fallback = `${HL_ICON_BASE}UI_T_Category_Resources.png`) {
        if (!img) return;
        const nextSrc = String(src || '').trim() || fallback;
        const currentRaw = img.dataset.rawSrc ?? img.getAttribute('src') ?? '';
        if (currentRaw === nextSrc) return;
        img.dataset.rawSrc = nextSrc;
        delete img.dataset.failedSrc;
        img.src = nextSrc;
    }

    function bindImgErrorFallback(img, fallback = `${HL_ICON_BASE}UI_T_Category_Resources.png`) {
        if (!img || img.dataset.errBound === '1') return;
        img.dataset.errBound = '1';
        img.addEventListener('error', () => {
            const failed = img.dataset.rawSrc || img.getAttribute('src') || '';
            if (img.dataset.failedSrc === failed || failed === fallback) return;
            img.dataset.failedSrc = failed;
            console.warn('[lifeskill-station] ícone falhou:', failed);
            img.src = fallback;
        });
    }

    function createImg(src, className = '', alt = '') {
        const img = document.createElement('img');
        if (className) img.className = className;
        img.alt = alt;
        bindImgErrorFallback(img);
        setImgSrc(img, src);
        return img;
    }

    function setTextIfChanged(node, text) {
        if (!node) return;
        const next = String(text ?? '');
        if (node.textContent !== next) node.textContent = next;
    }

    function clearEntering() {
        if (enterTimer) {
            clearTimeout(enterTimer);
            enterTimer = null;
        }
        enterExpected = 0;
        enterDone = 0;
        const listEl = $('st-recipe-list');
        if (listEl) listEl.classList.remove('is-entering');
    }

    function triggerListEntering() {
        // Render estável e imediato (sem wipe de opacity: 0 ao trocar receita/reabrir)
        clearEntering();
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function emitGame(eventName, payload = {}) {
        const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
        try {
            if (typeof root.callEvent === 'function') {
                root.callEvent(eventName, serialized);
                return;
            }
            if (root.hmp && typeof root.hmp.emit === 'function') {
                root.hmp.emit(eventName, serialized);
            }
        } catch (_) {}
    }

    function getRecipeIngredients(recipe) {
        if (Array.isArray(recipe?.ingredients)) return recipe.ingredients;
        if (Array.isArray(recipe?.inputs)) return recipe.inputs;
        return [];
    }

    function getMaxCraftable(recipe) {
        const ings = getRecipeIngredients(recipe);
        if (!ings.length) return 10;
        let maxQty = 99;
        for (const ing of ings) {
            const need = Math.max(1, Number(ing.required ?? ing.qty ?? ing.amount ?? ing.count ?? 1) || 1);
            const have = Math.max(0, Number(ing.owned ?? ing.have ?? 0) || 0);
            maxQty = Math.min(maxQty, Math.floor(have / need));
        }
        return Math.max(0, maxQty);
    }

    function isRecipeTierHigh(recipe) {
        const t = Number(recipe?.tier ?? 1) || 1;
        return t >= 3 || /T3|T4|T5/.test(String(recipe?.tierLabel || ''));
    }

    function canCraftRecipe(recipe, qty = 1) {
        if (!recipe) return { ok: false, reason: 'Selecione uma receita' };
        const st = state.station || {};
        const skillLevel = Number(st.playerLevel ?? recipe.playerLevel ?? 99) || 99;
        const minLevel = Number(recipe.minLevel ?? 1) || 1;
        if (skillLevel < minLevel) {
            return { ok: false, reason: `Requer Nv ${minLevel}` };
        }
        if ((recipe.requiresSpecialization || Number(recipe.tier) >= 4) && recipe.hasSpecialization === false) {
            return { ok: false, reason: 'Requer Especialização T4+' };
        }
        const tool = recipe.tool || st.tool || null;
        if (tool && Number(tool.maxDurability) > 0 && Number(tool.durability) <= 0) {
            return { ok: false, reason: 'Ferramenta quebrada' };
        }
        const maxQty = getMaxCraftable(recipe);
        if (maxQty < qty) {
            return { ok: false, reason: 'Ingredientes insuficientes' };
        }
        const fee = Number(recipe.feeGalleons ?? st.feeGalleons ?? 0) || 0;
        if (fee > 0 && Number.isFinite(Number(st.playerGalleons)) && Number(st.playerGalleons) < fee * qty) {
            return { ok: false, reason: 'Galeões insuficientes' };
        }
        return { ok: true, reason: '' };
    }

    function normalizeQualityChances(recipe) {
        const q = recipe?.qualityChances || recipe?.chances || {};
        const common = Math.max(0, Number(q.common ?? q.comum ?? 55) || 0);
        const fine = Math.max(0, Number(q.fine ?? q.fina ?? 28) || 0);
        const superior = Math.max(0, Number(q.superior ?? 13) || 0);
        const masterwork = Math.max(0, Number(q.masterwork ?? q.obraPrima ?? 4) || 0);
        const sum = Math.max(1, common + fine + superior + masterwork);
        return [
            { key: 'common', label: 'Comum', pct: Math.round((common / sum) * 100) },
            { key: 'fine', label: 'Fina', pct: Math.round((fine / sum) * 100) },
            { key: 'superior', label: 'Superior', pct: Math.round((superior / sum) * 100) },
            { key: 'masterwork', label: 'Obra-Prima', pct: Math.max(0, 100 - Math.round((common / sum) * 100) - Math.round((fine / sum) * 100) - Math.round((superior / sum) * 100)) },
        ];
    }

    function getFilteredRecipes() {
        const q = String(state.search || '').trim().toLowerCase();
        return state.recipes.filter((r) => {
            if (state.filter === 'ready' && !canCraftRecipe(r, 1).ok) return false;
            if (state.filter === 't12' && isRecipeTierHigh(r)) return false;
            if (state.filter === 't35' && !isRecipeTierHigh(r)) return false;
            if (q) {
                const ingText = getRecipeIngredients(r).map((i) => i.name || i.label || i.itemId || '').join(' ');
                const hay = `${r.name || r.label || ''} ${r.description || ''} ${ingText}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }

    function renderHeader() {
        const st = state.station || {};
        const iconEl = $('st-station-icon');
        if (iconEl) {
            bindImgErrorFallback(iconEl);
            setImgSrc(iconEl, resolveIcon(st.icon, 'UI_T_PotionStationClassroom.png'));
        }

        const eyebrow = $('st-station-eyebrow');
        if (eyebrow) {
            const skillName = localizeSkillLabel(st.skillLabel || st.skillName || st.skillId || 'Ofício').toUpperCase();
            const loc = String(st.locationLabel || st.region || 'ESTAÇÃO DE TRABALHO').toUpperCase();
            setTextIfChanged(eyebrow, `${skillName} • ${loc}`);
        }

        const title = $('st-title');
        if (title) setTextIfChanged(title, String(st.name || st.label || 'Bancada de Ofício'));

        const tierBadge = $('st-tier-badge');
        if (tierBadge) {
            const maxTier = Number(st.maxTier ?? st.tierMax ?? st.tier ?? 1) || 1;
            const tierLabel = String(st.tierLabel || (maxTier >= 3 ? 'T3–T5' : 'T1–T2'));
            const isHigh = /T3|T4|T5/.test(tierLabel) || maxTier >= 3;
            setTextIfChanged(tierBadge, tierLabel);
            tierBadge.classList.toggle('is-high', isHigh);
            tierBadge.classList.toggle('is-low', !isHigh);
        }

        const feeBadge = $('st-fee-badge');
        const feeText = $('st-fee-text');
        const fee = Math.max(0, Number(st.feeGalleons ?? st.fee ?? 0) || 0);
        const isFree = fee <= 0;
        if (feeBadge) {
            feeBadge.classList.toggle('is-free', isFree);
            feeBadge.classList.toggle('is-paid', !isFree);
        }
        if (feeText) {
            const locPrefix = String(st.feeLocation || st.region || st.hub || st.area || (isFree ? 'Hogwarts' : 'Hogsmeade'));
            setTextIfChanged(
                feeText,
                isFree
                    ? `${locPrefix} · Livre (0 G)`
                    : `${locPrefix} · ${fee} Galeões`,
            );
        }
    }

    function updateRecipeSelection() {
        const selectedKey = state.selectedRecipeId === null || state.selectedRecipeId === undefined
            ? null
            : String(state.selectedRecipeId);
        for (const [key, entry] of recipeCardMap.entries()) {
            entry.card.classList.toggle('is-selected', selectedKey !== null && key === selectedKey);
        }
    }

    function createRecipeCardEntry(recipeKey) {
        const card = el('button', 'st-recipe-card');
        card.type = 'button';
        card.dataset.recipeId = recipeKey;

        const top = el('div', 'st-recipe-top');
        const iconEl = createImg(`${HL_ICON_BASE}UI_T_EssenceOfDittany.png`, 'st-recipe-icon', '');
        const copy = el('div', 'st-recipe-copy');
        const nameEl = el('div', 'st-recipe-name', '');
        const tags = el('div', 'st-recipe-tags');
        const lvlBadge = el('span', 'st-mini-badge', 'Nv 1');
        const specBadge = el('span', 'st-mini-badge is-spec hidden', 'Especialização T4+');
        tags.append(lvlBadge, specBadge);
        copy.append(nameEl, tags);
        top.append(iconEl, copy);

        const ingWrap = el('div', 'st-recipe-ings hidden');
        card.append(top, ingWrap);

        card.addEventListener('click', () => {
            if (state.crafting) return;
            const clickedKey = String(card.dataset.recipeId || '');
            const found = state.recipes.find((r) => String(r.id) === clickedKey);
            if (!found) return;
            if (String(state.selectedRecipeId) === clickedKey) return;
            state.selectedRecipeId = found.id;
            state.quantity = 1;
            hideResult();
            updateRecipeSelection();
            renderDetail();
        });

        return { card, iconEl, nameEl, lvlBadge, specBadge, ingWrap, ingMap: new Map() };
    }

    function reconcileRecipeIngChips(entry, ings) {
        const ingWrap = entry.ingWrap;
        if (!ings.length) {
            ingWrap.classList.add('hidden');
            for (const [k, chipEntry] of entry.ingMap.entries()) {
                chipEntry.chip.remove();
                entry.ingMap.delete(k);
            }
            return;
        }
        ingWrap.classList.remove('hidden');

        const seenCounts = new Map();
        const activeKeys = new Set();
        const orderedNodes = [];

        for (let i = 0; i < ings.length; i++) {
            const ing = ings[i];
            const baseKey = String(ing.itemId ?? ing.id ?? ing.name ?? ing.label ?? `ing-${i}`);
            const occ = seenCounts.get(baseKey) || 0;
            seenCounts.set(baseKey, occ + 1);
            const chipKey = `${baseKey}#${occ}`;
            activeKeys.add(chipKey);

            const need = Math.max(1, Number(ing.required ?? ing.qty ?? ing.amount ?? ing.count ?? 1) || 1);
            const have = Math.max(0, Number(ing.owned ?? ing.have ?? 0) || 0);
            const nextTitle = String(ing.name || ing.label || ing.itemId || ing.id || '');
            const nextSrc = resolveIcon(ing.icon, 'UI_T_Category_Forage.png');
            const nextCount = `${have}/${need}`;

            let chipEntry = entry.ingMap.get(chipKey);
            if (!chipEntry) {
                const chip = el('span', 'st-ing-chip');
                const img = createImg(nextSrc);
                const countEl = el('span', '', nextCount);
                chip.append(img, countEl);
                chipEntry = { chip, img, countEl };
                entry.ingMap.set(chipKey, chipEntry);
            } else {
                setImgSrc(chipEntry.img, nextSrc);
                setTextIfChanged(chipEntry.countEl, nextCount);
            }

            if (chipEntry.chip.title !== nextTitle) chipEntry.chip.title = nextTitle;
            chipEntry.chip.classList.toggle('is-missing', have < need);
            orderedNodes.push(chipEntry.chip);
        }

        for (const [k, chipEntry] of entry.ingMap.entries()) {
            if (!activeKeys.has(k)) {
                chipEntry.chip.remove();
                entry.ingMap.delete(k);
            }
        }

        let cursor = ingWrap.firstElementChild;
        for (const node of orderedNodes) {
            if (node === cursor) {
                cursor = cursor.nextElementSibling;
            } else {
                ingWrap.insertBefore(node, cursor);
            }
        }
    }

    function updateRecipeCardEntry(entry, recipe, idx) {
        const recipeKey = String(recipe.id);
        entry.card.dataset.recipeId = recipeKey;
        entry.card.style.setProperty('--st-idx', String(Math.min(idx, 12)));
        entry.card.classList.toggle('is-selected', recipeKey === String(state.selectedRecipeId));

        const nextName = String(recipe.name || recipe.label || recipe.id || '');
        const nextIcon = resolveIcon(recipe.icon, 'UI_T_EssenceOfDittany.png');
        setImgSrc(entry.iconEl, nextIcon);
        if (entry.iconEl.alt !== nextName) entry.iconEl.alt = nextName;
        setTextIfChanged(entry.nameEl, nextName);

        const minLvl = Math.max(1, Number(recipe.minLevel ?? 1) || 1);
        const lvlLocked = Number(state.station?.playerLevel ?? recipe.playerLevel ?? 99) < minLvl;
        setTextIfChanged(entry.lvlBadge, `Nv ${minLvl}`);
        entry.lvlBadge.classList.toggle('is-locked', lvlLocked);
        entry.specBadge.classList.toggle('hidden', !(recipe.requiresSpecialization || Number(recipe.tier) >= 4));

        reconcileRecipeIngChips(entry, getRecipeIngredients(recipe));
    }

    function renderRecipesList() {
        const listEl = $('st-recipe-list');
        if (!listEl) return 0;

        const filtered = getFilteredRecipes();
        if (!filtered.length) {
            for (const [k, entry] of recipeCardMap.entries()) {
                entry.card.remove();
                recipeCardMap.delete(k);
            }
            if (!recipeEmptyEl) {
                recipeEmptyEl = el('div', 'st-empty-list', 'Nenhuma receita encontrada com o filtro atual.');
            }
            if (recipeEmptyEl.parentNode !== listEl) {
                listEl.appendChild(recipeEmptyEl);
            }
            return 0;
        }

        if (recipeEmptyEl && recipeEmptyEl.parentNode === listEl) {
            recipeEmptyEl.remove();
        }

        const activeKeys = new Set();
        const orderedNodes = [];

        filtered.forEach((recipe, idx) => {
            const recipeKey = String(recipe.id);
            activeKeys.add(recipeKey);
            let entry = recipeCardMap.get(recipeKey);
            if (!entry) {
                entry = createRecipeCardEntry(recipeKey);
                recipeCardMap.set(recipeKey, entry);
            }
            updateRecipeCardEntry(entry, recipe, idx);
            orderedNodes.push(entry.card);
        });

        for (const [k, entry] of recipeCardMap.entries()) {
            if (!activeKeys.has(k)) {
                entry.card.remove();
                recipeCardMap.delete(k);
            }
        }

        let cursor = listEl.firstElementChild;
        for (const node of orderedNodes) {
            if (node === cursor) {
                cursor = cursor.nextElementSibling;
            } else {
                listEl.insertBefore(node, cursor);
            }
        }
        return filtered.length;
    }

    function ensureQualityRefs() {
        const qBar = $('st-quality-bar');
        const qGrid = $('st-quality-grid');
        if (!qBar || !qGrid) return null;

        if (qualityRefs && qualityRefs.segs.length === 4 && qualityRefs.tiles.length === 4
            && qualityRefs.segs[0].parentNode === qBar && qualityRefs.tiles[0].tile.parentNode === qGrid) {
            return qualityRefs;
        }

        const segs = [];
        const tiles = [];
        const keys = ['common', 'fine', 'superior', 'masterwork'];
        while (qBar.firstChild) qBar.removeChild(qBar.firstChild);
        while (qGrid.firstChild) qGrid.removeChild(qGrid.firstChild);

        for (let i = 0; i < 4; i++) {
            const seg = el('div', `st-q-seg is-${keys[i]}`);
            seg.style.width = '0%';
            qBar.appendChild(seg);
            segs.push(seg);

            const tile = el('div', `st-q-tile is-${keys[i]}`);
            const labelEl = el('span', 'st-q-label', '');
            const pctEl = el('strong', 'st-q-pct', '0%');
            tile.append(labelEl, pctEl);
            qGrid.appendChild(tile);
            tiles.push({ tile, labelEl, pctEl });
        }

        qualityRefs = { segs, tiles };
        return qualityRefs;
    }

    function reconcileDetailIngredients(ings) {
        const ingGrid = $('st-ing-grid');
        if (!ingGrid) return;

        if (!ings.length) {
            for (const [k, entry] of detailIngMap.entries()) {
                entry.row.remove();
                detailIngMap.delete(k);
            }
            if (!detailIngEmptyEl) {
                detailIngEmptyEl = el('div', 'st-empty-list', 'Nenhum ingrediente adicional exigido.');
            }
            if (detailIngEmptyEl.parentNode !== ingGrid) {
                ingGrid.appendChild(detailIngEmptyEl);
            }
            return;
        }

        if (detailIngEmptyEl && detailIngEmptyEl.parentNode === ingGrid) {
            detailIngEmptyEl.remove();
        }

        const seenCounts = new Map();
        const activeKeys = new Set();
        const orderedNodes = [];

        for (let i = 0; i < ings.length; i++) {
            const ing = ings[i];
            const baseKey = String(ing.itemId ?? ing.id ?? ing.name ?? ing.label ?? `ing-${i}`);
            const occ = seenCounts.get(baseKey) || 0;
            seenCounts.set(baseKey, occ + 1);
            const rowKey = `${baseKey}#${occ}`;
            activeKeys.add(rowKey);

            const need = Math.max(1, Number(ing.required ?? ing.qty ?? ing.amount ?? ing.count ?? 1) || 1) * state.quantity;
            const have = Math.max(0, Number(ing.owned ?? ing.have ?? 0) || 0);
            const nextSrc = resolveIcon(ing.icon, 'UI_T_Category_Forage.png');
            const nextName = String(ing.name || ing.label || ing.itemId || ing.id || 'Insumo');
            const nextCount = `${have} / ${need}`;

            let entry = detailIngMap.get(rowKey);
            if (!entry) {
                const row = el('div', 'st-ing-row');
                const img = createImg(nextSrc);
                const nameEl = el('span', 'st-ing-name', nextName);
                const countEl = el('strong', 'st-ing-count', nextCount);
                row.append(img, nameEl, countEl);
                entry = { row, img, nameEl, countEl };
                detailIngMap.set(rowKey, entry);
            } else {
                setImgSrc(entry.img, nextSrc);
                setTextIfChanged(entry.nameEl, nextName);
                setTextIfChanged(entry.countEl, nextCount);
            }

            entry.row.classList.toggle('is-missing', have < need);
            orderedNodes.push(entry.row);
        }

        for (const [k, entry] of detailIngMap.entries()) {
            if (!activeKeys.has(k)) {
                entry.row.remove();
                detailIngMap.delete(k);
            }
        }

        let cursor = ingGrid.firstElementChild;
        for (const node of orderedNodes) {
            if (node === cursor) {
                cursor = cursor.nextElementSibling;
            } else {
                ingGrid.insertBefore(node, cursor);
            }
        }
    }

    function renderDetail() {
        const emptyEl = $('st-detail-empty');
        const contentEl = $('st-detail-content');
        const recipe = state.recipes.find((r) => String(r.id) === String(state.selectedRecipeId)) || null;
        if (!recipe) {
            emptyEl?.classList.remove('hidden');
            contentEl?.classList.add('hidden');
            return;
        }
        emptyEl?.classList.add('hidden');
        contentEl?.classList.remove('hidden');

        const detIcon = $('st-det-icon');
        if (detIcon) {
            bindImgErrorFallback(detIcon);
            setImgSrc(detIcon, resolveIcon(recipe.icon, 'UI_T_EssenceOfDittany.png'));
        }
        setTextIfChanged($('st-det-name'), String(recipe.name || recipe.label || recipe.id));
        setTextIfChanged($('st-det-desc'), String(recipe.description || 'Produção artesanal registrada nos pergaminhos de Hogwarts.'));
        setTextIfChanged($('st-det-tier'), String(recipe.tierLabel || `T${recipe.tier || 1}`));
        setTextIfChanged($('st-det-level'), `Nível mín. ${recipe.minLevel || 1}`);
        const detSpec = $('st-det-spec');
        if (detSpec) detSpec.classList.toggle('hidden', !(recipe.requiresSpecialization || Number(recipe.tier) >= 4));
        setTextIfChanged($('st-det-xp'), `+${(Number(recipe.xp || 0) || 0) * state.quantity}`);

        const fee = Math.max(0, Number(recipe.feeGalleons ?? state.station?.feeGalleons ?? 0) || 0);
        setTextIfChanged(
            $('st-det-fee-inline'),
            fee > 0 ? `Taxa: ${fee * state.quantity} Galeões` : 'Taxa: Livre (0 G)',
        );

        // Qualidade (4 segmentos/tiles fixos reaproveitados para preservar transition: width 320ms)
        const chances = normalizeQualityChances(recipe);
        const qRefs = ensureQualityRefs();
        if (qRefs) {
            for (let i = 0; i < 4; i++) {
                const c = chances[i] || { key: 'common', label: '—', pct: 0 };
                const seg = qRefs.segs[i];
                const nextSegClass = `st-q-seg is-${c.key}`;
                if (seg.className !== nextSegClass) seg.className = nextSegClass;
                const nextWidth = `${c.pct}%`;
                if (seg.style.width !== nextWidth) seg.style.width = nextWidth;

                const tileRef = qRefs.tiles[i];
                const nextTileClass = `st-q-tile is-${c.key}`;
                if (tileRef.tile.className !== nextTileClass) tileRef.tile.className = nextTileClass;
                setTextIfChanged(tileRef.labelEl, c.label);
                setTextIfChanged(tileRef.pctEl, `${c.pct}%`);
            }
        }

        // Ingredientes (reconciliação in-place por itemId)
        const maxCraft = getMaxCraftable(recipe);
        setTextIfChanged(
            $('st-det-craftable'),
            maxCraft > 0 ? `Máximo possível: ${maxCraft}×` : 'Faltam insumos',
        );
        reconcileDetailIngredients(getRecipeIngredients(recipe));

        // Ferramenta equipada + durabilidade
        const tool = recipe.tool || state.station?.tool || {
            name: 'Ferramenta de Bancada',
            icon: 'UI_T_Category_Inventory.png',
            durability: 100,
            maxDurability: 100,
        };
        const dur = Math.max(0, Number(tool.durability ?? 100) || 0);
        const maxDur = Math.max(1, Number(tool.maxDurability ?? 100) || 100);
        const durPct = Math.max(0, Math.min(100, (dur / maxDur) * 100));
        const toolIcon = $('st-tool-icon');
        if (toolIcon) {
            bindImgErrorFallback(toolIcon);
            setImgSrc(toolIcon, resolveIcon(tool.icon, 'UI_T_Category_Inventory.png'));
        }
        setTextIfChanged($('st-tool-name'), String(tool.name || tool.label || 'Ferramenta Equipada'));
        setTextIfChanged($('st-tool-dur-text'), `${dur} / ${maxDur}`);
        const toolBar = $('st-tool-dur-bar');
        if (toolBar) {
            toolBar.style.transform = `scaleX(${(durPct / 100).toFixed(4)})`;
            toolBar.classList.toggle('is-warn', durPct <= 50 && durPct > 20);
            toolBar.classList.toggle('is-danger', durPct <= 20);
        }

        // Quantidade & botão principal
        setTextIfChanged($('st-qty-val'), String(state.quantity));
        const decBtn = $('st-qty-dec');
        const incBtn = $('st-qty-inc');
        if (decBtn) decBtn.disabled = state.crafting || state.quantity <= 1;
        if (incBtn) incBtn.disabled = state.crafting || state.quantity >= Math.max(1, maxCraft);

        const check = canCraftRecipe(recipe, state.quantity);
        const craftBtn = $('st-craft-btn');
        const actionWord = String(
            recipe.actionLabel
            || (String(recipe.mode || state.station?.mode || '').toLowerCase() === 'refine' ? 'Refinar' : 'Fabricar'),
        );
        setTextIfChanged(
            $('st-craft-btn-label'),
            state.crafting
                ? 'Produzindo...'
                : (check.ok ? actionWord : check.reason),
        );
        if (craftBtn) craftBtn.disabled = state.crafting || !check.ok;
    }

    function setProgress(pct, label = '') {
        const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
        state.progressPct = clamped;
        const bar = $('st-progress-bar');
        const pctEl = $('st-progress-pct');
        const lblEl = $('st-progress-label');
        if (bar) {
            bar.style.transform = `scaleX(${(clamped / 100).toFixed(4)})`;
            bar.classList.toggle('is-running', state.crafting || (clamped > 0 && clamped < 100));
        }
        if (pctEl) pctEl.textContent = `${Math.round(clamped)}%`;
        if (lblEl && label) lblEl.textContent = label;
    }

    function ensureResultRefs() {
        const banner = $('st-result-banner');
        if (!banner) return null;
        if (resultRefs && resultRefs.banner === banner) return resultRefs;
        banner.classList.remove('hidden');
        while (banner.firstChild) banner.removeChild(banner.firstChild);
        const img = createImg(`${HL_ICON_BASE}UI_T_EssenceOfDittany.png`, 'hidden', '');
        const msgEl = el('span', '', '');
        banner.append(img, msgEl);
        resultRefs = { banner, img, msgEl };
        return resultRefs;
    }

    function hideResult() {
        const refs = ensureResultRefs();
        if (!refs) return;
        refs.banner.classList.remove('is-visible');
    }

    function showResult(result = {}) {
        const refs = ensureResultRefs();
        if (!refs) return;
        const ok = result.ok !== false;
        const qualityKey = String(result.qualityKey || result.quality || 'common').toLowerCase();
        let nextClass = 'st-result-banner is-visible';
        if (!ok) {
            nextClass += ' is-error';
        } else if (/master|obra/.test(qualityKey)) {
            nextClass += ' is-masterwork';
        } else if (/superior/.test(qualityKey)) {
            nextClass += ' is-superior';
        }
        refs.banner.className = nextClass;

        if (result.icon) {
            refs.img.classList.remove('hidden');
            setImgSrc(refs.img, resolveIcon(result.icon));
        } else {
            refs.img.classList.add('hidden');
        }
        const msg = ok
            ? String(result.message || `Concluído: ${result.itemName || 'Item'} (${result.qualityLabel || 'Comum'}) • +${result.xpGained || 0} XP`)
            : String(result.message || 'Não foi possível concluir a produção.');
        setTextIfChanged(refs.msgEl, msg);
    }

    function startCraft() {
        if (state.crafting) return;
        const recipe = state.recipes.find((r) => String(r.id) === String(state.selectedRecipeId));
        const check = canCraftRecipe(recipe, state.quantity);
        if (!recipe || !check.ok) return;

        state.crafting = true;
        hideResult();
        renderDetail();
        setProgress(0, `Processando ${recipe.name || recipe.id}...`);

        const payload = {
            stationId: state.station?.id || null,
            recipeId: recipe.id,
            quantity: state.quantity,
        };
        if (typeof state.onCraft === 'function') {
            state.onCraft(payload);
        }
        emitGame('lifeskill:station:craft', payload);

        // Animação local de progresso até retorno do servidor (fallback suave se servidor não enviar ticks)
        const durationMs = Math.max(800, Number(recipe.durationMs || 1800) || 1800);
        const startedAt = Date.now();
        if (state.progressTimer) clearInterval(state.progressTimer);
        state.progressTimer = setInterval(() => {
            const elapsed = Date.now() - startedAt;
            const pct = Math.min(96, (elapsed / durationMs) * 100);
            setProgress(pct, `Processando ${recipe.name || recipe.id}...`);
            if (elapsed >= durationMs) {
                clearInterval(state.progressTimer);
                state.progressTimer = null;
                if (state.crafting && !state.station?.awaitServerResult) {
                    finishLocalDemo(recipe);
                }
            }
        }, 50);
    }

    function finishLocalDemo(recipe) {
        state.crafting = false;
        setProgress(100, 'Produção finalizada');
        showResult({
            ok: true,
            icon: recipe.icon,
            itemName: recipe.name,
            qualityKey: 'fine',
            qualityLabel: 'Fina',
            xpGained: (Number(recipe.xp || 0) || 0) * state.quantity,
            message: `Solicitação concluída: ${state.quantity}× ${recipe.name} • +${(Number(recipe.xp || 0) || 0) * state.quantity} XP`,
        });
        renderDetail();
    }

    function render(data = {}) {
        const safe = (data && typeof data === 'object') ? data : {};
        const incomingStation = safe.station || safe;
        const incomingId = incomingStation?.id ?? null;
        const prevId = state.station?.id ?? null;
        const isRefresh = Boolean(state.open && incomingId !== null && prevId !== null && String(incomingId) === String(prevId));

        state.station = incomingStation;
        state.recipes = Array.isArray(safe.recipes) ? safe.recipes : [];
        if (safe.house && document.documentElement?.setAttribute) {
            document.documentElement.setAttribute('data-house-theme', String(safe.house).toLowerCase());
        }

        const hasSelected = state.recipes.some((r) => String(r.id) === String(state.selectedRecipeId));
        if (!isRefresh) {
            state.quantity = 1;
            if (state.recipes.length > 0 && !hasSelected) {
                state.selectedRecipeId = state.recipes[0].id;
            }
            hideResult();
        } else if (state.recipes.length > 0 && !hasSelected) {
            state.selectedRecipeId = state.recipes[0].id;
        }

        state.open = true;
        document.body.classList.remove('st-hidden');
        renderHeader();
        const visibleCount = renderRecipesList();
        renderDetail();
        if (!isRefresh) {
            triggerListEntering(visibleCount);
            setProgress(0, 'Pronto para iniciar');
        } else if (state.crafting) {
            setProgress(state.progressPct, 'Produzindo...');
        }
    }

    function hide() {
        state.open = false;
        state.crafting = false;
        clearEntering();
        if (state.progressTimer) {
            clearInterval(state.progressTimer);
            state.progressTimer = null;
        }
        document.body.classList.add('st-hidden');
        emitGame('lifeskill:station:close', { stationId: state.station?.id || null });
    }

    function bindEvents() {
        ensureResultRefs();
        $('st-close-btn')?.addEventListener('click', hide);
        $('st-recipe-list')?.addEventListener('animationend', (ev) => {
            if (ev.animationName !== 'stRecipeIn') return;
            const listEl = $('st-recipe-list');
            if (!listEl || !listEl.classList.contains('is-entering')) return;
            enterDone += 1;
            if (enterDone >= enterExpected) {
                clearEntering();
            }
        });
        $('st-search')?.addEventListener('input', (ev) => {
            state.search = String(ev.target.value || '');
            clearEntering();
            renderRecipesList();
        });
        $('st-filter-row')?.addEventListener('click', (ev) => {
            const btn = ev.target?.closest?.('.st-filter-btn');
            if (!btn) return;
            state.filter = String(btn.dataset?.filter || 'all');
            for (const b of document.querySelectorAll('.st-filter-btn')) {
                b.classList.toggle('is-active', b === btn);
            }
            clearEntering();
            renderRecipesList();
        });
        $('st-qty-dec')?.addEventListener('click', () => {
            if (state.crafting || state.quantity <= 1) return;
            state.quantity--;
            renderDetail();
        });
        $('st-qty-inc')?.addEventListener('click', () => {
            if (state.crafting) return;
            const recipe = state.recipes.find((r) => String(r.id) === String(state.selectedRecipeId));
            const maxCraft = Math.max(1, getMaxCraftable(recipe));
            if (state.quantity < maxCraft) {
                state.quantity++;
                renderDetail();
            }
        });
        $('st-craft-btn')?.addEventListener('click', startCraft);

        root.addEventListener('keydown', (ev) => {
            if (!state.open) return;
            if (ev.key === 'Escape') hide();
        });

        function parseIncomingPayload(raw) {
            if (typeof raw === 'string') {
                try {
                    const parsed = JSON.parse(raw);
                    return parsed && typeof parsed === 'object' ? parsed : {};
                } catch (_) {
                    return {};
                }
            }
            return raw && typeof raw === 'object' ? raw : {};
        }

        function handleStationPayload(raw) {
            const parsed = parseIncomingPayload(raw);
            if (parsed && parsed.open === false) hide();
            else render(parsed || {});
        }

        function handleStationResultPayload(raw) {
            const parsed = parseIncomingPayload(raw);
            if (state.progressTimer) {
                clearInterval(state.progressTimer);
                state.progressTimer = null;
            }
            state.crafting = false;
            setProgress(parsed?.ok === false ? 0 : 100, parsed?.ok === false ? 'Falha na produção' : 'Concluído');
            showResult(parsed || {});
            renderDetail();
        }

        root.addEventListener('lifeskill:station', (ev) => {
            handleStationPayload(ev?.detail || {});
        });
        root.addEventListener('lifeskill:station:result', (ev) => {
            handleStationResultPayload(ev?.detail || {});
        });

        root.addEventListener('message', (ev) => {
            const msg = parseIncomingPayload(ev?.data);
            const eventName = String(msg.event || msg.type || msg.name || '').trim();
            if (eventName === 'lifeskill:station') {
                handleStationPayload(msg.payload ?? msg.data ?? msg.detail ?? msg);
            } else if (eventName === 'lifeskill:station:result') {
                handleStationResultPayload(msg.payload ?? msg.data ?? msg.detail ?? msg);
            }
        });

        if (root.hmp && typeof root.hmp.on === 'function') {
            root.hmp.on('lifeskill:station', handleStationPayload);
            root.hmp.on('lifeskill:station:result', handleStationResultPayload);
        }

        emitGame('ready', {});
    }

    bindEvents();

    root.ViccsStationUI = {
        render,
        show: render,
        hide,
        setProgress,
        showResult: (result) => {
            if (state.progressTimer) {
                clearInterval(state.progressTimer);
                state.progressTimer = null;
            }
            state.crafting = false;
            setProgress(result?.ok === false ? 0 : 100, result?.ok === false ? 'Falha na produção' : 'Concluído');
            showResult(result || {});
            renderDetail();
        },
        setCraftCallback: (fn) => {
            state.onCraft = typeof fn === 'function' ? fn : null;
        },
    };
}(typeof window !== 'undefined' ? window : globalThis));
