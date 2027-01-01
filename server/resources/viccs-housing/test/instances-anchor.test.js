'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { isValidHousingAnchor, createInstanceManager } = require('../server/instances.js');
const { registerHousingCommands } = require('../server/commands.js');

test('isValidHousingAnchor rejeita (0,0,0), NaN, bounds invalidos e Hogwarts/dormitorios', () => {
    assert.equal(isValidHousingAnchor(null), false);
    assert.equal(isValidHousingAnchor({ x: 0, y: 0, z: 0, areaId: 'Overland' }), false);
    assert.equal(isValidHousingAnchor({ x: 3, y: 4, z: 0, areaId: 'Overland' }), false);
    assert.equal(isValidHousingAnchor({ x: Number.NaN, y: -500000, z: -82000 }), false);
    assert.equal(isValidHousingAnchor({ x: 385297, y: -521734, z: -200000 }), false);
    assert.equal(isValidHousingAnchor({ x: 385297, y: -521734, z: -81896, areaId: 'Overland', regionId: 'FT_HW_HospitalWing' }), false);
    assert.equal(isValidHousingAnchor({ x: 385297, y: -521734, z: -81896, areaId: 'Overland', regionId: 'gryffindor_dorm' }), false);
    assert.equal(isValidHousingAnchor({ x: 385297, y: -521734, z: -81896.8, areaId: 'Overland', regionId: 'FT_CentralHogsmeade' }), true);
});

test('instanceManager.enter bloqueia origem (0,0,0) e usa teleport(x,y,z,{yaw,snapToGround}) apos updateAnchors', async () => {
    const teleportCalls = [];
    const player = {
        id: 5,
        position: { x: 385297, y: -521734, z: -81896.8 },
        rotation: { pitch: 0, yaw: 45, roll: 0 },
        virtualWorld: 0,
        teleport(...args) { teleportCalls.push(args); },
        setVirtualWorld(vw) { this.virtualWorld = vw; },
    };
    const tiers = {
        cottage_entry: { id: 'cottage_entry', maxProps: 60 },
    };
    const mgr = createInstanceManager({
        worldObjectApi: null,
        logger: { info() {}, warn() {}, error() {} },
        tiers,
        interiorAnchor: { x: 0, y: 0, z: 0, areaId: 'Overland' },
        exteriorDefault: { x: 385297, y: -521734, z: -81896.8, yaw: 0 },
    });

    // 1) Bloqueia entrada em (0,0,0)
    const blocked = await mgr.enter(player, { id: 1, tierId: 'cottage_entry' }, [], null);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'interior_not_configured');
    assert.equal(teleportCalls.length, 0);
    assert.equal(player.virtualWorld, 0);

    // 2) Hot-reload via updateAnchors configura âncora válida
    mgr.updateAnchors({
        tiers: {
            cottage_entry: {
                interiorAnchor: { x: 394455, y: -520610, z: -82065.5, yaw: 14, areaId: 'Overland', regionId: 'FT_CentralHogsmeade' },
            },
        },
    });
    const ok = await mgr.enter(player, { id: 1, tierId: 'cottage_entry' }, [], null);
    assert.equal(ok.ok, true);
    assert.equal(ok.virtualWorld, 30001);
    assert.equal(teleportCalls.length, 1);
    assert.equal(teleportCalls[0][0], 394455);
    assert.equal(teleportCalls[0][1], -520610);
    assert.equal(teleportCalls[0][2], -82065.5);
    assert.deepEqual(teleportCalls[0][3], { yaw: 14, snapToGround: true, groundSnapDistance: 2000 });

    // 3) Leave usa assinatura (x, y, z, opts) sem erro Vector3/Quaternion
    const left = await mgr.leave(player);
    assert.equal(left.ok, true);
    assert.equal(teleportCalls.length, 2);
    assert.equal(typeof teleportCalls[1][0], 'number');
    assert.equal(teleportCalls[1][3].snapToGround, true);
});

test('/housinganchor persiste override preservando campos existentes e atualiza instanceManager', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-anchor-'));
    const overridePath = path.join(tmpDir, 'viccs-housing.json');
    fs.writeFileSync(overridePath, JSON.stringify({ featureToggles: { enabled: true }, economy: { sellBackRatio: 0.5 } }), 'utf8');

    const handlers = new Map();
    const listeners = new Map();
    const updates = [];
    const tiers = { cottage_entry: { id: 'cottage_entry', maxProps: 60 } };

    registerHousingCommands({
        config: { commands: { hub: 'moradia', decorate: 'decorar', shop: 'lojamoveis' }, instancing: {} },
        openHub: async () => {},
        openShop: async () => {},
        openDecorate: async () => {},
        villagesCatalog: null,
        mapBlips: null,
        instanceManager: { updateAnchors: (u) => updates.push(u) },
        dashboardOverridePath: overridePath,
        tiers,
        viccsCore: { roles: { getPlayerRoleInfo: async () => ({ role: 'admin', isStaff: true }) } },
        hmpLib: {
            command: {
                createRouter() {
                    return {
                        register(name, _spec, fn) { handlers.set(name, fn); },
                        async handle(player, _msg, cmd, args) {
                            const fn = handlers.get(cmd);
                            if (!fn) return false;
                            player._res = await fn({ player, args, reply: () => {} });
                            return true;
                        },
                    };
                },
            },
        },
        events: { on(ev, fn) { listeners.set(ev, fn); } },
        getOptApi: () => null,
        logger: { log() {}, warn() {}, error() {} },
    });

    const staff = {
        id: 7,
        position: { x: 394455, y: -520610, z: -82065.5 },
        rotation: { yaw: 18 },
        location: () => ({ map: '/Game/Levels/Overland/Overland', areaId: 'Overland', regionId: 'FT_CentralHogsmeade' }),
    };
    await listeners.get('chatCommand')(staff, '/housinganchor cottage_entry', 'housinganchor', ['cottage_entry']);
    assert.equal(staff._res?.ok, true);
    assert.equal(updates.length, 1);

    const saved = JSON.parse(fs.readFileSync(overridePath, 'utf8'));
    assert.equal(saved.featureToggles.enabled, true);
    assert.equal(saved.economy.sellBackRatio, 0.5);
    assert.equal(saved.tiers.cottage_entry.interiorAnchor.x, 394455);
    assert.equal(saved.tiers.cottage_entry.interiorAnchor.yaw, 18);

    fs.rmSync(tmpDir, { recursive: true, force: true });
});

