// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes Frente A (fix-3012q):
//  - client/procedural-nodes.js: infra filter, limits 192/24, tokens HL, anchorToGround, infraSkipped diag
//  - client/gather-vfx.js: Shapes.create line {from,to} + dist >= 2cm + woodcutting na base
//  - server/procedural-nodes.js & server/main.js: radius/promptDistance 1050, promptOffsetZ 35, listProceduralNodes
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const procClient = require('../resources/viccs-lifeskills/client/procedural-nodes');
const gatherVfx = require('../resources/viccs-lifeskills/client/gather-vfx');
const procServer = require('../resources/viccs-lifeskills/server/procedural-nodes');

test('client/procedural-nodes: config atualizada (nearLimit=192, maxDescribe=24, maxGroundTraces=4, maxLineTraces<=6)', () => {
    assert.equal(procClient.DEFAULT_CONFIG.nearLimit, 192);
    assert.equal(procClient.DEFAULT_CONFIG.maxDescribePerScan, 24);
    assert.equal(procClient.DEFAULT_CONFIG.maxGroundTracesPerScan, 4);
    assert.ok(procClient.DEFAULT_CONFIG.maxLineTracesPerScan <= 6);
});

test('client/procedural-nodes: IGNORED_ACTOR_RE pula volumes/splines/nav sem gastar describe() e emite infraSkipped', () => {
    const infraClasses = [
        'MercunaNavOctree',
        'LevelBounds',
        'CullDistanceVolume',
        'RuntimeVirtualTextureVolume',
        'BroomSpline',
        'SanctuaryLightingIdentityVolume',
        'WLightProbesVolume',
        'InsideVolume',
        'WeatherPresetVolume',
        'RenderSettingsVolume',
        'PlayerStart',
        'PostProcessVolume',
        'ExponentialHeightFog',
        'AmbientSound',
        'DecalActor',
        'CameraActor',
        'TriggerBox',
    ];
    for (const cls of infraClasses) {
        assert.equal(procClient.isInfraActor({ class: cls }), true, `deveria ignorar infra: ${cls}`);
    }
    assert.equal(procClient.isInfraActor({ staticMesh: 'SM_HW_OakTree_01', class: 'StaticMeshActor' }), false);

    let describeCalls = 0;
    const logs = [];
    const nearObjs = infraClasses.map((cls, i) => ({
        key: `infra_${i}`,
        class: cls,
        position: { x: i * 50, y: 0, z: 0 },
    }));
    nearObjs.push({
        key: 'tree_real_1',
        class: 'StaticMeshActor',
        staticMesh: 'OL_HW_SpruceTree_02',
        position: { x: 400, y: 100, z: 750 },
        bounds: { min: { x: 350, y: 50, z: 120 } },
    });

    const emitted = [];
    const scanner = procClient.createProceduralNodeScanner({
        minScanIntervalMs: 0,
        logger: { info: (m) => logs.push(m), warn: (m) => logs.push(m) },
        getLocalPlayer: () => ({ getPosition: () => ({ x: 0, y: 0, z: 100 }), getControlRotation: () => ({ yaw: 0 }) }),
        getLevelObjects: () => ({
            near: () => nearObjs,
            describe: () => {
                describeCalls += 1;
                return null;
            },
        }),
        getWorld: () => ({
            lineTrace: (start, end) => {
                // Trace vertical de solo
                if (start.x === end.x && start.y === end.y && start.z > end.z) {
                    return { hit: true, impactPoint: { x: start.x, y: start.y, z: 105 } };
                }
                return { hit: false };
            },
        }),
        getEvents: () => ({
            emitServer: (_ev, raw) => emitted.push(JSON.parse(raw)),
            on() {},
            off() {},
        }),
    });

    const res = scanner.scan({ force: true });
    assert.equal(res.ok, true);
    assert.equal(describeCalls, 0, 'nenhum describe() deve ser gasto em volumes/splines de infra');
    assert.equal(res.infraSkipped, infraClasses.length);
    assert.equal(res.accepted, 1);
    assert.equal(res.rejected, 0);
    assert.equal(res.traceCount, 6);
    assert.equal(res.groundTraceCount, 1);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].candidates[0].skillId, 'woodcutting');
    assert.equal(emitted[0].candidates[0].z, 105, 'deve enviar z ancorado no solo do lineTrace vertical');
    assert.equal(emitted[0].candidates[0].groundAnchored, true);

    const diag = logs.find((l) => l.includes('[procedural-diag] area='));
    assert.ok(diag, 'deve emitir linha [procedural-diag]');
    assert.ok(diag.includes(`infraSkipped=${infraClasses.length}`), `diag sem infraSkipped correto: ${diag}`);
    for (const field of ['area=', 'nearCount=', 'infraSkipped=', 'traceHits=', 'accepted=', 'rejected=', 'sample=', 'err=']) {
        assert.ok(diag.includes(field), `faltou campo ${field} em: ${diag}`);
    }
    scanner.stop();
});

test('client/procedural-nodes: tokens expandidos de HL e prefixos SM_/OL_', () => {
    const woodSamples = [
        'SM_HW_Fir_01',
        'OL_Alder_Sapling',
        'SM_MapleTree_A',
        'SM_Cedar_02',
        'OL_Larch_Trunk',
        'SM_Poplar_03',
        'SM_Aspen_01',
        'OL_Chestnut_02',
        'SM_Rowan_01',
        'OL_Hawthorn_01',
        'SMTree_04',
        'OLOakTree_01',
    ];
    for (const s of woodSamples) {
        assert.equal(procClient.classifyCandidate({ staticMesh: s })?.skillId, 'woodcutting', `esperava woodcutting para ${s}`);
    }
    for (const s of ['SM_Rock_Cairn_01', 'OL_Stone_Slab_02']) {
        assert.equal(procClient.classifyCandidate({ staticMesh: s })?.skillId, 'mining', `esperava mining para ${s}`);
    }
    assert.equal(procClient.classifyCandidate({ staticMesh: 'SM_Bramble_Bush_01' })?.skillId, 'herbology');
    assert.equal(procClient.classifyCandidate({ staticMesh: 'SM_Oak_Chair_01' }), null);
    assert.equal(procClient.classifyCandidate({ staticMesh: 'SM_Stone_Wall_01' }), null);
});

test('client/procedural-nodes: anchorToGround (hit vertical, bounds.min.z, fallback >220 e cache)', () => {
    const cache = new Map();
    let traceCalls = 0;

    // 1) Hit de solo real
    const hitWorld = {
        lineTrace(start, end) {
            traceCalls += 1;
            assert.ok(start.z <= 100 + 350);
            assert.ok(end.z <= 100 - 800);
            return { hit: true, impactPoint: { x: start.x, y: start.y, z: 112 } };
        },
    };
    const budget1 = { used: 0, max: 4, cache, cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'k1' };
    const r1 = procClient.anchorToGround(hitWorld, { x: 100, y: 200, z: 900 }, { x: 0, y: 0, z: 100 }, {}, budget1);
    assert.equal(r1.z, 112);
    assert.equal(r1.groundAnchored, true);
    assert.equal(traceCalls, 1);

    // Cacheado para mesmo dedupKey
    const r1Cached = procClient.anchorToGround(hitWorld, { x: 100, y: 200, z: 900 }, { x: 0, y: 0, z: 100 }, {}, budget1);
    assert.equal(r1Cached.z, 112);
    assert.equal(traceCalls, 1, 'segundo anchor no mesmo dedupKey deve usar cache');

    // 2) Sem hit, usa bounds.min.z quando válido e próximo do player
    const missWorld = { lineTrace: () => ({ hit: false }) };
    const budget2 = { used: 0, max: 4, cache, cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'k2' };
    const r2 = procClient.anchorToGround(
        missWorld,
        { x: 0, y: 0, z: 600 },
        { x: 0, y: 0, z: 100 },
        { bounds: { min: { x: 0, y: 0, z: 95 } } },
        budget2,
    );
    assert.equal(r2.z, 95);
    assert.equal(r2.groundAnchored, true);

    // 3) Fallback defensivo: topo da árvore (> 220 acima do player) sem hit vira playerPos.z
    const budget3 = { used: 0, max: 4, cache, cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'k3' };
    const r3 = procClient.anchorToGround(
        missWorld,
        { x: 0, y: 0, z: 850 },
        { x: 0, y: 0, z: 100 },
        {},
        budget3,
    );
    assert.equal(r3.z, 100);
    assert.equal(r3.groundAnchored, false);
});

test('client/gather-vfx: Shapes.create usa {from,to}, ignora linha < 2cm e woodcutting fica na base', () => {
    const wc = gatherVfx.CHAIN_PROFILES.woodcutting;
    assert.equal(wc.targetHeightOffset, 42);
    assert.deepEqual([...wc.trunkRingOffsets], [8, 42, 78]);

    const shapes = [];
    const warnings = [];
    const ctrl = gatherVfx.createGatherVfxController({
        localPlayer: {
            getPosition: () => ({ x: 0, y: 0, z: 0 }),
            getRotation: () => ({ yaw: 0 }),
            playAbility: () => true,
        },
        shapes: {
            create(key, spec) {
                shapes.push({ key, spec });
                return true;
            },
            destroy() {},
        },
        fx: { spawn: () => 1, destroy() {} },
        logger: { warn: (m) => warnings.push(m) },
        isAudioAllowed: () => false,
        setTimeoutFn: () => 1,
        clearTimeoutFn: () => {},
    });

    for (const skill of ['herbology', 'mining', 'woodcutting']) {
        ctrl.startGather({ skillId: skill, position: { x: 250, y: 0, z: 0 } });
        ctrl.completeGather({ skillId: skill, position: { x: 250, y: 0, z: 0 } });
    }
    const lineShapes = shapes.filter((s) => s.spec.type === 'line');
    assert.equal(lineShapes.length, 4, 'deve emitir herb-line, mine-line, wood-line e wood-complete-line');
    for (const s of lineShapes) {
        assert.ok(s.spec.from && s.spec.to, `${s.key} deve usar from/to`);
        assert.equal(s.spec.start, undefined, `${s.key} não deve usar start`);
        assert.equal(s.spec.end, undefined, `${s.key} não deve usar end`);
        const d = Math.hypot(s.spec.to.x - s.spec.from.x, s.spec.to.y - s.spec.from.y, s.spec.to.z - s.spec.from.z);
        assert.ok(d >= 2, `${s.key} deve ter distância >= 2 cm`);
    }

    // Linha com distância < 2 cm (target exatamente no muzzle) deve ser ignorada sem warning
    shapes.length = 0;
    warnings.length = 0;
    // muzzle = (58, 0, 128); woodcutting target = rawTarget.z + 42 => rawTarget = (58, 0, 86) => dist = 0
    ctrl.completeGather({ skillId: 'woodcutting', position: { x: 58, y: 0, z: 86 } });
    assert.equal(shapes.filter((s) => s.spec.type === 'line').length, 0, 'linha com dist < 2cm deve ser ignorada');
    assert.equal(warnings.length, 0, 'não deve logar warning para linha < 2cm');
    ctrl.stop();
});

test('server/procedural-nodes & server/main.js: radius/promptDistance=1050, promptOffsetZ=35 e listProceduralNodes', () => {
    assert.equal(procServer.DEFAULT_SERVER_CONFIG.radiusCm, 1050);
    assert.equal(procServer.DEFAULT_SERVER_CONFIG.promptDistanceCm, 1050);
    assert.equal(procServer.DEFAULT_SERVER_CONFIG.promptOffsetZ, 35);

    const registered = [];
    const registry = procServer.createProceduralNodeRegistry({
        worldNodes: {
            registerNode(def) {
                registered.push(def);
                return { ok: true };
            },
            removeNode() {},
        },
        minReportIntervalMs: 0,
    });
    const res = registry.registerCandidate({ id: 'p1', characterId: 1, position: { x: 0, y: 0, z: 0 } }, {
        skillId: 'woodcutting',
        itemId: 'ls_oak_log',
        x: 100,
        y: 100,
        z: 10,
    });
    assert.equal(res.ok, true);
    assert.equal(registered.length, 1);
    assert.equal(registered[0].radius, 1050);
    assert.equal(registered[0].promptDistance, 1050);
    assert.equal(registered[0].promptOffsetZ, 35);
    registry.stop();

    const mainSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-lifeskills/server/main.js'), 'utf8');
    assert.match(mainSrc, /listProceduralNodes:\s*\(player\)\s*=>\s*proceduralNodes\.getNodesForPlayer\(player\)/);
    assert.match(mainSrc, /radius:\s*Math\.max\(Number\(node\.radius\)\s*\|\|\s*0,\s*1050\)/);
    assert.match(mainSrc, /promptDistance:\s*Math\.max\(Number\(node\.promptDistance\)\s*\|\|\s*0,\s*1050\)/);
    assert.match(mainSrc, /promptOffsetZ:\s*35/);
    assert.match(mainSrc, /getDiscoveredNodeIds:/);
});
