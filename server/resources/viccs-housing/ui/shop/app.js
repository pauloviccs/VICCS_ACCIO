// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Mercado de Mobílias · Hogsmeade (Housing Shop UI)
// Arquivo: server/resources/viccs-housing/ui/shop/app.js
// ═══════════════════════════════════════════════════════════════

'use strict';

(function (root) {
    const GALLEON_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png';
    const CRYSTAL_ICON = 'fw://resources/viccs-ui/ui/assets/hl/items/moonstone.png';
    const FALLBACK_FURNITURE_ICON = '../assets/hl/UI_T_SancFurniture.png';

    const DEFAULT_SHOP_ITEMS = Object.freeze([
        {
            id: 'bed_oak_canopy',
            label: 'Cama Dosel de Carvalho',
            description: 'Luxuosa cama de carvalho maciço com cortinas encantadas.',
            rarity: 'legendary',
            origin: 'shop',
            priceGalleons: 1200,
            sellBackPrice: 600,
            functionalTag: 'rest',
            advantageValue: 15,
            advantageLabel: 'Descanso +Mana máx. 15%',
            advantageTone: 'study',
            icon: '../assets/hl/UI_T_SancFurniture.png',
        },
        {
            id: 'bench_alchemy',
            label: 'Bancada de Alquimia',
            description: 'Estação de preparo em madeira tratada com frascos e balança de latão.',
            rarity: 'uncommon',
            origin: 'shop',
            priceGalleons: 2450,
            sellBackPrice: 1225,
            functionalTag: 'alchemy',
            advantageValue: 10,
            advantageLabel: 'Poções +Velocidade 10%',
            advantageTone: 'potion',
            icon: '../assets/hl/UI_T_PotionsCategory.png',
        },
        {
            id: 'armchair_burgundy_velvet',
            label: 'Poltrona Veludo Bordô',
            description: 'Poltrona estofada em veludo bordô de Hogsmeade para descanso rápido.',
            rarity: 'rare',
            origin: 'shop',
            priceGalleons: 680,
            sellBackPrice: 340,
            functionalTag: 'comfort',
            advantageValue: 12,
            advantageLabel: 'Conforto +Vigor 12%',
            advantageTone: 'comfort',
            icon: '../assets/hl/UI_T_SancFurnitureChairs.png',
        },
        {
            id: 'bookshelf_arcane',
            label: 'Estante Arcana',
            description: 'Estante alta de livros raros e artefatos de estudo silencioso.',
            rarity: 'common',
            origin: 'shop',
            priceGalleons: 1800,
            sellBackPrice: 900,
            functionalTag: 'study',
            advantageValue: 8,
            advantageLabel: 'Estudo +XP 8%',
            advantageTone: 'study',
            icon: '../assets/hl/UI_T_SancWallHangings.png',
        },
        {
            id: 'chandelier_gold',
            label: 'Lustre Dourado',
            description: 'Lustre de velas flutuantes em bronze dourado para iluminar salões.',
            rarity: 'arcane',
            origin: 'shop',
            priceGalleons: 950,
            sellBackPrice: 475,
            functionalTag: 'ambient',
            advantageValue: 10,
            advantageLabel: 'Ambiente +10%',
            advantageTone: 'ambient',
            icon: '../assets/hl/UI_T_SancLights.png',
        },
        {
            id: 'chest_cedar',
            label: 'Baú de Cedro',
            description: 'Baú reforçado com dobradiças rúnicas para expandir o armazenamento da casa.',
            rarity: 'uncommon',
            origin: 'shop',
            priceGalleons: 1100,
            sellBackPrice: 550,
            functionalTag: 'storage',
            storageBonus: 20,
            advantageValue: 20,
            advantageLabel: 'Armazém +20 Slots',
            advantageTone: 'storage',
            icon: '../assets/hl/UI_T_Chests.png',
        },
    ]);

    const DEFAULT_CARPENTRY_HOOKS = Object.freeze([
        {
            id: 'ls_wooden_bench_t1',
            itemId: 'ls_wooden_bench_t1',
            label: 'Banco de Madeira',
            description: 'Banco rústico de freixo para dois lugares. Fabricado na Marcenaria de Hogwarts (T1).',
            tier: 1,
            rarity: 'common',
            origin: 'lifeskill',
            priceGalleons: 55,
            sellBackPrice: 22,
            advantageLabel: 'Craft na Oficina · Tier 1',
            advantageTone: 'craft',
            status: 'coming_soon',
            statusLabel: 'Em breve / Craft na oficina',
            integrationAvailable: false,
            icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Biome_Bench_01.png',
        },
        {
            id: 'ls_study_chair_t2',
            itemId: 'ls_study_chair_t2',
            label: 'Poltrona de Estudo',
            description: 'Poltrona confortável de carvalho com acabamento de couro (T2).',
            tier: 2,
            rarity: 'uncommon',
            origin: 'lifeskill',
            priceGalleons: 120,
            sellBackPrice: 48,
            advantageLabel: 'Craft na Oficina · Tier 2',
            advantageTone: 'craft',
            status: 'coming_soon',
            statusLabel: 'Em breve / Craft na oficina',
            integrationAvailable: false,
            icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_ArmChair_01_Potnr.png',
        },
        {
            id: 'ls_herb_shelf_t3',
            itemId: 'ls_herb_shelf_t3',
            label: 'Estante de Ervas e Caldeirões',
            description: 'Prateleira de parede em madeira de teixo ideal para ingredientes e frascos (T3).',
            tier: 3,
            rarity: 'rare',
            origin: 'lifeskill',
            priceGalleons: 280,
            sellBackPrice: 112,
            advantageLabel: 'Craft na Oficina · Tier 3',
            advantageTone: 'craft',
            status: 'coming_soon',
            statusLabel: 'Em breve / Craft na oficina',
            integrationAvailable: false,
            icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Sanc_BooksAndCauldronsShelve_Wall.png',
        },
        {
            id: 'ls_master_workbench_t4',
            itemId: 'ls_master_workbench_t4',
            label: 'Bancada Nobre de Artesão',
            description: 'Bancada esculpida em sabugueiro antigo e teixo. Especialização T4 de Marcenaria.',
            tier: 4,
            rarity: 'arcane',
            origin: 'lifeskill',
            priceGalleons: 620,
            sellBackPrice: 248,
            advantageLabel: 'Craft na Oficina · Tier 4',
            advantageTone: 'craft',
            status: 'coming_soon',
            statusLabel: 'Em breve / Craft na oficina',
            integrationAvailable: false,
            icon: 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/UI_T_Sanc_MaterialRefiner.png',
        },
    ]);

    const state = {
        tab: 'buy',
        houseId: '',
        galleons: 14850,
        crystals: 0,
        shopItems: [...DEFAULT_SHOP_ITEMS],
        ownedItems: [],
        carpentryItems: [...DEFAULT_CARPENTRY_HOOKS],
        selectedId: DEFAULT_SHOP_ITEMS[0].id,
        quantity: 1,
        busy: false,
    };

    let toastTimer = null;

    function formatNumber(n) {
        const val = Math.max(0, Math.trunc(Number(n) || 0));
        return val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }

    function formatGalleons(n) {
        const val = Math.max(0, Math.trunc(Number(n) || 0));
        return `${formatNumber(val)} ${val === 1 ? 'Galeão' : 'Galeões'}`;
    }

    function formatCrystals(n) {
        const val = Math.max(0, Math.trunc(Number(n) || 0));
        return `${formatNumber(val)} ${val === 1 ? 'Cristal' : 'Cristais'}`;
    }

    function buildIdempotencyKey(prefix) {
        return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }

    function emitToServer(eventName, payload) {
        if (typeof root.callEvent === 'function') {
            root.callEvent(eventName, JSON.stringify(payload || {}));
            return true;
        }
        return false;
    }

    function showToast(message, tone = 'info') {
        const el = document.getElementById('hshop-toast');
        if (!el) return;
        el.textContent = String(message || '');
        el.className = `hshop-toast tone-${tone}`;
        el.hidden = false;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.hidden = true; }, 3400);
    }

    function getActiveList() {
        if (state.tab === 'sell') {
            return state.ownedItems.filter((it) => String(it.origin || '').toLowerCase() !== 'cosmetic');
        }
        if (state.tab === 'craft') {
            return state.carpentryItems;
        }
        return state.shopItems;
    }

    function getSelectedItem() {
        const list = getActiveList();
        return list.find((it) => String(it.id || it.itemId) === String(state.selectedId)) || list[0] || null;
    }

    function inferTone(item) {
        if (item.advantageTone) return item.advantageTone;
        const tag = String(item.functionalTag || item.origin || '').toLowerCase();
        if (tag.includes('potion') || tag.includes('alchemy')) return 'potion';
        if (tag.includes('comfort') || tag.includes('vigor')) return 'comfort';
        if (tag.includes('study') || tag.includes('rest')) return 'study';
        if (tag.includes('ambient') || tag.includes('light')) return 'ambient';
        if (tag.includes('storage') || tag.includes('chest')) return 'storage';
        if (tag.includes('lifeskill') || tag.includes('craft')) return 'craft';
        return 'decor';
    }

    function getAdvantageText(item) {
        if (item.advantageLabel) return item.advantageLabel;
        if (String(item.origin || '').toLowerCase() === 'cosmetic') return 'Cosmético · Sem bônus';
        if (String(item.origin || '').toLowerCase() === 'lifeskill') return item.statusLabel || 'Em breve / Craft na oficina';
        return 'Decoração da Residência';
    }

    function isCosmetic(item) {
        return String(item?.origin || '').toLowerCase() === 'cosmetic';
    }

    function getUnitPrice(item) {
        if (!item) return 0;
        if (state.tab === 'sell') {
            if (item.sellBackPrice !== undefined) return Math.max(0, Math.trunc(Number(item.sellBackPrice) || 0));
            return Math.floor(Math.max(0, Number(item.priceGalleons || 0)) * 0.5);
        }
        if (isCosmetic(item)) return Math.max(0, Math.trunc(Number(item.priceCrystals || 0)));
        return Math.max(0, Math.trunc(Number(item.priceGalleons || item.buyPrice || 0)));
    }

    function maxQtyFor(item) {
        if (!item) return 1;
        if (state.tab === 'sell') return Math.max(1, Math.min(20, Math.trunc(Number(item.quantity || 1))));
        if (state.tab === 'craft') return 1;
        return 20;
    }

    function renderHeader() {
        const galEl = document.getElementById('hshop-galleons-value');
        if (galEl) galEl.textContent = formatGalleons(state.galleons).toUpperCase();
    }

    function renderTabs() {
        const tabs = document.querySelectorAll('.hshop-tab');
        tabs.forEach((btn) => {
            const active = btn.dataset.tab === state.tab;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
    }

    function renderGrid() {
        const grid = document.getElementById('hshop-grid');
        const empty = document.getElementById('hshop-empty');
        const emptyText = document.getElementById('hshop-empty-text');
        if (!grid || !empty) return;

        const list = getActiveList();
        grid.innerHTML = '';

        if (!list.length) {
            grid.hidden = true;
            empty.hidden = false;
            if (emptyText) {
                emptyText.textContent = state.tab === 'sell'
                    ? 'Nenhum móvel elegível no armazém da residência para venda. (Cosméticos nunca podem ser vendidos por Galeões.)'
                    : 'Nenhum móvel disponível nesta aba no momento.';
            }
            return;
        }

        grid.hidden = false;
        empty.hidden = true;

        const selected = getSelectedItem();
        if (selected) state.selectedId = String(selected.id || selected.itemId);

        for (const item of list) {
            const id = String(item.id || item.itemId);
            const isSel = id === String(state.selectedId);
            const cosmetic = isCosmetic(item);
            const unit = getUnitPrice(item);

            const card = document.createElement('article');
            card.className = `hshop-card${isSel ? ' is-selected' : ''}`;
            card.dataset.rarity = String(item.rarity || 'common').toLowerCase();
            card.dataset.origin = String(item.origin || 'shop').toLowerCase();
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');

            if (state.tab === 'sell' && item.quantity > 1) {
                const badge = document.createElement('span');
                badge.className = 'hshop-card-badge';
                badge.textContent = `x${item.quantity}`;
                card.appendChild(badge);
            } else if (state.tab === 'craft') {
                const badge = document.createElement('span');
                badge.className = 'hshop-card-badge';
                badge.textContent = item.integrationAvailable ? 'PRONTO' : 'EM BREVE';
                card.appendChild(badge);
            } else if (cosmetic) {
                const badge = document.createElement('span');
                badge.className = 'hshop-card-badge';
                badge.textContent = 'COSMÉTICO';
                card.appendChild(badge);
            }

            const stage = document.createElement('div');
            stage.className = 'hshop-card-stage';
            const ped = document.createElement('div');
            ped.className = 'hshop-card-pedestal';
            const img = document.createElement('img');
            img.className = 'hshop-card-img';
            img.src = item.icon || FALLBACK_FURNITURE_ICON;
            img.alt = item.label || id;
            img.onerror = () => { img.onerror = null; img.src = FALLBACK_FURNITURE_ICON; };
            stage.appendChild(ped);
            stage.appendChild(img);
            card.appendChild(stage);

            const name = document.createElement('h3');
            name.className = 'hshop-card-name';
            name.textContent = item.label || id;
            card.appendChild(name);

            const price = document.createElement('div');
            price.className = `hshop-card-price${cosmetic ? ' is-crystal' : ''}`;
            const coin = document.createElement('img');
            coin.src = cosmetic ? CRYSTAL_ICON : GALLEON_ICON;
            coin.alt = '';
            const priceText = document.createElement('span');
            if (state.tab === 'craft') {
                priceText.textContent = item.integrationAvailable ? 'Oficina (Craft)' : 'Via Marcenaria';
            } else {
                priceText.textContent = cosmetic ? formatCrystals(unit) : formatGalleons(unit);
            }
            price.appendChild(coin);
            price.appendChild(priceText);
            card.appendChild(price);

            const pill = document.createElement('span');
            pill.className = `hshop-advantage-pill tone-${inferTone(item)}`;
            pill.textContent = getAdvantageText(item);
            card.appendChild(pill);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `hshop-card-btn${state.tab === 'sell' ? ' is-sell' : ''}`;
            if (state.tab === 'sell') {
                btn.textContent = 'VENDER';
            } else if (state.tab === 'craft') {
                btn.textContent = item.integrationAvailable ? 'IMPORTAR' : 'EM BREVE';
                btn.disabled = !item.integrationAvailable;
            } else {
                btn.textContent = 'COMPRAR';
            }
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                state.selectedId = id;
                state.quantity = 1;
                renderAll();
                if (!btn.disabled && state.tab !== 'craft') {
                    // Destaca no resumo; compra/venda direta só se já estava selecionado
                    if (isSel) handleConfirm();
                }
            });
            card.appendChild(btn);

            const selectCard = () => {
                state.selectedId = id;
                state.quantity = 1;
                renderAll();
            };
            card.addEventListener('click', selectCard);
            card.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    selectCard();
                }
            });

            grid.appendChild(card);
        }
    }

    function renderSummary() {
        const titleEl = document.getElementById('hshop-summary-title');
        const imgEl = document.getElementById('hshop-preview-img');
        const nameEl = document.getElementById('hshop-selected-name');
        const copyEl = document.getElementById('hshop-selected-copy');
        const metaEl = document.getElementById('hshop-selected-meta');
        const qtyRow = document.getElementById('hshop-qty-row');
        const qtyVal = document.getElementById('hshop-qty-value');
        const minusBtn = document.getElementById('hshop-qty-minus');
        const plusBtn = document.getElementById('hshop-qty-plus');
        const totalLabel = document.getElementById('hshop-total-label');
        const totalIcon = document.getElementById('hshop-total-icon');
        const totalValue = document.getElementById('hshop-total-value');
        const deliveryText = document.getElementById('hshop-delivery-text');
        const confirmBtn = document.getElementById('hshop-confirm-btn');
        const confirmLabel = document.getElementById('hshop-confirm-label');

        const item = getSelectedItem();

        if (titleEl) {
            titleEl.textContent = state.tab === 'sell'
                ? 'RESUMO DA VENDA'
                : state.tab === 'craft'
                    ? 'OFICINA DE MARCENARIA'
                    : 'RESUMO DA COMPRA';
        }

        if (!item) {
            if (imgEl) imgEl.src = FALLBACK_FURNITURE_ICON;
            if (nameEl) nameEl.textContent = 'Nenhum item selecionado';
            if (copyEl) copyEl.textContent = '';
            if (metaEl) metaEl.hidden = true;
            if (qtyVal) qtyVal.textContent = '0';
            if (totalValue) totalValue.textContent = '0 Galeões';
            if (confirmBtn) confirmBtn.disabled = true;
            return;
        }

        const cosmetic = isCosmetic(item);
        const maxQty = maxQtyFor(item);
        state.quantity = Math.max(1, Math.min(maxQty, state.quantity));
        const unit = getUnitPrice(item);
        const total = unit * state.quantity;

        if (imgEl) {
            imgEl.src = item.icon || FALLBACK_FURNITURE_ICON;
            imgEl.alt = item.label || item.id;
            imgEl.onerror = () => { imgEl.onerror = null; imgEl.src = FALLBACK_FURNITURE_ICON; };
        }
        if (nameEl) nameEl.textContent = item.label || item.id;
        if (copyEl) copyEl.textContent = item.description ? ` — ${item.description}` : '';

        if (metaEl) {
            metaEl.innerHTML = '';
            const chips = [];
            if (item.advantageLabel) chips.push(item.advantageLabel);
            if (cosmetic) chips.push('Somente Cristais · Sem bônus');
            if (state.tab === 'sell') chips.push('Recompra 50% em Galeões');
            if (state.tab === 'craft') chips.push(item.statusLabel || 'Em breve / Craft na oficina');
            if (chips.length) {
                metaEl.hidden = false;
                for (const txt of chips) {
                    const c = document.createElement('span');
                    c.className = 'hshop-meta-chip';
                    c.textContent = txt;
                    metaEl.appendChild(c);
                }
            } else {
                metaEl.hidden = true;
            }
        }

        if (qtyRow) qtyRow.hidden = state.tab === 'craft';
        if (qtyVal) qtyVal.textContent = String(state.quantity);
        if (minusBtn) minusBtn.disabled = state.quantity <= 1 || state.busy;
        if (plusBtn) plusBtn.disabled = state.quantity >= maxQty || state.busy;

        if (totalLabel) {
            totalLabel.textContent = state.tab === 'sell'
                ? 'Você recebe:'
                : state.tab === 'craft'
                    ? 'Custo na Loja:'
                    : 'Total:';
        }
        if (totalIcon) {
            totalIcon.src = cosmetic ? CRYSTAL_ICON : GALLEON_ICON;
        }
        if (totalValue) {
            totalValue.className = `hshop-total-value${cosmetic ? ' is-crystal' : ''}`;
            totalValue.textContent = state.tab === 'craft'
                ? (item.integrationAvailable ? 'Peça da Oficina' : 'Craft Futuro')
                : cosmetic
                    ? formatCrystals(total)
                    : formatGalleons(total);
        }

        if (deliveryText) {
            deliveryText.textContent = state.tab === 'sell'
                ? 'Valor creditado diretamente na sua conta em Galeões'
                : state.tab === 'craft'
                    ? 'Hook pronto para importar peças ls_* de viccs-lifeskills'
                    : 'Entrega direta no Armazém da Residência';
        }

        if (confirmBtn && confirmLabel) {
            if (state.tab === 'sell') {
                confirmLabel.textContent = 'CONFIRMAR VENDA';
                confirmBtn.disabled = state.busy;
            } else if (state.tab === 'craft') {
                confirmLabel.textContent = item.integrationAvailable ? 'IMPORTAR DA OFICINA' : 'EM BREVE NA OFICINA';
                confirmBtn.disabled = !item.integrationAvailable || state.busy;
            } else {
                confirmLabel.textContent = cosmetic ? 'CONFIRMAR (CRISTAIS)' : 'CONFIRMAR COMPRA';
                const canAfford = cosmetic ? state.crystals >= total : state.galleons >= total;
                confirmBtn.disabled = state.busy || !canAfford;
            }
        }
    }

    function renderAll() {
        renderHeader();
        renderTabs();
        renderGrid();
        renderSummary();
    }

    function handleConfirm() {
        const item = getSelectedItem();
        if (!item || state.busy) return;
        const itemId = String(item.id || item.itemId);

        if (state.tab === 'buy') {
            const currency = isCosmetic(item) ? 'crystals' : 'galleons';
            const total = getUnitPrice(item) * state.quantity;
            if (currency === 'galleons' && state.galleons < total) {
                showToast('Saldo insuficiente em Galeões.', 'error');
                return;
            }
            if (currency === 'crystals' && state.crystals < total) {
                showToast('Saldo insuficiente em Cristais.', 'error');
                return;
            }
            const payload = {
                houseId: state.houseId,
                itemId,
                quantity: state.quantity,
                currency,
                idempotencyKey: buildIdempotencyKey('hbuy'),
            };
            const sent = emitToServer('housing:shop:buy', payload);
            showToast(
                sent ? `Solicitando compra de ${item.label} x${state.quantity}...` : `Prévia: ${item.label} x${state.quantity} (${formatGalleons(total)})`,
                sent ? 'info' : 'success',
            );
            return;
        }

        if (state.tab === 'sell') {
            if (isCosmetic(item)) {
                showToast('Cosméticos nunca podem ser vendidos por Galeões.', 'error');
                return;
            }
            const payload = {
                houseId: state.houseId,
                itemId,
                quantity: state.quantity,
                idempotencyKey: buildIdempotencyKey('hsell'),
            };
            const sent = emitToServer('housing:shop:sell', payload);
            showToast(sent ? `Vendendo ${item.label} x${state.quantity}...` : 'Venda simulada na prévia.', 'info');
            return;
        }

        if (state.tab === 'craft') {
            if (!item.integrationAvailable) {
                showToast('Em breve / Craft na oficina de Marcenaria.', 'info');
                return;
            }
            const payload = {
                houseId: state.houseId,
                itemId,
                quantity: 1,
                idempotencyKey: buildIdempotencyKey('hcarp'),
            };
            emitToServer('housing:shop:importCraft', payload);
            showToast(`Importando ${item.label} da oficina...`, 'info');
        }
    }

    function applyState(next) {
        if (!next || typeof next !== 'object') return;
        if (next.houseId !== undefined) state.houseId = String(next.houseId || '');
        if (next.galleons !== undefined) state.galleons = Math.max(0, Math.trunc(Number(next.galleons) || 0));
        if (next.crystals !== undefined) state.crystals = Math.max(0, Math.trunc(Number(next.crystals) || 0));
        if (Array.isArray(next.shopItems)) state.shopItems = next.shopItems;
        if (Array.isArray(next.ownedItems)) state.ownedItems = next.ownedItems;
        if (Array.isArray(next.carpentryItems)) state.carpentryItems = next.carpentryItems;
        if (next.tab && ['buy', 'sell', 'craft'].includes(next.tab)) state.tab = next.tab;
        if (next.busy !== undefined) state.busy = Boolean(next.busy);
        if (next.toast?.message) showToast(next.toast.message, next.toast.tone || 'info');
        renderAll();
    }

    function bindEvents() {
        document.querySelectorAll('.hshop-tab').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.tab = btn.dataset.tab || 'buy';
                state.quantity = 1;
                const first = getActiveList()[0];
                state.selectedId = first ? String(first.id || first.itemId) : '';
                renderAll();
            });
        });

        document.getElementById('hshop-qty-minus')?.addEventListener('click', () => {
            if (state.quantity > 1) {
                state.quantity -= 1;
                renderSummary();
            }
        });

        document.getElementById('hshop-qty-plus')?.addEventListener('click', () => {
            const item = getSelectedItem();
            const max = maxQtyFor(item);
            if (state.quantity < max) {
                state.quantity += 1;
                renderSummary();
            }
        });

        document.getElementById('hshop-confirm-btn')?.addEventListener('click', handleConfirm);

        document.getElementById('hshop-close-btn')?.addEventListener('click', () => {
            emitToServer('housing:shop:close', { houseId: state.houseId });
        });

        document.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
                emitToServer('housing:shop:close', { houseId: state.houseId });
            }
        });

        root.addEventListener?.('message', (ev) => {
            const data = typeof ev.data === 'string'
                ? (() => { try { return JSON.parse(ev.data); } catch (_) { return null; } })()
                : ev.data;
            if (!data || typeof data !== 'object') return;
            if (data.type === 'housing:shop:state') applyState(data.payload || data);
            if (data.type === 'housing:shop:result') {
                state.busy = false;
                const r = data.payload || data;
                if (r.galleons !== undefined) state.galleons = Math.max(0, Math.trunc(Number(r.galleons) || 0));
                if (r.crystals !== undefined) state.crystals = Math.max(0, Math.trunc(Number(r.crystals) || 0));
                if (Array.isArray(r.ownedItems)) state.ownedItems = r.ownedItems;
                showToast(r.message || (r.ok ? 'Operação concluída.' : 'Operação recusada.'), r.ok ? 'success' : 'error');
                renderAll();
            }
        });
    }

    root.housingShop = {
        applyState,
        showToast,
        getState: () => ({ ...state }),
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            bindEvents();
            renderAll();
        });
    } else {
        bindEvents();
        renderAll();
    }
})(typeof window !== 'undefined' ? window : globalThis);
