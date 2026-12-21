// ═══════════════════════════════════════════════════════════════
// VICCS Accio — PolyZone Studio Visual Loot & Variant Editors
// Arquivo: ui/loot-editor.js
// Descrição: Editores estruturados com seletor visual (ícone +
//            nome + raridade + busca), sliders, distribuição
//            ponderada e progressive disclosure (modo avançado
//            JSON/texto recolhido por padrão).
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const DEFAULT_FALLBACK_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';
    const VARIANT_BAR_COLORS = ['#5ce1c6', '#D89B35', '#7eb87a', '#6ba8e5', '#c792f5', '#f07167'];

    function getCatalogApi() {
        if (global.ViccsItemCatalog) return global.ViccsItemCatalog;
        if (typeof require === 'function') {
            try { return require('./item-catalog'); } catch (_) {}
        }
        return null;
    }

    function createEl(doc, tag, className = '', attrs = {}) {
        const el = doc.createElement(tag);
        if (className) el.className = className;
        for (const [k, v] of Object.entries(attrs || {})) {
            if (v === undefined || v === null) continue;
            if (k === 'text') el.textContent = String(v);
            else if (k === 'value') el.value = String(v);
            else if (k === 'disabled') el.disabled = Boolean(v);
            else if (k === 'open') { if (v) el.open = true; }
            else el.setAttribute(k, String(v));
        }
        return el;
    }

    function createItemIcon(doc, iconSrc, altText, className = 'loot-item-icon') {
        const img = createEl(doc, 'img', className, {
            src: iconSrc || DEFAULT_FALLBACK_ICON,
            alt: altText || '',
            loading: 'lazy',
        });
        img.addEventListener?.('error', () => {
            if (img.src !== DEFAULT_FALLBACK_ICON) {
                img.src = DEFAULT_FALLBACK_ICON;
            }
        });
        return img;
    }

    // ─── Popover Compartilhado: Seletor Visual de Itens ─────────

    let activePicker = null;
    let pickerDocListenersInstalled = false;

    function closeItemPicker() {
        if (!activePicker) return;
        const { backdrop, trigger } = activePicker;
        if (backdrop?.parentNode) backdrop.parentNode.removeChild(backdrop);
        trigger?.setAttribute?.('aria-expanded', 'false');
        activePicker = null;
    }

    function isItemPickerOpen() {
        return Boolean(activePicker);
    }

    function ensurePickerDocListeners(doc) {
        if (pickerDocListenersInstalled || !doc?.addEventListener) return;
        pickerDocListenersInstalled = true;
        doc.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape' && activePicker) {
                ev.preventDefault();
                ev.stopPropagation();
                closeItemPicker();
            }
        }, true);
    }

    function openItemPicker({ doc, trigger, catalog, currentItemId, onSelect }) {
        const api = getCatalogApi();
        if (!doc?.body || !api) return;
        ensurePickerDocListeners(doc);

        if (activePicker && activePicker.trigger === trigger) {
            closeItemPicker();
            return;
        }
        closeItemPicker();

        const list = Array.isArray(catalog) && catalog.length ? catalog : api.STATIC_ITEM_CATALOG;
        const categories = ['Todas', ...api.getCategories(list)];
        let selectedCategory = 'Todas';
        let query = '';

        const backdrop = createEl(doc, 'div', 'loot-picker-backdrop');
        const popover = createEl(doc, 'div', 'loot-picker-popover', {
            role: 'dialog',
            'aria-label': 'Selecionar item do catálogo',
        });

        const head = createEl(doc, 'div', 'loot-picker-head');
        const title = createEl(doc, 'strong', 'loot-picker-title', { text: 'Selecionar Item do Catálogo' });
        const closeBtn = createEl(doc, 'button', 'btn-secondary btn-mini', {
            type: 'button',
            text: 'Fechar',
        });
        closeBtn.addEventListener('click', closeItemPicker);
        head.appendChild(title);
        head.appendChild(closeBtn);

        const searchInput = createEl(doc, 'input', 'loot-picker-search', {
            type: 'search',
            placeholder: 'Buscar por nome ou ID (ex.: presa, spider_fang, poção)...',
            'aria-label': 'Buscar item',
        });

        const catBar = createEl(doc, 'div', 'loot-picker-cats');
        const grid = createEl(doc, 'div', 'loot-picker-grid', { role: 'listbox' });

        function renderGrid() {
            grid.innerHTML = '';
            const q = query.trim().toLowerCase();
            const filtered = list.filter((item) => {
                if (selectedCategory !== 'Todas' && item.category !== selectedCategory) return false;
                if (q && !`${item.label} ${item.id} ${item.category}`.toLowerCase().includes(q)) return false;
                return true;
            });

            if (!filtered.length) {
                grid.appendChild(createEl(doc, 'div', 'loot-picker-empty', {
                    text: 'Nenhum item encontrado para essa busca.',
                }));
                return;
            }

            for (const item of filtered) {
                const rarityInfo = api.RARITY_META[item.rarity] || api.RARITY_META.common;
                const isSelected = item.id === currentItemId;
                const optBtn = createEl(doc, 'button', `loot-picker-item${isSelected ? ' is-selected' : ''}`, {
                    type: 'button',
                    role: 'option',
                    'aria-selected': isSelected ? 'true' : 'false',
                    'data-item-id': item.id,
                    title: `${item.label} (${item.id}) — ${item.category}`,
                });
                optBtn.appendChild(createItemIcon(doc, item.icon, item.label, 'loot-picker-icon'));

                const textWrap = createEl(doc, 'span', 'loot-picker-item-text');
                textWrap.appendChild(createEl(doc, 'strong', 'loot-picker-item-label', { text: item.label }));
                const metaRow = createEl(doc, 'span', 'loot-picker-item-meta');
                metaRow.appendChild(createEl(doc, 'span', 'mono loot-picker-item-id', { text: item.id }));
                const badge = createEl(doc, 'span', `rarity-pill rarity-${item.rarity}`, { text: rarityInfo.label });
                metaRow.appendChild(badge);
                textWrap.appendChild(metaRow);

                optBtn.appendChild(textWrap);
                optBtn.addEventListener('click', () => {
                    closeItemPicker();
                    onSelect?.(item.id, item);
                });
                grid.appendChild(optBtn);
            }
        }

        function renderCats() {
            catBar.innerHTML = '';
            for (const cat of categories) {
                const chip = createEl(doc, 'button', `loot-cat-chip${selectedCategory === cat ? ' is-active' : ''}`, {
                    type: 'button',
                    text: cat,
                });
                chip.addEventListener('click', () => {
                    selectedCategory = cat;
                    renderCats();
                    renderGrid();
                });
                catBar.appendChild(chip);
            }
        }

        searchInput.addEventListener('input', (ev) => {
            query = String(ev?.target?.value || '');
            renderGrid();
        });

        backdrop.addEventListener('click', (ev) => {
            if (ev.target === backdrop) closeItemPicker();
        });

        popover.appendChild(head);
        popover.appendChild(searchInput);
        popover.appendChild(catBar);
        popover.appendChild(grid);
        backdrop.appendChild(popover);
        doc.body.appendChild(backdrop);

        renderCats();
        renderGrid();
        trigger?.setAttribute?.('aria-expanded', 'true');
        activePicker = { backdrop, trigger };
        try { searchInput.focus?.(); } catch (_) {}
    }

    // ─── Editor Visual: Loot Table de Mob ───────────────────────

    function renderMobLootEditor({ container, entries, catalog, onChange, advancedOpen = false }) {
        const api = getCatalogApi();
        if (!container || !api) return [];
        const doc = container.ownerDocument || global.document;
        if (!doc) return [];

        const itemCatalog = Array.isArray(catalog) && catalog.length ? catalog : api.STATIC_ITEM_CATALOG;
        const normalized = api.normalizeLootTable(entries);
        let isAdvOpen = Boolean(advancedOpen);

        const prevDetails = container.querySelector?.('.loot-advanced');
        if (prevDetails && prevDetails.open) isAdvOpen = true;

        container.innerHTML = '';

        // Cabeçalho com information scent (contagem + botão adicionar)
        const header = createEl(doc, 'div', 'loot-section-head');
        const summaryWrap = createEl(doc, 'div', 'loot-section-summary');
        summaryWrap.appendChild(createEl(doc, 'span', 'loot-section-title', { text: 'Tabela de Loot do Mob' }));
        const countBadge = createEl(doc, 'span', `loot-count-badge${normalized.length ? '' : ' is-empty'}`, {
            text: normalized.length === 1 ? '1 item' : `${normalized.length} itens`,
        });
        summaryWrap.appendChild(countBadge);
        const unknownCount = normalized.filter((e) => api.resolveItemMeta(e.itemId, itemCatalog).unknown).length;
        if (unknownCount > 0) {
            summaryWrap.appendChild(createEl(doc, 'span', 'loot-warn-badge', {
                text: `${unknownCount} fora do catálogo`,
                title: 'Estes itemIds foram preservados do registro salvo, mas não constam no catálogo atual.',
            }));
        }
        header.appendChild(summaryWrap);

        const addBtn = createEl(doc, 'button', 'btn-secondary btn-mini loot-btn-add', {
            type: 'button',
            text: '+ Adicionar Item',
        });
        addBtn.addEventListener('click', () => {
            const firstKnown = itemCatalog.find((i) => i.id === 'spider_fang') || itemCatalog[0];
            const next = [...normalized, api.normalizeLootEntry({
                itemId: firstKnown ? firstKnown.id : 'galleons',
                chance: 0.5,
                min: 1,
                max: 1,
            })].filter(Boolean);
            onChange?.(next);
            renderMobLootEditor({ container, entries: next, catalog: itemCatalog, onChange, advancedOpen: isAdvOpen });
        });
        header.appendChild(addBtn);
        container.appendChild(header);

        // Lista de linhas visuais
        const rowsWrap = createEl(doc, 'div', 'loot-rows-list');
        if (!normalized.length) {
            rowsWrap.appendChild(createEl(doc, 'div', 'loot-empty-state', {
                text: 'Nenhum drop configurado. Clique em "+ Adicionar Item" para escolher no catálogo visual.',
            }));
        } else {
            normalized.forEach((entry, idx) => {
                const meta = api.resolveItemMeta(entry.itemId, itemCatalog);
                const rarityInfo = api.RARITY_META[meta.rarity] || api.RARITY_META.common;
                const row = createEl(doc, 'div', `loot-row${meta.unknown ? ' is-unknown' : ''}`, {
                    'data-loot-index': String(idx),
                    'data-item-id': entry.itemId,
                });

                // Botão seletor de item com ícone + nome + raridade
                const itemBtn = createEl(doc, 'button', 'loot-item-trigger', {
                    type: 'button',
                    'aria-haspopup': 'dialog',
                    'aria-expanded': 'false',
                    title: meta.unknown
                        ? `'${entry.itemId}' não está no catálogo conhecido. Clique para trocar ou mantenha para preservar.`
                        : `${meta.label} (${meta.id}) — ${meta.category}`,
                });
                itemBtn.appendChild(createItemIcon(doc, meta.icon, meta.label));
                const itemInfo = createEl(doc, 'span', 'loot-item-meta');
                const titleLine = createEl(doc, 'span', 'loot-item-title-line');
                titleLine.appendChild(createEl(doc, 'strong', 'loot-item-label', { text: meta.label }));
                titleLine.appendChild(createEl(doc, 'span', `rarity-pill rarity-${meta.rarity}`, { text: rarityInfo.label }));
                itemInfo.appendChild(titleLine);
                itemInfo.appendChild(createEl(doc, 'span', 'mono loot-item-id', { text: entry.itemId }));
                itemBtn.appendChild(itemInfo);
                itemBtn.addEventListener('click', () => {
                    openItemPicker({
                        doc,
                        trigger: itemBtn,
                        catalog: itemCatalog,
                        currentItemId: entry.itemId,
                        onSelect: (newId) => {
                            const next = normalized.map((it, i) => (i === idx ? api.normalizeLootEntry({ ...it, itemId: newId }) : it));
                            onChange?.(next);
                            renderMobLootEditor({ container, entries: next, catalog: itemCatalog, onChange, advancedOpen: isAdvOpen });
                        },
                    });
                });
                row.appendChild(itemBtn);

                // Controle de Chance (slider 1%..100% + leitura clara)
                const pct = Math.round(entry.chance * 100);
                const chanceBox = createEl(doc, 'div', 'loot-chance-control');
                const chanceLblRow = createEl(doc, 'div', 'loot-control-label');
                chanceLblRow.appendChild(createEl(doc, 'span', '', { text: 'Chance' }));
                const chanceReadout = createEl(doc, 'strong', 'mono loot-chance-value', { text: `${pct}%` });
                chanceLblRow.appendChild(chanceReadout);
                const chanceSlider = createEl(doc, 'input', 'loot-chance-slider', {
                    type: 'range',
                    min: '1',
                    max: '100',
                    step: '1',
                    value: String(pct),
                    'aria-label': `Chance de drop de ${meta.label}`,
                });
                chanceSlider.addEventListener('input', (ev) => {
                    const p = Math.max(1, Math.min(100, Math.round(Number(ev.target.value) || 1)));
                    chanceReadout.textContent = `${p}%`;
                    entry.chance = Math.round(p) / 100;
                    const next = api.normalizeLootTable(normalized);
                    updateMobAdvancedJson(container, next, api);
                    onChange?.(next);
                });
                chanceBox.appendChild(chanceLblRow);
                chanceBox.appendChild(chanceSlider);
                row.appendChild(chanceBox);

                // Controles Min / Max (com invariante max >= min)
                const qtyBox = createEl(doc, 'div', 'loot-qty-controls');
                const minWrap = createEl(doc, 'label', 'loot-mini-field');
                minWrap.appendChild(createEl(doc, 'span', '', { text: 'Mín' }));
                const minInp = createEl(doc, 'input', 'loot-num-input loot-min-input', {
                    type: 'number',
                    min: '1',
                    step: '1',
                    value: String(entry.min),
                    'aria-label': `Quantidade mínima de ${meta.label}`,
                });
                minWrap.appendChild(minInp);

                const maxWrap = createEl(doc, 'label', 'loot-mini-field');
                maxWrap.appendChild(createEl(doc, 'span', '', { text: 'Máx' }));
                const maxInp = createEl(doc, 'input', 'loot-num-input loot-max-input', {
                    type: 'number',
                    min: String(entry.min),
                    step: '1',
                    value: String(entry.max),
                    'aria-label': `Quantidade máxima de ${meta.label}`,
                });
                maxWrap.appendChild(maxInp);

                const syncQty = () => {
                    const minVal = Math.max(1, Math.trunc(Number(minInp.value) || 1));
                    let maxVal = Math.max(1, Math.trunc(Number(maxInp.value) || minVal));
                    if (maxVal < minVal) maxVal = minVal;
                    minInp.value = String(minVal);
                    maxInp.min = String(minVal);
                    maxInp.value = String(maxVal);
                    entry.min = minVal;
                    entry.max = maxVal;
                    const next = api.normalizeLootTable(normalized);
                    updateMobAdvancedJson(container, next, api);
                    onChange?.(next);
                };
                minInp.addEventListener('change', syncQty);
                maxInp.addEventListener('change', syncQty);

                qtyBox.appendChild(minWrap);
                qtyBox.appendChild(maxWrap);
                row.appendChild(qtyBox);

                // Remover item
                const delBtn = createEl(doc, 'button', 'btn-secondary btn-mini loot-row-del', {
                    type: 'button',
                    text: '✕',
                    title: `Remover ${meta.label}`,
                    'aria-label': `Remover ${meta.label}`,
                });
                delBtn.addEventListener('click', () => {
                    const next = normalized.filter((_, i) => i !== idx);
                    onChange?.(next);
                    renderMobLootEditor({ container, entries: next, catalog: itemCatalog, onChange, advancedOpen: isAdvOpen });
                });
                row.appendChild(delBtn);

                rowsWrap.appendChild(row);
            });
        }
        container.appendChild(rowsWrap);

        // Progressive disclosure: Modo Avançado (JSON somente leitura + importação validada)
        const details = createEl(doc, 'details', 'loot-advanced', { open: isAdvOpen });
        details.addEventListener?.('toggle', () => { isAdvOpen = Boolean(details.open); });
        details.appendChild(createEl(doc, 'summary', 'loot-advanced-summary', {
            text: 'Modo Avançado · JSON / Texto bruto',
        }));
        const advBody = createEl(doc, 'div', 'loot-advanced-body');
        advBody.appendChild(createEl(doc, 'p', 'loot-advanced-hint', {
            text: 'Formato salvo no servidor (somente leitura abaixo) ou importe linhas itemId:chance:min:max com validação estrita:',
        }));
        const jsonPre = createEl(doc, 'pre', 'loot-json-preview mono', {
            text: JSON.stringify(normalized, null, 2),
        });
        const rawArea = createEl(doc, 'textarea', 'loot-raw-textarea mono', {
            rows: '3',
            placeholder: 'spider_fang:0.75:1:2',
            'aria-label': 'Importar loot table em texto',
        });
        rawArea.value = api.formatLootLines(normalized);
        const advMsg = createEl(doc, 'div', 'loot-inline-msg hidden');
        const advActions = createEl(doc, 'div', 'loot-advanced-actions');
        const applyRawBtn = createEl(doc, 'button', 'btn-secondary btn-mini', {
            type: 'button',
            text: 'Validar e Aplicar Texto',
        });
        applyRawBtn.addEventListener('click', () => {
            const res = api.parseLootLines(rawArea.value);
            if (!res.ok) {
                advMsg.textContent = res.errors.join(' ');
                advMsg.className = 'loot-inline-msg is-error';
                return;
            }
            onChange?.(res.entries);
            renderMobLootEditor({ container, entries: res.entries, catalog: itemCatalog, onChange, advancedOpen: true });
        });
        advActions.appendChild(applyRawBtn);
        advBody.appendChild(jsonPre);
        advBody.appendChild(rawArea);
        advBody.appendChild(advActions);
        advBody.appendChild(advMsg);
        details.appendChild(advBody);
        container.appendChild(details);

        return normalized;
    }

    function updateMobAdvancedJson(container, normalized, api) {
        const pre = container.querySelector?.('.loot-json-preview');
        if (pre) pre.textContent = JSON.stringify(normalized, null, 2);
        const raw = container.querySelector?.('.loot-raw-textarea');
        if (raw && api?.formatLootLines) raw.value = api.formatLootLines(normalized);
    }

    // ─── Editor Visual: Variantes Ponderadas de Recurso ─────────

    function renderResourceVariantsEditor({ container, variants, resourcePresets = [], catalog, onChange, advancedOpen = false }) {
        const api = getCatalogApi();
        if (!container || !api) return [];
        const doc = container.ownerDocument || global.document;
        if (!doc) return [];

        const itemCatalog = Array.isArray(catalog) && catalog.length ? catalog : api.STATIC_ITEM_CATALOG;
        const normalized = api.normalizeResourceVariants(variants);
        const pcts = api.computeVariantPercentages(normalized);
        let isAdvOpen = Boolean(advancedOpen);

        const prevDetails = container.querySelector?.('.loot-advanced');
        if (prevDetails && prevDetails.open) isAdvOpen = true;

        container.innerHTML = '';

        // Cabeçalho + aviso de invariante (>= 1 variante)
        const header = createEl(doc, 'div', 'loot-section-head');
        const summaryWrap = createEl(doc, 'div', 'loot-section-summary');
        summaryWrap.appendChild(createEl(doc, 'span', 'loot-section-title', { text: 'Variantes Ponderadas de Spawn' }));
        summaryWrap.appendChild(createEl(doc, 'span', `loot-count-badge${normalized.length ? '' : ' is-error'}`, {
            text: normalized.length === 1 ? '1 variante' : `${normalized.length} variantes`,
        }));
        const unknownCount = normalized.filter((v) => api.resolveItemMeta(v.itemId, itemCatalog).unknown).length;
        if (unknownCount > 0) {
            summaryWrap.appendChild(createEl(doc, 'span', 'loot-warn-badge', {
                text: `${unknownCount} fora do catálogo`,
            }));
        }
        header.appendChild(summaryWrap);
        container.appendChild(header);

        // Barra visual de distribuição ponderada (information scent imediato)
        if (normalized.length > 0) {
            const distWrap = createEl(doc, 'div', 'variant-dist-wrap');
            const distBar = createEl(doc, 'div', 'variant-dist-bar', {
                role: 'img',
                'aria-label': 'Distribuição percentual das variantes',
            });
            normalized.forEach((v, idx) => {
                const seg = createEl(doc, 'div', 'variant-dist-seg');
                seg.style.width = `${pcts[idx]}%`;
                seg.style.backgroundColor = VARIANT_BAR_COLORS[idx % VARIANT_BAR_COLORS.length];
                const meta = api.resolveItemMeta(v.itemId, itemCatalog);
                seg.title = `${meta.label} (${api.extractAssetShortName(v.propAsset)}): ${pcts[idx]}%`;
                distBar.appendChild(seg);
            });
            distWrap.appendChild(distBar);
            container.appendChild(distWrap);
        }

        const rowsWrap = createEl(doc, 'div', 'loot-rows-list');
        if (!normalized.length) {
            rowsWrap.appendChild(createEl(doc, 'div', 'loot-inline-msg is-error', {
                text: 'Atenção: o servidor descarta pools de recurso sem variantes. Use "+ Variante" acima para adicionar ao menos uma.',
            }));
        } else {
            normalized.forEach((variant, idx) => {
                const meta = api.resolveItemMeta(variant.itemId, itemCatalog);
                const rarityInfo = api.RARITY_META[meta.rarity] || api.RARITY_META.common;
                const color = VARIANT_BAR_COLORS[idx % VARIANT_BAR_COLORS.length];
                const card = createEl(doc, 'div', `variant-card${meta.unknown ? ' is-unknown' : ''}`, {
                    'data-variant-index': String(idx),
                    'data-item-id': variant.itemId,
                });

                const topRow = createEl(doc, 'div', 'variant-card-top');

                const dot = createEl(doc, 'span', 'variant-color-dot');
                dot.style.backgroundColor = color;
                topRow.appendChild(dot);

                // Seletor visual de item dropado
                const itemBtn = createEl(doc, 'button', 'loot-item-trigger', {
                    type: 'button',
                    'aria-haspopup': 'dialog',
                    'aria-expanded': 'false',
                    title: `${meta.label} (${variant.itemId})`,
                });
                itemBtn.appendChild(createItemIcon(doc, meta.icon, meta.label));
                const itemInfo = createEl(doc, 'span', 'loot-item-meta');
                const titleLine = createEl(doc, 'span', 'loot-item-title-line');
                titleLine.appendChild(createEl(doc, 'strong', 'loot-item-label', { text: meta.label }));
                titleLine.appendChild(createEl(doc, 'span', `rarity-pill rarity-${meta.rarity}`, { text: rarityInfo.label }));
                itemInfo.appendChild(titleLine);
                const assetHint = api.extractAssetShortName(variant.propAsset);
                itemInfo.appendChild(createEl(doc, 'span', 'mono loot-item-id', {
                    text: `${variant.itemId} · ${assetHint}`,
                    title: variant.propAsset,
                }));
                itemBtn.appendChild(itemInfo);
                itemBtn.addEventListener('click', () => {
                    openItemPicker({
                        doc,
                        trigger: itemBtn,
                        catalog: itemCatalog,
                        currentItemId: variant.itemId,
                        onSelect: (newId) => {
                            const next = normalized.map((it, i) => (i === idx ? api.normalizeResourceVariant({ ...it, itemId: newId }) : it));
                            onChange?.(next);
                            renderResourceVariantsEditor({ container, variants: next, resourcePresets, catalog: itemCatalog, onChange, advancedOpen: isAdvOpen });
                        },
                    });
                });
                topRow.appendChild(itemBtn);

                // Controle de Peso + % calculada em tempo real
                const weightBox = createEl(doc, 'div', 'loot-chance-control');
                const weightLblRow = createEl(doc, 'div', 'loot-control-label');
                weightLblRow.appendChild(createEl(doc, 'span', '', { text: 'Peso' }));
                const pctReadout = createEl(doc, 'strong', 'mono variant-pct-value', {
                    text: `${variant.weight} (${pcts[idx]}%)`,
                });
                weightLblRow.appendChild(pctReadout);
                const weightMax = Math.max(200, variant.weight);
                const weightSlider = createEl(doc, 'input', 'loot-chance-slider variant-weight-slider', {
                    type: 'range',
                    min: '1',
                    max: String(weightMax),
                    step: '1',
                    value: String(variant.weight),
                    'aria-label': `Peso da variante ${idx + 1}`,
                });
                weightSlider.addEventListener('input', (ev) => {
                    const w = Math.max(1, Math.trunc(Number(ev.target.value) || 1));
                    variant.weight = w;
                    const next = api.normalizeResourceVariants(normalized);
                    updateVariantDistribution(container, next, api);
                    onChange?.(next);
                });
                weightBox.appendChild(weightLblRow);
                weightBox.appendChild(weightSlider);
                topRow.appendChild(weightBox);

                // Rendimento Mín / Máx
                const qtyBox = createEl(doc, 'div', 'loot-qty-controls');
                const minWrap = createEl(doc, 'label', 'loot-mini-field');
                minWrap.appendChild(createEl(doc, 'span', '', { text: 'Mín' }));
                const minInp = createEl(doc, 'input', 'loot-num-input variant-min-input', {
                    type: 'number',
                    min: '1',
                    step: '1',
                    value: String(variant.minYield),
                    'aria-label': `Rendimento mínimo da variante ${idx + 1}`,
                });
                minWrap.appendChild(minInp);

                const maxWrap = createEl(doc, 'label', 'loot-mini-field');
                maxWrap.appendChild(createEl(doc, 'span', '', { text: 'Máx' }));
                const maxInp = createEl(doc, 'input', 'loot-num-input variant-max-input', {
                    type: 'number',
                    min: String(variant.minYield),
                    step: '1',
                    value: String(variant.maxYield),
                    'aria-label': `Rendimento máximo da variante ${idx + 1}`,
                });
                maxWrap.appendChild(maxInp);

                const syncYield = () => {
                    const minVal = Math.max(1, Math.trunc(Number(minInp.value) || 1));
                    let maxVal = Math.max(1, Math.trunc(Number(maxInp.value) || minVal));
                    if (maxVal < minVal) maxVal = minVal;
                    minInp.value = String(minVal);
                    maxInp.min = String(minVal);
                    maxInp.value = String(maxVal);
                    variant.minYield = minVal;
                    variant.maxYield = maxVal;
                    const next = api.normalizeResourceVariants(normalized);
                    updateVariantAdvancedJson(container, next, api);
                    onChange?.(next);
                };
                minInp.addEventListener('change', syncYield);
                maxInp.addEventListener('change', syncYield);

                qtyBox.appendChild(minWrap);
                qtyBox.appendChild(maxWrap);
                topRow.appendChild(qtyBox);

                // Remover (bloqueado se for a única variante para preservar invariante do pool)
                const isLast = normalized.length <= 1;
                const delBtn = createEl(doc, 'button', 'btn-secondary btn-mini loot-row-del', {
                    type: 'button',
                    text: '✕',
                    disabled: isLast,
                    title: isLast ? 'O pool precisa de pelo menos 1 variante' : 'Remover variante',
                    'aria-label': `Remover variante ${idx + 1}`,
                });
                delBtn.addEventListener('click', () => {
                    if (normalized.length <= 1) return;
                    const next = normalized.filter((_, i) => i !== idx);
                    onChange?.(next);
                    renderResourceVariantsEditor({ container, variants: next, resourcePresets, catalog: itemCatalog, onChange, advancedOpen: isAdvOpen });
                });
                topRow.appendChild(delBtn);

                card.appendChild(topRow);

                // Progressive disclosure por variante: caminho técnico Blueprint/propAsset
                const assetDetails = createEl(doc, 'details', 'variant-asset-details');
                assetDetails.appendChild(createEl(doc, 'summary', 'variant-asset-summary', {
                    text: `Asset 3D: ${assetHint}`,
                }));
                const assetBody = createEl(doc, 'div', 'variant-asset-body');
                const assetInp = createEl(doc, 'input', 'mono variant-asset-input', {
                    type: 'text',
                    value: variant.propAsset,
                    placeholder: '/Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C',
                    'aria-label': `Caminho propAsset da variante ${idx + 1}`,
                });
                assetInp.addEventListener('change', (ev) => {
                    const clean = String(ev.target.value || '').trim();
                    if (!clean) {
                        ev.target.value = variant.propAsset;
                        return;
                    }
                    variant.propAsset = clean.slice(0, 220);
                    const next = api.normalizeResourceVariants(normalized);
                    updateVariantAdvancedJson(container, next, api);
                    const sum = assetDetails.querySelector('.variant-asset-summary');
                    if (sum) sum.textContent = `Asset 3D: ${api.extractAssetShortName(variant.propAsset)}`;
                    onChange?.(next);
                });
                assetBody.appendChild(assetInp);
                assetDetails.appendChild(assetBody);
                card.appendChild(assetDetails);

                rowsWrap.appendChild(card);
            });
        }
        container.appendChild(rowsWrap);

        // Progressive disclosure: Modo Avançado (JSON + texto bruto validado)
        const details = createEl(doc, 'details', 'loot-advanced', { open: isAdvOpen });
        details.addEventListener?.('toggle', () => { isAdvOpen = Boolean(details.open); });
        details.appendChild(createEl(doc, 'summary', 'loot-advanced-summary', {
            text: 'Modo Avançado · JSON / Texto bruto',
        }));
        const advBody = createEl(doc, 'div', 'loot-advanced-body');
        advBody.appendChild(createEl(doc, 'p', 'loot-advanced-hint', {
            text: 'Formato salvo no servidor ou importe linhas peso | propAsset | itemId | min | max com validação estrita:',
        }));
        const jsonPre = createEl(doc, 'pre', 'loot-json-preview mono', {
            text: JSON.stringify(normalized, null, 2),
        });
        const rawArea = createEl(doc, 'textarea', 'loot-raw-textarea mono', {
            rows: '3',
            placeholder: '70 | /Game/Gameplay/Moonstone/Blueprints/BP_Moonstone_S.BP_Moonstone_S_C | moonstone | 2 | 4',
            'aria-label': 'Importar variantes em texto',
        });
        rawArea.value = api.formatVariantLines(normalized);
        const advMsg = createEl(doc, 'div', 'loot-inline-msg hidden');
        const advActions = createEl(doc, 'div', 'loot-advanced-actions');
        const applyRawBtn = createEl(doc, 'button', 'btn-secondary btn-mini', {
            type: 'button',
            text: 'Validar e Aplicar Texto',
        });
        applyRawBtn.addEventListener('click', () => {
            const res = api.parseVariantLines(rawArea.value);
            if (!res.ok) {
                advMsg.textContent = res.errors.join(' ');
                advMsg.className = 'loot-inline-msg is-error';
                return;
            }
            onChange?.(res.variants);
            renderResourceVariantsEditor({ container, variants: res.variants, resourcePresets, catalog: itemCatalog, onChange, advancedOpen: true });
        });
        advActions.appendChild(applyRawBtn);
        advBody.appendChild(jsonPre);
        advBody.appendChild(rawArea);
        advBody.appendChild(advActions);
        advBody.appendChild(advMsg);
        details.appendChild(advBody);
        container.appendChild(details);

        return normalized;
    }

    function updateVariantDistribution(container, variants, api) {
        const pcts = api.computeVariantPercentages(variants);
        const segs = container.querySelectorAll?.('.variant-dist-seg') || [];
        segs.forEach((seg, idx) => {
            if (pcts[idx] !== undefined) seg.style.width = `${pcts[idx]}%`;
        });
        const readouts = container.querySelectorAll?.('.variant-pct-value') || [];
        readouts.forEach((el, idx) => {
            if (variants[idx] && pcts[idx] !== undefined) {
                el.textContent = `${variants[idx].weight} (${pcts[idx]}%)`;
            }
        });
        updateVariantAdvancedJson(container, variants, api);
    }

    function updateVariantAdvancedJson(container, variants, api) {
        const pre = container.querySelector?.('.loot-json-preview');
        if (pre) pre.textContent = JSON.stringify(variants, null, 2);
        const raw = container.querySelector?.('.loot-raw-textarea');
        if (raw && api?.formatVariantLines) raw.value = api.formatVariantLines(variants);
    }

    const api = Object.freeze({
        renderMobLootEditor,
        renderResourceVariantsEditor,
        openItemPicker,
        closeItemPicker,
        isItemPickerOpen,
    });

    global.ViccsLootEditor = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
