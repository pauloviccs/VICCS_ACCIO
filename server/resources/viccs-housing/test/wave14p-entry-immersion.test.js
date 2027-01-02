'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const db = require('../server/database');
const {
    VERIFIED_LEGACY_INTERIOR_ANCHOR,
    isValidHousingAnchor,
    createInstanceManager,
} = require('../server/instances');
const { createHousingService, DEFAULT_TIERS } = require('../server/service');
const constants = require('../shared/constants');

function makePlayer(id, charId = id, overrides = {}) {
    const teleportCalls = [];
    return {
        id,
        characterId: charId,
        characterName: `Bruxo ${charId}`,
        house: 'gryffindor',
        position: { x: 385297, y: -521734, z: -81896.8 },
        rotation: { pitch: 0, yaw: 30, roll: 0 },
        virtualWorld: 0,
        teleportCalls,
        getPosition() { return { ...this.position }; },
        getRotation() { return { ...this.rotation }; },
        getVirtualWorld() { return this.virtualWorld; },
        setVirtualWorld(vw) { this.virtualWorld = vw; },
        teleport(...args) {
            teleportCalls.push(args);
            this.position = { x: args[0], y: args[1], z: args[2] };
        },
        ...overrides,
    };
}

test('sanctuaryAccess delegation + events + getHubPayload when interiorMode=sanctuary and available', async () => {
    const prevSanctuary = globalThis.Sanctuary;
    globalThis.Sanctuary = {
        load() {},
        get() {},
        setDestination() {},
    };
    try {
        const repo = db.createMemoryHousingRepository();
        const emitted = [];
        const events = { emit(name, payload) { emitted.push({ name, payload }); } };

        let activeSession = null;
        const enterCalls = [];
        const exitCalls = [];
        const sanctuaryAccess = {
            async enterHouse(args) {
                enterCalls.push(args);
                activeSession = { houseId: args.house.id, roomId: `sanc_house_${args.house.id}`, role: 'owner', canEdit: true };
                return { ok: true, roomId: activeSession.roomId, houseId: args.house.id, role: 'owner', canEdit: true, occupantCount: 1 };
            },
            async exitHouse(player) {
                exitCalls.push(player);
                const hid = activeSession?.houseId || null;
                activeSession = null;
                return { ok: true, houseId: hid, roomId: hid ? `sanc_house_${hid}` : null, remainingOccupants: 0, unloaded: true };
            },
            getSession() { return activeSession; },
        };

        const instanceManager = createInstanceManager({
            interiorAnchor: { x: 0, y: 0, z: 0, areaId: 'Overland' },
            allowLegacyFallback: true,
        });
        const svc = createHousingService({
            repository: repo,
            instanceManager,
            sanctuaryAccess,
            sanctuaryService: { isAvailable: () => true },
            getSanctuaryConfig: () => ({ interiorMode: 'sanctuary' }),
            events,
        });

        const owner = makePlayer(1, 10);
        const { house } = await svc.createOrUpdateHouse(owner, { tierId: 'cottage_entry', mode: 'buy', title: 'Chalé da Colina' });

        // Even with houseId=0, buyer enters their own house immediately
        const entered = await svc.enterHouse(owner, 0);
        assert.equal(entered.ok, true);
        assert.equal(entered.mode, 'sanctuary');
        assert.equal(entered.roomId, `sanc_house_${house.id}`);
        assert.equal(enterCalls.length, 1);
        assert.equal(enterCalls[0].returnDoor, undefined); // reads real live player position inside sanctuaryAccess

        // Hub reflects inside sanctuary
        const hub = await svc.getHubPayload(owner);
        assert.equal(hub.inInstance, true);
        assert.equal(hub.roomId, `sanc_house_${house.id}`);

        // Emitted server-side event for viccs-ui HUD
        assert.equal(emitted.length, 1);
        assert.equal(emitted[0].name, 'viccs:housing:playerEnteredHouse');
        assert.deepEqual(emitted[0].payload, {
            playerId: 1,
            houseId: house.id,
            roomId: `sanc_house_${house.id}`,
            houseName: 'Chalé da Colina',
            tierId: 'cottage_entry',
        });

        // Leave delegates to sanctuaryAccess and emits playerLeftHouse
        const left = await svc.leaveHouse(owner);
        assert.equal(left.ok, true);
        assert.equal(exitCalls.length, 1);
        assert.equal(emitted.length, 2);
        assert.equal(emitted[1].name, 'viccs:housing:playerLeftHouse');
        assert.deepEqual(emitted[1].payload, { playerId: 1, houseId: house.id });
    } finally {
        if (prevSanctuary === undefined) delete globalThis.Sanctuary;
        else globalThis.Sanctuary = prevSanctuary;
    }
});

test('fallback to legacy instanceManager with verified Três Vassouras anchor when Sanctuary unavailable or legacy mode', async () => {
    const repo = db.createMemoryHousingRepository();
    const emitted = [];
    const events = { emit(name, payload) { emitted.push({ name, payload }); } };

    assert.equal(isValidHousingAnchor(VERIFIED_LEGACY_INTERIOR_ANCHOR), true);
    assert.equal(VERIFIED_LEGACY_INTERIOR_ANCHOR.x, 388944.63);
    assert.equal(VERIFIED_LEGACY_INTERIOR_ANCHOR.y, -514514.63);
    assert.equal(VERIFIED_LEGACY_INTERIOR_ANCHOR.z, -83260.55);
    assert.equal(VERIFIED_LEGACY_INTERIOR_ANCHOR.regionId, 'M_FT_OLI_3Broomsticks');
    assert.equal(VERIFIED_LEGACY_INTERIOR_ANCHOR.areaId, 'Overland');

    const instanceManager = createInstanceManager({
        interiorAnchor: { x: 0, y: 0, z: 0, areaId: 'Overland' },
        exteriorDefault: { x: 385297, y: -521734, z: -81896.8, yaw: 0 },
        allowLegacyFallback: true,
    });
    let mode = 'sanctuary';
    const svc = createHousingService({
        repository: repo,
        instanceManager,
        sanctuaryAccess: {
            async enterHouse() { throw new Error('should_not_be_called'); },
            getSession() { return null; },
        },
        sanctuaryService: { isAvailable: () => false },
        getSanctuaryConfig: () => ({ interiorMode: mode }),
        events,
    });

    const owner = makePlayer(2, 20);
    const { house } = await svc.createOrUpdateHouse(owner, { tierId: 'hogsmeade_home', mode: 'rent' });

    const r1 = await svc.enterHouse(owner, house.id);
    assert.equal(r1.ok, true);
    assert.equal(r1.mode, 'legacy');
    assert.equal(owner.virtualWorld, 30000 + house.id);
    assert.equal(owner.teleportCalls[0][0], 388944.63);
    assert.equal(owner.teleportCalls[0][1], -514514.63);
    assert.equal(owner.teleportCalls[0][2], -83260.55);
    assert.equal(emitted[0].name, 'viccs:housing:playerEnteredHouse');
    assert.equal(emitted[0].payload.roomId, null);

    await svc.leaveHouse(owner);
    assert.equal(emitted[1].name, 'viccs:housing:playerLeftHouse');

    mode = 'legacy';
    const r2 = await svc.enterHouse(owner, house.id);
    assert.equal(r2.ok, true);
    assert.equal(r2.mode, 'legacy');
    await svc.leaveHouse(owner);
});

test('no immersion-breaking words remain in player-facing housing strings and error message', async () => {
    const root = path.resolve(__dirname, '..');
    const hubHtml = fs.readFileSync(path.join(root, 'ui/hub/index.html'), 'utf8');
    const hubJs = fs.readFileSync(path.join(root, 'ui/hub/app.js'), 'utf8');
    const shopJs = fs.readFileSync(path.join(root, 'ui/shop/app.js'), 'utf8');
    const cmdJs = fs.readFileSync(path.join(root, 'server/commands.js'), 'utf8');

    for (const forbidden of [
        'ENTRAR NA INSTÂNCIA',
        'SAIR DA INSTÂNCIA',
        'Instância sob demanda',
        'Dentro da instância',
        'Você entrou na instância',
        'Você saiu da instância',
        'PROPRIEDADE E TIER',
        'Tiers de moradia',
        'Carregando tiers',
        'CONTROLE DE ACESSO (ACL)',
        'Anti-spam',
        'Hook pronto para importar peças ls_* de viccs-lifeskills',
    ]) {
        assert.equal(hubHtml.includes(forbidden), false, `hub/index.html ainda contém: ${forbidden}`);
        assert.equal(hubJs.includes(forbidden), false, `hub/app.js ainda contém: ${forbidden}`);
        assert.equal(shopJs.includes(forbidden), false, `shop/app.js ainda contém: ${forbidden}`);
    }
    assert.equal(cmdJs.includes('sua instancia de moradia'), false);

    // interior_not_configured player message has no staff/dashboard jargon
    const mgrNoFallback = createInstanceManager({
        interiorAnchor: { x: 0, y: 0, z: 0, areaId: 'Overland' },
        allowLegacyFallback: false,
        logger: { warn() {}, info() {}, error() {} },
    });
    const blocked = await mgrNoFallback.enter(makePlayer(9, 90), { id: 1, tierId: 'cottage_entry' }, [], null);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'interior_not_configured');
    assert.equal(blocked.message, 'As portas desta moradia ainda estão sendo preparadas pelo Ministério. Tente novamente em breve.');
});

test('balanced tier prices are synchronized across constants, service, manifest, and village catalogs', () => {
    const expected = {
        cottage_entry: { rentGalleons: 1500, buyGalleons: 18000 },
        hogsmeade_home: { rentGalleons: 4500, buyGalleons: 55000 },
        manor_prestige: { rentGalleons: 12000, buyGalleons: 150000 },
    };

    for (const [tid, prices] of Object.entries(expected)) {
        assert.equal(constants.HOUSING_TIERS[tid].rentGalleons, prices.rentGalleons);
        assert.equal(constants.HOUSING_TIERS[tid].buyGalleons, prices.buyGalleons);
        assert.equal(DEFAULT_TIERS[tid].rentGalleons, prices.rentGalleons);
        assert.equal(DEFAULT_TIERS[tid].buyGalleons, prices.buyGalleons);
        assert.equal(DEFAULT_TIERS[tid].rentPrice, prices.rentGalleons);
        assert.equal(DEFAULT_TIERS[tid].buyPrice, prices.buyGalleons);
    }

    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../config/balance.manifest.json'), 'utf8'));
    for (const [tid, prices] of Object.entries(expected)) {
        assert.equal(manifest.fields.find((f) => f.path === `tiers.${tid}.rentGalleons`)?.default, prices.rentGalleons);
        assert.equal(manifest.fields.find((f) => f.path === `tiers.${tid}.buyGalleons`)?.default, prices.buyGalleons);
    }
});
