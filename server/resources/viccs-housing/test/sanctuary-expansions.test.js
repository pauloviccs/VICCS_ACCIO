'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    DEED_ITEM_PREFIX,
    MARKET_ESCROW_FEE_PERCENT,
    NATIVE_LOCKS,
    listCatalog,
    buyExpansionDeed,
    canListOnMarket,
    applyExpansionDeed,
} = require('../server/sanctuaryExpansions.js');

const HL_ASSETS_DIR = path.resolve(__dirname, '..', 'ui', 'assets', 'hl');

function createFakeDb() {
    const ops = new Map();
    return {
        ops,
        async getExpansionOp(opId) {
            return ops.get(opId) || null;
        },
        async recordExpansionOp(payloadOrId, maybePayload) {
            const payload = payloadOrId && typeof payloadOrId === 'object'
                ? payloadOrId
                : { opId: payloadOrId, ...(maybePayload || {}) };
            ops.set(payload.opId, { ...payload });
            return { ok: true };
        },
        async deleteExpansionOp(opId) {
            ops.delete(opId);
            return true;
        },
    };
}

function createFakeInventory(initialItems = []) {
    const items = new Map();
    for (const item of initialItems) {
        items.set(item.itemId, { ...item });
    }
    const calls = { consume: 0, refund: 0 };
    return {
        items,
        calls,
        async consumeItem({ item }) {
            calls.consume += 1;
            if (!items.has(item.itemId)) return { ok: false, reason: 'item_missing' };
            items.delete(item.itemId);
            return { ok: true };
        },
        async refundItem({ item }) {
            calls.refund += 1;
            items.set(item.itemId, { ...item });
            return { ok: true };
        },
    };
}

function createFakeSanctuary({ shouldFail = false, failReason = 'ue_reload_failed', initialLayout = [] } = {}) {
    const calls = [];
    const layout = initialLayout.map((p) => ({ ...p }));
    return {
        calls,
        layout,
        async applyLocksAndReload(houseId, patch, overrides, reason) {
            calls.push({ houseId, patch: { ...patch }, overrides, reason });
            if (shouldFail) {
                return { ok: false, reason: failReason };
            }
            return { ok: true, houseId, appliedLocks: Object.keys(patch), layoutCount: layout.length };
        },
    };
}

test('catalogo cobre exatamente os 13 locks nativos, icones HL existentes e zero criaturas de brinde', () => {
    const all = listCatalog();
    assert.equal(NATIVE_LOCKS.length, 13);

    const coveredLocks = new Set();
    for (const entry of all) {
        assert.equal(entry.itemId, `${DEED_ITEM_PREFIX}${entry.id}`);
        assert.equal(entry.tradableBeforeApply, true);
        assert.equal(entry.boundAfterApply, true);
        assert.ok(entry.icon.startsWith('fw://resources/viccs-housing/ui/assets/hl/'));
        const iconFile = path.basename(entry.icon);
        assert.ok(fs.existsSync(path.join(HL_ASSETS_DIR, iconFile)), `icone ausente: ${iconFile}`);

        for (const lock of entry.locks) {
            coveredLocks.add(lock);
        }
        if (entry.category === 'vivarium' || entry.id === 'preset_creatures') {
            assert.equal(entry.maxBeastsPerVivarium, 12);
            assert.equal(entry.maxSpeciesPerVivarium, 4);
            assert.equal(entry.starterBeastsCount, 0);
            assert.equal(entry.grantsBeasts, false);
        }
    }

    assert.equal(coveredLocks.size, 13);
    for (const lock of NATIVE_LOCKS) {
        assert.ok(coveredLocks.has(lock), `lock nao coberto: ${lock}`);
    }

    // Filtros por sellerAction
    const broker = listCatalog({ sellerAction: 'housing_broker' });
    assert.deepEqual(
        broker.map((x) => x.id).sort(),
        ['ala_1', 'ala_2', 'ala_3', 'vivarium_coastal', 'vivarium_forest', 'vivarium_grasslands', 'vivarium_swamp'],
    );
    const shop = listCatalog({ sellerAction: 'housing_shop' });
    assert.deepEqual(
        shop.map((x) => x.id).sort(),
        ['dressing_01', 'dressing_02', 'dressing_03', 'dressing_04', 'lighting_unlock', 'preset_creatures', 'preset_herbology', 'preset_study'],
    );

    // Preço com override via config.expansionPrices
    const overridden = listCatalog({
        sellerAction: 'housing_broker',
        config: { expansionPrices: { ala_1: 5555, vivarium_forest: { priceGalleons: 9999 } } },
    });
    assert.equal(overridden.find((x) => x.id === 'ala_1').priceGalleons, 5555);
    assert.equal(overridden.find((x) => x.id === 'vivarium_forest').priceGalleons, 9999);
});

test('compra em Galeoes entrega escritura negociavel e nao aplicada; respeita sellerAction', async () => {
    let balance = 10000;
    const granted = [];

    const wrongSeller = await buyExpansionDeed({
        player: { characterId: 10 },
        expansionId: 'ala_1',
        sellerAction: 'housing_shop',
        currency: 'galleons',
        balanceGalleons: balance,
        debitGalleons: async (amount) => {
            balance -= amount;
            return { ok: true };
        },
        grantItem: async (item) => {
            granted.push(item);
            return { ok: true };
        },
    });
    assert.equal(wrongSeller.ok, false);
    assert.equal(wrongSeller.reason, 'seller_action_mismatch');
    assert.equal(balance, 10000);
    assert.equal(granted.length, 0);

    const okRes = await buyExpansionDeed({
        player: { characterId: 10 },
        expansionId: 'ala_1',
        sellerAction: 'housing_broker',
        currency: 'galleons',
        balanceGalleons: balance,
        debitGalleons: async (amount) => {
            balance -= amount;
            return { ok: true };
        },
        grantItem: async (item) => {
            granted.push(item);
            return { ok: true };
        },
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.pricePaid, 4000);
    assert.equal(balance, 6000);
    assert.equal(okRes.item.itemId, 'housing_deed:ala_1');
    assert.equal(okRes.item.tradable, true);
    assert.equal(okRes.item.applied, false);
    assert.equal(okRes.grantsBeasts, false);
    assert.equal(granted.length, 1);
});

test('bloqueia Cristais para ala, viveiro e qualquer preset contendo ala/viveiro', async () => {
    let crystalCalls = 0;
    const debitCrystals = async () => {
        crystalCalls += 1;
        return { ok: true };
    };

    for (const [id, action] of [
        ['ala_1', 'housing_broker'],
        ['ala_2', 'housing_broker'],
        ['ala_3', 'housing_broker'],
        ['vivarium_forest', 'housing_broker'],
        ['vivarium_coastal', 'housing_broker'],
        ['preset_study', 'housing_shop'],
        ['preset_herbology', 'housing_shop'],
        ['preset_creatures', 'housing_shop'],
    ]) {
        const res = await buyExpansionDeed({
            player: { characterId: 10 },
            expansionId: id,
            sellerAction: action,
            currency: 'crystals',
            debitCrystals,
        });
        assert.equal(res.ok, false, `deveria recusar Cristais para ${id}`);
        assert.equal(res.reason, 'crystals_forbidden_for_progression');
    }
    assert.equal(crystalCalls, 0);
});

test('negociacao no Mercado Global (5% escrow) e troca direta apenas antes de aplicar', () => {
    const deedBefore = {
        itemId: 'housing_deed:vivarium_forest',
        expansionId: 'vivarium_forest',
        tradable: true,
        applied: false,
    };
    const allowed = canListOnMarket({ item: deedBefore, applied: false });
    assert.equal(allowed.ok, true);
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.marketAllowed, true);
    assert.equal(allowed.directTradeAllowed, true);
    assert.equal(allowed.escrowFeePercent, MARKET_ESCROW_FEE_PERCENT);
    assert.equal(MARKET_ESCROW_FEE_PERCENT, 5);

    const blockedByFlag = canListOnMarket({ item: deedBefore, applied: true });
    assert.equal(blockedByFlag.ok, false);
    assert.equal(blockedByFlag.allowed, false);
    assert.equal(blockedByFlag.reason, 'deed_already_applied_bound');

    const blockedByItem = canListOnMarket({ item: { ...deedBefore, applied: true } });
    assert.equal(blockedByItem.ok, false);
    assert.equal(blockedByItem.allowed, false);
    assert.equal(blockedByItem.reason, 'deed_already_applied_bound');
});

test('Ala II sem Ala I e recusada mantendo item intacto', async () => {
    const item = { itemId: 'housing_deed:ala_2', expansionId: 'ala_2', tradable: true, applied: false };
    const db = createFakeDb();
    const inv = createFakeInventory([item]);
    const sanctuary = createFakeSanctuary();

    const res = await applyExpansionDeed({
        player: { characterId: 7 },
        house: { id: 101, ownerCharacterId: 7, tierId: 'manor_prestige' },
        opId: 'op-ala2-no-prereq',
        item,
        currentLocks: {},
        tierQuota: { maxWings: 3, maxVivariums: 4 },
        sanctuaryService: sanctuary,
        db,
        consumeItem: inv.consumeItem,
        refundItem: inv.refundItem,
    });

    assert.equal(res.ok, false);
    assert.equal(res.reason, 'prerequisite_missing');
    assert.deepEqual(res.missingRequires, ['Nurture_SancExpansion01']);
    assert.equal(inv.items.has('housing_deed:ala_2'), true);
    assert.equal(inv.calls.consume, 0);
    assert.equal(sanctuary.calls.length, 0);
    assert.equal(db.ops.size, 0);
});

test('casa alheia e recusada sem consumir item nem alterar locks', async () => {
    const item = { itemId: 'housing_deed:ala_1', expansionId: 'ala_1', tradable: true, applied: false };
    const db = createFakeDb();
    const inv = createFakeInventory([item]);
    const sanctuary = createFakeSanctuary();

    const res = await applyExpansionDeed({
        player: { characterId: 999 },
        house: { id: 101, ownerCharacterId: 7, tierId: 'hogsmeade_home' },
        opId: 'op-foreign-house',
        item,
        currentLocks: {},
        tierQuota: { maxWings: 2, maxVivariums: 2 },
        sanctuaryService: sanctuary,
        db,
        consumeItem: inv.consumeItem,
        refundItem: inv.refundItem,
    });

    assert.equal(res.ok, false);
    assert.equal(res.reason, 'not_house_owner');
    assert.equal(inv.items.has('housing_deed:ala_1'), true);
    assert.equal(inv.calls.consume, 0);
    assert.equal(sanctuary.calls.length, 0);
});

test('teto por tier: cottage_entry bloqueia Ala II e 2o viveiro', async () => {
    const ala2Item = { itemId: 'housing_deed:ala_2', expansionId: 'ala_2', tradable: true, applied: false };
    const db = createFakeDb();
    const inv = createFakeInventory([ala2Item]);
    const sanctuary = createFakeSanctuary();

    const ala2Res = await applyExpansionDeed({
        player: { characterId: 7 },
        house: { id: 101, ownerCharacterId: 7, tierId: 'cottage_entry' },
        opId: 'op-cottage-ala2',
        item: ala2Item,
        currentLocks: { Nurture_SancExpansion01: true },
        tierQuota: { maxWings: 1, maxVivariums: 1 },
        sanctuaryService: sanctuary,
        db,
        consumeItem: inv.consumeItem,
        refundItem: inv.refundItem,
    });
    assert.equal(ala2Res.ok, false);
    assert.equal(ala2Res.reason, 'tier_wing_quota_exceeded');
    assert.equal(inv.calls.consume, 0);

    const viv2Item = { itemId: 'housing_deed:vivarium_grasslands', expansionId: 'vivarium_grasslands', tradable: true, applied: false };
    inv.items.set(viv2Item.itemId, viv2Item);

    const viv2Res = await applyExpansionDeed({
        player: { characterId: 7 },
        house: { id: 101, ownerCharacterId: 7, tierId: 'cottage_entry' },
        opId: 'op-cottage-viv2',
        item: viv2Item,
        currentLocks: { Nurture_BiomeUnlock_Forest: true },
        tierQuota: { maxWings: 1, maxVivariums: 1 },
        sanctuaryService: sanctuary,
        db,
        consumeItem: inv.consumeItem,
        refundItem: inv.refundItem,
    });
    assert.equal(viv2Res.ok, false);
    assert.equal(viv2Res.reason, 'tier_vivarium_quota_exceeded');
    assert.equal(inv.items.has('housing_deed:vivarium_grasslands'), true);
    assert.equal(inv.calls.consume, 0);
});

test('falha em applyLocksAndReload dispara refundItem e devolve escritura', async () => {
    const item = { itemId: 'housing_deed:vivarium_forest', expansionId: 'vivarium_forest', tradable: true, applied: false };
    const db = createFakeDb();
    const inv = createFakeInventory([item]);
    const sanctuary = createFakeSanctuary({ shouldFail: true, failReason: 'ue_reload_failed' });

    const res = await applyExpansionDeed({
        player: { characterId: 7 },
        house: { id: 101, ownerCharacterId: 7, tierId: 'cottage_entry' },
        opId: 'op-fail-apply',
        item,
        currentLocks: {},
        tierQuota: { maxWings: 1, maxVivariums: 1 },
        sanctuaryService: sanctuary,
        db,
        consumeItem: inv.consumeItem,
        refundItem: inv.refundItem,
    });

    assert.equal(res.ok, false);
    assert.equal(res.reason, 'ue_reload_failed');
    assert.equal(res.refunded, true);
    assert.equal(inv.calls.consume, 1);
    assert.equal(inv.calls.refund, 1);
    assert.equal(inv.items.has('housing_deed:vivarium_forest'), true);
    assert.equal(db.ops.has('op-fail-apply'), false);
});

test('sucesso abre lock preservando layout, zero criaturas, opId duplicado recusado e escritura vinculada', async () => {
    const initialLayout = [{ instanceUid: 'u1', propId: 'sm_chair_01' }, { instanceUid: 'u2', propId: 'sm_desk_01' }];
    const item = { itemId: 'housing_deed:preset_creatures', expansionId: 'preset_creatures', tradable: true, applied: false };
    const db = createFakeDb();
    const inv = createFakeInventory([item]);
    const sanctuary = createFakeSanctuary({ initialLayout });

    const okRes = await applyExpansionDeed({
        player: { characterId: 7 },
        house: { id: 101, ownerCharacterId: 7, tierId: 'cottage_entry' },
        opId: 'op-preset-ok-1',
        item,
        currentLocks: {},
        tierQuota: { maxWings: 1, maxVivariums: 1 },
        sanctuaryService: sanctuary,
        db,
        consumeItem: inv.consumeItem,
        refundItem: inv.refundItem,
    });

    assert.equal(okRes.ok, true);
    assert.equal(okRes.preserveLayout, true);
    assert.equal(okRes.grantsBeasts, false);
    assert.equal(okRes.starterBeastsCount, 0);
    assert.equal(okRes.boundAfterApply, true);
    assert.equal(okRes.tradable, false);
    assert.equal(okRes.reason, 'expansion:preset_creatures');
    assert.equal(inv.items.has('housing_deed:preset_creatures'), false);
    assert.equal(inv.calls.consume, 1);
    assert.equal(inv.calls.refund, 0);
    assert.deepEqual(sanctuary.calls[0], {
        houseId: 101,
        patch: {
            Nurture_SancExpansion01: true,
            Nurture_BiomeUnlock_Forest: true,
            Nurture_SancInitialDressing04: true,
        },
        overrides: null,
        reason: 'expansion:preset_creatures',
    });
    assert.equal(sanctuary.layout.length, 2);

    // opId duplicado recusado (idempotente)
    const dupRes = await applyExpansionDeed({
        player: { characterId: 7 },
        house: { id: 101, ownerCharacterId: 7, tierId: 'cottage_entry' },
        opId: 'op-preset-ok-1',
        item,
        currentLocks: {},
        tierQuota: { maxWings: 1, maxVivariums: 1 },
        sanctuaryService: sanctuary,
        db,
        consumeItem: inv.consumeItem,
        refundItem: inv.refundItem,
    });
    assert.equal(dupRes.ok, false);
    assert.equal(dupRes.idempotent, true);
    assert.equal(dupRes.reason, 'already_applied');
    assert.equal(sanctuary.calls.length, 1);
    assert.equal(inv.calls.consume, 1);

    // Após aplicada, não pode voltar ao mercado nem troca direta
    const afterMarket = canListOnMarket({ item, applied: okRes.applied });
    assert.equal(afterMarket.ok, false);
    assert.equal(afterMarket.marketAllowed, false);
    assert.equal(afterMarket.directTradeAllowed, false);
});
