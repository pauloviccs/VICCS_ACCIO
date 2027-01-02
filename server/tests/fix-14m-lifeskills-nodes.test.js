// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes Wave 1.21.1.0.0.14m
// Arquivo: server/tests/fix-14m-lifeskills-nodes.test.js
// Escopo:
//  - Lifeskills ALT coletável por outros jogadores próximos
//  - Rejeição too_far, respawning e cooldown em server/procedural-nodes.js
//  - Mensagens PT-BR específicas em server/main.js
//  - Filtro de normal vertical, tokens arquitetônicos, áreas de castelo/Hogsmeade
//    e desnível de telhado (> 220 cm) em client/procedural-nodes.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const procServer = require('../resources/viccs-lifeskills/server/procedural-nodes');
const procClient = require('../resources/viccs-lifeskills/client/procedural-nodes');

function createFakeWorldNodes() {
    const nodes = new Map();
    return {
        nodes,
        registerNode(def) {
            nodes.set(def.id, { ...def });
            return { ok: true };
        },
        removeNode(id) {
            nodes.delete(id);
        },
        markHarvested() {
            return { ok: true };
        },
    };
}

test('14m server: Player B coleta nó descoberto por Player A quando está perto; Player C longe recebe too_far; esgotado retorna respawning', () => {
    let nowMs = 1_700_000_000_000;
    const worldNodes = createFakeWorldNodes();
    const registry = procServer.createProceduralNodeRegistry({
        worldNodes,
        now: () => nowMs,
        setTimeoutFn: () => ({ unref() {} }),
        clearTimeoutFn: () => {},
        minReportIntervalMs: 0,
        cooldownMs: 1500,
        respawnSec: 120,
        promptDistanceCm: 1050,
    });

    const playerA = { id: 'pA', characterId: 1, position: { x: 1000, y: 1000, z: 100 } };
    const playerB = { id: 'pB', characterId: 2, position: { x: 1200, y: 1100, z: 100 } }; // ~223 cm -> perto
    const playerC = { id: 'pC', characterId: 3, position: { x: 5000, y: 5000, z: 100 } }; // > 5000 cm -> longe

    const reg = registry.registerCandidate(playerA, {
        skillId: 'woodcutting',
        itemId: 'ls_oak_log',
        x: 1050,
        y: 1000,
        z: 100,
    });
    assert.equal(reg.ok, true);
    const nodeId = reg.id;

    // Player C longe recebe too_far
    const resC = registry.canHarvest(playerC, nodeId);
    assert.equal(resC.ok, false);
    assert.equal(resC.reason, 'too_far');
    assert.ok(Number.isFinite(resC.distanceCm) && resC.distanceCm > 1500);

    // Player B perto consegue coletar nó descoberto por Player A (adicionado on-demand em discoveredBy)
    const resB = registry.canHarvest(playerB, nodeId);
    assert.equal(resB.ok, true);
    assert.equal(resB.node.id, nodeId);
    assert.ok(registry.getNodesForPlayer(playerB).some((n) => n.id === nodeId));

    // Player A esgota o nó -> Player B recebe respawning
    const hA = registry.markHarvested(playerA, nodeId);
    assert.equal(hA.ok, true);
    const resBAfterDeplete = registry.canHarvest(playerB, nodeId);
    assert.equal(resBAfterDeplete.ok, false);
    assert.equal(resBAfterDeplete.reason, 'respawning');
    assert.ok(resBAfterDeplete.respawnAt > nowMs);

    // Mesmo um Player D novo recebe respawning quando o nó já foi esgotado
    const playerD = { id: 'pD', characterId: 4, position: { x: 1060, y: 1010, z: 100 } };
    const resD = registry.canHarvest(playerD, nodeId);
    assert.equal(resD.ok, false);
    assert.equal(resD.reason, 'respawning');

    // Após respawn, Player A ainda respeita cooldown se recém-coletado (simulando respawn curto)
    const reg2 = registry.registerCandidate(playerA, {
        skillId: 'mining',
        itemId: 'ls_iron_ore',
        x: 1100,
        y: 1200,
        z: 100,
    });
    assert.equal(reg2.ok, true);
    const registryShort = procServer.createProceduralNodeRegistry({
        worldNodes,
        now: () => nowMs,
        setTimeoutFn: () => ({ unref() {} }),
        clearTimeoutFn: () => {},
        minReportIntervalMs: 0,
        cooldownMs: 5000,
        respawnSec: 2,
    });
    const rShort = registryShort.registerCandidate(playerA, {
        skillId: 'herbology',
        itemId: 'ls_dittany_raw',
        x: 1100,
        y: 1200,
        z: 100,
    });
    registryShort.markHarvested(playerA, rShort.id);
    nowMs += 2500; // respawnou (2s), mas ainda dentro do cooldown (5s)
    const cdRes = registryShort.canHarvest(playerA, rShort.id);
    assert.equal(cdRes.ok, false);
    assert.equal(cdRes.reason, 'cooldown');
    assert.ok(cdRes.retryAfterMs > 0);

    registryShort.stop();
    registry.stop();
});

test('14m server/main.js: mensagens claras em PT-BR para recusas de coleta procedural', () => {
    const mainSrc = fs.readFileSync(
        path.join(__dirname, '../resources/viccs-lifeskills/server/main.js'),
        'utf8',
    );
    assert.match(mainSrc, /reasonCode === 'too_far'/);
    assert.match(mainSrc, /longe demais deste recurso/i);
    assert.match(mainSrc, /reasonCode === 'respawning'/);
    assert.match(mainSrc, /reasonCode === 'cooldown'/);
    assert.match(mainSrc, /reasonCode === 'node_not_found'/);
    assert.match(mainSrc, /reasonCode === 'node_not_discovered'/);
    assert.doesNotMatch(mainSrc, /Este recurso não está disponível para você agora\./);
});

test('14m client: anchorToGround rejeita superfície vertical (normal.z = 0.1 / impactNormal.z = 0.1) e aceita chão plano (normal.z = 0.9)', () => {
    const verticalHitWorld = {
        lineTrace: () => ({
            hit: true,
            impactPoint: { x: 100, y: 100, z: 105 },
            normal: { x: 0, y: 1, z: 0.1 },
        }),
    };
    const rVert = procClient.anchorToGround(
        verticalHitWorld,
        { x: 100, y: 100, z: 150 },
        { x: 0, y: 0, z: 100 },
        {},
        { used: 0, max: 4, cache: new Map(), cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'v1' },
    );
    assert.equal(rVert.rejected, true);
    assert.equal(rVert.reason, 'vertical_surface');

    const impactNormalWorld = {
        lineTrace: () => ({
            hit: true,
            impactPoint: { x: 100, y: 100, z: 105 },
            impactNormal: { x: 0.99, y: 0, z: 0.1 },
        }),
    };
    const rImpactVert = procClient.anchorToGround(
        impactNormalWorld,
        { x: 100, y: 100, z: 150 },
        { x: 0, y: 0, z: 100 },
        {},
        { used: 0, max: 4, cache: new Map(), cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'v2' },
    );
    assert.equal(rImpactVert.rejected, true);
    assert.equal(rImpactVert.reason, 'vertical_surface');

    const flatWorld = {
        lineTrace: () => ({
            hit: true,
            impactPoint: { x: 100, y: 100, z: 105 },
            normal: { x: 0, y: 0, z: 0.9 },
        }),
    };
    const rFlat = procClient.anchorToGround(
        flatWorld,
        { x: 100, y: 100, z: 150 },
        { x: 0, y: 0, z: 100 },
        {},
        { used: 0, max: 4, cache: new Map(), cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'f1' },
    );
    assert.equal(Boolean(rFlat.rejected), false);
    assert.equal(rFlat.z, 105);
    assert.equal(rFlat.groundAnchored, true);
});

test('14m client: rejeita fachadas, paredes, castelo e casas (CastleWall, Hogsmeade_House_Facade, BrickChimney) e áreas arquitetônicas', () => {
    const blockedNames = [
        'CastleWall',
        'Hogsmeade_House_Facade',
        'BrickChimney',
        'SM_CastleWall_OakTree_01',
        'Hogsmeade_House_Facade_Ivy_Plant',
        'BrickChimney_Stone_02',
        'SM_Hogwarts_Buttress_01',
        'SM_CourtyardWall_Moss_Herb',
        'SM_Tavern_Balcony_Log',
        'SM_Turret_Masonry_Rock',
        'SM_Cottage_Dormer_Wood',
        'SM_Manor_Stucco_Cornice',
    ];
    for (const name of blockedNames) {
        assert.equal(procClient.classifyCandidate({ staticMesh: name }), null, `deveria rejeitar ${name}`);
    }

    // Áreas urbanas/arquitetônicas rejeitadas; Overland e floresta aceitas
    for (const area of ['Castle', 'HogwartsCastle', 'Hogwarts_Castle', 'Hogsmeade_Inn', 'Hogsmeade_Shop', 'ThreeBroomsticks', 'GreatHall']) {
        assert.equal(procClient.isOpenWorldArea(area), false, `deveria rejeitar área ${area}`);
    }
    assert.equal(procClient.isOpenWorldArea('Overland'), true);
    assert.equal(procClient.isOpenWorldArea('ForbiddenForest'), true);

    // Hit arquitetônico no trace vertical é rejeitado em anchorToGround
    const archHitWorld = {
        lineTrace: () => ({
            hit: true,
            impactPoint: { x: 100, y: 100, z: 105 },
            normal: { x: 0, y: 0, z: 1 },
            actor: { name: 'CastleWall_01' },
        }),
    };
    const rArch = procClient.anchorToGround(
        archHitWorld,
        { x: 100, y: 100, z: 150 },
        { x: 0, y: 0, z: 100 },
        {},
        { used: 0, max: 4, cache: new Map(), cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'a1' },
    );
    assert.equal(rArch.rejected, true);
    assert.equal(rArch.reason, 'architectural_hit');
});

test('14m client: rejeita desnível de telhado (> 220 cm) e scanner descarta candidatos inválidos', () => {
    const roofWorld = {
        lineTrace: () => ({
            hit: true,
            impactPoint: { x: 100, y: 100, z: 400 }, // +300 cm acima do player (100)
            normal: { x: 0, y: 0, z: 0.95 },
        }),
    };
    const rRoofHigh = procClient.anchorToGround(
        roofWorld,
        { x: 100, y: 100, z: 420 },
        { x: 0, y: 0, z: 100 },
        {},
        { used: 0, max: 4, cache: new Map(), cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'r1' },
    );
    assert.equal(rRoofHigh.rejected, true);
    assert.equal(rRoofHigh.reason, 'elevation_delta');

    const pitWorld = {
        lineTrace: () => ({
            hit: true,
            impactPoint: { x: 100, y: 100, z: -200 }, // -300 cm abaixo do player (100)
            normal: { x: 0, y: 0, z: 0.95 },
        }),
    };
    const rRoofLow = procClient.anchorToGround(
        pitWorld,
        { x: 100, y: 100, z: -150 },
        { x: 0, y: 0, z: 100 },
        {},
        { used: 0, max: 4, cache: new Map(), cacheTtlMs: 60000, nowTs: 1000, dedupKey: 'r2' },
    );
    assert.equal(rRoofLow.rejected, true);
    assert.equal(rRoofLow.reason, 'elevation_delta');

    // Scanner completo rejeita parede vertical, fachada e telhado; aceita apenas árvore no chão plano
    const emitted = [];
    const scanner = procClient.createProceduralNodeScanner({
        minScanIntervalMs: 0,
        getLocalPlayer: () => ({ getPosition: () => ({ x: 0, y: 0, z: 100 }), getControlRotation: () => ({ yaw: 0 }) }),
        getLevelObjects: () => ({
            near: () => [
                { key: 'wall_1', staticMesh: 'CastleWall', position: { x: 200, y: 0, z: 100 } },
                { key: 'facade_1', staticMesh: 'Hogsmeade_House_Facade', position: { x: 400, y: 0, z: 100 } },
                { key: 'chimney_1', staticMesh: 'BrickChimney', position: { x: 600, y: 0, z: 100 } },
                { key: 'vert_tree', staticMesh: 'SM_Oak_Tree_01', position: { x: 800, y: 0, z: 120 }, normal: { x: 0, y: 1, z: 0.1 } },
                { key: 'roof_herb', staticMesh: 'SM_Dittany_01', position: { x: 1000, y: 0, z: 450 } },
                { key: 'good_tree', staticMesh: 'SM_Oak_Tree_02', position: { x: 1200, y: 0, z: 120 } },
            ],
            describe: () => null,
        }),
        getWorld: () => ({
            lineTrace: (start, end) => {
                if (start.x === end.x && start.y === end.y && start.z > end.z) {
                    // trace vertical para telhado ou árvore boa
                    if (start.x === 1000) {
                        return { hit: true, impactPoint: { x: 1000, y: 0, z: 420 }, normal: { x: 0, y: 0, z: 1 } };
                    }
                    return { hit: true, impactPoint: { x: start.x, y: start.y, z: 105 }, normal: { x: 0, y: 0, z: 0.95 } };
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
    assert.equal(res.accepted, 1);
    assert.equal(res.candidates[0].sourceKey, 'good_tree');
    assert.equal(res.candidates[0].z, 105);
    assert.equal(emitted.length, 1);
    scanner.stop();
});
