// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Wave 1.20.3.0.0.12z Tests (Mercado Global UI +
// Bridge Client + Fix Categorias/Ícones Ferramentas em Gringottes)
// Arquivo: server/tests/fix-3012z-market-ui.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const GRINGOTTES_JS = path.join(ROOT, 'resources/viccs-ui/ui/gringottes/app.js');
const MARKET_DIR = path.join(ROOT, 'resources/viccs-ui/ui/market');
const MARKET_HTML = path.join(MARKET_DIR, 'index.html');
const MARKET_CSS = path.join(MARKET_DIR, 'styles.css');
const MARKET_JS = path.join(MARKET_DIR, 'app.js');
const CLIENT_MAIN = path.join(ROOT, 'resources/viccs-ui/client/main.js');
const ITEMS_DIR = path.join(ROOT, 'resources/viccs-ui/ui/assets/hl/items');

function createClassList(el) {
    const getSet = () => new Set(String(el.className || '').split(/\s+/).filter(Boolean));
    const sync = (set) => { el.className = [...set].join(' '); };
    return {
        add(...names) {
            const s = getSet();
            names.forEach((n) => { if (n) s.add(n); });
            sync(s);
        },
        remove(...names) {
            const s = getSet();
            names.forEach((n) => s.delete(n));
            sync(s);
        },
        toggle(name, force) {
            const s = getSet();
            const shouldAdd = force !== undefined ? Boolean(force) : !s.has(name);
            if (shouldAdd) s.add(name);
            else s.delete(name);
            sync(s);
            return shouldAdd;
        },
        contains(name) {
            return getSet().has(name);
        },
    };
}

function createFakeTextNode(text) {
    return { nodeType: 3, textContent: String(text), children: [], parentNode: null };
}

function createFakeElement(tag) {
    const el = {
        tagName: String(tag).toUpperCase(),
        className: '',
        id: '',
        type: '',
        src: '',
        alt: '',
        title: '',
        value: '',
        disabled: false,
        hidden: false,
        textContent: '',
        children: [],
        parentNode: null,
        attrs: {},
        listeners: {},
        style: {},
        setAttribute(name, val) {
            const str = String(val);
            this.attrs[name] = str;
            if (name === 'class') this.className = str;
            if (name === 'id') this.id = str;
            if (name === 'src') this.src = str;
        },
        getAttribute(name) {
            if (name === 'class') return this.className;
            if (name === 'id') return this.id;
            if (name === 'src') return this.src;
            return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
        },
        appendChild(child) {
            if (child && typeof child === 'object') {
                child.parentNode = this;
                this.children.push(child);
            }
            return child;
        },
        append(...nodes) {
            for (const n of nodes) {
                if (n && typeof n === 'object') this.appendChild(n);
                else if (n !== undefined && n !== null) this.appendChild(createFakeTextNode(String(n)));
            }
        },
        replaceChildren(...nodes) {
            this.children = [];
            this.append(...nodes);
        },
        addEventListener(ev, fn) {
            if (!this.listeners[ev]) this.listeners[ev] = [];
            this.listeners[ev].push(fn);
        },
        dispatch(ev, eventObj = {}) {
            for (const fn of (this.listeners[ev] || [])) {
                fn({ type: ev, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...eventObj });
            }
        },
        click() {
            this.dispatch('click');
        },
    };
    el.classList = createClassList(el);
    return el;
}

function findAll(root, predicate, out = []) {
    if (!root || typeof root !== 'object') return out;
    if (predicate(root)) out.push(root);
    for (const child of root.children || []) {
        findAll(child, predicate, out);
    }
    return out;
}

function findOne(root, predicate) {
    return findAll(root, predicate)[0] || null;
}

function createMarketDocument() {
    const byId = new Map();
    const ids = [
        'market-overlay', 'mk-identity', 'mk-balance-text', 'mk-fee-text',
        'mk-refresh-btn', 'mk-close-btn', 'mk-feedback',
        'mk-tab-orderbook', 'mk-tab-sell', 'mk-tab-my', 'mk-tab-history', 'mk-my-badge',
        'mk-panel-orderbook', 'mk-panel-sell', 'mk-panel-my', 'mk-panel-history',
        'mk-search-input', 'mk-category-filters', 'mk-sort-select',
        'mk-listings-count', 'mk-listings-grid',
        'mk-pd-window', 'mk-pd-empty', 'mk-pd-body', 'mk-pd-icon', 'mk-pd-name', 'mk-pd-code',
        'mk-pd-avg', 'mk-pd-min', 'mk-pd-max', 'mk-pd-volume', 'mk-pd-sales', 'mk-pd-lowest', 'mk-pd-npc',
        'mk-buy-bar', 'mk-buy-icon', 'mk-buy-name', 'mk-buy-avail',
        'mk-buy-one', 'mk-buy-dec', 'mk-buy-input', 'mk-buy-inc', 'mk-buy-all',
        'mk-buy-total', 'mk-buy-confirm', 'mk-buy-cancel',
        'mk-sell-count', 'mk-sell-search', 'mk-sell-backpack-grid',
        'mk-sell-empty', 'mk-sell-form', 'mk-sell-icon', 'mk-sell-name', 'mk-sell-avail',
        'mk-sell-qty', 'mk-sell-qty-one', 'mk-sell-qty-dec', 'mk-sell-qty-inc', 'mk-sell-qty-all',
        'mk-sell-unit-price', 'mk-preview-gross', 'mk-preview-fee-label', 'mk-preview-fee',
        'mk-preview-net', 'mk-sell-submit', 'mk-sell-clear',
        'mk-deliveries-count', 'mk-deliveries-list', 'mk-my-listings-count', 'mk-my-listings-list',
        'mk-history-count', 'mk-history-list',
    ];
    for (const id of ids) {
        const el = createFakeElement('div');
        el.id = id;
        byId.set(id, el);
    }
    return {
        byId,
        document: {
            documentElement: createFakeElement('html'),
            getElementById: (id) => byId.get(id) || null,
            createElement: (tag) => createFakeElement(tag),
            createTextNode: (txt) => createFakeTextNode(txt),
        },
    };
}

test('12z ui/gringottes: categoria Ferramentas (tool) e ícones de ferramentas existentes', () => {
    delete require.cache[require.resolve(GRINGOTTES_JS)];
    const gr = require(GRINGOTTES_JS);

    assert.equal(gr.CATEGORY_LABELS.tool, 'Ferramentas');
    const st = gr.normalizeState({
        opened: true,
        backpackItems: [
            { itemId: 'ls_axe_01', name: 'Machado de Lenhador', category: 'ferramentas', quantity: 1 },
            { itemId: 'ls_pickaxe_01', name: 'Picareta de Ferro', category: 'tool', quantity: 1 },
            { itemId: 'ls_sickle_01', name: 'Foice de Colheita', category: 'foice', quantity: 1 },
            { itemId: 'custom_hammer', name: 'Martelo', category: 'machado', quantity: 1 },
        ],
    });
    for (const it of st.backpackItems) {
        assert.equal(it.category, 'tool', `categoria esperada 'tool' para ${it.itemId}`);
        assert.equal(it.categoryLabel, 'Ferramentas');
    }

    for (const probe of [
        { itemId: 'ls_axe_bronze', name: 'Machado' },
        { itemId: 'ls_pickaxe_iron', name: 'Picareta' },
        { itemId: 'ls_sickle_silver', name: 'Foice' },
    ]) {
        const iconUrl = gr.resolveItemIcon(probe);
        assert.ok(iconUrl.startsWith('fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_'), `ícone esperado de lifeskills: ${iconUrl}`);
        const relPath = iconUrl.replace('fw://resources/viccs-ui/', '');
        assert.equal(fs.existsSync(path.join(ROOT, 'resources/viccs-ui', relPath)), true, `ícone inexistente em disco: ${relPath}`);
    }
});

test('12z contrato E2E real servidor -> ui/market (myDeliveries, myTrades, priceStatsByItem, stats aninhado, fee floor e filtro ativos)', () => {
    delete require.cache[require.resolve(MARKET_JS)];
    const mk = require(MARKET_JS);
    const prev = mk.computeListingPreview(10, 1, 5, 0);
    assert.equal(prev.gross, 10);
    assert.equal(prev.fee, 0); // Math.floor(10 * 5 / 100) === 0 (casando com market-service.js)
    assert.equal(prev.net, 10);

    const st = mk.normalizeState({
        ok: true,
        state: {
            characterId: 42,
            balance: 200,
            feePercent: 5,
            minFeeGalleons: 0,
            listings: [],
            myListings: [
                { id: 1, sellerCharId: 42, itemId: 'ls_axe_t2', quantity: 1, unitPrice: 50, status: 'active' },
                { id: 2, sellerCharId: 42, itemId: 'ls_axe_t2', quantity: 1, unitPrice: 40, status: 'sold' },
            ],
            myDeliveries: [
                { id: 10, recipientCharId: 42, kind: 'galleons', galleons: 38, reason: 'sale_payout' },
            ],
            myTrades: [
                { id: 99, sellerCharId: 42, buyerCharId: 77, itemId: 'ls_axe_t2', quantity: 1, unitPrice: 40, grossTotal: 40, feeGalleons: 2, netSeller: 38, tradedAt: '2026-12-31T20:00:00Z' },
                { id: 100, sellerCharId: 77, buyerCharId: 42, itemId: 'butterbeer', quantity: 2, unitPrice: 5, grossTotal: 10, feeGalleons: 0, netSeller: 10, tradedAt: '2026-12-31T21:00:00Z' },
            ],
            priceStatsByItem: {
                ls_axe_t2: { itemId: 'ls_axe_t2', avg: 40, min: 35, max: 45, totalQty: 3, tradeCount: 2 },
            },
            priceDiscovery: {
                itemId: 'ls_axe_t2',
                windowDays: 7,
                stats: { avg: 40, min: 35, max: 45, totalQty: 3, tradeCount: 2 },
                npcReference: { buyPrice: 50, sellPrice: 25 },
                lowestAsk: 42,
            },
        },
    });
    assert.equal(st.myListings.length, 1);
    assert.equal(st.myListings[0].listingId, '1');
    assert.equal(st.deliveries.length, 1);
    assert.equal(st.history.length, 2);
    assert.equal(st.history[0].role, 'sell');
    assert.equal(st.history[0].gross, 40);
    assert.equal(st.history[0].fee, 2);
    assert.equal(st.history[0].net, 38);
    assert.equal(st.history[1].role, 'buy');
    assert.ok(st.priceDiscoveryByItem.ls_axe_t2);
    assert.equal(st.priceDiscovery.avgPrice, 40);
    assert.equal(st.priceDiscovery.minPrice, 35);
    assert.equal(st.priceDiscovery.maxPrice, 45);
    assert.equal(st.priceDiscovery.volume, 3);
    assert.equal(st.priceDiscovery.salesCount, 2);
    assert.equal(st.priceDiscovery.lowestAsk, 42);
    assert.equal(st.priceDiscovery.npcReferencePrice, 25);
});

test('12z ui/market: bridge CEF via window.addEventListener (CustomEvent.detail), zero duplo disparo e ESC', () => {
    const { byId, document } = createMarketDocument();
    const winListeners = new Map();
    const hmpListeners = new Map();
    const webListeners = new Map();
    const callEvents = [];

    const fakeWindow = {
        document,
        addEventListener(ev, fn) {
            if (!winListeners.has(ev)) winListeners.set(ev, []);
            winListeners.get(ev).push(fn);
        },
        hmp: {
            on(ev, fn) {
                if (!hmpListeners.has(ev)) hmpListeners.set(ev, []);
                hmpListeners.get(ev).push(fn);
            },
        },
        Web: {
            on(ev, fn) {
                if (!webListeners.has(ev)) webListeners.set(ev, []);
                webListeners.get(ev).push(fn);
            },
        },
        callEvent(ev, payload) {
            callEvents.push({ ev, payload });
        },
    };
    fakeWindow.window = fakeWindow;

    const sandbox = {
        window: fakeWindow,
        document,
        console,
        Date,
        Math,
        JSON,
        Object,
        Array,
        String,
        Number,
        Boolean,
        Set,
        RegExp,
        Error,
        setTimeout,
        clearTimeout,
    };

    vm.runInNewContext(fs.readFileSync(MARKET_JS, 'utf8'), sandbox, { filename: 'ui/market/app.js' });

    assert.ok(callEvents.some((e) => e.ev === 'market:ready'), 'deve emitir market:ready no boot');
    for (const ev of [
        'viccs:market:open',
        'viccs:market:state',
        'viccs:market:result',
        'viccs:market:priceDiscovery',
        'viccs:market:close',
        'viccs:ui:theme',
    ]) {
        assert.equal((winListeners.get(ev) || []).length, 1, `listener único esperado em addEventListener para ${ev}`);
        assert.equal((hmpListeners.get(ev) || []).length, 0, `zero registro duplicado em hmp.on para ${ev}`);
        assert.equal((webListeners.get(ev) || []).length, 0, `zero registro duplicado em Web.on para ${ev}`);
    }

    // Intercepta applyState para provar zero duplo disparo
    let openCalls = 0;
    const origOpen = fakeWindow.__viccsMarketController.open;
    fakeWindow.__viccsMarketController.open = (payload) => {
        openCalls += 1;
        return origOpen.call(fakeWindow.__viccsMarketController, payload);
    };

    for (const fn of winListeners.get('viccs:market:open')) {
        fn({ type: 'viccs:market:open', detail: JSON.stringify({ myCharId: 'c1', balance: 250, feePct: 5, listings: [] }) });
    }
    assert.equal(openCalls, 1, 'viccs:market:open deve disparar exatamente uma vez');
    assert.equal(byId.get('market-overlay').classList.contains('hidden'), false);
    assert.equal(byId.get('mk-balance-text').textContent, '250 Galeões');
    assert.equal(byId.get('mk-fee-text').textContent, 'Taxa: 5%');

    // Tema via CustomEvent.detail
    for (const fn of winListeners.get('viccs:ui:theme')) {
        fn({ type: 'viccs:ui:theme', detail: { house: 'ravenclaw' } });
    }
    assert.equal(document.documentElement.getAttribute('data-house-theme'), 'ravenclaw');

    // ESC fecha emitindo market:close
    for (const fn of winListeners.get('keydown')) {
        fn({ key: 'Escape', preventDefault() {} });
    }
    assert.ok(callEvents.some((e) => e.ev === 'market:close'));

    // Close via CustomEvent.detail
    for (const fn of winListeners.get('viccs:market:close')) {
        fn({ type: 'viccs:market:close', detail: {} });
    }
    assert.equal(byId.get('market-overlay').classList.contains('hidden'), true);
});

test('12z ui/market: Order Book search/filter/sort, Price Discovery, preview taxa 5% e emits com idempotencyKey', () => {
    delete require.cache[require.resolve(MARKET_JS)];
    const mk = require(MARKET_JS);
    const { byId, document } = createMarketDocument();
    const emitted = [];
    const ctrl = mk.createController({
        document,
        emit: (ev, payload) => emitted.push({ ev, payload }),
    });

    const now = Date.now();
    ctrl.open({
        myCharId: 'char_me',
        characterName: 'Hermione',
        balance: 500,
        feePct: 5,
        listings: [
            { listingId: 'l1', itemId: 'ls_axe_01', name: 'Machado de Carvalho', category: 'tool', sellerCharId: 'char_other', sellerName: 'Hagrid', quantity: 1, unitPrice: 120, createdAt: now - 3600_000, expiresAt: now + 86400_000 },
            { listingId: 'l2', itemId: 'mandrake', name: 'Mandrágora', category: 'ingredient', sellerCharId: 'char_other2', sellerName: 'Neville', quantity: 5, unitPrice: 30, createdAt: now - 600_000, expiresAt: now + 7200_000 },
            { listingId: 'l3', itemId: 'butterbeer', name: 'Cerveja Amanteigada', category: 'consumable', sellerCharId: 'char_me', sellerName: 'Hermione', quantity: 2, unitPrice: 15, createdAt: now - 100_000, expiresAt: now + 3600_000 },
        ],
        backpackItems: [
            { itemKey: 'c:mandrake:v1', itemId: 'mandrake', name: 'Mandrágora Fresca', category: 'ingredient', quantity: 10 },
        ],
        myListings: [
            { listingId: 'l3', itemId: 'butterbeer', name: 'Cerveja Amanteigada', quantity: 2, unitPrice: 15, expiresAt: now + 3600_000 },
        ],
        deliveries: [
            { deliveryId: 'd1', kind: 'galleons', amount: 190, reason: 'Venda offline de Mandrágora' },
        ],
        history: [
            { tradeId: 't1', role: 'sell', itemId: 'mandrake', name: 'Mandrágora', quantity: 2, unitPrice: 100, gross: 200, fee: 10, net: 190, counterparty: 'Ron' },
        ],
    });

    // Busca/filtro/ordenação
    assert.equal(mk.filterAndSortListings(ctrl.state.data.listings, { sort: 'price_asc' })[0].listingId, 'l3');
    assert.equal(mk.filterAndSortListings(ctrl.state.data.listings, { sort: 'price_desc' })[0].listingId, 'l1');
    assert.equal(mk.filterAndSortListings(ctrl.state.data.listings, { sort: 'newest' })[0].listingId, 'l3');
    assert.equal(mk.filterAndSortListings(ctrl.state.data.listings, { sort: 'volume' })[0].listingId, 'l2');
    assert.equal(mk.filterAndSortListings(ctrl.state.data.listings, { category: 'tool' }).length, 1);
    assert.equal(mk.filterAndSortListings(ctrl.state.data.listings, { search: 'ls_axe' }).length, 1);

    // Anúncio próprio fica desabilitado com rótulo "Seu anúncio"
    const ownCard = findOne(byId.get('mk-listings-grid'), (el) => el.getAttribute?.('data-mk-listing-id') === 'l3');
    const ownBtn = findOne(ownCard, (el) => el.getAttribute?.('data-mk-action') === 'buyListing');
    assert.equal(ownBtn.disabled, true);
    assert.equal(ownBtn.textContent, 'Seu anúncio');

    // Comprar unitário emite market:buyListing + priceDiscovery
    const axeCard = findOne(byId.get('mk-listings-grid'), (el) => el.getAttribute?.('data-mk-listing-id') === 'l1');
    const axeBuyBtn = findOne(axeCard, (el) => el.getAttribute?.('data-mk-action') === 'buyListing');
    axeBuyBtn.click();
    assert.ok(emitted.some((e) => e.ev === 'market:priceDiscovery' && e.payload.itemId === 'ls_axe_01'));
    const buyEv = emitted.find((e) => e.ev === 'market:buyListing');
    assert.ok(buyEv);
    assert.equal(buyEv.payload.listingId, 'l1');
    assert.equal(buyEv.payload.quantity, 1);
    assert.match(buyEv.payload.idempotencyKey, /^mk_\d+_[a-z0-9]+$/);

    // Price Discovery renderiza métricas completas
    ctrl.applyPriceDiscovery({
        itemId: 'ls_axe_01',
        name: 'Machado de Carvalho',
        avgPrice: 115,
        minPrice: 95,
        maxPrice: 140,
        volume: 12,
        salesCount: 9,
        lowestAsk: 120,
        npcReferencePrice: 80,
    });
    assert.equal(byId.get('mk-pd-body').classList.contains('hidden'), false);
    assert.equal(byId.get('mk-pd-avg').textContent, '115 Galeões');
    assert.equal(byId.get('mk-pd-min').textContent, '95 Galeões');
    assert.equal(byId.get('mk-pd-max').textContent, '140 Galeões');
    assert.equal(byId.get('mk-pd-volume').textContent, '12');
    assert.equal(byId.get('mk-pd-sales').textContent, '9');
    assert.equal(byId.get('mk-pd-lowest').textContent, '120 Galeões');
    assert.equal(byId.get('mk-pd-npc').textContent, '80 Galeões');

    // Aba Anunciar (Escrow) com preview de taxa 5%
    ctrl.switchTab('sell');
    const bpCard = findOne(byId.get('mk-sell-backpack-grid'), (el) => el.getAttribute?.('data-mk-sell-item-id') === 'mandrake');
    bpCard.click();
    byId.get('mk-sell-qty').dispatch('input', { target: { value: '4' } });
    byId.get('mk-sell-unit-price').dispatch('input', { target: { value: '50' } });
    assert.equal(byId.get('mk-preview-gross').textContent, '200 Galeões');
    assert.equal(byId.get('mk-preview-fee-label').textContent, 'Taxa (5%)');
    assert.equal(byId.get('mk-preview-fee').textContent, '-10 Galeões');
    assert.equal(byId.get('mk-preview-net').textContent, '190 Galeões');

    byId.get('mk-sell-form').dispatch('submit');
    const createEv = emitted.find((e) => e.ev === 'market:createListing');
    assert.ok(createEv);
    assert.equal(createEv.payload.itemKey, 'c:mandrake:v1');
    assert.equal(createEv.payload.quantity, 4);
    assert.equal(createEv.payload.unitPrice, 50);
    assert.match(createEv.payload.idempotencyKey, /^mk_\d+_[a-z0-9]+$/);

    // Aba Meus Anúncios & Entregas: Resgatar + Cancelar (Estorno)
    ctrl.switchTab('my');
    const delRow = findOne(byId.get('mk-deliveries-list'), (el) => el.getAttribute?.('data-mk-delivery-id') === 'd1');
    findOne(delRow, (el) => el.getAttribute?.('data-mk-action') === 'claimDelivery').click();
    const claimEv = emitted.find((e) => e.ev === 'market:claimDelivery');
    assert.ok(claimEv);
    assert.equal(claimEv.payload.deliveryId, 'd1');
    assert.match(claimEv.payload.idempotencyKey, /^mk_\d+_[a-z0-9]+$/);

    const myRow = findOne(byId.get('mk-my-listings-list'), (el) => el.getAttribute?.('data-mk-my-listing-id') === 'l3');
    findOne(myRow, (el) => el.getAttribute?.('data-mk-action') === 'cancelListing').click();
    const cancelEv = emitted.find((e) => e.ev === 'market:cancelListing');
    assert.ok(cancelEv);
    assert.equal(cancelEv.payload.listingId, 'l3');
    assert.match(cancelEv.payload.idempotencyKey, /^mk_\d+_[a-z0-9]+$/);

    // Histórico renderiza linha com papel Venda
    ctrl.switchTab('history');
    assert.equal(byId.get('mk-history-count').textContent, '1 registro');
    assert.equal(byId.get('mk-history-list').children.length, 1);

    // Chaves idempotentes todas distintas
    const keys = [buyEv.payload.idempotencyKey, createEv.payload.idempotencyKey, claimEv.payload.idempotencyKey, cancelEv.payload.idempotencyKey];
    assert.equal(new Set(keys).size, 4);
});

test('12z client bridge: marketView zIndex 219, forwarding, bloqueio de hotkeys, watchdog 3500ms, rollback e resourceStop', () => {
    const serverListeners = new Map();
    const webListeners = new Map();
    const webEmitted = [];
    const serverEmitted = [];
    const shortcuts = new Map();
    const notifications = [];
    const swallowed = [];
    const timers = [];
    let nextTimerId = 1;
    let createdSpec = null;
    let leaseActive = false;
    let showShouldThrow = false;
    let hiddenCalls = 0;
    let destroyed = false;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        setTimeout: (fn, ms) => {
            const id = nextTimerId++;
            timers.push({ id, fn, ms, cleared: false });
            return id;
        },
        clearTimeout: (id) => {
            const t = timers.find((item) => item.id === id);
            if (t) t.cleared = true;
        },
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: (name) => {
                if (name === 'hmp-ui') return { notify: (msg) => notifications.push(msg) };
                return {
                    input: {
                        shortcuts: {
                            register: (spec) => {
                                shortcuts.set(spec.id, spec);
                                return () => shortcuts.delete(spec.id);
                            },
                        },
                        controls: {
                            held: () => false,
                            acquire: () => {
                                leaseActive = true;
                                return { release: () => { leaseActive = false; } };
                            },
                        },
                    },
                    ui: { notify: (msg) => notifications.push(msg) },
                };
            },
        },
        Events: {
            on: (ev, fn) => serverListeners.set(ev, fn),
            emit: () => {},
            emitServer: (ev, payload) => serverEmitted.push({ ev, payload }),
        },
        Web: {
            createView: (url, opts) => {
                if (url.includes('/market/')) {
                    createdSpec = { url, opts };
                    return 99;
                }
                return 1;
            },
            on: (viewId, ev, fn) => {
                if (viewId === 99) webListeners.set(ev, fn);
            },
            emit: (viewId, ev, payload) => {
                if (viewId === 99) webEmitted.push({ ev, payload });
            },
            showView: (viewId) => {
                if (viewId === 99 && showShouldThrow) throw new Error('CEF market crash');
            },
            hideView: (viewId) => { if (viewId === 99) hiddenCalls += 1; },
            focusView: () => {},
            destroyView: (viewId) => { if (viewId === 99) destroyed = true; },
        },
        Game: {
            setPauseMenuEnabled: () => {},
            areControlsLocked: () => false,
            setKeySwallowed: (key, val) => swallowed.push({ key, val }),
        },
    };

    vm.runInNewContext(fs.readFileSync(CLIENT_MAIN, 'utf8'), sandbox, { filename: 'viccs-ui/client/main.js' });

    // Open antes de market:ready arma watchdog 3500ms
    serverListeners.get('viccs:market:open')(JSON.stringify({ balance: 100 }));
    assert.ok(createdSpec);
    assert.equal(createdSpec.url, 'fw://resources/viccs-ui/ui/market/index.html');
    assert.equal(createdSpec.opts.zIndex, 219);
    const wd = timers.find((t) => t.ms === 3500 && !t.cleared);
    assert.ok(wd, 'watchdog de 3500ms deve ser agendado quando market:ready não chegou');

    // Dispara watchdog sem ready -> libera lease, esconde view, escape nunca fica engolido e notifica
    wd.fn();
    assert.equal(leaseActive, false);
    assert.ok(hiddenCalls >= 1);
    assert.equal(swallowed.some((s) => s.key === 'escape' && s.val === true), false);
    assert.ok(notifications.length >= 1);

    // Exceção em showView após ready faz rollback completo (solta lease e escape)
    showShouldThrow = true;
    webListeners.get('market:ready')();
    serverListeners.get('viccs:market:open')(JSON.stringify({ balance: 100 }));
    assert.equal(leaseActive, false, 'rollback deve soltar lease em exceção');
    assert.ok(swallowed.some((s) => s.key === 'escape' && s.val === false), 'rollback deve soltar escape em exceção');
    assert.equal(shortcuts.get('market-close-esc').when(), false);

    // Abertura normal com ready funciona, bloqueia outros atalhos e faz forwarding
    showShouldThrow = false;
    serverListeners.get('viccs:market:open')(JSON.stringify({ balance: 300 }));
    assert.equal(leaseActive, true);
    assert.equal(shortcuts.get('market-close-esc').when(), true);
    assert.equal(shortcuts.get('player-book-open').when(), false);
    assert.equal(shortcuts.get('worldmap-toggle').when(), false);
    assert.equal(shortcuts.get('world-drop-pickup-f').when(), false);

    // Forwarding server -> UI
    serverListeners.get('viccs:market:state')(JSON.stringify({ listings: [] }));
    serverListeners.get('viccs:market:result')(JSON.stringify({ ok: true }));
    serverListeners.get('viccs:market:priceDiscovery')(JSON.stringify({ itemId: 'mandrake' }));
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:market:state'));
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:market:result'));
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:market:priceDiscovery'));

    // Forwarding UI -> server
    webListeners.get('market:getState')('{}');
    webListeners.get('market:createListing')('{"itemId":"a","quantity":1,"unitPrice":10,"idempotencyKey":"k1"}');
    webListeners.get('market:buyListing')('{"listingId":"l1","quantity":1,"idempotencyKey":"k2"}');
    webListeners.get('market:cancelListing')('{"listingId":"l1","idempotencyKey":"k3"}');
    webListeners.get('market:claimDelivery')('{"deliveryId":"d1","idempotencyKey":"k4"}');
    webListeners.get('market:priceDiscovery')('{"itemId":"a"}');
    for (const ev of [
        'viccs:market:getState',
        'viccs:market:createListing',
        'viccs:market:buyListing',
        'viccs:market:cancelListing',
        'viccs:market:claimDelivery',
        'viccs:market:priceDiscovery',
    ]) {
        assert.ok(serverEmitted.some((m) => m.ev === ev), `faltou forwarding de ${ev}`);
    }

    // ESC fecha e libera lease + solta escape
    shortcuts.get('market-close-esc').handler();
    assert.equal(leaseActive, false);
    assert.ok(swallowed.some((s) => s.key === 'escape' && s.val === false));
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:market:close'));

    // resourceStop destrói marketView limpa
    serverListeners.get('resourceStop')('viccs-ui');
    assert.equal(destroyed, true);
});

test('12z higiene estática em ui/market/*: zero backdrop-filter, zero emojis, zero text-overflow ellipsis e assets existentes', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [MARKET_HTML, MARKET_CSS, MARKET_JS];
    for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        assert.equal(/backdrop-filter/i.test(content), false, `${path.basename(file)} não pode conter backdrop-filter`);
        assert.equal(/text-overflow\s*:\s*ellipsis/i.test(content), false, `${path.basename(file)} não pode conter text-overflow: ellipsis`);
        assert.equal(emojiRe.test(content), false, `${path.basename(file)} não pode conter emojis`);
    }

    // Verifica que todas as URLs fw://resources/viccs-ui/ui/... referenciadas em index.html existem em disco
    const html = fs.readFileSync(MARKET_HTML, 'utf8');
    const urlMatches = html.match(/fw:\/\/resources\/viccs-ui\/ui\/[^\s"'>)]+/g) || [];
    assert.ok(urlMatches.length >= 3, 'index.html deve referenciar ícone do vendor, galeões e mochila');
    for (const url of urlMatches) {
        const rel = url.replace('fw://resources/viccs-ui/ui/', '');
        const full = path.join(ROOT, 'resources/viccs-ui/ui', rel);
        assert.equal(fs.existsSync(full), true, `asset ausente em disco: ${full}`);
    }
});
