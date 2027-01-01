'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const economyDefaultConfig = require('../resources/viccs-economy/config/default.json');
const economyManifest = require('../resources/viccs-economy/config/balance.manifest.json');
const { validateManifest } = require('../resources/viccs-core/server/balanceManifest');
const {
    createMemoryGringottesRepository,
    createMysqlGringottesRepository,
} = require('../resources/viccs-economy/server/gringottes-db');
const {
    EXPANSION_SKU,
    computeCapacity,
    createGringottesVaultService,
} = require('../resources/viccs-economy/server/gringottes-vault');
const {
    assertNoGalleonConversion,
    assertNoProgressionPurchase,
} = require('../resources/viccs-economy/server/crystals');

const RAGNOK_POS = { x: 7465.54, y: 11738.5, z: 186.48 };
const RAGNOK_AREA = 'Sil_LondonDungeon_DungeonMap';

function makeHarness(opts = {}) {
    const repo = opts.repo || createMemoryGringottesRepository();
    let cfg = JSON.parse(JSON.stringify(opts.config || economyDefaultConfig));
    const levels = new Map(opts.levels || []);
    const bags = new Map(); // charId -> Map(key -> item)
    const safePinsMap = new Map(); // charId -> string[]
    const emitted = [];
    const notifications = [];
    let refreshCount = 0;

    function getBag(charId) {
        let bag = bags.get(charId);
        if (!bag) {
            bag = new Map();
            bags.set(charId, bag);
        }
        return bag;
    }

    function addBagItem(charId, item) {
        const key = item.key || (item.source === 'native' ? `n:${item.itemId}:${item.variation || ''}` : `c:${item.itemId || item.name}:${item.variation || ''}`);
        const entry = {
            key,
            source: item.source || 'custom',
            itemId: item.itemId || item.name || key,
            name: item.name || item.itemId || key,
            variation: item.variation || '',
            quantity: item.quantity ?? item.amount ?? 1,
            category: item.category || '',
            holder: item.holder || '',
            equipped: Boolean(item.equipped),
            isPinned: Boolean(item.isPinned),
            quest: Boolean(item.quest),
            isQuest: Boolean(item.isQuest),
            soulbound: Boolean(item.soulbound || item.metadata?.soulbound),
            ownerCharacterId: Number(item.ownerCharacterId ?? item.metadata?.ownerCharacterId ?? 0) || null,
            metadata: item.metadata ? { ...item.metadata } : {},
        };
        getBag(charId).set(key, entry);
        return entry;
    }

    function giveVaultKey(charId, ownerCharacterId = charId) {
        return addBagItem(charId, {
            key: `c:gringottes_vault_key:owner:${ownerCharacterId}`,
            source: 'custom',
            itemId: 'gringottes_vault_key',
            name: 'gringottes_vault_key',
            category: 'Missão & Cartas',
            quantity: 1,
            soulbound: true,
            ownerCharacterId,
            metadata: {
                soulbound: true,
                nonDroppable: true,
                nonDeletable: true,
                nonTradable: true,
                nonSellable: true,
                vaultKey: true,
                ownerCharacterId,
            },
        });
    }

    const core = {
        characters: {
            active: (player) => player?._char || null,
        },
    };

    const viccsCore = {
        xp: {
            get: async (charId) => ({ level: levels.get(Number(charId)) || 1 }),
        },
    };

    const crystalSpends = [];
    let crystalBalance = opts.crystalBalance ?? 0;
    const seenCrystalKeys = new Map();

    const crystals = {
        resolvePlayerDiscordId: (player) => player?.discordId || null,
        async spendForPlayer(player, params) {
            crystalSpends.push({ playerId: player?.id, ...params });
            if (seenCrystalKeys.has(params.idempotencyKey)) {
                return { ok: true, idempotent: true, balance: crystalBalance, spent: 0 };
            }
            if (crystalBalance < params.amount) {
                return { ok: false, code: 'insufficient_crystals', balance: crystalBalance, required: params.amount };
            }
            crystalBalance -= params.amount;
            seenCrystalKeys.set(params.idempotencyKey, params.amount);
            return { ok: true, idempotent: false, balance: crystalBalance, spent: params.amount };
        },
    };

    const inventoryBridge = opts.inventoryBridge || {
        // Contrato real de viccs-ui/server/inventory-grid-service.js: retorna array direto
        listItemsForVault: async (player, activeChar) => {
            const cid = activeChar?.id || player?._char?.id;
            const pins = new Set(safePinsMap.get(cid) || []);
            return [...getBag(cid).values()].map((i) => ({
                ...i,
                isPinned: Boolean(i.isPinned || pins.has(i.key)),
                metadata: { ...i.metadata },
            }));
        },
        // Contrato real: 3 argumentos (player, itemOrKey, quantity)
        removeItemForVault: async (player, itemOrKey, quantity) => {
            assert.equal(typeof quantity, 'number', 'removeItemForVault exige 3º argumento quantity');
            assert.ok(Number.isInteger(quantity) && quantity > 0, 'removeItemForVault quantity deve ser inteiro positivo');
            if (opts.onRemove) {
                const custom = await opts.onRemove(player, itemOrKey, quantity);
                if (custom !== undefined) return custom;
            }
            const cid = itemOrKey?.activeChar?.id || player?._char?.id;
            const bag = getBag(cid);
            const key = typeof itemOrKey === 'string' ? itemOrKey : (itemOrKey?.key || itemOrKey?.requestedKey);
            const it = bag.get(key) || bag.get(itemOrKey?.requestedKey);
            if (!it || it.quantity < quantity) {
                return { ok: false, code: 'insufficient_item', message: 'Quantidade insuficiente na mochila.' };
            }
            it.quantity -= quantity;
            if (it.quantity <= 0) bag.delete(it.key);
            return { ok: true, removed: quantity, item: { ...it, quantity } };
        },
        // Contrato real: 3 argumentos (player, itemEntry, quantity)
        giveItemForVault: async (player, itemEntry, quantity) => {
            assert.equal(typeof quantity, 'number', 'giveItemForVault exige 3º argumento quantity');
            assert.ok(Number.isInteger(quantity) && quantity > 0, 'giveItemForVault quantity deve ser inteiro positivo');
            if (opts.onGive) {
                const custom = await opts.onGive(player, itemEntry, quantity);
                if (custom !== undefined) return custom;
            }
            const cid = itemEntry?.activeChar?.id || player?._char?.id;
            const bag = getBag(cid);
            const existing = bag.get(itemEntry.key);
            if (existing) {
                existing.quantity += quantity;
            } else {
                addBagItem(cid, {
                    key: itemEntry.key,
                    source: itemEntry.source,
                    itemId: itemEntry.itemId || itemEntry.name,
                    name: itemEntry.name || itemEntry.itemId,
                    variation: itemEntry.variation,
                    quantity,
                    metadata: itemEntry.metadata,
                });
            }
            return { ok: true, added: quantity };
        },
        emitVaultRefresh: async () => {
            refreshCount += 1;
        },
    };

    const vault = createGringottesVaultService({
        repo,
        getConfig: () => cfg,
        core,
        viccsCore,
        crystals,
        inventoryBridge,
        notify: (player, payload) => notifications.push({ playerId: player?.id, ...payload }),
        events: { emit: (ev, payload) => emitted.push({ ev, payload }) },
    });

    function makePlayer({ id = 1, charId = 101, name = 'Harry', discordId = '1466833236213891085', position = RAGNOK_POS, areaId = RAGNOK_AREA } = {}) {
        return {
            id,
            connected: true,
            discordId,
            position: { ...position },
            areaId,
            _char: { id: charId, name, level: levels.get(charId) || 1 },
            emit: (ev, raw) => emitted.push({ to: id, ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        };
    }

    return {
        repo,
        vault,
        levels,
        bags,
        safePinsMap,
        emitted,
        notifications,
        crystalSpends,
        getCrystalBalance: () => crystalBalance,
        setCrystalBalance: (v) => { crystalBalance = v; },
        getRefreshCount: () => refreshCount,
        setConfig: (next) => { cfg = JSON.parse(JSON.stringify(next)); },
        getConfig: () => cfg,
        addBagItem,
        giveVaultKey,
        makePlayer,
    };
}

test('default.json e balance.manifest.json: manifesto válido, expansão desativada (0), ESC somente leitura e SKU não-P2W', () => {
    assert.doesNotThrow(() => validateManifest(economyManifest));
    assert.equal(economyManifest.hotReload, true);
    assert.equal(economyManifest.restartRequired, false);

    assert.equal(economyDefaultConfig.gringottes.enabled, true);
    assert.equal(economyDefaultConfig.gringottes.baseCapacity, 300);
    assert.deepEqual(economyDefaultConfig.gringottes.levelSteps, [20, 40, 60]);
    assert.equal(economyDefaultConfig.gringottes.stepBonus, 100);
    assert.equal(economyDefaultConfig.gringottes.expansion.priceCrystals, 0);
    assert.equal(economyDefaultConfig.gringottes.expansion.maxPurchases, 0);
    assert.equal(economyDefaultConfig.gringottes.access.escReadOnly, true);
    assert.equal(economyDefaultConfig.gringottes.access.npcId, 'ragnok_gringottes');
    assert.equal(economyDefaultConfig.gringottes.access.npcName, 'Ragnok');

    // SKU de expansão não viola guardrails anti-Galeão nem anti-P2W
    assert.equal(EXPANSION_SKU, 'gringottes_vault_expansion');
    assert.doesNotThrow(() => assertNoGalleonConversion(EXPANSION_SKU, 'Expansão de Cofre de Gringotts'));
    assert.doesNotThrow(() => assertNoProgressionPurchase({ itemSku: EXPANSION_SKU, reason: 'Expansão de Cofre de Gringotts' }));

    const manifestPaths = new Set(economyManifest.fields.map((f) => f.path));
    for (const reqPath of [
        'gringottes.enabled',
        'gringottes.baseCapacity',
        'gringottes.levelStep1',
        'gringottes.levelStep2',
        'gringottes.levelStep3',
        'gringottes.stepBonus',
        'gringottes.expansion.size',
        'gringottes.expansion.priceCrystals',
        'gringottes.expansion.maxPurchases',
        'gringottes.access.escReadOnly',
        'gringottes.access.maxNpcDistanceCm',
    ]) {
        assert.ok(manifestPaths.has(reqPath), `Falta campo no manifesto: ${reqPath}`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../resources/viccs-economy/package.json'), 'utf8'));
    assert.ok(pkg.mafiahub.exports.includes('gringottes'));
});

test('Invariante 1: anti-dupe com desconexão e retry (idempotencyKey + reconciliação de pending)', async () => {
    const h = makeHarness();
    const player = h.makePlayer({ charId: 10 });
    await h.vault.openAccount(player, { npcId: 'ragnok_gringottes' });
    h.giveVaultKey(10);
    h.addBagItem(10, { source: 'native', itemId: 'wiggenweld_potion', quantity: 5 });

    // Depósito 1 com retry da mesma idempotencyKey
    const d1 = await h.vault.deposit(player, { key: 'n:wiggenweld_potion:', quantity: 3, idempotencyKey: 'dep-retry-1' });
    const d2 = await h.vault.deposit(player, { key: 'n:wiggenweld_potion:', quantity: 3, idempotencyKey: 'dep-retry-1' });
    assert.equal(d1.ok, true);
    assert.equal(d2.ok, true);
    assert.equal(d2.idempotent, true);
    assert.equal((await h.repo.getItem(10, 'n:wiggenweld_potion:')).quantity, 3);
    assert.equal(h.bags.get(10).get('n:wiggenweld_potion:').quantity, 2);
    assert.equal(h.getRefreshCount(), 1);

    // Simula queda após remover da mochila (step = removed_from_bag)
    await h.repo.createOpIntent({
        idempotencyKey: 'dep-crash-bag',
        characterId: 10,
        opType: 'deposit',
        status: 'pending',
        payload: {
            itemKey: 'n:edurus_potion:',
            source: 'native',
            itemId: 'edurus_potion',
            variation: '',
            quantity: 2,
            metadata: {},
            step: 'removed_from_bag',
        },
    });
    // Reconciliação conclui entrada no cofre sem perda e retry não duplica
    await h.vault.reconcilePendingOps(10, player);
    assert.equal((await h.repo.getItem(10, 'n:edurus_potion:')).quantity, 2);
    const dCrashRetry = await h.vault.deposit(player, { key: 'n:edurus_potion:', quantity: 2, idempotencyKey: 'dep-crash-bag' });
    assert.equal(dCrashRetry.ok, true);
    assert.equal(dCrashRetry.idempotent, true);
    assert.equal((await h.repo.getItem(10, 'n:edurus_potion:')).quantity, 2);

    // Saque 1 com retry da mesma idempotencyKey
    const w1 = await h.vault.withdraw(player, { itemKey: 'n:wiggenweld_potion:', quantity: 1, idempotencyKey: 'wdr-retry-1' });
    const w2 = await h.vault.withdraw(player, { itemKey: 'n:wiggenweld_potion:', quantity: 1, idempotencyKey: 'wdr-retry-1' });
    assert.equal(w1.ok, true);
    assert.equal(w2.ok, true);
    assert.equal(w2.idempotent, true);
    assert.equal((await h.repo.getItem(10, 'n:wiggenweld_potion:')).quantity, 2);
    assert.equal(h.bags.get(10).get('n:wiggenweld_potion:').quantity, 3);

    // Simula queda após debitar do cofre (step = debited_from_vault): reconciliação devolve ao cofre
    await h.repo.debitItemQuantity(10, 'n:wiggenweld_potion:', 1);
    assert.equal((await h.repo.getItem(10, 'n:wiggenweld_potion:')).quantity, 1);
    await h.repo.createOpIntent({
        idempotencyKey: 'wdr-crash-vault',
        characterId: 10,
        opType: 'withdraw',
        status: 'pending',
        payload: {
            itemKey: 'n:wiggenweld_potion:',
            source: 'native',
            itemId: 'wiggenweld_potion',
            variation: '',
            quantity: 1,
            metadata: {},
            step: 'debited_from_vault',
        },
    });
    await h.vault.reconcilePendingOps(10, player);
    assert.equal((await h.repo.getItem(10, 'n:wiggenweld_potion:')).quantity, 2);
    assert.equal((await h.repo.getOp('wdr-crash-vault')).status, 'rolled_back');

    // Mochila cheia no saque -> rollback automático devolve ao cofre
    const fullHarness = makeHarness({
        onGive: async () => ({ ok: false, code: 'bag_full', message: 'mochila cheia.' }),
    });
    const pFull = fullHarness.makePlayer({ charId: 11 });
    await fullHarness.vault.openAccount(pFull);
    fullHarness.giveVaultKey(11);
    await fullHarness.repo.upsertItemAdd({
        characterId: 11,
        itemKey: 'c:cauldron_cake:',
        source: 'custom',
        itemId: 'cauldron_cake',
        quantity: 4,
    });
    const wFail = await fullHarness.vault.withdraw(pFull, { itemKey: 'c:cauldron_cake:', quantity: 2, idempotencyKey: 'wdr-full-1' });
    assert.equal(wFail.ok, false);
    assert.match(wFail.message, /mochila cheia/i);
    assert.equal((await fullHarness.repo.getItem(11, 'c:cauldron_cake:')).quantity, 4);
});

test('Invariante 2: capacidade nunca negativa e recusa PT-BR ao tentar depositar além de 300', async () => {
    const negCap = computeCapacity(-5, -3, { baseCapacity: -100, stepBonus: -50, expansion: { size: -10 } });
    assert.equal(negCap.total, 0);

    const h = makeHarness();
    const player = h.makePlayer({ charId: 20 });
    await h.vault.openAccount(player);
    h.giveVaultKey(20);

    // Preenche exatamente 300 pilhas distintas
    for (let i = 0; i < 300; i += 1) {
        await h.repo.upsertItemAdd({
            characterId: 20,
            itemKey: `c:item_${i}:`,
            source: 'custom',
            itemId: `item_${i}`,
            quantity: 1,
        });
    }
    assert.equal(await h.repo.countItems(20), 300);

    // Nova pilha (301ª) recusada em PT-BR sem sumir da mochila
    h.addBagItem(20, { source: 'custom', itemId: 'item_301', quantity: 2 });
    const over = await h.vault.deposit(player, { key: 'c:item_301:', quantity: 1 });
    assert.equal(over.ok, false);
    assert.equal(over.code, 'vault_full');
    assert.match(over.message, /Cofre cheio \(300 \/ 300 espaços\)\./);
    assert.equal(h.bags.get(20).get('c:item_301:').quantity, 2);

    // Empilhar em uma pilha já existente (item_0) NÃO ocupa novo espaço -> permitido!
    h.addBagItem(20, { source: 'custom', itemId: 'item_0', quantity: 3 });
    const stackOk = await h.vault.deposit(player, { key: 'c:item_0:', quantity: 2 });
    assert.equal(stackOk.ok, true);
    assert.equal((await h.repo.getItem(20, 'c:item_0:')).quantity, 3);
    assert.equal(await h.repo.countItems(20), 300);
});

test('Invariante 3: uma conta por personagem e zero vazamento entre 2 personagens do mesmo jogador', async () => {
    const h = makeHarness();
    const pCharA = h.makePlayer({ id: 1, charId: 1001, name: 'CharA' });
    const pCharB = h.makePlayer({ id: 1, charId: 1002, name: 'CharB' });

    const open1 = await h.vault.openAccount(pCharA);
    h.giveVaultKey(1001);
    assert.equal(open1.ok, true);
    assert.equal(open1.created, true);

    h.addBagItem(1001, { source: 'custom', itemId: 'butterbeer', quantity: 4 });
    await h.vault.deposit(pCharA, { key: 'c:butterbeer:', quantity: 2, idempotencyKey: 'shared-key-test' });

    // Reabrir conversa com Ragnok nunca cria 2ª conta nem apaga itens
    const open2 = await h.vault.openAccount(pCharA);
    assert.equal(open2.ok, true);
    assert.equal(open2.created, false);
    assert.equal(open2.alreadyOpen, true);
    assert.equal(open2.state.used, 1);
    assert.equal(h.repo._dump().accounts.length, 1);

    // Segundo personagem do mesmo jogador começa sem conta e sem ver itens do primeiro
    const stateB = await h.vault.getState(pCharB);
    assert.equal(stateB.state.opened, false);
    assert.equal(stateB.state.used, 0);
    assert.deepEqual(stateB.state.items, []);

    // Tentativa de usar idempotencyKey do CharA pelo CharB é recusada
    await h.vault.openAccount(pCharB);
    h.giveVaultKey(1002);
    h.addBagItem(1002, { source: 'custom', itemId: 'butterbeer', quantity: 1 });
    const crossKey = await h.vault.deposit(pCharB, { key: 'c:butterbeer:', quantity: 1, idempotencyKey: 'shared-key-test' });
    assert.equal(crossKey.ok, false);
    assert.equal(crossKey.code, 'forbidden_idempotency_key');
    assert.equal(await h.repo.countItems(1002), 0);
    assert.equal(await h.repo.countItems(1001), 1);
});

test('Invariante 4: itens bloqueados (quest, safe pin, galeões, vassoura equipada) recusados em PT-BR sem sumir da mochila', async () => {
    const h = makeHarness();
    const player = h.makePlayer({ charId: 30 });
    await h.vault.openAccount(player);
    h.giveVaultKey(30);

    h.addBagItem(30, { source: 'custom', itemId: 'hogwarts_letter', category: 'quest', quantity: 1 });
    h.addBagItem(30, { source: 'custom', itemId: 'ministry_seal', isQuest: true, quantity: 1 });
    h.addBagItem(30, { source: 'custom', itemId: 'diary_clue', category: 'Missão', quantity: 1 });
    h.addBagItem(30, { source: 'custom', itemId: 'family_ring', quantity: 1 });
    h.safePinsMap.set(30, ['c:family_ring:']);
    h.addBagItem(30, { source: 'native', itemId: 'galleons', quantity: 50 });
    h.addBagItem(30, { source: 'native', itemId: 'broommoontrimmer', holder: 'ActiveBroom', equipped: true, quantity: 1 });
    h.addBagItem(30, { source: 'native', itemId: 'broomemberdash', holder: 'BroomStorage', equipped: false, quantity: 1 });

    const rQuest = await h.vault.deposit(player, { key: 'c:hogwarts_letter:', quantity: 1 });
    assert.equal(rQuest.ok, false);
    assert.equal(rQuest.code, 'blocked_quest_item');
    assert.match(rQuest.message, /missão/i);

    const rIsQuest = await h.vault.deposit(player, { key: 'c:ministry_seal:', quantity: 1 });
    assert.equal(rIsQuest.ok, false);
    assert.equal(rIsQuest.code, 'blocked_quest_item');

    const rQuestPt = await h.vault.deposit(player, { key: 'c:diary_clue:', quantity: 1 });
    assert.equal(rQuestPt.ok, false);
    assert.equal(rQuestPt.code, 'blocked_quest_item');

    const rSafe = await h.vault.deposit(player, { key: 'c:family_ring:', quantity: 1 });
    assert.equal(rSafe.ok, false);
    assert.equal(rSafe.code, 'blocked_safe_pinned');
    assert.match(rSafe.message, /Compartimento Seguro/i);

    const rGal = await h.vault.deposit(player, { key: 'n:galleons:', quantity: 10 });
    assert.equal(rGal.ok, false);
    assert.equal(rGal.code, 'blocked_currency');
    assert.match(rGal.message, /Galeões/i);

    const rBroomEq = await h.vault.deposit(player, { key: 'n:broommoontrimmer:', quantity: 1 });
    assert.equal(rBroomEq.ok, false);
    assert.equal(rBroomEq.code, 'blocked_equipped_broom');
    assert.match(rBroomEq.message, /Desequipe a vassoura/i);

    // Nada sumiu da mochila (7 itens de teste + 1 chave do cofre)
    assert.equal(h.bags.get(30).size, 8);
    assert.equal(await h.repo.countItems(30), 0);

    // Vassoura guardada (não equipada) é aceita
    const rBroomStored = await h.vault.deposit(player, { key: 'n:broomemberdash:', quantity: 1 });
    assert.equal(rBroomStored.ok, true);
    assert.equal(await h.repo.countItems(30), 1);
});

test('Invariante 5: exclusão do personagem apaga conta, itens e ops sem órfão; segundo personagem intacto', async () => {
    const h = makeHarness();
    const p1 = h.makePlayer({ charId: 501 });
    const p2 = h.makePlayer({ charId: 502 });
    await h.vault.openAccount(p1);
    await h.vault.openAccount(p2);
    h.giveVaultKey(501);
    h.giveVaultKey(502);
    h.addBagItem(501, { source: 'custom', itemId: 'chocolate_frog', quantity: 5 });
    h.addBagItem(502, { source: 'custom', itemId: 'pumpkin_juice', quantity: 3 });
    await h.vault.deposit(p1, { key: 'c:chocolate_frog:', quantity: 5, idempotencyKey: 'op-501' });
    await h.vault.deposit(p2, { key: 'c:pumpkin_juice:', quantity: 3, idempotencyKey: 'op-502' });

    const del = await h.vault.handleCharacterDeleted(501);
    assert.equal(del.ok, true);
    assert.equal(del.deletedAccounts, 1);
    assert.equal(del.deletedItems, 1);
    assert.equal(del.deletedOps, 1);

    // Sem órfão nem ressurreição ao consultar
    const dump = h.repo._dump();
    assert.ok(dump.accounts.every((a) => a.characterId !== 501));
    assert.ok(dump.items.every((i) => i.characterId !== 501));
    assert.ok(dump.ops.every((o) => o.characterId !== 501));
    assert.equal((await h.vault.getState(p1)).state.opened, false);

    // Segundo personagem 100% intacto
    assert.equal((await h.vault.getState(p2)).state.opened, true);
    assert.equal((await h.repo.getItem(502, 'c:pumpkin_juice:')).quantity, 3);
    assert.ok(await h.repo.getOp('op-502'));

    // Exclusão repetida é idempotente
    const delAgain = await h.vault.handleCharacterDeleted(501);
    assert.equal(delAgain.deletedAccounts, 0);
});

test('Invariante 6: expansão com Cristais (desativada por padrão, configurável, idempotente, teto e sem saldo)', async () => {
    const h = makeHarness({ crystalBalance: 200 });
    const player = h.makePlayer({ charId: 60 });
    await h.vault.openAccount(player);
    h.giveVaultKey(60);

    // Default (priceCrystals = 0, maxPurchases = 0): recusa PT-BR sem debitar
    const unconf = await h.vault.buyExpansion(player, { idempotencyKey: 'exp-0' });
    assert.equal(unconf.ok, false);
    assert.equal(unconf.code, 'expansion_not_configured');
    assert.equal(h.crystalSpends.length, 0);
    assert.equal(h.getCrystalBalance(), 200);

    // Configura preço 150, teto 2
    const cfg = h.getConfig();
    cfg.gringottes.expansion.priceCrystals = 150;
    cfg.gringottes.expansion.maxPurchases = 2;
    h.setConfig(cfg);

    // Compra 1: debita 150, soma +100 (300 -> 400)
    const buy1 = await h.vault.buyExpansion(player, { idempotencyKey: 'exp-1' });
    assert.equal(buy1.ok, true);
    assert.equal(buy1.state.total, 400);
    assert.equal(buy1.state.expansionsPurchased, 1);
    assert.equal(h.getCrystalBalance(), 50);

    // Retry idempotente NÃO debita 2x nem soma 2x
    const buy1Retry = await h.vault.buyExpansion(player, { idempotencyKey: 'exp-1' });
    assert.equal(buy1Retry.ok, true);
    assert.equal(buy1Retry.idempotent, true);
    assert.equal(buy1Retry.state.total, 400);
    assert.equal(h.getCrystalBalance(), 50);
    assert.equal(h.crystalSpends.length, 1);

    // Sem saldo (50 < 150): recusa PT-BR sem debitar
    const noBal = await h.vault.buyExpansion(player, { idempotencyKey: 'exp-2-fail' });
    assert.equal(noBal.ok, false);
    assert.match(noBal.message, /Saldo insuficiente/i);
    assert.equal(h.getCrystalBalance(), 50);
    assert.equal((await h.repo.getAccount(60)).expansionsPurchased, 1);

    // Adiciona saldo, compra 2ª (teto = 2) -> 500
    h.setCrystalBalance(500);
    const buy2 = await h.vault.buyExpansion(player, { idempotencyKey: 'exp-2-ok' });
    assert.equal(buy2.ok, true);
    assert.equal(buy2.state.total, 500);
    assert.equal(buy2.state.expansionsPurchased, 2);
    assert.equal(h.getCrystalBalance(), 350);

    // Acima do teto: recusa PT-BR sem debitar
    const overCap = await h.vault.buyExpansion(player, { idempotencyKey: 'exp-3' });
    assert.equal(overCap.ok, false);
    assert.equal(overCap.code, 'expansion_max_reached');
    assert.equal(h.getCrystalBalance(), 350);
});

test('Invariante 7: recálculo de capacidade por nível (20→400, 40→500, 60→600), hot-reload e distância NPC', async () => {
    const h = makeHarness();
    const player = h.makePlayer({ charId: 70 });
    h.levels.set(70, 1);
    await h.vault.openAccount(player);
    h.giveVaultKey(70);
    assert.equal((await h.vault.getState(player)).state.total, 300);

    h.levels.set(70, 20);
    const lvl20 = await h.vault.onPlayerLevelChanged(player, 70, 19, 20);
    assert.deepEqual(lvl20.crossedSteps, [20]);
    assert.equal((await h.vault.getState(player)).state.total, 400);

    h.levels.set(70, 40);
    await h.vault.onPlayerLevelChanged(player, 70, 39, 40);
    assert.equal((await h.vault.getState(player)).state.total, 500);

    h.levels.set(70, 60);
    await h.vault.onPlayerLevelChanged(player, 70, 59, 60);
    assert.equal((await h.vault.getState(player)).state.total, 600);
    assert.ok(h.notifications.length >= 3);

    // Hot-reload altera baseCapacity e stepBonus -> recalcula imediatamente
    const nextCfg = h.getConfig();
    nextCfg.gringottes.baseCapacity = 350;
    nextCfg.gringottes.stepBonus = 50;
    h.setConfig(nextCfg);
    assert.equal((await h.vault.getState(player)).state.total, 500); // 350 + 3*50

    // Hot-reload altera levelStep1/2/3 individuais
    nextCfg.gringottes.levelStep1 = 10;
    nextCfg.gringottes.levelStep2 = 30;
    nextCfg.gringottes.levelStep3 = 80;
    h.setConfig(nextCfg);
    assert.equal((await h.vault.getState(player)).state.total, 450); // 350 + 2*50 (nível 60 liberou 10 e 30)

    // Distância do NPC e modo ESC somente leitura
    const farPlayer = h.makePlayer({ charId: 70, position: { x: 99999, y: 99999, z: 0 } });
    const farOpen = await h.vault.openAccount(farPlayer);
    assert.equal(farOpen.ok, false);
    assert.equal(farOpen.code, 'npc_too_far');
    h.addBagItem(70, { source: 'custom', itemId: 'cauldron_cake', quantity: 1 });
    const farDep = await h.vault.deposit(farPlayer, { key: 'c:cauldron_cake:', quantity: 1 });
    assert.equal(farDep.ok, false);
    assert.equal(farDep.code, 'npc_too_far');

    const escDep = await h.vault.deposit(player, { key: 'c:cauldron_cake:', quantity: 1, fromEsc: true });
    assert.equal(escDep.ok, false);
    assert.equal(escDep.code, 'esc_read_only');

    const wrongArea = h.makePlayer({ charId: 70, areaId: 'Hogwarts_Main' });
    const areaDep = await h.vault.deposit(wrongArea, { key: 'c:cauldron_cake:', quantity: 1 });
    assert.equal(areaDep.ok, false);
    assert.equal(areaDep.code, 'wrong_area');
});

test('MySQL repository: deleteCharacterVault usa transação e executa ordem items → ops → accounts', async () => {
    const queries = [];
    let usedTx = false;
    const fakeMysql = {
        async query(sql, params) {
            queries.push({ sql, params });
            if (/^DELETE/i.test(sql)) return { affectedRows: 1 };
            return [];
        },
        async transaction(fn) {
            usedTx = true;
            return fn({
                query: async (sql, params) => {
                    queries.push({ sql, params });
                    return { affectedRows: 2 };
                },
            });
        },
    };
    const repo = createMysqlGringottesRepository({ mysql: fakeMysql });
    assert.equal(await repo.init(), true);
    const del = await repo.deleteCharacterVault(99);
    assert.equal(usedTx, true);
    assert.equal(del.deletedItems, 2);
    assert.equal(del.deletedOps, 2);
    assert.equal(del.deletedAccounts, 2);

    const deleteSqls = queries.slice(-3).map((q) => q.sql);
    assert.match(deleteSqls[0], /viccs_gringottes_items/);
    assert.match(deleteSqls[1], /viccs_gringottes_ops/);
    assert.match(deleteSqls[2], /viccs_gringottes_accounts/);
});

test('Contrato E2E 12w: buildStateForChar inclui backpackItems e main.js emite viccs:gringottes:open', async () => {
    const h = makeHarness();
    const player = h.makePlayer({ charId: 80 });
    await h.vault.openAccount(player);
    h.addBagItem(80, { source: 'native', itemId: 'wiggenweld_potion', quantity: 2 });

    const resInteractive = await h.vault.getState(player, { readOnly: false });
    assert.equal(resInteractive.ok, true);
    assert.equal(Array.isArray(resInteractive.state.backpackItems), true);
    assert.equal(resInteractive.state.backpackItems.length, 1);
    assert.equal(resInteractive.state.backpackItems[0].key, 'n:wiggenweld_potion:');

    const resReadOnly = await h.vault.getState(player, { readOnly: true });
    assert.equal(resReadOnly.ok, true);
    assert.deepEqual(resReadOnly.state.backpackItems, []);

    const economyMain = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-economy/server/main.js'), 'utf8');
    assert.match(economyMain, /if \(openOverlay\)\s*\{[\s\S]*?emitPlayerJson\(player,\s*'viccs:gringottes:open',\s*res\);/);
    assert.match(economyMain, /Events\.onClient\('viccs:gringottes:open',\s*\(player,\s*raw\)\s*=>\s*\{\s*void handleOpen\(player,\s*raw,\s*false,\s*true\);/);
    assert.match(economyMain, /Events\.onClient\('viccs:gringottes:interact',\s*\(player,\s*raw\)\s*=>\s*\{\s*void handleOpen\(player,\s*raw,\s*true,\s*true\);/);
    assert.match(economyMain, /Events\.onClient\('viccs:gringottes:getState',\s*\(player,\s*raw\)\s*=>\s*\{\s*void handleOpen\(player,\s*raw,\s*false,\s*false\);/);
});
