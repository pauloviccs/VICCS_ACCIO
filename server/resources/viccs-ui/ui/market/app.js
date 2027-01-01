// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Interface do Mercado Global (Mercado Bruxo)
// Order Book · Escrow · Entregas Pendentes · Price Discovery
// Arquivo: ui/market/app.js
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
        return `mk_${ts}_${rand}`;
    }

    function safeInt(value, fallback = 0) {
        const num = Number(value);
        if (!Number.isFinite(num)) return fallback;
        return Math.max(0, Math.trunc(num));
    }

    function formatGalleons(value) {
        const n = safeInt(value, 0);
        return `${n} ${n === 1 ? 'Galeão' : 'Galeões'}`;
    }

    function formatRemainingTime(expiresAt, nowMs = Date.now()) {
        if (!expiresAt) return 'Sem prazo';
        const target = typeof expiresAt === 'number' ? expiresAt : Date.parse(String(expiresAt));
        if (!Number.isFinite(target)) return 'Ativo';
        const diffMs = target - nowMs;
        if (diffMs <= 0) return 'Expirando';
        const totalMin = Math.floor(diffMs / 60000);
        const days = Math.floor(totalMin / 1440);
        const hours = Math.floor((totalMin % 1440) / 60);
        const mins = totalMin % 60;
        if (days > 0) return `${days}d ${hours}h`;
        if (hours > 0) return `${hours}h ${mins}m`;
        return `${Math.max(1, mins)}m`;
    }

    function formatTimestamp(ts) {
        if (!ts) return '—';
        const d = new Date(typeof ts === 'number' ? ts : String(ts));
        if (Number.isNaN(d.getTime())) return '—';
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return `${dd}/${mm} ${hh}:${mi}`;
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

    function computeListingPreview(quantity, unitPrice, feePct = 5, minFeeGalleons = 0) {
        const qty = Math.max(0, safeInt(quantity, 0));
        const unit = Math.max(0, safeInt(unitPrice, 0));
        const rate = Number.isFinite(Number(feePct)) ? Math.max(0, Math.min(100, Number(feePct))) : 5;
        const minFee = Math.max(0, safeInt(minFeeGalleons, 0));
        const gross = qty * unit;
        const pctFee = gross > 0 ? Math.floor((gross * rate) / 100) : 0;
        const fee = gross > 0 ? Math.max(minFee, pctFee) : 0;
        const net = Math.max(0, gross - fee);
        return { quantity: qty, unitPrice: unit, feePct: rate, gross, fee, net };
    }

    function normalizeListing(raw, index) {
        if (!raw || typeof raw !== 'object') return null;
        const listingId = String(raw.listingId ?? raw.id ?? `listing_${index}`).trim();
        const itemId = String(raw.itemId ?? raw.item_id ?? raw.code ?? raw.itemCode ?? listingId).trim();
        const itemCode = String(raw.itemCode ?? raw.code ?? itemId).trim();
        const name = String(raw.label ?? raw.name ?? raw.itemName ?? raw.metadata?.label ?? itemCode).trim() || 'Item';
        const category = normalizeCategory(raw.category ?? raw.metadata?.category ?? raw.type);
        const quantity = Math.max(1, safeInt(raw.quantity ?? raw.qtyRemaining ?? raw.remainingQuantity ?? raw.qty ?? 1, 1));
        const originalQuantity = Math.max(quantity, safeInt(raw.originalQuantity ?? raw.initialQuantity ?? quantity, quantity));
        const unitPrice = safeInt(raw.unitPrice ?? raw.unit_price ?? raw.price ?? 0, 0);
        const totalPrice = safeInt(raw.totalPrice ?? raw.total_price ?? (unitPrice * quantity), unitPrice * quantity);
        const sellerCharId = String(raw.sellerCharId ?? raw.seller_char_id ?? raw.sellerId ?? '').trim();
        const sellerName = String(raw.sellerName ?? raw.seller_name ?? raw.seller ?? 'Bruxo').trim() || 'Bruxo';
        const createdAt = raw.createdAt ?? raw.created_at ?? null;
        const expiresAt = raw.expiresAt ?? raw.expires_at ?? null;
        return {
            listingId,
            itemId,
            itemCode,
            variation: String(raw.variation ?? '').trim(),
            name,
            category,
            categoryLabel: String(raw.categoryLabel || CATEGORY_LABELS[category] || 'Outros'),
            quantity,
            originalQuantity,
            unitPrice,
            totalPrice,
            sellerCharId,
            sellerName,
            status: String(raw.status || 'active').trim().toLowerCase(),
            createdAt,
            expiresAt,
            icon: resolveItemIcon(raw),
        };
    }

    function normalizeBackpackItem(raw, index) {
        if (!raw || typeof raw !== 'object') return null;
        const serverKey = String(raw.itemKey ?? raw.key ?? '').trim();
        const itemId = String(raw.itemId ?? raw.id ?? raw.code ?? raw.itemCode ?? `item_${index}`).trim();
        const itemCode = String(raw.itemCode ?? raw.code ?? itemId).trim();
        const name = String(raw.label ?? raw.name ?? raw.metadata?.label ?? itemCode).trim() || 'Item';
        const category = normalizeCategory(raw.category ?? raw.metadata?.category ?? raw.type);
        const quantity = Math.max(1, safeInt(raw.quantity ?? raw.qty ?? raw.count ?? 1, 1));
        const slotIndex = Number.isInteger(Number(raw.slotIndex ?? raw.slot)) ? Number(raw.slotIndex ?? raw.slot) : null;
        return {
            key: `${serverKey || itemId}:${slotIndex !== null ? slotIndex : index}`,
            serverKey,
            itemId,
            itemCode,
            variation: String(raw.variation ?? '').trim(),
            slotIndex,
            name,
            category,
            categoryLabel: String(raw.categoryLabel || CATEGORY_LABELS[category] || 'Outros'),
            quantity,
            icon: resolveItemIcon(raw),
        };
    }

    function normalizeDelivery(raw, index) {
        if (!raw || typeof raw !== 'object') return null;
        const deliveryId = String(raw.deliveryId ?? raw.id ?? `del_${index}`).trim();
        const rawKind = String(raw.kind ?? raw.type ?? '').trim().toLowerCase();
        const amount = safeInt(raw.galleons ?? raw.gold ?? (rawKind.includes('gold') || rawKind.includes('galleon') ? raw.amount ?? raw.quantity : 0), 0);
        const isCurrency = rawKind.includes('gold') || rawKind.includes('galleon') || rawKind.includes('currency') || (amount > 0 && !raw.itemId && !raw.item_id);
        const itemId = String(raw.itemId ?? raw.item_id ?? (isCurrency ? 'galleons' : '')).trim();
        const itemCode = String(raw.itemCode ?? raw.code ?? itemId).trim();
        const quantity = isCurrency ? Math.max(1, amount || safeInt(raw.quantity ?? 1, 1)) : Math.max(1, safeInt(raw.quantity ?? raw.qty ?? 1, 1));
        const name = isCurrency
            ? formatGalleons(quantity)
            : (String(raw.label ?? raw.name ?? raw.itemName ?? raw.metadata?.label ?? itemCode).trim() || 'Item');
        const reason = String(raw.reason ?? raw.source ?? raw.note ?? (isCurrency ? 'Receita de venda' : 'Entrega do mercado')).trim();
        return {
            deliveryId,
            isCurrency,
            itemId,
            itemCode,
            name,
            quantity,
            reason,
            createdAt: raw.createdAt ?? raw.created_at ?? null,
            icon: isCurrency ? `${ITEMS_BASE_URL}galleons.png` : resolveItemIcon(raw),
        };
    }

    function normalizeHistoryEntry(raw, index, myCharId = '') {
        if (!raw || typeof raw !== 'object') return null;
        const myIdStr = String(myCharId || '').trim();
        const sellerIdStr = String(raw.sellerCharId ?? raw.seller_char_id ?? '').trim();
        const buyerIdStr = String(raw.buyerCharId ?? raw.buyer_char_id ?? '').trim();
        let rawRole = String(raw.role ?? raw.side ?? raw.type ?? '').trim().toLowerCase();
        if (!rawRole && myIdStr) {
            if (sellerIdStr && sellerIdStr === myIdStr) rawRole = 'sell';
            else if (buyerIdStr && buyerIdStr === myIdStr) rawRole = 'buy';
        }
        const isSell = rawRole === 'sell' || rawRole === 'seller' || rawRole === 'venda';
        const role = isSell ? 'sell' : 'buy';
        const itemId = String(raw.itemId ?? raw.item_id ?? raw.code ?? `hist_${index}`).trim();
        const name = String(raw.label ?? raw.name ?? raw.itemName ?? raw.metadata?.label ?? itemId).trim() || 'Item';
        const quantity = Math.max(1, safeInt(raw.quantity ?? raw.qty ?? 1, 1));
        const unitPrice = safeInt(raw.unitPrice ?? raw.unit_price ?? raw.price ?? 0, 0);
        const gross = safeInt(raw.gross ?? raw.grossTotal ?? raw.gross_total ?? raw.grossPrice ?? raw.gross_amount ?? (unitPrice * quantity), unitPrice * quantity);
        const fee = safeInt(raw.fee ?? raw.feeGalleons ?? raw.fee_galleons ?? raw.feeAmount ?? raw.fee_amount ?? 0, 0);
        const net = safeInt(raw.net ?? raw.netSeller ?? raw.net_seller ?? raw.netAmount ?? raw.net_amount ?? (isSell ? Math.max(0, gross - fee) : gross), isSell ? Math.max(0, gross - fee) : gross);
        return {
            id: String(raw.tradeId ?? raw.id ?? `trade_${index}`).trim(),
            role,
            roleLabel: isSell ? 'Venda' : 'Compra',
            itemId,
            itemCode: String(raw.itemCode ?? raw.code ?? itemId).trim(),
            name,
            quantity,
            unitPrice,
            gross,
            fee,
            net,
            counterparty: String(raw.counterparty ?? raw.otherParty ?? (isSell ? raw.buyerName : raw.sellerName) ?? '').trim(),
            createdAt: raw.createdAt ?? raw.created_at ?? raw.tradedAt ?? raw.traded_at ?? null,
            icon: resolveItemIcon(raw),
        };
    }

    function normalizePriceDiscovery(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const src = raw.discovery && typeof raw.discovery === 'object' ? raw.discovery : (raw.data && typeof raw.data === 'object' ? raw.data : raw);
        const stats = src.stats && typeof src.stats === 'object' ? src.stats : src;
        const npcRef = src.npcReference && typeof src.npcReference === 'object' ? src.npcReference : null;
        const itemId = String(src.itemId ?? src.item_id ?? src.code ?? '').trim();
        if (
            !itemId
            && stats.avg === undefined
            && src.avgPrice === undefined
            && src.averagePrice === undefined
            && stats.min === undefined
            && src.minPrice === undefined
        ) return null;
        const numOrNull = (val) => {
            if (val === undefined || val === null || val === '') return null;
            const n = Number(val);
            return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
        };
        const daysNum = Number(src.windowDays ?? stats.days ?? src.days);
        const windowLabel = src.windowLabel ?? src.window ?? (Number.isFinite(daysNum) && daysNum > 0 ? `Janela ${daysNum}d` : 'Janela 7d');
        return {
            itemId,
            itemCode: String(src.itemCode ?? src.code ?? itemId).trim(),
            name: String(src.label ?? src.name ?? src.itemName ?? itemId).trim() || itemId,
            windowLabel: String(windowLabel).trim(),
            avgPrice: numOrNull(src.avgPrice ?? src.averagePrice ?? stats.avg ?? src.mean),
            minPrice: numOrNull(src.minPrice ?? stats.min),
            maxPrice: numOrNull(src.maxPrice ?? stats.max),
            volume: safeInt(src.volume ?? src.totalVolume ?? stats.totalQty ?? 0, 0),
            salesCount: safeInt(src.salesCount ?? src.tradeCount ?? stats.tradeCount ?? src.sales ?? src.count ?? 0, 0),
            lowestAsk: numOrNull(src.lowestAsk ?? src.lowestListing ?? src.lowestActivePrice ?? src.minAsk),
            npcReferencePrice: numOrNull(src.npcReferencePrice ?? src.npcPrice ?? src.referencePrice ?? src.refPrice ?? npcRef?.sellPrice ?? npcRef?.buyPrice),
            icon: resolveItemIcon(src),
        };
    }

    function normalizeState(raw) {
        const outer = raw && typeof raw === 'object' ? raw : {};
        const src = outer.state && typeof outer.state === 'object' ? outer.state : outer;
        const myCharId = String(src.myCharId ?? src.characterId ?? src.charId ?? '').trim();
        const rawFeePct = src.feePct ?? src.feePercent ?? (src.feeRate !== undefined ? Number(src.feeRate) * 100 : undefined) ?? (src.feeBps !== undefined ? Number(src.feeBps) / 100 : undefined);
        const feePct = Number.isFinite(Number(rawFeePct)) ? Math.max(0, Math.min(100, Number(rawFeePct))) : 5;
        const minFeeGalleons = safeInt(src.minFeeGalleons ?? 0, 0);
        const listings = (Array.isArray(src.listings) ? src.listings : []).map(normalizeListing).filter(Boolean);
        const myListingsRaw = (Array.isArray(src.myListings) ? src.myListings : []).map(normalizeListing).filter(Boolean);
        const myListings = myListingsRaw.filter((l) => !l.status || l.status === 'active');
        const backpackItems = (Array.isArray(src.backpackItems) ? src.backpackItems : (Array.isArray(src.inventory) ? src.inventory : [])).map(normalizeBackpackItem).filter(Boolean);
        const rawDeliveries = Array.isArray(src.myDeliveries)
            ? src.myDeliveries
            : (Array.isArray(src.deliveries) ? src.deliveries : (Array.isArray(src.pendingDeliveries) ? src.pendingDeliveries : []));
        const deliveries = rawDeliveries.map(normalizeDelivery).filter(Boolean);
        const rawHistory = Array.isArray(src.myTrades)
            ? src.myTrades
            : (Array.isArray(src.history) ? src.history : (Array.isArray(src.trades) ? src.trades : []));
        const history = rawHistory.map((it, idx) => normalizeHistoryEntry(it, idx, myCharId)).filter(Boolean);
        const pdMap = (src.priceStatsByItem && typeof src.priceStatsByItem === 'object')
            ? src.priceStatsByItem
            : ((src.priceDiscoveryByItem && typeof src.priceDiscoveryByItem === 'object') ? src.priceDiscoveryByItem : null);
        const initialPd = normalizePriceDiscovery(src.priceDiscovery);
        return {
            myCharId,
            characterName: String(src.characterName ?? '').trim(),
            balance: safeInt(src.balance ?? src.galleons ?? 0, 0),
            feePct,
            minFeeGalleons,
            listings,
            myListings,
            backpackItems,
            deliveries,
            history,
            priceDiscovery: initialPd,
            priceDiscoveryByItem: pdMap,
        };
    }

    function filterAndSortListings(listings, opts = {}) {
        const query = String(opts.search || '').trim().toLowerCase();
        const category = String(opts.category || 'all').trim().toLowerCase();
        const sortBy = String(opts.sort || 'price_asc').trim().toLowerCase();

        const filtered = (Array.isArray(listings) ? listings : []).filter((item) => {
            if (category && category !== 'all' && item.category !== category) return false;
            if (query) {
                const hay = `${item.name} ${item.itemId} ${item.itemCode} ${item.categoryLabel} ${item.sellerName}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });

        filtered.sort((a, b) => {
            if (sortBy === 'price_desc') {
                if (b.unitPrice !== a.unitPrice) return b.unitPrice - a.unitPrice;
                return a.name.localeCompare(b.name, 'pt-BR');
            }
            if (sortBy === 'newest') {
                const ta = a.createdAt ? Date.parse(String(a.createdAt)) || Number(a.createdAt) || 0 : 0;
                const tb = b.createdAt ? Date.parse(String(b.createdAt)) || Number(b.createdAt) || 0 : 0;
                if (tb !== ta) return tb - ta;
                return a.name.localeCompare(b.name, 'pt-BR');
            }
            if (sortBy === 'volume') {
                if (b.quantity !== a.quantity) return b.quantity - a.quantity;
                return a.unitPrice - b.unitPrice;
            }
            // price_asc default
            if (a.unitPrice !== b.unitPrice) return a.unitPrice - b.unitPrice;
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
            tab: 'orderbook',
            data: normalizeState({}),
            search: '',
            category: 'all',
            sort: 'price_asc',
            sellSearch: '',
            selectedListing: null,
            buyQty: 1,
            buyBarOpen: false,
            selectedSellItem: null,
            sellQty: 1,
            sellUnitPrice: '',
            priceDiscovery: null,
            feedback: null,
            inFlightKey: null,
        };

        const els = {};

        function q(id) {
            return doc ? doc.getElementById(id) : null;
        }

        function bindElements() {
            if (!doc) return;
            els.overlay = q('market-overlay');
            els.identity = q('mk-identity');
            els.balanceText = q('mk-balance-text');
            els.feeText = q('mk-fee-text');
            els.refreshBtn = q('mk-refresh-btn');
            els.closeBtn = q('mk-close-btn');
            els.feedback = q('mk-feedback');

            els.tabOrderbook = q('mk-tab-orderbook');
            els.tabSell = q('mk-tab-sell');
            els.tabMy = q('mk-tab-my');
            els.tabHistory = q('mk-tab-history');
            els.myBadge = q('mk-my-badge');

            els.panelOrderbook = q('mk-panel-orderbook');
            els.panelSell = q('mk-panel-sell');
            els.panelMy = q('mk-panel-my');
            els.panelHistory = q('mk-panel-history');

            els.searchInput = q('mk-search-input');
            els.categoryFilters = q('mk-category-filters');
            els.sortSelect = q('mk-sort-select');
            els.listingsCount = q('mk-listings-count');
            els.listingsGrid = q('mk-listings-grid');

            els.pdWindow = q('mk-pd-window');
            els.pdEmpty = q('mk-pd-empty');
            els.pdBody = q('mk-pd-body');
            els.pdIcon = q('mk-pd-icon');
            els.pdName = q('mk-pd-name');
            els.pdCode = q('mk-pd-code');
            els.pdAvg = q('mk-pd-avg');
            els.pdMin = q('mk-pd-min');
            els.pdMax = q('mk-pd-max');
            els.pdVolume = q('mk-pd-volume');
            els.pdSales = q('mk-pd-sales');
            els.pdLowest = q('mk-pd-lowest');
            els.pdNpc = q('mk-pd-npc');

            els.buyBar = q('mk-buy-bar');
            els.buyIcon = q('mk-buy-icon');
            els.buyName = q('mk-buy-name');
            els.buyAvail = q('mk-buy-avail');
            els.buyOne = q('mk-buy-one');
            els.buyDec = q('mk-buy-dec');
            els.buyInput = q('mk-buy-input');
            els.buyInc = q('mk-buy-inc');
            els.buyAll = q('mk-buy-all');
            els.buyTotal = q('mk-buy-total');
            els.buyConfirm = q('mk-buy-confirm');
            els.buyCancel = q('mk-buy-cancel');

            els.sellCount = q('mk-sell-count');
            els.sellSearch = q('mk-sell-search');
            els.sellBackpackGrid = q('mk-sell-backpack-grid');
            els.sellEmpty = q('mk-sell-empty');
            els.sellForm = q('mk-sell-form');
            els.sellIcon = q('mk-sell-icon');
            els.sellName = q('mk-sell-name');
            els.sellAvail = q('mk-sell-avail');
            els.sellQty = q('mk-sell-qty');
            els.sellQtyOne = q('mk-sell-qty-one');
            els.sellQtyDec = q('mk-sell-qty-dec');
            els.sellQtyInc = q('mk-sell-qty-inc');
            els.sellQtyAll = q('mk-sell-qty-all');
            els.sellUnitPrice = q('mk-sell-unit-price');
            els.previewGross = q('mk-preview-gross');
            els.previewFeeLabel = q('mk-preview-fee-label');
            els.previewFee = q('mk-preview-fee');
            els.previewNet = q('mk-preview-net');
            els.sellSubmit = q('mk-sell-submit');
            els.sellClear = q('mk-sell-clear');

            els.deliveriesCount = q('mk-deliveries-count');
            els.deliveriesList = q('mk-deliveries-list');
            els.myListingsCount = q('mk-my-listings-count');
            els.myListingsList = q('mk-my-listings-list');

            els.historyCount = q('mk-history-count');
            els.historyList = q('mk-history-list');
        }

        function makeEl(tag, className, text) {
            const node = doc.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined && text !== null) node.textContent = String(text);
            return node;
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

        function renderEmptyNode(text, attrValue) {
            const node = makeEl('div', 'mk-empty-state', text);
            node.setAttribute('data-mk-empty', attrValue);
            return node;
        }

        function isOwnListing(listing) {
            if (!listing) return false;
            return Boolean(state.data.myCharId && listing.sellerCharId && listing.sellerCharId === state.data.myCharId);
        }

        function clampBuyQty() {
            // Compra atômica do lote inteiro em escrow (evita divergência de preço/cobrança)
            return state.selectedListing ? state.selectedListing.quantity : 1;
        }

        function clampSellQty(val) {
            const max = state.selectedSellItem ? state.selectedSellItem.quantity : 1;
            const n = Math.trunc(Number(val));
            if (!Number.isFinite(n) || n < 1) return 1;
            return Math.min(max, n);
        }

        function emitCreateListing() {
            const item = state.selectedSellItem;
            if (!item) {
                setFeedback('warning', 'Selecione um item da mochila para anunciar.');
                return null;
            }
            const quantity = clampSellQty(state.sellQty);
            const unitPrice = safeInt(state.sellUnitPrice, 0);
            if (unitPrice <= 0) {
                setFeedback('warning', 'Informe um preço unitário válido em Galeões.');
                return null;
            }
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
                quantity,
                unitPrice,
                idempotencyKey,
            };
            emitEvent('market:createListing', payload);
            return payload;
        }

        function emitBuyListing(listing, quantity) {
            if (!listing) return null;
            if (isOwnListing(listing)) {
                setFeedback('warning', 'Você não pode comprar o próprio anúncio.');
                return null;
            }
            const qty = listing.quantity;
            const idempotencyKey = keyGen();
            state.inFlightKey = idempotencyKey;
            const payload = {
                listingId: listing.listingId,
                id: listing.listingId,
                itemId: listing.itemId,
                quantity: qty,
                expectedUnitPrice: listing.unitPrice,
                idempotencyKey,
            };
            emitEvent('market:buyListing', payload);
            return payload;
        }

        function emitCancelListing(listing) {
            if (!listing) return null;
            const idempotencyKey = keyGen();
            state.inFlightKey = idempotencyKey;
            const payload = {
                listingId: listing.listingId,
                id: listing.listingId,
                idempotencyKey,
            };
            emitEvent('market:cancelListing', payload);
            return payload;
        }

        function emitClaimDelivery(delivery) {
            if (!delivery) return null;
            const idempotencyKey = keyGen();
            state.inFlightKey = idempotencyKey;
            const payload = {
                deliveryId: delivery.deliveryId,
                id: delivery.deliveryId,
                idempotencyKey,
            };
            emitEvent('market:claimDelivery', payload);
            return payload;
        }

        function emitPriceDiscovery(itemId) {
            const id = String(itemId || '').trim();
            if (!id) return null;
            const payload = { itemId: id };
            emitEvent('market:priceDiscovery', payload);
            return payload;
        }

        function switchTab(tab) {
            const valid = ['orderbook', 'sell', 'my', 'history'];
            state.tab = valid.includes(tab) ? tab : 'orderbook';
            renderTabs();
            renderActiveTab();
        }

        function renderHeader() {
            const d = state.data;
            if (els.identity) {
                els.identity.textContent = d.characterName
                    ? `${d.characterName} · Custódia global em escrow`
                    : 'Livro de ordens global com custódia em escrow';
            }
            if (els.balanceText) els.balanceText.textContent = formatGalleons(d.balance);
            if (els.feeText) els.feeText.textContent = `Taxa: ${d.feePct}%`;
        }

        function renderTabs() {
            const map = [
                ['orderbook', els.tabOrderbook, els.panelOrderbook],
                ['sell', els.tabSell, els.panelSell],
                ['my', els.tabMy, els.panelMy],
                ['history', els.tabHistory, els.panelHistory],
            ];
            for (const [id, tabBtn, panel] of map) {
                const active = state.tab === id;
                tabBtn?.classList?.toggle('is-active', active);
                tabBtn?.setAttribute?.('aria-selected', active ? 'true' : 'false');
                panel?.classList?.toggle('hidden', !active);
            }
            const delCount = state.data.deliveries.length;
            if (els.myBadge) {
                els.myBadge.textContent = String(delCount);
                els.myBadge.classList.toggle('hidden', delCount <= 0);
            }
        }

        function renderCategoryFilters() {
            if (!els.categoryFilters) return;
            const present = new Set(['all', 'tool']);
            for (const it of state.data.listings) present.add(it.category);
            const ordered = ['all', 'currency', 'consumable', 'ingredient', 'equipment', 'book', 'material', 'quest', 'tool', 'other']
                .filter((cat) => present.has(cat));
            const nodes = ordered.map((cat) => {
                const active = state.category === cat;
                const btn = makeEl('button', `mk-filter-chip${active ? ' is-active' : ''}`, CATEGORY_LABELS[cat] || cat);
                btn.type = 'button';
                btn.setAttribute('data-mk-category', cat);
                btn.setAttribute('aria-pressed', active ? 'true' : 'false');
                btn.addEventListener('click', () => {
                    state.category = cat;
                    renderOrderBook();
                });
                return btn;
            });
            els.categoryFilters.replaceChildren(...nodes);
        }

        function renderPriceDiscovery() {
            const pd = state.priceDiscovery;
            if (!pd) {
                els.pdEmpty?.classList?.remove('hidden');
                els.pdBody?.classList?.add('hidden');
                return;
            }
            els.pdEmpty?.classList?.add('hidden');
            els.pdBody?.classList?.remove('hidden');
            if (els.pdWindow) els.pdWindow.textContent = pd.windowLabel || 'Janela 24h';
            if (els.pdIcon) els.pdIcon.src = pd.icon || FALLBACK_ITEM_ICON;
            if (els.pdName) els.pdName.textContent = pd.name || pd.itemId;
            if (els.pdCode) els.pdCode.textContent = pd.itemCode || pd.itemId;
            if (els.pdAvg) els.pdAvg.textContent = pd.avgPrice !== null ? formatGalleons(pd.avgPrice) : '—';
            if (els.pdMin) els.pdMin.textContent = pd.minPrice !== null ? formatGalleons(pd.minPrice) : '—';
            if (els.pdMax) els.pdMax.textContent = pd.maxPrice !== null ? formatGalleons(pd.maxPrice) : '—';
            if (els.pdVolume) els.pdVolume.textContent = String(pd.volume);
            if (els.pdSales) els.pdSales.textContent = String(pd.salesCount);
            if (els.pdLowest) els.pdLowest.textContent = pd.lowestAsk !== null ? formatGalleons(pd.lowestAsk) : '—';
            if (els.pdNpc) els.pdNpc.textContent = pd.npcReferencePrice !== null ? formatGalleons(pd.npcReferencePrice) : '—';
        }

        function renderBuyBar() {
            if (!els.buyBar) return;
            const listing = state.selectedListing;
            if (!state.buyBarOpen || !listing || isOwnListing(listing)) {
                els.buyBar.classList.add('hidden');
                return;
            }
            state.buyQty = clampBuyQty(state.buyQty);
            els.buyBar.classList.remove('hidden');
            if (els.buyIcon) els.buyIcon.src = listing.icon || FALLBACK_ITEM_ICON;
            if (els.buyName) els.buyName.textContent = listing.name;
            if (els.buyAvail) els.buyAvail.textContent = `Disponível: ${listing.quantity} · ${formatGalleons(listing.unitPrice)}/un`;
            if (els.buyInput) {
                els.buyInput.max = String(listing.quantity);
                els.buyInput.value = String(state.buyQty);
            }
            if (els.buyTotal) els.buyTotal.textContent = formatGalleons(state.buyQty * listing.unitPrice);
            if (els.buyConfirm) els.buyConfirm.textContent = `Comprar ${state.buyQty}`;
        }

        function selectListingForDiscovery(listing) {
            state.selectedListing = listing;
            const cached = state.data.priceDiscoveryByItem && state.data.priceDiscoveryByItem[listing.itemId];
            if (cached) {
                state.priceDiscovery = normalizePriceDiscovery(cached);
            } else {
                const sameItemListings = state.data.listings.filter((l) => l.itemId === listing.itemId);
                const lowest = sameItemListings.length > 0
                    ? Math.min(...sameItemListings.map((l) => l.unitPrice))
                    : listing.unitPrice;
                state.priceDiscovery = normalizePriceDiscovery({
                    itemId: listing.itemId,
                    itemCode: listing.itemCode,
                    name: listing.name,
                    lowestAsk: lowest,
                    icon: listing.icon,
                });
            }
            renderPriceDiscovery();
            emitPriceDiscovery(listing.itemId);
        }

        function buildListingCard(listing) {
            const own = isOwnListing(listing);
            const selected = Boolean(state.selectedListing && state.selectedListing.listingId === listing.listingId);
            const card = makeEl('article', `mk-listing-card${selected ? ' is-selected' : ''}${own ? ' is-own' : ''}`);
            card.setAttribute('data-mk-listing-id', listing.listingId);
            card.setAttribute('data-mk-item-id', listing.itemId);

            const top = makeEl('div', 'mk-item-top');
            const frame = makeEl('div', 'mk-item-icon-frame');
            const img = makeEl('img', 'mk-item-icon');
            img.src = listing.icon;
            img.alt = listing.name;
            img.addEventListener('error', () => {
                if (img.src !== FALLBACK_ITEM_ICON) img.src = FALLBACK_ITEM_ICON;
            });
            frame.appendChild(img);

            const info = makeEl('div', 'mk-item-info');
            info.append(
                makeEl('div', 'mk-item-name', listing.name),
                makeEl('div', 'mk-item-cat', listing.categoryLabel),
                makeEl('div', 'mk-item-seller', own ? 'Vendedor: Você' : `Vendedor: ${listing.sellerName}`),
            );
            top.append(frame, info);

            const prices = makeEl('div', 'mk-listing-prices');
            const mkCell = (label, val) => {
                const c = makeEl('div', 'mk-price-cell');
                c.append(makeEl('span', 'mk-price-label', label), makeEl('strong', 'mk-price-value', val));
                return c;
            };
            prices.append(
                mkCell('Qtd', `x${listing.quantity}`),
                mkCell('Unit.', `${listing.unitPrice} G`),
                mkCell('Total', `${listing.totalPrice} G`),
            );

            const foot = makeEl('div', 'mk-listing-foot');
            if (own) {
                foot.appendChild(makeEl('span', 'mk-own-note', 'Seu anúncio ativo'));
            } else {
                foot.appendChild(makeEl('span', 'mk-item-cat', formatRemainingTime(listing.expiresAt)));
            }

            const buyBtn = makeEl('button', `mk-btn mk-btn-sm${own ? ' mk-btn-ghost' : ' mk-btn-primary'}`, own ? 'Seu anúncio' : 'Comprar');
            buyBtn.type = 'button';
            buyBtn.disabled = own;
            buyBtn.setAttribute('data-mk-action', 'buyListing');
            buyBtn.addEventListener('click', (ev) => {
                ev.stopPropagation?.();
                if (own) return;
                selectListingForDiscovery(listing);
                if (listing.quantity > 1) {
                    state.buyQty = 1;
                    state.buyBarOpen = true;
                    renderOrderBook();
                } else {
                    state.buyBarOpen = false;
                    emitBuyListing(listing, 1);
                }
            });
            foot.appendChild(buyBtn);

            card.append(top, prices, foot);
            card.addEventListener('click', () => {
                selectListingForDiscovery(listing);
                renderOrderBook();
            });
            return card;
        }

        function renderOrderBook() {
            renderCategoryFilters();
            const filtered = filterAndSortListings(state.data.listings, {
                search: state.search,
                category: state.category,
                sort: state.sort,
            });
            if (els.listingsCount) {
                els.listingsCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'oferta' : 'ofertas'}`;
            }
            if (els.listingsGrid) {
                if (state.data.listings.length === 0) {
                    els.listingsGrid.replaceChildren(renderEmptyNode('Nenhuma oferta publicada no momento.', 'listings'));
                } else if (filtered.length === 0) {
                    els.listingsGrid.replaceChildren(renderEmptyNode('Nenhuma oferta corresponde à sua busca.', 'listings-filtered'));
                } else {
                    els.listingsGrid.replaceChildren(...filtered.map(buildListingCard));
                }
            }
            renderPriceDiscovery();
            renderBuyBar();
        }

        function renderSellPreview() {
            const qty = state.selectedSellItem ? clampSellQty(state.sellQty) : 0;
            const preview = computeListingPreview(qty, state.sellUnitPrice, state.data.feePct, state.data.minFeeGalleons);
            if (els.previewGross) els.previewGross.textContent = formatGalleons(preview.gross);
            if (els.previewFeeLabel) els.previewFeeLabel.textContent = `Taxa (${preview.feePct}%)`;
            if (els.previewFee) els.previewFee.textContent = `-${formatGalleons(preview.fee)}`;
            if (els.previewNet) els.previewNet.textContent = formatGalleons(preview.net);
            if (els.sellSubmit) els.sellSubmit.disabled = !state.selectedSellItem || preview.unitPrice <= 0;
            return preview;
        }

        function renderSellTab() {
            const query = String(state.sellSearch || '').trim().toLowerCase();
            const items = state.data.backpackItems.filter((it) => {
                if (!query) return true;
                return `${it.name} ${it.itemId} ${it.itemCode} ${it.categoryLabel}`.toLowerCase().includes(query);
            });
            if (els.sellCount) {
                els.sellCount.textContent = `${items.length} ${items.length === 1 ? 'item' : 'itens'}`;
            }
            if (els.sellBackpackGrid) {
                if (state.data.backpackItems.length === 0) {
                    els.sellBackpackGrid.replaceChildren(renderEmptyNode('Sua mochila está vazia.', 'sell-backpack'));
                } else if (items.length === 0) {
                    els.sellBackpackGrid.replaceChildren(renderEmptyNode('Nenhum item encontrado na mochila.', 'sell-filtered'));
                } else {
                    const cards = items.map((item) => {
                        const active = Boolean(state.selectedSellItem && state.selectedSellItem.key === item.key);
                        const btn = makeEl('button', `mk-bp-card${active ? ' is-selected' : ''}`);
                        btn.type = 'button';
                        btn.setAttribute('data-mk-sell-item-id', item.itemId);
                        const top = makeEl('div', 'mk-item-top');
                        const frame = makeEl('div', 'mk-item-icon-frame');
                        const img = makeEl('img', 'mk-item-icon');
                        img.src = item.icon;
                        img.alt = item.name;
                        img.addEventListener('error', () => {
                            if (img.src !== FALLBACK_ITEM_ICON) img.src = FALLBACK_ITEM_ICON;
                        });
                        frame.appendChild(img);
                        const info = makeEl('div', 'mk-item-info');
                        info.append(
                            makeEl('div', 'mk-item-name', item.name),
                            makeEl('div', 'mk-item-cat', item.categoryLabel),
                            makeEl('span', 'mk-bp-qty', `x${item.quantity}`),
                        );
                        top.append(frame, info);
                        btn.appendChild(top);
                        btn.addEventListener('click', () => {
                            state.selectedSellItem = item;
                            state.sellQty = 1;
                            renderSellTab();
                        });
                        return btn;
                    });
                    els.sellBackpackGrid.replaceChildren(...cards);
                }
            }

            if (!state.selectedSellItem) {
                els.sellEmpty?.classList?.remove('hidden');
                els.sellForm?.classList?.add('hidden');
                return;
            }
            els.sellEmpty?.classList?.add('hidden');
            els.sellForm?.classList?.remove('hidden');
            state.sellQty = clampSellQty(state.sellQty);
            if (els.sellIcon) els.sellIcon.src = state.selectedSellItem.icon || FALLBACK_ITEM_ICON;
            if (els.sellName) els.sellName.textContent = state.selectedSellItem.name;
            if (els.sellAvail) els.sellAvail.textContent = `Disponível: ${state.selectedSellItem.quantity}`;
            if (els.sellQty) {
                els.sellQty.max = String(state.selectedSellItem.quantity);
                els.sellQty.value = String(state.sellQty);
            }
            renderSellPreview();
        }

        function renderMyTab() {
            const deliveries = state.data.deliveries;
            const myListings = state.data.myListings;

            if (els.deliveriesCount) {
                els.deliveriesCount.textContent = `${deliveries.length} ${deliveries.length === 1 ? 'entrega' : 'entregas'}`;
            }
            if (els.deliveriesList) {
                if (deliveries.length === 0) {
                    els.deliveriesList.replaceChildren(renderEmptyNode('Nenhuma entrega pendente no momento.', 'deliveries'));
                } else {
                    const rows = deliveries.map((del) => {
                        const row = makeEl('article', 'mk-row-card');
                        row.setAttribute('data-mk-delivery-id', del.deliveryId);
                        const main = makeEl('div', 'mk-row-main');
                        const frame = makeEl('div', 'mk-item-icon-frame');
                        const img = makeEl('img', 'mk-item-icon');
                        img.src = del.icon;
                        img.alt = del.name;
                        img.addEventListener('error', () => {
                            if (img.src !== FALLBACK_ITEM_ICON) img.src = FALLBACK_ITEM_ICON;
                        });
                        frame.appendChild(img);
                        const meta = makeEl('div', 'mk-row-meta');
                        meta.append(
                            makeEl('div', 'mk-row-title', del.isCurrency ? del.name : `${del.name} (x${del.quantity})`),
                            makeEl('div', 'mk-row-sub', del.reason),
                        );
                        main.append(frame, meta);

                        const side = makeEl('div', 'mk-row-side');
                        side.appendChild(makeEl('span', `mk-row-tag${del.isCurrency ? ' is-gold' : ''}`, del.isCurrency ? 'Galeões' : 'Item'));
                        const claimBtn = makeEl('button', 'mk-btn mk-btn-primary mk-btn-sm', 'Resgatar');
                        claimBtn.type = 'button';
                        claimBtn.setAttribute('data-mk-action', 'claimDelivery');
                        claimBtn.addEventListener('click', () => emitClaimDelivery(del));
                        side.appendChild(claimBtn);

                        row.append(main, side);
                        return row;
                    });
                    els.deliveriesList.replaceChildren(...rows);
                }
            }

            if (els.myListingsCount) {
                els.myListingsCount.textContent = `${myListings.length} ${myListings.length === 1 ? 'ativo' : 'ativos'}`;
            }
            if (els.myListingsList) {
                if (myListings.length === 0) {
                    els.myListingsList.replaceChildren(renderEmptyNode('Você não possui anúncios ativos.', 'myListings'));
                } else {
                    const rows = myListings.map((listing) => {
                        const row = makeEl('article', 'mk-row-card');
                        row.setAttribute('data-mk-my-listing-id', listing.listingId);
                        const main = makeEl('div', 'mk-row-main');
                        const frame = makeEl('div', 'mk-item-icon-frame');
                        const img = makeEl('img', 'mk-item-icon');
                        img.src = listing.icon;
                        img.alt = listing.name;
                        img.addEventListener('error', () => {
                            if (img.src !== FALLBACK_ITEM_ICON) img.src = FALLBACK_ITEM_ICON;
                        });
                        frame.appendChild(img);
                        const meta = makeEl('div', 'mk-row-meta');
                        meta.append(
                            makeEl('div', 'mk-row-title', `${listing.name} (x${listing.quantity})`),
                            makeEl('div', 'mk-row-sub', `${formatGalleons(listing.unitPrice)}/un · Total ${formatGalleons(listing.totalPrice)}`),
                        );
                        main.append(frame, meta);

                        const side = makeEl('div', 'mk-row-side');
                        side.appendChild(makeEl('span', 'mk-row-time', formatRemainingTime(listing.expiresAt)));
                        const cancelBtn = makeEl('button', 'mk-btn mk-btn-danger mk-btn-sm', 'Cancelar (Estorno)');
                        cancelBtn.type = 'button';
                        cancelBtn.setAttribute('data-mk-action', 'cancelListing');
                        cancelBtn.addEventListener('click', () => emitCancelListing(listing));
                        side.appendChild(cancelBtn);

                        row.append(main, side);
                        return row;
                    });
                    els.myListingsList.replaceChildren(...rows);
                }
            }
        }

        function renderHistoryTab() {
            const history = state.data.history;
            if (els.historyCount) {
                els.historyCount.textContent = `${history.length} ${history.length === 1 ? 'registro' : 'registros'}`;
            }
            if (!els.historyList) return;
            if (history.length === 0) {
                els.historyList.replaceChildren(renderEmptyNode('Nenhuma negociação registrada ainda.', 'history'));
                return;
            }
            const mkHistCell = (label, val, cls = '') => {
                const c = makeEl('div', 'mk-hist-cell');
                c.append(makeEl('span', 'mk-hist-label', label), makeEl('strong', `mk-hist-val${cls ? ` ${cls}` : ''}`, val));
                return c;
            };
            const rows = history.map((entry) => {
                const row = makeEl('article', 'mk-history-row');
                const badge = makeEl('span', `mk-role-badge ${entry.role === 'sell' ? 'is-sell' : 'is-buy'}`, entry.roleLabel);
                const itemCell = makeEl('div', 'mk-row-main');
                const frame = makeEl('div', 'mk-item-icon-frame');
                const img = makeEl('img', 'mk-item-icon');
                img.src = entry.icon;
                img.alt = entry.name;
                img.addEventListener('error', () => {
                    if (img.src !== FALLBACK_ITEM_ICON) img.src = FALLBACK_ITEM_ICON;
                });
                frame.appendChild(img);
                const meta = makeEl('div', 'mk-row-meta');
                meta.append(
                    makeEl('div', 'mk-row-title', `${entry.name} (x${entry.quantity})`),
                    makeEl('div', 'mk-row-sub', `${formatTimestamp(entry.createdAt)}${entry.counterparty ? ` · ${entry.counterparty}` : ''}`),
                );
                itemCell.append(frame, meta);

                row.append(
                    badge,
                    itemCell,
                    mkHistCell('Unitário', `${entry.unitPrice} G`, 'is-gold'),
                    mkHistCell('Bruto', `${entry.gross} G`),
                    mkHistCell('Taxa', entry.fee > 0 ? `-${entry.fee} G` : '0 G', entry.fee > 0 ? 'is-fee' : ''),
                    mkHistCell('Líquido', `${entry.net} G`, 'is-net'),
                );
                return row;
            });
            els.historyList.replaceChildren(...rows);
        }

        function renderActiveTab() {
            if (state.tab === 'orderbook') renderOrderBook();
            else if (state.tab === 'sell') renderSellTab();
            else if (state.tab === 'my') renderMyTab();
            else if (state.tab === 'history') renderHistoryTab();
        }

        function render() {
            if (!els.overlay) return;
            els.overlay.classList.toggle('hidden', !state.open);
            if (!state.open) return;
            renderHeader();
            renderTabs();
            renderFeedback();
            renderActiveTab();
        }

        function bindEvents() {
            if (!doc) return;
            els.refreshBtn?.addEventListener('click', () => emitEvent('market:getState', {}));
            els.closeBtn?.addEventListener('click', () => emitEvent('market:close', {}));

            els.tabOrderbook?.addEventListener('click', () => switchTab('orderbook'));
            els.tabSell?.addEventListener('click', () => switchTab('sell'));
            els.tabMy?.addEventListener('click', () => switchTab('my'));
            els.tabHistory?.addEventListener('click', () => switchTab('history'));

            els.searchInput?.addEventListener('input', (ev) => {
                state.search = String(ev?.target?.value ?? els.searchInput.value ?? '');
                renderOrderBook();
            });
            els.sortSelect?.addEventListener('change', (ev) => {
                state.sort = String(ev?.target?.value ?? els.sortSelect.value ?? 'price_asc');
                renderOrderBook();
            });

            els.buyOne?.addEventListener('click', () => { state.buyQty = 1; renderBuyBar(); });
            els.buyDec?.addEventListener('click', () => { state.buyQty = clampBuyQty(state.buyQty - 1); renderBuyBar(); });
            els.buyInc?.addEventListener('click', () => { state.buyQty = clampBuyQty(state.buyQty + 1); renderBuyBar(); });
            els.buyAll?.addEventListener('click', () => {
                state.buyQty = state.selectedListing ? state.selectedListing.quantity : 1;
                renderBuyBar();
            });
            els.buyInput?.addEventListener('input', (ev) => {
                state.buyQty = clampBuyQty(ev?.target?.value ?? els.buyInput.value);
                if (els.buyTotal && state.selectedListing) {
                    els.buyTotal.textContent = formatGalleons(state.buyQty * state.selectedListing.unitPrice);
                }
                if (els.buyConfirm) els.buyConfirm.textContent = `Comprar ${state.buyQty}`;
            });
            els.buyConfirm?.addEventListener('click', () => {
                if (!state.selectedListing) return;
                const qty = clampBuyQty(state.buyQty);
                const target = state.selectedListing;
                state.buyBarOpen = false;
                renderBuyBar();
                emitBuyListing(target, qty);
            });
            els.buyCancel?.addEventListener('click', () => {
                state.buyBarOpen = false;
                renderBuyBar();
            });

            els.sellSearch?.addEventListener('input', (ev) => {
                state.sellSearch = String(ev?.target?.value ?? els.sellSearch.value ?? '');
                renderSellTab();
            });
            els.sellQtyOne?.addEventListener('click', () => { state.sellQty = 1; renderSellTab(); });
            els.sellQtyDec?.addEventListener('click', () => { state.sellQty = clampSellQty(state.sellQty - 1); renderSellTab(); });
            els.sellQtyInc?.addEventListener('click', () => { state.sellQty = clampSellQty(state.sellQty + 1); renderSellTab(); });
            els.sellQtyAll?.addEventListener('click', () => {
                state.sellQty = state.selectedSellItem ? state.selectedSellItem.quantity : 1;
                renderSellTab();
            });
            els.sellQty?.addEventListener('input', (ev) => {
                state.sellQty = clampSellQty(ev?.target?.value ?? els.sellQty.value);
                renderSellPreview();
            });
            els.sellUnitPrice?.addEventListener('input', (ev) => {
                state.sellUnitPrice = String(ev?.target?.value ?? els.sellUnitPrice.value ?? '');
                renderSellPreview();
            });
            els.sellClear?.addEventListener('click', () => {
                state.selectedSellItem = null;
                state.sellQty = 1;
                state.sellUnitPrice = '';
                if (els.sellUnitPrice) els.sellUnitPrice.value = '';
                renderSellTab();
            });
            els.sellForm?.addEventListener('submit', (ev) => {
                ev?.preventDefault?.();
                emitCreateListing();
            });
        }

        function syncSelections() {
            if (state.selectedListing) {
                const updated = state.data.listings.find((l) => l.listingId === state.selectedListing.listingId);
                if (updated) state.selectedListing = updated;
                else {
                    state.selectedListing = null;
                    state.buyBarOpen = false;
                }
            }
            if (state.selectedSellItem) {
                const updated = state.data.backpackItems.find((it) => it.serverKey && state.selectedSellItem.serverKey
                    ? it.serverKey === state.selectedSellItem.serverKey
                    : it.itemId === state.selectedSellItem.itemId);
                if (updated) state.selectedSellItem = updated;
                else state.selectedSellItem = null;
            }
        }

        function open(payload) {
            state.open = true;
            state.data = normalizeState(payload);
            state.priceDiscovery = state.data.priceDiscovery;
            state.feedback = null;
            state.buyBarOpen = false;
            syncSelections();
            render();
        }

        function applyState(payload) {
            state.data = normalizeState(payload);
            state.inFlightKey = null;
            if (state.data.priceDiscovery) state.priceDiscovery = state.data.priceDiscovery;
            syncSelections();
            render();
        }

        function applyResult(raw) {
            const res = raw && typeof raw === 'object' ? raw : {};
            state.inFlightKey = null;
            if (res.state && typeof res.state === 'object') {
                state.data = normalizeState(res.state);
                syncSelections();
            }
            if (res.ok) {
                setFeedback('success', res.message || 'Operação concluída com sucesso no Mercado Bruxo.');
            } else {
                const code = String(res.code || '').trim();
                const reason = res.reason || res.message || res.error || 'Operação recusada pelo Mercado Bruxo.';
                const msg = code ? `${reason} (${code})` : reason;
                const isWarn = /saldo|insufficient|fund|self|proprio|próprio|esgotad/i.test(`${code} ${reason}`);
                setFeedback(isWarn ? 'warning' : 'error', msg);
            }
            render();
        }

        function applyPriceDiscovery(raw) {
            const pd = normalizePriceDiscovery(raw);
            if (!pd) return;
            state.priceDiscovery = pd;
            if (state.open && state.tab === 'orderbook') {
                renderPriceDiscovery();
            }
        }

        function close() {
            state.open = false;
            state.inFlightKey = null;
            state.buyBarOpen = false;
            render();
        }

        bindElements();
        bindEvents();

        return {
            state,
            open,
            applyState,
            applyResult,
            applyPriceDiscovery,
            close,
            render,
            switchTab,
            emitCreateListing,
            emitBuyListing,
            emitCancelListing,
            emitClaimDelivery,
            emitPriceDiscovery,
            computeListingPreview,
        };
    }

    const api = Object.freeze({
        FALLBACK_ITEM_ICON,
        CATEGORY_LABELS,
        generateIdempotencyKey,
        resolveItemIcon,
        normalizeCategory,
        computeListingPreview,
        formatRemainingTime,
        normalizeState,
        normalizePriceDiscovery,
        filterAndSortListings,
        createController,
    });

    if (root && typeof root === 'object') {
        root.ViccsMarketModal = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }

    // Boot automático no navegador (CEF)
    if (typeof document !== 'undefined' && typeof document.getElementById === 'function' && document.getElementById('market-overlay')) {
        const ctrl = createController();
        root.__viccsMarketController = ctrl;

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

        onClientEvent('viccs:market:open', (raw) => ctrl.open(parseMsg(raw)));
        onClientEvent('viccs:market:state', (raw) => ctrl.applyState(parseMsg(raw)));
        onClientEvent('viccs:market:result', (raw) => ctrl.applyResult(parseMsg(raw)));
        onClientEvent('viccs:market:priceDiscovery', (raw) => ctrl.applyPriceDiscovery(parseMsg(raw)));
        onClientEvent('viccs:market:close', () => ctrl.close());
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
                        root.callEvent('market:close', '{}');
                    }
                }
            });
        }

        if (typeof root.callEvent === 'function') {
            root.callEvent('market:ready', '{}');
        }
    }
}(typeof window !== 'undefined' ? window : globalThis));
