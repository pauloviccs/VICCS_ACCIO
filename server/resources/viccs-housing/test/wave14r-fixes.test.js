'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createMemoryHousingRepository } = require('../server/database');
const { createHousingService } = require('../server/service');
const { createSanctuaryAccess } = require('../server/sanctuaryAccess');
const { createInstanceManager, isValidHousingAnchor } = require('../server/instances');
const { registerHousingEvents } = require('../server/events');
const { registerHousingCommands } = require('../server/commands');
const { hasVerifiedCoords, buildPlayerHouseBlips } = require('../server/map-blips');

function makePlayer(id = 1, charId = 10, overrides = {}) {
    const emits = [];
    const teleportCalls = [];
    return {
        id,
        characterId: charId,
        characterName: `Bruxo ${charId}`,
        house: 'gryffindor',
        position: { x: 385297, y: -521734, z: -81896.8 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
        virtualWorld: 0,
        emits,
        teleportCalls,
        getPosition() { return { ...this.position }; },
        getRotation() { return { ...this.rotation }; },
        getVirtualWorld() { return this.virtualWorld; },
        setVirtualWorld(vw) { this.virtualWorld = vw; },
        teleport(...args) {
            teleportCalls.push(args);
            this.position = { x: args[0], y: args[1], z: args[2] };
        },
        emit(name, payload) { emits.push({ name, payload }); },
        ...overrides,
    };
}

test('shouldUseSanctuary falls back to legacy when Sanctuary lacks setDestination', async () => {
    const prevSanctuary = globalThis.Sanctuary;
    globalThis.Sanctuary = { load() {}, get() {} }; // missing setDestination
    try {
        const repo = createMemoryHousingRepository();
        const instanceManager = createInstanceManager({
            interiorAnchor: { x: 0, y: 0, z: 0, areaId: 'Overland' },
            allowLegacyFallback: true,
        });
        const svc = createHousingService({
            repository: repo,
            instanceManager,
            sanctuaryAccess: {
                async enterHouse() { throw new Error('must_not_call_sanctuary'); },
                getSession() { return null; },
            },
            sanctuaryService: { isAvailable: () => true },
            getSanctuaryConfig: () => ({ interiorMode: 'sanctuary' }),
        });

        const owner = makePlayer(1, 10);
        const { house } = await svc.createOrUpdateHouse(owner, { tierId: 'cottage_entry', mode: 'buy' });
        const entered = await svc.enterHouse(owner, house.id);
        assert.equal(entered.ok, true);
        assert.equal(entered.mode, 'legacy');
        assert.equal(owner.virtualWorld, 30000 + house.id);
    } finally {
        if (prevSanctuary === undefined) delete globalThis.Sanctuary;
        else globalThis.Sanctuary = prevSanctuary;
    }
});

test('sanctuaryAccess.enterHouse fails cleanly when setDestination is missing and exitHouse always falls back to VW 0', async () => {
    const repo = createMemoryHousingRepository();
    const house = await repo.createHouse({ ownerCharacterId: 10, mode: 'buy' });
    const access = createSanctuaryAccess({
        sanctuaryService: {
            async ensureLoaded(hid) { return { ok: true, roomId: `sanc_house_${hid}` }; },
            async unloadIfEmpty() { return { ok: true }; },
        },
        instanceManager: { isValidHousingAnchor },
        repository: repo,
        exteriorDefault: { x: 385297, y: -521734, z: -81896.8, yaw: 15, virtualWorld: 0 },
        sanctuaryApi: { setEditor() {} }, // no setDestination
        logger: { info() {}, warn() {}, error() {} },
    });

    const owner = makePlayer(1, 10);
    const enterRes = await access.enterHouse({ player: owner, house });
    assert.equal(enterRes.ok, false);
    assert.equal(enterRes.code, 'sanctuary_teleport_failed');
    assert.equal(access.getSession(owner), null);
    assert.deepEqual(access.getOccupants(house.id), []);

    // Simulate post-restart orphan player stuck in VW 30001
    owner.setVirtualWorld(30001);
    const exitRes = await access.exitHouse(owner, { reason: 'leave' });
    assert.equal(exitRes.ok, true);
    assert.equal(exitRes.fallback, true);
    assert.equal(exitRes.restoredVirtualWorld, 0);
    assert.equal(owner.virtualWorld, 0);
    assert.equal(owner.teleportCalls.length, 1);
    assert.equal(owner.teleportCalls[0][0], 385297);
    assert.equal(owner.teleportCalls[0][1], -521734);
    assert.equal(owner.teleportCalls[0][2], -81896.8);
});

test('events.js emits house:entered only on ok=true, emits house:error on failure, and disconnects sanctuaryAccess', async () => {
    const clientHandlers = new Map();
    const serverHandlers = new Map();
    const fakeEvents = {
        onClient(name, fn) { clientHandlers.set(name, fn); },
        on(name, fn) { serverHandlers.set(name, fn); },
    };
    let dcCalls = 0;
    let shouldFail = true;
    const notifications = [];

    registerHousingEvents({
        events: fakeEvents,
        housingService: {
            async listMyHousesAndInvites() { return { ownHouse: { id: 5 } }; },
            async enterHouse() {
                return shouldFail
                    ? { ok: false, code: 'sanctuary_teleport_failed', message: 'Falhou ao entrar.' }
                    : { ok: true, mode: 'legacy', virtualWorld: 30005, houseId: 5 };
            },
            async leaveHouse() { return { ok: true, restoredVirtualWorld: 0 }; },
        },
        housingEconomy: {},
        catalog: { query: () => [], getCategories: () => [], getSets: () => [] },
        instanceManager: { leave: async () => ({ ok: true }) },
        sanctuaryAccess: { handleDisconnect: async () => { dcCalls += 1; } },
        notify: (_p, n) => notifications.push(n),
        logger: { warn() {}, info() {} },
    });

    const p = makePlayer(7, 70);
    await clientHandlers.get('viccs:housing:house:enter')(p, JSON.stringify({ houseId: 5 }));
    assert.equal(p.emits.some((e) => e.name === 'viccs:housing:house:entered'), false);
    assert.equal(p.emits.some((e) => e.name === 'viccs:housing:house:error'), true);
    assert.equal(notifications.length, 1);

    // Wait past rate limiter (250ms) or use a fresh player
    shouldFail = false;
    const p2 = makePlayer(8, 80);
    await clientHandlers.get('viccs:housing:house:enter')(p2, JSON.stringify({ houseId: 5 }));
    const enteredEmit = p2.emits.find((e) => e.name === 'viccs:housing:house:entered');
    assert.ok(enteredEmit);
    assert.equal(JSON.parse(enteredEmit.payload).ok, true);

    serverHandlers.get('playerDisconnect')(p2);
    assert.equal(dcCalls, 1);
});

test('database memory repo stores village/lot/door fields, map-blips accepts captured and builds owner house blips', async () => {
    const repo = createMemoryHousingRepository();
    const created = await repo.createHouse({
        ownerCharacterId: 99,
        ownerHouse: 'ravenclaw',
        title: 'Casa da Ponte',
        villageId: 'feldcroft',
        lotId: 'feldcroft_01',
        doorX: 310000.123,
        doorY: -420000.456,
        doorZ: -75000.789,
        doorYaw: 90,
        doorAreaId: 'Overland',
        doorRegionId: 'FT_Feldcroft',
    });
    assert.equal(created.villageId, 'feldcroft');
    assert.equal(created.lotId, 'feldcroft_01');
    assert.equal(created.doorX, 310000.123);
    assert.equal(created.doorYaw, 90);

    const updated = await repo.updateHouse(created.id, { doorYaw: 180 });
    assert.equal(updated.doorYaw, 180);

    assert.equal(hasVerifiedCoords({ coordsStatus: 'captured', position: { x: 1, y: 2, z: 3 } }), true);
    assert.equal(hasVerifiedCoords({ coordsStatus: 'verified', position: { x: 1, y: 2, z: 3 } }), true);
    assert.equal(hasVerifiedCoords({ coordsStatus: 'pending_capture', position: { x: 1, y: 2, z: 3 } }), false);

    const ownerBlips = buildPlayerHouseBlips([
        updated,
        { id: 2, title: 'Sem Porta', doorX: null, doorY: null, doorZ: null },
    ]);
    assert.equal(ownerBlips.length, 1);
    assert.equal(ownerBlips[0].audience, 'owner');
    assert.equal(ownerBlips[0].icon, 'house');
    assert.equal(ownerBlips[0].color, '#f0c05a');
    assert.equal(ownerBlips[0].villageId, 'feldcroft');
    assert.equal(ownerBlips[0].lotId, 'feldcroft_01');
});

test('/saircasa calls leaveHouse and safely returns stuck player to VW 0', async () => {
    const handlers = new Map();
    const listeners = new Map();
    const fakeHmpLib = {
        command: {
            createRouter() {
                return {
                    register(name, spec, fn) { handlers.set(name, { spec, fn }); },
                    async handle(player, _msg, cmd, args) {
                        const entry = handlers.get(cmd);
                        if (!entry) return false;
                        const replies = [];
                        player._res = await entry.fn({ player, args, reply: (m) => replies.push(m) });
                        player._replies = replies;
                        return true;
                    },
                };
            },
        },
    };
    registerHousingCommands({
        config: { instancing: { exteriorDefault: { x: 385297, y: -521734, z: -81896.8, yaw: 0 } } },
        housingService: { async leaveHouse() { return { ok: false, code: 'not_in_instance' }; } },
        hmpLib: fakeHmpLib,
        events: { on(ev, fn) { listeners.set(ev, fn); } },
        getOptApi: () => null,
        logger: { warn() {}, info() {} },
    });

    const p = makePlayer(3, 30, { virtualWorld: 30003 });
    await listeners.get('chatCommand')(p, '/saircasa', 'saircasa', []);
    assert.equal(p._res.ok, true);
    assert.equal(p.virtualWorld, 0);
    assert.equal(p.teleportCalls.length, 1);
    assert.equal(p._replies[0], 'Você retornou ao mundo aberto.');
});
