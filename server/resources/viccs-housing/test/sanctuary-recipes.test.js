// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sanctuary Recipes, Moonstone & Client Locks Tests
// Arquivo: server/resources/viccs-housing/test/sanctuary-recipes.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const defaultConfig = require('../config/recipes.default.json');
const {
    SYNC_LOCKS_EVENT,
    guardNoCrystalProgression,
    createSanctuaryRecipes,
} = require('../server/sanctuaryRecipes.js');
const {
    createSanctuaryLocksClient,
} = require('../client/sanctuary-locks.js');

function createFakePlayer(characterId = 42) {
    const emitted = [];
    return {
        characterId,
        nickname: `Wizard_${characterId}`,
        emitted,
        emit(event, payload) {
            emitted.push({ event, payload });
        },
    };
}

function createFakeEvents() {
    const listeners = new Map();
    return {
        on(event, fn) {
            if (!listeners.has(event)) listeners.set(event, []);
            listeners.get(event).push(fn);
        },
        trigger(event, payload) {
            for (const fn of listeners.get(event) || []) {
                fn(payload);
            }
        },
    };
}

test('config recipes.default.json: starterLocks, shopUnlocks, carpentryUnlocks e moonstone', () => {
    assert.ok(defaultConfig.starterLocks.includes('Transfiguration_Category_Rugs'));
    assert.ok(defaultConfig.starterLocks.includes('Transfiguration_Category_Seating'));
    assert.ok(defaultConfig.starterLocks.includes('Transfiguration_Category_Lighting'));
    assert.ok(defaultConfig.starterLocks.includes('Transfiguration_Category_Decorations'));
    assert.ok(defaultConfig.shopUnlocks.length >= 4);
    assert.ok(defaultConfig.shopUnlocks.every((s) => s.currency === 'galleons' && s.crystalsAllowed === false));
    assert.ok(defaultConfig.carpentryUnlocks.rec_carp_wooden_bench_t1);
    assert.ok(defaultConfig.carpentryUnlocks.rec_carp_master_workbench_t4);
    assert.deepEqual(defaultConfig.moonstone, {
        itemId: 'moonstone',
        altIds: ['ls_moonstone_ore', 'native:moonstone'],
        maxStack: 999,
        priceGalleons: 15,
        dailyCap: 200,
        crystalsAllowed: false,
    });
});

test('getPlayerUnlockedLocks: une starterLocks + desbloqueados + extraLocks sem duplicatas', async () => {
    const svc = createSanctuaryRecipes();
    const locks = await svc.getPlayerUnlockedLocks(101, [
        'Transfiguration_Category_Rugs',
        'Transfiguration_Item_Custom_01',
    ]);
    for (const starter of defaultConfig.starterLocks) {
        assert.ok(locks.includes(starter));
    }
    assert.ok(locks.includes('Transfiguration_Item_Custom_01'));
    assert.equal(locks.filter((l) => l === 'Transfiguration_Category_Rugs').length, 1);
});

test('unlockShopRecipe e unlockCarpentryRecipe + syncPlayerLocks no login', async () => {
    const player = createFakePlayer(77);
    let balance = 1000;
    const svc = createSanctuaryRecipes();

    // Recusa Cristais para receita funcional da loja
    const badCurrency = await svc.unlockShopRecipe({
        player,
        recipeId: 'recipe_cat_tables',
        currency: 'crystals',
        balanceGalleons: balance,
    });
    assert.equal(badCurrency.ok, false);
    assert.equal(badCurrency.code, 'crystals_forbidden_progression');
    assert.equal(balance, 1000);

    // Compra válida em Galeões
    const shopOk = await svc.unlockShopRecipe({
        player,
        recipeId: 'recipe_cat_tables',
        balanceGalleons: balance,
        debitGalleons: (_p, amount) => {
            if (balance < amount) return { ok: false };
            balance -= amount;
            return { ok: true };
        },
        sync: false,
    });
    assert.equal(shopOk.ok, true);
    assert.equal(shopOk.lockId, 'Transfiguration_Category_Tables');
    assert.equal(balance, 550);

    // Unlock via Marcenaria (por itemId ls_*)
    const carpOk = await svc.unlockCarpentryRecipe({
        player,
        itemId: 'ls_study_chair_t2',
        sync: false,
    });
    assert.equal(carpOk.ok, true);
    assert.equal(carpOk.lockId, 'Transfiguration_Item_ArmChair_Leather');

    // Sync no login emite viccs:housing:syncRecipeLocks com false (liberado) e true (bloqueado)
    const synced = await svc.syncPlayerLocks(player);
    assert.equal(synced.ok, true);
    assert.equal(synced.event, SYNC_LOCKS_EVENT);
    assert.equal(synced.persistent, false);
    assert.equal(player.emitted.length, 1);
    assert.equal(player.emitted[0].event, SYNC_LOCKS_EVENT);

    const payload = JSON.parse(player.emitted[0].payload);
    assert.equal(payload.persistent, false);
    assert.equal(payload.locks.Transfiguration_Category_Rugs, false);
    assert.equal(payload.locks.Transfiguration_Category_Tables, false);
    assert.equal(payload.locks.Transfiguration_Item_ArmChair_Leather, false);
    assert.equal(payload.locks.Transfiguration_Category_Planters, true);
});

test('purchaseMoonstone: respeita quantity 1..999, dailyCap 200, maxStack 999 e falha de grantItem', async () => {
    const player = createFakePlayer(88);
    let nowMs = Date.parse('2027-01-02T12:00:00Z');
    let balance = 10000;
    const grants = [];

    const svc = createSanctuaryRecipes({ nowFn: () => nowMs });

    // Quantidades inválidas
    for (const badQty of [0, -5, 1.5, 1000]) {
        const res = await svc.purchaseMoonstone({ player, quantity: badQty, balanceGalleons: balance });
        assert.equal(res.ok, false);
        assert.equal(res.code, 'invalid_quantity');
    }

    // Respeita maxStack: 999
    const overStack = await svc.purchaseMoonstone({
        player,
        quantity: 10,
        currentStack: 995,
        balanceGalleons: balance,
    });
    assert.equal(overStack.ok, false);
    assert.equal(overStack.code, 'max_stack_exceeded');
    assert.equal(overStack.availableSpace, 4);

    // Primeira compra válida: 150 un * 15G = 2250G
    const buy1 = await svc.purchaseMoonstone({
        player,
        quantity: 150,
        balanceGalleons: balance,
        debitGalleons: (_p, amount) => {
            balance -= amount;
            return { ok: true };
        },
        grantItem: (args) => {
            grants.push(args);
            return { ok: true };
        },
    });
    assert.equal(buy1.ok, true);
    assert.equal(buy1.totalGalleons, 2250);
    assert.equal(buy1.purchasedToday, 150);
    assert.equal(buy1.remainingDaily, 50);
    assert.equal(balance, 7750);
    assert.equal(grants.length, 1);

    // Tenta exceder dailyCap (150 + 60 > 200)
    const overCap = await svc.purchaseMoonstone({
        player,
        quantity: 60,
        balanceGalleons: balance,
    });
    assert.equal(overCap.ok, false);
    assert.equal(overCap.code, 'daily_cap_exceeded');
    assert.equal(overCap.remainingDaily, 50);

    // Falha no grantItem estorna Galeões e NÃO consome dailyCap
    const failGrant = await svc.purchaseMoonstone({
        player,
        quantity: 50,
        balanceGalleons: balance,
        debitGalleons: (_p, amount) => {
            balance -= amount;
            return { ok: true };
        },
        creditGalleons: (_p, amount) => {
            balance += amount;
            return { ok: true };
        },
        grantItem: () => ({ ok: false, code: 'bag_full', message: 'Mochila cheia.' }),
    });
    assert.equal(failGrant.ok, false);
    assert.equal(failGrant.refunded, true);
    assert.equal(balance, 7750);

    // Completa o teto diário (50 restantes)
    const buy2 = await svc.purchaseMoonstone({
        player,
        quantity: 50,
        balanceGalleons: balance,
        debitGalleons: (_p, amount) => {
            balance -= amount;
            return { ok: true };
        },
        grantItem: () => ({ ok: true }),
    });
    assert.equal(buy2.ok, true);
    assert.equal(buy2.remainingDaily, 0);

    // Dia seguinte reseta o dailyCap
    nowMs += 86400000;
    const buyNextDay = await svc.purchaseMoonstone({
        player,
        quantity: 10,
        balanceGalleons: balance,
        debitGalleons: (_p, amount) => {
            balance -= amount;
            return { ok: true };
        },
        grantItem: () => ({ ok: true }),
    });
    assert.equal(buyNextDay.ok, true);
    assert.equal(buyNextDay.purchasedToday, 10);
});

test('guardNoCrystalProgression: recusa Cristais em Moonstone, receitas, alas, viveiros e conversão', async () => {
    const svc = createSanctuaryRecipes();

    const blockedCases = [
        { type: 'moonstone', currency: 'crystals' },
        { type: 'recipe', lockId: 'Transfiguration_Category_Tables', currency: 'crystals' },
        { type: 'wing', label: 'Ala Sul', currency: 'crystals' },
        { type: 'vivarium', label: 'Viveiro Costeiro', currency: 'crystals' },
        { allowCrystalToGalleonConversion: true },
        { itemId: 'ls_moonstone_ore', priceCrystals: 20 },
    ];

    for (const c of blockedCases) {
        assert.throws(() => guardNoCrystalProgression(c));
    }

    // Via purchaseMoonstone
    const moonCrystal = await svc.purchaseMoonstone({
        player: createFakePlayer(99),
        quantity: 5,
        currency: 'crystals',
        balanceGalleons: 5000,
    });
    assert.equal(moonCrystal.ok, false);
    assert.equal(moonCrystal.code, 'crystals_forbidden_progression');

    // Cosmético puro sem vantagem é permitido
    assert.equal(
        guardNoCrystalProgression({
            origin: 'cosmetic',
            functionalTag: 'decor',
            advantageValue: 0,
            currency: 'crystals',
            priceCrystals: 150,
        }).ok,
        true,
    );
});

test('client sanctuary-locks.js: aplica Doors.setLock, limpa no resourceStop e degrada sem Doors', () => {
    const calls = [];
    const events = createFakeEvents();
    const fakeDoors = {
        setLock(lockId, locked) {
            calls.push([lockId, locked]);
        },
    };

    const client = createSanctuaryLocksClient({
        getDoors: () => fakeDoors,
        events,
    });
    assert.equal(client.bindEvents(), true);

    events.trigger(SYNC_LOCKS_EVENT, JSON.stringify({
        locks: {
            Transfiguration_Category_Rugs: false,
            Transfiguration_Category_Tables: true,
        },
    }));

    assert.deepEqual(calls, [
        ['Transfiguration_Category_Rugs', false],
        ['Transfiguration_Category_Tables', true],
    ]);
    assert.equal(client.appliedLocks.size, 2);
    assert.equal(client.appliedLocks.get('Transfiguration_Category_Rugs'), false);
    assert.equal(client.appliedLocks.get('Transfiguration_Category_Tables'), true);

    events.trigger('resourceStop');
    assert.equal(client.appliedLocks.size, 0);

    // Degrada limpo sem Doors
    const noDoorsClient = createSanctuaryLocksClient({
        getDoors: () => undefined,
        events: createFakeEvents(),
    });
    const res = noDoorsClient.applyLocks({ unlockedLocks: ['Transfiguration_Category_Rugs'] });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'doors_unavailable');
    assert.equal(noDoorsClient.appliedLocks.size, 0);
});
