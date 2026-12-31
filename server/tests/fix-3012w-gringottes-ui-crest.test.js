'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const GRINGOTTES_DIR = path.join(ROOT, 'resources/viccs-ui/ui/gringottes');
const GRINGOTTES_HTML = path.join(GRINGOTTES_DIR, 'index.html');
const GRINGOTTES_CSS = path.join(GRINGOTTES_DIR, 'styles.css');
const GRINGOTTES_JS = path.join(GRINGOTTES_DIR, 'app.js');
const BOOK_GRINGOTTES_JS = path.join(ROOT, 'resources/viccs-ui/ui/book/gringottes-tab.js');
const BOOK_GRINGOTTES_CSS = path.join(ROOT, 'resources/viccs-ui/ui/book/gringottes-tab.css');
const CLIENT_MAIN = path.join(ROOT, 'resources/viccs-ui/client/main.js');
const HUD_HTML = path.join(ROOT, 'resources/viccs-ui/ui/hud/index.html');
const HUD_CSS = path.join(ROOT, 'resources/viccs-ui/ui/hud/styles.css');
const HUD_APP = path.join(ROOT, 'resources/viccs-ui/ui/hud/app.js');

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
    return {
        nodeType: 3,
        textContent: String(text),
        children: [],
        parentNode: null,
    };
}

function createFakeElement(tag, isSvg = false) {
    const el = {
        tagName: String(tag).toUpperCase(),
        isSvg,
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
        querySelector(sel) {
            if (sel && sel.startsWith('.')) {
                const cls = sel.slice(1);
                return findOne(this, (n) => n.classList?.contains(cls));
            }
            return null;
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

function textOf(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.textContent;
    if (node.children && node.children.length > 0) {
        return node.children.map(textOf).join('');
    }
    return String(node.textContent || '');
}

function createGringottesDocument() {
    const byId = new Map();
    const ids = [
        'gringottes-overlay', 'gr-identity', 'gr-header-vault',
        'gr-capacity-text', 'gr-capacity-bar', 'gr-capacity-fill', 'gr-capacity-breakdown',
        'gr-expand-btn', 'gr-expand-label', 'gr-expand-sub', 'gr-refresh-btn', 'gr-close-btn',
        'gr-feedback', 'gr-ritual-view', 'gr-open-account-btn', 'gr-vault-view',
        'gr-search-input', 'gr-category-filters', 'gr-sort-select',
        'gr-backpack-panel', 'gr-backpack-count', 'gr-full-banner', 'gr-backpack-list',
        'gr-vault-panel', 'gr-vault-count', 'gr-vault-list',
        'gr-qty-bar', 'gr-qty-icon', 'gr-qty-name', 'gr-qty-avail',
        'gr-qty-one', 'gr-qty-dec', 'gr-qty-input', 'gr-qty-inc', 'gr-qty-all',
        'gr-qty-confirm', 'gr-qty-cancel',
    ];
    for (const id of ids) {
        const el = createFakeElement('div');
        el.id = id;
        byId.set(id, el);
    }
    const capBox = createFakeElement('div');
    capBox.className = 'gr-capacity-box';
    byId.get('gr-header-vault').appendChild(capBox);

    return {
        byId,
        document: {
            documentElement: createFakeElement('html'),
            getElementById: (id) => byId.get(id) || null,
            createElement: (tag) => createFakeElement(tag, false),
            createElementNS: (_ns, tag) => createFakeElement(tag, true),
            createTextNode: (txt) => createFakeTextNode(txt),
        },
    };
}

test('12w ui/gringottes: ritual sem conta e regras obrigatórias em PT-BR', () => {
    const html = fs.readFileSync(GRINGOTTES_HTML, 'utf8');
    assert.match(html, /Ragnok/);
    assert.match(html, /300 espaços iniciais/i);
    assert.match(html, /20, 40 e 60/);
    assert.match(html, /Cristais/i);
    assert.match(html, /Morte não toca/i);
    assert.match(html, /Exclusão apenas junto com o personagem/i);
    assert.match(html, /Sem juros e sem empréstimos/i);
    assert.match(html, /Abrir Conta em Gringottes/);

    delete require.cache[require.resolve(GRINGOTTES_JS)];
    const mod = require(GRINGOTTES_JS);
    const { byId, document } = createGringottesDocument();
    const emitted = [];
    const ctrl = mod.createController({
        document,
        emit: (ev, payload) => emitted.push({ ev, payload }),
    });

    ctrl.open({ opened: false, characterName: 'Alvo', accountNumber: 'HMP-00000099' });
    assert.equal(byId.get('gringottes-overlay').classList.contains('hidden'), false);
    assert.equal(byId.get('gr-ritual-view').classList.contains('hidden'), false);
    assert.equal(byId.get('gr-vault-view').classList.contains('hidden'), true);
    assert.equal(byId.get('gr-header-vault').classList.contains('hidden'), true);
    assert.match(byId.get('gr-identity').textContent, /Alvo/);
    assert.match(byId.get('gr-identity').textContent, /#HMP-00000099/);

    byId.get('gr-open-account-btn').click();
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].ev, 'gringottes:openAccount');
    assert.match(emitted[0].payload.idempotencyKey, /^op_\d+_[a-z0-9]+$/);
});

test('12w ui/gringottes: cofre aberto, capacidade, busca/filtros/ordenação, depositar/retirar com idempotencyKey e estados cheio/vazio/recusado', () => {
    delete require.cache[require.resolve(GRINGOTTES_JS)];
    const mod = require(GRINGOTTES_JS);
    const { byId, document } = createGringottesDocument();
    const emitted = [];
    const ctrl = mod.createController({
        document,
        emit: (ev, payload) => emitted.push({ ev, payload }),
    });

    const openState = {
        opened: true,
        characterName: 'Hermione',
        accountNumber: 'HMP-00000012',
        vault: { used: 2, total: 400, base: 300, levelBonus: 100, expansionBonus: 0 },
        expansion: { addSlots: 50, priceCrystals: 0, bought: 0, max: 4 },
        backpackItems: [
            { itemId: 'galleon', code: 'galleons', name: 'Galeões de Ouro', category: 'currency', quantity: 10 },
            { itemId: 'book_y1', code: 'spellbook-y1', name: 'Livro de Feitiços', category: 'book', quantity: 1 },
        ],
        vaultItems: [
            { itemId: 'mandrake_01', code: 'mandrake', name: 'Mandrágora', category: 'ingredient', quantity: 5 },
            { itemId: 'unknown_relic', code: 'weird-relic', name: 'Amuleto Antigo', category: 'other', quantity: 1 },
        ],
    };

    ctrl.open(openState);
    assert.equal(byId.get('gr-ritual-view').classList.contains('hidden'), true);
    assert.equal(byId.get('gr-vault-view').classList.contains('hidden'), false);
    assert.equal(byId.get('gr-capacity-text').textContent, '2 / 400 espaços');
    assert.equal(byId.get('gr-capacity-breakdown').textContent, 'Base 300 + Nível +100 + Expansões +0');
    assert.equal(byId.get('gr-expand-label').textContent, 'Expandir Cofre (+50)');
    assert.equal(byId.get('gr-expand-sub').textContent, 'Aguardando precificação');
    assert.equal(byId.get('gr-expand-btn').disabled, true);

    // Ícones HL reais e fallback item-generic.png
    const galleonImg = mod.resolveItemIcon({ code: 'galleons', name: 'Galeões' });
    const genericImg = mod.resolveItemIcon({ code: 'xyz-999', name: 'Coisa Misteriosa' });
    assert.equal(galleonImg, 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png');
    assert.equal(genericImg, 'fw://resources/viccs-ui/ui/assets/hl/items/item-generic.png');

    // Busca, filtro e ordenação
    const sortedByQty = mod.filterAndSortItems(ctrl.state.data.backpackItems, { sort: 'quantity' });
    assert.equal(sortedByQty[0].itemId, 'galleon');
    const filteredBook = mod.filterAndSortItems(ctrl.state.data.backpackItems, { category: 'book' });
    assert.equal(filteredBook.length, 1);
    assert.equal(filteredBook[0].itemId, 'book_y1');
    const searched = mod.filterAndSortItems(ctrl.state.data.vaultItems, { search: 'mandr' });
    assert.equal(searched.length, 1);
    assert.equal(searched[0].itemId, 'mandrake_01');

    // Clique em item unitário deposita imediatamente com idempotencyKey única
    const bookCard = findOne(byId.get('gr-backpack-list'), (el) => el.getAttribute?.('data-gr-item-id') === 'book_y1');
    const bookBtn = findOne(bookCard, (el) => el.getAttribute?.('data-gr-transfer') === 'deposit');
    bookBtn.click();
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].ev, 'gringottes:deposit');
    assert.equal(emitted[0].payload.itemId, 'book_y1');
    assert.equal(emitted[0].payload.quantity, 1);
    assert.match(emitted[0].payload.idempotencyKey, /^op_\d+_[a-z0-9]+$/);

    // Clique em stack > 1 abre seletor rápido (1, -, +, Tudo) e confirma quantidade escolhida
    const galleonCard = findOne(byId.get('gr-backpack-list'), (el) => el.getAttribute?.('data-gr-item-id') === 'galleon');
    const galleonBtn = findOne(galleonCard, (el) => el.getAttribute?.('data-gr-transfer') === 'deposit');
    galleonBtn.click();
    assert.equal(byId.get('gr-qty-bar').classList.contains('hidden'), false);
    byId.get('gr-qty-one').click();
    byId.get('gr-qty-inc').click();
    byId.get('gr-qty-inc').click();
    assert.equal(byId.get('gr-qty-confirm').textContent, 'Depositar 3');
    byId.get('gr-qty-confirm').click();
    assert.equal(emitted[1].ev, 'gringottes:deposit');
    assert.equal(emitted[1].payload.quantity, 3);
    assert.notEqual(emitted[1].payload.idempotencyKey, emitted[0].payload.idempotencyKey);

    // Arrastar e soltar do Cofre para Mochila emite withdraw com idempotencyKey única
    const mandrakeItem = ctrl.state.data.vaultItems.find((it) => it.itemId === 'mandrake_01');
    ctrl.state.dragging = { source: 'vault', item: mandrakeItem };
    ctrl.handleDrop('backpack', { preventDefault() {} });
    assert.equal(emitted[2].ev, 'gringottes:withdraw');
    assert.equal(emitted[2].payload.itemId, 'mandrake_01');
    assert.equal(emitted[2].payload.quantity, 5);
    assert.match(emitted[2].payload.idempotencyKey, /^op_\d+_[a-z0-9]+$/);

    // Expansão habilitada quando precificada
    ctrl.applyState({
        ...openState,
        expansion: { addSlots: 50, priceCrystals: 200, bought: 1, max: 4 },
    });
    assert.equal(byId.get('gr-expand-btn').disabled, false);
    assert.equal(byId.get('gr-expand-sub').textContent, '200 Cristais');
    byId.get('gr-expand-btn').click();
    assert.equal(emitted[3].ev, 'gringottes:buyExpansion');
    assert.match(emitted[3].payload.idempotencyKey, /^op_\d+_[a-z0-9]+$/);

    // Estado recusado exibe motivo real do servidor
    ctrl.applyResult({ ok: false, code: 'VAULT_LOCKED', reason: 'Cofre temporariamente selado por auditoria.' });
    assert.equal(byId.get('gr-feedback').classList.contains('hidden'), false);
    assert.equal(byId.get('gr-feedback').classList.contains('is-error'), true);
    assert.match(byId.get('gr-feedback').textContent, /Cofre temporariamente selado por auditoria/);
    assert.match(byId.get('gr-feedback').textContent, /VAULT_LOCKED/);

    // Estados vazio e cheio
    ctrl.applyState({
        opened: true,
        vault: { used: 300, total: 300, base: 300, levelBonus: 0, expansionBonus: 0 },
        expansion: { addSlots: 50, priceCrystals: 200, bought: 4, max: 4 },
        backpackItems: [],
        vaultItems: [],
    });
    assert.equal(byId.get('gr-expand-btn').disabled, true);
    assert.equal(byId.get('gr-expand-sub').textContent, 'Teto máximo atingido');
    assert.equal(byId.get('gr-full-banner').classList.contains('hidden'), false);
    assert.ok(findOne(byId.get('gr-backpack-list'), (el) => el.getAttribute?.('data-gr-empty') === 'backpack'));
    assert.ok(findOne(byId.get('gr-vault-list'), (el) => el.getAttribute?.('data-gr-empty') === 'vault'));
});

test('12w ui/book/gringottes-tab: exibe card vault somente leitura (aberto e não aberto)', () => {
    const prevDocument = global.document;
    global.document = {
        createElement: (tag) => createFakeElement(tag, false),
        createElementNS: (_ns, tag) => createFakeElement(tag, true),
        createTextNode: (txt) => createFakeTextNode(txt),
    };

    try {
        delete require.cache[require.resolve(BOOK_GRINGOTTES_JS)];
        const tab = require(BOOK_GRINGOTTES_JS);
        const container = createFakeElement('div');

        // Conta não aberta
        tab.render(container, {
            accountNumber: 'HMP-00000001',
            verified: true,
            balance: 50,
            vault: { opened: false },
        });
        const closedCard = findOne(container, (el) => el.getAttribute?.('data-gv-vault-storage') === 'true');
        assert.ok(closedCard);
        assert.match(textOf(closedCard), /Armazenamento do Cofre \(Somente Consulta\)/);
        assert.match(textOf(closedCard), /Conta não aberta — visite Ragnok em Gringottes \(Beco Diagonal\)\./);

        // Conta aberta
        tab.render(container, {
            accountNumber: 'HMP-00000001',
            verified: true,
            balance: 50,
            vault: { opened: true, used: 120, total: 450, base: 300, levelBonus: 100, expansionBonus: 50 },
        });
        const openCard = findOne(container, (el) => el.getAttribute?.('data-gv-vault-storage') === 'true');
        assert.ok(openCard);
        assert.match(textOf(openCard), /120 \/ 450 espaços/);
        assert.match(textOf(openCard), /Base 300 \+ Nível \+100 \+ Expansões \+50/);
        assert.match(textOf(openCard), /presencialmente/i);
        const bar = findOne(openCard, (el) => el.getAttribute?.('role') === 'progressbar');
        assert.ok(bar);
        const fill = findOne(bar, (el) => el.classList?.contains('gv-storage-fill'));
        assert.equal(fill.style.width, '27%');
    } finally {
        global.document = prevDocument;
    }
});

test('12w client bridge: gringottesView, forwarding de eventos, foco/lease, ESC e cleanup no resourceStop', () => {
    const serverListeners = new Map();
    const webListeners = new Map();
    const webEmitted = [];
    const serverEmitted = [];
    const shortcuts = new Map();
    let createdSpec = null;
    let leaseActive = false;
    let destroyed = false;

    const sandbox = {
        console,
        Date,
        Math,
        JSON,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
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
                ui: { notify: () => {} },
            }),
        },
        Events: {
            on: (ev, fn) => serverListeners.set(ev, fn),
            emit: () => {},
            emitServer: (ev, payload) => serverEmitted.push({ ev, payload }),
        },
        Web: {
            createView: (url, opts) => {
                if (url.includes('/gringottes/')) {
                    createdSpec = { url, opts };
                    return 42;
                }
                return 1;
            },
            on: (viewId, ev, fn) => {
                if (viewId === 42) webListeners.set(ev, fn);
            },
            emit: (viewId, ev, payload) => {
                if (viewId === 42) webEmitted.push({ ev, payload });
            },
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: (viewId) => { if (viewId === 42) destroyed = true; },
        },
        Game: { setPauseMenuEnabled: () => {}, areControlsLocked: () => false, setKeySwallowed: () => {} },
    };

    vm.runInNewContext(fs.readFileSync(CLIENT_MAIN, 'utf8'), sandbox, { filename: 'viccs-ui/client/main.js' });

    // Abrir antes do ready cria a view e enfileira
    serverListeners.get('viccs:gringottes:open')(JSON.stringify({ opened: false }));
    assert.ok(createdSpec);
    assert.equal(createdSpec.url, 'fw://resources/viccs-ui/ui/gringottes/index.html');
    assert.equal(createdSpec.opts.zIndex, 218);
    assert.equal(createdSpec.opts.visible, false);

    // Ready drena o open e adquire lease
    webListeners.get('gringottes:ready')();
    assert.equal(leaseActive, true);
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:gringottes:open'));

    // Forwarding de state e result
    serverListeners.get('viccs:gringottes:state')(JSON.stringify({ opened: true, used: 1, total: 300 }));
    serverListeners.get('viccs:gringottes:result')(JSON.stringify({ ok: true }));
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:gringottes:state'));
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:gringottes:result'));

    // Forwarding UI -> server
    webListeners.get('gringottes:openAccount')('{"idempotencyKey":"op_1"}');
    webListeners.get('gringottes:getState')('{}');
    webListeners.get('gringottes:deposit')('{"itemId":"a","quantity":1,"idempotencyKey":"op_2"}');
    webListeners.get('gringottes:withdraw')('{"itemId":"a","quantity":1,"idempotencyKey":"op_3"}');
    webListeners.get('gringottes:buyExpansion')('{"idempotencyKey":"op_4"}');
    for (const ev of [
        'viccs:gringottes:openAccount',
        'viccs:gringottes:getState',
        'viccs:gringottes:deposit',
        'viccs:gringottes:withdraw',
        'viccs:gringottes:buyExpansion',
    ]) {
        assert.ok(serverEmitted.some((m) => m.ev === ev), `faltou forwarding de ${ev}`);
    }

    // ESC fecha e libera lease
    const esc = shortcuts.get('gringottes-close-esc');
    assert.ok(esc);
    assert.equal(esc.when(), true);
    esc.handler();
    assert.equal(leaseActive, false);
    assert.ok(webEmitted.some((m) => m.ev === 'viccs:gringottes:close'));

    // resourceStop destrói view limpa
    serverListeners.get('resourceStop')('viccs-ui');
    assert.equal(destroyed, true);
});

test('12w HUD fade #hud-crest <-> #hud-crest-logo e higiene estática (zero backdrop-filter, emojis, ellipsis)', () => {
    const hudHtml = fs.readFileSync(HUD_HTML, 'utf8');
    const hudCss = fs.readFileSync(HUD_CSS, 'utf8');
    const hudApp = fs.readFileSync(HUD_APP, 'utf8');

    assert.match(hudHtml, /class="hud-crest-wrap hud-crest-medallion"[\s\S]*?id="hud-crest"[\s\S]*?id="hud-crest-logo"[^>]*ACCIO_4Colors_RBG\.svg[\s\S]*?id="hud-level-badge"/);
    assert.match(hudCss, /\.hud-crest-logo\s*\{[\s\S]*?width:\s*56px;[\s\S]*?height:\s*56px;[\s\S]*?position:\s*absolute;|position:\s*absolute;[\s\S]*?width:\s*56px;[\s\S]*?height:\s*56px;[\s\S]*?object-fit:\s*contain;[\s\S]*?animation:\s*hudCrestLogoFade\s+10s/);
    assert.match(hudCss, /\.hud-crest-logo\s*\{[\s\S]*?width:\s*50px;[\s\S]*?height:\s*50px;/);
    assert.match(hudCss, /@keyframes\s+hudCrestEmblemFade/);
    assert.match(hudCss, /@keyframes\s+hudCrestLogoFade/);
    assert.match(hudCss, /\.hud-root\.reduce-motion\s+\.hud-crest-logo/);
    assert.match(hudCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.hud-crest-logo/);
    assert.match(hudApp, /const crestLogoEl = document\.getElementById\('hud-crest-logo'\)/);
    assert.equal(/setInterval[\s\S]{0,120}crestLogo/i.test(hudApp), false);

    // Higiene estática dos arquivos da wave 12w
    const filesToCheck = [
        GRINGOTTES_HTML,
        GRINGOTTES_CSS,
        GRINGOTTES_JS,
        BOOK_GRINGOTTES_JS,
        BOOK_GRINGOTTES_CSS,
    ];
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const file of filesToCheck) {
        const content = fs.readFileSync(file, 'utf8');
        assert.equal(/backdrop-filter/i.test(content), false, `${path.basename(file)} não pode ter backdrop-filter`);
        assert.equal(/text-overflow\s*:\s*ellipsis/i.test(content), false, `${path.basename(file)} não pode ter text-overflow: ellipsis`);
        assert.equal(emojiRe.test(content), false, `${path.basename(file)} não pode conter emojis`);
    }
    assert.equal(/backdrop-filter/i.test(hudCss), false, 'hud/styles.css não pode ter backdrop-filter');
});

test('12w contrato real servidor -> ui/gringottes e ui/book/gringottes-tab (campos planos, +100, serverKey/itemKey)', () => {
    const html = fs.readFileSync(GRINGOTTES_HTML, 'utf8');
    assert.match(html, /Expandir Cofre \(\+100\)/);
    assert.equal(html.includes('Expandir Cofre (+50)'), false);

    delete require.cache[require.resolve(GRINGOTTES_JS)];
    const mod = require(GRINGOTTES_JS);
    const { byId, document } = createGringottesDocument();
    const emitted = [];
    const ctrl = mod.createController({
        document,
        emit: (ev, payload) => emitted.push({ ev, payload }),
    });

    // Formato exato de buildStateForChar (campos planos)
    const serverState = {
        ok: true,
        state: {
            opened: true,
            characterName: 'Luna',
            used: 1,
            total: 500,
            baseCapacity: 300,
            levelBonus: 100,
            expansionsPurchased: 1,
            expansionSize: 100,
            expansionBonus: 100,
            priceCrystals: 120,
            maxPurchases: 3,
            expansionAvailable: true,
            backpackItems: [
                { key: 'n:wiggenweld_potion:var1', source: 'native', itemId: 'wiggenweld_potion', variation: 'var1', name: 'Poção Wiggenweld', quantity: 1 },
            ],
            items: [
                { itemKey: 'c:mandrake:varA', source: 'custom', itemId: 'mandrake', variation: 'varA', quantity: 2, metadata: { label: 'Mandrágora Fresca' } },
            ],
        },
    };
    ctrl.open(serverState);
    assert.equal(byId.get('gr-capacity-text').textContent, '1 / 500 espaços');
    assert.equal(byId.get('gr-capacity-breakdown').textContent, 'Base 300 + Nível +100 + Expansões +100');
    assert.equal(byId.get('gr-expand-label').textContent, 'Expandir Cofre (+100)');
    assert.equal(byId.get('gr-expand-sub').textContent, '120 Cristais');
    assert.equal(byId.get('gr-expand-btn').disabled, false);

    // Depósito preserva key/itemKey real do servidor
    const bpCard = findOne(byId.get('gr-backpack-list'), (el) => el.getAttribute?.('data-gr-item-id') === 'wiggenweld_potion');
    const bpBtn = findOne(bpCard, (el) => el.getAttribute?.('data-gr-transfer') === 'deposit');
    bpBtn.click();
    assert.equal(emitted[0].ev, 'gringottes:deposit');
    assert.equal(emitted[0].payload.key, 'n:wiggenweld_potion:var1');
    assert.equal(emitted[0].payload.itemKey, 'n:wiggenweld_potion:var1');
    assert.equal(emitted[0].payload.variation, 'var1');

    // Drag/drop de saque preserva itemKey real do servidor e nome vindo de metadata.label
    assert.equal(ctrl.state.data.vaultItems[0].name, 'Mandrágora Fresca');
    ctrl.handleDrop('backpack', {
        preventDefault() {},
        dataTransfer: {
            getData: () => JSON.stringify({ source: 'vault', itemKey: 'c:mandrake:varA', itemId: 'mandrake', variation: 'varA' }),
        },
    });
    assert.equal(emitted[1].ev, 'gringottes:withdraw');
    assert.equal(emitted[1].payload.key, 'c:mandrake:varA');
    assert.equal(emitted[1].payload.itemKey, 'c:mandrake:varA');

    // buildBookSummary (sem expansionBonus explícito) -> ui/book/gringottes-tab calcula corretamente
    const prevDocument = global.document;
    global.document = {
        createElement: (tag) => createFakeElement(tag, false),
        createElementNS: (_ns, tag) => createFakeElement(tag, true),
        createTextNode: (txt) => createFakeTextNode(txt),
    };
    try {
        delete require.cache[require.resolve(BOOK_GRINGOTTES_JS)];
        const tab = require(BOOK_GRINGOTTES_JS);
        const container = createFakeElement('div');
        tab.render(container, {
            accountNumber: 'HMP-00000077',
            verified: true,
            balance: 100,
            vault: {
                opened: true,
                used: 12,
                total: 550,
                baseCapacity: 350,
                levelBonus: 100,
                expansionsPurchased: 1,
                expansionSize: 100,
            },
        });
        const card = findOne(container, (el) => el.getAttribute?.('data-gv-vault-storage') === 'true');
        assert.match(textOf(card), /Base 350 \+ Nível \+100 \+ Expansões \+100/);
    } finally {
        global.document = prevDocument;
    }
});

test('12x ui/gringottes: listener CEF via window.addEventListener (CustomEvent.detail), ícone da chave e aviso hasKey=false / vault_key_required', () => {
    const { byId, document } = createGringottesDocument();
    const winListeners = new Map();
    const callEvents = [];
    const fakeWindow = {
        document,
        addEventListener(ev, fn) {
            if (!winListeners.has(ev)) winListeners.set(ev, []);
            winListeners.get(ev).push(fn);
        },
        callEvent(ev, payload) {
            callEvents.push({ ev, payload });
        },
    };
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
    fakeWindow.window = fakeWindow;
    vm.runInNewContext(fs.readFileSync(GRINGOTTES_JS, 'utf8'), sandbox, { filename: 'ui/gringottes/app.js' });

    // Ready emitido no boot sem precisar de window.Web.on
    assert.ok(callEvents.some((e) => e.ev === 'gringottes:ready'));
    for (const ev of [
        'viccs:gringottes:open',
        'viccs:gringottes:state',
        'viccs:gringottes:result',
        'viccs:gringottes:close',
        'viccs:ui:theme',
    ]) {
        assert.ok(winListeners.has(ev), `faltou listener window.addEventListener para ${ev}`);
    }

    const emitCustom = (ev, detail) => {
        for (const fn of (winListeners.get(ev) || [])) {
            fn({ type: ev, detail });
        }
    };

    // Recebe viccs:gringottes:open via CustomEvent.detail (inclusive sem chave)
    emitCustom('viccs:gringottes:open', JSON.stringify({
        opened: true,
        hasKey: false,
        characterName: 'Harry',
        backpackItems: [],
        vaultItems: [],
    }));
    assert.equal(byId.get('gringottes-overlay').classList.contains('hidden'), false);
    assert.equal(byId.get('gr-feedback').classList.contains('hidden'), false);
    assert.equal(byId.get('gr-feedback').classList.contains('is-warning'), true);
    assert.match(byId.get('gr-feedback').textContent, /Chave do Cofre/i);
    assert.match(byId.get('gr-feedback').textContent, /banqueiro de Gringottes/i);

    // Tema via CustomEvent.detail
    emitCustom('viccs:ui:theme', { house: 'slytherin' });
    assert.equal(document.documentElement.getAttribute('data-house-theme'), 'slytherin');

    // Estado com chave limpa o aviso e resolve ícone de gringottes_vault_key
    emitCustom('viccs:gringottes:state', {
        opened: true,
        hasKey: true,
        backpackItems: [
            { itemId: 'gringottes_vault_key', name: 'Chave do Cofre', quantity: 1 },
        ],
        vaultItems: [],
    });
    assert.equal(byId.get('gr-feedback').classList.contains('hidden'), true);
    assert.equal(
        fakeWindow.ViccsGringottesModal.resolveItemIcon({ itemId: 'gringottes_vault_key' }),
        'fw://resources/viccs-ui/ui/assets/hl/items/UI_T_Quest_KeyOfAdmittance.png',
    );
    assert.equal(
        fakeWindow.ViccsGringottesModal.resolveItemIcon({ name: 'Chave do Cofre Privativo' }),
        'fw://resources/viccs-ui/ui/assets/hl/items/UI_T_Quest_KeyOfAdmittance.png',
    );

    // Result vault_key_required exibe aviso claro
    emitCustom('viccs:gringottes:result', { ok: false, code: 'vault_key_required' });
    assert.equal(byId.get('gr-feedback').classList.contains('is-warning'), true);
    assert.match(byId.get('gr-feedback').textContent, /Chave do Cofre/i);

    // Close via CustomEvent.detail
    emitCustom('viccs:gringottes:close', {});
    assert.equal(byId.get('gringottes-overlay').classList.contains('hidden'), true);
});

test('12x client bridge: watchdog solta lease/HUD/escape se gringottes:ready nunca chegar e faz rollback em erro', () => {
    const serverListeners = new Map();
    const webListeners = new Map();
    const notifications = [];
    const swallowed = [];
    const timers = [];
    let nextTimerId = 1;
    let leaseActive = false;
    let viewIdToReturn = 77;
    let showShouldThrow = false;
    let hiddenCalls = 0;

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
                if (name === 'hmp-ui') {
                    return { notify: (msg) => notifications.push(msg) };
                }
                return {
                    input: {
                        shortcuts: { register: () => () => {} },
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
            emitServer: () => {},
        },
        Web: {
            createView: (url) => (url.includes('/gringottes/') ? viewIdToReturn : 1),
            on: (viewId, ev, fn) => {
                if (viewId === 77) webListeners.set(ev, fn);
            },
            emit: () => {},
            showView: (viewId) => {
                if (viewId === 77 && showShouldThrow) throw new Error('CEF crash');
            },
            hideView: (viewId) => { if (viewId === 77) hiddenCalls += 1; },
            focusView: () => {},
            destroyView: () => {},
        },
        Game: {
            setPauseMenuEnabled: () => {},
            areControlsLocked: () => false,
            setKeySwallowed: (key, val) => swallowed.push({ key, val }),
        },
    };

    vm.runInNewContext(fs.readFileSync(CLIENT_MAIN, 'utf8'), sandbox, { filename: 'viccs-ui/client/main.js' });

    // 1) Se ensureGringottesView() falhar de imediato, não trava nem esconde nada
    viewIdToReturn = -1;
    serverListeners.get('viccs:gringottes:open')(JSON.stringify({ opened: false }));
    assert.equal(leaseActive, false);
    assert.equal(notifications.length, 1);
    assert.match(notifications[0].description, /Não foi possível abrir o cofre de Gringottes/);

    // 2) Se a view é criada mas gringottes:ready nunca chega, watchdog de 3500ms limpa tudo
    viewIdToReturn = 77;
    serverListeners.get('viccs:gringottes:open')(JSON.stringify({ opened: false }));
    const watchdog = timers.find((t) => !t.cleared && t.ms === 3500);
    assert.ok(watchdog, 'watchdog de 3500ms deveria estar agendado');
    watchdog.fn();
    assert.equal(leaseActive, false);
    assert.ok(hiddenCalls >= 1);
    assert.equal(swallowed.some((s) => s.key === 'escape' && s.val === true), false);
    assert.equal(notifications.length, 2);

    // 3) Quando gringottes:ready chega e Web.showView lança exceção, rollback solta lease e escape
    showShouldThrow = true;
    serverListeners.get('viccs:gringottes:open')(JSON.stringify({ opened: false }));
    webListeners.get('gringottes:ready')();
    assert.equal(leaseActive, false);
    assert.ok(swallowed.some((s) => s.key === 'escape' && s.val === false));
    assert.equal(notifications.length, 3);
});
