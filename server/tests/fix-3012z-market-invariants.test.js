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
} = require('../resources/viccs-economy/server/gringottes-db');
const {
    createGringottesVaultService,
} = require('../resources/viccs-economy/server/gringottes-vault');
const {
    createMemoryMarketRepository,
    createMysqlMarketRepository,
} = require('../resources/viccs-economy/server/market-db');
const {
    computeMarketFee,
    createMarketService,
} = require('../resources/viccs-economy/server/market-service');

const NPC_POS = { x: 7465.54, y: 11738.5, z: 186.48 };
const NPC_AREA = 'Sil_LondonDungeon_DungeonMap';

function hasUtf8Bom(filePath) {
    const buf = fs.readFileSync(filePath);
    return buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF;
}

function makeMarketHarness(opts = {}) {
    const repo = opts.repo || createMemoryMarketRepository();
    const cfg = JSON.parse(JSON.stringify(opts.config || economyDefaultConfig));
    const bags = new Map(); // charId -> Map(key -> item)
    const safePinsMap = new Map(); // charId -> string[]
    const balances = new Map(); // charId -> number
    const onlinePlayers = new Map(); // charId -> player
    const emitted = [];
    const notifications = [];
    const debits = [];
    const credits = [];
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
        const key = item.key || (item.source === 'native'
            ? `n:${item.itemId}:${item.variation || ''}`
            : `c:${item.itemId || item.name}:${item.variation || ''}`);
        const entry = {
            key,
            source: item.source || 'custom',
            itemId: item.itemId || item.name || key,
            name: item.name || item.itemId || key,
            label: item.label || '',
            category: item.category || '',
            icon: item.icon || '',
            variation: item.variation || '',
            quantity: item.quantity ?? item.amount ?? 1,
            holder: item.holder || '',
            equipped: Boolean(item.equipped),
            isPinned: Boolean(item.isPinned),
            quest: Boolean(item.quest),
            isQuest: Boolean(item.isQuest),
            soulbound: Boolean(item.soulbound || item.metadata?.soulbound),
            tradable: item.tradable !== undefined ? item.tradable : true,
            metadata: item.metadata ? { ...item.metadata } : {},
        };
        getBag(charId).set(key, entry);
        return entry;
    }

    const core = {
        characters: {
            active: (player) => player?._char || null,
        },
    };

    const banking = {
        balance: async (player) => balances.get(player?._char?.id) ?? 0,
        debit: async (player, amount, ctx) => {
            const cid = player?._char?.id;
            debits.push({ charId: cid, amount, ctx });
            if (typeof opts.onDebit === 'function') {
                const custom = await opts.onDebit(player, amount, ctx);
                if (custom !== undefined) return custom;
            }
            const cur = balances.get(cid) ?? 0;
            if (cur < amount) return false;
            balances.set(cid, cur - amount);
            return true;
        },
        credit: async (player, amount, ctx) => {
            const cid = player?._char?.id;
            credits.push({ charId: cid, amount, ctx });
            if (typeof opts.onCredit === 'function') {
                const custom = await opts.onCredit(player, amount, ctx);
                if (custom !== undefined) return custom;
            }
            const cur = balances.get(cid) ?? 0;
            balances.set(cid, cur + amount);
            return true;
        },
    };

    const inventoryBridge = {
        listItemsForVault: async (player, activeChar) => {
            const cid = activeChar?.id || player?._char?.id;
            const pins = new Set(safePinsMap.get(cid) || []);
            return [...getBag(cid).values()].map((i) => ({
                ...i,
                isPinned: Boolean(i.isPinned || pins.has(i.key)),
                metadata: { ...i.metadata },
            }));
        },
        removeItemForVault: async (player, itemOrKey, quantity) => {
            if (typeof opts.onRemove === 'function') {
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
            return { ok: true, removed: quantity };
        },
        giveItemForVault: async (player, itemEntry, quantity) => {
            if (typeof opts.onGive === 'function') {
                const custom = await opts.onGive(player, itemEntry, quantity);
                if (custom !== undefined) return custom;
            }
            const cid = itemEntry?.activeChar?.id || player?._char?.id;
            const bag = getBag(cid);
            const key = itemEntry.key || `c:${itemEntry.itemId || itemEntry.name}:${itemEntry.variation || ''}`;
            const existing = bag.get(key);
            if (existing) {
                existing.quantity += quantity;
            } else {
                addBagItem(cid, {
                    key,
                    source: itemEntry.source,
                    itemId: itemEntry.itemId || itemEntry.name,
                    name: itemEntry.name || itemEntry.itemId,
                    label: itemEntry.label,
                    category: itemEntry.category,
                    icon: itemEntry.icon,
                    variation: itemEntry.variation,
                    quantity,
                    metadata: itemEntry.metadata,
                });
            }
            return { ok: true, added: quantity };
        },
        emitVaultRefresh: async () => { refreshCount += 1; },
    };

    const market = createMarketService({
        repo,
        getConfig: () => cfg,
        getNpcPrice: (itemId) => cfg.items?.[itemId] || { buyPrice: null, sellPrice: null },
        core,
        banking,
        inventoryBridge,
        notify: (player, payload) => notifications.push({ playerId: player?.id, ...payload }),
        events: { emit: (ev, payload) => emitted.push({ ev, payload }) },
        getConnectedPlayers: () => [...onlinePlayers.values()],
    });

    function makePlayer({ id = 1, charId = 101, name = 'Harry', galleons = 500, position = NPC_POS, areaId = NPC_AREA, online = true } = {}) {
        const player = {
            id,
            connected: online,
            position: { ...position },
            areaId,
            _char: { id: charId, name, level: 1 },
            emit: (ev, raw) => emitted.push({ to: id, ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        };
        balances.set(charId, galleons);
        if (online) onlinePlayers.set(charId, player);
        return player;
    }

    return {
        repo,
        cfg,
        market,
        bags,
        safePinsMap,
        balances,
        onlinePlayers,
        emitted,
        notifications,
        debits,
        credits,
        getRefreshCount: () => refreshCount,
        addBagItem,
        makePlayer,
    };
}

test('Configuração, manifesto UTF-8 sem BOM e export market em package.json', () => {
    const defaultPath = path.resolve(__dirname, '../resources/viccs-economy/config/default.json');
    const manifestPath = path.resolve(__dirname, '../resources/viccs-economy/config/balance.manifest.json');
    const pkgPath = path.resolve(__dirname, '../resources/viccs-economy/package.json');

    assert.equal(hasUtf8Bom(defaultPath), false, 'default.json não pode ter BOM');
    assert.equal(hasUtf8Bom(manifestPath), false, 'balance.manifest.json não pode ter BOM');
    assert.doesNotThrow(() => validateManifest(economyManifest));

    assert.deepEqual(economyDefaultConfig.market, {
        enabled: true,
        feePercent: 5,
        minFeeGalleons: 0,
        maxActiveListingsPerChar: 20,
        listingDurationHours: 72,
        minUnitPrice: 1,
        maxUnitPrice: 100000,
        priceHistoryDays: 7,
        escReadOnly: true,
        maxNpcDistanceCm: 500,
    });

    const manifestPaths = new Set(economyManifest.fields.map((f) => f.path));
    for (const fieldPath of [
        'market.enabled',
        'market.feePercent',
        'market.minFeeGalleons',
        'market.maxActiveListingsPerChar',
        'market.listingDurationHours',
        'market.minUnitPrice',
        'market.maxUnitPrice',
        'market.priceHistoryDays',
        'market.escReadOnly',
        'market.maxNpcDistanceCm',
    ]) {
        assert.ok(manifestPaths.has(fieldPath), `Falta campo ${fieldPath} no balance.manifest.json`);
    }

    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    assert.ok(pkg.mafiahub.exports.includes('market'), 'package.json deve exportar market');
});

test('Parte 1 — Cofre de Gringottes enriquece ls_axe_t2 antigo sem label/categoria/ícone e salva snapshot em novos depósitos', async () => {
    const repo = createMemoryGringottesRepository();
    const bags = new Map();
    const bag = new Map();
    bags.set(10, bag);
    bag.set('c:gringottes_vault_key:owner:10', {
        key: 'c:gringottes_vault_key:owner:10',
        source: 'custom',
        itemId: 'gringottes_vault_key',
        name: 'gringottes_vault_key',
        quantity: 1,
        soulbound: true,
        ownerCharacterId: 10,
        metadata: { soulbound: true, vaultKey: true, ownerCharacterId: 10 },
    });
    bag.set('c:ls_axe_t2:id:inst-99', {
        key: 'c:ls_axe_t2:id:inst-99',
        source: 'custom',
        itemId: 'ls_axe_t2',
        name: 'ls_axe_t2',
        quantity: 1,
        metadata: { instanceId: 'inst-99' }, // sem label/category/icon
    });

    const vault = createGringottesVaultService({
        repo,
        getConfig: () => economyDefaultConfig,
        core: { characters: { active: (p) => p?._char || null } },
        inventoryBridge: {
            listItemsForVault: async () => [...bag.values()].map((i) => ({ ...i, metadata: { ...i.metadata } })),
            removeItemForVault: async (_p, itemOrKey, qty) => {
                const it = bag.get(itemOrKey.key);
                if (!it || it.quantity < qty) return { ok: false };
                it.quantity -= qty;
                if (it.quantity <= 0) bag.delete(it.key);
                return { ok: true, removed: qty };
            },
            giveItemForVault: async () => ({ ok: true }),
        },
    });

    const player = { id: 1, connected: true, position: NPC_POS, areaId: NPC_AREA, _char: { id: 10, name: 'Harry', level: 1 } };
    await vault.openAccount(player);

    // Simula item legado já salvo no MySQL sem label/category/icon
    await repo.upsertItemAdd({
        characterId: 10,
        itemKey: 'c:ls_axe_t2:id:legacy-1',
        source: 'custom',
        itemId: 'ls_axe_t2',
        quantity: 1,
        metadata: { instanceId: 'legacy-1' },
    });

    const stateBefore = await vault.getState(player, { readOnly: true });
    const legacy = stateBefore.state.items.find((i) => i.itemKey === 'c:ls_axe_t2:id:legacy-1');
    assert.ok(legacy);
    assert.equal(legacy.label, 'Machado de Ferro Temperado');
    assert.equal(legacy.category, 'Ferramentas');
    assert.equal(legacy.icon, 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_axe.png');
    assert.equal(legacy.metadata.instanceId, 'legacy-1');
    assert.equal(legacy.metadata.label, 'Machado de Ferro Temperado');
    assert.equal(legacy.metadata.category, 'Ferramentas');
    assert.equal(legacy.metadata.icon, 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_axe.png');

    // Novo depósito persiste snapshot de exibição dentro de metadata sem alterar instanceId nem itemKey
    const dep = await vault.deposit(player, { key: 'c:ls_axe_t2:id:inst-99', quantity: 1 });
    assert.equal(dep.ok, true);
    const saved = await repo.getItem(10, 'c:ls_axe_t2:id:inst-99');
    assert.ok(saved);
    assert.equal(saved.itemKey, 'c:ls_axe_t2:id:inst-99');
    assert.equal(saved.metadata.instanceId, 'inst-99');
    assert.equal(saved.metadata.label, 'Machado de Ferro Temperado');
    assert.equal(saved.metadata.category, 'Ferramentas');
    assert.equal(saved.metadata.icon, 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_axe.png');
});

test('Parte 2 — Escrow, itens proibidos, cristais bloqueados e anti-spoof de sessão NPC', async () => {
    const h = makeMarketHarness();
    const seller = h.makePlayer({ id: 1, charId: 201, name: 'Vendedor', galleons: 100 });

    h.addBagItem(201, { source: 'custom', itemId: 'ls_axe_t2', quantity: 1, metadata: { instanceId: 'axe-1' } });
    h.addBagItem(201, { source: 'custom', itemId: 'gringottes_vault_key', quantity: 1, soulbound: true, metadata: { soulbound: true } });
    h.addBagItem(201, { source: 'custom', itemId: 'hogwarts_letter', category: 'quest', quantity: 1 });
    h.addBagItem(201, { source: 'native', itemId: 'galleons', quantity: 50 });
    h.addBagItem(201, { source: 'custom', itemId: 'family_ring', quantity: 1 });
    h.safePinsMap.set(201, ['c:family_ring:']);
    h.addBagItem(201, { source: 'native', itemId: 'broommoontrimmer', holder: 'ActiveBroom', equipped: true, quantity: 1 });

    // Sem sessão NPC -> bloqueia anúncio
    const noSess = await h.market.createListing(seller, { key: 'c:ls_axe_t2:', quantity: 1, unitPrice: 50 });
    assert.equal(noSess.ok, false);
    assert.equal(noSess.code, 'npc_session_required');

    // Abre sessão presencial no NPC (server-side)
    const openRes = await h.market.openMarketForNpc(seller, { npcId: 'market_broker', fromNpc: true });
    assert.equal(openRes.ok, true);
    assert.equal(openRes.state.readOnly, false);
    assert.ok(openRes.state.backpackItems.length >= 1);

    // Cristais estritamente proibidos
    const cryRes = await h.market.createListing(seller, { key: 'c:ls_axe_t2:', quantity: 1, unitPrice: 50, currency: 'crystals' });
    assert.equal(cryRes.ok, false);
    assert.equal(cryRes.code, 'crystals_forbidden');

    // Bloqueios de item: soulbound, quest, galeons, pino, vassoura equipada
    assert.equal((await h.market.createListing(seller, { key: 'c:gringottes_vault_key:', quantity: 1, unitPrice: 10 })).code, 'blocked_soulbound');
    assert.equal((await h.market.createListing(seller, { key: 'c:hogwarts_letter:', quantity: 1, unitPrice: 10 })).code, 'blocked_quest_item');
    assert.equal((await h.market.createListing(seller, { key: 'n:galleons:', quantity: 10, unitPrice: 1 })).code, 'blocked_currency');
    assert.equal((await h.market.createListing(seller, { key: 'c:family_ring:', quantity: 1, unitPrice: 10 })).code, 'blocked_safe_pinned');
    assert.equal((await h.market.createListing(seller, { key: 'n:broommoontrimmer:', quantity: 1, unitPrice: 100 })).code, 'blocked_equipped_broom');

    // Anúncio válido: sai da mochila em escrow com snapshot de exibição
    const okList = await h.market.createListing(seller, { key: 'c:ls_axe_t2:', quantity: 1, unitPrice: 100, idempotencyKey: 'list-axe-1' });
    assert.equal(okList.ok, true);
    assert.equal(okList.listing.label, 'Machado de Ferro Temperado');
    assert.equal(okList.listing.category, 'Ferramentas');
    assert.equal(okList.listing.icon, 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/ls_gen_axe.png');
    assert.equal(h.bags.get(201).has('c:ls_axe_t2:'), false);

    // Retry idempotente não duplica
    const retryList = await h.market.createListing(seller, { key: 'c:ls_axe_t2:', quantity: 1, unitPrice: 100, idempotencyKey: 'list-axe-1' });
    assert.equal(retryList.ok, true);
    assert.equal(retryList.idempotent, true);
    assert.equal(h.repo._dump().listings.length, 1);

    // Jogador se afasta da âncora NPC -> sessão invalidada
    seller.position = { x: 99999, y: 99999, z: 0 };
    const tooFar = await h.market.cancelListing(seller, { listingId: okList.listing.id });
    assert.equal(tooFar.ok, false);
    assert.equal(tooFar.code, 'npc_too_far');
});

test('Parte 2 — Compra atômica, auto-compra bloqueada, taxa 5%, vendedor online/offline, retry idempotente e rollback de débito', async () => {
    const h = makeMarketHarness();
    const seller = h.makePlayer({ id: 1, charId: 301, name: 'Seller', galleons: 100 });
    const buyer = h.makePlayer({ id: 2, charId: 302, name: 'Buyer', galleons: 500 });

    await h.market.openMarketForNpc(seller, { fromNpc: true });
    await h.market.openMarketForNpc(buyer, { fromNpc: true });
    h.addBagItem(301, { source: 'custom', itemId: 'butterbeer', quantity: 10 });

    const list1 = await h.market.createListing(seller, { key: 'c:butterbeer:', quantity: 5, unitPrice: 20 }); // 100 G total
    assert.equal(list1.ok, true);

    // Auto-compra recusada
    const selfBuy = await h.market.buyListing(seller, { listingId: list1.listing.id });
    assert.equal(selfBuy.ok, false);
    assert.equal(selfBuy.code, 'self_purchase_forbidden');

    // Cristais recusados na compra
    const cryBuy = await h.market.buyListing(buyer, { listingId: list1.listing.id, currency: 'crystals' });
    assert.equal(cryBuy.ok, false);
    assert.equal(cryBuy.code, 'crystals_forbidden');

    // Verifica taxa 5% (sink)
    assert.deepEqual(computeMarketFee(100, h.cfg.market), { grossTotal: 100, feeGalleons: 5, netSeller: 95 });

    // Compra normal (vendedor ONLINE -> recebe líquido direto)
    const buy1 = await h.market.buyListing(buyer, { listingId: list1.listing.id, idempotencyKey: 'buy-1' });
    assert.equal(buy1.ok, true);
    assert.equal(buy1.grossTotal, 100);
    assert.equal(buy1.feeGalleons, 5);
    assert.equal(buy1.netSeller, 95);
    assert.equal(buy1.sellerPaidOnline, true);
    assert.equal(buy1.deliveryMode, 'backpack');
    assert.equal(h.balances.get(302), 400); // 500 - 100
    assert.equal(h.balances.get(301), 195); // 100 + 95 (5 G sink!)
    assert.equal(h.bags.get(302).get('c:butterbeer:').quantity, 5);

    // Retry idempotente NÃO cobra 2x nem duplica trade
    const buy1Retry = await h.market.buyListing(buyer, { listingId: list1.listing.id, idempotencyKey: 'buy-1' });
    assert.equal(buy1Retry.ok, true);
    assert.equal(buy1Retry.idempotent, true);
    assert.equal(h.balances.get(302), 400);
    assert.equal(h.debits.length, 1);
    assert.equal(h.repo._dump().trades.length, 1);

    // Vendedor OFFLINE + falha de débito primeiro (reabre anúncio) -> depois comprador rico compra
    const list2 = await h.market.createListing(seller, { key: 'c:butterbeer:', quantity: 5, unitPrice: 100 }); // 500 G total
    assert.equal(list2.ok, true);
    h.onlinePlayers.delete(301); // vendedor ficou offline

    const brokeBuyer = h.makePlayer({ id: 3, charId: 303, name: 'Broke', galleons: 10 });
    await h.market.openMarketForNpc(brokeBuyer, { fromNpc: true });
    const failBuy = await h.market.buyListing(brokeBuyer, { listingId: list2.listing.id });
    assert.equal(failBuy.ok, false);
    assert.equal(failBuy.code, 'insufficient_funds');
    assert.equal((await h.repo.getListing(list2.listing.id)).status, 'active'); // reaberto!

    const richBuyer = h.makePlayer({ id: 4, charId: 304, name: 'Rich', galleons: 1000 });
    await h.market.openMarketForNpc(richBuyer, { fromNpc: true });
    const okBuy2 = await h.market.buyListing(richBuyer, { listingId: list2.listing.id });
    assert.equal(okBuy2.ok, true);
    assert.equal(okBuy2.sellerPaidOnline, false);
    assert.ok(okBuy2.sellerDeliveryId);
    const sellerDeliv = await h.repo.getDelivery(okBuy2.sellerDeliveryId);
    assert.equal(sellerDeliv.kind, 'galleons');
    assert.equal(sellerDeliv.galleons, 475); // 500 - 25 (5%)
    assert.equal(sellerDeliv.status, 'pending');

    // Vendedor volta e resgata os Galeões
    h.onlinePlayers.set(301, seller);
    const claimGal = await h.market.claimDelivery(seller, { deliveryId: sellerDeliv.id });
    assert.equal(claimGal.ok, true);
    assert.equal(h.balances.get(301), 670); // 195 + 475
    assert.equal((await h.repo.getDelivery(sellerDeliv.id)).status, 'claimed');
});

test('Parte 2 — Mochila cheia do comprador envia para Entregas; resgate com mochila cheia reverte para pending sem perder', async () => {
    let bagFull = true;
    const h = makeMarketHarness({
        onGive: async () => (bagFull ? { ok: false, code: 'bag_full', message: 'Mochila cheia.' } : undefined),
    });
    const seller = h.makePlayer({ id: 1, charId: 401, name: 'Seller', galleons: 0 });
    const buyer = h.makePlayer({ id: 2, charId: 402, name: 'Buyer', galleons: 200 });
    await h.market.openMarketForNpc(seller, { fromNpc: true });
    await h.market.openMarketForNpc(buyer, { fromNpc: true });
    h.addBagItem(401, { source: 'custom', itemId: 'cauldron_cake', quantity: 3 });

    const list = await h.market.createListing(seller, { key: 'c:cauldron_cake:', quantity: 3, unitPrice: 10 });
    const buy = await h.market.buyListing(buyer, { listingId: list.listing.id });
    assert.equal(buy.ok, true);
    assert.equal(buy.deliveryMode, 'delivery');
    assert.ok(buy.buyerDeliveryId);

    // Tentativa de resgate ainda com mochila cheia -> falha e reverte para pending!
    const claimFail = await h.market.claimDelivery(buyer, { deliveryId: buy.buyerDeliveryId });
    assert.equal(claimFail.ok, false);
    assert.equal((await h.repo.getDelivery(buy.buyerDeliveryId)).status, 'pending');

    // Libera espaço -> resgate funciona!
    bagFull = false;
    const claimOk = await h.market.claimDelivery(buyer, { deliveryId: buy.buyerDeliveryId });
    assert.equal(claimOk.ok, true);
    assert.equal((await h.repo.getDelivery(buy.buyerDeliveryId)).status, 'claimed');
    assert.equal(h.bags.get(402).get('c:cauldron_cake:').quantity, 3);
});

test('Parte 2 — Cancelamento e expiração devolvem item para Entregas; Price Discovery e Exclusão de Personagem', async () => {
    const h = makeMarketHarness();
    const seller = h.makePlayer({ id: 1, charId: 501, name: 'Seller', galleons: 0 });
    const buyer = h.makePlayer({ id: 2, charId: 502, name: 'Buyer', galleons: 1000 });
    await h.market.openMarketForNpc(seller, { fromNpc: true });
    await h.market.openMarketForNpc(buyer, { fromNpc: true });
    h.addBagItem(501, { source: 'custom', itemId: 'butterbeer', quantity: 10 });

    // Cancelamento
    const lCancel = await h.market.createListing(seller, { key: 'c:butterbeer:', quantity: 2, unitPrice: 10 });
    const cancelRes = await h.market.cancelListing(seller, { listingId: lCancel.listing.id });
    assert.equal(cancelRes.ok, true);
    assert.equal(cancelRes.listing.status, 'cancelled');
    assert.equal(cancelRes.delivery.kind, 'item');
    assert.equal(cancelRes.delivery.reason, 'cancelled');
    assert.equal(cancelRes.delivery.quantity, 2);

    // Expiração via lazy sweep
    const lExp = await h.market.createListing(seller, { key: 'c:butterbeer:', quantity: 1, unitPrice: 12 });
    h.repo._setListingExpiresAt(lExp.listing.id, Date.now() - 5000);
    const state = await h.market.getState(seller, { fromNpc: true });
    assert.equal(state.ok, true);
    assert.equal((await h.repo.getListing(lExp.listing.id)).status, 'expired');
    const expDelivery = state.state.myDeliveries.find((d) => d.reason === 'expired' && d.refListingId === lExp.listing.id);
    assert.ok(expDelivery);

    // Price discovery com trades reais + menor ask + referência NPC
    const lT1 = await h.market.createListing(seller, { key: 'c:butterbeer:', quantity: 2, unitPrice: 10 }); // gross 20
    const lT2 = await h.market.createListing(seller, { key: 'c:butterbeer:', quantity: 2, unitPrice: 20 }); // gross 40
    const lAsk = await h.market.createListing(seller, { key: 'c:butterbeer:', quantity: 1, unitPrice: 15 }); // active ask
    await h.market.buyListing(buyer, { listingId: lT1.listing.id });
    await h.market.buyListing(buyer, { listingId: lT2.listing.id });

    const pd = await h.market.getPriceDiscovery('butterbeer');
    assert.equal(pd.ok, true);
    assert.equal(pd.stats.tradeCount, 2);
    assert.equal(pd.stats.totalQty, 4);
    assert.equal(pd.stats.min, 10);
    assert.equal(pd.stats.max, 20);
    assert.equal(pd.stats.avg, 15);
    assert.equal(pd.lowestAsk, 15);
    assert.equal(pd.npcReference.buyPrice, 4);
    assert.equal(pd.npcReference.sellPrice, 1);

    // Exclusão de personagem limpa anúncios ativos e entregas pendentes sem tocar em trades liquidados
    const del = await h.market.handleCharacterDeleted(501);
    assert.equal(del.ok, true);
    assert.equal(del.cancelledListings, 1); // lAsk
    assert.equal(del.deletedDeliveries, 2); // cancel + expired
    assert.equal((await h.repo.getListing(lAsk.listing.id)).status, 'deleted');
    assert.equal((await h.repo.listDeliveries(501, { status: 'pending' })).length, 0);
    assert.equal((await h.repo.listTradesForChar(502)).length, 2); // histórico do comprador preservado!
});

test('Parte 2 — Repositório MySQL usa transação e updates condicionais atômicos', async () => {
    const queries = [];
    let usedTx = false;
    const fakeMysql = {
        async query(sql, params) {
            queries.push({ sql, params });
            if (/^UPDATE/i.test(sql)) return { affectedRows: 1 };
            if (/^SELECT/i.test(sql)) return [];
            return { affectedRows: 1, insertId: 1 };
        },
        async transaction(fn) {
            usedTx = true;
            return fn({
                query: async (sql, params) => {
                    queries.push({ sql, params });
                    return { affectedRows: 1 };
                },
            });
        },
    };
    const repo = createMysqlMarketRepository({ mysql: fakeMysql });
    assert.equal(await repo.init(), true);
    assert.equal(queries.filter((q) => /CREATE TABLE IF NOT EXISTS/i.test(q.sql)).length, 4);

    await repo.claimListingForPurchase(7, 'active');
    assert.match(queries.at(-2).sql, /WHERE id = \? AND status = \?/i);

    await repo.claimDelivery(9, 42);
    assert.match(queries.at(-2).sql, /WHERE id = \? AND recipient_char_id = \? AND status = 'pending'/i);

    await repo.deleteCharacterMarketData(42);
    assert.equal(usedTx, true);
    const txSqls = queries.slice(-3).map((q) => q.sql);
    assert.match(txSqls[0], /viccs_market_listings/i);
    assert.match(txSqls[1], /viccs_market_deliveries/i);
    assert.match(txSqls[2], /viccs_market_ops/i);
});
