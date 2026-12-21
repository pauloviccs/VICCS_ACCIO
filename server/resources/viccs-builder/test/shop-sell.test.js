// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Shop Sell Integration & UI Regression Tests
// Arquivo: test/shop-sell.test.js
// Descrição: Testa venda ponta a ponta com contratos reais de
//            hmp-inventory (amount/itemId), hmp-shops (dist/server.js),
//            viccs-economy (currency provider), viccs-builder/shops.js,
//            events.js e ui/shop/app.js.
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const defaultConfig = require('../config/default.json');
const { createShopService } = require('../server/shops');
const { createEventHandlers } = require('../server/events');
const { createSyncedShopCurrencyProvider } = require('../../viccs-economy/server/service');

function loadRealHmpShopsService(deps) {
    const filePath = path.resolve(__dirname, '../../hmp-shops/dist/server.js');
    const source = fs.readFileSync(filePath, 'utf8');
    // Stop before main.ts bootstrap (which reads Imports.get) and expose createShopsService
    const cutIdx = source.indexOf('// server/main.ts');
    assert.ok(cutIdx > 0, 'hmp-shops/dist/server.js deve conter marcador // server/main.ts');
    const libSource = `${source.slice(0, cutIdx)}\nmodule.exports = require_service();`;

    const mod = { exports: {} };
    const sandbox = {
        module: mod,
        exports: mod.exports,
        console,
        Object, Array, Map, Set, Number, String, Boolean, Math, Date, RegExp, Error, TypeError, Promise, JSON,
    };
    vm.runInNewContext(libSource, sandbox, { filename: filePath });
    assert.equal(typeof mod.exports.createShopsService, 'function');
    return mod.exports.createShopsService(deps);
}

function createInMemoryShopEnv({ initialBalance = 50, initialCustom = {}, initialNative = [], bankCreditResult = true } = {}) {
    const customBag = new Map(Object.entries(initialCustom));
    const nativeBag = initialNative.map((r) => ({ ...r }));
    const bankAccounts = new Map([[1, { id: 1, characterId: 42, currency: 'galleons', balance: initialBalance }]]);
    const stockTable = new Map();
    const txLedger = new Map();
    const eventsEmitted = [];
    const savedSnapshots = [];
    let txSeq = 0;

    const itemDefs = new Map([
        ['pumpkin_juice', { name: 'pumpkin_juice', label: 'Suco de Abóbora', category: 'Consumables', maxStack: 20, native: false, nativeId: null, aliases: [] }],
        ['native:wiggenweld_potion', { name: 'native:wiggenweld_potion', label: 'Wiggenweld Potion', category: 'Potion Usable', maxStack: 25, native: true, nativeId: 'WoundCleaning', aliases: [] }],
        ['native:galleons', { name: 'native:galleons', label: 'Galeons', category: 'SPECIAL', maxStack: 999999, native: true, nativeId: 'Knuts', aliases: ['native:knuts'] }],
    ]);

    const resolveDef = (raw) => {
        const key = String(raw || '').toLowerCase();
        for (const def of itemDefs.values()) {
            if (def.name.toLowerCase() === key) return def;
            if (def.nativeId && def.nativeId.toLowerCase() === key) return def;
            if (def.aliases.some((a) => a.toLowerCase() === key)) return def;
        }
        return null;
    };

    const inventoryApi = {
        items: {
            get: resolveDef,
            list: () => [...itemDefs.values()],
        },
        inventory: {
            // Contrato REAL do hmp-inventory: usa `amount` (e `itemId` para nativos), NUNCA `count`!
            get: async () => {
                const custom = [...customBag.entries()]
                    .filter(([, amt]) => amt > 0)
                    .map(([name, amount], idx) => ({
                        source: 'custom',
                        slot: idx + 1,
                        name,
                        itemId: null,
                        amount,
                        weight: 0,
                        metadata: {},
                        usable: false,
                    }));
                const native = nativeBag
                    .filter((r) => r.count > 0)
                    .map((r) => {
                        const def = resolveDef(r.itemId);
                        return {
                            source: 'native',
                            slot: null,
                            name: def?.name || `native:${r.itemId.toLowerCase()}`,
                            itemId: r.itemId,
                            amount: r.count,
                            holder: r.holder || 'ResourceInventory',
                            weight: 0,
                            metadata: {},
                            usable: false,
                        };
                    });
                return { characterId: 42, custom, native, items: [...custom, ...native] };
            },
            count: async (_player, name) => {
                const def = resolveDef(name);
                if (!def) return 0;
                if (def.native) {
                    return nativeBag.reduce((acc, r) => acc + (r.itemId === def.nativeId ? r.count : 0), 0);
                }
                return customBag.get(def.name) || 0;
            },
            has: async (player, name, amount = 1) => (await inventoryApi.inventory.count(player, name)) >= amount,
            add: async (_player, name, amount = 1) => {
                const def = resolveDef(name);
                if (!def) throw Object.assign(new Error(`Unknown item '${name}'`), { code: 'HMP_INVENTORY_ITEM_UNKNOWN' });
                if (def.native) {
                    const row = nativeBag.find((r) => r.itemId === def.nativeId);
                    if (row) row.count += amount;
                    else nativeBag.push({ itemId: def.nativeId, holder: 'ResourceInventory', count: amount });
                    savedSnapshots.push({ kind: 'native', rows: nativeBag.map((r) => ({ ...r })) });
                    return amount;
                }
                customBag.set(def.name, (customBag.get(def.name) || 0) + amount);
                savedSnapshots.push({ kind: 'custom', items: Object.fromEntries(customBag) });
                return amount;
            },
            remove: async (_player, name, amount = 1) => {
                const def = resolveDef(name);
                if (!def) throw Object.assign(new Error(`Unknown item '${name}'`), { code: 'HMP_INVENTORY_ITEM_UNKNOWN' });
                if (def.native) {
                    const total = nativeBag.reduce((acc, r) => acc + (r.itemId === def.nativeId ? r.count : 0), 0);
                    if (total < amount) throw Object.assign(new Error(`Not enough ${def.label}`), { code: 'HMP_INVENTORY_NOT_ENOUGH' });
                    let left = amount;
                    for (const row of nativeBag) {
                        if (row.itemId !== def.nativeId || left <= 0) continue;
                        const take = Math.min(left, row.count);
                        row.count -= take;
                        left -= take;
                    }
                    savedSnapshots.push({ kind: 'native', rows: nativeBag.map((r) => ({ ...r })) });
                    return amount;
                }
                const cur = customBag.get(def.name) || 0;
                if (cur < amount) throw Object.assign(new Error(`Not enough ${def.label}`), { code: 'HMP_INVENTORY_NOT_ENOUGH' });
                customBag.set(def.name, cur - amount);
                savedSnapshots.push({ kind: 'custom', items: Object.fromEntries(customBag) });
                return amount;
            },
        },
    };

    const bankingApi = {
        accounts: {
            personal: async () => bankAccounts.get(1) || null,
        },
        transactions: {
            credit: async (acc, amount) => {
                if (bankCreditResult === 'throw') throw new Error('bank offline');
                if (bankCreditResult === false) return null;
                acc.balance += amount;
                return { amount, status: 'completed' };
            },
            debit: async (acc, amount) => {
                if (acc.balance < amount) throw Object.assign(new Error('insufficient funds'), { code: 'HMP_BANK_FUNDS' });
                acc.balance -= amount;
                return { amount, status: 'completed' };
            },
        },
    };

    let shouldRefuseCredit = false;
    let creditHook = null;
    const baseRepo = {
        migrate: async () => true,
        ensureStock: async (shopId, offerId, qty) => {
            const k = `${shopId}:${offerId}`;
            if (!stockTable.has(k)) stockTable.set(k, qty);
            return stockTable.get(k);
        },
        getStock: async (shopId, offerId) => {
            const k = `${shopId}:${offerId}`;
            return stockTable.has(k) ? stockTable.get(k) : null;
        },
        reserveStock: async (shopId, offerId, qty) => {
            const k = `${shopId}:${offerId}`;
            const cur = stockTable.get(k);
            if (cur === undefined || cur < qty) return false;
            stockTable.set(k, cur - qty);
            return true;
        },
        adjustStock: async (shopId, offerId, delta) => {
            const k = `${shopId}:${offerId}`;
            const cur = stockTable.get(k);
            if (cur === undefined || cur + delta < 0) {
                throw Object.assign(new Error('shop stock is unavailable or would become negative'), { code: 'HMP_SHOP_STOCK' });
            }
            stockTable.set(k, cur + delta);
            return cur + delta;
        },
        setStock: async (shopId, offerId, qty) => {
            stockTable.set(`${shopId}:${offerId}`, qty);
            return qty;
        },
        begin: async (draft) => {
            if (txLedger.has(draft.reference)) return { created: false, transaction: txLedger.get(draft.reference) };
            const tx = {
                id: ++txSeq,
                reference: draft.reference,
                characterId: draft.characterId,
                shopId: draft.shopId,
                offerId: draft.offerId,
                item: draft.item,
                direction: draft.direction,
                quantity: draft.quantity,
                unitPrice: draft.unitPrice,
                totalPrice: draft.totalPrice,
                currency: draft.currency,
                status: 'pending',
                error: '',
                createdAt: new Date().toISOString(),
                completedAt: null,
            };
            txLedger.set(draft.reference, tx);
            return { created: true, transaction: { ...tx } };
        },
        finish: async (reference, status, error = '') => {
            const tx = txLedger.get(reference);
            assert.ok(tx, `tx '${reference}' deve existir`);
            tx.status = status;
            tx.error = error;
            tx.completedAt = new Date().toISOString();
            return { ...tx };
        },
        history: async (characterId) => [...txLedger.values()].filter((t) => t.characterId === characterId),
    };

    const eventsBus = {
        emit: (name, payload) => eventsEmitted.push({ name, payload }),
    };
    const coreApi = {
        characters: { active: () => ({ id: 42, name: 'TestWizard' }) },
        groups: { has: async () => true },
    };

    const hmpShops = loadRealHmpShopsService({
        repository: baseRepo,
        core: coreApi,
        inventory: inventoryApi,
        interact: { register: () => () => {} },
        ui: { notify: () => {}, context: async () => null, input: async () => null, alert: async () => null },
        events: eventsBus,
        logger: { warn: () => {}, error: () => {}, info: () => {} },
        migrations: [],
    });

    const syncedProvider = createSyncedShopCurrencyProvider({
        resource: 'viccs-economy',
        currencyId: 'galleons',
        label: 'Galeões',
        symbol: 'G ',
        banking: bankingApi,
        inventory: inventoryApi,
        events: eventsBus,
    });

    hmpShops.currencies.register({
        ...syncedProvider,
        async credit(player, amount, context) {
            if (typeof creditHook === 'function') await creditHook(player, amount, context);
            if (shouldRefuseCredit) return false;
            return syncedProvider.credit(player, amount, context);
        },
    });

    const persistedShops = new Map();
    const shopDb = {
        listShops: async () => [...persistedShops.values()],
        upsertShop: async (s) => { persistedShops.set(s.shopId, JSON.parse(JSON.stringify(s))); return true; },
        softDeleteShop: async (id) => { persistedShops.delete(id); return true; },
    };

    const emittedToPlayer = [];
    const player = {
        id: 7,
        connected: true,
        nickname: 'Noxiel',
        house: 'slytherin',
        position: { x: 100, y: 100, z: 0 },
        emit: (ev, raw) => emittedToPlayer.push({ ev, data: JSON.parse(raw) }),
    };

    const makeShopService = () => createShopService({
        config: defaultConfig,
        database: shopDb,
        getShopsApi: () => hmpShops,
        getInventoryApi: () => inventoryApi,
        getCoreApi: () => coreApi,
        getAudioApi: () => null,
        getViccsUiApi: () => ({ audioCue: () => true }),
    });

    return {
        hmpShops,
        inventoryApi,
        bankingApi,
        customBag,
        nativeBag,
        bankAccounts,
        stockTable,
        txLedger,
        eventsEmitted,
        savedSnapshots,
        emittedToPlayer,
        player,
        makeShopService,
        setRefuseCredit: (v) => { shouldRefuseCredit = v; },
        setCreditHook: (fn) => { creditHook = fn; },
    };
}

test('venda aceita (item custom e item nativo por canonical e itemId) atualiza inventário, estoque, saldo no banco e persiste após relog', async () => {
    const env = createInMemoryShopEnv({
        initialBalance: 50,
        initialCustom: { pumpkin_juice: 4 },
        initialNative: [{ itemId: 'WoundCleaning', holder: 'HealthPotionStorage', count: 3 }],
    });
    const shopSvc = env.makeShopService();

    const save = await shopSvc.saveShop({
        shopId: 'shop_vendas_teste',
        label: 'Botica de Teste',
        npcId: 'npc_boticario',
        offers: [
            { id: 'of_pumpkin', item: 'pumpkin_juice', buyPrice: 12, sellPrice: 6, stock: null, maxQuantity: 10 },
            { id: 'of_wiggen', item: 'native:wiggenweld_potion', buyPrice: 30, sellPrice: 15, stock: 10, maxQuantity: 5 },
            { id: 'of_wiggen_raw', item: 'WoundCleaning', buyPrice: null, sellPrice: 14, stock: null, maxQuantity: 5 },
        ],
    }, 'Staff');
    assert.equal(save.ok, true);

    const npc = { npcId: 'npc_boticario', name: 'Boticário', position: { x: 100, y: 100, z: 0 } };
    const opened = await shopSvc.openShopForPlayer(env.player, 'shop_vendas_teste', npc);
    assert.equal(opened.ok, true);
    assert.equal(opened.payload.balance, 50);

    // Verifica que ownedCount lê `entry.amount` (não `entry.count`!) para custom e nativo
    assert.equal(opened.payload.offers.find((o) => o.id === 'of_pumpkin').ownedCount, 4);
    assert.equal(opened.payload.offers.find((o) => o.id === 'of_wiggen').ownedCount, 3);
    assert.equal(opened.payload.offers.find((o) => o.id === 'of_wiggen_raw').ownedCount, 3);

    // Vende 2x Suco de Abóbora (custom)
    const sellCustom = await shopSvc.executeSell(env.player, 'shop_vendas_teste', 'of_pumpkin', 2);
    assert.equal(sellCustom.ok, true);
    assert.equal(sellCustom.tx.status, 'completed');
    assert.equal(sellCustom.tx.totalPrice, 12);
    assert.equal(sellCustom.payload.lastTrade.total, 12);
    assert.equal(sellCustom.payload.balance, 62);
    assert.equal(sellCustom.payload.offers.find((o) => o.id === 'of_pumpkin').ownedCount, 2);
    assert.equal(env.customBag.get('pumpkin_juice'), 2);
    assert.equal(env.bankAccounts.get(1).balance, 62);

    // Vende 1x poção nativa com estoque finito (10 -> 11)
    const sellNative = await shopSvc.executeSell(env.player, 'shop_vendas_teste', 'of_wiggen', 1);
    assert.equal(sellNative.ok, true);
    assert.equal(sellNative.tx.status, 'completed');
    assert.equal(sellNative.tx.totalPrice, 15);
    assert.equal(sellNative.payload.lastTrade.total, 15);
    assert.equal(sellNative.payload.balance, 77);
    const wigOffer = sellNative.payload.offers.find((o) => o.id === 'of_wiggen');
    assert.equal(wigOffer.ownedCount, 2);
    assert.equal(wigOffer.stock, 11);
    assert.equal(env.nativeBag[0].count, 2);
    assert.equal(env.bankAccounts.get(1).balance, 77);

    // Simula relog: novo ShopService reidratado do banco lê estado persistido
    shopSvc.closeSession(env.player);
    const relogSvc = env.makeShopService();
    await relogSvc.hydrateFromDb();
    const reopened = await relogSvc.openShopForPlayer(env.player, 'shop_vendas_teste', npc);
    assert.equal(reopened.ok, true);
    assert.equal(reopened.payload.balance, 77);
    assert.equal(reopened.payload.offers.find((o) => o.id === 'of_pumpkin').ownedCount, 2);
    assert.equal(reopened.payload.offers.find((o) => o.id === 'of_wiggen').ownedCount, 2);
    assert.equal(reopened.payload.offers.find((o) => o.id === 'of_wiggen').stock, 11);
    assert.equal([...env.txLedger.values()].filter((t) => t.status === 'completed').length, 2);
});

test('venda recusada (sem sellPrice, oferta inexistente, loja divergente) não remove item e emite erro claro', async () => {
    const env = createInMemoryShopEnv({
        initialBalance: 40,
        initialCustom: { pumpkin_juice: 3 },
    });
    const shopSvc = env.makeShopService();
    await shopSvc.saveShop({
        shopId: 'shop_no_buy',
        label: 'Loja Sem Recompra',
        offers: [
            { id: 'of_buy_only', item: 'pumpkin_juice', buyPrice: 15, sellPrice: null, stock: 5, maxQuantity: 5 },
        ],
    }, 'Staff');
    await shopSvc.openShopForPlayer(env.player, 'shop_no_buy', { npcId: 'n1', name: 'Vendedor', position: { x: 100, y: 100, z: 0 } });

    const r1 = await shopSvc.executeSell(env.player, 'shop_no_buy', 'of_buy_only', 1);
    assert.equal(r1.ok, false);
    assert.match(r1.error, /não compra este item/i);

    const r2 = await shopSvc.executeSell(env.player, 'shop_no_buy', 'of_fake', 1);
    assert.equal(r2.ok, false);
    assert.match(r2.error, /não está mais disponível/i);

    const r3 = await shopSvc.executeSell(env.player, 'outra_loja', 'of_buy_only', 1);
    assert.equal(r3.ok, false);
    assert.match(r3.error, /não pertence à loja aberta/i);

    assert.equal(env.customBag.get('pumpkin_juice'), 3);
    assert.equal(env.bankAccounts.get(1).balance, 40);
    assert.equal(env.txLedger.size, 0);
    assert.equal(env.emittedToPlayer.filter((e) => e.ev === 'viccs:builder:shop:error').length, 3);
});

test('quantidade insuficiente ou inválida falha sem alterar inventário nem saldo', async () => {
    const env = createInMemoryShopEnv({
        initialBalance: 20,
        initialCustom: { pumpkin_juice: 2 },
    });
    const shopSvc = env.makeShopService();
    await shopSvc.saveShop({
        shopId: 'shop_qty',
        label: 'Loja Quantidade',
        offers: [
            { id: 'of_pumpkin', item: 'pumpkin_juice', buyPrice: 12, sellPrice: 6, stock: 5, maxQuantity: 5 },
        ],
    }, 'Staff');
    await shopSvc.openShopForPlayer(env.player, 'shop_qty', { npcId: 'n1', name: 'Vendedor', position: { x: 100, y: 100, z: 0 } });

    const tooMany = await shopSvc.executeSell(env.player, 'shop_qty', 'of_pumpkin', 3);
    assert.equal(tooMany.ok, false);
    assert.match(tooMany.error, /itens suficientes/i);
    assert.equal(env.customBag.get('pumpkin_juice'), 2);
    assert.equal(env.bankAccounts.get(1).balance, 20);
    assert.equal(env.stockTable.get('shop_qty:of_pumpkin'), 5);
    assert.equal([...env.txLedger.values()].at(0)?.status, 'failed');

    for (const badQty of [0, -2, 1.5, 'abc', 99]) {
        const res = await shopSvc.executeSell(env.player, 'shop_qty', 'of_pumpkin', badQty);
        assert.equal(res.ok, false, `quantidade ${String(badQty)} deve ser rejeitada`);
    }
    assert.equal(env.customBag.get('pumpkin_juice'), 2);
    assert.equal(env.bankAccounts.get(1).balance, 20);
});

test('invariante atômico: falha no crédito de Galeões devolve item e estoque; duplo clique paga uma única vez', async () => {
    const env = createInMemoryShopEnv({
        initialBalance: 10,
        initialCustom: { pumpkin_juice: 2 },
    });
    const shopSvc = env.makeShopService();
    await shopSvc.saveShop({
        shopId: 'shop_atomic',
        label: 'Loja Atômica',
        offers: [
            { id: 'of_pumpkin', item: 'pumpkin_juice', buyPrice: 12, sellPrice: 7, stock: 4, maxQuantity: 5 },
        ],
    }, 'Staff');
    await shopSvc.openShopForPlayer(env.player, 'shop_atomic', { npcId: 'n1', name: 'Vendedor', position: { x: 100, y: 100, z: 0 } });

    // 1. Falha no crédito do provedor de moeda -> compensação devolve item e estoque
    env.setRefuseCredit(true);
    const refused = await shopSvc.executeSell(env.player, 'shop_atomic', 'of_pumpkin', 1);
    assert.equal(refused.ok, false);
    assert.match(refused.error, /Nada foi alterado/i);
    assert.equal(env.customBag.get('pumpkin_juice'), 2);
    assert.equal(env.bankAccounts.get(1).balance, 10);
    assert.equal(env.stockTable.get('shop_atomic:of_pumpkin'), 4);
    assert.equal([...env.txLedger.values()].at(-1)?.status, 'compensated');

    // 2. Duplo clique concorrente -> segunda chamada rejeitada com HMP_SHOP_BUSY, crédito único
    env.setRefuseCredit(false);
    let releaseCredit;
    let markCreditEntered;
    const creditEntered = new Promise((resolve) => { markCreditEntered = resolve; });
    env.setCreditHook(() => {
        markCreditEntered();
        return new Promise((resolve) => { releaseCredit = resolve; });
    });

    const p1 = shopSvc.executeSell(env.player, 'shop_atomic', 'of_pumpkin', 1);
    const p2 = shopSvc.executeSell(env.player, 'shop_atomic', 'of_pumpkin', 1);
    const r2 = await p2;
    assert.equal(r2.ok, false);
    assert.equal(r2.code, 'HMP_SHOP_BUSY');
    await creditEntered;
    releaseCredit();
    const r1 = await p1;
    assert.equal(r1.ok, true);
    assert.equal(env.customBag.get('pumpkin_juice'), 1);
    assert.equal(env.bankAccounts.get(1).balance, 17);
    assert.equal(env.stockTable.get('shop_atomic:of_pumpkin'), 5);
});

test('events.js emite shop:error quando rate limit bloqueia shop:sell', async () => {
    const handlers = new Map();
    const emitted = [];
    const ev = createEventHandlers({
        events: { onClient: (name, fn) => handlers.set(name, fn) },
        hmp: { rateLimit: { create: () => ({ allow: () => false }) } },
        config: defaultConfig,
        checkAccess: async () => ({ allowed: true }),
        propService: { unlockPlayerLocks: () => {} },
        npcService: {},
        dialogueService: { closeSession: () => {} },
        shopService: { executeSell: async () => { throw new Error('não deveria executar'); } },
        spatialIndex: {},
        worldStreamer: {},
        database: {},
        viccsCore: {},
        logger: { error: () => {} },
    });
    ev.register();

    const p = { id: 99, connected: true, emit: (name, raw) => emitted.push({ name, data: JSON.parse(raw) }) };
    await handlers.get('viccs:builder:shop:sell')(p, JSON.stringify({ shopId: 's1', offerId: 'o1', quantity: 1 }));
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].name, 'viccs:builder:shop:error');
    assert.equal(emitted[0].data.code, 'RATE_LIMIT');
});

test('UI ui/shop/app.js: habilita Vender com ownedCount > 0, trava duplo envio e exibe information scent claro', () => {
    const appCode = fs.readFileSync(path.resolve(__dirname, '../ui/shop/app.js'), 'utf8');
    const elements = new Map();
    const windowListeners = new Map();
    const emittedCalls = [];

    const makeEl = (id = '') => {
        if (id && elements.has(id)) return elements.get(id);
        const listeners = new Map();
        const classes = new Set();
        const el = {
            id,
            value: id === 'sel-shop-category' ? 'all' : (id === 'inp-trade-qty' ? '1' : ''),
            textContent: '',
            title: '',
            disabled: false,
            src: '',
            alt: '',
            innerHTML: '',
            offsetWidth: 1,
            children: [],
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (x, force) => (force === undefined ? (classes.has(x) ? classes.delete(x) : classes.add(x)) : (force ? classes.add(x) : classes.delete(x))),
                contains: (x) => classes.has(x),
            },
            appendChild: (c) => { el.children.push(c); return c; },
            append: (...nodes) => el.children.push(...nodes),
            addEventListener: (name, fn) => listeners.set(name, fn),
            click: () => listeners.get('click')?.({}),
            getAttribute: () => 'sell',
            setAttribute: () => {},
        };
        if (id) elements.set(id, el);
        return el;
    };

    const sellTab = makeEl('tab-sell');
    const sandbox = {
        console,
        Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        setTimeout: () => 1,
        clearTimeout: () => {},
        callEvent: (name, raw) => emittedCalls.push({ name, data: JSON.parse(raw) }),
        window: {
            addEventListener: (name, fn) => windowListeners.set(name, fn),
        },
        document: {
            getElementById: (id) => makeEl(id),
            querySelectorAll: (sel) => (sel === '.mode-tab' ? [sellTab] : []),
            createElement: () => makeEl(''),
            documentElement: makeEl('html'),
        },
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(appCode, sandbox, { filename: 'ui/shop/app.js' });

    // Alterna para aba Vender e recebe estado com 3 itens
    sellTab.click();
    windowListeners.get('viccs:builder:shop:state')({
        detail: {
            shopId: 'shop_ui',
            label: 'Botica UI',
            npcName: 'Pippin',
            balance: 50,
            greeting: 'Bem-vindo!',
            offers: [{ id: 'of_1', item: 'pumpkin_juice', label: 'Suco', buyPrice: 12, sellPrice: 10, stock: null, maxQuantity: 5, ownedCount: 3 }],
        },
    });

    const btnSell = elements.get('btn-trade-sell');
    assert.equal(btnSell.disabled, false);
    assert.equal(btnSell.textContent, 'Vender 1x • +10 Galeões');

    // Primeiro clique envia e trava botão (evita duplo clique)
    btnSell.click();
    assert.equal(emittedCalls.filter((c) => c.name === 'viccs:builder:shop:sell').length, 1);
    assert.deepEqual(emittedCalls.find((c) => c.name === 'viccs:builder:shop:sell').data, { shopId: 'shop_ui', offerId: 'of_1', quantity: 1 });
    assert.equal(btnSell.disabled, true);
    assert.equal(btnSell.textContent, 'Processando venda...');

    btnSell.click();
    assert.equal(emittedCalls.filter((c) => c.name === 'viccs:builder:shop:sell').length, 1);

    // Resposta de sucesso atualiza saldo, fala com (+10 G) e libera botão com 2 itens restantes
    windowListeners.get('viccs:builder:shop:state')({
        detail: {
            shopId: 'shop_ui',
            label: 'Botica UI',
            npcName: 'Pippin',
            balance: 60,
            speech: 'Negócio fechado!',
            speechTone: 'thanks',
            lastTrade: { kind: 'sell', item: 'pumpkin_juice', quantity: 1, total: 10, message: 'Negócio fechado!' },
            offers: [{ id: 'of_1', item: 'pumpkin_juice', label: 'Suco', buyPrice: 12, sellPrice: 10, stock: null, maxQuantity: 5, ownedCount: 2 }],
        },
    });
    assert.equal(btnSell.disabled, false);
    assert.equal(elements.get('shop-speech-text').textContent, 'Negócio fechado! (+10 G)');

    // Erro destrava tradeInFlight e exibe mensagem
    btnSell.click();
    assert.equal(btnSell.disabled, true);
    windowListeners.get('viccs:builder:shop:error')({ detail: { message: 'Erro de teste na venda.' } });
    assert.equal(btnSell.disabled, false);
    assert.equal(elements.get('shop-speech-text').textContent, 'Erro de teste na venda.');

    // Quantidade maior que ownedCount -> botão desabilitado com information scent claro
    elements.get('btn-qty-inc').click(); // 1 -> 2
    elements.get('btn-qty-inc').click(); // 2 -> 3
    assert.equal(btnSell.disabled, true);
    assert.match(btnSell.textContent, /Quantidade insuficiente \(tem 2x\)/);

    // ownedCount === 0 -> botão desabilitado com information scent claro
    windowListeners.get('viccs:builder:shop:state')({
        detail: {
            shopId: 'shop_ui',
            label: 'Botica UI',
            npcName: 'Pippin',
            balance: 80,
            offers: [{ id: 'of_1', item: 'pumpkin_juice', label: 'Suco', buyPrice: 12, sellPrice: 10, stock: null, maxQuantity: 5, ownedCount: 0 }],
        },
    });
    assert.equal(btnSell.disabled, true);
    assert.equal(btnSell.textContent, 'Sem este item na mochila (0x)');
});
