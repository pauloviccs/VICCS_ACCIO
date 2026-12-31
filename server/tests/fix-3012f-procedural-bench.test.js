// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes & Benchmark de Nós Procedurais (F2 / 1.20.3.0.0.12k)
// Arquivo: server/tests/fix-3012f-procedural-bench.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const {
    classifyCandidate,
    spatialDedupKey,
    createProceduralNodeScanner,
} = require('../resources/viccs-lifeskills/client/procedural-nodes');

const {
    createProceduralNodeRegistry,
} = require('../resources/viccs-lifeskills/server/procedural-nodes');

function createFakeWorldNodes() {
    const registered = new Map();
    const removed = [];
    const harvested = [];
    return {
        registered,
        removed,
        harvested,
        registerNode(def) {
            registered.set(def.id, { ...def });
            return { ok: true, node: def };
        },
        removeNode(id) {
            removed.push(id);
            return registered.delete(id);
        },
        markHarvested(id) {
            harvested.push(id);
            return { ok: true, nodeId: id };
        },
    };
}

function createFakeClock(startMs = 1_700_000_000_000) {
    let current = startMs;
    const timers = new Map();
    let nextId = 1;
    return {
        now: () => current,
        setTimeoutFn(fn, ms) {
            const id = nextId++;
            timers.set(id, { fn, at: current + ms });
            return {
                id,
                unref() {},
            };
        },
        clearTimeoutFn(handle) {
            if (handle && timers.has(handle.id)) timers.delete(handle.id);
        },
        advance(ms) {
            current += ms;
            const due = [...timers.entries()]
                .filter(([, t]) => t.at <= current)
                .sort((a, b) => a[1].at - b[1].at);
            for (const [id, t] of due) {
                timers.delete(id);
                t.fn();
            }
        },
        pendingTimers: () => timers.size,
    };
}

test('classificação de tokens: árvores, rochas, ervas e rejeição de mobília/arquitetura', () => {
    // Madeira
    assert.deepEqual(
        { s: classifyCandidate({ staticMesh: 'SM_HW_OakTree_01' })?.skillId, i: classifyCandidate({ staticMesh: 'SM_HW_OakTree_01' })?.itemId },
        { s: 'woodcutting', i: 'ls_oak_log' },
    );
    assert.deepEqual(
        { s: classifyCandidate({ actor: { name: 'Ash_Trunk_04' } })?.skillId, i: classifyCandidate({ actor: { name: 'Ash_Trunk_04' } })?.itemId },
        { s: 'woodcutting', i: 'ls_ash_log' },
    );
    for (const token of ['pine', 'yew', 'birch', 'elm', 'cypress', 'spruce', 'log', 'stump', 'wood']) {
        const res = classifyCandidate({ label: `Env_${token}_01` });
        assert.equal(res?.skillId, 'woodcutting', `esperava woodcutting para '${token}'`);
    }

    // Minério / Pedra
    assert.deepEqual(
        { s: classifyCandidate({ mesh: 'SM_Rock_Boulder_02' })?.skillId, i: classifyCandidate({ mesh: 'SM_Rock_Boulder_02' })?.itemId },
        { s: 'mining', i: 'ls_rough_stone' },
    );
    assert.deepEqual(
        { s: classifyCandidate({ label: 'Iron_Ore_Vein_A' })?.skillId, i: classifyCandidate({ label: 'Iron_Ore_Vein_A' })?.itemId },
        { s: 'mining', i: 'ls_iron_ore' },
    );
    for (const token of ['stone', 'cliff', 'quartz', 'moonstone', 'crystal', 'mineral']) {
        const res = classifyCandidate({ staticMesh: `SM_${token}_Cluster` });
        assert.equal(res?.skillId, 'mining', `esperava mining para '${token}'`);
    }

    // Herbologia / Plantas
    assert.deepEqual(
        { s: classifyCandidate({ label: 'Wild_Dittany_01' })?.skillId, i: classifyCandidate({ label: 'Wild_Dittany_01' })?.itemId },
        { s: 'herbology', i: 'ls_dittany_raw' },
    );
    assert.deepEqual(
        { s: classifyCandidate({ mesh: 'SM_Mallowsweet_Bush' })?.skillId, i: classifyCandidate({ mesh: 'SM_Mallowsweet_Bush' })?.itemId },
        { s: 'herbology', i: 'ls_mallowsweet_raw' },
    );
    for (const token of ['herb', 'fluxweed', 'mandrake', 'fern', 'flora', 'plant', 'shrub']) {
        const res = classifyCandidate({ actorName: `BP_${token}_Patch` });
        assert.equal(res?.skillId, 'herbology', `esperava herbology para '${token}'`);
    }

    // Ignorados (cadeira, parede, piso, mobília, arquitetura)
    const ignoredSamples = [
        { staticMesh: 'SM_Oak_Chair_01' },
        { staticMesh: 'SM_WoodChair_A' },
        { staticMesh: 'SM_Stone_Wall_02' },
        { label: 'Castle Stone Floor' },
        { actor: { name: 'Rock_Staircase_B' } },
        { mesh: 'SM_Pine_Table_03' },
        { mesh: 'SM_Wooden_Bench_2P' },
        { label: 'Oak Door Frame' },
        { label: 'Stone Pillar Column' },
        { mesh: 'SM_Potted_Fern_01' },
        { label: 'Carpet Rug' },
        { label: '' },
    ];
    for (const sample of ignoredSamples) {
        assert.equal(classifyCandidate(sample), null, `deveria ignorar: ${JSON.stringify(sample)}`);
    }
});

test('cliente: deduplicação espacial, teto de 8 candidatos, max 6 lineTraces e APIs reais apenas', () => {
    const emitted = [];
    let nearCalls = 0;
    let describeCalls = 0;
    let traceCalls = 0;
    const clock = createFakeClock();

    const nearObjs = [];
    // 2 árvores na mesma célula espacial (dedup)
    nearObjs.push({ key: 'tree_1', position: { x: 1000, y: 2000, z: 100 }, staticMesh: 'SM_Oak_Tree_A' });
    nearObjs.push({ key: 'tree_2', position: { x: 1040, y: 2030, z: 100 }, staticMesh: 'SM_Oak_Tree_B' });
    // 1 cadeira ignorada
    nearObjs.push({ key: 'chair_1', position: { x: 1100, y: 2100, z: 100 }, staticMesh: 'SM_Oak_Chair_01' });
    // 12 rochas em células distintas (para testar teto maxCandidatesPerScan = 8)
    for (let i = 0; i < 12; i += 1) {
        nearObjs.push({
            key: `rock_${i}`,
            position: { x: 1500 + (i * 300), y: 2000, z: 100 },
            label: '', // força LevelObjects.describe
        });
    }

    const scanner = createProceduralNodeScanner({
        now: clock.now,
        minScanIntervalMs: 0,
        getLocalPlayer: () => ({ getPosition: () => ({ x: 1000, y: 2000, z: 100 }), getControlRotation: () => ({ yaw: 0 }) }),
        getLevelObjects: () => ({
            near() {
                nearCalls += 1;
                return nearObjs;
            },
            describe(k) {
                describeCalls += 1;
                if (k.startsWith('rock_')) return { key: k, staticMesh: 'SM_Rock_Boulder_01' };
                return null;
            },
        }),
        getWorld: () => ({
            lineTrace() {
                traceCalls += 1;
                return { hit: true, levelObjectKey: `trace_${traceCalls}`, position: { x: 1000 + traceCalls * 400, y: 2500, z: 100 }, label: 'Wild_Dittany_01' };
            },
        }),
        getEvents: () => ({
            emitServer(ev, raw) {
                emitted.push({ ev, data: JSON.parse(raw) });
            },
            on() {},
            off() {},
        }),
    });

    // Primeiro scan
    const res1 = scanner.scan({ force: true });
    assert.equal(res1.ok, true);
    assert.equal(nearCalls, 1);
    assert.equal(res1.emitted, 8, 'teto rígido de 8 candidatos por envio');
    assert.ok(res1.traceCount <= 6, `lineTrace deve ser <= 6 (recebido ${res1.traceCount})`);
    assert.ok(describeCalls > 0);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].ev, 'lifeskill:procedural:candidates');
    assert.equal(emitted[0].data.candidates.length, 8);
    assert.equal(emitted[0].data.candidates[0].dedupKey, spatialDedupKey({ x: 1000, y: 2000 }, 'woodcutting'));

    // Menu aberto pausa scanner
    scanner.setMenuOpen('book', true);
    const resMenu = scanner.scan({ force: true });
    assert.equal(resMenu.ok, false);
    assert.equal(resMenu.reason, 'menu_open');
    scanner.setMenuOpen('book', false);

    // Fora de Overland pausa scanner
    scanner.setAreaId('Gringotts_Interior');
    const resArea = scanner.scan({ force: true });
    assert.equal(resArea.ok, false);
    assert.equal(resArea.reason, 'not_overland');

    // Teste específico de limite de 6 lineTraces quando near retorna vazio
    traceCalls = 0;
    const scannerTraces = createProceduralNodeScanner({
        now: clock.now,
        minScanIntervalMs: 0,
        getLocalPlayer: () => ({ getPosition: () => ({ x: 0, y: 0, z: 0 }) }),
        getLevelObjects: () => ({ near: () => [] }),
        getWorld: () => ({
            lineTrace() {
                traceCalls += 1;
                return { hit: true, position: { x: traceCalls * 500, y: 0, z: 0 }, label: 'SM_Dittany_01' };
            },
        }),
        getEvents: () => ({ emitServer() {}, on() {}, off() {} }),
    });
    const resTraces = scannerTraces.scan({ force: true });
    assert.equal(resTraces.traceCount, 6);
    assert.equal(traceCalls, 6);

    scanner.stop();
    scannerTraces.stop();
    assert.equal(scanner.getStats().stopped, true);
    assert.equal(scanner.getStats().dedupCacheSize, 0);
});

test('servidor: teto rígido maxActiveNodes=24 mesmo com 500 candidatos, eviction LRU, Alt+F, respawn e zero vazamento global', () => {
    const clock = createFakeClock();
    const worldNodes = createFakeWorldNodes();
    const registry = createProceduralNodeRegistry({
        worldNodes,
        now: clock.now,
        setTimeoutFn: clock.setTimeoutFn,
        clearTimeoutFn: clock.clearTimeoutFn,
        maxActiveNodes: 24,
        respawnSec: 120,
        cooldownMs: 1500,
        minReportIntervalMs: 0,
        maxCandidatesPerBatch: 8,
    });

    const p1 = { id: 'p1', characterId: 101, position: { x: 0, y: 0, z: 0 } };
    const p2 = { id: 'p2', characterId: 202, position: { x: 50000, y: 50000, z: 0 } };

    // Alimenta 500 candidatos distintos em volta do jogador p1 (atualizando posição junto)
    for (let i = 0; i < 500; i += 1) {
        const px = i * 300;
        p1.position = { x: px, y: 0, z: 0 };
        const res = registry.registerCandidate(p1, {
            skillId: i % 3 === 0 ? 'woodcutting' : (i % 3 === 1 ? 'mining' : 'herbology'),
            itemId: i % 3 === 0 ? 'ls_ash_log' : (i % 3 === 1 ? 'ls_rough_stone' : 'ls_dittany_raw'),
            x: px,
            y: 0,
            z: 0,
        });
        assert.equal(res.ok, true);
        assert.ok(registry.getStats().activeNodes <= 24, `activeNodes excedeu 24 no índice ${i}`);
    }

    const statsAfter500 = registry.getStats();
    assert.equal(statsAfter500.activeNodes, 24);
    assert.equal(statsAfter500.maxActiveNodes, 24);
    assert.equal(statsAfter500.totalRegistered, 500);
    assert.equal(statsAfter500.totalEvicted, 476);
    assert.equal(worldNodes.registered.size, 24, 'worldNodes também não deve passar de 24');

    // Todos registrados como Alt+F e standalonePrompt: false
    for (const def of worldNodes.registered.values()) {
        assert.equal(def.interactionKey, 'alt+f');
        assert.equal(def.standalonePrompt, false);
        assert.equal(def.respawnSec, 120);
        assert.equal(def.crystalAllowed, false);
    }

    // Zero vazamento global: p2 não enxerga nós de p1
    assert.equal(registry.getNodesForPlayer(p2).length, 0);
    assert.equal(registry.getNodesForPlayer(p1).length, 24);

    // Coleta + respawn (120s) + cooldown
    const firstP1Node = registry.getNodesForPlayer(p1)[0];
    assert.equal(registry.canHarvest(p2, firstP1Node.id).ok, false);
    assert.equal(registry.canHarvest(p1, firstP1Node.id).ok, true);
    const hRes = registry.markHarvested(p1, firstP1Node.id);
    assert.equal(hRes.ok, true);
    assert.equal(hRes.respawnSec, 120);
    assert.equal(registry.canHarvest(p1, firstP1Node.id).reason, 'respawning');

    // Como o nó está esgotado, ao inserir 1 novo nó ele deve ser o escolhido para eviction
    p1.position = { x: 900000, y: 0, z: 0 };
    registry.registerCandidate(p1, { skillId: 'mining', itemId: 'ls_iron_ore', x: 900000, y: 0, z: 0 });
    assert.equal(registry.getNode(firstP1Node.id), null, 'nó esgotado deve ser evictado primeiro');

    // Testa respawn completo em outro nó
    const secondNode = registry.getNodesForPlayer(p1)[0];
    registry.markHarvested(p1, secondNode.id);
    assert.equal(registry.canHarvest(p1, secondNode.id).reason, 'respawning');
    clock.advance(119_000);
    assert.equal(registry.canHarvest(p1, secondNode.id).reason, 'respawning');
    clock.advance(1_500);
    assert.equal(registry.canHarvest(p1, secondNode.id).ok, true, 'nó deve estar disponível após 120s');

    // Limpeza em playerDisconnect
    const pruned = registry.handlePlayerDisconnect(p1);
    assert.equal(pruned, 24);
    assert.equal(registry.getStats().activeNodes, 0);
    assert.equal(worldNodes.registered.size, 0);

    registry.stop();
    assert.equal(clock.pendingTimers(), 0);
});

test('benchmark medido: 1.000 ciclos de scan + registro (avgMs e p99Ms)', () => {
    const clock = createFakeClock();
    const worldNodes = createFakeWorldNodes();
    const emittedPayloads = [];

    const player = { id: 'bench', characterId: 999, position: { x: 0, y: 0, z: 0 } };

    const nearPool = [];
    for (let i = 0; i < 24; i += 1) {
        const mod = i % 4;
        nearPool.push({
            key: `obj_${i}`,
            position: { x: i * 250, y: (i % 3) * 250, z: 0 },
            staticMesh: mod === 0
                ? 'SM_Oak_Tree_01'
                : (mod === 1 ? 'SM_Rock_Boulder_01' : (mod === 2 ? 'SM_Dittany_Herb_01' : 'SM_Wooden_Chair_01')),
        });
    }

    const scanner = createProceduralNodeScanner({
        now: clock.now,
        minScanIntervalMs: 0,
        dedupTtlMs: 1000, // expira quando avançamos o clock para exercitar fluxo cheio
        getLocalPlayer: () => ({ getPosition: () => player.position, getControlRotation: () => ({ yaw: 0 }) }),
        getLevelObjects: () => ({
            near: ({ center }) => nearPool.map((o, idx) => ({
                ...o,
                key: `${o.key}_${center.x}`,
                position: { x: center.x + (idx % 6) * 220, y: center.y + Math.floor(idx / 6) * 220, z: 0 },
            })),
            describe: () => null,
        }),
        getWorld: () => ({
            lineTrace: () => ({ hit: false }),
        }),
        getEvents: () => ({
            emitServer(_ev, raw) {
                emittedPayloads.push(raw);
            },
            on() {},
            off() {},
        }),
    });

    const registry = createProceduralNodeRegistry({
        worldNodes,
        now: clock.now,
        setTimeoutFn: clock.setTimeoutFn,
        clearTimeoutFn: clock.clearTimeoutFn,
        maxActiveNodes: 24,
        minReportIntervalMs: 0,
    });

    const CYCLES = 1000;
    const durations = new Array(CYCLES);

    for (let i = 0; i < CYCLES; i += 1) {
        clock.advance(2500);
        player.position = { x: i * 300, y: 0, z: 0 };
        emittedPayloads.length = 0;

        const t0 = performance.now();
        scanner.scan({ force: true });
        if (emittedPayloads.length > 0) {
            registry.registerCandidates(player, emittedPayloads[0]);
        }
        durations[i] = performance.now() - t0;
    }

    durations.sort((a, b) => a - b);
    const sum = durations.reduce((acc, v) => acc + v, 0);
    const avgMs = sum / CYCLES;
    const p99Ms = durations[Math.min(CYCLES - 1, Math.floor(CYCLES * 0.99))];
    const maxMs = durations[CYCLES - 1];

    console.log(
        `[BENCH procedural-nodes] cycles=${CYCLES} avgMs=${avgMs.toFixed(4)} p99Ms=${p99Ms.toFixed(4)} maxMs=${maxMs.toFixed(4)} active=${registry.getStats().activeNodes} totalReg=${registry.getStats().totalRegistered} evicted=${registry.getStats().totalEvicted}`,
    );

    assert.equal(registry.getStats().activeNodes, 24);
    assert.ok(Number.isFinite(avgMs) && avgMs < 5, `avgMs muito alto: ${avgMs}`);
    assert.ok(Number.isFinite(p99Ms) && p99Ms < 15, `p99Ms muito alto: ${p99Ms}`);

    scanner.stop();
    registry.stop();
});

test('boot idempotente com module.exports + LocalPlayer e 1o scan emite diagnostico imediato', () => {
    const scriptPath = path.resolve(__dirname, '../resources/viccs-lifeskills/client/procedural-nodes.js');
    const source = fs.readFileSync(scriptPath, 'utf8');
    const logs = [];
    const customLogs = [];
    const fakeLogger = {
        info: (msg) => logs.push(msg),
        warn: (msg) => logs.push(`WARN:${msg}`),
    };
    const customLogger = {
        info: (msg) => customLogs.push(msg),
        warn: (msg) => customLogs.push(`WARN:${msg}`),
    };

    const sandbox = {
        module: { exports: {} },
        exports: {},
        LocalPlayer: { getPosition: () => ({ x: 10, y: 20, z: 30 }), getControlRotation: () => ({ yaw: 0 }) },
        LevelObjects: { near: () => [] },
        World: { lineTrace: () => ({ hit: false }) },
        Events: { on() {}, off() {}, emitServer() {} },
        Imports: {
            get(name) {
                if (name === 'hmp-lib') {
                    return { logger: { create: () => fakeLogger } };
                }
                return null;
            },
        },
        setInterval: () => ({ unref() {} }),
        clearInterval: () => {},
        Date,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        JSON,
        Error,
        RegExp,
        console: { info() {}, warn() {} },
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(source, sandbox, { filename: scriptPath });

    // Auto-start ocorreu mesmo com module.exports definido + LocalPlayer presente
    assert.ok(sandbox.__viccsProceduralNodes, 'deve expor __viccsProceduralNodes');
    assert.ok(sandbox.__viccsProceduralNodes.scanner, 'deve iniciar scanner único no load');
    assert.equal(typeof sandbox.module.exports.ensureStarted, 'function');
    assert.equal(logs.filter((l) => l.includes('[procedural-diag] scanner started')).length, 1);

    // Chamar ensureStarted({ logger }) não duplica o scanner
    const same = sandbox.__viccsProceduralNodes.ensureStarted({ logger: customLogger });
    assert.equal(same, sandbox.__viccsProceduralNodes.scanner);
    assert.equal(logs.filter((l) => l.includes('[procedural-diag] scanner started')).length, 1);
    assert.equal(customLogs.filter((l) => l.includes('[procedural-diag] scanner started')).length, 0);

    // 1º scan emite diagnóstico imediato mesmo com nearCount === 0 e contém todos os campos
    const scan1 = same.scan({ force: true });
    assert.equal(scan1.ok, true);
    assert.equal(scan1.nearCount, 0);
    const diagLine = customLogs.find((l) => l.includes('[procedural-diag] area='));
    assert.ok(diagLine, '1o scan deve emitir [procedural-diag] imediato');
    for (const field of ['nearCount=', 'traceHits=', 'accepted=', 'rejected=', 'sample=', 'err=']) {
        assert.ok(diagLine.includes(field), `faltou campo ${field} em: ${diagLine}`);
    }

    // stop() limpa __viccsProceduralNodes.scanner para restart limpo
    same.stop();
    assert.equal(sandbox.__viccsProceduralNodes.scanner, null);

    // Restart limpo via ensureStarted({ logger }) cria nova instância e emite scanner started 1 vez
    const restarted = sandbox.__viccsProceduralNodes.ensureStarted({ logger: customLogger });
    assert.notEqual(restarted, same);
    assert.equal(sandbox.__viccsProceduralNodes.scanner, restarted);
    assert.equal(customLogs.filter((l) => l.includes('[procedural-diag] scanner started')).length, 1);
    // Nova chamada continua idempotente
    assert.equal(sandbox.__viccsProceduralNodes.ensureStarted({ logger: customLogger }), restarted);
    assert.equal(customLogs.filter((l) => l.includes('[procedural-diag] scanner started')).length, 1);

    // 1º scan com not_overland também emite diagnóstico imediato
    restarted.setAreaId('Gringotts_Interior');
    const rArea = restarted.scan({ force: true });
    assert.equal(rArea.ok, false);
    assert.equal(rArea.reason, 'not_overland');
    const diagArea = customLogs.find((l) => l.includes('reason=not_overland'));
    assert.ok(diagArea, '1o scan not_overland deve emitir [procedural-diag] imediato');
    restarted.stop();
    assert.equal(sandbox.__viccsProceduralNodes.scanner, null);

    // 1º scan com no_position + err quando LevelObjects.near falha em scan separado
    const errLogs = [];
    const noPosScanner = sandbox.module.exports.createProceduralNodeScanner({
        logger: { info: (m) => errLogs.push(m), warn: (m) => errLogs.push(m) },
        getLocalPlayer: () => null,
        getLevelObjects: () => ({ near: () => [] }),
        getWorld: () => ({ lineTrace: () => ({ hit: false }) }),
        getEvents: () => ({ on() {}, off() {}, emitServer() {} }),
    });
    const rNoPos = noPosScanner.scan({ force: true });
    assert.equal(rNoPos.reason, 'no_position');
    assert.ok(errLogs.some((l) => l.includes('reason=no_position') && l.includes('err=')));

    // 2º scan dentro da janela de throttle (15s) NÃO reemite; após mudar erro/área ou tempo sim
    const countBeforeThrottle = errLogs.length;
    noPosScanner.scan({ force: true });
    assert.equal(errLogs.length, countBeforeThrottle, '2o scan deve respeitar throttle de 15s');
    noPosScanner.stop();

    // Verifica campo err populado quando LevelObjects.near lança exceção
    const throwLogs = [];
    const throwScanner = sandbox.module.exports.createProceduralNodeScanner({
        logger: { info: (m) => throwLogs.push(m), warn: (m) => throwLogs.push(m) },
        getLocalPlayer: () => ({ getPosition: () => ({ x: 0, y: 0, z: 0 }) }),
        getLevelObjects: () => ({ near() { throw new Error('near_boom'); } }),
        getWorld: () => ({ lineTrace: () => ({ hit: false }) }),
        getEvents: () => ({ on() {}, off() {}, emitServer() {} }),
    });
    throwScanner.scan({ force: true });
    assert.ok(throwLogs.some((l) => l.includes('err="near:near_boom"')));
    throwScanner.stop();
});
