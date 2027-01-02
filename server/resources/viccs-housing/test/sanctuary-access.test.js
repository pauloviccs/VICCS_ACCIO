'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createSanctuaryAccess } = require('../server/sanctuaryAccess.js');
const { createMemoryHousingRepository } = require('../server/database.js');
const { isValidHousingAnchor } = require('../server/instances.js');

function makeDoor(overrides = {}) {
    return {
        x: 385297,
        y: -521734,
        z: -81896.8,
        yaw: 125,
        virtualWorld: 0,
        areaId: 'Overland',
        regionId: 'FT_CentralHogsmeade',
        ...overrides,
    };
}

function makePlayer(id, charId = id, overrides = {}) {
    const teleportCalls = [];
    const vwCalls = [];
    const player = {
        id,
        characterId: charId,
        position: { x: 385297, y: -521734, z: -81896.8 },
        rotation: { pitch: 0, yaw: 45, roll: 0 },
        virtualWorld: 0,
        teleportCalls,
        vwCalls,
        getPosition() { return this.position; },
        getRotation() { return this.rotation; },
        getVirtualWorld() { return this.virtualWorld; },
        setVirtualWorld(vw) {
            this.virtualWorld = vw;
            vwCalls.push(vw);
        },
        teleport(...args) {
            teleportCalls.push(args);
            this.position = { x: args[0], y: args[1], z: args[2] };
        },
        ...overrides,
    };
    return player;
}

function makeHarness({ globalSanctuary = false } = {}) {
    const repository = createMemoryHousingRepository();
    const loadCalls = [];
    const unloadCalls = [];
    const destCalls = [];
    const editorCalls = [];

    const sanctuaryService = {
        async ensureLoaded(houseId) {
            loadCalls.push(houseId);
            return { ok: true, roomId: `sanc_house_${houseId}` };
        },
        async unloadIfEmpty(houseId) {
            unloadCalls.push(houseId);
            return { ok: true, unloaded: true };
        },
        getRoomId(houseId) {
            return `sanc_house_${houseId}`;
        },
    };

    const sanctuaryApi = {
        setDestination(player, roomId) {
            destCalls.push({ playerId: String(player.id), roomId });
        },
        setEditor(roomId, player, enabled) {
            editorCalls.push({ roomId, playerId: String(player.id), enabled });
        },
    };

    if (globalSanctuary) {
        globalThis.Sanctuary = sanctuaryApi;
    }

    const access = createSanctuaryAccess({
        sanctuaryService,
        instanceManager: { isValidHousingAnchor },
        repository,
        config: {},
        ...(globalSanctuary ? {} : { sanctuaryApi }),
        logger: { info() {}, warn() {}, error() {} },
    });

    return {
        access,
        repository,
        sanctuaryService,
        sanctuaryApi,
        loadCalls,
        unloadCalls,
        destCalls,
        editorCalls,
    };
}

test('owner entra com role owner e editor habilitado; usa globalThis.Sanctuary por padrao', async () => {
    const prevGlobal = globalThis.Sanctuary;
    try {
        const h = makeHarness({ globalSanctuary: true });
        const house = await h.repository.createHouse({
            ownerCharacterId: 101,
            ownerHouse: 'gryffindor',
            tierId: 'cottage_entry',
            mode: 'buy',
            locked: true,
        });
        const owner = makePlayer(1, 101);
        const door = makeDoor();

        const res = await h.access.enterHouse({ player: owner, house, returnDoor: door });
        assert.deepEqual(res, {
            ok: true,
            roomId: `sanc_house_${house.id}`,
            houseId: house.id,
            role: 'owner',
            canEdit: true,
            occupantCount: 1,
        });
        assert.deepEqual(h.loadCalls, [house.id]);
        assert.deepEqual(h.destCalls, [{ playerId: '1', roomId: `sanc_house_${house.id}` }]);
        assert.deepEqual(h.editorCalls, [{ roomId: `sanc_house_${house.id}`, playerId: '1', enabled: true }]);
        assert.deepEqual(h.access.getOccupants(house.id), ['1']);
        assert.deepEqual(h.access.getSession(owner).returnDoor, door);
    } finally {
        if (prevGlobal === undefined) delete globalThis.Sanctuary;
        else globalThis.Sanctuary = prevGlobal;
    }
});

test('decorator com canDecorate=true entra mesmo com porta trancada e recebe editor', async () => {
    const h = makeHarness();
    const house = await h.repository.createHouse({
        ownerCharacterId: 101,
        mode: 'buy',
        locked: true,
    });
    await h.repository.upsertMember({
        houseId: house.id,
        characterId: 202,
        characterName: 'Decoradora',
        role: 'decorator',
        canEnter: true,
        canDecorate: true,
    });

    const decorator = makePlayer(2, 202);
    const res = await h.access.enterHouse({ player: decorator, house, returnDoor: makeDoor() });
    assert.equal(res.ok, true);
    assert.equal(res.role, 'decorator');
    assert.equal(res.canEdit, true);
    assert.equal(h.editorCalls.at(-1).enabled, true);
});

test('visitor entra sem editor e recusa porta trancada (tanto listado quanto nao listado)', async () => {
    const h = makeHarness();
    const house = await h.repository.createHouse({
        ownerCharacterId: 101,
        mode: 'buy',
        locked: false,
    });
    await h.repository.upsertMember({
        houseId: house.id,
        characterId: 303,
        characterName: 'Visitante',
        role: 'visitor',
        canEnter: true,
        canDecorate: false,
    });

    const visitor = makePlayer(3, 303);
    const okRes = await h.access.enterHouse({ player: visitor, house, returnDoor: makeDoor() });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.role, 'visitor');
    assert.equal(okRes.canEdit, false);
    assert.equal(h.editorCalls.at(-1).enabled, false);

    // Tranca a porta e testa recusa para visitante listado e desconhecido
    const lockedHouse = await h.repository.updateHouse(house.id, { locked: true });
    const blockedListed = await h.access.enterHouse({ player: makePlayer(4, 303), house: lockedHouse, returnDoor: makeDoor() });
    assert.equal(blockedListed.ok, false);
    assert.equal(blockedListed.code, 'house_locked');

    const blockedStranger = await h.access.enterHouse({ player: makePlayer(5, 999), house: lockedHouse, returnDoor: makeDoor() });
    assert.equal(blockedStranger.ok, false);
    assert.equal(blockedStranger.code, 'house_locked');
});

test('aluguel vencido bloqueia entrada salvo allowExpiredOwner para owner', async () => {
    const h = makeHarness();
    const past = '2025-01-01 00:00:00';
    const house = await h.repository.createHouse({
        ownerCharacterId: 101,
        mode: 'rent',
        rentExpiresAt: past,
        locked: false,
    });

    const owner = makePlayer(1, 101);
    const visitor = makePlayer(2, 202);

    const ownerBlocked = await h.access.enterHouse({ player: owner, house, returnDoor: makeDoor() });
    assert.equal(ownerBlocked.ok, false);
    assert.equal(ownerBlocked.code, 'rent_expired');

    const visitorBlocked = await h.access.enterHouse({
        player: visitor,
        house,
        returnDoor: makeDoor(),
        allowExpiredOwner: true,
    });
    assert.equal(visitorBlocked.ok, false);
    assert.equal(visitorBlocked.code, 'rent_expired');

    const ownerAllowed = await h.access.enterHouse({
        player: owner,
        house,
        returnDoor: makeDoor(),
        allowExpiredOwner: true,
    });
    assert.equal(ownerAllowed.ok, true);
    assert.equal(ownerAllowed.role, 'owner');
    assert.equal(ownerAllowed.canEdit, true);
});

test('recusa entrada sem returnDoor valida e bloqueia Hogwarts/dormitorio', async () => {
    const h = makeHarness();
    const house = await h.repository.createHouse({
        ownerCharacterId: 101,
        mode: 'buy',
    });

    const noPosPlayer = makePlayer(1, 101, {
        position: { x: 0, y: 0, z: 0 },
        getPosition() { return { x: 0, y: 0, z: 0 }; },
    });
    const missing = await h.access.enterHouse({ player: noPosPlayer, house });
    assert.equal(missing.ok, false);
    assert.equal(missing.code, 'missing_return_door');
    assert.equal(h.loadCalls.length, 0);

    const zeroDoor = await h.access.enterHouse({
        player: makePlayer(2, 101),
        house,
        returnDoor: { x: 0, y: 0, z: 0, yaw: 0, virtualWorld: 0 },
    });
    assert.equal(zeroDoor.ok, false);
    assert.equal(zeroDoor.code, 'missing_return_door');

    const hwHouse = { ...house, areaId: 'Overland', regionId: 'FT_HW_HospitalWing' };
    const hwBlocked = await h.access.enterHouse({ player: makePlayer(3, 101), house: hwHouse, returnDoor: makeDoor() });
    assert.equal(hwBlocked.ok, false);
    assert.equal(hwBlocked.code, 'inside_hogwarts_forbidden');
});

test('saida retorna para mesma porta com snapToGround e restaura VW; ultima saida descarrega/salva', async () => {
    const h = makeHarness();
    const house = await h.repository.createHouse({ ownerCharacterId: 101, mode: 'buy' });
    const owner = makePlayer(1, 101, { virtualWorld: 7 });
    const door = makeDoor({ x: 391234.5, y: -522111.2, z: -81900.4, yaw: 210, virtualWorld: 7 });

    await h.access.enterHouse({ player: owner, house, returnDoor: door });
    owner.setVirtualWorld(30001);

    const exited = await h.access.exitHouse(owner, { reason: 'door' });
    assert.equal(exited.ok, true);
    assert.equal(exited.remainingOccupants, 0);
    assert.equal(exited.unloaded, true);
    assert.equal(owner.virtualWorld, 7);
    assert.equal(owner.teleportCalls.length, 1);
    assert.deepEqual(owner.teleportCalls[0], [
        391234.5,
        -522111.2,
        -81900.4,
        { yaw: 210, snapToGround: true, groundSnapDistance: 2000 },
    ]);
    assert.equal(h.editorCalls.at(-1).enabled, false);
    assert.deepEqual(h.unloadCalls, [house.id]);
    assert.equal(h.access.getSession(owner), null);
    assert.deepEqual(h.access.getOccupants(house.id), []);
});

test('dono desconectando com visita dentro: revoga editor do dono, visita fica read-only e nao vira dona; ultima saida descarrega', async () => {
    const h = makeHarness();
    const house = await h.repository.createHouse({ ownerCharacterId: 101, mode: 'buy', locked: false });
    const owner = makePlayer(1, 101);
    const visitor = makePlayer(2, 202);
    const visitorDoor = makeDoor({ x: 386000, y: -520500, z: -81850, yaw: 90, virtualWorld: 0 });

    await h.access.enterHouse({ player: owner, house, returnDoor: makeDoor() });
    await h.access.enterHouse({ player: visitor, house, returnDoor: visitorDoor });

    const dc = await h.access.handleDisconnect(owner);
    assert.equal(dc.ok, true);
    assert.equal(dc.wasInHouse, true);
    assert.equal(dc.remainingOccupants, 1);
    assert.equal(dc.unloaded, false);
    assert.deepEqual(h.unloadCalls, []);

    // Editor do dono foi revogado na desconexão
    const ownerRevoke = h.editorCalls.findLast((c) => c.playerId === '1');
    assert.equal(ownerRevoke.enabled, false);

    // Visita NÃO foi expulsa, continua somente leitura e NÃO virou dona
    assert.equal(visitor.teleportCalls.length, 0);
    assert.deepEqual(h.access.getOccupants(house.id), ['2']);
    const visitorSession = h.access.getSession(visitor);
    assert.equal(visitorSession.role, 'visitor');
    assert.equal(visitorSession.canEdit, false);
    assert.equal((await h.repository.getHouseById(house.id)).ownerCharacterId, 101);

    // Quando a visita sai, descarrega e salva
    const visitorExit = await h.access.exitHouse(visitor, { reason: 'leave' });
    assert.equal(visitorExit.ok, true);
    assert.equal(visitorExit.remainingOccupants, 0);
    assert.equal(visitorExit.unloaded, true);
    assert.deepEqual(h.unloadCalls, [house.id]);
});

test('revokeEditor e kickAll funcionam corretamente', async () => {
    const h = makeHarness();
    const house = await h.repository.createHouse({ ownerCharacterId: 101, mode: 'buy', locked: false });
    const owner = makePlayer(1, 101);
    const visitor = makePlayer(2, 202);

    await h.access.enterHouse({ player: owner, house, returnDoor: makeDoor() });
    await h.access.enterHouse({ player: visitor, house, returnDoor: makeDoor() });

    const revoked = await h.access.revokeEditor(house.id, owner);
    assert.equal(revoked.ok, true);
    assert.equal(revoked.revoked, true);
    assert.equal(h.access.getSession(owner).canEdit, false);
    assert.equal(h.editorCalls.at(-1).playerId, '1');
    assert.equal(h.editorCalls.at(-1).enabled, false);

    const kicked = await h.access.kickAll(house.id, 'maintenance');
    assert.equal(kicked.ok, true);
    assert.equal(kicked.kickedCount, 2);
    assert.deepEqual(h.access.getOccupants(house.id), []);
    assert.deepEqual(h.unloadCalls, [house.id]);
    assert.equal(owner.teleportCalls.length, 1);
    assert.equal(visitor.teleportCalls.length, 1);
});
