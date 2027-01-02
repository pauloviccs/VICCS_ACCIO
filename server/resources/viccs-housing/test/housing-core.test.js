// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Housing Core Unit & Integration Tests
// Arquivo: test/housing-core.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/database');
const permissions = require('../server/permissions');
const { HOUSING_VW_BASE, getHouseVirtualWorld, createInstanceManager } = require('../server/instances');
const score = require('../server/score');
const { createHousingService } = require('../server/service');

const MOCK_CATALOG = new Map([
    ['bed_oak', { id: 'bed_oak', name: 'Cama de Carvalho', rarity: 'uncommon', category: 'bedroom', setId: 'oak', functionalType: 'bed', model: 'SM_Bed_Oak' }],
    ['desk_scholar', { id: 'desk_scholar', name: 'Mesa de Estudo', rarity: 'rare', category: 'study', setId: 'oak', functionalType: 'study', model: 'SM_Desk_Scholar' }],
    ['cauldron_brass', { id: 'cauldron_brass', name: 'Caldeirão de Latão', rarity: 'rare', category: 'alchemy', setId: 'alchemy', functionalType: 'crafting', model: 'SM_Cauldron_Brass' }],
    ['chest_iron', { id: 'chest_iron', name: 'Baú Doméstico', rarity: 'uncommon', category: 'storage', setId: 'oak', functionalType: 'storage', model: 'SM_Chest_Iron' }],
    ['fireplace_tea', { id: 'fireplace_tea', name: 'Lareira Social', rarity: 'epic', category: 'living', setId: 'hearth', functionalType: 'social', model: 'SM_Fireplace' }],
    ['chair_wood', { id: 'chair_wood', name: 'Cadeira Simples', rarity: 'common', category: 'living', setId: 'oak', model: 'SM_Chair_Wood' }],
]);

function makePlayer(id, name, house = 'gryffindor', opts = {}) {
    return {
        id,
        characterId: id,
        characterName: name,
        house,
        isStaff: Boolean(opts.isStaff),
        virtualWorld: opts.virtualWorld ?? 0,
        position: { x: 120, y: 240, z: 30 },
        rotation: { pitch: 0, yaw: 90, roll: 0 },
        setVirtualWorld(vw) { this.virtualWorld = vw; },
        getVirtualWorld() { return this.virtualWorld; },
        setPosition(x, y, z) { this.position = { x, y, z }; },
        getPosition() { return { ...this.position }; },
        setRotation(p, y, r) { this.rotation = { pitch: p, yaw: y, roll: r }; },
        getRotation() { return { ...this.rotation }; },
    };
}

test('permissions.assertOutsideHogwarts bloqueia dormitórios e interior do castelo', () => {
    assert.throws(
        () => permissions.assertOutsideHogwarts('gryffindor_commonroom', 'castle'),
        (err) => err.code === 'dormitory_excluded',
    );
    assert.throws(
        () => permissions.assertOutsideHogwarts('student_dorm_01', ''),
        (err) => err.code === 'dormitory_excluded',
    );
    assert.throws(
        () => permissions.assertOutsideHogwarts('great_hall', 'hogwarts_castle'),
        (err) => err.code === 'inside_hogwarts_forbidden',
    );
    assert.deepEqual(permissions.assertOutsideHogwarts('hogsmeade_west', 'highlands'), { ok: true });
    assert.deepEqual(permissions.assertOutsideHogwarts('godrics_hollow', 'valley'), { ok: true });
});

test('permissions ACL resolve papéis e flags de entrada, decoração e baú', () => {
    const house = { id: 1, ownerCharacterId: 100, locked: true };
    const members = [
        { characterId: 200, role: 'decorator', canEnter: true, canDecorate: true, canUseChest: false },
        { characterId: 300, role: 'visitor', canEnter: true, canDecorate: false, canUseChest: false },
        { characterId: 400, role: 'visitor', canEnter: false, canDecorate: false, canUseChest: true },
    ];

    assert.equal(permissions.resolveMemberRole(house, members, 100), 'owner');
    assert.equal(permissions.resolveMemberRole(house, members, 200), 'decorator');
    assert.equal(permissions.resolveMemberRole(house, members, 300), 'visitor');
    assert.equal(permissions.resolveMemberRole(house, members, 999), 'none');

    // Dono
    assert.equal(permissions.canEnter(house, members, 100), true);
    assert.equal(permissions.canDecorate(house, members, 100), true);
    assert.equal(permissions.canUseChest(house, members, 100), true);

    // Decorador
    assert.equal(permissions.canEnter(house, members, 200), true);
    assert.equal(permissions.canDecorate(house, members, 200), true);
    assert.equal(permissions.canUseChest(house, members, 200), false);

    // Visitante
    assert.equal(permissions.canEnter(house, members, 300), true);
    assert.equal(permissions.canDecorate(house, members, 300), false);
    assert.equal(permissions.canUseChest(house, members, 300), false);

    // Visitante bloqueado mas com flag de baú
    assert.equal(permissions.canEnter(house, members, 400), false);
    assert.equal(permissions.canUseChest(house, members, 400), true);

    // Estranho em casa trancada vs destrancada
    assert.equal(permissions.canEnter(house, members, 999), false);
    assert.equal(permissions.canEnter({ ...house, locked: false }, members, 999), true);

    // Staff sempre pode
    assert.equal(permissions.canEnter(house, members, 999, { isStaff: true }), true);
    assert.equal(permissions.canDecorate(house, members, 999, { isStaff: true }), true);
    assert.equal(permissions.canUseChest(house, members, 999, { isStaff: true }), true);
});

test('instances usa VW dedicado 30000+id, carrega sob demanda e descarrega ao sair último ocupante', async () => {
    const created = [];
    const destroyed = [];
    const worldObjectApi = {
        async create(payload) {
            const handle = { id: `h_${created.length + 1}`, ...payload };
            created.push(handle);
            return handle;
        },
        async destroy(handle) {
            destroyed.push(handle.id);
        },
        async update(handle, payload) {
            Object.assign(handle, payload);
        },
    };

    const mgr = createInstanceManager({ worldObjectApi });
    assert.equal(HOUSING_VW_BASE, 30000);
    assert.equal(getHouseVirtualWorld(42), 30042);

    const p1 = makePlayer(1, 'Helena Vance', 'gryffindor', { virtualWorld: 0 });
    const p2 = makePlayer(2, 'Lucas Blackwood', 'ravenclaw', { virtualWorld: 0 });
    const house = { id: 7, tierId: 'hogsmeade' };
    const layout = [
        { instanceUid: 'u1', propId: 'bed_oak', posX: 10, posY: 20, posZ: 0, rotPitch: 0, rotYaw: 0, rotRoll: 0, scale: 1 },
        { instanceUid: 'u2', propId: 'chest_iron', posX: 50, posY: 20, posZ: 0, rotPitch: 0, rotYaw: 0, rotRoll: 0, scale: 1 },
    ];

    // Antes de entrar: zero props no mundo aberto
    assert.deepEqual(mgr.getActiveStats(), { activeHouses: 0, activeProps: 0, totalOccupants: 0 });

    // syncPiece em casa inativa é ignorado
    const skipped = await mgr.syncPiece(7, 'place', { instanceUid: 'u9', propId: 'chair_wood' }, MOCK_CATALOG);
    assert.equal(skipped.skipped, true);

    // Primeiro entra -> carrega instância
    const r1 = await mgr.enter(p1, house, layout, MOCK_CATALOG);
    assert.equal(r1.ok, true);
    assert.equal(r1.virtualWorld, 30007);
    assert.equal(r1.spawnedOnEnter, true);
    assert.equal(p1.virtualWorld, 30007);
    assert.equal(created.length, 2);
    assert.equal(created[0].physics, false);
    assert.equal(created[0].hasScript, false);
    assert.deepEqual(mgr.getActiveStats(), { activeHouses: 1, activeProps: 2, totalOccupants: 1 });

    // Segundo entra -> reutiliza instância sem recriar props
    const r2 = await mgr.enter(p2, house, layout, MOCK_CATALOG);
    assert.equal(r2.spawnedOnEnter, false);
    assert.equal(created.length, 2);
    assert.deepEqual(mgr.getActiveStats(), { activeHouses: 1, activeProps: 2, totalOccupants: 2 });

    // Primeiro sai -> instância permanece ativa para o segundo
    const l1 = await mgr.leave(p1);
    assert.equal(l1.unloaded, false);
    assert.equal(p1.virtualWorld, 0);
    assert.equal(p1.position.x, 120);
    assert.deepEqual(mgr.getActiveStats(), { activeHouses: 1, activeProps: 2, totalOccupants: 1 });

    // Segundo (último) sai -> destrói handles e remove instância ativa
    const l2 = await mgr.leave(p2);
    assert.equal(l2.unloaded, true);
    assert.equal(destroyed.length, 2);
    assert.deepEqual(mgr.getActiveStats(), { activeHouses: 0, activeProps: 0, totalOccupants: 0 });
});

test('score calcula prestígio, anti-spam e ranking sem Taça das Casas', () => {
    const richLayout = [
        { propId: 'bed_oak' },
        { propId: 'desk_scholar' },
        { propId: 'cauldron_brass' },
        { propId: 'chest_iron' },
        { propId: 'fireplace_tea' },
    ];
    const s1 = score.computeHouseScore(richLayout, MOCK_CATALOG);
    assert.equal(s1.houseCupSent, false);
    assert.ok(s1.total > 0);
    assert.equal(s1.breakdown.antiSpamPct, 100);
    assert.equal(s1.breakdown.antiSpamVerified, true);
    assert.equal(s1.activeBuffs.length, 5);

    // Spam de cadeiras (>2 cópias) ativa penalidade anti-spam
    const spamLayout = Array.from({ length: 12 }, () => ({ propId: 'chair_wood' }));
    const sSpam = score.computeHouseScore(spamLayout, MOCK_CATALOG);
    assert.ok(sSpam.breakdown.antiSpamPct < 100);
    assert.equal(sSpam.breakdown.antiSpamVerified, false);

    // Múltiplas camas NÃO empilham buffs
    const multiBed = Array.from({ length: 4 }, () => ({ propId: 'bed_oak' }));
    const sBed = score.computeHouseScore(multiBed, MOCK_CATALOG);
    assert.equal(sBed.activeBuffs.length, 1);
    assert.equal(sBed.activeBuffs[0].maxCap, score.ADVANTAGE_CAPS.bed.maxPct);

    const ranking = score.computeHouseRanking([
        { ownerHouse: 'gryffindor', scoreTotal: 1500 },
        { ownerHouse: 'ravenclaw', scoreTotal: 2200 },
        { ownerHouse: 'slytherin', scoreTotal: 1200 },
        { ownerHouse: 'hufflepuff', scoreTotal: 900 },
    ]);
    assert.equal(ranking.label, 'Ranking de Prestígio · Sem Taça das Casas');
    assert.equal(ranking.sendsToHouseCup, false);
    assert.equal(ranking.houses.length, 4);
    assert.equal(ranking.houses[0].house, 'ravenclaw');
    assert.equal(ranking.houses[0].points, 2200);
});

test('database MySQL cria todas as 7 tabelas com utf8mb4 e memory expõe helpers Frente C', async () => {
    const queries = [];
    const mockMysql = {
        async query(sql) {
            queries.push(sql);
            return [];
        },
    };
    const mysqlRepo = db.createMysqlHousingRepository({ mysql: mockMysql });
    const ok = await mysqlRepo.init();
    assert.equal(ok, true);
    const createQueries = queries.filter((q) => q.trim().startsWith('CREATE TABLE IF NOT EXISTS'));
    const alterQueries = queries.filter((q) => q.trim().startsWith('ALTER TABLE viccs_houses ADD COLUMN'));
    assert.equal(createQueries.length, 7);
    assert.equal(alterQueries.length, 8);
    assert.equal(queries.length, 15);
    const joined = queries.join('\n');
    for (const table of [
        'viccs_houses',
        'viccs_house_members',
        'viccs_house_layouts',
        'viccs_house_inventory',
        'viccs_house_storage_items',
        'viccs_house_ops',
        'viccs_house_seasons',
    ]) {
        assert.ok(joined.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `faltou ${table}`);
    }
    assert.ok(joined.includes('CHARSET=utf8mb4'));

    // Helpers da Frente C no repositório em memória
    const mem = db.createMemoryHousingRepository();
    const h = await mem.createHouse({ ownerCharacterId: 50, ownerHouse: 'slytherin', title: 'Solar' });

    const op1 = await mem.createOpIntent({ idempotencyKey: 'op_1', characterId: 50, houseId: h.id, opType: 'buy_prop', payload: { propId: 'bed_oak' } });
    assert.equal(op1.inserted, true);
    const opDup = await mem.createOpIntent({ idempotencyKey: 'op_1', characterId: 50, houseId: h.id, opType: 'buy_prop' });
    assert.equal(opDup.inserted, false);
    const updatedOp = await mem.updateOpStatus('op_1', { status: 'done', errorCode: null });
    assert.equal(updatedOp.status, 'done');
    assert.equal((await mem.getOp('op_1')).status, 'done');

    await mem.addHouseInventoryItem(h.id, 'bed_oak', 2);
    assert.equal((await mem.listHouseInventory(h.id))[0].quantity, 2);
    const rem = await mem.removeHouseInventoryItem(h.id, 'bed_oak', 1);
    assert.equal(rem.ok, true);
    assert.equal(rem.remaining, 1);

    await mem.upsertStorageItemAdd({ houseId: h.id, itemKey: 'custom:potion_wiggenweld', source: 'custom', itemId: 'potion_wiggenweld', quantity: 5 });
    assert.equal(await mem.countStorageItems(h.id), 1);
    const deb = await mem.debitStorageItem(h.id, 'custom:potion_wiggenweld', 2);
    assert.equal(deb.ok, true);
    assert.equal(deb.remaining, 3);
    assert.equal((await mem.listStorageItems(h.id))[0].quantity, 3);

    const del = await mem.deleteCharacterHousingData(50);
    assert.equal(del.deletedHouses, 1);
    assert.equal(del.deletedOps, 1);
    assert.equal(del.deletedInventory, 1);
    assert.equal(del.deletedStorageItems, 1);
});

test('service aplica fluxo completo server-authoritative com estoque, limites, ACL e cooldown funcional', async () => {
    const repo = db.createMemoryHousingRepository();
    const instanceManager = createInstanceManager();
    const service = createHousingService({
        repository: repo,
        catalog: MOCK_CATALOG,
        instanceManager,
    });

    const owner = makePlayer(10, 'Helena Vance', 'gryffindor');
    const guest = makePlayer(20, 'Lucas Blackwood', 'ravenclaw');

    // Dormitório bloqueado na criação
    await assert.rejects(
        () => service.ensureEntryHouse(owner, { areaId: 'gryffindor_dorm' }),
        (err) => err.code === 'dormitory_excluded',
    );

    // Criação de entrada idempotente
    const e1 = await service.ensureEntryHouse(owner, { areaId: 'hogsmeade_lane' });
    assert.equal(e1.created, true);
    const e2 = await service.ensureEntryHouse(owner);
    assert.equal(e2.created, false);
    const houseId = e1.house.id;

    // Estoque insuficiente bloqueia colocação
    const failPlace = await service.validateAndApplyLayoutOp(owner, houseId, {
        type: 'place', propId: 'bed_oak', posX: 0, posY: 0, posZ: 0,
    });
    assert.equal(failPlace.ok, false);
    assert.equal(failPlace.code, 'insufficient_house_inventory');

    // Concede estoque e valida bounds
    await repo.addHouseInventoryItem(houseId, 'bed_oak', 1);
    await repo.addHouseInventoryItem(houseId, 'chest_iron', 1);
    const oob = await service.validateAndApplyLayoutOp(owner, houseId, {
        type: 'place', propId: 'bed_oak', posX: 99999, posY: 0, posZ: 0,
    });
    assert.equal(oob.ok, false);
    assert.equal(oob.code, 'out_of_bounds');

    // Entra na instância e coloca cama + baú
    await service.enterHouse(owner, houseId);
    const pBed = await service.validateAndApplyLayoutOp(owner, houseId, {
        type: 'place', propId: 'bed_oak', posX: 10, posY: 20, posZ: 0,
    });
    assert.equal(pBed.ok, true);
    assert.equal(pBed.item.physics, false);
    assert.equal(pBed.item.hasScript, false);
    assert.equal(pBed.houseCupSent, false);
    assert.equal(pBed.inventoryRemaining, 0);

    const pChest = await service.validateAndApplyLayoutOp(owner, houseId, {
        type: 'place', propId: 'chest_iron', posX: 40, posY: 20, posZ: 0,
    });
    assert.equal(pChest.ok, true);

    // Convidado sem permissão não pode decorar nem usar baú
    await service.setGuestPermission(owner, houseId, guest, {
        role: 'visitor', canEnter: true, canDecorate: false, canUseChest: false,
    });
    const guestDecoFail = await service.validateAndApplyLayoutOp(guest, houseId, {
        type: 'move', instanceUid: pBed.item.instanceUid, posX: 15,
    });
    assert.equal(guestDecoFail.code, 'decorate_forbidden');

    const guestChestFail = await service.useFunctionalFurniture(guest, houseId, pChest.item.instanceUid);
    assert.equal(guestChestFail.code, 'chest_forbidden');

    // Cama funciona com cap e cooldown
    const bedUse1 = await service.useFunctionalFurniture(owner, houseId, pBed.item.instanceUid, { nowMs: 1000 });
    assert.equal(bedUse1.ok, true);
    assert.equal(bedUse1.capped, true);
    assert.equal(bedUse1.effect.maxCap, 15);

    const bedUse2 = await service.useFunctionalFurniture(owner, houseId, pBed.item.instanceUid, { nowMs: 2000 });
    assert.equal(bedUse2.ok, false);
    assert.equal(bedUse2.code, 'cooldown_active');

    // Remover devolve peça para estoque
    const removed = await service.validateAndApplyLayoutOp(owner, houseId, {
        type: 'remove', instanceUid: pBed.item.instanceUid,
    });
    assert.equal(removed.ok, true);
    assert.equal(removed.inventoryQuantity, 1);

    // Payload do Hub completo
    const hub = await service.getHubPayload(owner);
    assert.equal(hub.ok, true);
    assert.equal(hub.tiers.length, 3);
    assert.equal(hub.members.length, 2); // dono + convidado
    assert.equal(hub.inInstance, true);
    assert.equal(hub.ranking.label, 'Ranking de Prestígio · Sem Taça das Casas');

    // Limpa instância ao sair
    await service.leaveHouse(owner);
    assert.deepEqual(instanceManager.getActiveStats(), { activeHouses: 0, activeProps: 0, totalOccupants: 0 });
});

test('service.setGuestPermission resolve characterName via lookup e getHubPayload respeita opts.houseId', async () => {
    const repo = db.createMemoryHousingRepository();
    const service = createHousingService({
        repository: repo,
        catalog: MOCK_CATALOG,
        instanceManager: createInstanceManager(),
        resolveCharacterByName: async (name) => (
            name.toLowerCase() === 'hermione granger'
                ? { characterId: 777, characterName: 'Hermione Granger' }
                : null
        ),
    });

    const owner = makePlayer(10, 'Helena Vance', 'gryffindor');
    const created = await service.ensureEntryHouse(owner, { areaId: 'hogsmeade_lane' });
    assert.equal(created.ok, true);

    const added = await service.setGuestPermission(owner, created.house.id, { characterName: 'Hermione Granger' }, { canEnter: true });
    assert.equal(added.ok, true);
    assert.equal(added.member.characterId, 777);
    assert.equal(added.member.characterName, 'Hermione Granger');

    const missing = await service.setGuestPermission(owner, created.house.id, { characterName: 'Inexistente' }, { canEnter: true });
    assert.equal(missing.ok, false);
    assert.equal(missing.code, 'character_not_found');

    const guest = makePlayer(777, 'Hermione Granger', 'gryffindor');
    const guestHub = await service.getHubPayload(guest, { houseId: created.house.id });
    assert.equal(guestHub.house.id, created.house.id);
});
