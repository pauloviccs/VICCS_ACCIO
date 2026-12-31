'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ECONOMY_MAIN = path.join(ROOT, 'resources/viccs-economy/server/main.js');
const GRINGOTTES_JS = path.join(ROOT, 'resources/viccs-ui/ui/book/gringottes-tab.js');
const GRINGOTTES_CSS = path.join(ROOT, 'resources/viccs-ui/ui/book/gringottes-tab.css');
const BOOK_HTML = path.join(ROOT, 'resources/viccs-ui/ui/book/index.html');
const BOOK_APP = path.join(ROOT, 'resources/viccs-ui/ui/book/app.js');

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

function createFakeElement(tag, isSvg = false) {
    const el = {
        tagName: String(tag).toUpperCase(),
        isSvg,
        className: '',
        id: '',
        type: '',
        src: '',
        alt: '',
        hidden: false,
        textContent: '',
        children: [],
        parentNode: null,
        attrs: {},
        listeners: {},
        style: {},
        offsetWidth: 100,
        setAttribute(name, val) {
            const str = String(val);
            this.attrs[name] = str;
            if (name === 'class') this.className = str;
            if (name === 'id') this.id = str;
        },
        getAttribute(name) {
            if (name === 'class') return this.className;
            if (name === 'id') return this.id;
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
        click() {
            const list = this.listeners.click || [];
            for (const fn of list) fn({ type: 'click', target: this, currentTarget: this, stopPropagation() {} });
        },
    };
    el.classList = createClassList(el);
    return el;
}

function createFakeTextNode(text) {
    return {
        nodeType: 3,
        textContent: String(text),
        children: [],
        parentNode: null,
    };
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

function loadEconomyProvider({ account, history, historyError = null, hasHistoryFn = true }) {
    let registeredProvider = null;
    const txCalls = { debit: 0, credit: 0, transfer: 0, history: 0, personal: 0 };

    const prevGlobals = {
        Imports: global.Imports,
        Exports: global.Exports,
        Events: global.Events,
    };

    try {
        global.Imports = {
            get(name) {
                if (name === 'hmp-lib') return { logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) } };
                if (name === 'hmp-core') return { characters: { active: () => ({ id: 77, name: 'Teste Bruxo' }) } };
                if (name === 'hmp-banking') {
                    const transactions = {
                        get: async () => null,
                        debit: async () => { txCalls.debit += 1; throw new Error('must not debit'); },
                        credit: async () => { txCalls.credit += 1; throw new Error('must not credit'); },
                        transfer: async () => { txCalls.transfer += 1; throw new Error('must not transfer'); },
                    };
                    if (hasHistoryFn) {
                        transactions.history = async () => {
                            txCalls.history += 1;
                            if (historyError) throw historyError;
                            return history;
                        };
                    }
                    return {
                        accounts: {
                            personal: async () => {
                                txCalls.personal += 1;
                                return typeof account === 'function' ? account() : account;
                            },
                        },
                        transactions,
                        organizations: { register: () => () => {} },
                    };
                }
                if (name === 'hmp-shops') return { currencies: { register: () => () => {} } };
                if (name === 'hmp-mysql') return null;
                if (name === 'viccs-ui') {
                    return {
                        book: {
                            registerPageProvider(spec) {
                                registeredProvider = spec;
                            },
                        },
                    };
                }
                if (name === 'viccs-core') {
                    return {
                        config: { load: (_r, def) => def },
                        balance: null,
                        safeImport: () => null,
                        audit: { record: async () => {} },
                        registry: { register: () => {} },
                    };
                }
                return null;
            },
        };
        global.Exports = { register() {} };
        global.Events = { on() {}, emit() {} };

        const resolved = require.resolve(ECONOMY_MAIN);
        delete require.cache[resolved];
        require(resolved);
    } finally {
        global.Imports = prevGlobals.Imports;
        global.Exports = prevGlobals.Exports;
        global.Events = prevGlobals.Events;
    }

    assert.ok(registeredProvider, 'provider economy deve ser registrado em viccs-ui');
    return { provider: registeredProvider, txCalls };
}

test('provider economy retorna objeto gringottes preservando stats/clauses e extrato real', async () => {
    let liveBalance = 5108;
    const sampleHistory = [
        {
            id: 90,
            reference: 'bank:credit:77:abc',
            type: 'credit',
            fromAccountId: null,
            toAccountId: 37,
            amount: 300,
            memo: 'Bolsa Acadêmica',
            status: 'completed',
            resource: 'viccs-quests',
            createdAt: '2026-12-30T15:00:00Z',
        },
        {
            id: 89,
            reference: 'shopd:wiggen:1',
            type: 'debit',
            fromAccountId: 37,
            toAccountId: null,
            amount: 45,
            memo: 'Poção Wiggenweld',
            status: 'completed',
            resource: 'viccs-economy',
            createdAt: '2026-12-30T14:20:00Z',
        },
    ];

    const { provider, txCalls } = loadEconomyProvider({
        account: () => ({ id: 37, number: 'HMP-00000011', balance: liveBalance, status: 'active' }),
        history: sampleHistory,
    });

    const player = { id: 12, nickname: 'Granger' };
    const page = await provider.resolve(player);

    // Compatibilidade legada intacta
    assert.equal(page.title, 'Cofre de Gringotts & Tabela Econômica');
    assert.match(page.eyebrow, /HMP-00000011/);
    assert.match(page.statusText, /5108/);
    assert.equal(Array.isArray(page.stats), true);
    assert.equal(page.stats.length, 4);
    assert.equal(Array.isArray(page.clauses), true);
    assert.equal(page.clauses.length, 5);

    // Contrato novo gringottes
    assert.ok(page.gringottes);
    assert.equal(page.gringottes.accountNumber, 'HMP-00000011');
    assert.equal(page.gringottes.balance, 5108);
    assert.equal(page.gringottes.verified, true);
    assert.equal(page.gringottes.sicklesPerGalleon, 17);
    assert.equal(page.gringottes.knutsPerSickle, 29);
    assert.equal(page.gringottes.transactions.length, 2);
    assert.equal(page.gringottes.transactions[0].direction, 'in');
    assert.equal(page.gringottes.transactions[0].memo, 'Bolsa Acadêmica');
    assert.equal(page.gringottes.transactions[1].direction, 'out');
    assert.equal(page.gringottes.transactions[1].amount, 45);
    assert.deepEqual(page.gringottes.actionsEnabled, {
        refresh: true,
        deposit: false,
        withdraw: false,
        transfer: false,
    });
    assert.ok(page.gringottes.priceTable);
    assert.ok(page.gringottes.priceTable.items.length >= 10);
    assert.ok(page.gringottes.priceTable.salaries.length >= 5);

    // onAction('refresh') reconsulta saldo real
    liveBalance = 5240;
    const refreshRes = await provider.onAction(player, { actionId: 'refresh' });
    assert.equal(refreshRes.ok, true);
    assert.match(refreshRes.message, /5240/);
    assert.equal(txCalls.personal >= 2, true);

    // Ações bancárias físicas não executam transação falsa
    for (const physicalId of ['deposit', 'withdraw', 'transfer']) {
        const res = await provider.onAction(player, { actionId: physicalId });
        assert.equal(res.ok, false);
        assert.match(res.message, /Beco Diagonal/i);
    }
    assert.equal(txCalls.debit, 0);
    assert.equal(txCalls.credit, 0);
    assert.equal(txCalls.transfer, 0);
});

test('provider economy faz fallback limpo quando history indisponível ou vazio', async () => {
    const emptyCase = loadEconomyProvider({
        account: { id: 4, number: 'HMP-00000004', balance: 0, status: 'active' },
        history: [],
    });
    const emptyPage = await emptyCase.provider.resolve({ id: 1 });
    assert.deepEqual(emptyPage.gringottes.transactions, []);
    assert.equal(emptyPage.gringottes.historyAvailable, true);
    assert.match(emptyPage.gringottes.transactionsNote, /Nenhuma movimentação/i);

    const noHistoryCase = loadEconomyProvider({
        account: { id: 4, number: 'HMP-00000004', balance: 15, status: 'active' },
        history: [],
        hasHistoryFn: false,
    });
    const noHistoryPage = await noHistoryCase.provider.resolve({ id: 1 });
    assert.deepEqual(noHistoryPage.gringottes.transactions, []);
    assert.equal(noHistoryPage.gringottes.historyAvailable, false);
    assert.match(noHistoryPage.gringottes.transactionsNote, /extrato/i);

    const noAccountCase = loadEconomyProvider({ account: null, history: [] });
    const noAccPage = await noAccountCase.provider.resolve({ id: 1 });
    assert.equal(noAccPage.gringottes.balance, null);
    assert.equal(noAccPage.gringottes.verified, false);
    assert.deepEqual(noAccPage.gringottes.transactions, []);
    const failedRefresh = await noAccountCase.provider.onAction({ id: 1 }, { actionId: 'refresh' });
    assert.equal(failedRefresh.ok, false);
});

test('gringottes-tab.js renderiza cofre, saldo, conversão, transações e progressive disclosure', () => {
    const prevDocument = global.document;
    global.document = {
        createElement: (tag) => createFakeElement(tag, false),
        createElementNS: (_ns, tag) => createFakeElement(tag, true),
        createTextNode: (txt) => createFakeTextNode(txt),
    };

    try {
        delete require.cache[require.resolve(GRINGOTTES_JS)];
        const tab = require(GRINGOTTES_JS);

        const container = createFakeElement('div');
        const actions = [];
        const payload = {
            accountNumber: 'HMP-00000037',
            verified: true,
            balance: 100,
            sicklesPerGalleon: 17,
            knutsPerSickle: 29,
            transactions: [
                { id: 1, direction: 'in', type: 'credit', amount: 120, memo: 'Venda de Tora de Freixo', status: 'completed', reference: 'ref-1', createdAt: '2026-12-30T10:00:00Z' },
                { id: 2, direction: 'out', type: 'debit', amount: 20, memo: 'Poção Wiggenweld', status: 'completed', reference: 'ref-2', createdAt: '2026-12-30T11:00:00Z' },
            ],
            priceTable: {
                exchange: { sicklesPerGalleon: 17, knutsPerSickle: 29, knutsPerGalleon: 493 },
                onboarding: { q1Stipend: 40, q3StudentBag: 35, starterMaterialsCost: 35 },
                items: [
                    { id: 'butterbeer', category: 'Alimentação & Bebidas', label: 'Cerveja Amanteigada', buyPrice: 4, sellPrice: 1 },
                ],
                salaries: [
                    { id: 'prefect', label: 'Monitor de Casa', amount: 18 },
                ],
                fiscal: { commercialTaxPercent: 4, transferFeePercent: 2, transferFeeMinAmount: 50, dailyMintCap: 120 },
            },
            actionsEnabled: { refresh: true, deposit: false, withdraw: false, transfer: false },
        };

        tab.render(container, payload, (actionId, extra) => actions.push({ actionId, extra }));

        // Selo da conta verificada
        const seal = findOne(container, (el) => el.getAttribute?.('data-gv-seal') === 'verified');
        assert.ok(seal);
        assert.match(textOf(seal), /#HMP-00000037/);
        assert.match(textOf(seal), /CONTA VERIFICADA/);

        // Ícone real de Galeão
        const coinImg = findOne(container, (el) => el.tagName === 'IMG' && el.className === 'gv-coin-img');
        assert.ok(coinImg);
        assert.equal(coinImg.src, 'fw://resources/viccs-ui/ui/assets/hl/items/galleons.png');

        // Saldo e conversão exata (100 G = 1.700 Sicles = 49.300 Nuques)
        const balNum = findOne(container, (el) => el.getAttribute?.('data-gv-balance') === '100');
        assert.ok(balNum);
        const convEl = findOne(container, (el) => el.getAttribute?.('data-gv-conversion') === 'true');
        assert.ok(convEl);
        const convText = textOf(convEl).replace(/\./g, '');
        assert.match(convText, /1700 Sicles/);
        assert.match(convText, /49300 Nuques/);

        // Inspeção do cofre gira anel rúnico, engrenagens e ponteiro + exibe painel diegético
        const vaultBtn = findOne(container, (el) => el.getAttribute?.('data-gv-action') === 'inspect');
        const inspectPanel = findOne(container, (el) => el.getAttribute?.('data-gv-inspect-panel') === 'true');
        const runeRing = findOne(container, (el) => el.classList?.contains('gv-ring-runes'));
        const sunGear = findOne(container, (el) => el.classList?.contains('gv-gear-sun'));
        const needle = findOne(container, (el) => el.classList?.contains('gv-needle'));
        assert.equal(inspectPanel.hidden, true);
        assert.equal(runeRing.style.transform, 'rotate(0deg)');
        vaultBtn.click();
        assert.equal(inspectPanel.hidden, false);
        assert.equal(vaultBtn.getAttribute('aria-pressed'), 'true');
        assert.equal(runeRing.style.transform, 'rotate(45deg)');
        assert.equal(sunGear.style.transform, 'rotate(-72deg)');
        assert.match(needle.style.transform, /rotate\(/);

        // Progressive disclosure: Cotação & Tributos começa fechado e abre ao clicar
        const ratesBtn = findOne(container, (el) => el.getAttribute?.('data-gv-action') === 'toggle-rates');
        const ratesDrawer = findOne(container, (el) => el.getAttribute?.('data-gv-rates-drawer') === 'true');
        assert.equal(ratesDrawer.hidden, true);
        assert.equal(ratesBtn.getAttribute('aria-expanded'), 'false');
        ratesBtn.click();
        assert.equal(ratesDrawer.hidden, false);
        assert.equal(ratesBtn.getAttribute('aria-expanded'), 'true');
        assert.match(textOf(ratesDrawer), /Cerveja Amanteigada/);
        assert.match(textOf(ratesDrawer), /Monitor de Casa/);

        // Transações populadas
        const txRows = findAll(container, (el) => el.classList?.contains('gv-tx-row'));
        assert.equal(txRows.length, 2);
        assert.match(textOf(txRows[0]), /\+120 G/);
        assert.match(textOf(txRows[0]), /Venda de Tora de Freixo/);
        assert.match(textOf(txRows[1]), /-20 G/);

        // Ação física exibe aviso diegético sem fingir movimentação
        const depositBtn = findOne(container, (el) => el.getAttribute?.('data-gv-action') === 'deposit');
        const noticeBox = findOne(container, (el) => el.getAttribute?.('data-gv-notice') === 'true');
        assert.equal(noticeBox.hidden, true);
        depositBtn.click();
        assert.equal(noticeBox.hidden, false);
        assert.match(textOf(noticeBox), /Beco Diagonal/i);
        assert.equal(actions[0].actionId, 'deposit');
        assert.equal(actions[0].extra.physicalOnly, true);

        // Re-render preserva gaveta aberta e estado de inspeção (WeakMap)
        tab.render(container, { ...payload, transactions: [], transactionsNote: 'Nenhuma movimentação recente.' }, (actionId, extra) => actions.push({ actionId, extra }));
        const ratesDrawerAfter = findOne(container, (el) => el.getAttribute?.('data-gv-rates-drawer') === 'true');
        const inspectAfter = findOne(container, (el) => el.getAttribute?.('data-gv-inspect-panel') === 'true');
        const emptyState = findOne(container, (el) => el.getAttribute?.('data-gv-empty') === 'true');
        assert.equal(ratesDrawerAfter.hidden, false);
        assert.equal(inspectAfter.hidden, false);
        assert.ok(emptyState);
        assert.match(textOf(emptyState), /Nenhuma movimentação/);

        // Atualizar Saldo aciona refresh real
        const refreshBtn = findOne(container, (el) => el.getAttribute?.('data-gv-action') === 'refresh');
        refreshBtn.click();
        const lastAction = actions[actions.length - 1];
        assert.equal(lastAction.actionId, 'refresh');
        assert.equal(lastAction.extra.source, 'gringottes-tab');
    } finally {
        global.document = prevDocument;
    }
});

test('arquivos da aba Gringottes seguem regras: zero backdrop-filter, zero ellipsis, zero emojis e wiring correto', () => {
    const css = fs.readFileSync(GRINGOTTES_CSS, 'utf8');
    const js = fs.readFileSync(GRINGOTTES_JS, 'utf8');
    const html = fs.readFileSync(BOOK_HTML, 'utf8');
    const app = fs.readFileSync(BOOK_APP, 'utf8');

    // Zero backdrop-filter
    assert.equal(/backdrop-filter/i.test(css), false, 'gringottes-tab.css não deve usar backdrop-filter');
    assert.equal(/backdrop-filter/i.test(js), false, 'gringottes-tab.js não deve usar backdrop-filter');

    // Zero text-overflow: ellipsis
    assert.equal(/text-overflow\s*:\s*ellipsis/i.test(css), false, 'gringottes-tab.css não deve truncar texto com ellipsis');

    // Zero emojis
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    assert.equal(emojiRe.test(css), false, 'gringottes-tab.css não deve conter emojis');
    assert.equal(emojiRe.test(js), false, 'gringottes-tab.js não deve conter emojis');

    // Respeita prefers-reduced-motion
    assert.match(css, /prefers-reduced-motion\s*:\s*reduce/);

    // Wiring no index.html e app.js
    assert.match(html, /href="\.\/gringottes-tab\.css"/);
    assert.match(html, /id="page-gringottes-book"/);
    assert.match(html, /src="\.\/gringottes-tab\.js"/);
    assert.match(app, /ViccsGringottesTab\.render/);
    assert.match(app, /economy:\s*'Gringottes'/);
    assert.match(app, /physicalOnly/);
});
