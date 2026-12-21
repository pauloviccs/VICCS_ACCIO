// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Player Shop UI App
// Arquivo: ui/shop/app.js
// ═══════════════════════════════════════════════════════════════

(function (global) {
    'use strict';

    const shellEl = document.getElementById('shop-shell');
    const inspEl = document.getElementById('shop-inspector');
    const dividerEl = document.getElementById('shop-divider');
    const titleEl = document.getElementById('shop-title');
    const npcSubEl = document.getElementById('shop-npc-sub');
    const testBadgeEl = document.getElementById('shop-test-badge');
    const balancePillEl = document.getElementById('shop-balance-pill');
    const balanceValEl = document.getElementById('shop-balance-val');
    const speechBarEl = document.getElementById('shop-speech-bar');
    const speechSpeakerEl = document.getElementById('shop-speech-speaker');
    const speechTextEl = document.getElementById('shop-speech-text');
    const searchEl = document.getElementById('inp-shop-search');
    const categoryEl = document.getElementById('sel-shop-category');
    const catalogEl = document.getElementById('shop-catalog-list');
    const inspEmptyEl = document.getElementById('shop-inspector-empty');
    const inspBodyEl = document.getElementById('shop-inspector-body');
    const inspIconEl = document.getElementById('insp-icon');
    const inspCategoryEl = document.getElementById('insp-category');
    const inspNameEl = document.getElementById('insp-name');
    const inspDescEl = document.getElementById('insp-desc');
    const inspStockEl = document.getElementById('insp-stock');
    const inspOwnedEl = document.getElementById('insp-owned');
    const inspBuyEl = document.getElementById('insp-buy-price');
    const inspSellEl = document.getElementById('insp-sell-price');
    const qtyInputEl = document.getElementById('inp-trade-qty');
    const btnBuyEl = document.getElementById('btn-trade-buy');
    const btnSellEl = document.getElementById('btn-trade-sell');

    let shopData = null;
    let activeMode = 'buy'; // 'buy' | 'sell' | 'all'
    let selectedOfferId = null;
    let tradeQty = 1;
    let tradeInFlight = false;
    let tradeInFlightKind = null;
    let tradeUnlockTimer = null;

    function setTradeInFlight(active, kind = null) {
        tradeInFlight = Boolean(active);
        tradeInFlightKind = tradeInFlight ? kind : null;
        if (tradeUnlockTimer) {
            clearTimeout(tradeUnlockTimer);
            tradeUnlockTimer = null;
        }
        if (tradeInFlight) {
            tradeUnlockTimer = setTimeout(() => {
                tradeInFlight = false;
                tradeInFlightKind = null;
                tradeUnlockTimer = null;
                renderInspector();
            }, 10000);
        }
    }

    function emitToClient(eventName, payload) {
        try {
            if (typeof global.callEvent === 'function') {
                global.callEvent(eventName, JSON.stringify(payload || {}));
            }
        } catch (_) { }
    }

    if (global.ViccsOrnaments) {
        global.ViccsOrnaments.injectFrameCorners?.(shellEl);
        global.ViccsOrnaments.injectFrameCorners?.(inspEl);
        if (dividerEl) dividerEl.appendChild(global.ViccsOrnaments.createDivider());
        global.ViccsOrnaments.enhanceSelects?.();
    }

    function setSpeech(text, tone = 'neutral') {
        if (!speechTextEl || !speechBarEl) return;
        const npcName = String(shopData?.npcName || 'Comerciante');
        if (speechSpeakerEl) speechSpeakerEl.textContent = `${npcName} diz:`;
        speechTextEl.textContent = String(text || '');
        speechBarEl.classList.remove('tone-thanks', 'tone-error');
        if (tone === 'thanks') {
            void speechBarEl.offsetWidth;
            speechBarEl.classList.add('tone-thanks');
        } else if (tone === 'error') {
            speechBarEl.classList.add('tone-error');
        }
    }

    function pulseBalance() {
        if (!balancePillEl) return;
        balancePillEl.classList.remove('is-pulse');
        void balancePillEl.offsetWidth;
        balancePillEl.classList.add('is-pulse');
        setTimeout(() => balancePillEl?.classList?.remove?.('is-pulse'), 450);
    }

    function getFilteredOffers() {
        const offers = Array.isArray(shopData?.offers) ? shopData.offers : [];
        const q = String(searchEl?.value || '').trim().toLowerCase();
        const cat = String(categoryEl?.value || 'all').toLowerCase();

        return offers.filter((offer) => {
            if (activeMode === 'buy' && (offer.buyPrice === null || offer.buyPrice === undefined)) return false;
            if (activeMode === 'sell' && (offer.sellPrice === null || offer.sellPrice === undefined)) return false;
            if (cat !== 'all' && String(offer.category || 'Miscellaneous').toLowerCase() !== cat) return false;
            if (!q) return true;
            return (
                String(offer.label || '').toLowerCase().includes(q)
                || String(offer.item || '').toLowerCase().includes(q)
                || String(offer.category || '').toLowerCase().includes(q)
            );
        });
    }

    function populateCategoryFilter() {
        if (!categoryEl) return;
        const offers = Array.isArray(shopData?.offers) ? shopData.offers : [];
        const cats = [...new Set(offers.map((o) => String(o.category || 'Miscellaneous')))].sort();
        const prev = categoryEl.value || 'all';
        categoryEl.textContent = '';
        const allOpt = document.createElement('option');
        allOpt.value = 'all';
        allOpt.textContent = `Todas as categorias (${offers.length})`;
        categoryEl.appendChild(allOpt);
        for (const c of cats) {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            categoryEl.appendChild(opt);
        }
        categoryEl.value = cats.includes(prev) ? prev : 'all';
        global.ViccsOrnaments?.enhanceSelects?.();
    }

    function renderInspector() {
        const offers = Array.isArray(shopData?.offers) ? shopData.offers : [];
        const offer = offers.find((o) => o.id === selectedOfferId) || null;
        if (!offer) {
            inspEmptyEl?.classList?.remove?.('hidden');
            inspBodyEl?.classList?.add?.('hidden');
            return;
        }
        inspEmptyEl?.classList?.add?.('hidden');
        inspBodyEl?.classList?.remove?.('hidden');

        if (inspIconEl) inspIconEl.src = offer.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';
        if (inspCategoryEl) inspCategoryEl.textContent = String(offer.category || 'Diversos').toUpperCase();
        if (inspNameEl) inspNameEl.textContent = String(offer.label || offer.item);
        if (inspDescEl) inspDescEl.textContent = String(offer.description || 'Item mágico negociável neste estabelecimento.');
        if (inspStockEl) {
            inspStockEl.textContent = offer.stock === null || offer.stock === undefined
                ? 'Ilimitado'
                : (Number(offer.stock) <= 0 ? 'Esgotado (0)' : `${offer.stock} un.`);
        }
        if (inspOwnedEl) inspOwnedEl.textContent = `${Number(offer.ownedCount || 0)}x`;
        if (inspBuyEl) inspBuyEl.textContent = offer.buyPrice !== null && offer.buyPrice !== undefined ? `${offer.buyPrice} G` : 'Não vende';
        if (inspSellEl) inspSellEl.textContent = offer.sellPrice !== null && offer.sellPrice !== undefined ? `${offer.sellPrice} G` : 'Não compra';

        const maxQty = Math.max(1, Number(offer.maxQuantity) || 20);
        tradeQty = Math.max(1, Math.min(maxQty, Math.trunc(Number(qtyInputEl?.value) || tradeQty || 1)));
        if (qtyInputEl) {
            qtyInputEl.max = String(maxQty);
            qtyInputEl.value = String(tradeQty);
        }

        const balance = Number(shopData?.balance || 0);
        const ownedCount = Math.max(0, Number(offer.ownedCount || 0));
        const hasBuyPrice = offer.buyPrice !== null && offer.buyPrice !== undefined;
        const hasSellPrice = offer.sellPrice !== null && offer.sellPrice !== undefined;
        const hasStock = offer.stock === null || offer.stock === undefined || Number(offer.stock) >= tradeQty;
        const hasFunds = balance >= Number(offer.buyPrice || 0) * tradeQty;
        const canBuy = hasBuyPrice && hasStock && hasFunds && !tradeInFlight;
        const canSell = hasSellPrice && ownedCount >= tradeQty && !tradeInFlight;

        if (btnBuyEl) {
            btnBuyEl.classList.toggle('hidden', !hasBuyPrice);
            btnBuyEl.disabled = !canBuy;
            if (tradeInFlight && tradeInFlightKind === 'buy') {
                btnBuyEl.textContent = 'Processando compra...';
                btnBuyEl.title = 'Aguardando confirmação do servidor';
            } else if (!hasStock) {
                btnBuyEl.textContent = 'Estoque insuficiente';
                btnBuyEl.title = `Disponível: ${Number(offer.stock || 0)}x`;
            } else if (!hasFunds) {
                btnBuyEl.textContent = `Galeões insuficientes • ${Number(offer.buyPrice || 0) * tradeQty} G`;
                btnBuyEl.title = `Saldo atual: ${balance} G`;
            } else {
                btnBuyEl.textContent = `Comprar ${tradeQty}x • ${Number(offer.buyPrice || 0) * tradeQty} Galeões`;
                btnBuyEl.title = '';
            }
        }
        if (btnSellEl) {
            btnSellEl.classList.toggle('hidden', !hasSellPrice);
            btnSellEl.disabled = !canSell;
            if (tradeInFlight && tradeInFlightKind === 'sell') {
                btnSellEl.textContent = 'Processando venda...';
                btnSellEl.title = 'Aguardando confirmação do servidor';
            } else if (ownedCount <= 0) {
                btnSellEl.textContent = 'Sem este item na mochila (0x)';
                btnSellEl.title = 'Você não possui este item na mochila para vender.';
            } else if (ownedCount < tradeQty) {
                btnSellEl.textContent = `Quantidade insuficiente (tem ${ownedCount}x)`;
                btnSellEl.title = `Você tem ${ownedCount}x, mas selecionou ${tradeQty}x.`;
            } else {
                btnSellEl.textContent = `Vender ${tradeQty}x • +${Number(offer.sellPrice || 0) * tradeQty} Galeões`;
                btnSellEl.title = '';
            }
        }
    }

    function renderCatalog() {
        if (!catalogEl) return;
        const filtered = getFilteredOffers();
        if (!selectedOfferId || !filtered.some((o) => o.id === selectedOfferId)) {
            selectedOfferId = filtered[0]?.id || null;
        }
        catalogEl.textContent = '';

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'inspector-empty';
            empty.textContent = activeMode === 'sell'
                ? 'Este comerciante não está comprando itens nesta categoria.'
                : 'Nenhuma oferta encontrada nesta busca.';
            catalogEl.appendChild(empty);
            renderInspector();
            return;
        }

        for (const offer of filtered) {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `offer-card ${offer.id === selectedOfferId ? 'is-selected' : ''}`.trim();

            const top = document.createElement('div');
            top.className = 'offer-card-top';

            const img = document.createElement('img');
            img.className = 'offer-icon';
            img.src = offer.icon || 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png';
            img.alt = '';

            const meta = document.createElement('div');
            meta.className = 'offer-meta';
            const title = document.createElement('strong');
            title.className = 'offer-title';
            title.textContent = String(offer.label || offer.item);
            const sub = document.createElement('span');
            sub.className = 'offer-sub';
            const stockTxt = offer.stock === null || offer.stock === undefined ? 'Estoque ∞' : `Est.: ${offer.stock}`;
            sub.textContent = `${stockTxt} • Mochila: ${Number(offer.ownedCount || 0)}`;
            meta.append(title, sub);
            top.append(img, meta);

            const prices = document.createElement('div');
            prices.className = 'offer-prices';
            if (offer.buyPrice !== null && offer.buyPrice !== undefined) {
                const p = document.createElement('span');
                p.className = 'price-tag buy';
                p.innerHTML = `Compra: <strong>${offer.buyPrice} G</strong>`;
                prices.appendChild(p);
            }
            if (offer.sellPrice !== null && offer.sellPrice !== undefined) {
                const p = document.createElement('span');
                p.className = 'price-tag sell';
                p.innerHTML = `Vende: <strong>${offer.sellPrice} G</strong>`;
                prices.appendChild(p);
            }

            card.append(top, prices);
            card.addEventListener('click', () => {
                selectedOfferId = offer.id;
                tradeQty = 1;
                if (qtyInputEl) qtyInputEl.value = '1';
                renderCatalog();
            });
            catalogEl.appendChild(card);
        }

        renderInspector();
    }

    function applyShopState(data) {
        setTradeInFlight(false);
        const prevBalance = shopData?.balance;
        shopData = data || {};
        if (shopData.house) {
            document.documentElement.setAttribute('data-house-theme', String(shopData.house).toLowerCase());
        }
        if (titleEl) titleEl.textContent = String(shopData.label || 'Loja Arcana');
        if (npcSubEl) npcSubEl.textContent = [shopData.npcName, shopData.npcTitle].filter(Boolean).join(' • ') || 'Comerciante';
        if (testBadgeEl) testBadgeEl.classList.toggle('hidden', !shopData.testMode);
        if (balanceValEl) balanceValEl.textContent = String(Number(shopData.balance || 0));
        if (prevBalance !== undefined && prevBalance !== shopData.balance) {
            pulseBalance();
        }
        let speechText = shopData.speech || shopData.greeting || 'Bem-vindo(a)!';
        const last = shopData.lastTrade;
        if (last && last.kind === 'sell' && Number(last.total) > 0) {
            speechText = `${speechText} (+${Number(last.total)} G)`;
        }
        setSpeech(speechText, shopData.speechTone || 'neutral');
        populateCategoryFilter();
        renderCatalog();
    }

    for (const tabBtn of document.querySelectorAll('.mode-tab')) {
        tabBtn.addEventListener('click', () => {
            activeMode = tabBtn.getAttribute('data-mode') || 'buy';
            for (const b of document.querySelectorAll('.mode-tab')) {
                b.classList.toggle('is-active', b === tabBtn);
            }
            renderCatalog();
        });
    }

    searchEl?.addEventListener('input', () => renderCatalog());
    categoryEl?.addEventListener('change', () => renderCatalog());

    document.getElementById('btn-qty-dec')?.addEventListener('click', () => {
        tradeQty = Math.max(1, tradeQty - 1);
        if (qtyInputEl) qtyInputEl.value = String(tradeQty);
        renderInspector();
    });
    document.getElementById('btn-qty-inc')?.addEventListener('click', () => {
        const offer = (shopData?.offers || []).find((o) => o.id === selectedOfferId);
        const maxQty = Math.max(1, Number(offer?.maxQuantity) || 20);
        tradeQty = Math.min(maxQty, tradeQty + 1);
        if (qtyInputEl) qtyInputEl.value = String(tradeQty);
        renderInspector();
    });
    document.getElementById('btn-qty-max')?.addEventListener('click', () => {
        const offer = (shopData?.offers || []).find((o) => o.id === selectedOfferId);
        if (!offer) return;
        const maxLimit = Math.max(1, Number(offer.maxQuantity) || 20);
        if (activeMode === 'sell' && Number(offer.ownedCount || 0) > 0) {
            tradeQty = Math.min(maxLimit, Number(offer.ownedCount));
        } else if (offer.buyPrice > 0) {
            const afford = Math.max(1, Math.floor(Number(shopData?.balance || 0) / Number(offer.buyPrice)));
            const stockCap = offer.stock === null || offer.stock === undefined ? maxLimit : Math.max(1, Number(offer.stock));
            tradeQty = Math.max(1, Math.min(maxLimit, afford, stockCap));
        } else {
            tradeQty = Math.max(1, Math.min(maxLimit, Number(offer.ownedCount) || 1));
        }
        if (qtyInputEl) qtyInputEl.value = String(tradeQty);
        renderInspector();
    });
    qtyInputEl?.addEventListener('input', () => renderInspector());

    btnBuyEl?.addEventListener('click', () => {
        if (!selectedOfferId || !shopData?.shopId || tradeInFlight) return;
        setTradeInFlight(true, 'buy');
        renderInspector();
        emitToClient('viccs:builder:shop:buy', {
            shopId: shopData.shopId,
            offerId: selectedOfferId,
            quantity: tradeQty,
        });
    });

    btnSellEl?.addEventListener('click', () => {
        if (!selectedOfferId || !shopData?.shopId || tradeInFlight) return;
        const offer = (shopData?.offers || []).find((o) => o.id === selectedOfferId);
        if (!offer || offer.sellPrice === null || offer.sellPrice === undefined) {
            setSpeech('Este comerciante não compra este item.', 'error');
            return;
        }
        if (Number(offer.ownedCount || 0) < tradeQty) {
            setSpeech(`Você tem ${Number(offer.ownedCount || 0)}x na mochila, mas selecionou ${tradeQty}x.`, 'error');
            return;
        }
        setTradeInFlight(true, 'sell');
        renderInspector();
        emitToClient('viccs:builder:shop:sell', {
            shopId: shopData.shopId,
            offerId: selectedOfferId,
            quantity: tradeQty,
        });
    });

    document.getElementById('btn-shop-close')?.addEventListener('click', () => emitToClient('viccs:builder:shop:cancel', {}));

    window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
            ev.preventDefault();
            emitToClient('viccs:builder:shop:cancel', {});
        }
    });

    window.addEventListener('viccs:builder:shop:state', (ev) => applyShopState(ev?.detail || {}));
    window.addEventListener('viccs:builder:shop:error', (ev) => {
        setTradeInFlight(false);
        renderInspector();
        setSpeech(ev?.detail?.message || 'Não foi possível concluir a troca.', 'error');
    });
    window.addEventListener('viccs:builder:theme', (ev) => {
        if (ev?.detail?.theme) document.documentElement.setAttribute('data-house-theme', ev.detail.theme);
    });

    emitToClient('viccs:builder:shop:ready', {});
})(typeof globalThis !== 'undefined' ? globalThis : this);

