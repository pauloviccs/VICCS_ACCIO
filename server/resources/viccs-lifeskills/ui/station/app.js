// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Interface Premium de Estação de Ofício
// Eventos: CustomEvent('lifeskill:station', { detail })
// API: window.ViccsStationUI = { render, show, hide, setProgress, showResult }
// Arquivo: viccs-lifeskills/ui/station/app.js
// ═══════════════════════════════════════════════════════════════

(function (root) {
    'use strict';

    const HL_ICON_BASE = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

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

    function resolveIcon(input, fallback = 'UI_T_Category_Recipes.png') {
        const raw = String(input || '').trim();
        if (!raw) return `${HL_ICON_BASE}${fallback}`;
        if (/^(?:fw|https?):\/\//i.test(raw) || raw.startsWith('data:')) {
            return raw;
        }
        return `${HL_ICON_BASE}${raw}`;
    }

    function createImg(src, className = '', alt = '') {
        const img = document.createElement('img');
        if (className) img.className = className;
        img.src = src;
        img.alt = alt;
        img.addEventListener('error', () => {
            console.warn('[lifeskill-station] ícone falhou:', src);
            img.src = `${HL_ICON_BASE}UI_T_Category_Resources.png`;
        }, { once: true });
        return img;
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
        if (iconEl) iconEl.src = resolveIcon(st.icon, 'UI_T_PotionStationClassroom.png');

        const eyebrow = $('st-station-eyebrow');
        if (eyebrow) {
            const skillName = String(st.skillLabel || st.skillName || 'OFÍCIO').toUpperCase();
            const loc = String(st.locationLabel || st.region || 'ESTAÇÃO DE TRABALHO').toUpperCase();
            eyebrow.textContent = `${skillName} • ${loc}`;
        }

        const title = $('st-title');
        if (title) title.textContent = String(st.name || st.label || 'Bancada de Ofício');

        const tierBadge = $('st-tier-badge');
        if (tierBadge) {
            const maxTier = Number(st.maxTier ?? st.tierMax ?? st.tier ?? 1) || 1;
            const tierLabel = String(st.tierLabel || (maxTier >= 3 ? 'T3–T5' : 'T1–T2'));
            const isHigh = /T3|T4|T5/.test(tierLabel) || maxTier >= 3;
            tierBadge.textContent = tierLabel;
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
            feeText.textContent = isFree
                ? `${locPrefix} · Livre (0 G)`
                : `${locPrefix} · ${fee} Galeões`;
        }
    }

    function renderRecipesList() {
        const listEl = $('st-recipe-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        const filtered = getFilteredRecipes();
        if (!filtered.length) {
            listEl.appendChild(el('div', 'st-empty-list', 'Nenhuma receita encontrada com o filtro atual.'));
            return;
        }

        filtered.forEach((recipe, idx) => {
            const card = el('button', `st-recipe-card${recipe.id === state.selectedRecipeId ? ' is-selected' : ''}`);
            card.type = 'button';
            card.style.setProperty('--st-idx', String(Math.min(idx, 12)));

            const top = el('div', 'st-recipe-top');
            top.appendChild(createImg(resolveIcon(recipe.icon, 'UI_T_EssenceOfDittany.png'), 'st-recipe-icon', recipe.name || ''));

            const copy = el('div', 'st-recipe-copy');
            copy.appendChild(el('div', 'st-recipe-name', recipe.name || recipe.label || recipe.id));

            const tags = el('div', 'st-recipe-tags');
            const minLvl = Math.max(1, Number(recipe.minLevel ?? 1) || 1);
            const lvlLocked = Number(state.station?.playerLevel ?? recipe.playerLevel ?? 99) < minLvl;
            tags.appendChild(el('span', `st-mini-badge${lvlLocked ? ' is-locked' : ''}`, `Nv ${minLvl}`));
            if (recipe.requiresSpecialization || Number(recipe.tier) >= 4) {
                tags.appendChild(el('span', 'st-mini-badge is-spec', 'Especialização T4+'));
            }
            copy.appendChild(tags);
            top.appendChild(copy);
            card.appendChild(top);

            const ings = getRecipeIngredients(recipe);
            if (ings.length) {
                const ingWrap = el('div', 'st-recipe-ings');
                for (const ing of ings) {
                    const need = Math.max(1, Number(ing.required ?? ing.qty ?? ing.amount ?? ing.count ?? 1) || 1);
                    const have = Math.max(0, Number(ing.owned ?? ing.have ?? 0) || 0);
                    const chip = el('span', `st-ing-chip${have < need ? ' is-missing' : ''}`);
                    chip.title = String(ing.name || ing.label || ing.itemId || ing.id || '');
                    chip.append(
                        createImg(resolveIcon(ing.icon, 'UI_T_Category_Forage.png')),
                        el('span', '', `${have}/${need}`),
                    );
                    ingWrap.appendChild(chip);
                }
                card.appendChild(ingWrap);
            }

            card.addEventListener('click', () => {
                if (state.crafting) return;
                state.selectedRecipeId = recipe.id;
                state.quantity = 1;
                hideResult();
                renderRecipesList();
                renderDetail();
            });
            listEl.appendChild(card);
        });
    }

    function renderDetail() {
        const emptyEl = $('st-detail-empty');
        const contentEl = $('st-detail-content');
        const recipe = state.recipes.find((r) => r.id === state.selectedRecipeId) || null;
        if (!recipe) {
            emptyEl?.classList.remove('hidden');
            contentEl?.classList.add('hidden');
            return;
        }
        emptyEl?.classList.add('hidden');
        contentEl?.classList.remove('hidden');

        const detIcon = $('st-det-icon');
        if (detIcon) detIcon.src = resolveIcon(recipe.icon, 'UI_T_EssenceOfDittany.png');
        const detName = $('st-det-name');
        if (detName) detName.textContent = String(recipe.name || recipe.label || recipe.id);
        const detDesc = $('st-det-desc');
        if (detDesc) detDesc.textContent = String(recipe.description || 'Produção artesanal registrada nos pergaminhos de Hogwarts.');
        const detTier = $('st-det-tier');
        if (detTier) detTier.textContent = String(recipe.tierLabel || `T${recipe.tier || 1}`);
        const detLvl = $('st-det-level');
        if (detLvl) detLvl.textContent = `Nível mín. ${recipe.minLevel || 1}`;
        const detSpec = $('st-det-spec');
        if (detSpec) detSpec.classList.toggle('hidden', !(recipe.requiresSpecialization || Number(recipe.tier) >= 4));
        const detXp = $('st-det-xp');
        if (detXp) detXp.textContent = `+${(Number(recipe.xp || 0) || 0) * state.quantity}`;

        const fee = Math.max(0, Number(recipe.feeGalleons ?? state.station?.feeGalleons ?? 0) || 0);
        const detFeeInline = $('st-det-fee-inline');
        if (detFeeInline) {
            detFeeInline.textContent = fee > 0 ? `Taxa: ${fee * state.quantity} Galeões` : 'Taxa: Livre (0 G)';
        }

        // Qualidade
        const chances = normalizeQualityChances(recipe);
        const qBar = $('st-quality-bar');
        const qGrid = $('st-quality-grid');
        if (qBar) {
            qBar.innerHTML = '';
            for (const c of chances) {
                const seg = el('div', `st-q-seg is-${c.key}`);
                seg.style.width = `${c.pct}%`;
                qBar.appendChild(seg);
            }
        }
        if (qGrid) {
            qGrid.innerHTML = '';
            for (const c of chances) {
                const tile = el('div', `st-q-tile is-${c.key}`);
                tile.append(
                    el('span', 'st-q-label', c.label),
                    el('strong', 'st-q-pct', `${c.pct}%`),
                );
                qGrid.appendChild(tile);
            }
        }

        // Ingredientes
        const maxCraft = getMaxCraftable(recipe);
        const detCraftable = $('st-det-craftable');
        if (detCraftable) {
            detCraftable.textContent = maxCraft > 0 ? `Máximo possível: ${maxCraft}×` : 'Faltam insumos';
        }
        const ingGrid = $('st-ing-grid');
        if (ingGrid) {
            ingGrid.innerHTML = '';
            const ings = getRecipeIngredients(recipe);
            if (!ings.length) {
                ingGrid.appendChild(el('div', 'st-empty-list', 'Nenhum ingrediente adicional exigido.'));
            } else {
                for (const ing of ings) {
                    const need = Math.max(1, Number(ing.required ?? ing.qty ?? ing.amount ?? ing.count ?? 1) || 1) * state.quantity;
                    const have = Math.max(0, Number(ing.owned ?? ing.have ?? 0) || 0);
                    const row = el('div', `st-ing-row${have < need ? ' is-missing' : ''}`);
                    row.append(
                        createImg(resolveIcon(ing.icon, 'UI_T_Category_Forage.png')),
                        el('span', 'st-ing-name', ing.name || ing.label || ing.itemId || ing.id || 'Insumo'),
                        el('strong', 'st-ing-count', `${have} / ${need}`),
                    );
                    ingGrid.appendChild(row);
                }
            }
        }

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
        if (toolIcon) toolIcon.src = resolveIcon(tool.icon, 'UI_T_Category_Inventory.png');
        const toolName = $('st-tool-name');
        if (toolName) toolName.textContent = String(tool.name || tool.label || 'Ferramenta Equipada');
        const toolText = $('st-tool-dur-text');
        if (toolText) toolText.textContent = `${dur} / ${maxDur}`;
        const toolBar = $('st-tool-dur-bar');
        if (toolBar) {
            toolBar.style.transform = `scaleX(${(durPct / 100).toFixed(4)})`;
            toolBar.classList.toggle('is-warn', durPct <= 50 && durPct > 20);
            toolBar.classList.toggle('is-danger', durPct <= 20);
        }

        // Quantidade & botão principal
        const qtyVal = $('st-qty-val');
        if (qtyVal) qtyVal.textContent = String(state.quantity);
        const decBtn = $('st-qty-dec');
        const incBtn = $('st-qty-inc');
        if (decBtn) decBtn.disabled = state.crafting || state.quantity <= 1;
        if (incBtn) incBtn.disabled = state.crafting || state.quantity >= Math.max(1, maxCraft);

        const check = canCraftRecipe(recipe, state.quantity);
        const craftBtn = $('st-craft-btn');
        const craftLabel = $('st-craft-btn-label');
        const actionWord = String(
            recipe.actionLabel
            || (String(recipe.mode || state.station?.mode || '').toLowerCase() === 'refine' ? 'Refinar' : 'Fabricar'),
        );
        if (craftLabel) {
            craftLabel.textContent = state.crafting
                ? 'Produzindo...'
                : (check.ok ? actionWord : check.reason);
        }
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

    function hideResult() {
        const banner = $('st-result-banner');
        if (banner) {
            banner.classList.add('hidden');
            banner.innerHTML = '';
        }
    }

    function showResult(result = {}) {
        const banner = $('st-result-banner');
        if (!banner) return;
        const ok = result.ok !== false;
        const qualityKey = String(result.qualityKey || result.quality || 'common').toLowerCase();
        banner.className = 'st-result-banner';
        if (!ok) {
            banner.classList.add('is-error');
        } else if (/master|obra/.test(qualityKey)) {
            banner.classList.add('is-masterwork');
        } else if (/superior/.test(qualityKey)) {
            banner.classList.add('is-superior');
        }
        banner.innerHTML = '';
        if (result.icon) banner.appendChild(createImg(resolveIcon(result.icon)));
        const msg = ok
            ? String(result.message || `Concluído: ${result.itemName || 'Item'} (${result.qualityLabel || 'Comum'}) • +${result.xpGained || 0} XP`)
            : String(result.message || 'Não foi possível concluir a produção.');
        banner.appendChild(el('span', '', msg));
    }

    function startCraft() {
        if (state.crafting) return;
        const recipe = state.recipes.find((r) => r.id === state.selectedRecipeId);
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
        state.station = safe.station || safe;
        state.recipes = Array.isArray(safe.recipes) ? safe.recipes : [];
        if (safe.house && document.documentElement?.setAttribute) {
            document.documentElement.setAttribute('data-house-theme', String(safe.house).toLowerCase());
        }
        if (state.recipes.length > 0 && !state.recipes.some((r) => r.id === state.selectedRecipeId)) {
            state.selectedRecipeId = state.recipes[0].id;
        }
        state.open = true;
        document.body.classList.remove('st-hidden');
        renderHeader();
        renderRecipesList();
        renderDetail();
        setProgress(state.progressPct, state.crafting ? 'Produzindo...' : 'Pronto para iniciar');
    }

    function hide() {
        state.open = false;
        state.crafting = false;
        if (state.progressTimer) {
            clearInterval(state.progressTimer);
            state.progressTimer = null;
        }
        document.body.classList.add('st-hidden');
        emitGame('lifeskill:station:close', { stationId: state.station?.id || null });
    }

    function bindEvents() {
        $('st-close-btn')?.addEventListener('click', hide);
        $('st-search')?.addEventListener('input', (ev) => {
            state.search = String(ev.target.value || '');
            renderRecipesList();
        });
        $('st-filter-row')?.addEventListener('click', (ev) => {
            const btn = ev.target?.closest?.('.st-filter-btn');
            if (!btn) return;
            state.filter = String(btn.dataset?.filter || 'all');
            for (const b of document.querySelectorAll('.st-filter-btn')) {
                b.classList.toggle('is-active', b === btn);
            }
            renderRecipesList();
        });
        $('st-qty-dec')?.addEventListener('click', () => {
            if (state.crafting || state.quantity <= 1) return;
            state.quantity--;
            renderDetail();
        });
        $('st-qty-inc')?.addEventListener('click', () => {
            if (state.crafting) return;
            const recipe = state.recipes.find((r) => r.id === state.selectedRecipeId);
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
