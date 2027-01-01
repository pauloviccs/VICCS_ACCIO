// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Interface Presencial do Baú de Gringottes
// Character-bound storage · Atomic transfer · Idempotency key
// Arquivo: ui/gringottes/app.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(function (root) {
    const ITEMS_BASE_URL = 'fw://resources/viccs-ui/ui/assets/hl/items/';
    const FALLBACK_ITEM_ICON = `${ITEMS_BASE_URL}item-generic.png`;

    const CATEGORY_LABELS = Object.freeze({
        all: 'Todos',
        currency: 'Moedas',
        consumable: 'Consumíveis',
        ingredient: 'Ingredientes',
        equipment: 'Equipamentos',
        book: 'Livros',
        material: 'Materiais',
        quest: 'Missão',
        tool: 'Ferramentas',
        other: 'Outros',
    });

    const ICON_RULES = Object.freeze([
        { test: /ls_axe|machad/, url: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_axe.png' },
        { test: /ls_pickaxe|picaret/, url: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_pickaxe.png' },
        { test: /ls_sickle|foic/, url: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_sickle.png' },
        { test: /gringottes_vault_key|chave.*cofre/, file: 'UI_T_Quest_KeyOfAdmittance.png' },
        { test: /galleon|galeao|galeão|sickle|sicle|knut|nuque|gold|coin|moeda/, file: 'galleons.png' },
        { test: /apprentice.*wand|varinha/, file: 'apprentice-wand.png' },
        { test: /butterbeer|cerveja/, file: 'butterbeer.png' },
        { test: /cauldron.*cake|bolo/, file: 'cauldron-cake.png' },
        { test: /cauldron|caldeirao|caldeirão/, file: 'pewter-cauldron.png' },
        { test: /chocolate.*frog|sapo/, file: 'chocolate-frog.png' },
        { test: /cabbage|repolho/, file: 'chomping-cabbage.jpg' },
        { test: /pasty|pastel/, file: 'cornish-pasty.png' },
        { test: /fertilis|adubo/, file: 'fertiliser.png' },
        { test: /horklump/, file: 'horklump-juice.png' },
        { test: /lacewing/, file: 'lacewing-flies.png' },
        { test: /leech|sanguessuga/, file: 'leech-juice.png' },
        { test: /bag|expander|bolsa|mochila/, file: 'magic-bag-expander.png' },
        { test: /mallowsweet|malva/, file: 'mallowsweet.png' },
        { test: /mandrake|mandragora|mandrágora/, file: 'mandrake.jpg' },
        { test: /moonstone|pedra.*lua/, file: 'moonstone.png' },
        { test: /portkey|portal/, file: 'portkey-hogsmeade.png' },
        { test: /pumpkin|abobora|abóbora/, file: 'pumpkin-juice.png' },
        { test: /robe|veste|capa/, file: 'school-robe.png' },
        { test: /spellbook|livro|grimorio|grimório/, file: 'spellbook-y1.png' },
        { test: /spring.*water|water|agua|água/, file: 'spring-water-flask.png' },
        { test: /tentacula/, file: 'venomous-tentacula.jpg' },
        { test: /ashwinder/, file: 'ashwinder-eggs.png' },
    ]);

    function generateIdempotencyKey() {
        const ts = Date.now();
        const rand = Math.random().toString(36).slice(2, 10);
        return `op_${ts}_${rand}`;
    }

    function safeInt(value, fallback = 0) {
        const num = Number(value);
        if (!Number.isFinite(num)) return fallback;
        return Math.max(0, Math.trunc(num));
    }

    function normalizeCategory(rawCat) {
        const clean = String(rawCat || '').trim().toLowerCase();
        if (!clean) return 'other';
        if (clean.includes('coin') || clean.includes('curr') || clean.includes('moed') || clean.includes('gold') || clean.includes('gale')) return 'currency';
        if (clean.includes('consum') || clean.includes('food') || clean.includes('drink') || clean.includes('potion') || clean.includes('poc')) return 'consumable';
        if (clean.includes('ingred') || clean.includes('herb') || clean.includes('plant')) return 'ingredient';
        if (clean.includes('equip') || clean.includes('gear') || clean.includes('wand') || clean.includes('robe') || clean.includes('armor') || clean.includes('weapon')) return 'equipment';
        if (clean.includes('book') || clean.includes('scroll') || clean.includes('livro') || clean.includes('spell')) return 'book';
        if (clean.includes('mat') || clean.includes('ore') || clean.includes('wood') || clean.includes('recurso')) return 'material';
        if (clean.includes('quest') || clean.includes('miss')) return 'quest';
        if (clean.includes('ferrament') || clean.includes('tool') || clean.includes('machad') || clean.includes('picaret') || clean.includes('foic')) return 'tool';
        return CATEGORY_LABELS[clean] ? clean : 'other';
    }

    function resolveItemIcon(item) {
        const rawIcon = String(item?.icon || item?.iconUrl || '').trim();
        if (rawIcon.startsWith('fw://') || rawIcon.startsWith('https://') || rawIcon.startsWith('http://') || rawIcon.startsWith('../')) {
            return rawIcon;
        }
        const hay = `${item?.itemCode || ''} ${item?.code || ''} ${item?.itemId || ''} ${item?.id || ''} ${item?.name || ''} ${item?.label || ''} ${rawIcon}`.toLowerCase();
        for (const rule of ICON_RULES) {
            if (rule.test.test(hay)) return rule.url || `${ITEMS_BASE_URL}${rule.file}`;
        }
        return FALLBACK_ITEM_ICON;
    }

    function normalizeItem(raw, source, index) {
        if (!raw || typeof raw !== 'object') return null;
        const serverKey = String(raw.itemKey ?? raw.key ?? '').trim();
        const variation = String(raw.variation ?? '').trim();
        const sourceType = String(raw.source || 'custom').trim().toLowerCase() === 'native' ? 'native' : 'custom';
        const itemId = String(raw.itemId ?? raw.id ?? raw.code ?? raw.itemCode ?? raw.name ?? `item_${index}`).trim();
        const itemCode = String(raw.itemCode ?? raw.code ?? raw.sku ?? itemId).trim();
        const name = String(raw.label ?? raw.name ?? raw.metadata?.label ?? raw.title ?? itemCode).trim() || 'Item';
        const category = normalizeCategory(raw.category ?? raw.metadata?.category ?? raw.type ?? raw.kind);
        const categoryLabel = String(raw.categoryLabel || CATEGORY_LABELS[category] || 'Outros');
        const quantity = Math.max(1, safeInt(raw.quantity ?? raw.qty ?? raw.count ?? raw.amount ?? 1, 1));
        const slotIndex = Number.isInteger(Number(raw.slotIndex ?? raw.slot)) ? Number(raw.slotIndex ?? raw.slot) : null;
        return {
            key: `${source}:${serverKey || itemId}:${slotIndex !== null ? slotIndex : index}`,
            serverKey,
            source,
            sourceType,
            variation,
            id: itemId,
            itemId,
            itemCode,
            name,
            category,
            categoryLabel,
            quantity,
            stackable: raw.stackable !== undefined ? Boolean(raw.stackable) : quantity > 1,
            slotIndex,
            icon: resolveItemIcon(raw),
            description: String(raw.description || '').trim(),
        };
    }

    function normalizeState(raw) {
        const outer = raw && typeof raw === 'object' ? raw : {};
        const src = outer.state && typeof outer.state === 'object' ? outer.state : outer;
        const vault = src.vault && typeof src.vault === 'object' ? src.vault : {};
        const account = src.account && typeof src.account === 'object' ? src.account : {};
        const expSrc = (src.expansion && typeof src.expansion === 'object')
            ? src.expansion
            : (vault.expansion && typeof vault.expansion === 'object' ? vault.expansion : {});

        let opened = false;
        if (typeof src.opened === 'boolean') opened = src.opened;
        else if (typeof vault.opened === 'boolean') opened = vault.opened;
        else if (typeof account.opened === 'boolean') opened = account.opened;
        else if (typeof src.accountOpened === 'boolean') opened = src.accountOpened;
        else opened = Boolean(vault.isOpen || vault.exists || account.vaultOpened);

        const rawVaultItems = Array.isArray(src.vaultItems)
            ? src.vaultItems
            : (Array.isArray(vault.items) ? vault.items : (Array.isArray(src.items) ? src.items : []));
        const rawBackpackItems = Array.isArray(src.backpackItems)
            ? src.backpackItems
            : (Array.isArray(src.inventoryItems)
                ? src.inventoryItems
                : (Array.isArray(src.inventory)
                    ? src.inventory
                    : (Array.isArray(src.backpack) ? src.backpack : [])));

        const vaultItems = rawVaultItems.map((it, idx) => normalizeItem(it, 'vault', idx)).filter(Boolean);
        const backpackItems = rawBackpackItems.map((it, idx) => normalizeItem(it, 'backpack', idx)).filter(Boolean);

        const base = safeInt(src.baseCapacity ?? vault.baseCapacity ?? vault.base ?? vault.baseSlots ?? src.baseSlots ?? 300, 300);
        const levelBonus = safeInt(src.levelBonus ?? vault.levelBonus ?? 0, 0);
        const addSlots = safeInt(src.expansionSize ?? expSrc.size ?? expSrc.slots ?? expSrc.addSlots ?? expSrc.slotsPerExpansion ?? expSrc.step ?? 100, 100);
        const bought = safeInt(src.expansionsPurchased ?? expSrc.bought ?? expSrc.expansionsBought ?? vault.expansionsPurchased ?? vault.expansions ?? 0, 0);
        const expansionBonus = safeInt(src.expansionBonus ?? vault.expansionBonus ?? (bought * (addSlots > 0 ? addSlots : 100)), 0);
        const totalRaw = src.total ?? vault.total ?? vault.capacity ?? vault.maxSlots ?? src.capacity ?? src.maxSlots;
        const total = totalRaw !== undefined && totalRaw !== null && Number.isFinite(Number(totalRaw))
            ? Math.max(0, Math.trunc(Number(totalRaw)))
            : (base + levelBonus + expansionBonus);
        const usedRaw = src.used ?? vault.used ?? vault.usedSlots ?? src.usedSlots;
        const used = usedRaw !== undefined && usedRaw !== null && Number.isFinite(Number(usedRaw))
            ? Math.max(0, Math.trunc(Number(usedRaw)))
            : vaultItems.length;

        const rawPrice = src.priceCrystals ?? expSrc.priceCrystals ?? expSrc.price;
        const priceCrystals = rawPrice !== undefined && rawPrice !== null && Number.isFinite(Number(rawPrice))
            ? Math.max(0, Math.trunc(Number(rawPrice)))
            : 0;
        const maxExpansionsRaw = src.maxPurchases ?? expSrc.maxPurchases ?? expSrc.max ?? expSrc.maxExpansions;
        const maxExpansions = maxExpansionsRaw !== undefined && maxExpansionsRaw !== null && Number.isFinite(Number(maxExpansionsRaw))
            ? Math.max(0, Math.trunc(Number(maxExpansionsRaw)))
            : null;
        const atCap = Boolean(expSrc.atCap) || (maxExpansions !== null && maxExpansions > 0 && bought >= maxExpansions);
        const explicitCanExpand = expSrc.canExpand !== undefined
            ? Boolean(expSrc.canExpand)
            : (src.expansionAvailable !== undefined ? Boolean(src.expansionAvailable) : undefined);
        const canExpand = explicitCanExpand !== undefined
            ? explicitCanExpand
            : (opened && !atCap && priceCrystals > 0 && (maxExpansions === null || maxExpansions > 0));

        let hasKey = true;
        if (typeof src.hasKey === 'boolean') hasKey = src.hasKey;
        else if (typeof vault.hasKey === 'boolean') hasKey = vault.hasKey;
        else if (typeof outer.hasKey === 'boolean') hasKey = outer.hasKey;

        return {
            opened,
            hasKey,
            characterName: String(src.characterName ?? account.characterName ?? '').trim(),
            accountNumber: String(src.accountNumber ?? account.number ?? vault.accountNumber ?? '').trim(),
            used,
            total,
            base,
            levelBonus,
            expansionBonus,
            vaultItems,
            backpackItems,
            expansion: {
                addSlots: addSlots > 0 ? addSlots : 100,
                priceCrystals,
                bought,
                max: maxExpansions,
                atCap,
                canExpand: opened && canExpand && !atCap && priceCrystals > 0,
                reason: String(expSrc.reason || '').trim(),
            },
        };
    }

    function filterAndSortItems(items, opts = {}) {
        const query = String(opts.search || '').trim().toLowerCase();
        const category = String(opts.category || 'all').trim().toLowerCase();
        const sortBy = String(opts.sort || 'name').trim().toLowerCase();

        const filtered = (Array.isArray(items) ? items : []).filter((item) => {
            if (category && category !== 'all' && item.category !== category) return false;
            if (query) {
                const hay = `${item.name} ${item.categoryLabel} ${item.itemCode}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });

        filtered.sort((a, b) => {
            if (sortBy === 'quantity') {
                if (b.quantity !== a.quantity) return b.quantity - a.quantity;
                return a.name.localeCompare(b.name, 'pt-BR');
            }
            if (sortBy === 'category') {
                const cmp = a.categoryLabel.localeCompare(b.categoryLabel, 'pt-BR');
                if (cmp !== 0) return cmp;
                return a.name.localeCompare(b.name, 'pt-BR');
            }
            return a.name.localeCompare(b.name, 'pt-BR');
        });
        return filtered;
    }

    function createController(options = {}) {
        const emitEvent = typeof options.emit === 'function'
            ? options.emit
            : ((eventName, payload) => {
                if (typeof root.callEvent === 'function') {
                    root.callEvent(eventName, JSON.stringify(payload || {}));
                }
            });
        const doc = options.document || (typeof document !== 'undefined' ? document : null);
        const keyGen = typeof options.generateKey === 'function' ? options.generateKey : generateIdempotencyKey;

        const state = {
            open: false,
            data: normalizeState({}),
            search: '',
            category: 'all',
            sort: 'name',
            feedback: null, // { tone: 'success'|'error'|'warning', text }
            selectedItem: null, // { source, item }
            selectedQty: 1,
            inFlightKey: null,
            dragging: null,
        };

        const els = {};

        function q(id) {
            return doc ? doc.getElementById(id) : null;
        }

        function bindElements() {
            if (!doc) return;
            els.overlay = q('gringottes-overlay');
            els.identity = q('gr-identity');
            els.headerVault = q('gr-header-vault');
            els.capacityBox = els.headerVault?.querySelector?.('.gr-capacity-box') || null;
            els.capacityText = q('gr-capacity-text');
            els.capacityBar = q('gr-capacity-bar');
            els.capacityFill = q('gr-capacity-fill');
            els.capacityBreakdown = q('gr-capacity-breakdown');
            els.expandBtn = q('gr-expand-btn');
            els.expandLabel = q('gr-expand-label');
            els.expandSub = q('gr-expand-sub');
            els.refreshBtn = q('gr-refresh-btn');
            els.closeBtn = q('gr-close-btn');
            els.feedback = q('gr-feedback');
            els.ritualView = q('gr-ritual-view');
            els.openAccountBtn = q('gr-open-account-btn');
            els.vaultView = q('gr-vault-view');
            els.searchInput = q('gr-search-input');
            els.categoryFilters = q('gr-category-filters');
            els.sortSelect = q('gr-sort-select');
            els.backpackPanel = q('gr-backpack-panel');
            els.backpackCount = q('gr-backpack-count');
            els.fullBanner = q('gr-full-banner');
            els.backpackList = q('gr-backpack-list');
            els.vaultPanel = q('gr-vault-panel');
            els.vaultCount = q('gr-vault-count');
            els.vaultList = q('gr-vault-list');
            els.qtyBar = q('gr-qty-bar');
            els.qtyIcon = q('gr-qty-icon');
            els.qtyName = q('gr-qty-name');
            els.qtyAvail = q('gr-qty-avail');
            els.qtyOne = q('gr-qty-one');
            els.qtyDec = q('gr-qty-dec');
            els.qtyInput = q('gr-qty-input');
            els.qtyInc = q('gr-qty-inc');
            els.qtyAll = q('gr-qty-all');
            els.qtyConfirm = q('gr-qty-confirm');
            els.qtyCancel = q('gr-qty-cancel');
        }

        function setFeedback(tone, text) {
            const msg = String(text || '').trim();
            state.feedback = msg ? { tone: tone || 'info', text: msg } : null;
            renderFeedback();
        }

        function renderFeedback() {
            if (!els.feedback) return;
            if (!state.feedback || !state.feedback.text) {
                els.feedback.classList.add('hidden');
                els.feedback.classList.remove('is-success', 'is-error', 'is-warning');
                els.feedback.textContent = '';
                return;
            }
            els.feedback.classList.remove('hidden', 'is-success', 'is-error', 'is-warning');
            if (state.feedback.tone === 'success') els.feedback.classList.add('is-success');
            else if (state.feedback.tone === 'error') els.feedback.classList.add('is-error');
            else if (state.feedback.tone === 'warning') els.feedback.classList.add('is-warning');
            els.feedback.textContent = state.feedback.text;
        }

        function makeEl(tag, className, text) {
            const node = doc.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined && text !== null) node.textContent = String(text);
            return node;
        }

        function isVaultFull() {
            return state.data.total > 0 && state.data.used >= state.data.total;
        }

        function matchesSameItem(a, b) {
            if (!a || !b) return false;
            if (a.serverKey && b.serverKey) return a.serverKey === b.serverKey;
            return a.itemId === b.itemId && (a.variation || '') === (b.variation || '');
        }

        function canStackIntoVault(item) {
            return state.data.vaultItems.some((v) => matchesSameItem(v, item) || (item.itemCode && !item.serverKey && !v.serverKey && v.itemCode === item.itemCode));
        }

        function clampSelectedQty(val) {
            const max = state.selectedItem ? state.selectedItem.item.quantity : 1;
            const n = Math.trunc(Number(val));
            if (!Number.isFinite(n) || n < 1) return 1;
            return Math.min(max, n);
        }

        function clearSelection() {
            state.selectedItem = null;
            state.selectedQty = 1;
        }

        function emitTransfer(action, item, quantity) {
            const qty = Math.max(1, Math.min(item.quantity, Math.trunc(Number(quantity) || 1)));
            const idempotencyKey = keyGen();
            state.inFlightKey = idempotencyKey;
            const realKey = item.serverKey || item.itemId;
            const payload = {
                key: realKey,
                itemKey: realKey,
                itemId: item.itemId,
                itemCode: item.itemCode,
                variation: item.variation || '',
                slotIndex: item.slotIndex,
                quantity: qty,
                idempotencyKey,
            };
            const eventName = action === 'deposit' ? 'gringottes:deposit' : 'gringottes:withdraw';
            emitEvent(eventName, payload);
            return payload;
        }

        function emitOpenAccount() {
            const idempotencyKey = keyGen();
            state.inFlightKey = idempotencyKey;
            const payload = { idempotencyKey };
            emitEvent('gringottes:openAccount', payload);
            return payload;
        }

        function emitBuyExpansion() {
            if (!state.data.expansion.canExpand) return null;
            const idempotencyKey = keyGen();
            state.inFlightKey = idempotencyKey;
            const payload = { idempotencyKey };
            emitEvent('gringottes:buyExpansion', payload);
            return payload;
        }

        function renderHeader() {
            const d = state.data;
            if (els.identity) {
                const parts = [];
                if (d.characterName) parts.push(d.characterName);
                if (d.accountNumber) {
                    parts.push(d.accountNumber.startsWith('#') ? d.accountNumber : `#${d.accountNumber}`);
                }
                els.identity.textContent = parts.length > 0
                    ? parts.join(' · ')
                    : 'Cofre pessoal vinculado ao personagem';
            }

            if (els.headerVault) {
                els.headerVault.classList.toggle('hidden', !d.opened);
            }
            if (!d.opened) return;

            const pct = d.total > 0 ? Math.max(0, Math.min(100, Math.round((d.used / d.total) * 100))) : 0;
            const full = isVaultFull();
            if (els.capacityText) {
                els.capacityText.textContent = `${d.used} / ${d.total} espaços`;
            }
            if (els.capacityBar) {
                els.capacityBar.setAttribute('aria-valuenow', String(d.used));
                els.capacityBar.setAttribute('aria-valuemax', String(Math.max(1, d.total)));
            }
            if (els.capacityFill) {
                els.capacityFill.style.width = `${pct}%`;
            }
            if (els.capacityBox) {
                els.capacityBox.classList.toggle('is-full', full);
            }
            if (els.capacityBreakdown) {
                els.capacityBreakdown.textContent = `Base ${d.base} + Nível +${d.levelBonus} + Expansões +${d.expansionBonus}`;
            }

            const exp = d.expansion;
            if (els.expandLabel) {
                els.expandLabel.textContent = `Expandir Cofre (+${exp.addSlots})`;
            }
            if (els.expandSub) {
                if (exp.atCap) {
                    els.expandSub.textContent = 'Teto máximo atingido';
                } else if (exp.priceCrystals <= 0) {
                    els.expandSub.textContent = 'Aguardando precificação';
                } else {
                    els.expandSub.textContent = `${exp.priceCrystals} Cristais`;
                }
            }
            if (els.expandBtn) {
                els.expandBtn.disabled = !exp.canExpand;
                els.expandBtn.title = exp.reason || (exp.priceCrystals <= 0 ? 'Aguardando precificação em Cristais' : '');
            }
        }

        function renderCategoryFilters() {
            if (!els.categoryFilters) return;
            const present = new Set(['all']);
            for (const item of state.data.backpackItems) present.add(item.category);
            for (const item of state.data.vaultItems) present.add(item.category);
            const ordered = ['all', 'currency', 'consumable', 'ingredient', 'equipment', 'book', 'material', 'quest', 'tool', 'other']
                .filter((cat) => present.has(cat));

            const nodes = ordered.map((cat) => {
                const active = state.category === cat;
                const btn = makeEl('button', `gr-filter-chip${active ? ' is-active' : ''}`, CATEGORY_LABELS[cat] || cat);
                btn.type = 'button';
                btn.setAttribute('data-gr-category', cat);
                btn.setAttribute('aria-pressed', active ? 'true' : 'false');
                btn.addEventListener('click', () => {
                    state.category = cat;
                    renderVaultLists();
                    renderCategoryFilters();
                });
                return btn;
            });
            els.categoryFilters.replaceChildren(...nodes);
        }

        function buildItemCard(item, source) {
            const isSelected = Boolean(state.selectedItem && state.selectedItem.source === source && state.selectedItem.item.key === item.key);
            const card = makeEl('article', `gr-item-card${isSelected ? ' is-selected' : ''}`);
            card.setAttribute('draggable', 'true');
            card.setAttribute('data-gr-item-key', item.key);
            card.setAttribute('data-gr-item-id', item.itemId);
            card.setAttribute('data-gr-source', source);

            const top = makeEl('div', 'gr-item-top');
            const iconFrame = makeEl('div', 'gr-item-icon-frame');
            const img = makeEl('img', 'gr-item-icon');
            img.src = item.icon;
            img.alt = item.name;
            img.addEventListener('error', () => {
                if (img.src !== FALLBACK_ITEM_ICON) img.src = FALLBACK_ITEM_ICON;
            });
            iconFrame.appendChild(img);

            const info = makeEl('div', 'gr-item-info');
            info.append(
                makeEl('div', 'gr-item-name', item.name),
                makeEl('div', 'gr-item-cat', item.categoryLabel),
            );
            top.append(iconFrame, info);

            const bottom = makeEl('div', 'gr-item-bottom');
            bottom.appendChild(makeEl('span', 'gr-item-qty', `x${item.quantity}`));

            const action = source === 'backpack' ? 'deposit' : 'withdraw';
            const btnLabel = action === 'deposit' ? 'Depositar' : 'Retirar';
            const blockedFull = action === 'deposit' && isVaultFull() && !canStackIntoVault(item);

            const actBtn = makeEl('button', 'gr-item-action', btnLabel);
            actBtn.type = 'button';
            actBtn.setAttribute('data-gr-transfer', action);
            actBtn.addEventListener('click', (ev) => {
                ev.stopPropagation?.();
                if (blockedFull) {
                    setFeedback('warning', `Cofre cheio (${state.data.used} / ${state.data.total} espaços). Retire itens ou expanda o cofre.`);
                    return;
                }
                if (item.quantity > 1) {
                    state.selectedItem = { source, item };
                    state.selectedQty = item.quantity;
                    renderQtyBar();
                    renderVaultLists();
                } else {
                    clearSelection();
                    renderQtyBar();
                    emitTransfer(action, item, 1);
                }
            });
            bottom.appendChild(actBtn);
            card.append(top, bottom);

            card.addEventListener('click', () => {
                if (item.quantity > 1) {
                    state.selectedItem = { source, item };
                    state.selectedQty = Math.min(item.quantity, state.selectedQty || 1);
                    renderQtyBar();
                    renderVaultLists();
                }
            });

            card.addEventListener('dragstart', (ev) => {
                state.dragging = { source, item };
                card.classList.add('is-dragging');
                if (ev.dataTransfer && typeof ev.dataTransfer.setData === 'function') {
                    ev.dataTransfer.setData('application/json', JSON.stringify({
                        source,
                        key: item.serverKey || item.key,
                        itemKey: item.serverKey || '',
                        itemId: item.itemId,
                        itemCode: item.itemCode,
                        variation: item.variation || '',
                        slotIndex: item.slotIndex,
                        quantity: item.quantity,
                    }));
                    ev.dataTransfer.effectAllowed = 'move';
                }
            });
            card.addEventListener('dragend', () => {
                state.dragging = null;
                card.classList.remove('is-dragging');
                els.backpackPanel?.classList?.remove('is-drop-active');
                els.vaultPanel?.classList?.remove('is-drop-active');
            });

            return card;
        }

        function renderEmptyNode(text, attrValue) {
            const empty = makeEl('div', 'gr-empty-state', text);
            empty.setAttribute('data-gr-empty', attrValue);
            return empty;
        }

        function renderVaultLists() {
            const d = state.data;
            const filterOpts = { search: state.search, category: state.category, sort: state.sort };
            const bpFiltered = filterAndSortItems(d.backpackItems, filterOpts);
            const vaultFiltered = filterAndSortItems(d.vaultItems, filterOpts);

            if (els.backpackCount) {
                els.backpackCount.textContent = `${d.backpackItems.length} ${d.backpackItems.length === 1 ? 'item' : 'itens'}`;
            }
            if (els.vaultCount) {
                els.vaultCount.textContent = `${d.used} / ${d.total}`;
            }
            if (els.fullBanner) {
                const full = isVaultFull();
                els.fullBanner.classList.toggle('hidden', !full);
                if (full) {
                    els.fullBanner.textContent = `Cofre cheio (${d.used} / ${d.total} espaços). Retire itens ou expanda a capacidade.`;
                }
            }

            if (els.backpackList) {
                if (d.backpackItems.length === 0) {
                    els.backpackList.replaceChildren(renderEmptyNode('Sua mochila está vazia.', 'backpack'));
                } else if (bpFiltered.length === 0) {
                    els.backpackList.replaceChildren(renderEmptyNode('Nenhum item da mochila corresponde ao filtro.', 'backpack-filtered'));
                } else {
                    els.backpackList.replaceChildren(...bpFiltered.map((it) => buildItemCard(it, 'backpack')));
                }
            }

            if (els.vaultList) {
                if (d.vaultItems.length === 0) {
                    els.vaultList.replaceChildren(renderEmptyNode('Seu cofre está vazio. Deposite itens da mochila.', 'vault'));
                } else if (vaultFiltered.length === 0) {
                    els.vaultList.replaceChildren(renderEmptyNode('Nenhum item do cofre corresponde ao filtro.', 'vault-filtered'));
                } else {
                    els.vaultList.replaceChildren(...vaultFiltered.map((it) => buildItemCard(it, 'vault')));
                }
            }
        }

        function renderQtyBar() {
            if (!els.qtyBar) return;
            if (!state.selectedItem || !state.data.opened) {
                els.qtyBar.classList.add('hidden');
                return;
            }
            const { source, item } = state.selectedItem;
            const actionLabel = source === 'backpack' ? 'Depositar' : 'Retirar';
            state.selectedQty = clampSelectedQty(state.selectedQty);

            els.qtyBar.classList.remove('hidden');
            if (els.qtyIcon) els.qtyIcon.src = item.icon;
            if (els.qtyName) els.qtyName.textContent = item.name;
            if (els.qtyAvail) els.qtyAvail.textContent = `Disponível: ${item.quantity}`;
            if (els.qtyInput) {
                els.qtyInput.max = String(item.quantity);
                els.qtyInput.value = String(state.selectedQty);
            }
            if (els.qtyConfirm) {
                els.qtyConfirm.textContent = `${actionLabel} ${state.selectedQty}`;
            }
        }

        function render() {
            if (!els.overlay) return;
            els.overlay.classList.toggle('hidden', !state.open);
            if (!state.open) return;

            renderHeader();
            renderFeedback();

            if (els.ritualView) els.ritualView.classList.toggle('hidden', state.data.opened);
            if (els.vaultView) els.vaultView.classList.toggle('hidden', !state.data.opened);

            if (state.data.opened) {
                renderCategoryFilters();
                renderVaultLists();
                renderQtyBar();
            } else {
                clearSelection();
                renderQtyBar();
            }
        }

        function handleDrop(targetSource, ev) {
            ev?.preventDefault?.();
            els.backpackPanel?.classList?.remove('is-drop-active');
            els.vaultPanel?.classList?.remove('is-drop-active');

            let drag = state.dragging;
            state.dragging = null;
            if (!drag && ev?.dataTransfer && typeof ev.dataTransfer.getData === 'function') {
                try {
                    const parsed = JSON.parse(ev.dataTransfer.getData('application/json') || 'null');
                    if (parsed && parsed.source && (parsed.itemKey || parsed.key || parsed.itemId)) {
                        const list = parsed.source === 'backpack' ? state.data.backpackItems : state.data.vaultItems;
                        const found = (parsed.itemKey
                            ? list.find((it) => it.serverKey === String(parsed.itemKey))
                            : null)
                            || (parsed.key ? list.find((it) => it.key === String(parsed.key) || it.serverKey === String(parsed.key)) : null)
                            || list.find((it) => it.itemId === String(parsed.itemId) && (it.variation || '') === String(parsed.variation || ''));
                        if (found) drag = { source: parsed.source, item: found };
                    }
                } catch (_) { }
            }
            if (!drag || drag.source === targetSource) return null;

            const action = targetSource === 'vault' ? 'deposit' : 'withdraw';
            if (action === 'deposit' && isVaultFull() && !canStackIntoVault(drag.item)) {
                setFeedback('warning', `Cofre cheio (${state.data.used} / ${state.data.total} espaços). Retire itens ou expanda o cofre.`);
                return null;
            }
            const qty = (state.selectedItem && state.selectedItem.item.key === drag.item.key)
                ? clampSelectedQty(state.selectedQty)
                : drag.item.quantity;
            clearSelection();
            renderQtyBar();
            return emitTransfer(action, drag.item, qty);
        }

        function wireDropzone(panel, targetSource) {
            if (!panel) return;
            panel.addEventListener('dragover', (ev) => {
                if (state.dragging && state.dragging.source === targetSource) return;
                ev.preventDefault?.();
                panel.classList.add('is-drop-active');
            });
            panel.addEventListener('dragleave', () => {
                panel.classList.remove('is-drop-active');
            });
            panel.addEventListener('drop', (ev) => handleDrop(targetSource, ev));
        }

        function bindEvents() {
            if (!doc) return;
            els.openAccountBtn?.addEventListener('click', () => emitOpenAccount());
            els.expandBtn?.addEventListener('click', () => emitBuyExpansion());
            els.refreshBtn?.addEventListener('click', () => emitEvent('gringottes:getState', { readOnly: false }));
            els.closeBtn?.addEventListener('click', () => emitEvent('gringottes:close', {}));

            els.searchInput?.addEventListener('input', (ev) => {
                state.search = String(ev?.target?.value ?? els.searchInput.value ?? '');
                renderVaultLists();
            });
            els.sortSelect?.addEventListener('change', (ev) => {
                state.sort = String(ev?.target?.value ?? els.sortSelect.value ?? 'name');
                renderVaultLists();
            });

            els.qtyOne?.addEventListener('click', () => { state.selectedQty = 1; renderQtyBar(); });
            els.qtyDec?.addEventListener('click', () => { state.selectedQty = clampSelectedQty(state.selectedQty - 1); renderQtyBar(); });
            els.qtyInc?.addEventListener('click', () => { state.selectedQty = clampSelectedQty(state.selectedQty + 1); renderQtyBar(); });
            els.qtyAll?.addEventListener('click', () => {
                state.selectedQty = state.selectedItem ? state.selectedItem.item.quantity : 1;
                renderQtyBar();
            });
            els.qtyInput?.addEventListener('input', (ev) => {
                state.selectedQty = clampSelectedQty(ev?.target?.value ?? els.qtyInput.value);
                if (els.qtyConfirm && state.selectedItem) {
                    const actionLabel = state.selectedItem.source === 'backpack' ? 'Depositar' : 'Retirar';
                    els.qtyConfirm.textContent = `${actionLabel} ${state.selectedQty}`;
                }
            });
            els.qtyConfirm?.addEventListener('click', () => {
                if (!state.selectedItem) return;
                const { source, item } = state.selectedItem;
                const action = source === 'backpack' ? 'deposit' : 'withdraw';
                const qty = clampSelectedQty(state.selectedQty);
                clearSelection();
                renderQtyBar();
                emitTransfer(action, item, qty);
            });
            els.qtyCancel?.addEventListener('click', () => {
                clearSelection();
                renderQtyBar();
                renderVaultLists();
            });

            wireDropzone(els.backpackPanel, 'backpack');
            wireDropzone(els.vaultPanel, 'vault');
        }

        const VAULT_KEY_REQUIRED_MSG = 'Você precisa portar a Chave do Cofre para operar seu baú. Retire a Chave do Cofre com o banqueiro de Gringottes.';

        function extractCode(raw) {
            if (!raw || typeof raw !== 'object') return '';
            const inner = raw.state && typeof raw.state === 'object' ? raw.state : raw;
            return String(raw.code || inner.code || '').trim();
        }

        function open(payload) {
            state.open = true;
            state.data = normalizeState(payload);
            const code = extractCode(payload).toLowerCase();
            if ((state.data.opened && state.data.hasKey === false) || code === 'vault_key_required') {
                state.feedback = { tone: 'warning', text: VAULT_KEY_REQUIRED_MSG };
            } else {
                state.feedback = null;
            }
            clearSelection();
            render();
        }

        function applyState(payload) {
            state.data = normalizeState(payload);
            state.inFlightKey = null;
            const code = extractCode(payload).toLowerCase();
            if ((state.data.opened && state.data.hasKey === false) || code === 'vault_key_required') {
                state.feedback = { tone: 'warning', text: VAULT_KEY_REQUIRED_MSG };
            } else if (state.feedback && state.feedback.text === VAULT_KEY_REQUIRED_MSG && state.data.hasKey !== false) {
                state.feedback = null;
            }
            if (state.selectedItem) {
                const list = state.selectedItem.source === 'backpack' ? state.data.backpackItems : state.data.vaultItems;
                const updated = list.find((it) => matchesSameItem(it, state.selectedItem.item));
                if (updated) state.selectedItem = { source: state.selectedItem.source, item: updated };
                else clearSelection();
            }
            render();
        }

        function applyResult(raw) {
            const res = raw && typeof raw === 'object' ? raw : {};
            state.inFlightKey = null;
            if (res.state && typeof res.state === 'object') {
                state.data = normalizeState(res.state);
            }
            if (res.ok) {
                setFeedback('success', res.message || 'Operação concluída com segurança em Gringottes.');
            } else {
                const code = String(res.code || '').trim();
                if (code.toLowerCase() === 'vault_key_required') {
                    setFeedback('warning', res.reason || res.message || VAULT_KEY_REQUIRED_MSG);
                } else {
                    const reason = res.reason || res.message || res.error || 'Operação recusada pelo banco de Gringottes.';
                    const fullMsg = code ? `${reason} (${code})` : reason;
                    const isFull = /cheio|full|capac|space|espac/i.test(`${code} ${reason}`);
                    setFeedback(isFull ? 'warning' : 'error', fullMsg);
                }
            }
            render();
        }

        function close() {
            state.open = false;
            state.inFlightKey = null;
            state.dragging = null;
            clearSelection();
            render();
        }

        bindElements();
        bindEvents();

        return {
            state,
            open,
            applyState,
            applyResult,
            close,
            render,
            emitOpenAccount,
            emitBuyExpansion,
            emitTransfer,
            handleDrop,
        };
    }

    const api = Object.freeze({
        FALLBACK_ITEM_ICON,
        CATEGORY_LABELS,
        generateIdempotencyKey,
        resolveItemIcon,
        normalizeState,
        filterAndSortItems,
        createController,
    });

    if (root && typeof root === 'object') {
        root.ViccsGringottesModal = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }

    // Boot automático no navegador (CEF)
    if (typeof document !== 'undefined' && typeof document.getElementById === 'function' && document.getElementById('gringottes-overlay')) {
        const ctrl = createController();
        root.__viccsGringottesController = ctrl;

        const parseMsg = (raw) => {
            if (raw && typeof raw === 'object') return raw;
            try { return JSON.parse(String(raw || '{}')); } catch (_) { return {}; }
        };

        const onClientEvent = (eventName, handler) => {
            if (typeof handler !== 'function') return;
            if (typeof root.addEventListener === 'function') {
                try {
                    root.addEventListener(eventName, (ev) => {
                        const detail = ev && ev.detail !== undefined ? ev.detail : ev;
                        handler(detail);
                    });
                    return;
                } catch (_) { }
            }
            if (root.hmp && typeof root.hmp.on === 'function') {
                try {
                    root.hmp.on(eventName, handler);
                    return;
                } catch (_) { }
            }
            if (root.Web && typeof root.Web.on === 'function') {
                try {
                    root.Web.on(eventName, handler);
                } catch (_) { }
            }
        };

        onClientEvent('viccs:gringottes:open', (raw) => ctrl.open(parseMsg(raw)));
        onClientEvent('viccs:gringottes:state', (raw) => ctrl.applyState(parseMsg(raw)));
        onClientEvent('viccs:gringottes:result', (raw) => ctrl.applyResult(parseMsg(raw)));
        onClientEvent('viccs:gringottes:close', () => ctrl.close());
        onClientEvent('viccs:ui:theme', (raw) => {
            const house = String(parseMsg(raw).house || '').trim().toLowerCase();
            if (['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].includes(house)) {
                document.documentElement?.setAttribute?.('data-house-theme', house);
            }
        });

        if (typeof root.addEventListener === 'function') {
            root.addEventListener('keydown', (ev) => {
                if (!ctrl.state.open) return;
                if (ev.key === 'Escape') {
                    ev.preventDefault?.();
                    if (typeof root.callEvent === 'function') {
                        root.callEvent('gringottes:close', '{}');
                    }
                }
            });
        }

        if (typeof root.callEvent === 'function') {
            root.callEvent('gringottes:ready', '{}');
        }
    }
}(typeof window !== 'undefined' ? window : globalThis));
