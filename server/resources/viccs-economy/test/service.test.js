'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const defaultConfig = require('../config/default.json');
const {
    formatGalleons,
    getItemPriceEntry,
    applyEconomyToQuestConfig,
    applyEconomyToNeedsConfig,
    computeTransferFee,
    evaluateMintGuardrail,
    buildEconomySummary,
    compactShopBankReference,
    createSyncedShopCurrencyProvider,
} = require('../server/service');
const {
    assertNoGalleonConversion,
    assertNoProgressionPurchase,
    resolveServerDiscordId,
    createCrystalsService,
} = require('../server/crystals');

test('default economy avoids inflated 500/1000 quest rewards and balances starter budget', () => {
    const summary = buildEconomySummary(defaultConfig, 75);
    assert.equal(summary.q1Stipend, 40);
    assert.equal(summary.q3StudentBag, 35);
    assert.equal(summary.starterMaterialsCost, 35);
    assert.equal(summary.expectedNetAfterOnboarding, 40);
    assert.equal(summary.balance, 75);
});

test('applyEconomyToQuestConfig overrides inflated defaults across rewards, materials and Diagon shops', () => {
    const sampleQuest = {
        rewards: { quest1Galleons: 500, quest3Galleons: 1000 },
        items: {
            materials: [
                { item: 'diagon_apprentice_wand', buyPrice: 120, sellPrice: 40 },
                { item: 'diagon_school_robes', buyPrice: 110, sellPrice: 35 },
            ],
        },
        diagonShops: [
            {
                id: 'ollivanders_diagon',
                offers: [{ id: 'w', item: 'diagon_apprentice_wand', buyPrice: 120, sellPrice: 40 }],
            },
            {
                id: 'malkin_diagon',
                offers: [{ id: 'p', item: 'pumpkin_juice', buyPrice: 12, sellPrice: 4 }],
            },
        ],
    };

    const synced = applyEconomyToQuestConfig(sampleQuest, defaultConfig);
    assert.equal(synced.rewards.quest1Galleons, 40);
    assert.equal(synced.rewards.quest3Galleons, 35);
    assert.equal(synced.items.materials[0].buyPrice, 12);
    assert.equal(synced.items.materials[1].buyPrice, 9);
    assert.equal(synced.diagonShops[0].offers[0].buyPrice, 12);
    assert.equal(synced.diagonShops[1].offers[0].buyPrice, 2);
});

test('applyEconomyToNeedsConfig synchronizes consumable reference prices from viccs-economy', () => {
    const syncedNeeds = applyEconomyToNeedsConfig({
        consumables: [
            { name: 'cauldron_cake', referenceValue: 99 },
            { name: 'butterbeer', referenceValue: 99 },
        ],
    }, defaultConfig);

    assert.equal(syncedNeeds.consumables[0].referenceValue, 2);
    assert.equal(syncedNeeds.consumables[1].referenceValue, 4);
});

test('computeTransferFee & evaluateMintGuardrail enforce sustainable caps cleanly', () => {
    const smallTx = computeTransferFee(25, defaultConfig.fiscal);
    assert.equal(smallTx.feeAmount, 0);
    assert.equal(smallTx.netAmount, 25);

    const largeTx = computeTransferFee(100, defaultConfig.fiscal);
    assert.equal(largeTx.feeAmount, 2);
    assert.equal(largeTx.netAmount, 98);

    const okMint = evaluateMintGuardrail(40, 50, defaultConfig.fiscal);
    assert.equal(okMint.withinDailyCap, true);
    assert.equal(okMint.suspicious, false);

    const cappedMint = evaluateMintGuardrail(80, 50, defaultConfig.fiscal);
    assert.equal(cappedMint.withinDailyCap, false);
    assert.equal(cappedMint.suspicious, true);

    assert.equal(formatGalleons(1, defaultConfig.currency), '1 Galeão');
    assert.equal(formatGalleons(40, defaultConfig.currency), '40 Galeões');
    assert.equal(getItemPriceEntry(defaultConfig, 'native:broomsilverarrow').buyPrice, 650);
});

test('createSyncedShopCurrencyProvider syncs shop balance, debits Gringotts first with cash fallback, and credits sales to Gringotts', async () => {
    const account = { id: 7, balance: 40 };
    let pocketCash = 5;
    const ledger = [];
    const emittedEvents = [];

    const provider = createSyncedShopCurrencyProvider({
        banking: {
            accounts: { personal: async () => account },
            transactions: {
                debit: async (_acc, amount, opts) => {
                    if (account.balance < amount) throw Object.assign(new Error('bank account has insufficient funds'), { code: 'HMP_BANK_FUNDS' });
                    account.balance -= amount;
                    ledger.push({ type: 'debit', amount, reference: opts.reference });
                    return { id: ledger.length, status: 'completed' };
                },
                credit: async (_acc, amount, opts) => {
                    account.balance += amount;
                    ledger.push({ type: 'credit', amount, reference: opts.reference });
                    return { id: ledger.length, status: 'completed' };
                },
            },
        },
        inventory: {
            inventory: {
                count: async () => pocketCash,
                remove: async (_p, _item, amt) => {
                    const take = Math.min(pocketCash, amt);
                    pocketCash -= take;
                    return take;
                },
                add: async (_p, _item, amt) => {
                    pocketCash += amt;
                    return amt;
                },
            },
        },
        events: { emit: (ev, data) => emittedEvents.push({ ev, data }) },
    });

    const player = { id: 101 };
    assert.equal(await provider.balance(player), 45);
    assert.equal(await provider.debit(player, 99, { reference: 'ref-too-high' }), false);
    assert.equal(account.balance, 40);
    assert.equal(pocketCash, 5);

    const paid = await provider.debit(player, 42, {
        reference: 'shop:101:abc:potages_diagon:diagon-cauldron:buy',
        shop: { id: 'potages_diagon', label: 'Caldeirões' },
        offer: { id: 'diagon-cauldron' },
    });
    assert.equal(paid, true);
    assert.equal(account.balance, 0);
    assert.equal(pocketCash, 3);
    assert.equal(await provider.balance(player), 3);

    const sold = await provider.credit(player, 12, {
        reference: 'shop:101:def:potages_diagon:diagon-cauldron:sell',
        direction: 'sell',
        shop: { id: 'potages_diagon', label: 'Caldeirões' },
    });
    assert.equal(sold, true);
    assert.equal(account.balance, 12);
    assert.equal(await provider.balance(player), 15);
    assert.ok(emittedEvents.some((e) => e.ev === 'hmp:banking:changed'));
    assert.ok(compactShopBankReference('shopd', 'shop:1:very_long_shop_reference_exceeding_64_characters_total_length_12345').length <= 64);
});

test('crystals service enforces account-wide identity, blocks galleon conversion, and handles idempotent credit & authoritative spend', async () => {
    assert.throws(
        () => assertNoGalleonConversion('pack_galleons_100', 'Trocar cristais por galeoes'),
        /não podem ser convertidos em Galeões/i
    );

    const calls = [];
    let balance = 0;
    const seenKeys = new Map();

    const crystals = createCrystalsService({
        supabaseUrl: 'https://example.supabase.co',
        serviceKey: 'srv-test-key',
        fetchImpl: async (url, init) => {
            const rpc = url.split('/').pop();
            const body = JSON.parse(init.body);
            calls.push({ rpc, body });

            if (rpc === 'credit_crystals_idempotent') {
                if (seenKeys.has(body.p_idempotency_key)) {
                    return {
                        ok: true,
                        json: async () => ({
                            ok: true,
                            idempotent: true,
                            balance,
                            amount: seenKeys.get(body.p_idempotency_key),
                        }),
                    };
                }
                seenKeys.set(body.p_idempotency_key, body.p_amount);
                balance += body.p_amount;
                return {
                    ok: true,
                    json: async () => ({ ok: true, idempotent: false, balance, amount: body.p_amount }),
                };
            }

            if (rpc === 'spend_crystals_authoritative') {
                if (balance < body.p_amount) {
                    return {
                        ok: true,
                        json: async () => ({ ok: false, code: 'insufficient_crystals', balance, required: body.p_amount }),
                    };
                }
                balance -= body.p_amount;
                return {
                    ok: true,
                    json: async () => ({ ok: true, idempotent: false, spent: body.p_amount, balance }),
                };
            }

            return {
                ok: true,
                json: async () => ({ discord_id: body.p_discord_id, balance, recent_ledger: [] }),
            };
        },
    });

    const firstCredit = await crystals.creditIdempotent({
        discordId: '1466833236213891085',
        amount: 500,
        idempotencyKey: 'wh_evt_123456',
        paymentProvider: 'pending',
    });
    assert.equal(firstCredit.ok, true);
    assert.equal(firstCredit.idempotent, false);
    assert.equal(firstCredit.balance, 500);

    const dupCredit = await crystals.creditIdempotent({
        discordId: '1466833236213891085',
        amount: 500,
        idempotencyKey: 'wh_evt_123456',
    });
    assert.equal(dupCredit.idempotent, true);
    assert.equal(dupCredit.balance, 500);

    const blockedGalleon = await crystals.spendAuthoritative({
        discordId: '1466833236213891085',
        amount: 100,
        itemSku: 'galeoes_1000',
        reason: 'Converter cristais em galleons',
    });
    assert.equal(blockedGalleon.ok, false);
    assert.equal(blockedGalleon.code, 'ERR_CRISTAL_NO_GALLEON_CONVERSION');

    const spendOk = await crystals.spendAuthoritative({
        discordId: '1466833236213891085',
        amount: 200,
        characterId: 42,
        itemSku: 'cosmetic_owl_ember',
        reason: 'Desbloqueio cosmético de conta',
    });
    assert.equal(spendOk.ok, true);
    assert.equal(spendOk.balance, 300);

    const tooMuch = await crystals.spendAuthoritative({
        discordId: '1466833236213891085',
        amount: 999,
        itemSku: 'cosmetic_broom_skin',
    });
    assert.equal(tooMuch.ok, false);
    assert.equal(tooMuch.code, 'insufficient_crystals');
    assert.equal(
        resolveServerDiscordId({ id: 1 }, { tickets: { getVerifiedIdentity: () => ({ discordId: '999' }) } }),
        '999'
    );
});

test('crystals anti-P2W guardrail blocks xp, talent, talent_point, skill_point, level, respec and progression_boost', async () => {
    const blockedContexts = [
        'xp_boost_2x',
        { itemSku: 'pack_xp_500', reason: 'Boost de experiência' },
        { itemSku: 'unlock_talent_spells', reason: 'Desbloquear talento' },
        { itemSku: 'talent_point_bundle', reason: 'Pacote de ponto de talento' },
        { itemSku: 'skill_point_1', reason: 'Compra direta' },
        { itemSku: 'instant_level_60', reason: 'Pular nível' },
        { itemSku: 'respec_token', reason: 'Redefinir árvore' },
        { itemSku: 'cosmetic_orb', category: 'progression_boost', reason: 'Atalho de progressão' },
        { itemSku: 'harmless_skin', reason: 'cosmético', metadata: { grants: 'talent_point' } },
    ];

    for (const ctx of blockedContexts) {
        assert.throws(
            () => assertNoProgressionPurchase(ctx),
            (err) => err && err.code === 'ERR_CRISTAL_NO_PROGRESSION_PURCHASE',
            `Expected block for ${JSON.stringify(ctx)}`
        );
    }

    assert.doesNotThrow(() => assertNoProgressionPurchase({
        itemSku: 'cosmetic_owl_ember',
        category: 'cosmetic',
        reason: 'Aparência cosmética de coruja',
    }));
    assert.doesNotThrow(() => assertNoProgressionPurchase({
        itemSku: 'cosmetic_broom_aurora',
        category: 'cosmetic',
        reason: 'Pintura visual para vassoura',
    }));
    assert.doesNotThrow(() => assertNoProgressionPurchase({
        itemSku: 'extra_outfit_slot',
        reason: 'Espaço extra de figurino',
    }));

    const crystals = createCrystalsService({
        supabaseUrl: 'https://example.supabase.co',
        serviceKey: 'srv-test-key',
        fetchImpl: async () => {
            throw new Error('fetch should not be called for blocked progression purchase');
        },
    });

    for (const sku of ['xp_scroll', 'talent_point_1', 'skill_point_1', 'level_skip', 'respec_talents', 'progression_boost']) {
        const res = await crystals.spendAuthoritative({
            discordId: '1466833236213891085',
            amount: 50,
            itemSku: sku,
            reason: `Tentativa ${sku}`,
        });
        assert.equal(res.ok, false);
        assert.equal(res.code, 'ERR_CRISTAL_NO_PROGRESSION_PURCHASE');
    }
});


