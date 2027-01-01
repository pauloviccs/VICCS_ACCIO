'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const defaultConfig = require('../config/default.json');
const {
    ALL_CAPABILITIES,
    resolveStaffAccess,
    buildCoordinatesPayload,
    buildWallLineTargets,
    formatAdminPlayerRow,
    buildInventoryInspectionView,
    planAdminTeleport,
    parseCoordinatesInput,
    planWaypointTeleport,
    listTeleportDestinations,
    resolveTeleportPreset,
    planWorldTeleportAction,
    describeMapTravelFailure,
    describeFastTravelFailure,
    mergeTeleportPresetsWithLocations,
} = require('../server/service');

test('resolveStaffAccess grants access to mod, moderator, admin, super_admin and bootstrap, denying regular players', () => {
    const rules = defaultConfig.access.roleRules;

    const regular = resolveStaffAccess({
        groups: [{ key: 'student', grade: 1 }],
        roleRules: rules,
    });
    assert.equal(regular.allowed, false);
    assert.deepEqual(regular.capabilities, []);

    const mod = resolveStaffAccess({
        groups: [{ key: 'mod', grade: 1 }],
        roleRules: rules,
    });
    assert.equal(mod.allowed, true);
    assert.equal(mod.roleLabel, 'Moderador');
    assert.ok(mod.capabilities.includes('admin.god'));
    assert.ok(mod.capabilities.includes('admin.noclip'));
    assert.ok(mod.capabilities.includes('admin.walllines'));
    assert.ok(mod.capabilities.includes('admin.coords'));
    assert.ok(mod.capabilities.includes('admin.teleport.to'));
    assert.ok(mod.capabilities.includes('admin.teleport.me'));
    assert.ok(mod.capabilities.includes('admin.teleport.coords'));
    assert.ok(mod.capabilities.includes('admin.teleport.waypoint'));
    assert.ok(mod.capabilities.includes('admin.teleport.maps'));
    assert.ok(mod.capabilities.includes('admin.inspect.inventory'));
    assert.ok(mod.capabilities.includes('admin.revive'));
    assert.ok(mod.capabilities.includes('admin.revive.all'));
    assert.equal(mod.capabilities.includes('admin.builder.manage'), false);

    const admin = resolveStaffAccess({
        groups: [{ key: 'admin', grade: 1 }],
        roleRules: rules,
    });
    assert.equal(admin.allowed, true);
    assert.ok(admin.capabilities.includes('admin.builder.manage'));
    assert.equal(admin.capabilities.length, ALL_CAPABILITIES.length - 1);

    const superAdmin = resolveStaffAccess({
        groups: [{ key: 'super_admin', grade: 1 }],
        roleRules: rules,
    });
    assert.equal(superAdmin.allowed, true);
    assert.equal(superAdmin.capabilities.length, ALL_CAPABILITIES.length);

    const boot = resolveStaffAccess({
        groups: [],
        roleRules: rules,
        isHmpBootstrapped: true,
    });
    assert.equal(boot.allowed, true);
    assert.equal(boot.capabilities.length, ALL_CAPABILITIES.length);
});

test('buildCoordinatesPayload builds all coordinate formats with copyText', () => {
    const payload = buildCoordinatesPayload({
        position: { x: 1234.567, y: -5678.912, z: 310.04 },
        rotation: { yaw: 90.12, pitch: -4.5, roll: 0 },
        location: { areaId: 'Hogwarts', regionId: 'GreatHall', yaw: 90.12 },
        virtualWorld: 2,
        camera: {
            position: { x: 1200, y: -5600, z: 380 },
            rotation: { pitch: -10, yaw: 90, roll: 0 },
        },
        traceHit: {
            position: { x: 1500, y: -5600, z: 320 },
            actor: { name: 'BP_Door_GreatHall' },
        },
    });

    assert.equal(payload.raw.x, 1234.57);
    assert.equal(payload.raw.xm, 12.35);
    assert.equal(payload.raw.areaId, 'Hogwarts');
    assert.equal(payload.raw.virtualWorld, 2);
    assert.equal(payload.entries.length, 9);
    for (const entry of payload.entries) {
        assert.ok(entry.label);
        assert.ok(entry.copyText.length > 0, `expected copyText for ${entry.id}`);
    }
});

test('buildWallLineTargets filters by self, virtualWorld, areaId, maxRangeCm and sorts by distance', () => {
    const targets = buildWallLineTargets({
        actorId: 1,
        actorPos: { x: 0, y: 0, z: 0 },
        actorAreaId: 'Hogwarts',
        actorVirtualWorld: 0,
        maxRangeCm: 5000,
        players: [
            { playerId: 1, nickname: 'Staff', position: { x: 0, y: 0, z: 0 }, areaId: 'Hogwarts', virtualWorld: 0 },
            { playerId: 2, nickname: 'Far', position: { x: 9000, y: 0, z: 0 }, areaId: 'Hogwarts', virtualWorld: 0 },
            { playerId: 3, nickname: 'OtherVW', position: { x: 100, y: 0, z: 0 }, areaId: 'Hogwarts', virtualWorld: 1 },
            { playerId: 4, nickname: 'OtherArea', position: { x: 100, y: 0, z: 0 }, areaId: 'Overland', virtualWorld: 0 },
            { playerId: 5, nickname: 'NearB', characterName: 'Cedrico', house: 'hufflepuff', position: { x: 2000, y: 0, z: 0 }, areaId: 'Hogwarts', virtualWorld: 0 },
            { playerId: 6, nickname: 'NearA', characterName: 'Harry', house: 'gryffindor', position: { x: 500, y: 0, z: 0 }, areaId: 'Hogwarts', virtualWorld: 0 },
        ],
    });

    assert.equal(targets.length, 2);
    assert.equal(targets[0].playerId, 6);
    assert.equal(targets[0].houseLabel, 'Grifinória');
    assert.equal(targets[1].playerId, 5);
    assert.equal(targets[1].distanceMeters, 20);
});

test('planAdminTeleport validates areas, virtual worlds, self-targeting and offsets', () => {
    const actor = { playerId: 10, virtualWorld: 0, areaId: 'Hogwarts', position: { x: 100, y: 200, z: 300 } };
    const target = { playerId: 20, virtualWorld: 0, areaId: 'Hogwarts', position: { x: 1000, y: 2000, z: 500 } };

    const selfErr = planAdminTeleport({ mode: 'me', actor, target: actor });
    assert.equal(selfErr.ok, false);

    const vwErr = planAdminTeleport({ mode: 'to', actor, target: { ...target, virtualWorld: 3 } });
    assert.equal(vwErr.ok, false);

    const areaErr = planAdminTeleport({ mode: 'to', actor, target: { ...target, areaId: 'Overland' } });
    assert.equal(areaErr.ok, false);

    const toPlan = planAdminTeleport({ mode: 'to', actor, target, offset: { x: 100, y: 0, z: 45 } });
    assert.equal(toPlan.ok, true);
    assert.equal(toPlan.mover, 'actor');
    assert.deepEqual(toPlan.destination, { x: 1100, y: 2000, z: 545 });

    const mePlan = planAdminTeleport({ mode: 'me', actor, target, offset: { x: 100, y: 0, z: 45 } });
    assert.equal(mePlan.ok, true);
    assert.equal(mePlan.mover, 'target');
    assert.deepEqual(mePlan.destination, { x: 200, y: 200, z: 345 });
});

test('parseCoordinatesInput and planWaypointTeleport validate JSON, inline text, meters and area mismatches', () => {
    const inline = parseCoordinatesInput('100, -250.5, 310');
    assert.equal(inline.ok, true);
    assert.deepEqual(inline.destination, { x: 100, y: -250.5, z: 310 });

    const fromJson = parseCoordinatesInput('{"position":{"x":12,"y":34,"z":5}}', { inMeters: true });
    assert.equal(fromJson.ok, true);
    assert.deepEqual(fromJson.destination, { x: 1200, y: 3400, z: 500 });

    const bad = parseCoordinatesInput('100, abc, 300');
    assert.equal(bad.ok, false);

    const noWp = planWaypointTeleport({ actorAreaId: 'Hogwarts', waypoint: null });
    assert.equal(noWp.ok, false);

    const wrongArea = planWaypointTeleport({
        actorAreaId: 'Hogwarts',
        waypoint: { x: 500, y: 600, z: 700, areaId: 'Overland', target: null },
    });
    assert.equal(wrongArea.ok, false);

    const okWp = planWaypointTeleport({
        actorAreaId: 'Hogwarts',
        waypoint: { x: 500.25, y: 600.5, z: 700, areaId: 'Hogwarts', target: 'FT_HW_GreatHall' },
    });
    assert.equal(okWp.ok, true);
    assert.equal(okWp.targetLabel, 'FT_HW_GreatHall');
    assert.deepEqual(okWp.destination, { x: 500.25, y: 600.5, z: 700 });
});

test('buildInventoryInspectionView normalizes custom and native inventory items safely', () => {
    const targetRow = formatAdminPlayerRow({
        playerId: 7,
        nickname: 'BruxoTeste',
        character: { id: 88, name: 'Alvo Potter' },
        house: 'gryffindor',
        dead: true,
    });
    assert.equal(targetRow.dead, true);

    const view = buildInventoryInspectionView({
        targetPlayer: targetRow,
        inventoryView: {
            container: { label: 'Mochila', slots: 36, maxWeight: 60 },
            usedSlots: 1,
            weight: 0.5,
            custom: [{ slot: 1, name: 'wiggenweld', label: 'Poção Wiggenweld', category: 'Poções', amount: 3, weight: 0.2 }],
        },
        nativeRows: [
            { itemId: 'Outfit_001_Basic', holder: 'Outfit', count: 1, variation: 'Gryffindor', equipped: true },
        ],
        galleons: 250,
        wand: { wood: 'Azevinho', core: 'Pena de Fênix', length: '11"' },
    });

    assert.equal(view.target.characterName, 'Alvo Potter');
    assert.equal(view.summary.galleons, 250);
    assert.equal(view.custom.length, 1);
    assert.equal(view.native.length, 1);
    assert.equal(view.native[0].equipped, true);
});

test('viccs-admin panel CEF script initializes cleanly with ornaments.js and emits ready', () => {
    const ornamentsCode = fs.readFileSync(path.join(__dirname, '../../viccs-ui/ui/ornaments.js'), 'utf8');
    const panelAppCode = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');

    const makeElement = () => ({
        classList: { add() { }, remove() { }, toggle() { } },
        style: {},
        value: '',
        checked: false,
        textContent: '',
        src: '',
        dataset: {},
        appendChild() { },
        append() { },
        prepend() { },
        replaceWith() { },
        querySelector() { return null; },
        addEventListener() { },
        setAttribute() { },
    });

    const emitted = [];
    const listeners = {};
    const windowObj = {
        addEventListener(name, fn) {
            listeners[name] = fn;
        },
        setTimeout,
        clearTimeout,
    };
    windowObj.window = windowObj;

    const context = {
        window: windowObj,
        document: {
            documentElement: { setAttribute() { } },
            getElementById: () => makeElement(),
            querySelectorAll: () => [],
            createElement: () => makeElement(),
            createElementNS: () => makeElement(),
            body: makeElement(),
        },
        callEvent: (name, payload) => emitted.push({ name, payload }),
        navigator: {},
        setTimeout,
        clearTimeout,
    };
    vm.createContext(context);
    vm.runInContext(ornamentsCode, context);
    windowObj.ViccsOrnaments = context.window.ViccsOrnaments;
    vm.runInContext(panelAppCode, context);

    assert.equal(emitted.some((e) => e.name === 'ready'), true);
    assert.equal(typeof listeners['viccs:admin:open'], 'function');

    // Simula abertura com catálogo completo de teleports
    listeners['viccs:admin:open']({
        detail: {
            house: 'slytherin',
            roleLabel: 'Administrador',
            capabilities: ALL_CAPABILITIES,
            initialTab: 'teleports',
            players: [
                {
                    playerId: 1,
                    nickname: 'StaffTest',
                    characterName: 'StaffTest',
                    characterId: 10,
                    houseLabel: 'Sonserina',
                    areaId: 'Azkaban_Dungeon',
                    virtualWorld: 0,
                    ping: 20,
                    isSelf: true,
                },
            ],
            teleportCatalog: listTeleportDestinations(defaultConfig.teleportCatalog),
        },
    });
});

test('teleportCatalog includes Azkaban, Diagon Alley, Gringotts, dungeons and Return to Hogwarts with valid destinations', () => {
    const catalog = listTeleportDestinations(defaultConfig.teleportCatalog);
    assert.ok(catalog.length >= 30, `Expected at least 30 verified destinations, got ${catalog.length}`);

    const ids = new Set(catalog.map((c) => c.id));
    assert.equal(ids.size, catalog.length, 'Catalog IDs must be unique');

    for (const reqId of [
        'hogwarts-courtyard',
        'azkaban',
        'diagon-alley',
        'intro-gringotts',
        'intro-vault',
        'intro-cliffside',
        'sanctuary-ror',
        'deathly-hallows',
        'haunted-shop',
        'hogwarts-dungeon-02',
        'restricted-library',
        'percival-tower-dungeon',
        'sanctum-cavern-2',
        'pensieve-tomb-1',
        'pensieve-tomb-2',
        'one-eyed-witch',
        'gobmine-06',
        'gobmine-07',
        'cairn-dungeon-08',
        'combat-challenge-cave',
    ]) {
        assert.ok(ids.has(reqId), `Missing expected teleport preset: ${reqId}`);
    }

    const azkaban = resolveTeleportPreset(catalog, 'azkaban');
    assert.equal(azkaban.map, '/Game/Environment/Azkaban/Maps/Azkaban_Dungeon');

    const diagon = resolveTeleportPreset(catalog, 'beco diagonal');
    assert.equal(diagon.id, 'diagon-alley');
    assert.equal(diagon.map, '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap');
    assert.equal(diagon.requiresMod?.id, '1520949');

    const gringotts = resolveTeleportPreset(catalog, 'gringotes');
    assert.equal(gringotts.method, 'place');
    assert.equal(gringotts.place, 'intro.gringotts');

    const hogwarts = resolveTeleportPreset(catalog, 'voltar para hogwarts');
    assert.equal(hogwarts.id, 'hogwarts-courtyard');
    assert.equal(hogwarts.isReturnHome, true);
    assert.deepEqual(hogwarts.position, { x: 366784, y: -461527, z: -82610 });
});

test('planWorldTeleportAction routes same-map via teleport, cross-map via travelToMap/travelToPlace, and explains errors cleanly', () => {
    const catalog = listTeleportDestinations(defaultConfig.teleportCatalog);
    const hogwarts = resolveTeleportPreset(catalog, 'hogwarts-courtyard');
    const azkaban = resolveTeleportPreset(catalog, 'azkaban');
    const diagon = resolveTeleportPreset(catalog, 'diagon-alley');
    const gringotts = resolveTeleportPreset(catalog, 'intro-gringotts');
    const hallows = resolveTeleportPreset(catalog, 'deathly-hallows');

    // Retornar para Hogwarts estando já em Overland usa player.teleport instantâneo
    const sameAreaReturn = planWorldTeleportAction({ preset: hogwarts, targetAreaId: 'Overland' });
    assert.equal(sameAreaReturn.ok, true);
    assert.equal(sameAreaReturn.mode, 'teleport');
    assert.deepEqual(sameAreaReturn.destination, { x: 366784, y: -461527, z: -82610 });
    assert.equal(sameAreaReturn.yaw, -130);

    // Retornar para Hogwarts estando em Azkaban ou Beco Diagonal usa travelToMap
    const crossAreaReturn = planWorldTeleportAction({ preset: hogwarts, targetAreaId: 'Azkaban_Dungeon' });
    assert.equal(crossAreaReturn.ok, true);
    assert.equal(crossAreaReturn.mode, 'map');
    assert.equal(crossAreaReturn.map, '/Game/Levels/Overland/Overland');
    assert.deepEqual(crossAreaReturn.options.position, { x: 366784, y: -461527, z: -82610 });
    assert.equal(crossAreaReturn.options.yaw, -130);

    // Azkaban usa PlayerStart oficial sem sobrescrever position NEM enviar yaw órfão
    const toAzkaban = planWorldTeleportAction({ preset: azkaban, targetAreaId: 'Overland' });
    assert.equal(toAzkaban.ok, true);
    assert.equal(toAzkaban.mode, 'map');
    assert.equal(toAzkaban.map, '/Game/Environment/Azkaban/Maps/Azkaban_Dungeon');
    assert.equal(toAzkaban.options.position, undefined);
    assert.equal(toAzkaban.options.yaw, undefined);
    assert.equal('yaw' in toAzkaban.options, false);

    // Beco Diagonal também não pode enviar options.yaw após dupla normalização
    const toDiagon = planWorldTeleportAction({ preset: diagon, targetAreaId: 'Overland' });
    assert.equal(toDiagon.ok, true);
    assert.equal(toDiagon.mode, 'map');
    assert.equal(toDiagon.options.position, undefined);
    assert.equal('yaw' in toDiagon.options, false);

    // Nenhum preset com usePlayerStart ou method='map' pode vazar yaw sem position ou exceder 8 levels
    for (const entry of catalog) {
        assert.ok(entry.levels.length <= 8, `${entry.id} excede limite de 8 levels`);
        if (entry.method === 'map') {
            const p = planWorldTeleportAction({ preset: entry, targetAreaId: '__other__' });
            assert.equal(p.ok, true, `${entry.id} falhou no planejamento`);
            if ('yaw' in p.options) {
                assert.ok(p.options.position, `${entry.id} enviou options.yaw sem options.position`);
            }
        }
    }

    // Gringotes usa travelToPlace oficial
    const toGringotts = planWorldTeleportAction({ preset: gringotts, targetAreaId: 'Overland' });
    assert.equal(toGringotts.ok, true);
    assert.equal(toGringotts.mode, 'place');
    assert.equal(toGringotts.place, 'intro.gringotts');

    // Relíquias da Morte usa travelToMap + coordenadas exatas + subníveis
    const toHallows = planWorldTeleportAction({ preset: hallows, targetAreaId: 'Overland' });
    assert.equal(toHallows.ok, true);
    assert.equal(toHallows.mode, 'map');
    assert.deepEqual(toHallows.options.position, { x: 41133.16, y: 31640.98, z: 2374.7 });
    assert.equal(toHallows.options.yaw, 155.98);
    assert.ok(Array.isArray(toHallows.options.levels) && toHallows.options.levels.length >= 1);

    // Mensagens claras caso falte mod ou falhe viagem
    const modMsg = describeMapTravelFailure(3, diagon);
    assert.match(modMsg, /1520949/);
    assert.match(describeFastTravelFailure(2), /bloqueada/i);
});

test('Admin panel exposes character creation reset capability and 2-step UI confirmation without window.confirm', () => {
    assert.ok(ALL_CAPABILITIES.includes('admin.characters.resetCreation'));
    const adminAccess = resolveStaffAccess({
        groups: [{ key: 'admin', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    assert.ok(adminAccess.capabilities.includes('admin.characters.resetCreation'));

    const panelJs = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    const panelCss = fs.readFileSync(path.join(__dirname, '../ui/panel/styles.css'), 'utf8');
    const adminMain = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');

    assert.match(panelJs, /admin\.characters\.resetCreation/);
    assert.match(panelJs, /Reiniciar Criação/);
    assert.match(panelJs, /Confirmar Reset\?/);
    assert.match(panelJs, /action:\s*'reset-character-creation'/);
    assert.doesNotMatch(panelJs, /confirm\(/);
    assert.match(panelCss, /\.btn-warning\.confirming/);
    assert.match(adminMain, /reset-character-creation/);
    assert.match(adminMain, /resetPlayerCharacterCreation/);
});

test('mergeTeleportPresetsWithLocations updates Diagon Alley and adds Hogsmeade Station from central viccs-locations.json', () => {
    const centralLocs = require('../../../data/viccs-locations.json');
    const merged = mergeTeleportPresetsWithLocations(defaultConfig.teleportCatalog, centralLocs);
    const diagon = resolveTeleportPreset(merged, 'diagon-alley');
    const station = resolveTeleportPreset(merged, 'hogsmeade-station');

    assert.equal(diagon.usePlayerStart, false);
    assert.deepEqual(diagon.position, centralLocs.spawns.londonDiagonAlley.position);
    assert.equal(diagon.yaw, centralLocs.spawns.londonDiagonAlley.yaw);
    assert.equal(station.areaId, 'Overland');
    assert.deepEqual(station.position, centralLocs.spawns.hogsmeadeStation.position);
});

test('1.62.1.0.0.5f Admin coords tab exposes Copiar Todas and Diagon Alley presets from beco_diagonal', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelJs = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    const centralLocs = require('../../../data/viccs-locations.json');

    assert.match(panelHtml, /id="btn-copy-all-coords"/);
    assert.match(panelJs, /formatAllCoordsCopyText/);
    assert.match(panelJs, /btn-copy-all-coords/);

    const merged = mergeTeleportPresetsWithLocations(defaultConfig.teleportCatalog, centralLocs);
    for (const presetId of ['diagon-banco-gringotts', 'diagon-ollivanders', 'diagon-potages', 'diagon-flourish-blotts', 'diagon-malkin', 'diagon-vassouras']) {
        const preset = resolveTeleportPreset(merged, presetId);
        assert.ok(preset, `Missing Diagon preset ${presetId}`);
        assert.equal(preset.areaId, 'Sil_LondonDungeon_DungeonMap');
    }
    // Preserva compatibilidade com busca 'gringotes' -> 'intro-gringotts'
    assert.equal(resolveTeleportPreset(merged, 'gringotes').id, 'intro-gringotts');
});

test('Admin F4 panel exposes test-ollivanders-wand button and server trigger with audit and skipMinigame toggle', () => {
    assert.ok(ALL_CAPABILITIES.includes('admin.quests.testWand'));
    const adminAccess = resolveStaffAccess({
        groups: [{ key: 'admin', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    assert.ok(adminAccess.capabilities.includes('admin.quests.testWand'));

    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');

    assert.ok(panelHtml.includes('data-cap="admin.quests.testWand"'));
    assert.ok(panelHtml.includes('id="btn-test-wand-ceremony"'));
    assert.ok(panelHtml.includes('id="sel-test-wand-target"'));
    assert.ok(panelHtml.includes('id="chk-test-wand-skip"'));

    assert.ok(panelApp.includes("action: 'test-ollivanders-wand'"));
    assert.ok(serverSrc.includes('triggerOllivandersWandTest'));
    assert.ok(serverSrc.includes("action === 'test-ollivanders-wand'"));
    assert.ok(serverSrc.includes('triggerTestWandFlow'));
    assert.ok(serverSrc.includes('admin.quests.test_wand'));
});

test('1.64.1.0.0.6b Painel ADM F4 expoe botao exclusivo Staff para Menu Padrao HL (F10)', () => {
    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    const adminClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    assert.ok(panelHtml.includes('id="btn-toggle-native-menu"'));
    assert.ok(panelHtml.includes('Menu Padrão · Hogwarts Legacy'));
    assert.ok(panelApp.includes("send('nativeSettings')"));
    assert.ok(adminClient.includes("Web.on(panelView, 'nativeSettings'") && adminClient.includes('viccs:ui:nativeMenu:toggle'));
});

test('1.64.1.0.0.6e Painel F4 suporta alteracao de cargo em tempo real com hierarquia e re-sync Supabase', () => {
    const { evaluateRoleChangePermission, ROLE_OPTIONS } = require('../server/service');
    assert.ok(ALL_CAPABILITIES.includes('admin.roles.manage'));
    assert.ok(ROLE_OPTIONS.some((r) => r.key === 'super_admin' && r.isStaff === true));

    const adminAccess = resolveStaffAccess({
        groups: [{ key: 'admin', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    const superAccess = resolveStaffAccess({
        groups: [{ key: 'super_admin', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    const modAccess = resolveStaffAccess({
        groups: [{ key: 'mod', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });

    assert.equal(adminAccess.capabilities.includes('admin.roles.manage'), true);
    assert.equal(superAccess.capabilities.includes('admin.roles.manage'), true);
    assert.equal(superAccess.roleKey, 'super_admin');
    assert.equal(modAccess.capabilities.includes('admin.roles.manage'), false);

    assert.equal(evaluateRoleChangePermission({
        actorRoleKey: 'super_admin',
        targetRoleKey: 'student',
        nextRoleKey: 'admin',
        isSelf: false,
    }).ok, true);

    assert.equal(evaluateRoleChangePermission({
        actorRoleKey: 'admin',
        targetRoleKey: 'student',
        nextRoleKey: 'super_admin',
        isSelf: false,
    }).ok, false);

    assert.equal(evaluateRoleChangePermission({
        actorRoleKey: 'admin',
        targetRoleKey: 'student',
        nextRoleKey: 'mod',
        isSelf: false,
    }).ok, true);

    assert.equal(evaluateRoleChangePermission({
        actorRoleKey: 'super_admin',
        targetRoleKey: 'super_admin',
        nextRoleKey: 'user',
        isSelf: true,
    }).ok, false);

    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    const panelCss = fs.readFileSync(path.join(__dirname, '../ui/panel/styles.css'), 'utf8');
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');

    assert.match(panelApp, /admin\.roles\.manage/);
    assert.match(panelApp, /Aplicar Cargo/);
    assert.match(panelApp, /action:\s*'set-player-role'/);
    assert.match(panelCss, /\.role-assign-group/);
    assert.match(serverSrc, /changeTargetPlayerRole/);
    assert.match(serverSrc, /ViccsCore\?\.roles\?\.syncPlayerRole/);
    assert.match(serverSrc, /viccs:roles:changed/);
});

test('1.64.1.0.0.6f Admin F4 exposes spells management modal for teaching and revoking player spells including self', () => {
    const { buildAdminSpellCatalog } = require('../server/service');
    assert.ok(ALL_CAPABILITIES.includes('admin.spells.manage'));

    const adminAccess = resolveStaffAccess({
        groups: [{ key: 'admin', grade: 1 }],
        roleRules: defaultConfig.access.roleRules,
    });
    assert.ok(adminAccess.capabilities.includes('admin.spells.manage'));

    const catalog = buildAdminSpellCatalog({
        viccsCatalog: [
            { id: 'Lumos', name: 'Lumos', category: 'Utilitária', manaCost: 3, cooldownSeconds: 4 },
        ],
        hmpCatalog: [
            { name: 'Lumos', lockId: 'Spell_Lumos' },
            { name: 'AvadaKedavra', lockId: 'Spell_AvadaKedavra' },
            { name: 'FinisherFireStorm', lockId: 'Spell_FinisherFireStorm' },
        ],
    });
    assert.ok(catalog.some((s) => s.id === 'Lumos' && s.manaCost === 3));
    assert.ok(catalog.some((s) => s.id === 'AvadaKedavra' && s.category === 'Imperdoáveis'));
    assert.equal(catalog.some((s) => s.id === 'FinisherFireStorm'), false);

    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    const panelCss = fs.readFileSync(path.join(__dirname, '../ui/panel/styles.css'), 'utf8');
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    assert.match(panelHtml, /id="spells-modal-backdrop"/);
    assert.match(panelHtml, /id="sel-spells-target"/);
    assert.match(panelHtml, /id="spells-modal-grid"/);
    assert.match(panelApp, /Ensinar Feitiço/);
    assert.match(panelApp, /Remover Acesso/);
    assert.match(panelApp, /action:\s*'manage-player-spell'/);
    assert.match(panelCss, /\.spells-modal-grid/);
    assert.match(panelCss, /\.spell-admin-card\.is-learned/);
    assert.match(serverSrc, /managePlayerSpellForAdmin/);
    assert.match(clientSrc, /Events\.on\('viccs:admin:playerSpells'/);
});

test('1.64.1.0.0.6g Admin spell catalog preserves valid PNG icons on disk for all 39 spells', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { buildAdminSpellCatalog } = require('../server/service');
    const viccsSpellsCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../viccs-spells/config/default.json'), 'utf8'));
    const hmpSpells = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../data/hmp-spells.json'), 'utf8'));
    const hmpCatalog = (hmpSpells.customSpells || []).map((s) => ({ name: s.name, lockId: s.lockId }));
    const catalog = buildAdminSpellCatalog({
        viccsCatalog: viccsSpellsCfg.catalog,
        hmpCatalog,
    });
    const assetsRoot = path.join(__dirname, '../../');

    assert.ok(catalog.length >= 39);
    for (const s of viccsSpellsCfg.catalog) {
        const entry = catalog.find((c) => c.id === s.id);
        assert.ok(entry, `missing admin entry for ${s.id}`);
        assert.ok(entry.icon && entry.icon.startsWith('fw://resources/viccs-ui/ui/assets/hl/spells/'), `missing icon in admin catalog for ${s.id}`);
        const relPath = entry.icon.replace(/^fw:\/\/resources\//, '');
        assert.ok(fs.existsSync(path.join(assetsRoot, relPath)), `missing icon asset on disk for ${s.id}: ${entry.icon}`);
    }
});

test('1.64.1.0.0.6j Polyzone button in F4 is restricted strictly to super_admin and bootstrap', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { resolveStaffAccess } = require('../server/service');
    const cfg = require('../config/default.json');

    const adminRes = resolveStaffAccess({
        groups: [{ key: 'admin', grade: 1 }],
        roleRules: cfg.access.roleRules,
    });
    assert.equal(adminRes.allowed, true);
    assert.equal(adminRes.roleKey, 'admin');
    assert.equal(adminRes.capabilities.includes('admin.zones.manage'), false);

    const superRes = resolveStaffAccess({
        groups: [{ key: 'super_admin', grade: 1 }],
        roleRules: cfg.access.roleRules,
    });
    assert.equal(superRes.allowed, true);
    assert.equal(superRes.roleKey, 'super_admin');
    assert.equal(superRes.capabilities.includes('admin.zones.manage'), true);

    const bootRes = resolveStaffAccess({ isHmpBootstrapped: true, roleRules: cfg.access.roleRules });
    assert.equal(bootRes.capabilities.includes('admin.zones.manage'), true);

    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    const serverMain = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');

    assert.match(panelHtml, /id="card-polyzone-super"/);
    assert.match(panelHtml, /id="btn-open-polyzone"/);
    assert.match(panelApp, /action:\s*'open-polyzone'/);
    assert.match(serverMain, /action === 'open-polyzone'/);
});

test('1.64.1.0.0.6p Builder F4 PIN gate usa hashes scrypt sem segredo em texto plano, valida pedidos pessoais e lista Super Admin', async () => {
    const os = require('node:os');
    const fs = require('node:fs');
    const path = require('node:path');
    const cfg = require('../config/default.json');
    const {
        normalizeBuilderPin,
        hashBuilderPasscode,
        verifyHashedBuilderPasscode,
        verifyBuilderPasscode,
        buildBuilderAccessRequestRecord,
    } = require('../server/service');
    const { createBuilderGateStore } = require('../server/builder-gate');

    assert.ok(Array.isArray(cfg.builderAccess?.passcodes));
    assert.equal(cfg.builderAccess.passcodes.length, 0, 'default.json nao deve conter passcodes em texto plano');
    assert.ok(Array.isArray(cfg.builderAccess?.passcodeHashes));

    const serverMainSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const defaultCfgRaw = fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8');
    for (const leaked of ['8827', '4913', '7364']) {
        assert.equal(defaultCfgRaw.includes(leaked), false, `default.json vazou PIN ${leaked}`);
        assert.equal(serverMainSrc.includes(leaked), false, `server/main.js vazou PIN ${leaked}`);
    }

    assert.equal(normalizeBuilderPin('8827', 4), '8827');
    assert.equal(normalizeBuilderPin('12a4', 4), '');
    assert.equal(normalizeBuilderPin('12345', 4), '');

    const hashedPin = hashBuilderPasscode('8827', null, 4);
    assert.match(hashedPin, /^scrypt:[a-f0-9]{32}:[a-f0-9]{64}$/);
    assert.equal(verifyHashedBuilderPasscode('8827', hashedPin), true);
    assert.equal(verifyHashedBuilderPasscode('0000', hashedPin), false);

    const okHash = verifyBuilderPasscode({
        pin: '8827',
        configuredPasscodes: [],
        configuredPasscodeHashes: [hashedPin],
        approvedPersonalPins: [],
    });
    assert.equal(okHash.ok, true);
    assert.equal(okHash.source, 'config_hash');

    const okMaster = verifyBuilderPasscode({
        pin: '8827',
        configuredPasscodes: ['8827'],
        approvedPersonalPins: [],
    });
    assert.equal(okMaster.ok, true);
    assert.equal(okMaster.source, 'config_passcode');

    const denied = verifyBuilderPasscode({
        pin: '0000',
        configuredPasscodes: cfg.builderAccess.passcodes,
        configuredPasscodeHashes: [hashedPin],
        approvedPersonalPins: [],
    });
    assert.equal(denied.ok, false);

    const tmpFile = path.join(os.tmpdir(), `viccs-builder-req-${Date.now()}.json`);
    const store = createBuilderGateStore({ mysql: null, fallbackPath: tmpFile });
    await store.init();

    const built = buildBuilderAccessRequestRecord({
        playerId: 7,
        accountId: 42,
        accountName: 'ModTeste',
        characterId: 109,
        characterName: 'Arthur Pendelton',
        houseLabel: 'Ravenclaw',
        roleKey: 'mod',
        roleLabel: 'Moderador',
        requestedPin: '3591',
        reason: 'Decorar a biblioteca',
    });
    assert.equal(built.ok, true);
    const created = await store.submitRequest(built.record);
    assert.equal(created.status, 'pending');
    assert.equal(created.requestedPin, '3591');
    assert.equal(created.characterName, 'Arthur Pendelton');
    assert.equal(created.accountId, 42);

    let pinsBefore = await store.listApprovedPinsForActor({ characterId: 109, accountId: 42, accountName: 'ModTeste' });
    assert.deepEqual(pinsBefore, []);

    const reviewed = await store.reviewRequest(created.id, 'approved', 'SuperAdmin');
    assert.equal(reviewed.status, 'approved');

    const pinsAfter = await store.listApprovedPinsForActor({ characterId: 109, accountId: 42, accountName: 'ModTeste' });
    assert.deepEqual(pinsAfter, ['3591']);

    const okPersonal = verifyBuilderPasscode({
        pin: '3591',
        configuredPasscodes: cfg.builderAccess.passcodes,
        approvedPersonalPins: pinsAfter,
    });
    assert.equal(okPersonal.ok, true);
    assert.equal(okPersonal.source, 'approved_request');

    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    assert.match(panelHtml, /id="builder-gate-modal-backdrop"/);
    assert.match(panelHtml, /id="card-builder-requests-super"/);
    assert.match(panelHtml, /id="inp-builder-req-pin"/);
    assert.match(panelApp, /action:\s*'unlock-builder'/);
    assert.match(panelApp, /action:\s*'request-builder-access'/);
    assert.match(panelApp, /action:\s*'review-builder-request'/);

    try { fs.unlinkSync(tmpFile); } catch (_) {}
});






test('1.64.1.0.0.6r viccs-admin: Noclip oculta localmente por padrao e integra ViccsCore.noclip', () => {
    const cfg = require('../config/default.json');
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.equal(cfg.noclip.hideFromPlayers, true);
    assert.equal(cfg.noclip.hideLocal, true);
    assert.match(serverSrc, /ViccsCore\??\.noclip\??\.enter/);
    assert.match(serverSrc, /ViccsCore\??\.noclip\??\.exit/);
    assert.match(clientSrc, /viccs:core:noclipLanded/);
});

test('1.17.4.0.0.7e viccs-admin: painel Gringottes lista personagens ativos (nao deletados) e valida creditos/debitos', () => {
    const cfg = require('../config/default.json');
    const {
        ALL_CAPABILITIES,
        validateGringottsOperation,
        formatGringottsCharacterRow,
    } = require('../server/service');

    assert.ok(ALL_CAPABILITIES.includes('admin.gringotts.manage'));
    const modRule = cfg.access.roleRules.find((r) => r.group === 'mod');
    assert.ok(modRule.capabilities.includes('admin.gringotts.manage'));

    const creditOk = validateGringottsOperation({ operation: 'credit', amount: 250, currentBalance: 10 });
    assert.equal(creditOk.ok, true);
    assert.equal(creditOk.operation, 'credit');
    assert.equal(creditOk.amount, 250);

    const debitInsufficient = validateGringottsOperation({ operation: 'debit', amount: 50, currentBalance: 20 });
    assert.equal(debitInsufficient.ok, false);
    assert.match(debitInsufficient.reason, /Saldo insuficiente/);

    const row = formatGringottsCharacterRow({
        characterId: 77,
        accountId: 12,
        slot: 1,
        name: 'Cedrico Test',
        house: 'hufflepuff',
        balance: 340,
        bankAccountId: 5,
        online: true,
        playerId: 3,
    });
    assert.equal(row.houseLabel, 'Lufa-Lufa');
    assert.equal(row.bankAccountNumber, 'GRG-000005');
    assert.equal(row.online, true);

    const mainSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    assert.match(mainSrc, /deleted_at IS NULL[\s\S]*status = 'active'/);
    assert.match(mainSrc, /action === 'gringotts-give'/);
    assert.match(panelHtml, /data-tab="gringotts"/);
    assert.match(panelHtml, /id="sel-gringotts-character"/);
    assert.match(panelApp, /ViccsOrnaments\??\.enhanceSelects\?\.\(document\)/);
    assert.match(panelApp, /action:\s*'gringotts-take'/);
});

test('1.17.4.0.0.7l Admin F4 Blips store validates, persists in DB+JSON, syncs safe hmp-blips icons, and broadcasts updates', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const os = require('node:os');
    const { createBlipsStore, normalizeMapBlipInput } = require('../server/blips-store');

    const bad = normalizeMapBlipInput({ label: 'A', x: 'abc', y: 0 });
    assert.equal(bad.ok, false);

    const tmpFile = path.join(os.tmpdir(), `viccs-admin-blips-test-${Date.now()}.json`);
    const queries = [];
    const fakeDbRows = [];
    const fakeMysql = {
        migrate: async (_ns, migrations) => {
            for (const m of migrations) {
                assert.ok(typeof m.name === 'string' && m.name.trim().length > 0 && m.name.length <= 128, 'Migration precisa de name valido <= 128 chars para hmp-mysql');
                assert.ok(Array.isArray(m.statements) && m.statements.length > 0, 'Migration precisa de statements[] para hmp-mysql (nao up())');
                for (const sql of m.statements) {
                    assert.equal(typeof sql, 'string');
                    queries.push(sql);
                }
            }
        },
        query: async (sql, params = []) => {
            queries.push(sql);
            if (sql.startsWith('SELECT * FROM viccs_map_blips')) return fakeDbRows;
            return [];
        },
    };
    const upsertedMarkers = [];
    const removedMarkers = [];
    const broadcastPayloads = [];

    const store = createBlipsStore({
        getMysql: () => fakeMysql,
        getBlipsApi: () => ({
            markers: {
                upsert: async (m) => { upsertedMarkers.push(m); },
                remove: async (id) => { removedMarkers.push(id); },
            },
        }),
        eventsRef: { emit: (ev, payload) => { if (ev === 'viccs:map:customBlipsUpdated') broadcastPayloads.push(payload); } },
        listOnlinePlayers: () => [],
        isStaffPlayer: async () => true,
        dataFilePath: tmpFile,
        logger: { warn: () => {} },
    });

    await store.init();
    assert.ok(queries.some((q) => q.includes('CREATE TABLE IF NOT EXISTS viccs_map_blips')));

    const saved = await store.upsert({
        id: 'duel_arena',
        label: 'Arena de Duelos',
        description: 'Torneio aberto',
        icon: 'danger',
        color: '#ef4444',
        areaId: 'Overland',
        x: 371000,
        y: -454000,
        z: -84000,
        radiusCm: 3500,
        audience: 'house:slytherin',
    }, 'AdminTeste');

    assert.equal(saved.ok, true);
    assert.equal(store.list().length, 1);
    assert.ok(fs.existsSync(tmpFile));
    assert.ok(upsertedMarkers.length >= 1);
    assert.equal(upsertedMarkers[upsertedMarkers.length - 1].icon, 'UI_T_MiniMap_Waypoint', 'Native hmp-blips icon must always be safe');
    assert.ok(broadcastPayloads.some((p) => Array.isArray(p?.blips) && p.blips.some((b) => b.id === 'duel_arena' && b.radiusCm === 3500)));

    const del = await store.remove('duel_arena');
    assert.equal(del.ok, true);
    assert.equal(store.list().length, 0);
    assert.ok(removedMarkers.includes('admin_blip_duel_arena'));
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);

    const panelHtml = fs.readFileSync(path.join(__dirname, '../ui/panel/index.html'), 'utf8');
    const panelCss = fs.readFileSync(path.join(__dirname, '../ui/panel/styles.css'), 'utf8');
    const panelApp = fs.readFileSync(path.join(__dirname, '../ui/panel/app.js'), 'utf8');
    assert.match(panelHtml, /data-tab="blips"/);
    assert.match(panelHtml, /id="tab-blips"/);
    assert.equal(panelCss.includes('backdrop-filter'), false);
    assert.match(panelApp, /action:\s*'blips-save'/);
    assert.equal(saved.blip.category, 'danger');
    assert.ok(panelApp.includes('resolveBlipIconImageUrl'));
});

test('logs/65: admin.school.manage liberada para super_admin, admin e bootstrap; recusada para mod e jogador comum', () => {
    const defaultAdminConfig = require('../config/default.json');
    const roleRules = defaultAdminConfig.access.roleRules;

    const superAdmin = resolveStaffAccess({ groups: [{ key: 'super_admin', grade: 1 }], roleRules });
    assert.equal(superAdmin.allowed, true);
    assert.ok(superAdmin.capabilities.includes('admin.school.manage'), 'super_admin precisa ter admin.school.manage');

    const admin = resolveStaffAccess({ groups: [{ key: 'admin', grade: 1 }], roleRules });
    assert.equal(admin.allowed, true);
    assert.ok(admin.capabilities.includes('admin.school.manage'), 'admin precisa ter admin.school.manage');

    const bootstrap = resolveStaffAccess({ groups: [], roleRules, isHmpBootstrapped: true });
    assert.equal(bootstrap.allowed, true);
    assert.ok(bootstrap.capabilities.includes('admin.school.manage'), 'bootstrap precisa ter admin.school.manage');

    const mod = resolveStaffAccess({ groups: [{ key: 'mod', grade: 1 }], roleRules });
    assert.equal(mod.allowed, true);
    assert.equal(mod.capabilities.includes('admin.school.manage'), false, 'mod não deve ter admin.school.manage');

    const regular = resolveStaffAccess({ groups: [{ key: 'student', grade: 1 }], roleRules });
    assert.equal(regular.allowed, false);
    assert.equal(regular.capabilities.includes('admin.school.manage'), false);
});

test('logs/65: aba Blips do Mapa possui contenção de grade, min-width: 0 e sem CSS solto', () => {
    const panelCss = fs.readFileSync(path.join(__dirname, '../ui/panel/styles.css'), 'utf8');
    assert.ok(panelCss.includes('.blips-grid'), 'deve definir .blips-grid');
    assert.ok(panelCss.includes('.blips-form-fields .tp-field'), 'deve estilizar .tp-field dentro de blips');
    assert.ok(panelCss.includes('min-width: 0'), 'deve proteger filhos do grid contra overflow');
    assert.equal(/\.spells-modal-footer\s*\{[^}]*\}\s*flex-wrap:/m.test(panelCss), false, 'não deve haver CSS solto após .spells-modal-footer');
    assert.equal(panelCss.includes('backdrop-filter'), false);
});
