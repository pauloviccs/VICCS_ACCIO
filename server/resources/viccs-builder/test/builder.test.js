// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Builder Automated Unit & Integration Tests
// Arquivo: test/builder.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const defaultConfig = require('../config/default.json');
const GizmoMath = require('../shared/gizmo-math');
const {
    normalizePropInput,
    normalizeNpcInput,
    normalizeDialogueInput,
    validateDialogueGraph,
    resolveTemplateText,
} = require('../shared/validation');
const { BuilderSpatialIndex } = require('../shared/spatial-index');
const { checkBuilderAccess } = require('../server/access');
const { createRewardService } = require('../server/rewards');
const { createDialogueService } = require('../server/dialogues');
const { createWorldStreamer } = require('../server/world-streamer');
const { createPropService } = require('../server/props');

test('GizmoMath: projectWorldToScreen projects forward point and rejects behind-camera points', () => {
    const cam = { position: { x: 0, y: 0, z: 100 }, pitch: 0, yaw: 0, roll: 0, fov: 75 };
    const front = GizmoMath.projectWorldToScreen({ x: 500, y: 0, z: 100 }, cam, 1920, 1080);
    assert.equal(front.visible, true);
    assert.equal(front.behind, false);
    assert.ok(Math.abs(front.x - 960) < 1);
    assert.ok(Math.abs(front.y - 540) < 1);

    const behind = GizmoMath.projectWorldToScreen({ x: -200, y: 0, z: 100 }, cam, 1920, 1080);
    assert.equal(behind.visible, false);
    assert.equal(behind.behind, true);
});

test('GizmoMath: rayLineClosestParam, rayPlaneIntersection, rotation angle and snap work accurately', () => {
    const param = GizmoMath.rayLineClosestParam(
        { x: 150, y: -300, z: 200 },
        { x: 0, y: 1, z: 0 },
        { x: 0, y: 0, z: 200 },
        { x: 1, y: 0, z: 0 },
    );
    assert.ok(Math.abs(param - 150) < 0.01);

    const hit = GizmoMath.rayPlaneIntersection(
        { x: 0, y: 0, z: 500 },
        { x: 0, y: 0, z: -1 },
        { x: 0, y: 0, z: 100 },
        { x: 0, y: 0, z: 1 },
    );
    assert.deepEqual(hit, { x: 0, y: 0, z: 100 });

    const deg = GizmoMath.signedAngleAroundAxis(
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 1, z: 0 },
        { x: 0, y: 0, z: 1 },
    );
    assert.ok(Math.abs(deg - 90) < 0.01);

    assert.equal(GizmoMath.snapValue(137, 25), 125);
    assert.equal(GizmoMath.pickGizmoHandle(102, 200, [
        { id: 'axis_x', kind: 'axis', points: [{ x: 100, y: 100 }, { x: 100, y: 300 }] },
    ], 12), 'axis_x');
});

test('Validation: normalizePropInput enforces /Game paths, scale bounds and valid coordinates', () => {
    const catalogMap = new Map([
        ['chest_a', { id: 'chest_a', model: '/Game/Environment/Hogwarts/Meshes/Containers/Hogwarts/BP_Container_HW_Chest_A.BP_Container_HW_Chest_A_C', validated: true }],
    ]);

    const ok = normalizePropInput({
        catalogId: 'chest_a',
        position: { x: 100, y: 200, z: 300 },
        rotation: { yaw: 450 },
        scale: { x: 25, y: 0.01, z: 2 },
    }, { config: defaultConfig, catalogMap, actorName: 'AdminTester' });

    assert.equal(ok.ok, true);
    assert.equal(ok.value.rotation.yaw, 90);
    assert.equal(ok.value.scale.x, defaultConfig.limits.maxScale);
    assert.equal(ok.value.scale.y, defaultConfig.limits.minScale);

    const badPos = normalizePropInput({
        catalogId: 'chest_a',
        position: { x: NaN, y: 0, z: 0 },
    }, { config: defaultConfig, catalogMap });
    assert.equal(badPos.ok, false);

    const badModel = normalizePropInput({
        model: 'relative/path/mesh',
        position: { x: 0, y: 0, z: 0 },
    }, { config: defaultConfig });
    assert.equal(badModel.ok, false);
});

test('Validation: normalizeNpcInput & normalizeDialogueInput validate graphs and resolve templates', () => {
    const npc = normalizeNpcInput({
        npcId: 'prof_fig_lobby',
        name: 'Prof. Fig',
        engine: 'human',
        modelId: 'EleazarFig',
        position: { x: 10, y: 20, z: 30 },
        animations: {
            mode: 'sequence',
            items: [
                { id: 'idle1', clip: '/Game/Animation/Human/Hu_Idle.Hu_Idle', loop: true },
            ],
        },
    }, { config: defaultConfig });
    assert.equal(npc.ok, true);
    assert.equal(npc.value.animations.items.length, 1);

    const brokenGraph = validateDialogueGraph({
        start: 'n1',
        nodes: {
            n1: {
                text: 'Oi',
                options: [{ id: 'o1', label: 'Ir', next: 'n_missing', end: false }],
            },
        },
    });
    assert.equal(brokenGraph.ok, false);

    const dlg = normalizeDialogueInput({
        dialogueId: 'dlg_teste',
        label: 'Teste',
        start: 'n1',
        nodes: {
            n1: { text: 'Olá {player.name} da {player.house}!', options: [{ id: 'o1', label: 'Oi', next: 'n2' }] },
            n2: { text: 'Adeus!', options: [{ id: 'o2', label: 'Fim', end: true }] },
            n_orphan: { text: 'Inalcançável', options: [{ id: 'o3', label: 'Sair', end: true }] },
        },
    }, { config: defaultConfig });
    assert.equal(dlg.ok, true);
    assert.equal(dlg.warnings.length, 1);
    assert.equal(resolveTemplateText('Olá {player.name} ({npc.name})', { playerName: 'Harry', npcName: 'Fig' }), 'Olá Harry (Fig)');
});

test('SpatialIndex: tracks cell placement, radius query and cross-cell moves', () => {
    const idx = new BuilderSpatialIndex({ cellSizeCm: 1000 });
    const c1 = idx.upsert('p1', 'prop', { map: 'Overland', virtualWorld: 0, position: { x: 100, y: 100, z: 0 } });
    assert.equal(c1, 'Overland|0|0|0');
    assert.equal(idx.countInCell(c1, 'prop'), 1);

    const c2 = idx.upsert('p1', 'prop', { map: 'Overland', virtualWorld: 0, position: { x: 2500, y: 100, z: 0 } });
    assert.equal(c2, 'Overland|0|2|0');
    assert.equal(idx.countInCell(c1, 'prop'), 0);
    assert.equal(idx.countInCell(c2, 'prop'), 1);

    const keys = idx.queryCellKeysNear({ x: 2400, y: 50 }, 'Overland', 0, 1000);
    assert.ok(keys.includes('Overland|0|2|0'));
    idx.remove('p1', 'prop');
    assert.equal(idx.stats().totalIndexed, 0);
});

test('Access: allows admin, super_admin and bootstrap, denies mod and regular user', async () => {
    const admin = await checkBuilderAccess({ id: 1 }, {
        config: defaultConfig,
        viccsCore: { roles: { getPlayerRoleInfo: async () => ({ roleKey: 'admin', isBootstrapped: false }) } },
    });
    assert.equal(admin.allowed, true);

    const mod = await checkBuilderAccess({ id: 2 }, {
        config: defaultConfig,
        viccsCore: { roles: { getPlayerRoleInfo: async () => ({ roleKey: 'mod', isBootstrapped: false }) } },
    });
    assert.equal(mod.allowed, false);

    const boot = await checkBuilderAccess({ id: 3 }, {
        config: defaultConfig,
        adminApi: { players: { isAdmin: () => true } },
    });
    assert.equal(boot.allowed, true);
});

test('Dialogues & Rewards: validates node progression, rejects forged optionId, enforces once & atomic rollback', async () => {
    const claims = new Map();
    const removedItems = [];
    const emitted = [];

    const mockDb = {
        listDialogues: async () => [],
        upsertDialogue: async () => true,
        softDeleteDialogue: async () => true,
        getClaim: async (cid, did, oid) => claims.get(`${cid}:${did}:${oid}`) || null,
        recordClaim: async (cid, did, oid) => {
            const k = `${cid}:${did}:${oid}`;
            const prev = claims.get(k);
            claims.set(k, { claimCount: (prev?.claimCount || 0) + 1, lastClaimedMs: Date.now() });
            return true;
        },
    };

    const rewardSvc = createRewardService({
        config: defaultConfig,
        economyApi: {
            policy: {
                creditWithGuardrail: async () => ({ ok: false, reason: 'Cofre indisponível' }),
            },
        },
        coreApi: { metadata: { setCharacter: async () => true } },
    });

    const dialogueSvc = createDialogueService({
        config: defaultConfig,
        database: mockDb,
        rewardService: rewardSvc,
        coreApi: { characters: { active: () => ({ id: 77, name: 'Hermione' }) } },
    });

    // 1. Atomic rollback test: item give succeeds then galleons fails -> item removed!
    const playerRollback = {
        id: 10,
        nickname: 'Hermione',
        house: 'gryffindor',
        position: { x: 0, y: 0, z: 0 },
        inventory: {
            patch: (ops, _opts, cb) => {
                if (ops[0].op === 'remove') removedItems.push(ops[0]);
                cb(null);
            },
        },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    const saveRollbackDlg = await dialogueSvc.saveDialogue({
        dialogueId: 'dlg_atomic',
        label: 'Atômico',
        start: 'n1',
        nodes: {
            n1: {
                text: 'Teste',
                options: [
                    {
                        id: 'o_combo',
                        label: 'Receber',
                        rewards: [
                            { type: 'item', itemId: 'chocolate_frog', count: 1 },
                            { type: 'galleons', amount: 5 },
                        ],
                        once: true,
                        end: true,
                    },
                ],
            },
        },
    });
    assert.equal(saveRollbackDlg.ok, true);

    await dialogueSvc.openDialogue(playerRollback, { npcId: 'npc1', name: 'Fig', position: { x: 0, y: 0, z: 0 } }, { dialogueId: 'dlg_atomic' });
    const failRes = await dialogueSvc.chooseOption(playerRollback, 'o_combo');
    assert.equal(failRes.ok, false);
    assert.equal(removedItems.length, 1);
    assert.equal(removedItems[0].itemId, 'chocolate_frog');
    dialogueSvc.closeSession(playerRollback);

    // 2. Normal flow + once enforcement + forged optionId rejection
    const workingRewardSvc = createRewardService({
        config: defaultConfig,
        economyApi: { policy: { creditWithGuardrail: async (_p, amt) => ({ ok: true, amount: amt }) } },
    });
    const workingDlgSvc = createDialogueService({
        config: defaultConfig,
        database: mockDb,
        rewardService: workingRewardSvc,
        coreApi: { characters: { active: () => ({ id: 88, name: 'Rony' }) } },
    });

    await workingDlgSvc.saveDialogue({
        dialogueId: 'dlg_once',
        label: 'Brinde',
        start: 'n1',
        nodes: {
            n1: {
                text: 'Oi {player.name}',
                options: [
                    { id: 'o_gift', label: 'Pegar 5G', rewards: [{ type: 'galleons', amount: 5 }], once: true, next: 'n2' },
                    { id: 'o_bye', label: 'Tchau', end: true },
                ],
            },
            n2: {
                text: 'Aproveite!',
                options: [{ id: 'o_end2', label: 'Obrigado', end: true }],
            },
        },
    });

    const p2 = {
        id: 11,
        nickname: 'Rony',
        house: 'gryffindor',
        position: { x: 0, y: 0, z: 0 },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };
    const npcStub = { npcId: 'n1', name: 'Sirona', position: { x: 0, y: 0, z: 0 } };
    await workingDlgSvc.openDialogue(p2, npcStub, { dialogueId: 'dlg_once' });

    // Rejeitar opção de outro nó
    const badPick = await workingDlgSvc.chooseOption(p2, 'o_end2');
    assert.equal(badPick.ok, false);

    // Aceitar opção válida -> avança para n2
    const goodPick = await workingDlgSvc.chooseOption(p2, 'o_gift');
    assert.equal(goodPick.ok, true);
    assert.equal(goodPick.payload.text, 'Aproveite!');
    await workingDlgSvc.chooseOption(p2, 'o_end2');

    // Reabrir e tentar pegar novamente -> bloqueado por once!
    const reopened = await workingDlgSvc.openDialogue(p2, npcStub, { dialogueId: 'dlg_once' });
    const giftOpt = reopened.payload.options.find((o) => o.id === 'o_gift');
    assert.equal(giftOpt.enabled, false);
    const secondTry = await workingDlgSvc.chooseOption(p2, 'o_gift');
    assert.equal(secondTry.ok, false);
});

test('Contrato de API Client ArcaneMP (sem Events.onServer, Input.*, showView bool ou Web.on sem viewId)', () => {
    const clientDir = path.resolve(__dirname, '../client');
    const files = ['main.js', 'dialogue-view.js', 'gizmo-renderer.js'];

    for (const fileName of files) {
        const src = fs.readFileSync(path.join(clientDir, fileName), 'utf8');
        assert.equal(/\bEvents\.onServer\b/.test(src), false, `${fileName} não deve usar Events.onServer no client`);
        assert.equal(/\bInput\.\w+/.test(src), false, `${fileName} não deve usar Input.* (usar Key.* no ArcaneMP)`);
        assert.equal(/\bWeb\.showView\??\s*\([^,)]+,/.test(src), false, `${fileName} não deve passar 2o argumento booleano para Web.showView`);
        assert.equal(/\bWeb\.on\s*\(\s*['"`]/.test(src), false, `${fileName} deve passar viewId como 1o argumento em Web.on(viewId, ...)`);
    }

    const mainSrc = fs.readFileSync(path.join(clientDir, 'main.js'), 'utf8');
    assert.match(mainSrc, /Hmp\.input\.shortcuts\.register\s*\(\s*\{[\s\S]*?\bid\s*:/, 'Hmp.input.shortcuts.register deve definir id');
    assert.match(mainSrc, /Hmp\.input\.shortcuts\.register\s*\(\s*\{[\s\S]*?\bstate\s*:\s*['"]down['"]/, 'Hmp.input.shortcuts.register deve definir state');
    assert.match(mainSrc, /Hmp\.input\.shortcuts\.register\s*\(\s*\{[\s\S]*?\bhandler\s*:/, 'Hmp.input.shortcuts.register deve definir handler');
    assert.equal(/\bLocalPlayer\??\.setVelocity\b/.test(mainSrc), false, 'client/main.js não deve chamar LocalPlayer.setVelocity');
    assert.match(mainSrc, /resetFall/, 'client/main.js deve resetar queda ao voar/desativar voo');
    assert.match(mainSrc, /watchFlyLanding/, 'client/main.js deve manter proteção de pouso após voo');
    assert.match(mainSrc, /Events\.on\(['"]worldReady['"][\s\S]*closeStudio/, 'worldReady deve limpar Studio e voo ao recarregar mapa');
});

test('Overlay HTML: carrega gizmo-math.js do proprio viccs-builder (sem path ../../shared/ quebrado)', () => {
    const overlayHtml = fs.readFileSync(path.resolve(__dirname, '../ui/overlay.html'), 'utf8');
    assert.equal(overlayHtml.includes('../../shared/gizmo-math.js'), false);
    assert.match(overlayHtml, /fw:\/\/resources\/viccs-builder\/shared\/gizmo-math\.js/);
});

test('WorldStreamer + PropService: placeProp em celula nova nao sofre double-spawn no tick seguinte', async () => {
    const idx = new BuilderSpatialIndex({ cellSizeCm: 10000 });
    let createCalls = 0;
    const createdHandles = new Map();
    const mockWorldObject = {
        create: (key) => {
            createCalls += 1;
            const handle = { key, destroy: () => {} };
            createdHandles.set(key, handle);
            return handle;
        },
        destroy: (key) => {
            createdHandles.delete(key);
        },
    };
    const mockDb = {
        listProps: async () => [],
        insertProp: async () => true,
        updatePropWithRev: async (_p, rev) => ({ ok: true, rev: rev + 1 }),
        softDeleteProp: async () => true,
        restoreProp: async () => true,
    };

    let propSvc;
    const streamer = createWorldStreamer({
        spatialIndex: idx,
        config: defaultConfig,
        listPlayers: () => [{ id: 1, connected: true, position: { x: 399510, y: -487052, z: -85033 }, virtualWorld: 0 }],
        onActivateItem: (item) => (item.kind === 'prop' ? propSvc.activateProp(item.id) : false),
        onHibernateItem: (item) => (item.kind === 'prop' ? propSvc.hibernateProp(item.id) : true),
    });

    propSvc = createPropService({
        config: defaultConfig,
        database: mockDb,
        spatialIndex: idx,
        worldStreamer: streamer,
        worldObjectApi: mockWorldObject,
    });

    const placed = await propSvc.placeProp(
        { id: 1, position: { x: 399510, y: -487052, z: -85033 } },
        {
            model: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_DAO_AnimalHorns_A.SM_HW_DAO_AnimalHorns_A',
            position: { x: 399510, y: -487052, z: -85033 },
        },
        'Admin',
    );
    assert.equal(placed.ok, true);
    assert.equal(placed.spawned, true);
    assert.equal(createCalls, 1);

    streamer.tick(Date.now());
    assert.equal(createCalls, 1, 'worldStreamer.tick não deve re-spawnar prop já ativo na célula');
});



test('1.64.1.0.0.6r viccs-builder: Noclip oculta personagem, preserva hover ao abrir Gizmo/Painel e evita duplo spawn no commitProp', async () => {
    const clientSrc = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');
    const serverEventsSrc = fs.readFileSync(path.resolve(__dirname, '../server/events.js'), 'utf8');

    assert.match(clientSrc, /LocalPlayer\??\.setVisibility\?\.\(!hidden\)/, 'Builder deve ocultar/reexibir LocalPlayer durante voo noclip');
    assert.match(clientSrc, /setGodMode\?\.\(next\)/, 'Builder deve ativar protecao contra queda/morte durante e apos voo');
    assert.match(serverEventsSrc, /viccsCore\??\.noclip\??\.enter/, 'Server do builder deve acionar ViccsCore.noclip.enter');
    assert.match(serverEventsSrc, /viccsCore\??\.noclip\??\.exit/, 'Server do builder deve acionar ViccsCore.noclip.exit');
    assert.equal(/player\.stateInfo\??\.setInvulnerableToDamage/.test(serverEventsSrc), false, 'Server não deve chamar player.stateInfo (API exclusiva do cliente)');

    // applyMode('panel') e applyMode('gizmo') não podem chamar setFlyMode(false)
    const applyModeBlock = clientSrc.slice(clientSrc.indexOf('function applyMode'), clientSrc.indexOf('function emitOverlayState'));
    assert.equal(/setFlyMode\s*\(\s*false/.test(applyModeBlock), false, 'Trocar para panel ou gizmo não deve derrubar o jogador do voo noclip');

    // commitProp imediato sem alteracao de transform nao deve recriar WorldObject
    const idx = new BuilderSpatialIndex({ cellSizeCm: 10000 });
    let createCalls = 0;
    const mockWorldObject = {
        create: () => {
            createCalls += 1;
            return { destroy: () => {} };
        },
        destroy: () => {},
    };
    const mockDb = {
        listProps: async () => [],
        insertProp: async () => true,
        updatePropWithRev: async (_p, rev) => ({ ok: true, rev: rev + 1 }),
        softDeleteProp: async () => true,
        restoreProp: async () => true,
    };
    let propSvc;
    const streamer = createWorldStreamer({
        spatialIndex: idx,
        config: defaultConfig,
        listPlayers: () => [],
        onActivateItem: (item) => (item.kind === 'prop' ? propSvc.activateProp(item.id) : false),
        onHibernateItem: () => true,
    });
    propSvc = createPropService({
        config: defaultConfig,
        database: mockDb,
        spatialIndex: idx,
        worldStreamer: streamer,
        worldObjectApi: mockWorldObject,
    });

    const placed = await propSvc.placeProp(
        { id: 1, position: { x: 100, y: 100, z: 100 } },
        { model: '/Game/Prop/A.A', position: { x: 100, y: 100, z: 100 } },
        'Admin',
    );
    assert.equal(createCalls, 1);
    const committed = await propSvc.commitProp(
        { id: 1, position: { x: 100, y: 100, z: 100 } },
        { propId: placed.prop.propId, position: { x: 100, y: 100, z: 100 } },
        'Admin',
    );
    assert.equal(committed.ok, true);
    assert.equal(createCalls, 1, 'commitProp sem mudanca espacial nao deve gerar double-spawn');
});

test('1.64.1.0.0.6s Universal World Props: claimLevelObject, hideLevelObject, restoreLevelObject e Undo/Redo sincronizados via LevelObjects + WorldObject', async () => {
    const hiddenKeys = new Set();
    const restoredKeys = [];
    const createdProps = new Map();
    const overridesDb = new Map();
    let nextEid = 900;

    const mockLevelObjects = {
        hide: (k) => { hiddenKeys.add(k); return true; },
        show: (k) => { hiddenKeys.delete(k); restoredKeys.push(k); return true; },
        isHidden: (k) => hiddenKeys.has(k),
    };
    const mockWorldObject = {
        create: (k, model, opts) => ({
            id: nextEid++,
            key: k,
            model,
            position: { x: opts.x, y: opts.y, z: opts.z },
            rotation: { pitch: opts.pitch || 0, yaw: opts.yaw || 0, roll: opts.roll || 0 },
            setScale: () => {},
            destroy: () => {},
        }),
        destroy: () => {},
    };
    const mockDb = {
        listProps: async () => [...createdProps.values()],
        insertProp: async (p) => { createdProps.set(p.propId, { ...p }); return true; },
        updatePropWithRev: async (p, rev) => ({ ok: true, rev: rev + 1 }),
        softDeleteProp: async (id) => { createdProps.delete(id); return true; },
        restoreProp: async () => true,
        listLevelOverrides: async () => [...overridesDb.values()],
        upsertLevelOverride: async (ov) => { overridesDb.set(ov.overrideKey, { ...ov }); return true; },
        softDeleteLevelOverride: async (k) => { overridesDb.delete(k); return true; },
    };

    const idx = new BuilderSpatialIndex({ cellSizeCm: 10000 });
    let svc;
    const streamer = createWorldStreamer({
        spatialIndex: idx,
        config: defaultConfig,
        listPlayers: () => [],
        onActivateItem: (item) => (item.kind === 'prop' ? svc.activateProp(item.id) : false),
        onHibernateItem: () => true,
    });
    svc = createPropService({
        config: defaultConfig,
        database: mockDb,
        spatialIndex: idx,
        worldStreamer: streamer,
        worldObjectApi: mockWorldObject,
        levelObjectsApi: mockLevelObjects,
    });

    const player = { id: 7, position: { x: 1000, y: 2000, z: 300 } };
    const claimRes = await svc.claimLevelObject(player, {
        levelObjectKey: 'Overland:BP_HW_Bench_01',
        mesh: '/Game/Environment/Hogwarts/Meshes/Furniture/SM_HW_Bench_A.SM_HW_Bench_A',
        label: 'Banco de Hogwarts',
        level: 'Overland',
        position: { x: 1050, y: 2050, z: 300 },
        yaw: 90,
    }, 'AdminTeste');

    assert.equal(claimRes.ok, true);
    assert.equal(claimRes.spawned, true);
    assert.equal(hiddenKeys.has('Overland:BP_HW_Bench_01'), true);
    assert.ok(Number.isFinite(claimRes.prop.entityId));
    assert.equal(svc.getPropByEntityId(claimRes.prop.entityId)?.propId, claimRes.prop.propId);
    assert.equal(overridesDb.get('Overland:BP_HW_Bench_01')?.action, 'replace');

    // Undo restaura o objeto nativo e remove o clone editavel
    const undoRes = await svc.undo(player, 'AdminTeste');
    assert.equal(undoRes.ok, true);
    assert.equal(hiddenKeys.has('Overland:BP_HW_Bench_01'), false);
    assert.equal(svc.getProp(claimRes.prop.propId), null);

    // Hide nativo + restore
    const hideRes = await svc.hideLevelObject(player, {
        levelObjectKey: 'Hogsmeade:SM_Lamp_02',
        label: 'Poste Hogsmeade',
        level: 'Hogsmeade',
        position: { x: 1100, y: 2000, z: 300 },
    }, 'AdminTeste');
    assert.equal(hideRes.ok, true);
    assert.equal(hiddenKeys.has('Hogsmeade:SM_Lamp_02'), true);

    const restRes = await svc.restoreLevelObject(player, 'Hogsmeade:SM_Lamp_02', 'AdminTeste');
    assert.equal(restRes.ok, true);
    assert.equal(hiddenKeys.has('Hogsmeade:SM_Lamp_02'), false);
    assert.ok(restoredKeys.includes('Hogsmeade:SM_Lamp_02'));
});

test('1.64.1.0.0.6s Free Flight & HUD Shortcuts in Gizmo Mode + Catalog Art & Official NPC/Beast Catalog', () => {
    const clientMain = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');
    const gizmoSrc = fs.readFileSync(path.resolve(__dirname, '../client/gizmo-renderer.js'), 'utf8');
    const overlayJs = fs.readFileSync(path.resolve(__dirname, '../ui/overlay.js'), 'utf8');
    const studioHtml = fs.readFileSync(path.resolve(__dirname, '../ui/studio/index.html'), 'utf8');
    const { createNpcService } = require('../server/npcs');
    const constants = require('../shared/constants');

    // Free flight em gizmo + cameraHold RMB + bridge de hotkeys no overlay
    assert.match(clientMain, /interactionMode === 'aim' \|\| interactionMode === 'gizmo'/);
    assert.match(clientMain, /setCameraHold/);
    assert.match(clientMain, /handleOverlayHotkey/);
    assert.match(overlayJs, /viccs:builder:overlay:hotkey/);
    assert.match(overlayJs, /viccs:builder:overlay:flyKeys/);
    assert.match(overlayJs, /viccs:builder:overlay:cameraHold/);
    assert.match(gizmoSrc, /LevelObjects\??\.describe/);
    assert.match(studioHtml, /catalog-art\.js/);
    assert.match(studioHtml, /npc-preset-gallery/);

    // Catalog Art: todas as categorias possuem SVG placeholder valido em disco + icones HL
    const artCode = fs.readFileSync(path.resolve(__dirname, '../ui/studio/catalog-art.js'), 'utf8');
    const artScope = { globalThis: {} };
    require('node:vm').runInNewContext(artCode, artScope);
    const art = artScope.globalThis.ViccsBuilderCatalogArt;
    assert.ok(art);

    const catJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-builder-catalog.json'), 'utf8'));
    const categories = [...new Set(catJson.items.map((x) => x.category))];
    for (const cat of categories) {
        const svgUrl = art.categoryFallback(cat);
        const rel = svgUrl.replace('fw://resources/viccs-builder/', '../');
        assert.equal(fs.existsSync(path.resolve(__dirname, rel)), true, `Placeholder SVG ausente para categoria '${cat}': ${rel}`);
    }
    assert.equal(art.resolvePropArt({ id: 'cauldron', label: 'Cauldron', category: 'Poções & Ingredientes' }).isNativeIcon, true);

    // NPC Oficial + Beasts Engine
    assert.ok(constants.ARCHETYPE_NPC_CATALOG.length >= 39, 'Catalogo oficial de arquetipos HL deve cobrir hmp-npcs completo');
    assert.ok(constants.BEAST_CATALOG.length >= 25, 'Catalogo oficial de feras HL deve incluir todas as especies');
    const beastNpc = normalizeNpcInput({
        npcId: 'hipogrifo_patio',
        name: 'Bicuço',
        engine: 'beast',
        modelId: 'Hippogriff',
        coatColor: 'White',
        gender: 'male',
        position: { x: 100, y: 200, z: 300 },
    }, { config: defaultConfig });
    assert.equal(beastNpc.ok, true);
    assert.equal(beastNpc.value.engine, 'beast');
    assert.equal(beastNpc.value.coatColor, 'White');

    const spawnedBeasts = [];
    const npcSvc = createNpcService({
        config: defaultConfig,
        database: { listNpcs: async () => [], upsertNpc: async () => true, softDeleteNpc: async () => true },
        spatialIndex: new BuilderSpatialIndex({ cellSizeCm: 10000 }),
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        beastApi: {
            catalog: () => [{ species: 'Hippogriff', colors: ['Default', 'White'] }],
            create: (species, opts) => {
                spawnedBeasts.push({ species, opts });
                return { id: 101, setScale: () => {}, destroy: () => {} };
            },
        },
        listPlayers: () => [],
    });
    const presets = npcSvc.getPresets();
    assert.ok(presets.beasts.length >= 25);
    assert.equal(npcSvc.activateNpc('missing'), false);
    const saveRes = npcSvc.saveNpc(beastNpc.value, 'AdminTeste');
    assert.ok(saveRes instanceof Promise);
});

test('1.72.2.0.0.7c NPCs propagam setVirtualWorld/map em interiores (Gringotts) e descobrem catalogo dinamico + figurantes', async () => {
    const defaultConfig = require('../config/default.json');
    const constants = require('../shared/constants');
    const { BuilderSpatialIndex } = require('../shared/spatial-index');
    const { createNpcService } = require('../server/npcs');

    assert.ok(constants.MAP_OPTIONS.includes('Sil_LondonDungeon_DungeonMap'));
    assert.ok(constants.HUMAN_CHARACTER_CATALOG.some((c) => c.id === 'Ragnok'));
    assert.ok(constants.HUMAN_CHARACTER_CATALOG.some((c) => c.id.startsWith('T2StudentMale')));

    const vwCalls = [];
    const allowedSet = new Set(['Lodgok', 'Scrope', 'Ragnok', 'HostDynamicCrowd_01']);
    const npcSvc = createNpcService({
        config: defaultConfig,
        database: { listNpcs: async () => [], upsertNpc: async () => true, softDeleteNpc: async () => true },
        spatialIndex: new BuilderSpatialIndex({ cellSizeCm: 10000 }),
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        characterApi: {
            isAllowed: (id) => allowedSet.has(id),
            catalog: () => ['Lodgok', { id: 'HostDynamicCrowd_01', label: 'Figurante do Servidor' }],
            create: (key, modelId, opts) => ({
                id: 500,
                setVirtualWorld: (vw, map) => vwCalls.push({ kind: 'human', modelId, vw, map, opts }),
                destroy: () => {},
            }),
        },
        beastApi: {
            catalog: () => [{ species: 'Niffler', colors: ['Default'] }],
            create: (modelId, opts) => ({
                id: 501,
                setVirtualWorld: (vw, map) => vwCalls.push({ kind: 'beast', modelId, vw, map, opts }),
                destroy: () => {},
            }),
        },
        hmpNpcsApi: {
            catalog: { has: () => true, list: () => [{ id: 'Goblin_Grunt', label: 'Goblin' }] },
            spawn: () => ({ id: 502 }),
            setVirtualWorld: (id, res, vw, map) => vwCalls.push({ kind: 'archetype', id, res, vw, map }),
            movement: { setIdle: () => {} },
        },
        listPlayers: () => [],
    });

    const presets = npcSvc.getPresets();
    assert.ok(presets.characters.some((c) => c.id === 'Lodgok'));
    assert.ok(presets.characters.some((c) => c.id === 'HostDynamicCrowd_01'));

    await npcSvc.saveNpc({
        npcId: 'npc_gringotts_lodgok',
        name: 'Lodgok',
        engine: 'human',
        modelId: 'Lodgok',
        position: { x: 7454, y: 12068, z: 60 },
        map: 'Sil_LondonDungeon_DungeonMap',
        virtualWorld: 0,
    }, 'TesteF');

    await npcSvc.saveNpc({
        npcId: 'npc_gringotts_niffler',
        name: 'Pelúcio',
        engine: 'beast',
        modelId: 'Niffler',
        position: { x: 7500, y: 12000, z: 60 },
        map: 'Sil_LondonDungeon_DungeonMap',
        virtualWorld: 5,
    }, 'TesteF');

    await npcSvc.saveNpc({
        npcId: 'npc_gringotts_guard',
        name: 'Guarda',
        engine: 'archetype',
        modelId: 'Goblin_Grunt',
        position: { x: 7600, y: 12000, z: 60 },
        map: 'Sil_LondonDungeon_DungeonMap',
        virtualWorld: 0,
    }, 'TesteF');

    assert.equal(vwCalls.length, 3);
    assert.deepEqual(
        vwCalls.map((c) => ({ kind: c.kind, vw: c.vw, map: c.map })),
        [
            { kind: 'human', vw: 0, map: 'Sil_LondonDungeon_DungeonMap' },
            { kind: 'beast', vw: 5, map: 'Sil_LondonDungeon_DungeonMap' },
            { kind: 'archetype', vw: 0, map: 'Sil_LondonDungeon_DungeonMap' },
        ],
    );
});

test('1.17.4.0.0.7j Studio app.js inicializa sem ReferenceError/TDZ, recebe snapshot com scope e aciona botoes/abas', () => {
    const vm = require('node:vm');
    const studioCode = fs.readFileSync(path.resolve(__dirname, '../ui/studio/app.js'), 'utf8');
    const elements = new Map();
    const emittedEvents = [];
    const windowListeners = new Map();

    const makeEl = (id = '') => {
        if (id && elements.has(id)) return elements.get(id);
        const listeners = new Map();
        const classSet = new Set();
        const attrs = {};
        const el = {
            id,
            value: '',
            textContent: '',
            checked: true,
            style: {},
            dataset: {},
            options: [],
            selectedOptions: [],
            children: [],
            classList: {
                add: (...c) => c.forEach((x) => classSet.add(x)),
                remove: (...c) => c.forEach((x) => classSet.delete(x)),
                toggle: (x, force) => (force === undefined ? (classSet.has(x) ? classSet.delete(x) : classSet.add(x)) : (force ? classSet.add(x) : classSet.delete(x))),
                contains: (x) => classSet.has(x),
            },
            appendChild: (c) => { el.children.push(c); return c; },
            append: (...nodes) => { el.children.push(...nodes); },
            prepend: (...nodes) => { el.children.unshift(...nodes); },
            remove: () => {},
            addEventListener: (ev, fn) => listeners.set(ev, fn),
            dispatchClick: () => listeners.get('click')?.({}),
            dispatchInput: () => listeners.get('input')?.({}),
            querySelectorAll: () => [],
            querySelector: () => null,
            focus: () => {},
            scrollIntoView: () => {},
            setAttribute: (k, v) => { attrs[k] = String(v); },
            getAttribute: (k) => attrs[k] ?? null,
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
        };
        if (id) elements.set(id, el);
        return el;
    };

    const tabBtns = ['props', 'transform', 'npcs', 'dialogues', 'shops', 'world'].map((tab) => {
        const b = makeEl(`tab-btn-${tab}`);
        b.dataset.tab = tab;
        return b;
    });

    const sandbox = {
        console,
        Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date, URL,
        setTimeout, clearTimeout, setInterval, clearInterval,
        CustomEvent: function (t, init) { this.type = t; this.detail = init?.detail; },
        window: {
            addEventListener: (ev, fn) => windowListeners.set(ev, fn),
            ViccsBuilderCatalogArt: {},
            ViccsOrnaments: { enhanceSelects: () => {} },
            callEvent: (ev, raw) => emittedEvents.push({ ev, raw }),
            innerWidth: 1360,
            innerHeight: 768,
        },
        document: {
            getElementById: (id) => makeEl(id),
            querySelectorAll: (sel) => (sel === '.tab-btn' ? tabBtns : []),
            querySelector: () => makeEl(''),
            createElement: () => makeEl(''),
            createTextNode: (t) => ({ nodeValue: t }),
            addEventListener: () => {},
            body: makeEl('body'),
            documentElement: makeEl('html'),
        },
        navigator: {},
        location: {},
    };
    sandbox.callEvent = sandbox.window.callEvent;

    // Executa studio/app.js: deve inicializar sem ReferenceError (TDZ de state) e registrar listeners
    vm.runInNewContext(studioCode, sandbox, { filename: 'viccs-builder/ui/studio/app.js' });
    assert.ok(emittedEvents.some((e) => e.ev === 'viccs:builder:studio:ready'), 'deve registrar handlers e emitir studio:ready');

    // Clicar nas abas deve alternar estado visual sem falhas
    tabBtns.find((b) => b.dataset.tab === 'npcs').dispatchClick();
    assert.equal(tabBtns.find((b) => b.dataset.tab === 'npcs').getAttribute('aria-selected'), 'true');
    assert.equal(elements.get('tab-npcs').classList.contains('hidden'), false);
    assert.equal(elements.get('tab-props').classList.contains('hidden'), true);

    // Recebe dados com scope de Gringotts e aciona botões reais do Studio
    const dataHandler = windowListeners.get('viccs:builder:studio:data');
    assert.ok(dataHandler, 'deve registrar listener viccs:builder:studio:data');
    dataHandler({
        detail: {
            scope: {
                position: { x: 7454, y: 12068, z: 60 },
                map: 'Sil_LondonDungeon_DungeonMap',
                areaId: 'Sil_LondonDungeon_DungeonMap',
                virtualWorld: 0,
            },
            presets: { characters: [{ id: 'Lodgok', label: 'Lodgok', group: 'Fantasmas & Especiais' }], archetypes: [], beasts: [], curatedAnimations: [] },
            catalog: { total: 0, categories: [], items: [] },
            animations: { total: 0, items: [] },
            props: [],
            npcs: [],
            dialogues: [],
            shops: [],
        },
    });
    assert.equal(elements.get('inp-npc-x')?.value, 7454);

    // Clicar nos botões principais do Studio e busca de NPC deve disparar eventos sem throw
    elements.get('btn-new-npc').dispatchClick();
    assert.equal(elements.get('inp-npc-y')?.value, 12068);
    elements.get('inp-npc-preset-search').value = 'Lodgok';
    elements.get('inp-npc-preset-search').dispatchInput();
    elements.get('btn-mode-aim').dispatchClick();
    elements.get('btn-fly-mode').dispatchClick();
    elements.get('btn-save-npc').dispatchClick();
    elements.get('btn-close-studio').dispatchClick();
    assert.ok(emittedEvents.some((e) => e.ev === 'viccs:builder:ui:setMode'));
    assert.ok(emittedEvents.some((e) => e.ev === 'viccs:builder:ui:toggleFly'));
    const saveNpcEvt = emittedEvents.find((e) => e.ev === 'viccs:builder:npc:save');
    assert.ok(saveNpcEvt);
    assert.equal(JSON.parse(saveNpcEvt.raw).map, 'Sil_LondonDungeon_DungeonMap');
    assert.ok(emittedEvents.some((e) => e.ev === 'viccs:builder:ui:close'));
});

test('1.72.2.0.0.7b Fixes: Noclip livre sem Chat.isUIVisible, Gizmo apenas em modo gizmo, CatalogArt ignora pasta /Hogwarts/, e Vector3 live transform', async () => {
    const clientMain = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');
    const gizmoSrc = fs.readFileSync(path.resolve(__dirname, '../client/gizmo-renderer.js'), 'utf8');
    const overlayHtml = fs.readFileSync(path.resolve(__dirname, '../ui/overlay.html'), 'utf8');
    const overlayJs = fs.readFileSync(path.resolve(__dirname, '../ui/overlay.js'), 'utf8');
    const studioCss = fs.readFileSync(path.resolve(__dirname, '../ui/studio/styles.css'), 'utf8');
    const artCode = fs.readFileSync(path.resolve(__dirname, '../ui/studio/catalog-art.js'), 'utf8');
    const charsDbSrc = fs.readFileSync(path.resolve(__dirname, '../../viccs-characters/server/database.js'), 'utf8');

    // 1. Noclip nao deve travar por Chat.isUIVisible() e showView deve vir antes de focusView(..., false)
    assert.doesNotMatch(clientMain, /Chat\.isUIVisible/, 'Noclip do builder nao pode depender de Chat.isUIVisible()');
    assert.match(clientMain, /LocalPlayer\??\.restorePlayerInput\?\.\(\)/);
    const aimBlock = clientMain.match(/else if \(interactionMode === 'aim'\) \{[\s\S]*?\n    \} else if \(interactionMode === 'gizmo'\)/)?.[0] || '';
    assert.ok(aimBlock.includes('Web.showView?.(overlayView)') && aimBlock.includes('Web.focusView?.(overlayView, false)'));
    assert.ok(aimBlock.indexOf('Web.showView?.(overlayView)') < aimBlock.indexOf('Web.focusView?.(overlayView, false)'));

    // 2. Gizmo 3D apenas quando mode === 'gizmo' + HUD compacta em linha unica
    assert.match(gizmoSrc, /if \(mode === 'gizmo' && activeTarget && activeTarget\.position\)/);
    assert.match(overlayJs, /if \(frame\.mode !== 'gizmo' \|\| !gz \|\| !gz\.origin\?\.visible\) return;/);
    assert.match(overlayHtml, /flex-wrap:\s*nowrap/);
    assert.match(studioCss, /grid-template-columns:\s*minmax\(0,\s*1\.65fr\)\s*minmax\(0,\s*1fr\)/);

    // 3. CatalogArt nao deve confundir pasta /Hogwarts/ com hogwarts-crest.png
    const artScope = { globalThis: {} };
    require('node:vm').runInNewContext(artCode, artScope);
    const art = artScope.globalThis.ViccsBuilderCatalogArt;
    const hornArt = art.resolvePropArt({
        id: 'horn_a',
        label: 'Horn A',
        category: 'Artes das Trevas & Curiosidades',
        model: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Horn_A.SM_HW_Horn_A',
    });
    assert.equal(hornArt.isNativeIcon, false);
    assert.match(hornArt.src, /artes-trevas\.svg$/);

    const headArt = art.resolvePropArt({
        id: 'shrunken_head_a',
        label: 'Shrunken Head A',
        category: 'Artes das Trevas & Curiosidades',
        model: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_ShrunkenHead_A.SM_HW_ShrunkenHead_A',
    });
    assert.equal(headArt.isNativeIcon, false);
    assert.match(headArt.src, /artes-trevas\.svg$/);

    const crestArt = art.resolvePropArt({
        id: 'hogwarts_crest_a',
        label: 'Hogwarts Crest A',
        category: 'Tapetes, Tapeçarias & Brasões',
        model: '/Game/Environment/Hogwarts/Meshes/Props/SM_HW_Crest_A.SM_HW_Crest_A',
    });
    assert.equal(crestArt.isNativeIcon, true);
    assert.match(crestArt.src, /hogwarts-crest\.png$/);

    // 4. PropService deve mover handle Vector3.set in-place sem respawn
    let destroyCount = 0;
    let createCount = 0;
    const vecPos = {
        x: 1000, y: 2000, z: 300,
        set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; },
    };
    const vecRot = {
        pitch: 0, yaw: 0, roll: 0,
        set(p, y, r) { this.pitch = p; this.yaw = y; this.roll = r; },
    };
    const mockWorldObj = {
        create: () => {
            createCount++;
            return {
                id: 55,
                get position() { return vecPos; },
                set position(v) { vecPos.x = v.x; vecPos.y = v.y; vecPos.z = v.z; },
                get rotation() { return vecRot; },
                set rotation(v) {
                    vecRot.pitch = Number(v?.pitch ?? v?.x ?? 0);
                    vecRot.yaw = Number(v?.yaw ?? v?.y ?? 0);
                    vecRot.roll = Number(v?.roll ?? v?.z ?? 0);
                },
                setScale: () => {},
                destroy: () => { destroyCount++; },
            };
        },
        destroy: () => { destroyCount++; },
    };
    const stored = new Map();
    const idx = new BuilderSpatialIndex({ cellSizeCm: 10000 });
    let propSvc;
    const streamer = createWorldStreamer({
        spatialIndex: idx,
        config: defaultConfig,
        listPlayers: () => [],
        onActivateItem: (it) => (it.kind === 'prop' ? propSvc.activateProp(it.id) : false),
        onHibernateItem: () => true,
    });
    propSvc = createPropService({
        config: defaultConfig,
        database: {
            listProps: async () => [...stored.values()],
            insertProp: async (p) => { stored.set(p.propId, { ...p }); return true; },
            updatePropWithRev: async (p, rev) => ({ ok: true, rev: rev + 1 }),
            softDeleteProp: async () => true,
            restoreProp: async () => true,
            listLevelOverrides: async () => [],
        },
        spatialIndex: idx,
        worldStreamer: streamer,
        worldObjectApi: mockWorldObj,
    });
    const player = { id: 1, position: { x: 1000, y: 2000, z: 300 } };
    const placed = await propSvc.placeProp(player, {
        model: '/Game/Environment/Hogwarts/Meshes/Chairs/SM_Chair_A.SM_Chair_A',
        label: 'Chair A',
        position: { x: 1000, y: 2000, z: 300 },
    }, 'Admin');
    assert.equal(placed.ok, true);
    assert.equal(createCount, 1);
    destroyCount = 0;

    const moved = propSvc.applyLiveTransform(player, {
        propId: placed.prop.propId,
        position: { x: 1120, y: 2050, z: 310 },
        rotation: { pitch: 0, yaw: 45, roll: 0 },
    }, 'Admin');
    assert.equal(moved.ok, true);
    assert.equal(createCount, 1, 'Live transform com Vector3.set nao pode respawanar WorldObject');
    assert.equal(destroyCount, 0);
    assert.equal(vecPos.x, 1120);
    assert.equal(vecRot.yaw, 45);

    // 5. viccs-characters listUnreconciledDeletedCharacters usa INNER JOIN para evitar loop em #1
    assert.match(charsDbSrc, /FROM hmp_characters c\s+INNER JOIN viccs_character_profiles p ON p\.character_id = c\.id/);
});

test('1.72.2.0.0.7c Mira & Gizmo 3D funcionam para NPCs/Entidades + transformNpc/commitNpc ao vivo no servidor', async () => {
    const clientMain = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');
    const gizmoCode = fs.readFileSync(path.resolve(__dirname, '../client/gizmo-renderer.js'), 'utf8');
    const overlayJs = fs.readFileSync(path.resolve(__dirname, '../ui/overlay.js'), 'utf8');
    const studioHtml = fs.readFileSync(path.resolve(__dirname, '../ui/studio/index.html'), 'utf8');
    const studioApp = fs.readFileSync(path.resolve(__dirname, '../ui/studio/app.js'), 'utf8');
    const eventsSrc = fs.readFileSync(path.resolve(__dirname, '../server/events.js'), 'utf8');
    const { createNpcService } = require('../server/npcs');

    // 1. GizmoMath.raySegmentClosestDistance calcula distância exata até cápsula do NPC
    const segHit = GizmoMath.raySegmentClosestDistance(
        { x: 0, y: 0, z: 100 },
        { x: 1, y: 0, z: 0 },
        { x: 500, y: 0, z: 0 },
        { x: 500, y: 0, z: 190 },
    );
    assert.ok(segHit.dist < 1e-3);
    assert.ok(Math.abs(segHit.tRay - 500) < 1e-2);

    // 2. GizmoRenderer captura NPC na mira mesmo quando World.lineTrace atravessa e acerta o chão atrás
    const vm = require('node:vm');
    const scope = {
        ViccsBuilderGizmoMath: GizmoMath,
        Camera: {
            capture: () => ({ position: { x: 0, y: 0, z: 120 }, rotation: { pitch: -5, yaw: 0, roll: 0 }, fov: 75 }),
        },
        World: {
            lineTrace: () => ({
                hit: true,
                impactPoint: { x: 800, y: 0, z: 0 },
                levelObject: 'Overland:HW_TrainStation_Platform_A',
            }),
        },
        LevelObjects: {
            describe: () => ({ mesh: '/Game/Environment/TrainStation/SM_Platform.SM_Platform', level: 'Overland' }),
        },
        Game: { getScreenSize: () => ({ x: 1920, y: 1080 }) },
    };
    scope.globalThis = scope;
    vm.runInNewContext(gizmoCode, scope);
    const renderer = scope.globalThis.__viccsBuilderGizmo;
    assert.ok(renderer);

    const npcInFront = {
        npcId: 'npc_45052',
        name: 'Lojista de Usados',
        title: 'Comerciantes',
        engine: 'human',
        modelId: 'VENDORSecondHandShop1',
        entityId: 777,
        position: { x: 450, y: 0, z: 0 },
        yaw: 180,
        scale: 1,
        enabled: true,
    };
    const npcBehindWall = {
        ...npcInFront,
        npcId: 'npc_behind',
        position: { x: 1200, y: 0, z: 0 },
    };

    const aimRes = renderer.sampleAimWorldPoint(12000, [], [npcBehindWall, npcInFront]);
    assert.equal(aimRes?.target?.kind, 'builderNpc');
    assert.equal(aimRes?.target?.npcId, 'npc_45052');
    assert.equal(aimRes?.target?.editable, true);

    const wallOnlyRes = renderer.sampleAimWorldPoint(12000, [], [npcBehindWall]);
    assert.equal(wallOnlyRes?.target?.kind, 'levelObject', 'NPC atrás da parede não pode ser selecionado através da superfície');

    // 3. Payload de Gizmo em modo gizmo para NPC inclui facingEnd e ghost
    const gzPayload = renderer.buildGizmoOverlayPayload({
        mode: 'gizmo',
        gizmoMode: 'rotate',
        gizmoSpace: 'world',
        selectedTarget: {
            kind: 'npc',
            id: 'npc_45052',
            label: 'Lojista de Usados (Comerciantes)',
            position: npcInFront.position,
            rotation: { pitch: 0, yaw: 180, roll: 0 },
            scale: { x: 1, y: 1, z: 1 },
            rawNpc: npcInFront,
        },
    });
    assert.equal(gzPayload?.gizmo?.targetKind, 'npc');
    assert.equal(gzPayload?.gizmo?.npcId, 'npc_45052');
    assert.ok(gzPayload?.gizmo?.ghost);
    assert.ok(gzPayload?.gizmo?.facingEnd);

    // 4. Client, Overlay, Events & Studio suportam fluxo completo de Gizmo em NPC
    assert.match(clientMain, /viccs:builder:ui:selectNpc/);
    assert.match(clientMain, /viccs:builder:npc:transform/);
    assert.match(clientMain, /viccs:builder:npc:commit/);
    assert.match(overlayJs, /\[NPC Builder\]/);
    assert.match(studioHtml, /btn-open-npc-gizmo/);
    assert.match(studioApp, /viccs:builder:ui:selectedNpc/);
    assert.match(eventsSrc, /viccs:builder:npc:transform/);
    assert.match(eventsSrc, /viccs:builder:npc:commit/);

    // 5. Server NpcService.transformNpc + commitNpc atualizam em-place e persistem sem respawn desnecessário
    let dbUpserts = 0;
    let createCalls = 0;
    const npcVec = {
        x: 100, y: 200, z: 300,
        set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; },
    };
    let liveYaw = 0;
    const npcSvc = createNpcService({
        config: defaultConfig,
        database: {
            listNpcs: async () => [],
            upsertNpc: async () => { dbUpserts++; return true; },
            softDeleteNpc: async () => true,
        },
        spatialIndex: new BuilderSpatialIndex({ cellSizeCm: 10000 }),
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        characterApi: {
            isAllowed: () => true,
            create: () => {
                createCalls++;
                return {
                    id: 888,
                    get position() { return npcVec; },
                    set position(v) { npcVec.x = v.x; npcVec.y = v.y; npcVec.z = v.z; },
                    setYaw: (y) => { liveYaw = y; },
                    setScale: () => {},
                    destroy: () => {},
                };
            },
            destroy: () => {},
        },
        listPlayers: () => [],
    });

    const saved = await npcSvc.saveNpc({
        npcId: 'npc_45052',
        name: 'Lojista de Usados',
        engine: 'human',
        modelId: 'VENDORSecondHandShop1',
        position: { x: 100, y: 200, z: 300 },
        yaw: 0,
        scale: 1,
    }, 'Admin');
    assert.equal(saved.ok, true);
    assert.equal(saved.npc.entityId, 888);
    assert.equal(createCalls, 1);

    const moved = npcSvc.transformNpc({
        npcId: 'npc_45052',
        position: { x: 250, y: 310, z: 300 },
        yaw: 90,
        scale: 1.2,
    }, 'Admin');
    assert.equal(moved.ok, true);
    assert.equal(moved.movedInPlace, false, 'Character human agenda respawn sincronizado em vez de depender de setter parcial');
    assert.equal(npcVec.x, 250);
    assert.equal(liveYaw, 90);
    assert.equal(createCalls, 1, 'Antes do debounce/commit o createCalls sincrono permanece 1');

    const committed = await npcSvc.commitNpc({
        npcId: 'npc_45052',
        position: { x: 260, y: 320, z: 305 },
        yaw: 135,
        scale: 1.25,
    }, 'Admin');
    assert.equal(committed.ok, true);
    assert.equal(createCalls, 2, 'commitNpc humano recria Character com nova posicao/yaw/scale para todos os clientes');
    assert.equal(dbUpserts, 2);
    assert.equal(committed.npc.position.x, 260);
    assert.equal(committed.npc.yaw, 135);
    assert.equal(committed.npc.scale, 1.25);
});

test('1.17.4.0.0.7a Gizmo OBB +Z positivo, Camera.worldToScreen/screenToRay, Quaternion.fromEuler, NPC respawn e Nametags', async () => {
    const { normalizePropInput } = require('../shared/validation');
    const { createPropService } = require('../server/props');
    const { createNpcService } = require('../server/npcs');
    const clientMain = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');
    const gizmoCode = fs.readFileSync(path.resolve(__dirname, '../client/gizmo-renderer.js'), 'utf8');
    const uiClientMain = fs.readFileSync(path.resolve(__dirname, '../../viccs-ui/client/main.js'), 'utf8');

    // 1. Base 3D tem +Z positivo (acima) e pontos altos projetam com screenY menor que pontos baixos
    const basis = GizmoMath.buildCameraBasis(0, 0, 0);
    assert.ok(basis.up.z > 0.99, `up.z esperado ~ +1, obtido ${basis.up.z}`);
    const cam = { position: { x: 0, y: 0, z: 100 }, pitch: 0, yaw: 0, roll: 0, fov: 75 };
    const above = GizmoMath.projectWorldToScreen({ x: 500, y: 0, z: 220 }, cam, 1360, 768);
    const below = GizmoMath.projectWorldToScreen({ x: 500, y: 0, z: -20 }, cam, 1360, 768);
    assert.equal(above.visible, true);
    assert.equal(below.visible, true);
    assert.ok(above.y < below.y, `ponto acima deve ficar no topo da tela (${above.y} < ${below.y})`);

    // 2. OBB 3D rotacionada e escalada + angulo 2D de rotacao
    const box = GizmoMath.computeBoxCorners(
        { x: 1000, y: 2000, z: 300 },
        { x: 50, y: 25, z: 100 },
        { pitch: 0, yaw: 90, roll: 0 },
        { x: 0, y: 0, z: 100 },
        { x: 2, y: 1, z: 1.5 },
    );
    assert.equal(box.corners.length, 8);
    const maxZ = Math.max(...box.corners.map((c) => c.z));
    const minZ = Math.min(...box.corners.map((c) => c.z));
    assert.ok(Math.abs(maxZ - 600) < 1e-3);
    assert.ok(Math.abs(minZ - 300) < 1e-3);

    const cwAngle = GizmoMath.signedAngleScreen2D(500, 400, 600, 400, 600, 500);
    assert.ok(Math.abs(cwAngle - 45) < 1e-3, `esperado +45 graus, obtido ${cwAngle}`);

    // 3. normalizePropInput preserva bounds validos
    const normProp = normalizePropInput({
        model: '/Game/Environment/Hogwarts/Meshes/Props/SM_Bench_A.SM_Bench_A',
        position: { x: 10, y: 20, z: 30 },
        bounds: { offset: { x: 0, y: 0, z: 45 }, extent: { x: 90, y: 35, z: 45 } },
    });
    assert.equal(normProp.ok, true);
    assert.equal(normProp.value.bounds.extent.x, 90);
    assert.equal(normProp.value.bounds.offset.z, 45);

    // 4. GizmoRenderer usa Camera.screenToRay ({origin, dir}), Camera.worldToScreen, pawn trace, e gera OBB para Prop e NPC
    const traceCalls = [];
    const vm = require('node:vm');
    const scope = {
        ViccsBuilderGizmoMath: GizmoMath,
        Camera: {
            capture: () => ({ position: { x: 0, y: 0, z: 150 }, rotation: { pitch: -10, yaw: 0, roll: 0 }, fov: 75 }),
            screenToRay: () => ({ origin: { x: 0, y: 0, z: 150 }, dir: { x: 1, y: 0, z: -0.1 } }),
            worldToScreen: (p) => {
                if (p.x <= 10) return null;
                return {
                    x: 0.5 + (p.y / (p.x * 1.2)),
                    y: 0.5 - ((p.z - 150) / (p.x * 0.8)),
                };
            },
        },
        World: {
            lineTrace: (_start, _end, opts) => {
                traceCalls.push(opts || {});
                if (Array.isArray(opts?.objectTypes) && opts.objectTypes.includes('pawn')) {
                    return { hit: false };
                }
                return {
                    hit: true,
                    impactPoint: { x: 600, y: 0, z: 100 },
                    levelObject: 'Overland:SM_Bench_Test',
                };
            },
        },
        LevelObjects: {
            describe: () => ({
                mesh: '/Game/Environment/Hogsmeade/Meshes/SM_Bench_Test.SM_Bench_Test',
                level: 'Overland',
                position: { x: 600, y: 0, z: 50 },
                rotation: { pitch: 0, yaw: 45, roll: 0 },
                scale: { x: 1, y: 1, z: 1 },
                bounds: { center: { x: 600, y: 0, z: 95 }, extent: { x: 85, y: 40, z: 45 } },
            }),
        },
        Game: { getScreenSize: () => ({ x: 1360, y: 768 }) },
    };
    scope.globalThis = scope;
    vm.runInNewContext(gizmoCode, scope);
    const renderer = scope.globalThis.__viccsBuilderGizmo;

    const aimLevel = renderer.sampleAimWorldPoint(12000, [], []);
    assert.ok(traceCalls.some((c) => Array.isArray(c.objectTypes) && c.objectTypes.includes('pawn')));
    assert.equal(aimLevel?.target?.kind, 'levelObject');
    assert.equal(aimLevel?.target?.position?.z, 50, 'target.position de levelObject deve usar desc.position (root real)');
    assert.equal(aimLevel?.target?.boundsSpec?.offset?.z, 45);
    const aimOverlay = renderer.buildGizmoOverlayPayload({ mode: 'aim', aimPoint: aimLevel });
    assert.equal(aimOverlay?.ghost?.corners?.length, 8);

    const propGizmoPayload = renderer.buildGizmoOverlayPayload({
        mode: 'gizmo',
        gizmoMode: 'translate',
        gizmoSpace: 'world',
        selectedTarget: {
            kind: 'prop',
            id: 'prop_test_1',
            label: 'Banco Teste',
            position: { x: 600, y: 0, z: 50 },
            rotation: { pitch: 0, yaw: 45, roll: 0 },
            scale: { x: 1, y: 1, z: 1 },
            bounds: aimLevel.target.bounds,
        },
    });
    assert.ok(propGizmoPayload?.gizmo?.ghost?.corners?.length === 8, 'Prop em gizmo mode deve ter OBB 3D');
    assert.ok(propGizmoPayload?.gizmo?.screenAxes?.z?.y < propGizmoPayload?.gizmo?.origin?.y, 'Eixo +Z do gizmo deve apontar para cima');

    // 5. PropService + NpcService usam Quaternion.fromEuler (nunca objeto cru), rootPosition no claim e respawn no commitNpc
    const prevQuat = globalThis.Quaternion;
    const prevVec3 = globalThis.Vector3;
    const assignedRotations = [];
    const propCreateOpts = [];
    const npcCreateCalls = [];
    const npcRotations = [];
    const interactCalls = [];

    class MockVector3 {
        constructor(x = 0, y = 0, z = 0) {
            this.x = x; this.y = y; this.z = z;
        }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; }
    }
    globalThis.Vector3 = MockVector3;
    globalThis.Quaternion = {
        fromEuler: (pitchRad, yawRad, rollRad) => ({
            __isQuat: true,
            pitchRad,
            yawRad,
            rollRad,
        }),
    };

    try {
        const storedProps = new Map();
        const propIdx = new BuilderSpatialIndex({ cellSizeCm: 10000 });
        let propSvc2;
        const streamer2 = createWorldStreamer({
            spatialIndex: propIdx,
            config: defaultConfig,
            listPlayers: () => [],
            onActivateItem: (it) => (it.kind === 'prop' ? propSvc2.activateProp(it.id) : true),
            onHibernateItem: () => true,
        });
        propSvc2 = createPropService({
            config: defaultConfig,
            database: {
                listProps: async () => [...storedProps.values()],
                insertProp: async (p) => { storedProps.set(p.propId, { ...p }); return true; },
                updatePropWithRev: async (p, rev) => ({ ok: true, rev: rev + 1 }),
                softDeleteProp: async () => true,
                restoreProp: async () => true,
                listLevelOverrides: async () => [],
                upsertLevelOverride: async () => true,
                deleteLevelOverride: async () => true,
            },
            spatialIndex: propIdx,
            worldStreamer: streamer2,
            worldObjectApi: {
                create: (_key, _model, opts) => {
                    propCreateOpts.push(opts);
                    const pos = new MockVector3(opts.x, opts.y, opts.z);
                    return {
                        id: 401,
                        get position() { return pos; },
                        set position(v) { pos.set(v.x, v.y, v.z); },
                        set rotation(r) { assignedRotations.push(r); },
                        setScale: () => {},
                        destroy: () => {},
                    };
                },
                destroy: () => {},
            },
            levelObjectsApi: { hide: () => true, show: () => true },
        });

        const claimed = await propSvc2.claimLevelObject({ id: 1, position: { x: 600, y: 0, z: 50 } }, {
            levelObjectKey: 'Overland:SM_Bench_Test',
            mesh: '/Game/Environment/Hogsmeade/Meshes/SM_Bench_Test.SM_Bench_Test',
            rootPosition: { x: 600, y: 0, z: 50 },
            position: { x: 600, y: 0, z: 95 },
            rotation: { pitch: 0, yaw: 90, roll: 0 },
            scale: { x: 1, y: 1, z: 1 },
            bounds: { offset: { x: 0, y: 0, z: 45 }, extent: { x: 85, y: 40, z: 45 } },
        }, 'Admin');
        assert.equal(claimed.ok, true, claimed.error || 'claimLevelObject falhou');
        assert.equal(claimed.prop.position.z, 50, 'claimLevelObject deve usar rootPosition');
        assert.equal(propCreateOpts[0].yaw, 90);

        propSvc2.applyLiveTransform({ id: 1 }, {
            propId: claimed.prop.propId,
            position: { x: 650, y: 10, z: 55 },
            rotation: { pitch: 0, yaw: 180, roll: 0 },
            scale: { x: 1.5, y: 1.5, z: 1.5 },
        }, 'Admin');
        assert.ok(assignedRotations.length >= 1 && assignedRotations[0].__isQuat === true, 'applyLiveTransform deve atribuir Quaternion.fromEuler');

        const npcSvc2 = createNpcService({
            config: defaultConfig,
            database: {
                listNpcs: async () => [],
                upsertNpc: async () => true,
                softDeleteNpc: async () => true,
            },
            spatialIndex: new BuilderSpatialIndex({ cellSizeCm: 10000 }),
            worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
            interactApi: {
                register: (opts) => { interactCalls.push({ op: 'register', id: opts.id, pos: opts.position }); },
                unregister: (id) => { interactCalls.push({ op: 'unregister', id }); },
            },
            characterApi: {
                isAllowed: () => true,
                create: (_key, modelId, opts) => {
                    npcCreateCalls.push({ modelId, opts });
                    const p = new MockVector3(opts.x, opts.y, opts.z);
                    return {
                        id: 900 + npcCreateCalls.length,
                        get position() { return p; },
                        set position(v) { p.set(v.x, v.y, v.z); },
                        get rotation() { return { x: 0, y: opts.yaw || 0, z: 0 }; },
                        set rotation(r) { npcRotations.push(r); },
                        destroy: () => {},
                    };
                },
                destroy: () => {},
            },
            listPlayers: () => [],
        });

        await npcSvc2.saveNpc({
            npcId: 'timothy_test',
            name: 'Timothy Teasdale',
            title: 'Comerciantes',
            engine: 'human',
            modelId: 'TimothyTeasdale',
            position: { x: 100, y: 200, z: 300 },
            yaw: 0,
            scale: 1,
            promptText: 'Conversar',
        }, 'Admin');
        assert.equal(npcCreateCalls.length, 1);

        npcSvc2.transformNpc({
            npcId: 'timothy_test',
            position: { x: 400, y: 500, z: 310 },
            yaw: 90,
            scale: 1.35,
        }, 'Admin');
        assert.ok(npcRotations.length >= 1 && npcRotations[0].__isQuat === true, 'transformNpc deve atribuir Quaternion.fromEuler no setter rotation');

        const committedNpc = await npcSvc2.commitNpc({
            npcId: 'timothy_test',
            position: { x: 420, y: 520, z: 310 },
            yaw: 135,
            scale: 1.35,
        }, 'Admin');
        assert.equal(committedNpc.ok, true);
        assert.equal(npcCreateCalls.length, 2, 'commitNpc humano deve garantir respawn com nova posicao/yaw/scale');
        assert.equal(npcCreateCalls[1].opts.x, 420);
        assert.equal(npcCreateCalls[1].opts.yaw, 135);
        assert.equal(npcCreateCalls[1].opts.scale, 1.35);
        assert.ok(interactCalls.some((c) => c.op === 'register' && c.pos.x === 420));
    } finally {
        globalThis.Quaternion = prevQuat;
        globalThis.Vector3 = prevVec3;
    }

    // 6. Supressao de Nametags durante menus abertos em viccs-ui e viccs-builder
    assert.match(uiClientMain, /setMenuNametagSuppressed/);
    assert.match(uiClientMain, /syncMenuNametags/);
    assert.match(uiClientMain, /Nametags\.setVisible\(desiredVisible\)/);
    assert.match(clientMain, /setBuilderNametagsSuppressed/);
    assert.match(clientMain, /Events\.emit\('viccs:ui:menuState'/);
    assert.doesNotMatch(clientMain, /Nametags\.setVisible\s*\(/);
});

test('1.17.4.0.0.7b Colliders fisicos NPC/Prop, Nametags HUD anti-overlap em F4/Book e Camera 3D com RMB no Gizmo/Voo', async () => {
    const { createColliderSyncManager, computeNpcColliderShape, computePropColliderShape } = require('../server/colliders');
    const { createPropService } = require('../server/props');
    const { createNpcService } = require('../server/npcs');

    const colliderCalls = [];
    const colliderPassCalls = [];
    const destroyedColliders = [];
    const colliderHandles = new Map();
    const mockColliderApi = {
        create: (key, shape, opts) => {
            colliderCalls.push({ key, shape, opts });
            const handle = {
                key,
                shape,
                opts,
                setCollisionFor: (player, enabled) => {
                    colliderPassCalls.push({ key, playerId: player?.id, enabled });
                },
                destroy: () => {
                    destroyedColliders.push(key);
                },
            };
            colliderHandles.set(key, handle);
            return handle;
        },
        destroy: (key) => {
            destroyedColliders.push(key);
            colliderHandles.delete(key);
        },
    };

    const colliderSync = createColliderSyncManager({ colliderApi: mockColliderApi });

    // 1. Formas geométricas de NPCs e Props + bypass durante Noclip
    const npcShape = computeNpcColliderShape({ engine: 'human', position: { x: 100, y: 200, z: 300 }, scale: 1 });
    assert.equal(npcShape.type, 'cylinder');
    assert.ok(npcShape.radius >= 30 && npcShape.height >= 150);

    const benchShape = computePropColliderShape({
        propId: 'p1',
        label: 'Banco Madeirado',
        model: '/Game/Environment/Hogwarts/Meshes/Props/SM_Bench_A.SM_Bench_A',
        position: { x: 500, y: 600, z: 100 },
        rotation: { pitch: 0, yaw: 90, roll: 0 },
        scale: { x: 1, y: 2, z: 1 },
        collision: true,
    });
    assert.equal(benchShape.type, 'box');
    assert.ok(benchShape.size.y > benchShape.size.x || benchShape.size.x > 100);
    assert.equal(benchShape.yaw, 90);

    const archSkipped = computePropColliderShape({
        propId: 'p2',
        label: 'Arco Principal',
        model: '/Game/Environment/Hogwarts/Meshes/Props/SM_Arch_A.SM_Arch_A',
        position: { x: 0, y: 0, z: 0 },
        rotation: { pitch: 0, yaw: 0, roll: 0 },
        scale: { x: 1, y: 1, z: 1 },
        collision: true,
    });
    assert.equal(archSkipped, null, 'Arcos atravessáveis não devem gerar collider box fechado');

    // 2. PropService + NpcService criam colliders reais, omitem opts.label de Character.create e emitem nametags públicos
    const charCreateOpts = [];
    let nametagSyncCount = 0;
    const storedProps = new Map();
    const idx = new BuilderSpatialIndex({ cellSizeCm: 10000 });
    let propSvc;
    const streamer = createWorldStreamer({
        spatialIndex: idx,
        config: defaultConfig,
        listPlayers: () => [],
        onActivateItem: (it) => (it.kind === 'prop' ? propSvc.activateProp(it.id) : true),
        onHibernateItem: () => true,
    });
    propSvc = createPropService({
        config: defaultConfig,
        database: {
            listProps: async () => [...storedProps.values()],
            insertProp: async (p) => { storedProps.set(p.propId, { ...p }); return true; },
            updatePropWithRev: async (p, rev) => ({ ok: true, rev: rev + 1 }),
            softDeleteProp: async () => true,
            restoreProp: async () => true,
            listLevelOverrides: async () => [],
        },
        spatialIndex: idx,
        worldStreamer: streamer,
        colliderSync,
        worldObjectApi: {
            create: (_k, _m, opts) => ({
                id: 701,
                position: { x: opts.x, y: opts.y, z: opts.z, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; } },
                rotation: { x: opts.pitch, y: opts.yaw, z: opts.roll },
                setScale: () => {},
                destroy: () => {},
            }),
            destroy: () => {},
        },
    });

    const npcSvc = createNpcService({
        config: defaultConfig,
        database: {
            listNpcs: async () => [],
            upsertNpc: async () => true,
            softDeleteNpc: async () => true,
        },
        spatialIndex: new BuilderSpatialIndex({ cellSizeCm: 10000 }),
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        colliderSync,
        onPublicNametagsChanged: () => { nametagSyncCount++; },
        characterApi: {
            isAllowed: () => true,
            create: (_k, _m, opts) => {
                charCreateOpts.push(opts);
                return { id: 801, position: { x: opts.x, y: opts.y, z: opts.z }, destroy: () => {} };
            },
            destroy: () => {},
        },
        listPlayers: () => [],
    });

    const savedNpc = await npcSvc.saveNpc({
        npcId: 'timothy_col',
        name: 'Timothy Teasdale',
        title: 'Comerciantes',
        engine: 'human',
        modelId: 'TimothyTeasdale',
        position: { x: 100, y: 200, z: 300 },
        yaw: 0,
        scale: 1,
        showNametag: true,
    }, 'Admin');
    assert.equal(savedNpc.ok, true);
    assert.equal(charCreateOpts[0].label, undefined, 'Character.create nao deve receber label para impedir overlap ImGui em HUDs');
    assert.ok(nametagSyncCount >= 1);
    assert.equal(npcSvc.listPublicNametags().length, 1);
    assert.ok(colliderCalls.some((c) => c.key === 'vb_npc:timothy_col' && c.shape.type === 'cylinder'));

    const placedProp = await propSvc.placeProp({ id: 5, position: { x: 100, y: 200, z: 300 } }, {
        model: '/Game/Environment/Hogwarts/Meshes/Props/SM_Bench_A.SM_Bench_A',
        label: 'Banco da Praça',
        position: { x: 150, y: 250, z: 300 },
        rotation: { pitch: 0, yaw: 45, roll: 0 },
        bounds: { offset: { x: 0, y: 0, z: 40 }, extent: { x: 80, y: 35, z: 40 } },
    }, 'Admin');
    assert.equal(placedProp.ok, true);
    assert.ok(colliderCalls.some((c) => c.key === `vb_prop:${placedProp.prop.propId}` && c.shape.type === 'box'));

    // Bypass de colisão apenas para jogador em Voo Livre
    colliderSync.setPlayerNoclipPass({ id: 5, connected: true }, true);
    assert.ok(colliderPassCalls.some((x) => x.playerId === 5 && x.enabled === false));
    colliderSync.setPlayerNoclipPass({ id: 5, connected: true }, false);
    assert.ok(colliderPassCalls.some((x) => x.playerId === 5 && x.enabled === true));

    // Remoção destrói colliders associados
    await npcSvc.removeNpc('timothy_col', 'Admin');
    await propSvc.removeProp({ id: 5 }, placedProp.prop.propId, 'Admin');
    assert.ok(destroyedColliders.includes('vb_npc:timothy_col'));
    assert.ok(destroyedColliders.includes(`vb_prop:${placedProp.prop.propId}`));

    // 3. Nametags anti-overlap nas HUDs (Admin F4, Livro ESC, Builder Studio, Characters, Sorting, Spells, Zones)
    const uiClient = fs.readFileSync(path.resolve(__dirname, '../../viccs-ui/client/main.js'), 'utf8');
    const uiHudHtml = fs.readFileSync(path.resolve(__dirname, '../../viccs-ui/ui/hud/index.html'), 'utf8');
    const uiHudCss = fs.readFileSync(path.resolve(__dirname, '../../viccs-ui/ui/hud/styles.css'), 'utf8');
    const uiHudApp = fs.readFileSync(path.resolve(__dirname, '../../viccs-ui/ui/hud/app.js'), 'utf8');
    const adminClient = fs.readFileSync(path.resolve(__dirname, '../../viccs-admin/client/main.js'), 'utf8');
    const charsClient = fs.readFileSync(path.resolve(__dirname, '../../viccs-characters/client/main.js'), 'utf8');
    const sortingClient = fs.readFileSync(path.resolve(__dirname, '../../viccs-sorting/client/main.js'), 'utf8');
    const spellsClient = fs.readFileSync(path.resolve(__dirname, '../../viccs-spells/client/main.js'), 'utf8');
    const zonesClient = fs.readFileSync(path.resolve(__dirname, '../../viccs-zones/client/main.js'), 'utf8');

    assert.match(uiHudHtml, /id="hud-npc-nametags"/);
    assert.match(uiHudCss, /\.hud-root\.editor-mode\s+\.hud-npc-nametags[\s\S]*display:\s*none\s*!important/);
    assert.match(uiHudApp, /renderNpcNametags/);
    assert.match(uiClient, /Events\.on\('viccs:ui:menuState'/);
    assert.match(uiClient, /Events\.on\('viccs:npcs:nametags:sync'/);
    assert.match(uiClient, /Hmp\?\.input\?\.controls\?\.held\?\.\(\)/);
    assert.match(uiClient, /Game\.areControlsLocked\(\)/);
    for (const src of [adminClient, charsClient, sortingClient, spellsClient, zonesClient]) {
        assert.match(src, /viccs:ui:menuState/);
    }

    // 4. Overlay 3D (overlay.js) nao cancela cameraHold ao perder foco no blur, e client/main.js usa FreeCam RMB
    const vm = require('node:vm');
    const overlaySrc = fs.readFileSync(path.resolve(__dirname, '../ui/overlay.js'), 'utf8');
    const builderClient = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');

    const canvasListeners = new Map();
    const winListeners = new Map();
    const overlayEmits = [];
    const mkEl = () => ({
        style: {},
        classList: { toggle: () => {}, add: () => {}, remove: () => {} },
        addEventListener: (ev, fn) => {
            if (!canvasListeners.has(ev)) canvasListeners.set(ev, []);
            canvasListeners.get(ev).push(fn);
        },
        getContext: () => ({
            clearRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
            stroke: () => {}, save: () => {}, restore: () => {}, translate: () => {},
            rotate: () => {}, closePath: () => {}, fill: () => {}, fillRect: () => {},
            strokeRect: () => {}, arc: () => {}, setLineDash: () => {}, fillText: () => {},
        }),
        width: 1360,
        height: 768,
    });
    const fakeCanvas = mkEl();
    const fakeWin = {
        innerWidth: 1360,
        innerHeight: 768,
        ViccsBuilderGizmoMath: GizmoMath,
        callEvent: (name, payload) => overlayEmits.push({ name, payload: JSON.parse(payload) }),
        document: {
            getElementById: (id) => (id === 'gizmo-canvas' ? fakeCanvas : mkEl()),
        },
        addEventListener: (ev, fn) => {
            if (!winListeners.has(ev)) winListeners.set(ev, []);
            winListeners.get(ev).push(fn);
        },
    };
    fakeWin.window = fakeWin;
    fakeWin.global = fakeWin;
    fakeWin.document = fakeWin.document;
    vm.runInNewContext(overlaySrc, fakeWin);

    for (const fn of (canvasListeners.get('mousedown') || [])) {
        fn({ button: 2, preventDefault: () => {}, clientX: 600, clientY: 380 });
    }
    assert.equal(overlayEmits.filter((e) => e.name === 'viccs:builder:overlay:cameraHold' && e.payload.active === true).length, 1);

    // Simular blur imediato (causado por Web.focusView(overlayView, false)): cameraHold NAO pode ser cancelado
    for (const fn of (winListeners.get('blur') || [])) {
        fn();
    }
    assert.equal(
        overlayEmits.filter((e) => e.name === 'viccs:builder:overlay:cameraHold' && e.payload.active === false).length,
        0,
        'blur do CEF nao pode desligar cameraHold do RMB',
    );

    // Soltura via mouseup button=2 encerra normalmente
    for (const fn of (winListeners.get('mouseup') || [])) {
        fn({ button: 2 });
    }
    assert.equal(
        overlayEmits.filter((e) => e.name === 'viccs:builder:overlay:cameraHold' && e.payload.active === false).length,
        1,
    );

    assert.match(builderClient, /ensureFreeCamActive/);
    assert.match(builderClient, /Camera\.getLookInput\?\.\(\)/);
    assert.match(builderClient, /Camera\?\.setPose\?\.\(/);
    assert.match(builderClient, /setMouseLookSwallow/);
});

test('1.17.4.0.0.7d ShopService, CatalogService, Reward/Dialogue string audioCue & hmp-inventory fixes, and Studio list UI', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const { createDatabase } = require('../server/database');
    const { createCatalogService } = require('../server/catalogs');
    const { createShopService } = require('../server/shops');
    const { createRewardService } = require('../server/rewards');
    const { createDialogueService } = require('../server/dialogues');
    const { normalizeShopInput } = require('../shared/validation');

    // 1. Database migration v3 inclui viccs_npc_shops
    const sqlRan = [];
    const fakeMysql = {
        migrate: async (_res, list) => {
            for (const m of list) {
                for (const s of m.statements) sqlRan.push(s);
            }
        },
        query: async () => [],
    };
    const db = createDatabase({ mysql: fakeMysql });
    await db.init();
    assert.ok(sqlRan.some((s) => s.includes('CREATE TABLE IF NOT EXISTS viccs_npc_shops')));

    // 2. normalizeShopInput valida oferta buy/sell/estoque/VFX/SFX/animacao
    const normShop = normalizeShopInput({
        label: 'Botica da Pippin',
        greeting: 'Bem-vindo!',
        thanksBuyMsg: 'Obrigado pela preferência!',
        offers: [
            { item: 'wiggenweld_potion', buyPrice: 35, sellPrice: 15, stock: 12, maxQuantity: 5 },
            { item: 'sealed_letter', buyPrice: null, sellPrice: 20, unlimitedStock: true },
        ],
    }, { config: defaultConfig, actorName: 'Staff' });
    assert.equal(normShop.ok, true);
    assert.equal(normShop.value.shopId, 'botica_da_pippin');
    assert.equal(normShop.value.offers.length, 2);
    assert.equal(normShop.value.offers[0].buyPrice, 35);
    assert.equal(normShop.value.offers[1].sellPrice, 20);
    assert.equal(normShop.value.offers[1].stock, null);

    // 3. Mock hmp-inventory, hmp-shops, viccs-spells, viccs-ui & CatalogService + ShopService
    const registeredShops = new Map();
    const invItems = [
        { name: 'sealed_letter', label: 'Carta Selada', category: 'Quest', icon: '', referenceValue: 5, maxStack: 1, native: false },
        { name: 'wiggenweld_potion', label: 'Poção Wiggenweld', category: 'Potions', icon: '', referenceValue: 35, maxStack: 25, native: true },
        { name: 'pumpkin_juice', label: 'Suco de Abóbora', category: 'Consumables', icon: '', referenceValue: 12, maxStack: 20, native: false },
    ];
    const playerBags = new Map();
    let playerGalleons = 200;

    const fakeInventoryApi = {
        items: {
            list: () => invItems,
            get: (id) => invItems.find((x) => x.name === id) || null,
        },
        inventory: {
            get: async () => ({ items: [...playerBags.entries()].map(([name, count]) => ({ name, count })) }),
            add: async (_p, item, qty) => {
                playerBags.set(item, (playerBags.get(item) || 0) + qty);
                return { ok: true, added: qty };
            },
            remove: async (_p, item, qty) => {
                const cur = playerBags.get(item) || 0;
                if (cur < qty) return { ok: false };
                playerBags.set(item, cur - qty);
                return { ok: true, removed: qty };
            },
            has: async (_p, item, qty) => (playerBags.get(item) || 0) >= qty,
        },
    };
    const fakeShopsApi = {
        shops: {
            register: (spec) => {
                registeredShops.set(spec.id, spec);
                return () => registeredShops.delete(spec.id);
            },
            unregister: (id) => registeredShops.delete(id),
            get: (id) => registeredShops.get(id) || null,
            list: () => [...registeredShops.values()],
        },
        currencies: {
            balance: async () => ({ balance: playerGalleons }),
        },
        transactions: {
            buy: async (_p, shopId, offerId, qty) => {
                const shop = registeredShops.get(shopId);
                const off = shop.offers.find((o) => o.id === offerId);
                const total = off.buyPrice * qty;
                if (playerGalleons < total) throw new Error('Galeões insuficientes.');
                playerGalleons -= total;
                if (off.stock !== null) off.stock -= qty;
                await fakeInventoryApi.inventory.add(null, off.item, qty);
                return { item: off.item, quantity: qty, total };
            },
            sell: async (_p, shopId, offerId, qty) => {
                const shop = registeredShops.get(shopId);
                const off = shop.offers.find((o) => o.id === offerId);
                const ok = await fakeInventoryApi.inventory.remove(null, off.item, qty);
                if (!ok.ok) throw new Error('Item insuficiente na mochila.');
                const total = off.sellPrice * qty;
                playerGalleons += total;
                return { item: off.item, quantity: qty, total };
            },
        },
    };

    const audioCues = [];
    const notifications = [];
    const fakeViccsUi = {
        audioCue: (_p, cue) => audioCues.push(cue),
        notify: (_p, msg) => notifications.push(msg),
    };
    const npcReactions = [];
    const emitted = [];
    const fakePlayer = {
        id: 55,
        connected: true,
        nickname: 'Alaric',
        house: 'ravenclaw',
        position: { x: 100, y: 200, z: 50 },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    const catalogSvc = createCatalogService({
        getInventoryApi: () => fakeInventoryApi,
        getSpellsApi: () => ({ spells: { getCatalog: () => [{ id: 'lumos', name: 'Lumos', category: 'utility' }] } }),
        getCoreApi: () => ({ groups: { list: () => [{ id: 'student', label: 'Estudante' }] } }),
        getViccsCore: () => ({ era: { getCurrentEra: () => '1890', listEras: () => ['1890'] } }),
        getShopsApi: () => fakeShopsApi,
    });
    const studioCatalogs = catalogSvc.buildStudioCatalogs({ dialogues: [], shops: [] });
    assert.ok(studioCatalogs.items.list.some((i) => i.id === 'sealed_letter'));
    assert.ok(studioCatalogs.spells.some((s) => s.id === 'lumos'));
    assert.ok(studioCatalogs.sfx.some((s) => s.id === 'fgb_magic_item_pickup_Play'));
    assert.ok(studioCatalogs.vfx.some((v) => v.assetPath.includes('VFX_NS_Accio_AOE')));

    const shopSvc = createShopService({
        config: defaultConfig,
        database: { listShops: async () => [], upsertShop: async () => true, softDeleteShop: async () => true },
        getShopsApi: () => fakeShopsApi,
        getInventoryApi: () => fakeInventoryApi,
        getCoreApi: () => ({ characters: { active: () => ({ id: 9, name: 'Alaric' }) }, groups: { has: async () => true } }),
        getAudioApi: () => null,
        getViccsUiApi: () => fakeViccsUi,
        onNpcReaction: (npcId, anim) => npcReactions.push({ npcId, anim }),
    });

    const savedRes = await shopSvc.saveShop({
        shopId: 'shop_pippin',
        label: 'Poções Pippin',
        npcId: 'npc_pippin',
        thanksBuyMsg: 'Obrigado! Beba com sabedoria.',
        thanksSellMsg: 'Ótimos ingredientes!',
        thanksAnim: 'gesture_greet_ronen',
        offers: [
            { item: 'wiggenweld_potion', buyPrice: 35, sellPrice: 15, stock: 10 },
        ],
    }, 'Staff');
    assert.equal(savedRes.ok, true);
    assert.ok(registeredShops.has('shop_pippin'));

    const npc = { npcId: 'npc_pippin', name: 'Parry Pippin', title: 'Boticário', position: { x: 105, y: 205, z: 50 } };
    const openRes = await shopSvc.openShopForPlayer(fakePlayer, 'shop_pippin', npc);
    assert.equal(openRes.ok, true);
    assert.equal(openRes.payload.balance, 200);
    assert.ok(emitted.some((e) => e.ev === 'viccs:builder:shop:open'));
    assert.ok(audioCues.every((c) => typeof c === 'string'), 'audioCue must receive strings, never objects');

    const buyRes = await shopSvc.executeBuy(fakePlayer, 'shop_pippin', savedRes.shop.offers[0].id, 2);
    assert.equal(buyRes.ok, true);
    assert.equal(playerGalleons, 130);
    assert.equal(buyRes.payload.lastTrade.message, 'Obrigado! Beba com sabedoria.');
    assert.equal(npcReactions.some((r) => r.npcId === 'npc_pippin' && r.anim === 'gesture_greet_ronen'), true);
    assert.ok(emitted.some((e) => e.ev === 'viccs:builder:shop:fx' && e.data.vfx.includes('VFX_NS_Accio_AOE')));

    const sellRes = await shopSvc.executeSell(fakePlayer, 'shop_pippin', savedRes.shop.offers[0].id, 1);
    assert.equal(sellRes.ok, true);
    assert.equal(playerGalleons, 145);

    // 4. Rewards & Dialogues usam hmp-inventory + string audioCue + openShop em opcoes
    const rewardSvc = createRewardService({
        config: defaultConfig,
        getInventoryApi: () => fakeInventoryApi,
        viccsUiApi: fakeViccsUi,
    });
    const openedFromDialogue = [];
    const dlgSvc = createDialogueService({
        config: defaultConfig,
        database: { listDialogues: async () => [], upsertDialogue: async () => true, softDeleteDialogue: async () => true, getClaim: async () => null, recordClaim: async () => true },
        rewardService: rewardSvc,
        coreApi: { characters: { active: () => ({ id: 9, name: 'Alaric' }) } },
        getInventoryApi: () => fakeInventoryApi,
        viccsUiApi: fakeViccsUi,
        onOpenShop: async (_p, npcId, shopId) => openedFromDialogue.push({ npcId, shopId }),
    });
    await dlgSvc.saveDialogue({
        dialogueId: 'dlg_shop_link',
        label: 'Boas vindas com Loja',
        start: 'n1',
        nodes: {
            n1: {
                speaker: 'Pippin',
                text: 'Aceite esta carta e veja minha loja!',
                audioCue: 'UI_Menu_Open',
                options: [
                    { id: 'o_go', label: 'Receber Carta e Abrir Loja', rewards: [{ type: 'item', itemId: 'sealed_letter', count: 1 }], openShop: true, shopId: 'shop_pippin', end: true },
                ],
            },
        },
    }, 'Staff');
    await dlgSvc.openDialogue(fakePlayer, npc, { dialogueId: 'dlg_shop_link' });
    const choiceRes = await dlgSvc.chooseOption(fakePlayer, 'o_go');
    assert.equal(choiceRes.openedShop, true);
    assert.equal(playerBags.get('sealed_letter'), 1);
    assert.equal(openedFromDialogue[0].shopId, 'shop_pippin');
    assert.ok(audioCues.every((c) => typeof c === 'string'));

    // 5. Studio HTML/JS & Shop Client/UI contracts
    const studioHtml = fs.readFileSync(path.resolve(__dirname, '../ui/studio/index.html'), 'utf8');
    const studioApp = fs.readFileSync(path.resolve(__dirname, '../ui/studio/app.js'), 'utf8');
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));

    assert.equal(studioHtml.includes('id="inp-npc-shop"'), false, 'raw inp-npc-shop text input must be replaced by sel-npc-shop list');
    assert.equal(studioHtml.includes('id="inp-node-anim"'), false, 'raw inp-node-anim text input must be replaced by sel-node-anim list');
    assert.ok(studioHtml.includes('id="sel-npc-shop"'));
    assert.ok(studioHtml.includes('id="sel-node-anim"'));
    assert.ok(studioHtml.includes('id="sel-node-sfx"'));
    assert.ok(studioHtml.includes('id="sel-node-vfx"'));
    assert.ok(studioHtml.includes('id="tab-shops"'));
    assert.ok(studioApp.includes('createInlineItemPicker'));
    assert.ok(studioApp.includes('createFlagPicker'));
    assert.equal(studioApp.includes("inpVal.value = `${rew.itemId"), false);
    assert.ok(pkg.mafiahub.clientScripts.includes('client/shop-view.js'));

    // 6. Client shop-view.js executes Audio.playSound, Fx.spawn/destroy & Camera.lookAt/restore
    const fxSpawned = [];
    const fxDestroyed = [];
    const soundsPlayed = [];
    const webShown = [];
    const clientScope = {
        console,
        JSON,
        Number,
        String,
        Boolean,
        setTimeout,
        clearTimeout,
        Set,
        Map,
        Web: {
            createView: () => 99,
            on: (_id, ev, fn) => { if (ev === 'viccs:builder:shop:ready') fn(); },
            emit: () => {},
            showView: (id) => webShown.push(id),
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        Camera: { lookAt: () => {}, clearLookAt: () => {}, restore: () => {} },
        Audio: { playSound: (s) => soundsPlayed.push(s) },
        Fx: {
            spawn: (pathStr, pos) => { fxSpawned.push({ pathStr, pos }); return 701; },
            destroy: (h) => fxDestroyed.push(h),
        },
        LocalPlayer: { getPosition: () => ({ x: 0, y: 0, z: 0 }) },
    };
    clientScope.globalThis = clientScope;
    vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../client/shop-view.js'), 'utf8'), clientScope);
    const shopCtrl = clientScope.globalThis.__viccsBuilderShopClient.createShopController({
        Hmp: { input: { controls: { acquire: () => ({ release: () => {} }) } } },
        events: { emitServer: () => {} },
    });
    shopCtrl.showShop(openRes.payload);
    assert.deepEqual(webShown, [99]);
    shopCtrl.playWorldEffects({ cue: 'fgb_magic_item_pickup_Play', vfx: '/Game/VFX/Particles/Magic/Accio/VFX_NS_Accio_AOE.VFX_NS_Accio_AOE', position: npc.position, durationMs: 900 });
    assert.deepEqual(soundsPlayed, ['fgb_magic_item_pickup_Play']);
    assert.equal(fxSpawned.length, 1);
    shopCtrl.destroy();
    assert.deepEqual(fxDestroyed, [701]);

    // 7. Shop UI NUI renders items, filters Buy/Sell, computes quantity & triggers events cleanly
    const shopUiElements = new Map();
    const mkShopEl = (tag, id = '') => {
        const set = new Set();
        const el = {
            id,
            tagName: tag.toUpperCase(),
            value: '',
            textContent: '',
            innerHTML: '',
            disabled: false,
            max: '20',
            children: [],
            listeners: {},
            attrs: {},
            style: {},
            offsetWidth: 100,
            classList: {
                add: (...c) => c.forEach((x) => set.add(x)),
                remove: (...c) => c.forEach((x) => set.delete(x)),
                toggle: (c, f) => (f === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (f ? set.add(c) : set.delete(c))),
                contains: (c) => set.has(c),
            },
            setAttribute(k, v) { this.attrs[k] = String(v); },
            getAttribute(k) { return this.attrs[k]; },
            addEventListener(ev, fn) { this.listeners[ev] = fn; },
            append(...a) { this.children.push(...a); },
            appendChild(a) { this.children.push(a); },
        };
        if (id) shopUiElements.set(id, el);
        return el;
    };
    for (const sid of [
        'shop-shell', 'shop-inspector', 'shop-divider', 'shop-title', 'shop-npc-sub',
        'shop-test-badge', 'shop-balance-pill', 'shop-balance-val', 'shop-speech-bar',
        'shop-speech-speaker', 'shop-speech-text', 'inp-shop-search', 'sel-shop-category',
        'shop-catalog-list', 'shop-inspector-empty', 'shop-inspector-body', 'insp-icon',
        'insp-category', 'insp-name', 'insp-desc', 'insp-stock', 'insp-owned',
        'insp-buy-price', 'insp-sell-price', 'inp-trade-qty', 'btn-trade-buy',
        'btn-trade-sell', 'btn-qty-dec', 'btn-qty-inc', 'btn-qty-max', 'btn-shop-close',
    ]) mkShopEl('div', sid);
    shopUiElements.get('inp-trade-qty').value = '1';
    const shopWinListeners = new Map();
    const shopUiSent = [];
    const shopUiScope = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        JSON,
        Set,
        setTimeout,
        clearTimeout,
        document: {
            documentElement: mkShopEl('html'),
            getElementById: (id) => shopUiElements.get(id) || mkShopEl('div', id),
            querySelectorAll: () => [],
            createElement: (tag) => mkShopEl(tag),
        },
        callEvent: (ev, raw) => shopUiSent.push({ ev, data: JSON.parse(raw) }),
    };
    shopUiScope.window = {
        ...shopUiScope,
        addEventListener: (ev, fn) => shopWinListeners.set(ev, fn),
    };
    shopUiScope.self = shopUiScope.window;
    vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../ui/shop/app.js'), 'utf8'), shopUiScope);
    shopWinListeners.get('viccs:builder:shop:state')({ detail: buyRes.payload });
    assert.equal(shopUiElements.get('shop-balance-val').textContent, '130');
    assert.equal(shopUiElements.get('shop-speech-text').textContent, 'Obrigado! Beba com sabedoria.');
    assert.equal(shopUiElements.get('shop-catalog-list').children.length, 1);
    shopUiElements.get('btn-trade-buy').listeners.click();
    assert.ok(shopUiSent.some((e) => e.ev === 'viccs:builder:shop:buy' && e.data.shopId === 'shop_pippin'));
});

test('1.17.4.0.0.7e viccs-builder: SFX nativos categorizados, animacoes por ID curado, CcdWire retry e ESC no Studio', async () => {
    const { CURATED_SFX_CUES, CURATED_NPC_ANIMATIONS } = require('../shared/constants');
    const { createNpcService } = require('../server/npcs');
    const { createDialogueService } = require('../server/dialogues');

    const categories = new Set(CURATED_SFX_CUES.map((c) => c.category));
    assert.ok(categories.has('Saudações & Diálogo HL'));
    assert.ok(categories.has('Comércio & Gringotts HL'));
    assert.ok(CURATED_NPC_ANIMATIONS.some((a) => a.id === 'gesture_greet_ronen'));

    // Verifica que animacao por ID curado funciona e retry pos-spawn de Character.create executa
    const playedClips = [];
    const npcHandle = {
        playClip: (clip, opts) => {
            playedClips.push({ clip, opts });
            return true;
        },
        destroy: () => {},
    };
    const svc = createNpcService({
        config: defaultConfig,
        database: { listNpcs: async () => [], upsertNpc: async () => {} },
        spatialIndex: { upsert: () => '0:0', remove: () => {} },
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        characterApi: {
            isAllowed: () => true,
            canPlayClip: () => true,
            create: () => npcHandle,
            destroy: () => {},
        },
        interactApi: { register: () => 'int_1', unregister: () => {} },
        listPlayers: () => [],
    });

    const npcRes = await svc.saveNpc({
        npcId: 'npc_voice_test',
        name: 'Prof. Ronen',
        modelId: 'AbrahamRonen',
        position: { x: 100, y: 200, z: 300 },
        animations: { mode: 'loop', items: [{ id: 'gesture_greet_ronen', loop: false }] },
    }, 'Tester');
    assert.equal(npcRes.ok, true);
    assert.match(npcRes.npc.animations.items[0].clip, /HandWave_LftHnd|AncMag_Wave/);

    const animTriggerOk = svc.triggerDialogueNodeAnimation('npc_voice_test', 'gesture_think');
    assert.equal(animTriggerOk, true);
    assert.ok(playedClips.some((c) => c.clip.includes('Think_HighInt')));

    // 1.17.4.0.0.7f: Remapeia clipe quebrado do Ronen para animacao generica valida no NPC ativo
    const resolvedLegacyBroken = svc.triggerDialogueNodeAnimation('npc_voice_test', '/Game/Animation/Human/AnimForge/Body/PoseGroups/_Professors/Abraham_Ronen/HndsBent/Layered_Animation/Greet/Hu_AM_CONV_Ronen_Greet_v01_anm.Hu_AM_CONV_Ronen_Greet_v01_anm');
    assert.equal(resolvedLegacyBroken, true);
    assert.ok(playedClips.some((c) => c.clip.includes('Hu_BM_AncMag_Wave_anm')));

    // Emite viccs:builder:shop:fx ao abrir dialogo (nao depende apenas de ViccsUi.audioCue)
    const fxEmits = [];
    const dlgPlayer = {
        id: 55,
        connected: true,
        nickname: 'Luna',
        position: { x: 100, y: 200, z: 300 },
        emit: (ev, raw) => fxEmits.push({ ev, data: JSON.parse(raw) }),
    };
    const dlg = createDialogueService({
        config: defaultConfig,
        database: { listDialogues: async () => [], upsertDialogue: async () => {} },
        rewardService: { validateAgainstLimits: () => ({ ok: true }) },
        coreApi: { characters: { active: () => ({ id: 9, name: 'Luna Lovegood' }) } },
        onNodeFx: (p, npcId, fx) => p.emit('viccs:builder:shop:fx', JSON.stringify(fx)),
        viccsUiApi: { audioCue: () => true },
    });
    svc.destroyAllRuntime();

    const saved = normalizeDialogueInput({
        dialogueId: 'dlg_test_sfx',
        label: 'Teste Voz',
        start: 'n1',
        nodes: {
            n1: {
                speaker: '{npc.name}',
                text: 'Bem-vindo!',
                audioCue: 'UI_Notification_General',
                options: [{ id: 'o1', label: 'Tchau', end: true }],
            },
        },
    });
    assert.equal(saved.ok, true);
    await dlg.saveDialogue(saved.value, 'Tester');
    await dlg.openDialogue(dlgPlayer, npcRes.npc, { dialogueId: 'dlg_test_sfx' });
    assert.ok(fxEmits.some((e) => e.ev === 'viccs:builder:shop:fx' && e.data.cue === 'UI_Notification_General'));

    const shopViewSrc = fs.readFileSync(path.resolve(__dirname, '../client/shop-view.js'), 'utf8');
    const studioAppSrc = fs.readFileSync(path.resolve(__dirname, '../ui/studio/app.js'), 'utf8');
    const builderClientSrc = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');
    assert.match(shopViewSrc, /Audio\.playSoundAt/);
    assert.match(studioAppSrc, /groupByCategory/);
    assert.match(studioAppSrc, /ev\.key === 'Escape'/);
    assert.match(builderClientSrc, /viccs:ui:overlayClosed/);

    assert.ok(!CURATED_NPC_ANIMATIONS.some((a) => String(a.clip).includes('Ronen_Greet')));
    assert.ok(!CURATED_NPC_ANIMATIONS.some((a) => String(a.clip).includes('Sit_HndsLap')));
    assert.ok(!CURATED_SFX_CUES.some((s) => s.id === 'Nurturing_Brewing_CompleteBrewing_Play'));
    assert.ok(!/Audio\.playSoundAt\([^\n]*\{[^\n]*range/.test(shopViewSrc), 'shop-view nao deve passar { range } invalido ao Audio.playSoundAt do cliente');
    assert.match(shopViewSrc, /is2dUiCue/);
    assert.match(shopViewSrc, /loadBank/);
    const { sanitizeAudioCue, sanitizeAnimPath, sanitizeVfxPath, dispatchWorldAudioFx } = require('../shared/validation');
    assert.equal(sanitizeAudioCue('Nurturing_Brewing_CompleteBrewing_Play'), 'fgb_magic_item_pickup_Play');
    assert.equal(sanitizeAudioCue('Nurturing_Brewing_CauldronSpawn_Play'), 'fgb_magic_item_pickup_Play');
    assert.equal(
        sanitizeAnimPath('/Game/Animation/Human/AnimForge/Body/PoseGroups/_Professors/Abraham_Ronen/HndsBent/Layered_Animation/Greet/Hu_AM_CONV_Ronen_Greet_v01_anm.Hu_AM_CONV_Ronen_Greet_v01_anm'),
        '/Game/Animation/Human/Hu_BM_AncMag_Wave_anm.Hu_BM_AncMag_Wave_anm',
    );
    assert.equal(
        sanitizeVfxPath('/Game/VFX/Niagara/AmbientFX/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local'),
        '/Game/VFX/Niagara/AmbientFX/Dust/VFX_NS_DustMotes_Local.VFX_NS_DustMotes_Local',
    );
    const fxSent = [];
    const defaultFxRes = dispatchWorldAudioFx({
        player: { id: 88, connected: true, emit: (ev, raw) => fxSent.push({ ev, data: JSON.parse(raw) }) },
        cue: 'open',
        position: { x: 10, y: 20, z: 30 },
        positional: true,
        audioApi: {
            catalog: { resolve: (c) => (c === 'open' ? 'UI_Menu_Open' : c), bankFor: () => 'UI_AKB' },
            sounds: { playForPlayer: () => 'hmpaud:test1' },
        },
    });
    assert.equal(defaultFxRes.audioPlayedByServer, false, 'por padrao delega execucao/retry de Audio.playSound ao client sem bloqueio');
    assert.equal(defaultFxRes.cue, 'UI_Menu_Open');
    assert.equal(fxSent[0].data.bank, 'UI_AKB');
    const serverFxRes = dispatchWorldAudioFx({
        player: { id: 89, connected: true, emit: () => {} },
        cue: 'open',
        preferServerAudio: true,
        audioApi: {
            catalog: { resolve: (c) => (c === 'open' ? 'UI_Menu_Open' : c), bankFor: () => 'UI_AKB' },
            sounds: { playForPlayer: () => 'hmpaud:test2' },
        },
    });
    assert.equal(serverFxRes.audioPlayedByServer, true);
    const studioHtml = fs.readFileSync(path.resolve(__dirname, '../ui/studio/index.html'), 'utf8');
    assert.match(studioHtml, /<select id="inp-node-speaker"/);
    const hmpInvClient = fs.readFileSync(path.resolve(__dirname, '../../hmp-inventory/dist/client.js'), 'utf8');
    const hmpInvServer = fs.readFileSync(path.resolve(__dirname, '../../hmp-inventory/dist/server.js'), 'utf8');
    assert.match(hmpInvClient, /DEFAULT_VIEW_URL = "fw:\/\/resources\/viccs-ui\/ui\/inventory\/index\.html"/);
    assert.match(hmpInvServer, /url: "fw:\/\/resources\/viccs-ui\/ui\/inventory\/index\.html"/);
    const { createCatalogService } = require('../server/catalogs');
    const catalog = createCatalogService({});
    assert.ok(catalog.queryItems({ query: 'magic_bag_expander' }).items.some((i) => i.id === 'magic_bag_expander'));

    // Fallback ViccsUi.audioCue quando preferServerAudio=true e hmp-audio nao toca no servidor
    const viccsCueCalls = [];
    const fallbackFxRes = dispatchWorldAudioFx({
        player: { id: 90, connected: true, emit: () => {} },
        cue: 'fgb_magic_item_pickup_Play',
        preferServerAudio: true,
        audioApi: null,
        viccsUiApi: { audioCue: (p, c) => { viccsCueCalls.push({ id: p.id, c }); return true; } },
    });
    assert.equal(fallbackFxRes.audioPlayedByServer, true);
    assert.deepEqual(viccsCueCalls, [{ id: 90, c: 'fgb_magic_item_pickup_Play' }]);

    const shopsSrc = fs.readFileSync(path.resolve(__dirname, '../server/shops.js'), 'utf8');
    assert.match(shopsSrc, /preferServerAudio:\s*true/);
    const builderPkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));
    assert.ok(builderPkg.mafiahub.resourceDependencies.some((d) => d.name === 'hmp-audio'));
});

test('1.17.4.0.0.7k viccs-builder: catalogo sem sockets vazios, comportamento de viccs-locations no NPC Creator, transicao suave HL e visibilidade de props', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const propCatalog = require('../../../data/viccs-builder-catalog.json');
    const { NPC_INTERACTION_MODES, buildSmoothTransitionChain } = require('../shared/constants');
    const { BuilderSpatialIndex } = require('../shared/spatial-index');
    const { normalizeNpcInput } = require('../shared/validation');
    const { createCatalogService } = require('../server/catalogs');
    const { createPropService } = require('../server/props');
    const { createNpcService } = require('../server/npcs');

    // 1. Limpeza do catalogo de props (sem _ConvSocket_L, RaceRing fora de Iluminacao, renderRisk marcado)
    assert.equal(
        propCatalog.items.some((i) => String(i.model || '').includes('_ConvSocket')),
        false,
        'Sockets de camera sem geometria (_ConvSocket) nao devem permanecer no catalogo',
    );
    const raceRing = propCatalog.items.find((i) => String(i.model || '').includes('RaceRing'));
    assert.ok(raceRing && raceRing.category !== 'Iluminação & Braseiros');
    const sublevelLight = propCatalog.items.find((i) => i.category === 'Iluminação & Braseiros' && i.renderRisk === 'sublevel');
    assert.ok(sublevelLight, 'Luzes de subníveis de Hogwarts devem carregar renderRisk=sublevel');

    const worldCreateCalls = [];
    let handleVirtualWorld = null;
    const propSvc = createPropService({
        config: defaultConfig,
        database: {
            listProps: async () => [],
            insertProp: async () => true,
            updatePropWithRev: async (_p, rev) => ({ ok: true, rev: rev + 1 }),
            softDeleteProp: async () => true,
            restoreProp: async () => true,
            upsertProp: async () => true,
            listLevelOverrides: async () => [],
        },
        spatialIndex: new BuilderSpatialIndex(),
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        worldObjectApi: {
            isAllowed: () => true,
            create: (model, pos, opts) => {
                worldCreateCalls.push({ model, pos, opts });
                return {
                    id: 'wo_test_1',
                    setVirtualWorld: (vw, map) => { handleVirtualWorld = { vw, map }; },
                    destroy: () => {},
                };
            },
            destroy: () => {},
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    const probeSocket = propSvc.probeModel('/Game/RiggedObjects/Props/Conversation/SM_ConvSocket_L/SM_ConvSocket_L');
    assert.equal(probeSocket.ok, false);
    const probeSub = propSvc.probeModel('/Game/Levels/Overland/HOG/HOG_DADA/HOG_DADA_SUB_Lighting_ART.BP_WallSconce_01');
    assert.equal(probeSub.ok, true);
    assert.ok(probeSub.warning);

    worldCreateCalls.length = 0;
    const placeRes = await propSvc.placeProp({
        id: 1,
        position: { x: 100, y: 200, z: 300 },
    }, {
        model: '/Game/Environment/Camp/SM_CampA_Brazier_A.SM_CampA_Brazier_A',
        label: 'Braseiro',
        position: { x: 100, y: 200, z: 300 },
        map: 'Sil_LondonDungeon_DungeonMap',
        areaId: 'Sil_LondonDungeon_DungeonMap',
        virtualWorld: 2,
    }, 'Tester');
    assert.equal(placeRes.ok, true);
    assert.equal(worldCreateCalls.length, 1);
    assert.equal('areaId' in worldCreateCalls[0].opts, false, 'WorldObject.create nao deve receber chave nao suportada areaId');
    assert.equal(worldCreateCalls[0].opts.virtualWorld, 2);
    assert.equal(worldCreateCalls[0].opts.map, 'Sil_LondonDungeon_DungeonMap');
    assert.deepEqual(handleVirtualWorld, { vw: 2, map: 'Sil_LondonDungeon_DungeonMap' });

    // 2. Comportamentos de viccs-locations integrados ao NPC Creator e sem lojas removidas
    const catalogSvc = createCatalogService({});
    const studioCats = catalogSvc.buildStudioCatalogs();
    const locIds = (studioCats.locationInteractions || []).map((i) => i.id);
    assert.ok(locIds.includes('ollivanders_stage'));
    assert.ok(locIds.includes('gringotts_counter'));
    assert.ok(locIds.includes('shop:ollivanders_diagon'));
    assert.equal(locIds.includes('shop:potages_diagon'), false, 'Lojas removidas de viccs-locations.json nao devem aparecer');
    assert.ok(NPC_INTERACTION_MODES.some((m) => m.id === 'location_behavior'));

    const npcNorm = normalizeNpcInput({
        npcId: 'npc_olivaras_builder',
        name: 'Olivaras Builder',
        modelId: 'GerboldOllivander',
        position: { x: 10, y: 20, z: 30 },
        interaction: { primaryAction: 'location_behavior' },
        links: { locationBehaviorId: 'ollivanders_stage' },
        animations: {
            mode: 'sequence',
            smoothTransitions: true,
            items: [
                { id: 'idle_hands_back', loop: false, durationMs: 1800 },
                { id: 'idle_hands_fold', loop: false, durationMs: 1800 },
                { id: 'idle_hands_clasp', loop: false, durationMs: 1800 },
            ],
        },
    }, { config: defaultConfig });
    assert.equal(npcNorm.ok, true);
    assert.equal(npcNorm.value.interaction.primaryAction, 'location_behavior');
    assert.equal(npcNorm.value.links.locationBehaviorId, 'ollivanders_stage');
    assert.equal(npcNorm.value.animations.smoothTransitions, true);

    // 3. Cadeia de transicao suave entre PoseGroups opostos e nao-skip do clipe #2 pelo retry 950ms
    const chain = buildSmoothTransitionChain(
        '/Game/Animation/Human/AnimForge/Body/PoseGroups/CONV_HndsBack/Idle/HU_CONV_HndsBack_Idle_anm.HU_CONV_HndsBack_Idle_anm',
        '/Game/Animation/Human/AnimForge/Body/PoseGroups/CONV_HndsFold/Idle/HU_CONV_HndsFold_Idle_anm.HU_CONV_HndsFold_Idle_anm',
    );
    assert.ok(chain.length >= 2, 'Transicao entre HndsBack e HndsFold deve passar por HndsDown + HndsDown_2HndsFold');
    assert.ok(chain.some((s) => s.clip.includes('HndsDown')));

    const played = [];
    const fastNpcSvc = createNpcService({
        config: { ...defaultConfig, npc: { ...defaultConfig.npc, animationTickMs: 120 } },
        database: { listNpcs: async () => [], upsertNpc: async () => {} },
        spatialIndex: { upsert: () => '0:0', remove: () => {} },
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        characterApi: {
            isAllowed: () => true,
            canPlayClip: () => true,
            create: () => ({ playClip: (clip, opts) => { played.push({ clip, opts }); return true; }, destroy: () => {} }),
            destroy: () => {},
        },
        interactApi: { register: () => 'int_seq', unregister: () => {} },
        listPlayers: () => [{ id: 1, connected: true, position: { x: 10, y: 20, z: 30 } }],
    });

    fastNpcSvc.startAnimationScheduler();
    await fastNpcSvc.saveNpc(npcNorm.value, 'Tester');
    await new Promise((r) => setTimeout(r, 3900));
    fastNpcSvc.destroyAllRuntime();

    const idxBack = played.findIndex((c) => c.clip.includes('HndsBack_Idle'));
    const idxFold = played.findIndex((c) => c.clip.includes('HndsFold_Idle'));
    assert.ok(idxBack >= 0, 'Clipe #1 (HndsBack) deve tocar primeiro');
    assert.ok(idxFold > idxBack, 'Clipe #2 (HndsFold) deve tocar em sequencia sem ser sobrescrito pelo retry pos-spawn');
    assert.ok(
        played.slice(idxBack + 1, idxFold).some((c) => c.clip.includes('HndsDown')),
        'Deve executar ponte/transicao HndsDown entre Clipe #1 e Clipe #2 quando smoothTransitions=true',
    );

    const studioHtml = fs.readFileSync(path.resolve(__dirname, '../ui/studio/index.html'), 'utf8');
    const studioApp = fs.readFileSync(path.resolve(__dirname, '../ui/studio/app.js'), 'utf8');
    const clientMain = fs.readFileSync(path.resolve(__dirname, '../client/main.js'), 'utf8');
    const builderServerMain = fs.readFileSync(path.resolve(__dirname, '../server/main.js'), 'utf8');
    assert.match(studioHtml, /id="sel-npc-location-behavior"/);
    assert.match(studioHtml, /id="chk-npc-anim-smooth"/);
    assert.match(studioApp, /locationInteractions/);
    assert.match(studioApp, /Subnível HL/);
    assert.match(clientMain, /schedulePropVisibilityCheck/);
    assert.match(builderServerMain, /triggerNpcLocationBehavior/);
});

test('1.17.4.0.0.7l Dialogue options support triggering viccs-locations interactions and Studio UI exposes selector', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const os = require('node:os');
    const { normalizeDialogueInput } = require('../shared/validation');
    const { createDialogueService } = require('../server/dialogues');
    const { createCatalogService } = require('../server/catalogs');
    const defaultCfg = require('../config/default.json');

    const norm = normalizeDialogueInput({
        dialogueId: 'dlg_ollivanders_test',
        title: 'Olivaras Atendente',
        startNode: 'root',
        nodes: {
            root: {
                speaker: 'Olivaras',
                text: 'Pronto para sua varinha?',
                options: [
                    {
                        id: 'opt_wand',
                        label: 'Iniciar Cerimonia',
                        locationBehaviorId: 'ollivanders_stage',
                        end: true,
                    },
                ],
            },
        },
    }, { config: defaultCfg });
    assert.equal(norm.ok, true);
    assert.equal(norm.value.nodes.root.options[0].locationBehaviorId, 'ollivanders_stage');

    const tmpLoc = path.join(os.tmpdir(), `viccs-loc-fallback-${Date.now()}.json`);
    fs.writeFileSync(tmpLoc, JSON.stringify({
        interactions: {
            ollivandersStage: { label: 'Olivaras', areaId: 'Sil_LondonDungeon_DungeonMap' },
            torreAstronomia: { label: 'Telescopio da Torre', description: 'Observar estrelas', areaId: 'Overland' },
        },
        diagonShops: {},
        spawns: {},
    }), 'utf8');
    const catSvc = createCatalogService({ locationsFilePath: tmpLoc });
    const builtCats = catSvc.buildStudioCatalogs();
    fs.unlinkSync(tmpLoc);
    assert.ok(builtCats.locationInteractions.some((i) => i.id === 'interaction:torreAstronomia'));

    const triggered = [];
    const emitted = [];
    const dlgStore = new Map([[norm.value.dialogueId, norm.value]]);
    const dlgSvc = createDialogueService({
        config: defaultCfg,
        database: {
            listDialogues: async () => [...dlgStore.values()],
            saveDialogue: async (d) => dlgStore.set(d.dialogueId, d),
            recordClaim: async () => {},
        },
        rewardService: { grantRewards: async () => ({ granted: [], errors: [] }) },
        coreApi: { characters: { active: () => ({ id: 77, name: 'Teste', house: 'gryffindor' }) } },
        onTriggerLocationBehavior: async (player, npcId, behaviorId, opts) => {
            triggered.push({ playerId: player.id, npcId, behaviorId, opts });
        },
        logger: { info: () => {}, warn: () => {}, debug: () => {} },
    });
    await dlgSvc.hydrateFromDb();

    const player = {
        id: 5,
        connected: true,
        emit: (ev, raw) => emitted.push({ ev, raw }),
    };
    await dlgSvc.openDialogue(player, { npcId: 'npc_oli', name: 'Olivaras', links: { dialogueId: 'dlg_ollivanders_test' } });
    const res = await dlgSvc.chooseOption(player, 'opt_wand');
    assert.equal(res.ok, true);
    assert.equal(res.triggeredLocationBehavior, 'ollivanders_stage');
    assert.equal(triggered.length, 1);
    assert.equal(triggered[0].behaviorId, 'ollivanders_stage');
    assert.ok(emitted.some((e) => e.ev === 'viccs:builder:dialogue:close'));

    const studioApp = fs.readFileSync(path.resolve(__dirname, '../ui/studio/app.js'), 'utf8');
    const dialogueApp = fs.readFileSync(path.resolve(__dirname, '../ui/dialogue/app.js'), 'utf8');
    assert.match(studioApp, /getAllLocationBehaviorChoices/);
    assert.match(studioApp, /Interação \(viccs-locations\)/);
    assert.match(dialogueApp, /opt\.locationBehaviorId/);
});

test('1.17.4.0.0.7n viccs-builder: interação NPC configurável sem loop infinito (padrão none, opt-in gesture_greet_ronen, retorno ao idle)', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { CURATED_NPC_INTERACT_ANIMATIONS, HL_NEUTRAL_TRANSITION_CLIP } = require('../shared/constants');
    const { normalizeNpcInput } = require('../shared/validation');
    const { createNpcService } = require('../server/npcs');
    const defaultCfg = require('../config/default.json');

    assert.ok(CURATED_NPC_INTERACT_ANIMATIONS.some((a) => a.id === 'none'));
    assert.ok(CURATED_NPC_INTERACT_ANIMATIONS.some((a) => a.id === 'gesture_greet_ronen'));

    const normDefault = normalizeNpcInput({
        npcId: 'npc_interact_def',
        name: 'Olivaras',
        modelId: 'GerboldOllivander',
        position: { x: 100, y: 200, z: 300 },
    });
    assert.equal(normDefault.ok, true);
    assert.equal(normDefault.value.interaction.interactAnim, 'none');
    assert.equal(normDefault.value.interaction.interactAnimOptIn, false);

    const normLegacy = normalizeNpcInput({
        npcId: 'npc_interact_legacy',
        name: 'Legado',
        modelId: 'GerboldOllivander',
        position: { x: 100, y: 200, z: 300 },
        interaction: { interactAnim: 'gesture_greet_ronen' },
    });
    assert.equal(normLegacy.ok, true);
    assert.equal(normLegacy.value.interaction.interactAnim, 'none');
    assert.equal(normLegacy.value.interaction.interactAnimOptIn, false);

    const normOptIn = normalizeNpcInput({
        npcId: 'npc_interact_optin',
        name: 'OptIn',
        modelId: 'GerboldOllivander',
        position: { x: 100, y: 200, z: 300 },
        interaction: { interactAnim: 'gesture_greet_ronen', interactAnimOptIn: true },
    });
    assert.equal(normOptIn.ok, true);
    assert.equal(normOptIn.value.interaction.interactAnim, 'gesture_greet_ronen');
    assert.equal(normOptIn.value.interaction.interactAnimOptIn, true);

    const normNone = normalizeNpcInput({
        npcId: 'npc_interact_none',
        name: 'Ragnok',
        modelId: 'Ragnok',
        position: { x: 100, y: 200, z: 300 },
        interaction: { interactAnim: 'none' },
    });
    assert.equal(normNone.ok, true);
    assert.equal(normNone.value.interaction.interactAnim, 'none');

    const clipsPlayed = [];
    const stoppedCalls = [];
    const svc = createNpcService({
        config: defaultCfg,
        database: { listNpcs: async () => [], upsertNpc: async () => {} },
        spatialIndex: { upsert: () => '0:0', remove: () => {} },
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        characterApi: {
            isAllowed: () => true,
            canPlayClip: () => true,
            create: () => ({
                playClip: (clip, opts) => { clipsPlayed.push({ clip, opts }); return true; },
                stopClip: () => { stoppedCalls.push(true); return true; },
                destroy: () => {},
            }),
            destroy: () => {},
        },
        interactApi: { register: () => 'int_i', unregister: () => {} },
        listPlayers: () => [],
    });

    await svc.saveNpc(normDefault.value, 'Tester');
    assert.equal(svc.triggerDialogueNodeAnimation('npc_interact_def', 'none'), false);
    assert.equal(svc.triggerDialogueNodeAnimation('npc_interact_def', 'gesture_greet_ronen', { durationMs: 1500, bypassDebounce: true }), true);
    assert.ok(clipsPlayed.some((c) => c.clip.includes('HandWave_LftHnd') && c.opts?.loop === false));
    assert.equal(svc.triggerDialogueNodeAnimation('npc_interact_def', 'gesture_greet_ronen'), false, 'Debounce deve impedir spam repetitivo da animação em <900ms');

    svc.destroyAllRuntime();
    assert.ok(HL_NEUTRAL_TRANSITION_CLIP.includes('HU_CONV_HndsDown_Idle_anm'));

    const studioHtml = fs.readFileSync(path.join(__dirname, '../ui/studio/index.html'), 'utf8');
    assert.match(studioHtml, /id="sel-npc-interact-anim"/);
    assert.match(studioHtml, /id="btn-preview-interact-anim"/);
});

test('1.82.2.0.0.8b listPublicNametags expoe areaId/shopId/dialogueId e broadcastPublicNpcNametags notifica viccs:map:npcsUpdated', async () => {
    const { createNpcService } = require('../server/npcs');
    const { createEventHandlers } = require('../server/events');
    const defaultCfg = require('../config/default.json');

    const npcSvc = createNpcService({
        config: defaultCfg,
        database: { listNpcs: async () => [], upsertNpc: async () => {}, softDeleteNpc: async () => {} },
        spatialIndex: { upsert: () => '0:0', remove: () => {} },
        worldStreamer: { notifyItemUpdated: () => {}, notifyItemRemoved: () => {} },
        listPlayers: () => [],
    });

    await npcSvc.saveNpc({
        npcId: 'npc_bussola_1',
        name: 'Garnuff',
        title: 'Gringotts',
        engine: 'human',
        modelId: 'SK_Goblin',
        map: 'Sil_LondonDungeon_DungeonMap',
        areaId: 'Sil_LondonDungeon_DungeonMap',
        virtualWorld: 0,
        position: { x: 7578, y: 11985, z: 291 },
        links: { shopId: 'shop_gringotts', dialogueId: 'dlg_gringotts' },
        enabled: true,
    }, 'Tester');

    const nametags = npcSvc.listPublicNametags();
    assert.equal(nametags.length, 1);
    assert.equal(nametags[0].areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(nametags[0].shopId, 'shop_gringotts');
    assert.equal(nametags[0].dialogueId, 'dlg_gringotts');

    const serverEmits = [];
    const clientSyncs = [];
    const handlers = createEventHandlers({
        events: { emit: (ev, data) => serverEmits.push({ ev, data }) },
        hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
        config: defaultCfg,
        npcService: npcSvc,
        listPlayers: () => [{ connected: true, emit: (ev, raw) => clientSyncs.push({ ev, raw }) }],
    });

    handlers.broadcastPublicNpcNametags();
    assert.equal(clientSyncs.length, 1);
    assert.equal(clientSyncs[0].ev, 'viccs:npcs:nametags:sync');
    assert.ok(serverEmits.some((e) => e.ev === 'viccs:map:npcsUpdated' && e.data?.total === 1));
});
