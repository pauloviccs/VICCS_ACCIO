// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Economy Tests (node:test)
// Arquivo: server/resources/viccs-housing/test/economy.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    CARPENTRY_FURNITURE_IDS,
    assertHousingCurrencyPolicy,
    assertSellBackAllowed,
    checkHouseChestItemAllowed,
    createHousingEconomy,
} = require('../server/economy.js');

function createFakeCatalog() {
    const items = new Map([
        ['bed_oak_canopy', {
            id: 'bed_oak_canopy',
            label: 'Cama Dosel de Carvalho',
            origin: 'shop',
            rarity: 'legendary',
            priceGalleons: 1200,
            functionalTag: 'rest',
            advantageValue: 15,
        }],
        ['chest_cedar', {
            id: 'chest_cedar',
            label: 'Baú de Cedro',
            origin: 'shop',
            rarity: 'uncommon',
            priceGalleons: 1100,
            functionalTag: 'storage',
            storageBonus: 20,
            advantageValue: 20,
        }],
        ['cosmetic_aurora_tapestry', {
            id: 'cosmetic_aurora_tapestry',
            label: 'Tapeçaria da Aurora',
            origin: 'cosmetic',
            rarity: 'arcane',
            priceCrystals: 180,
            functionalTag: 'decor',
            advantageValue: 0,
        }],
        ['bad_cosmetic_buff', {
            id: 'bad_cosmetic_buff',
            label: 'Cama Cosmética P2W',
            origin: 'cosmetic',
            rarity: 'legendary',
            priceCrystals: 500,
            functionalTag: 'rest',
            advantageValue: 25,
        }],
    ]);
    return {
        getItem: (id) => items.get(String(id)) || null,
        getSellBackPrice: (item) => Math.floor(Number(item.priceGalleons || 0) * 0.5),
        getTier: (id) => {
            const map = {
                starter: { id: 'starter', order: 1, label: 'Chalé Inicial', maxStorageSlots: 40, maxStorageBonus: 20, rentPrice: 350, buyPrice: 2800, rentDurationDays: 7 },
                mid: { id: 'mid', order: 2, label: 'Residência de Hogsmeade', maxStorageSlots: 70, maxStorageBonus: 40, rentPrice: 800, buyPrice: 6500, rentDurationDays: 7 },
                estate: { id: 'estate', order: 3, label: 'Mansão Bruxa', maxStorageSlots: 100, maxStorageBonus: 60, rentPrice: 1600, buyPrice: 14000, rentDurationDays: 7 },
            };
            return map[id] || null;
        },
    };
}

function createFakeRepo(opts = {}) {
    const ops = new Map();
    const houses = new Map([
        ['house_1', {
            id: 'house_1',
            ownerCharacterId: 101,
            tierId: opts.tierId || 'starter',
            ownershipType: opts.ownershipType || 'rented',
            rentExpiresAt: opts.rentExpiresAt || 0,
            maxStorageSlots: opts.maxStorageSlots || 40,
        }],
    ]);
    const inventory = new Map(); // houseId:itemId -> qty
    const chest = new Map(); // houseId -> Map<itemKey, entry>
    const placed = opts.placedItems || [];

    const invKey = (h, i) => `${h}:${i}`;

    return {
        ops,
        inventory,
        chest,
        houses,
        async getOpIntent(key) { return ops.get(key) || null; },
        async createOpIntent(data) {
            const rec = { ...data };
            ops.set(data.idempotencyKey, rec);
            return rec;
        },
        async updateOpStatus(key, patch) {
            const cur = ops.get(key) || { idempotencyKey: key };
            const next = { ...cur, ...patch, payload: { ...(cur.payload || {}), ...(patch.payload || {}) } };
            ops.set(key, next);
            return next;
        },
        async getHouseById(id) { return houses.get(id) || null; },
        async listHouseProps() { return placed; },
        async updateHouseTier(data) {
            if (opts.failTierUpdate) throw new Error('db_tier_fail');
            const h = houses.get(data.houseId);
            if (!h) return { ok: false, code: 'not_found' };
            Object.assign(h, {
                tierId: data.tierId,
                ownershipType: data.ownershipType,
                rentExpiresAt: data.rentExpiresAt,
                maxStorageSlots: data.maxStorageSlots,
            });
            return { ok: true, house: h };
        },
        async addHouseInventoryItem({ houseId, itemId, quantity }) {
            if (opts.failInventoryAdd) throw new Error('db_inventory_fail');
            const k = invKey(houseId, itemId);
            inventory.set(k, (inventory.get(k) || 0) + quantity);
            return { ok: true, quantity: inventory.get(k) };
        },
        async removeHouseInventoryItem({ houseId, itemId, quantity }) {
            const k = invKey(houseId, itemId);
            const cur = inventory.get(k) || 0;
            if (cur < quantity) return { ok: false, code: 'insufficient_stock' };
            inventory.set(k, cur - quantity);
            return { ok: true, remaining: cur - quantity };
        },
        async listHouseChestItems(houseId) {
            const m = chest.get(houseId);
            return m ? Array.from(m.values()) : [];
        },
        async addHouseChestItem({ houseId, itemKey, itemId, quantity, metadata }) {
            if (opts.failChestAdd) throw new Error('db_chest_fail');
            if (!chest.has(houseId)) chest.set(houseId, new Map());
            const m = chest.get(houseId);
            const prev = m.get(itemKey);
            if (prev) {
                prev.quantity += quantity;
            } else {
                m.set(itemKey, { itemKey, itemId, quantity, metadata: metadata || {} });
            }
            return { ok: true };
        },
        async removeHouseChestItem({ houseId, itemKey, quantity }) {
            const m = chest.get(houseId);
            const prev = m?.get(itemKey);
            if (!prev || prev.quantity < quantity) return { ok: false, code: 'chest_insufficient_stock' };
            prev.quantity -= quantity;
            const snapshot = { ...prev, quantity };
            if (prev.quantity === 0) m.delete(itemKey);
            return { ok: true, item: snapshot };
        },
    };
}

function createFakeCurrency(initialGalleons = 5000, opts = {}) {
    let balance = initialGalleons;
    const debits = [];
    const credits = [];
    return {
        get balance() { return balance; },
        debits,
        credits,
        async debit(_player, amount, ctx) {
            if (balance < amount) return false;
            balance -= amount;
            debits.push({ amount, ctx });
            return true;
        },
        async credit(_player, amount, ctx) {
            if (opts.failCredit) return false;
            balance += amount;
            credits.push({ amount, ctx });
            return true;
        },
    };
}

function createFakeCrystals(initial = 300) {
    let balance = initial;
    const spends = [];
    return {
        get balance() { return balance; },
        spends,
        async spendAuthoritative(params) {
            if (balance < params.amount) return { ok: false, code: 'insufficient_crystals', reason: 'Saldo insuficiente.' };
            balance -= params.amount;
            spends.push(params);
            return { ok: true, balance };
        },
    };
}

const player = { id: 101, characterId: 101, discordId: '999888777', nickname: 'Aldous' };

test('Anti-P2W: bloqueia Cristais em móveis funcionais e Galeões em cosméticos', () => {
    const catalog = createFakeCatalog();
    assert.throws(
        () => assertHousingCurrencyPolicy(catalog.getItem('bed_oak_canopy'), 'crystals'),
        (err) => err.code === 'crystals_forbidden',
    );
    assert.throws(
        () => assertHousingCurrencyPolicy(catalog.getItem('cosmetic_aurora_tapestry'), 'galleons'),
        (err) => err.code === 'cosmetic_requires_crystals',
    );
    assert.throws(
        () => assertHousingCurrencyPolicy(catalog.getItem('bad_cosmetic_buff'), 'crystals'),
        (err) => err.code === 'cosmetic_advantage_forbidden',
    );
    assert.throws(
        () => assertSellBackAllowed(catalog.getItem('cosmetic_aurora_tapestry')),
        (err) => err.code === 'cosmetic_no_galleon_sellback',
    );
    assert.equal(assertHousingCurrencyPolicy(catalog.getItem('bed_oak_canopy'), 'galleons').ok, true);
    assert.equal(assertHousingCurrencyPolicy(catalog.getItem('cosmetic_aurora_tapestry'), 'crystals').ok, true);
});

test('buyShopItem: compra idempotente em Galeões e bloqueio de Cristais', async () => {
    const repo = createFakeRepo();
    const currency = createFakeCurrency(5000);
    const econ = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
        currencyProvider: currency,
        crystalsApi: createFakeCrystals(500),
    });

    const forbidden = await econ.buyShopItem(player, {
        houseId: 'house_1',
        itemId: 'bed_oak_canopy',
        quantity: 1,
        currency: 'crystals',
        idempotencyKey: 'k_forbid_1',
    });
    assert.equal(forbidden.ok, false);
    assert.equal(forbidden.code, 'crystals_forbidden');

    const buy1 = await econ.buyShopItem(player, {
        houseId: 'house_1',
        itemId: 'bed_oak_canopy',
        quantity: 2,
        idempotencyKey: 'k_buy_1',
    });
    assert.equal(buy1.ok, true);
    assert.equal(buy1.total, 2400);
    assert.equal(currency.balance, 2600);
    assert.equal(repo.inventory.get('house_1:bed_oak_canopy'), 2);

    // Replay idempotente não debita nem entrega em dobro
    const buyDup = await econ.buyShopItem(player, {
        houseId: 'house_1',
        itemId: 'bed_oak_canopy',
        quantity: 2,
        idempotencyKey: 'k_buy_1',
    });
    assert.equal(buyDup.ok, true);
    assert.equal(buyDup.idempotent, true);
    assert.equal(currency.balance, 2600);
    assert.equal(repo.inventory.get('house_1:bed_oak_canopy'), 2);
});

test('buyShopItem: compra cosmético exclusivamente com Cristais sem bônus', async () => {
    const repo = createFakeRepo();
    const currency = createFakeCurrency(5000);
    const crystals = createFakeCrystals(300);
    const econ = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
        currencyProvider: currency,
        crystalsApi: crystals,
    });

    const res = await econ.buyShopItem(player, {
        houseId: 'house_1',
        itemId: 'cosmetic_aurora_tapestry',
        quantity: 1,
        currency: 'crystals',
        idempotencyKey: 'k_cos_1',
    });
    assert.equal(res.ok, true);
    assert.equal(res.currency, 'crystals');
    assert.equal(crystals.balance, 120);
    assert.equal(currency.balance, 5000);
    assert.equal(repo.inventory.get('house_1:cosmetic_aurora_tapestry'), 1);

    // Bloqueia venda de volta de cosmético por Galeões
    const sellBlocked = await econ.sellBackItem(player, {
        houseId: 'house_1',
        itemId: 'cosmetic_aurora_tapestry',
        quantity: 1,
        idempotencyKey: 'k_cos_sell',
    });
    assert.equal(sellBlocked.ok, false);
    assert.equal(sellBlocked.code, 'cosmetic_no_galleon_sellback');
});

test('buyShopItem: estorno garantido em Galeões se falhar gravação no armazém', async () => {
    const repo = createFakeRepo({ failInventoryAdd: true });
    const currency = createFakeCurrency(3000);
    const econ = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
        currencyProvider: currency,
    });

    const res = await econ.buyShopItem(player, {
        houseId: 'house_1',
        itemId: 'bed_oak_canopy',
        quantity: 1,
        idempotencyKey: 'k_buy_rb',
    });
    assert.equal(res.ok, false);
    assert.equal(res.refunded, true);
    assert.equal(currency.balance, 3000);
    assert.equal(repo.ops.get('k_buy_rb').status, 'rolled_back');
});

test('sellBackItem: recompra 50% em Galeões e rollback se falhar crédito', async () => {
    const repo = createFakeRepo();
    repo.inventory.set('house_1:bed_oak_canopy', 2);
    const currency = createFakeCurrency(100);
    const econ = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
        currencyProvider: currency,
    });

    const sold = await econ.sellBackItem(player, {
        houseId: 'house_1',
        itemId: 'bed_oak_canopy',
        quantity: 1,
        idempotencyKey: 'k_sell_1',
    });
    assert.equal(sold.ok, true);
    assert.equal(sold.total, 600);
    assert.equal(currency.balance, 700);
    assert.equal(repo.inventory.get('house_1:bed_oak_canopy'), 1);

    // Falha de crédito devolve móvel ao estoque
    const repo2 = createFakeRepo();
    repo2.inventory.set('house_1:bed_oak_canopy', 1);
    const econFail = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo2,
        currencyProvider: createFakeCurrency(0, { failCredit: true }),
    });
    const failed = await econFail.sellBackItem(player, {
        houseId: 'house_1',
        itemId: 'bed_oak_canopy',
        quantity: 1,
        idempotencyKey: 'k_sell_rb',
    });
    assert.equal(failed.ok, false);
    assert.equal(failed.refunded, true);
    assert.equal(repo2.inventory.get('house_1:bed_oak_canopy'), 1);
});

test('purchaseOrRentTier: exclusivamente Galeões, renova aluguel e faz upgrade', async () => {
    const repo = createFakeRepo();
    const currency = createFakeCurrency(10000);
    const econ = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
        currencyProvider: currency,
    });

    const bad = await econ.purchaseOrRentTier(player, {
        houseId: 'house_1',
        tierId: 'mid',
        mode: 'buy',
        currency: 'crystals',
        idempotencyKey: 'k_tier_bad',
    });
    assert.equal(bad.ok, false);
    assert.equal(bad.code, 'crystals_forbidden');

    const rented = await econ.purchaseOrRentTier(player, {
        houseId: 'house_1',
        tierId: 'starter',
        mode: 'rent',
        idempotencyKey: 'k_tier_rent',
    });
    assert.equal(rented.ok, true);
    assert.equal(rented.total, 350);
    assert.equal(rented.ownershipType, 'rented');
    assert.ok(rented.rentExpiresAt > Date.now());

    const upgraded = await econ.purchaseOrRentTier(player, {
        houseId: 'house_1',
        tierId: 'mid',
        mode: 'buy',
        idempotencyKey: 'k_tier_buy',
    });
    assert.equal(upgraded.ok, true);
    assert.equal(upgraded.ownershipType, 'owned');
    assert.equal(upgraded.maxStorageSlots, 70);
    assert.equal(currency.balance, 10000 - 350 - 6500);
});

test('Baú doméstico 2 fases: respeita teto capped e bloqueia soulbound/galleons', async () => {
    const placedItems = [
        { itemId: 'chest_cedar', storageBonus: 20 },
        { itemId: 'chest_cedar', storageBonus: 20 }, // excede cap starter de +20
    ];
    const repo = createFakeRepo({ placedItems });
    const bag = new Map([['oak_plank', 5]]);
    const inventoryBridge = {
        async removeItem(_p, key, qty) {
            const cur = bag.get(key) || 0;
            if (cur < qty) return { ok: false, code: 'bag_missing' };
            bag.set(key, cur - qty);
            return { ok: true };
        },
        async addItem(_p, key, qty) {
            bag.set(key, (bag.get(key) || 0) + qty);
            return { ok: true };
        },
    };
    const econ = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
        inventoryBridge,
    });

    const limit = await econ.computeHouseStorageLimit(repo.houses.get('house_1'));
    assert.equal(limit.baseSlots, 40);
    assert.equal(limit.chestBonus, 20);
    assert.equal(limit.totalSlots, 60);

    assert.equal(checkHouseChestItemAllowed({ itemId: 'galleons' }).code, 'blocked_currency');
    assert.equal(checkHouseChestItemAllowed({ itemId: 'relic', soulbound: true }).code, 'blocked_soulbound');

    const dep = await econ.depositToHouseChest(player, {
        houseId: 'house_1',
        itemKey: 'oak_plank',
        quantity: 3,
        idempotencyKey: 'k_dep_1',
    });
    assert.equal(dep.ok, true);
    assert.equal(bag.get('oak_plank'), 2);

    const wd = await econ.withdrawFromHouseChest(player, {
        houseId: 'house_1',
        itemKey: 'oak_plank',
        quantity: 2,
        idempotencyKey: 'k_wd_1',
    });
    assert.equal(wd.ok, true);
    assert.equal(bag.get('oak_plank'), 4);

    // Preenche 60 slots e verifica bloqueio de slot novo
    for (let i = 0; i < 60; i += 1) {
        await repo.addHouseChestItem({ houseId: 'house_1', itemKey: `slot_${i}`, itemId: `slot_${i}`, quantity: 1 });
    }
    bag.set('overflow_item', 1);
    const fullRes = await econ.depositToHouseChest(player, {
        houseId: 'house_1',
        itemKey: 'overflow_item',
        quantity: 1,
        idempotencyKey: 'k_dep_full',
    });
    assert.equal(fullRes.ok, false);
    assert.equal(fullRes.code, 'chest_full');
});

test('Marcenaria (hook): lista os 4 móveis ls_* e integra quando lifeskillsApi existe', async () => {
    const repo = createFakeRepo();
    const econOffline = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
    });
    const hooks = econOffline.listCarpentryHooks();
    assert.equal(hooks.length, 4);
    assert.deepEqual(hooks.map((h) => h.itemId), [...CARPENTRY_FURNITURE_IDS]);
    assert.equal(hooks[0].status, 'coming_soon');

    const blocked = await econOffline.importCraftedFurniture(player, {
        houseId: 'house_1',
        itemId: 'ls_wooden_bench_t1',
        idempotencyKey: 'k_carp_off',
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'lifeskills_unavailable');

    const econLive = createHousingEconomy({
        catalog: createFakeCatalog(),
        repository: repo,
        lifeskillsApi: {
            async consumeCraftedFurniture(_p, { itemId, quantity }) {
                return { ok: true, itemId, quantity };
            },
        },
    });
    assert.equal(econLive.listCarpentryHooks()[0].status, 'ready');
    const imp = await econLive.importCraftedFurniture(player, {
        houseId: 'house_1',
        itemId: 'ls_study_chair_t2',
        quantity: 1,
        idempotencyKey: 'k_carp_on',
    });
    assert.equal(imp.ok, true);
    assert.equal(imp.origin, 'crafting');
    assert.equal(econLive.listCarpentryHooks()[0].origin, 'crafting');
    assert.equal(repo.inventory.get('house_1:ls_study_chair_t2'), 1);
});

test('Item 5: primeira casa sem houseId, crystalsApi real (spendForPlayer/creditIdempotent/getPlayerWallet), SQL rentExpiresAt e propId storage', async () => {
    const { createMemoryHousingRepository } = require('../server/database.js');
    const repo = createMemoryHousingRepository();
    let wallet = 500;
    const realCrystals = {
        resolvePlayerDiscordId: () => '999888777',
        async getPlayerWallet() { return { ok: true, wallet: { balance: wallet } }; },
        async spendForPlayer(_p, params) {
            if (wallet < params.amount) return { ok: false, code: 'insufficient_crystals' };
            wallet -= params.amount;
            return { ok: true, balance: wallet };
        },
        async creditIdempotent(params) {
            wallet += params.amount;
            return { ok: true, balance: wallet };
        },
    };
    const currency = {
        _bal: 25000,
        async balance() { return this._bal; },
        async debit(_p, amount) {
            if (this._bal < amount) return false;
            this._bal -= amount;
            return true;
        },
        async credit(_p, amount) {
            this._bal += amount;
            return true;
        },
    };
    const realCatalogLike = createFakeCatalog();
    const econ = createHousingEconomy({
        catalog: {
            getById: realCatalogLike.getItem,
            getSellBackPrice: realCatalogLike.getSellBackPrice,
        },
        repository: repo,
        currencyProvider: currency,
        crystalsApi: realCrystals,
    });

    // 1. Primeira casa criada automaticamente quando houseId não é informado
    const first = await econ.purchaseOrRentTier(player, {
        houseId: null,
        tierId: 'cottage_entry',
        mode: 'rent',
        currency: 'galleons',
        idempotencyKey: 'first_house_rent_1',
    });
    assert.equal(first.ok, true);
    assert.equal(first.house.tierId, 'cottage_entry');
    assert.equal(first.balanceGalleons, 23500);
    assert.equal(first.balanceCrystals, 500);

    // 2. Renovação lê rentExpiresAt string SQL (sem NaN)
    const beforeExpiry = Date.parse(`${first.house.rentExpiresAt.replace(' ', 'T')}Z`);
    const renewed = await econ.purchaseOrRentTier(player, {
        houseId: first.house.id,
        tierId: 'cottage_entry',
        mode: 'rent',
        currency: 'galleons',
        idempotencyKey: 'first_house_rent_2',
    });
    assert.equal(renewed.ok, true);
    assert.ok(Number.isFinite(renewed.rentExpiresAt));
    assert.ok(renewed.rentExpiresAt > beforeExpiry);

    // 3. Compra definitiva marca mode='buy' e impede recompra duplicada
    const bought = await econ.purchaseOrRentTier(player, {
        houseId: first.house.id,
        tierId: 'cottage_entry',
        mode: 'buy',
        currency: 'galleons',
        idempotencyKey: 'first_house_buy_1',
    });
    assert.equal(bought.ok, true);
    const rebuy = await econ.purchaseOrRentTier(player, {
        houseId: first.house.id,
        tierId: 'cottage_entry',
        mode: 'buy',
        currency: 'galleons',
        idempotencyKey: 'first_house_buy_2',
    });
    assert.equal(rebuy.ok, false);
    assert.equal(rebuy.code, 'already_owned');

    // 4. Compra de cosmético via spendForPlayer retorna saldos e houseInventory enriquecido
    const cos = await econ.buyShopItem(player, {
        houseId: first.house.id,
        itemId: 'cosmetic_aurora_tapestry',
        quantity: 1,
        currency: 'crystals',
        idempotencyKey: 'real_cos_buy_1',
    });
    assert.equal(cos.ok, true);
    assert.equal(cos.balanceCrystals, 320);
    assert.equal(cos.houseInventory.length, 1);
    assert.equal(cos.houseInventory[0].label, 'Tapeçaria da Aurora');

    // 5. computeHouseStorageLimit lê propId
    const storageLimit = await econ.computeHouseStorageLimit(bought.house, [{ propId: 'chest_cedar' }]);
    assert.equal(storageLimit.chestBonus, 20);
    assert.equal(storageLimit.totalSlots, 60);
});
