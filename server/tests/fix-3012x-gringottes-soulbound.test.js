'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    validateItemInput,
    normalizeItemDef,
    OWNERS,
} = require('../resources/viccs-items/server/item-schema');
const economyDefaultConfig = require('../resources/viccs-economy/config/default.json');
const {
    createMemoryGringottesRepository,
} = require('../resources/viccs-economy/server/gringottes-db');
const {
    VAULT_KEY_ITEM_ID,
    VAULT_KEY_ICON,
    checkItemAllowed,
    createGringottesVaultService,
} = require('../resources/viccs-economy/server/gringottes-vault');
const {
    createInventoryGridService,
    isSoulboundItem,
} = require('../resources/viccs-ui/server/inventory-grid-service');

const CATALOG_PATH = path.resolve(__dirname, '../resources/viccs-items/config/catalog.default.json');
const RAGNOK_POS = { x: 7465.54, y: 11738.5, z: 186.48 };
const RAGNOK_AREA = 'Sil_LondonDungeon_DungeonMap';

function makeVaultHarness(opts = {}) {
    const repo = createMemoryGringottesRepository();
    const cfg = JSON.parse(JSON.stringify(opts.config || economyDefaultConfig));
    const bags = new Map(); // charId -> Map(key -> item)
    const notifications = [];
    const emits = [];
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
        const key = item.key || `c:${item.itemId || item.name}:${item.variation || ''}`;
        const entry = {
            key,
            source: item.source || 'custom',
            itemId: item.itemId || item.name || key,
            name: item.name || item.itemId || key,
            label: item.label || item.name || item.itemId || key,
            category: item.category || '',
            variation: item.variation || '',
            quantity: item.quantity ?? item.amount ?? 1,
            soulbound: Boolean(item.soulbound || item.metadata?.soulbound),
            droppable: item.droppable !== undefined ? Boolean(item.droppable) : true,
            ownerCharacterId: Number(item.ownerCharacterId ?? item.metadata?.ownerCharacterId ?? 0) || null,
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

    const inventoryBridge = {
        listItemsForVault: async (player, activeChar) => {
            const cid = activeChar?.id || player?._char?.id;
            return [...getBag(cid).values()].map((i) => ({ ...i, metadata: { ...i.metadata } }));
        },
        removeItemForVault: async (player, itemOrKey, quantity) => {
            const cid = itemOrKey?.activeChar?.id || player?._char?.id;
            const bag = getBag(cid);
            const key = typeof itemOrKey === 'string' ? itemOrKey : (itemOrKey?.key || itemOrKey?.requestedKey);
            const it = bag.get(key) || bag.get(itemOrKey?.requestedKey);
            if (!it || it.quantity < quantity) {
                return { ok: false, code: 'insufficient_item', message: 'Quantidade insuficiente na mochila.' };
            }
            if (isSoulboundItem(it, it.metadata)) {
                return {
                    ok: false,
                    code: 'ITEM_SOULBOUND',
                    message: 'Itens vinculados ao personagem (como a Chave do Cofre) não podem ser guardados no cofre.',
                };
            }
            it.quantity -= quantity;
            if (it.quantity <= 0) bag.delete(it.key);
            return { ok: true, removed: quantity, item: { ...it, quantity } };
        },
        giveItemForVault: async (player, itemEntry, quantity) => {
            const cid = itemEntry?.activeChar?.id || player?._char?.id;
            const bag = getBag(cid);
            const key = itemEntry.key || `c:${itemEntry.itemId || itemEntry.name}:${itemEntry.metadata?.ownerCharacterId || ''}`;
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
                    variation: itemEntry.variation,
                    quantity,
                    soulbound: Boolean(itemEntry.metadata?.soulbound),
                    droppable: itemEntry.metadata?.nonDroppable ? false : true,
                    ownerCharacterId: itemEntry.metadata?.ownerCharacterId,
                    metadata: itemEntry.metadata,
                });
            }
            return { ok: true, added: quantity };
        },
        emitVaultRefresh: async () => {
            refreshCount += 1;
        },
    };

    let crystalBalance = 500;
    const crystals = {
        resolvePlayerDiscordId: (player) => player?.discordId || null,
        async spendForPlayer(player, params) {
            if (crystalBalance < params.amount) {
                return { ok: false, code: 'insufficient_crystals', balance: crystalBalance };
            }
            crystalBalance -= params.amount;
            return { ok: true, balance: crystalBalance, spent: params.amount };
        },
    };

    const vault = createGringottesVaultService({
        repo,
        getConfig: () => cfg,
        core,
        crystals,
        inventoryBridge,
        notify: (player, payload) => notifications.push({ playerId: player?.id, ...payload }),
        events: { emit: (ev, payload) => emits.push({ ev, payload }) },
    });

    function makePlayer({ id = 1, charId = 101, name = 'Harry', position = RAGNOK_POS, areaId = RAGNOK_AREA } = {}) {
        return {
            id,
            connected: true,
            discordId: '1466833236213891085',
            position: { ...position },
            areaId,
            _char: { id: charId, name, level: 1 },
            emit: (ev, raw) => emits.push({ to: id, ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        };
    }

    return {
        repo,
        cfg,
        vault,
        bags,
        notifications,
        emits,
        getRefreshCount: () => refreshCount,
        addBagItem,
        makePlayer,
    };
}

function makeInventoryHarness(itemsList = []) {
    const state = {
        items: itemsList.map((i) => ({ ...i, metadata: i.metadata ? { ...i.metadata } : {} })),
        layout: { placements: {}, safePins: [] },
    };
    const emitted = [];
    const registeredDrops = [];

    const catalogEntry = {
        id: 'gringottes_vault_key',
        label: 'Chave do Cofre de Gringottes',
        category: 'Missão & Cartas',
        icon: VAULT_KEY_ICON,
        w: 1,
        h: 1,
        weightKg: 0.05,
        maxStack: 1,
        buyPrice: 0,
        sellPrice: 0,
        owner: 'viccs-economy',
        soulbound: true,
        droppable: false,
        deletable: false,
        tradable: false,
        sellable: false,
        crystalAllowed: false,
    };

    const gridSvc = createInventoryGridService({
        defaultConfig: { grid: { cols: 8, baseRows: 4, maxRows: 8 } },
        getCoreApi: () => ({
            characters: { active: (p) => p?._char || null },
        }),
        getDatabase: () => ({
            getInventoryLayout: async (cid) => ({ characterId: cid, bonusRows: 0, bonusWeightKg: 0, ...state.layout }),
            saveInventoryLayout: async (_cid, patch) => {
                state.layout = { ...state.layout, ...patch };
            },
            getRadialBindings: async () => [],
        }),
        getInventoryApi: () => ({
            inventory: {
                get: async () => ({ items: state.items, custom: state.items, native: [], usedSlots: state.items.length, weight: 0, container: { slots: 36, maxWeight: 60 } }),
                remove: async () => 1,
                add: async () => 1,
            },
        }),
        getItemsCatalog: () => ({
            get: (id) => (String(id).toLowerCase() === 'gringottes_vault_key' ? catalogEntry : null),
        }),
        worldDropService: {
            registerDrop: async (drop) => {
                registeredDrops.push(drop);
                return { ok: true };
            },
        },
        dropCooldownMs: 0,
    });

    const player = {
        id: 7,
        connected: true,
        position: { x: 0, y: 0, z: 0 },
        rotation: { yaw: 0 },
        _char: { id: 777, name: 'Hermione' },
        emit: (ev, raw) => emitted.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
    };

    return { gridSvc, player, state, emitted, registeredDrops };
}

test('gringottes_vault_key: válido no item-schema.js e presente em catalog.default.json (UTF-8 sem BOM)', () => {
    assert.ok(OWNERS.includes('viccs-economy'), 'OWNERS deve incluir viccs-economy');

    const rawBytes = fs.readFileSync(CATALOG_PATH);
    assert.equal(rawBytes[0] === 0xEF && rawBytes[1] === 0xBB && rawBytes[2] === 0xBF, false, 'catalog.default.json não pode ter BOM');

    const catalog = JSON.parse(rawBytes.toString('utf8'));
    const entry = catalog.items.find((it) => it.id === VAULT_KEY_ITEM_ID);
    assert.ok(entry, 'gringottes_vault_key deve existir em catalog.default.json');

    const validation = validateItemInput(entry);
    assert.equal(validation.ok, true, `Schema inválido: ${validation.errors.join('; ')}`);

    const normalized = normalizeItemDef(entry);
    assert.equal(normalized.id, 'gringottes_vault_key');
    assert.equal(normalized.owner, 'viccs-economy');
    assert.equal(normalized.icon, 'fw://resources/viccs-ui/ui/assets/hl/items/UI_T_Quest_KeyOfAdmittance.png');
    assert.equal(normalized.soulbound, true);
    assert.equal(normalized.droppable, false);
    assert.equal(normalized.deletable, false);
    assert.equal(normalized.tradable, false);
    assert.equal(normalized.sellable, false);
    assert.equal(normalized.crystalAllowed, false);

    // Itens existentes continuam sem receber flags soulbound por padrão
    const existing = normalizeItemDef(catalog.items.find((it) => it.id === 'butterbeer'));
    assert.equal(Object.prototype.hasOwnProperty.call(existing, 'soulbound'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(existing, 'droppable'), false);
});

test('issueKeyForNpc: abre conta se fechada, emite 1 chave soulbound vinculada ao charId e não duplica em chamada repetida', async () => {
    const h = makeVaultHarness();
    const farPlayer = h.makePlayer({ charId: 201, position: { x: 99999, y: 99999, z: 0 }, areaId: 'Hogwarts_Main' });

    // Sem fromNpc e longe do NPC -> recusa
    const denied = await h.vault.issueKeyForNpc(farPlayer);
    assert.equal(denied.ok, false);
    assert.equal(denied.code, 'npc_too_far' === denied.code ? 'npc_too_far' : 'wrong_area');

    // Com fromNpc: true (NPC vinculado no Builder) -> dispensa distância fixa, abre conta e emite 1 chave
    const first = await h.vault.issueKeyForNpc(farPlayer, { fromNpc: true });
    assert.equal(first.ok, true);
    assert.equal(first.created, true);
    assert.equal(first.keyIssued, true);
    assert.equal(first.notified, true);
    assert.equal(first.state.opened, true);
    assert.equal(first.state.hasKey, true);
    assert.equal(first.state.readOnly, false);
    assert.equal(h.getRefreshCount(), 1);

    const bagItems = [...h.bags.get(201).values()];
    assert.equal(bagItems.length, 1);
    const keyItem = bagItems[0];
    assert.equal(keyItem.itemId, 'gringottes_vault_key');
    assert.equal(keyItem.quantity, 1);
    assert.equal(keyItem.metadata.soulbound, true);
    assert.equal(keyItem.metadata.nonDroppable, true);
    assert.equal(keyItem.metadata.nonDeletable, true);
    assert.equal(keyItem.metadata.nonTradable, true);
    assert.equal(keyItem.metadata.nonSellable, true);
    assert.equal(keyItem.metadata.vaultKey, true);
    assert.equal(keyItem.metadata.ownerCharacterId, 201);

    // Chamada repetida NÃO duplica a chave
    const second = await h.vault.issueKeyForNpc(farPlayer, { fromNpc: true });
    assert.equal(second.ok, true);
    assert.equal(second.created, false);
    assert.equal(second.keyIssued, false);
    assert.equal(second.notified, true);
    assert.equal(h.bags.get(201).size, 1);
    assert.equal([...h.bags.get(201).values()][0].quantity, 1);

    // Deve ter emitido viccs:gringottes:open com estado atualizado
    const openEvents = h.emits.filter((e) => e.ev === 'viccs:gringottes:open');
    assert.ok(openEvents.length >= 2);
    assert.equal(openEvents[0].payload.state.hasKey, true);
});

test('sem chave: deposit, withdraw, buyExpansion e openVaultForNpc recusam com vault_key_required', async () => {
    const h = makeVaultHarness();
    h.cfg.gringottes.expansion.priceCrystals = 50;
    h.cfg.gringottes.expansion.maxPurchases = 2;

    const p = h.makePlayer({ charId: 301 });
    await h.vault.openAccount(p);
    h.addBagItem(301, { source: 'custom', itemId: 'butterbeer', quantity: 3 });
    await h.repo.upsertItemAdd({
        characterId: 301,
        itemKey: 'c:cauldron_cake:',
        source: 'custom',
        itemId: 'cauldron_cake',
        quantity: 2,
    });

    const dep = await h.vault.deposit(p, { key: 'c:butterbeer:', quantity: 1 });
    assert.equal(dep.ok, false);
    assert.equal(dep.code, 'vault_key_required');

    const wdr = await h.vault.withdraw(p, { itemKey: 'c:cauldron_cake:', quantity: 1 });
    assert.equal(wdr.ok, false);
    assert.equal(wdr.code, 'vault_key_required');

    const exp = await h.vault.buyExpansion(p, { idempotencyKey: 'exp-no-key' });
    assert.equal(exp.ok, false);
    assert.equal(exp.code, 'vault_key_required');

    const openNpc = await h.vault.openVaultForNpc(p, { fromNpc: true });
    assert.equal(openNpc.ok, false);
    assert.equal(openNpc.code, 'vault_key_required');
    assert.equal(openNpc.notified, true);
    assert.equal(openNpc.state.hasKey, false);
    assert.equal(openNpc.state.keyRequired, true);
    // 12y: sem chave NÃO pode emitir viccs:gringottes:open (zero modal aberto!)
    const openEvts = h.emits.filter((e) => e.ev === 'viccs:gringottes:open');
    assert.equal(openEvts.length, 0);

    // 12y: personagem sem conta também NÃO abre modal ao tentar openVaultForNpc
    const pNoAcc = h.makePlayer({ charId: 302 });
    const openNoAcc = await h.vault.openVaultForNpc(pNoAcc, { fromNpc: true });
    assert.equal(openNoAcc.ok, false);
    assert.equal(openNoAcc.code, 'vault_key_required');
    assert.equal(openNoAcc.notified, true);
    assert.equal(h.emits.filter((e) => e.ev === 'viccs:gringottes:open').length, 0);
});

test('chave pertencente ao charId A NÃO abre nem movimenta o cofre do charId B', async () => {
    const h = makeVaultHarness();
    const pA = h.makePlayer({ id: 1, charId: 401, name: 'CharA' });
    const pB = h.makePlayer({ id: 1, charId: 402, name: 'CharB' });

    await h.vault.issueKeyForNpc(pA, { fromNpc: true });
    await h.vault.openAccount(pB);

    // Coloca uma cópia da chave do charA na mochila do charB
    h.addBagItem(402, {
        key: 'c:gringottes_vault_key:owner:401',
        source: 'custom',
        itemId: 'gringottes_vault_key',
        name: 'gringottes_vault_key',
        quantity: 1,
        soulbound: true,
        ownerCharacterId: 401,
        metadata: { soulbound: true, vaultKey: true, ownerCharacterId: 401 },
    });
    h.addBagItem(402, { source: 'custom', itemId: 'butterbeer', quantity: 2 });

    const stateB = await h.vault.getState(pB, { readOnly: true });
    assert.equal(stateB.state.hasKey, false);

    const openB = await h.vault.openVaultForNpc(pB, { fromNpc: true });
    assert.equal(openB.ok, false);
    assert.equal(openB.code, 'vault_key_required');

    const depB = await h.vault.deposit(pB, { key: 'c:butterbeer:', quantity: 1 });
    assert.equal(depB.ok, false);
    assert.equal(depB.code, 'vault_key_required');

    // Mas o charA consegue usar normalmente sua própria chave e recebe backpackItems reais
    h.addBagItem(401, { source: 'custom', itemId: 'butterbeer', quantity: 2 });
    const openA = await h.vault.openVaultForNpc(pA, { fromNpc: true });
    assert.equal(openA.ok, true);
    assert.equal(openA.state.hasKey, true);
    assert.ok(openA.state.backpackItems.some((it) => it.itemId === 'butterbeer'));
    const depA = await h.vault.deposit(pA, { key: 'c:butterbeer:', quantity: 1 });
    assert.equal(depA.ok, true);

    // 12y: registro de gringottes_vault_key em hmp-inventory + recusa handleOpen sem chave + builder sem toast duplo
    const econMain = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-economy/server/main.js'), 'utf8');
    assert.match(econMain, /function registerGringottesVaultKeyItem\(\)/);
    assert.match(econMain, /name:\s*'gringottes_vault_key'/);
    assert.match(econMain, /registerGringottesVaultKeyItem\(\);/);
    assert.match(econMain, /open_denied/);

    const builderMain = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-builder/server/main.js'), 'utf8');
    assert.match(builderMain, /!res\?\.ok && res\?\.notified !== true && ViccsUi\?\.notify/);
    assert.match(builderMain, /res\?\.message \|\| res\?\.reason \|\| res\?\.error/);
});

test('inventory-grid-service: dropItem recusa ITEM_SOULBOUND, removeItemForVault e checkItemAllowed recusam guardar a chave no cofre', async () => {
    const { gridSvc, player, state, registeredDrops } = makeInventoryHarness([
        {
            source: 'custom',
            itemId: 'gringottes_vault_key',
            name: 'gringottes_vault_key',
            amount: 1,
            metadata: {
                soulbound: true,
                nonDroppable: true,
                nonDeletable: true,
                nonTradable: true,
                nonSellable: true,
                vaultKey: true,
                ownerCharacterId: 777,
            },
        },
    ]);

    const listed = await gridSvc.listItemsForVault(player);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].soulbound, true);
    assert.equal(listed[0].droppable, false);
    assert.equal(listed[0].ownerCharacterId, 777);

    // dropItem deve bloquear com ITEM_SOULBOUND e não registrar drop no chão
    const dropRes = await gridSvc.dropItem(player, { key: listed[0].key, quantity: 1 });
    assert.equal(dropRes.ok, false);
    assert.equal(dropRes.code, 'ITEM_SOULBOUND');
    assert.match(dropRes.error, /vinculado ao personagem/i);
    assert.equal(registeredDrops.length, 0);
    assert.equal(state.items.length, 1);

    // removeItemForVault deve bloquear com ITEM_SOULBOUND
    const vaultRem = await gridSvc.removeItemForVault(player, listed[0].key, 1);
    assert.equal(vaultRem.ok, false);
    assert.equal(vaultRem.code, 'ITEM_SOULBOUND');
    assert.equal(state.items.length, 1);

    // checkItemAllowed no gringottes-vault também bloqueia com blocked_soulbound
    const check1 = checkItemAllowed(listed[0]);
    assert.equal(check1.allowed, false);
    assert.equal(check1.code, 'blocked_soulbound');
    assert.match(check1.message, /Chave do Cofre/i);

    const check2 = checkItemAllowed({ itemId: 'relic_bound', metadata: { soulbound: true } });
    assert.equal(check2.allowed, false);
    assert.equal(check2.code, 'blocked_soulbound');

    // Simulação de morte/desmaio (purgeUnsafeItems): a chave soulbound permanece na mochila
    const beforeCount = state.items.length;
    if (typeof gridSvc.purgeUnsafeItems === 'function') {
        await gridSvc.purgeUnsafeItems(player, { reason: 'death' }).catch(() => {});
    }
    assert.equal(state.items.length, beforeCount);
    assert.equal(state.items[0].name, 'gringottes_vault_key');
});
