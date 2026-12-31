// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Wave 1.20.3.0.0.12t (Frente A)
// Spawn do Criador de Personagem (Overland / Hogsmeade) + Manifesto
// Arquivo: server/tests/fix-3012t-creator-spawn.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SERVER_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');
const CHAR_DIR = path.join(SERVER_ROOT, 'resources', 'viccs-characters');

const defaultConfig = require(path.join(CHAR_DIR, 'config', 'default.json'));
const balanceManifest = require(path.join(CHAR_DIR, 'config', 'balance.manifest.json'));
const {
    planCreatorBackdropMove,
    shouldConvergeToSharedLondonWorld,
} = require(path.join(CHAR_DIR, 'server', 'service.js'));
const { createHandlers } = require(path.join(CHAR_DIR, 'server', 'handlers.js'));
const {
    validateManifest,
    resolveManifestConfig,
    createOverrideWatcher,
} = require(path.join(SERVER_ROOT, 'resources', 'viccs-core', 'server', 'balanceManifest.js'));

const EXPECTED_SPAWN = {
    enabled: true,
    map: '',
    areaId: 'Overland',
    regionId: 'RegionNameHogsmeade',
    x: 587189.69,
    y: -632313.69,
    z: -74909.13,
    yaw: 105.66,
    virtualWorld: 0,
    sharedVirtualWorld: 0,
    snapToGround: true,
    groundSnapDistance: 2500,
    virtualWorldBase: 10000,
    ephemeralWorldMax: 20000,
    camera: {
        position: { x: 587102.56, y: -632003.5, z: -74887.65 },
        rotation: { pitch: 0.19, yaw: -59.99, roll: 0.02 },
    },
};

test('fix-3012t: default.json define spawn Overland/Hogsmeade, yaw 105.66 e camera exata', () => {
    assert.deepEqual(defaultConfig.creatorBackdrop, EXPECTED_SPAWN);
});

test('fix-3012t: planCreatorBackdropMove usa Overland/Hogsmeade, yaw 105.66, camera e nunca forca viagem para masmorra', () => {
    const planFromOverland = planCreatorBackdropMove({
        currentPosition: { x: 1000, y: 2000, z: 300 },
        currentLocation: { areaId: 'Overland', yaw: 12 },
        currentVirtualWorld: 0,
        playerId: 7,
        backdropConfig: defaultConfig.creatorBackdrop,
    });

    assert.ok(planFromOverland);
    assert.equal(planFromOverland.shouldTravelToMap, false);
    assert.equal(planFromOverland.shouldTeleport, true);
    assert.equal(planFromOverland.virtualWorld, 0);
    assert.equal(planFromOverland.creatorVirtualWorld, 10007);
    assert.equal(planFromOverland.destination.map, null);
    assert.equal(planFromOverland.destination.areaId, 'Overland');
    assert.equal(planFromOverland.destination.regionId, 'RegionNameHogsmeade');
    assert.equal(planFromOverland.destination.x, 587189.69);
    assert.equal(planFromOverland.destination.y, -632313.69);
    assert.equal(planFromOverland.destination.z, -74909.13);
    assert.equal(planFromOverland.destination.yaw, 105.66);
    assert.equal(planFromOverland.destination.virtualWorld, 0);
    assert.deepEqual(planFromOverland.destination.camera, EXPECTED_SPAWN.camera);

    const planNoArea = planCreatorBackdropMove({
        currentPosition: { x: 0, y: 0, z: 0 },
        currentLocation: {},
        currentVirtualWorld: 0,
        playerId: 3,
        backdropConfig: defaultConfig.creatorBackdrop,
    });
    assert.equal(planNoArea.shouldTravelToMap, false);
    assert.equal(planNoArea.shouldTeleport, true);

    const planFromDungeonWithEmptyMap = planCreatorBackdropMove({
        currentPosition: { x: 305.65, y: -1162.27, z: 308.65 },
        currentLocation: { areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 0 },
        currentVirtualWorld: 0,
        playerId: 5,
        backdropConfig: defaultConfig.creatorBackdrop,
    });
    assert.equal(planFromDungeonWithEmptyMap.shouldTravelToMap, false);
    assert.equal(planFromDungeonWithEmptyMap.destination.map, null);

    // Nao deve confundir Overland (novo areaId padrao) com Sil_LondonDungeon na convergencia de Londres
    assert.equal(
        shouldConvergeToSharedLondonWorld({
            areaId: 'Overland',
            currentVirtualWorld: 10007,
            inCreator: false,
            backdropConfig: defaultConfig.creatorBackdrop,
        }).shouldConverge,
        false,
    );
});

test('fix-3012t: enterCreatorBackdrop teleporta com yaw 105.66 sem travelToMap e envia regionId/virtualWorld/camera ao cliente', () => {
    const eventMap = new Map();
    const teleports = [];
    const travels = [];
    const emits = [];
    const prevPM = global.PlayerManager;

    const player = {
        id: 19,
        nickname: 'BruxoHogsmeade',
        connected: true,
        virtualWorld: 0,
        position: { x: 0, y: 0, z: 0 },
        location: () => ({ areaId: 'Overland', yaw: 0 }),
        teleport: (x, y, z, opts) => teleports.push({ x, y, z, opts }),
        travelToMap: (map, opts) => travels.push({ map, opts }),
        setVirtualWorld: (vw) => { player.virtualWorld = vw; },
        setVisible: () => {},
        setCosmetic: () => {},
        setGearStatMultiplier: () => {},
        inventory: { list: () => [], replace: (_rows, cb) => cb?.(null, { revision: 1 }), waitForRevision: async () => true },
        gear: { apply: (_m, cb) => cb?.(null, { ok: true }) },
        emit: (ev, raw) => emits.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
    };

    global.PlayerManager = { getAll: () => [player], getById: () => player };

    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: { sessions: { get: () => null }, characters: { active: () => null } },
            houses: null,
            viccsCore: { audit: null, auth: { isTicketBridgeConfigured: () => false }, safeImport: () => null },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {},
            supabaseBridge: { isConfigured: () => false },
            config: defaultConfig,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });
        handlers.registerEvents();

        eventMap.get('client:viccs:characters:creator:opened')(player);

        assert.equal(travels.length, 0, 'nao deve viajar para masmorra quando destino for Overland');
        assert.equal(teleports.length, 1);
        assert.equal(teleports[0].x, 587189.69);
        assert.equal(teleports[0].y, -632313.69);
        assert.equal(teleports[0].z, -74909.13);
        assert.equal(teleports[0].opts.yaw, 105.66);

        const backdropEvt = emits.find((e) => e.ev === 'viccs:characters:creator:backdrop');
        assert.ok(backdropEvt, 'deve emitir payload viccs:characters:creator:backdrop para o cliente');
        assert.equal(backdropEvt.payload.areaId, 'Overland');
        assert.equal(backdropEvt.payload.regionId, 'RegionNameHogsmeade');
        assert.equal(backdropEvt.payload.virtualWorld, 0);
        assert.equal(backdropEvt.payload.creatorVirtualWorld, 10019);
        assert.equal(backdropEvt.payload.yaw, 105.66);
        assert.deepEqual(backdropEvt.payload.camera, EXPECTED_SPAWN.camera);
    } finally {
        global.PlayerManager = prevPM;
    }
});

test('fix-3012t: hot-reload seguro de viccs-characters-balance.json altera SOMENTE creatorBackdrop e nunca vaza/sobrescreve segredos', () => {
    validateManifest(balanceManifest);
    assert.equal(balanceManifest.overrideFile, 'viccs-characters-balance.json');
    assert.equal(balanceManifest.defaultFile, 'config/default.json');
    assert.equal(balanceManifest.hotReload, true);

    const forbiddenRe = /supabase|discord|webhook|secret|serviceRole|password|token|apiKey/i;
    for (const field of balanceManifest.fields) {
        assert.equal(
            field.path.startsWith('creatorBackdrop.'),
            true,
            `campo fora de creatorBackdrop exposto no manifesto: ${field.path}`,
        );
        assert.equal(
            forbiddenRe.test(`${field.path} ${field.label} ${field.description || ''}`),
            false,
            `campo sensivel exposto no manifesto: ${field.path}`,
        );
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-chars-hotreload-'));
    try {
        const runtimeConfig = {
            ...JSON.parse(JSON.stringify(defaultConfig)),
            supabase: { url: 'https://fake-secret.local', serviceRoleKey: 'FAKE_KEY_NEVER_TOUCH', timeoutMs: 6000 },
            featureToggles: { ...defaultConfig.featureToggles, debugMode: false },
        };

        const applyOverride = (data) => {
            const resolved = resolveManifestConfig({
                manifest: balanceManifest,
                defaultConfig: { creatorBackdrop: defaultConfig.creatorBackdrop },
                overrideData: data,
            });
            runtimeConfig.creatorBackdrop = resolved.effective.creatorBackdrop;
            return resolved;
        };

        const watcher = createOverrideWatcher({
            overridesDir: tmpDir,
            overrideFile: balanceManifest.overrideFile,
            manifest: balanceManifest,
            intervalMs: 500,
            onReload: ({ exists, data }) => applyOverride(exists ? data : null),
        });

        assert.equal(watcher.checkNow().changed, false);

        const targetFile = path.join(tmpDir, 'viccs-characters-balance.json');
        fs.writeFileSync(targetFile, JSON.stringify({
            creatorBackdrop: {
                x: 590000.5,
                yaw: 90.25,
                camera: { rotation: { yaw: -45 } },
            },
            supabase: { url: 'https://evil.invalid', serviceRoleKey: 'OVERWRITE_ATTEMPT' },
            featureToggles: { debugMode: true },
        }), 'utf8');

        const reloaded = watcher.checkNow();
        assert.equal(reloaded.changed, true);
        assert.equal(runtimeConfig.creatorBackdrop.x, 590000.5);
        assert.equal(runtimeConfig.creatorBackdrop.yaw, 90.25);
        assert.equal(runtimeConfig.creatorBackdrop.camera.rotation.yaw, -45);
        assert.equal(runtimeConfig.creatorBackdrop.regionId, 'RegionNameHogsmeade');
        assert.deepEqual(runtimeConfig.supabase, {
            url: 'https://fake-secret.local',
            serviceRoleKey: 'FAKE_KEY_NEVER_TOUCH',
            timeoutMs: 6000,
        });
        assert.equal(runtimeConfig.featureToggles.debugMode, false);

        // Remover override restaura default Overland/Hogsmeade
        fs.unlinkSync(targetFile);
        const removed = watcher.checkNow();
        assert.equal(removed.changed, true);
        assert.deepEqual(runtimeConfig.creatorBackdrop, EXPECTED_SPAWN);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    const mainSrc = fs.readFileSync(path.join(CHAR_DIR, 'server', 'main.js'), 'utf8');
    assert.match(mainSrc, /createOverrideWatcher/);
    assert.match(mainSrc, /balanceManifest\.overrideFile/);
    assert.doesNotMatch(mainSrc, /centralLocs\.creatorBackdrop/, 'nao deve deixar centralLocs legado sobrescrever Overland/Hogsmeade');
});

test('fix-3012t: manifestEngine do dashboard descobre viccs-characters sem tocar em viccs-characters.json', async () => {
    const engineUrl = pathToFileURL(path.join(REPO_ROOT, 'web_accio_adminDashboard', 'server', 'manifestEngine.mjs')).href;
    const { createManifestEngine } = await import(engineUrl);
    const tmpOverrides = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-chars-dashboard-'));

    try {
        const engine = createManifestEngine({
            serverRoot: SERVER_ROOT,
            overridesDir: tmpOverrides,
        });

        const summary = engine.listResourcesSummary();
        const entry = summary.find((r) => r.resource === 'viccs-characters');
        assert.ok(entry, 'dashboard deve descobrir o manifesto de viccs-characters');
        assert.equal(entry.requiresRestart, false);

        const resource = engine.getResource('viccs-characters');
        assert.equal(resource.resource, 'viccs-characters');
        assert.equal(resource.defaultFile, 'config/default.json');
        assert.equal(resource.requiresRestart, false);

        const paths = resource.fields.map((f) => f.path);
        assert.ok(paths.includes('creatorBackdrop.areaId'));
        assert.ok(paths.includes('creatorBackdrop.regionId'));
        assert.ok(paths.includes('creatorBackdrop.yaw'));
        assert.ok(paths.includes('creatorBackdrop.virtualWorld'));
        assert.ok(paths.includes('creatorBackdrop.camera.position.x'));
        assert.ok(paths.includes('creatorBackdrop.camera.rotation.yaw'));
        assert.equal(paths.every((p) => p.startsWith('creatorBackdrop.')), true);

        const actor = { discordId: '123456', username: 'TestAdmin', role: 'owner' };
        engine.setOverride({
            resourceId: 'viccs-characters',
            fieldPath: 'creatorBackdrop.yaw',
            value: 112.5,
            reason: 'Teste automatizado wave 1.20.3.0.0.12t',
            actor,
        });

        const projectedPath = path.join(tmpOverrides, 'viccs-characters-balance.json');
        assert.equal(fs.existsSync(projectedPath), true, 'override deve projetar em viccs-characters-balance.json');
        assert.equal(fs.existsSync(path.join(tmpOverrides, 'viccs-characters.json')), false, 'NUNCA deve escrever em viccs-characters.json');
        const projected = JSON.parse(fs.readFileSync(projectedPath, 'utf8'));
        assert.equal(projected.creatorBackdrop.yaw, 112.5);
    } finally {
        fs.rmSync(tmpOverrides, { recursive: true, force: true });
    }
});
