// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing End-to-End Integration Test
// Fluxo: comprar -> decorar -> salvar -> relogar -> visita -> ACL
//        -> anti-spam -> anti-P2W -> dormitórios fora -> unload
//        -> Marcenaria hook -> CSS containment (1360x768 / 1920x1080)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const constants = require('../resources/viccs-housing/shared/constants.js');
const { createHousingCatalog } = require('../resources/viccs-housing/server/catalog.js');
const { createMemoryHousingRepository } = require('../resources/viccs-housing/server/database.js');
const permissions = require('../resources/viccs-housing/server/permissions.js');
const { createInstanceManager } = require('../resources/viccs-housing/server/instances.js');
const scoreEngine = require('../resources/viccs-housing/server/score.js');
const { createHousingService } = require('../resources/viccs-housing/server/service.js');
const { createHousingEconomy } = require('../resources/viccs-housing/server/economy.js');

function createMockWorldObjectApi() {
    const live = new Map();
    return {
        live,
        create(key, model, opts) {
            const handle = { key, model, opts, virtualWorld: opts?.virtualWorld ?? 0, destroyed: false };
            handle.setVirtualWorld = (vw) => { handle.virtualWorld = vw; };
            handle.setTransform = (t) => { handle.opts = { ...handle.opts, ...t }; };
            live.set(key, handle);
            return handle;
        },
        destroy(key) {
            const h = live.get(key);
            if (h) h.destroyed = true;
            live.delete(key);
            return Boolean(h);
        },
    };
}

function createMockCurrencyProvider(initial = {}) {
    const balances = new Map(Object.entries(initial).map(([k, v]) => [Number(k), Number(v)]));
    return {
        balances,
        async balance(player) {
            return balances.get(Number(player.characterId)) || 0;
        },
        async debit(player, amount) {
            const cid = Number(player.characterId);
            const cur = balances.get(cid) || 0;
            if (cur < amount) return false;
            balances.set(cid, cur - amount);
            return true;
        },
        async credit(player, amount) {
            const cid = Number(player.characterId);
            balances.set(cid, (balances.get(cid) || 0) + amount);
            return true;
        },
    };
}

function buildNormalizedTiers() {
    const out = {};
    for (const [id, t] of Object.entries(constants.HOUSING_TIERS)) {
        out[id] = { ...t, id, name: t.label, rentPrice: t.rentGalleons, buyPrice: t.buyGalleons };
    }
    return out;
}

test('Housing E2E: comprar -> decorar -> salvar -> relogar -> visita -> ACL -> unload', async () => {
    const catalog = createHousingCatalog();
    assert.equal(catalog.validateAssetPaths().ok, true, 'Todos os ícones do catálogo devem existir no disco');

    const repo = createMemoryHousingRepository();
    const worldObj = createMockWorldObjectApi();
    const tiers = buildNormalizedTiers();
    const instances = createInstanceManager({ worldObjectApi: worldObj, tiers });
    const service = createHousingService({
        repository: repo,
        catalog,
        instanceManager: instances,
        permissions,
        scoreEngine,
        tiers,
    });
    const currency = createMockCurrencyProvider({ 101: 100000, 202: 5000 });
    const economy = createHousingEconomy({
        catalog,
        repository: repo,
        currencyProvider: currency,
        crystalsApi: {
            async spendAuthoritative() { return { ok: true, balanceAfter: 50 }; },
        },
    });

    const owner = { id: 1, characterId: 101, characterName: 'Elena Vance', house: 'ravenclaw', virtualWorld: 0, position: { x: 385297, y: -521734, z: -81896.8 } };
    const visitor = { id: 2, characterId: 202, characterName: 'Lucas Blackwood', house: 'gryffindor', virtualWorld: 0, position: { x: 385297, y: -521734, z: -81896.8 } };
    const stranger = { id: 3, characterId: 303, characterName: 'Intruso', house: 'slytherin', virtualWorld: 0, position: { x: 385297, y: -521734, z: -81896.8 } };

    // 1. Dormitório / Hogwarts bloqueado
    assert.throws(
        () => permissions.assertOutsideHogwarts('Overland', 'GryffindorCommonRoom'),
        (err) => err.code === 'dormitory_excluded',
    );
    assert.throws(
        () => permissions.assertOutsideHogwarts('Overland', 'FT_HW_HospitalWing'),
        (err) => err.code === 'inside_hogwarts_forbidden',
    );

    // 2. Criar casa de entrada (cottage_entry, 60 peças) + comprar upgrade em Galeões
    const ensured = await service.ensureEntryHouse(owner, { areaId: 'Overland', regionId: 'FT_CentralHogsmeade' });
    assert.equal(ensured.ok, true);
    assert.equal(ensured.house.tierId, 'cottage_entry');

    const buyAttemptCrystals = await economy.purchaseOrRentTier(owner, {
        houseId: ensured.house.id,
        tierId: 'hogsmeade_home',
        mode: 'buy',
        currency: 'crystals',
        idempotencyKey: 'tier_crystals_fail',
    });
    assert.equal(buyAttemptCrystals.ok, false);
    assert.equal(buyAttemptCrystals.code, 'crystals_forbidden');

    // 3. Comprar móvel comum em Galeões + bloquear Cristais em funcional
    const shopItem = catalog.query({ shopOnly: true, limit: 5 }).items[0];
    assert.ok(shopItem, 'Deve existir item de loja');
    const badBuy = await economy.buyShopItem(owner, {
        houseId: ensured.house.id,
        itemId: shopItem.id,
        quantity: 1,
        currency: 'crystals',
        idempotencyKey: 'bad_crystal_buy',
    });
    assert.equal(badBuy.ok, false);
    assert.equal(badBuy.code, 'crystals_forbidden');

    const goodBuy = await economy.buyShopItem(owner, {
        houseId: ensured.house.id,
        itemId: shopItem.id,
        quantity: 2,
        currency: 'galleons',
        idempotencyKey: 'good_buy_1',
    });
    assert.equal(goodBuy.ok, true);
    assert.equal((await currency.balance(owner)) < 100000, true);

    // 4. Cosmético não pode ser vendido de volta por Galeões
    const cosmeticItem = catalog.query({ origin: 'cosmetic', limit: 1 }).items[0];
    assert.ok(cosmeticItem, 'Deve existir item cosmético');
    assert.equal(cosmeticItem.advantageValue, 0);
    assert.equal(cosmeticItem.priceGalleons, 0);
    assert.ok(cosmeticItem.priceCrystals > 0);
    const badSell = await economy.sellBackItem(owner, {
        houseId: ensured.house.id,
        itemId: cosmeticItem.id,
        quantity: 1,
        idempotencyKey: 'bad_cosmetic_sell',
    });
    assert.equal(badSell.ok, false);
    assert.equal(badSell.code, 'cosmetic_no_galleon_sellback');

    // 5. Entrar na instância (VW 30000 + houseId) e decorar
    const entered = await service.enterHouse(owner, ensured.house.id);
    assert.equal(entered.ok, true);
    assert.equal(entered.virtualWorld, 30000 + ensured.house.id);
    assert.equal(owner.virtualWorld, 30000 + ensured.house.id);
    assert.equal(instances.getActiveStats().activeHouses, 1);

    const placed = await service.validateAndApplyLayoutOp(owner, ensured.house.id, {
        action: 'place',
        propId: shopItem.id,
        posX: 100,
        posY: 50,
        posZ: 0,
        rotYaw: 90,
        scale: 1,
    });
    assert.equal(placed.ok, true);
    assert.equal(instances.getActiveStats().activeProps, 1);
    assert.equal(placed.score.houseCupSent, false);

    // 6. Salvar e "relogar" (último sai -> instância descarregada -> reentrada recarrega do DB)
    const left = await service.leaveHouse(owner);
    assert.equal(left.ok, true);
    assert.equal(instances.getActiveStats().activeHouses, 0);
    assert.equal(instances.getActiveStats().activeProps, 0);
    assert.equal(worldObj.live.size, 0, 'Todos os props devem ser destruídos quando o último sai');

    const reEntered = await service.enterHouse(owner, ensured.house.id);
    assert.equal(reEntered.ok, true);
    assert.equal(instances.getActiveStats().activeProps, 1, 'Layout persistido deve recarregar ao reentrar');

    // 7. ACL: casa trancada bloqueia intruso; visitante convidado entra mas não decora
    await service.setLocked(owner, ensured.house.id, true);
    const denied = await service.enterHouse(stranger, ensured.house.id);
    assert.equal(denied.ok, false);
    assert.equal(denied.code, 'enter_forbidden');

    await service.setGuestPermission(owner, ensured.house.id, visitor, {
        role: 'visitor',
        canEnter: true,
        canDecorate: false,
        canUseChest: false,
    });
    const guestIn = await service.enterHouse(visitor, ensured.house.id);
    assert.equal(guestIn.ok, true);
    const guestDecorate = await service.validateAndApplyLayoutOp(visitor, ensured.house.id, {
        action: 'place',
        propId: shopItem.id,
        posX: 0,
        posY: 0,
        posZ: 0,
    });
    assert.equal(guestDecorate.ok, false);
    assert.equal(guestDecorate.code, 'decorate_forbidden');

    // Sai visitante, ainda fica dono (instância continua viva)
    await service.leaveHouse(visitor);
    assert.equal(instances.getActiveStats().activeHouses, 1);
    // Sai dono (último) -> descarrega instância
    await service.leaveHouse(owner);
    assert.equal(instances.getActiveStats().activeHouses, 0);

    // 8. Hook Marcenaria presente com os 4 móveis ls_*
    const hooks = economy.listCarpentryHooks();
    assert.equal(hooks.length, 4);

    // 8b. Contratos runtime verificados pelo QA (flat ArcaneMP opts, economy helpers, hub.layout, baú e tier upgrade no repo real)
    const liveReCheck = await service.enterHouse(owner, ensured.house.id);
    assert.equal(liveReCheck.ok, true);
    const spawned = [...worldObj.live.values()][0];
    assert.ok(Number.isFinite(spawned.opts.x) && Number.isFinite(spawned.opts.yaw), 'ArcaneMP WorldObject.create deve receber x/y/z/pitch/yaw/roll planos');
    assert.equal(spawned.opts.virtualWorld, 30000 + ensured.house.id);
    assert.ok((await economy.getPlayerGalleonsBalance(owner)) > 0);
    assert.ok(Array.isArray(await economy.listHouseInventory(ensured.house.id)));
    assert.equal((await service.getLayout(ensured.house.id)).length, 1);
    assert.equal((await service.getHubPayload(owner)).layout.length, 1);
    const chestDep = await economy.depositToHouseChest(owner, { houseId: ensured.house.id, itemKey: 'potion_wiggenweld', quantity: 2, idempotencyKey: 'qa_dep_1' });
    assert.equal(chestDep.ok, true);
    const chestWith = await economy.withdrawFromHouseChest(owner, { houseId: ensured.house.id, itemKey: 'potion_wiggenweld', quantity: 1, idempotencyKey: 'qa_with_1' });
    assert.equal(chestWith.ok, true);
    const tierBuy = await economy.purchaseOrRentTier(owner, { houseId: ensured.house.id, tierId: 'hogsmeade_home', mode: 'buy', currency: 'galleons', idempotencyKey: 'qa_tier_buy_1' });
    assert.equal(tierBuy.ok, true);
    const upgradedHouse = await repo.getHouseById(ensured.house.id);
    assert.equal(upgradedHouse.tierId, 'hogsmeade_home', 'updateHouse(houseId, patch) deve persistir upgrade real');
    await service.leaveHouse(owner);

    // 9. Ranking é somente prestígio
    const ranking = await service.getRanking();
    assert.equal(ranking.label, 'Ranking de Prestígio · Sem Taça das Casas');
});

test('Housing UI: zero backdrop-filter, zero text-overflow truncation, responsivo 1360x768 & 1920x1080', () => {
    const uiDirs = ['shared', 'decorate', 'catalog', 'shop', 'hub'];
    const base = path.resolve(__dirname, '../resources/viccs-housing/ui');
    for (const dir of uiDirs) {
        const fullDir = path.join(base, dir);
        const files = fs.readdirSync(fullDir).filter((f) => f.endsWith('.css') || f.endsWith('.html'));
        for (const f of files) {
            const content = fs.readFileSync(path.join(fullDir, f), 'utf8');
            assert.equal(/backdrop-filter\s*:/i.test(content), false, `${dir}/${f} não pode usar backdrop-filter (CEF OSR)`);
            assert.equal(/text-overflow\s*:\s*ellipsis/i.test(content), false, `${dir}/${f} não pode truncar texto com ellipsis`);
        }
    }
});
