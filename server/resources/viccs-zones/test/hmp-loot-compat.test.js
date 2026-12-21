'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const HMP_LOOT_DIR = path.join(REPO_ROOT, 'server', 'resources', 'hmp-loot');
const HMP_LOOT_SERVER = path.join(HMP_LOOT_DIR, 'dist', 'server.js');
const HMP_LOOT_CLIENT = path.join(HMP_LOOT_DIR, 'dist', 'client.js');
const HMP_LOOT_PKG = path.join(HMP_LOOT_DIR, 'package.json');
const HMP_LOOT_DATA = path.join(REPO_ROOT, 'server', 'data', 'hmp-loot.json');

function loadHmpLootServer({ configOverride, includeLootables = true, includeSuppressLoot = false, serverJsPath = HMP_LOOT_SERVER }) {
    const warnings = [];
    const infos = [];
    const placed = [];
    const policyCalls = [];
    const exportsMap = new Map();
    const eventHandlers = new Map();
    const clientHandlers = new Map();
    const commands = new Map();
    const lootPolicy = { moonstones: 'native', foragables: 'native' };

    const logger = {
        info: (msg, ...rest) => infos.push([msg, ...rest].join(' ')),
        warn: (msg, ...rest) => warnings.push([msg, ...rest].join(' ')),
        error: (msg, ...rest) => warnings.push([msg, ...rest].join(' ')),
        debug: () => {},
    };

    const hmpLib = {
        logger: { create: () => logger },
        config: {
            load: (_file, options) => {
                const defaults = options?.defaults || {};
                return {
                    ...defaults,
                    ...configOverride,
                    suppressGameLoot: { ...defaults.suppressGameLoot, ...(configOverride?.suppressGameLoot || {}) },
                    gameLoot: { ...defaults.gameLoot, ...(configOverride?.gameLoot || {}) },
                    lootSpots: { ...defaults.lootSpots, ...(configOverride?.lootSpots || {}) },
                };
            },
            env: { boolean: (v, d) => (v === undefined ? d : String(v) === 'true') },
        },
        command: {
            createRouter: () => ({
                register: (name, fn) => commands.set(name, fn),
                dispatch: async () => true,
            }),
        },
    };

    const hmpMysql = {
        ready: async () => true,
        migrate: async () => true,
        query: async () => [],
        update: async () => ({ affectedRows: 1 }),
    };

    const hmpCore = {
        groups: { has: async () => false },
        characters: { active: () => null },
        accounts: { getByPlayer: () => null },
    };

    const importsMap = new Map([
        ['hmp-lib', hmpLib],
        ['hmp-mysql', hmpMysql],
        ['hmp-core', hmpCore],
    ]);

    const worldObj = {
        get lootPolicy() { return { ...lootPolicy }; },
        setLootPolicy(patch) {
            policyCalls.push(patch);
            Object.assign(lootPolicy, patch);
            return true;
        },
    };
    if (includeSuppressLoot) {
        worldObj.lootSuppressed = { chests: false, moonstones: false, foragables: false, pouches: false };
        worldObj.suppressLoot = () => true;
    }

    const sandbox = {
        console,
        process: { env: {}, cwd: () => REPO_ROOT },
        setTimeout,
        clearTimeout,
        setInterval: () => 0,
        clearInterval: () => {},
        Imports: { get: (name) => importsMap.get(name) },
        Exports: { register: (name, val) => exportsMap.set(name, val) },
        Events: {
            on: (name, fn) => {
                if (!eventHandlers.has(name)) eventHandlers.set(name, []);
                eventHandlers.get(name).push(fn);
            },
            onClient: (name, fn) => {
                if (!clientHandlers.has(name)) clientHandlers.set(name, []);
                clientHandlers.get(name).push(fn);
            },
            emit: async () => {},
        },
        PlayerManager: { getAll: () => [] },
        World: worldObj,
        LootSpots: {
            mode: 'shared',
            setMode: () => true,
            setRespawnSeconds: () => true,
            setYield: () => true,
            getKinds: () => [],
        },
    };

    if (includeLootables) {
        sandbox.Lootables = {
            place: (def) => {
                const id = 100 + placed.length;
                placed.push({ id, ...def });
                return id;
            },
            setItems: () => true,
            setView: () => true,
            remove: () => true,
        };
    }

    const source = fs.readFileSync(serverJsPath, 'utf8');
    vm.runInNewContext(source, sandbox, { filename: serverJsPath });

    return {
        warnings,
        infos,
        placed,
        policyCalls,
        lootPolicy,
        exportsMap,
        eventHandlers,
        clientHandlers,
    };
}

test('hmp-loot 0.13.0 fixa dependencias em 0.12.0 e mantem compatibilidade com os demais 29 hmp-*', () => {
    const pkg = JSON.parse(fs.readFileSync(HMP_LOOT_PKG, 'utf8'));
    assert.equal(pkg.name, 'hmp-loot');
    assert.equal(pkg.version, '0.13.0');
    assert.ok(Array.isArray(pkg.mafiahub?.resourceDependencies));
    for (const dep of pkg.mafiahub.resourceDependencies) {
        assert.equal(dep.version, '0.12.0', `Dependencia ${dep.name} deveria estar fixada em 0.12.0`);
    }
    assert.ok(fs.existsSync(HMP_LOOT_CLIENT), 'dist/client.js deve existir para worldLootRequest');
});

test('hmp-loot inicia em ArcaneMP 1.19.3 sem World.suppressLoot, liga Lootables e aplica World.setLootPolicy', async () => {
    const ctx = loadHmpLootServer({
        includeLootables: true,
        includeSuppressLoot: false,
        configOverride: {
            gameLoot: { moonstones: 'server', foragables: 'native' },
            lootables: [
                {
                    key: 'test.courtyard_chest',
                    kind: 'chest',
                    position: { x: 100, y: 200, z: 300 },
                    yaw: 0,
                    items: [{ itemId: 'Moonstone', count: 2 }],
                    scope: 'shared',
                    respawnSeconds: 60,
                },
            ],
        },
    });

    const startHandlers = ctx.eventHandlers.get('resourceStart') || [];
    for (const fn of startHandlers) await fn('hmp-loot');
    // Deixa a promise interna ready() liquidar
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));

    const status = ctx.exportsMap.get('status')();
    assert.equal(status.state, 'ready', `hmp-loot deveria subir ready, veio ${status.state}: ${status.lastError || ''}`);
    assert.equal(ctx.placed.length, 1, 'Lootables.place deveria ter sido chamado para o bau configurado');
    assert.equal(ctx.lootPolicy.moonstones, 'server');
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.policyCalls)), [{ moonstones: 'server' }]);

    const combinedLogs = [...ctx.infos, ...ctx.warnings].join('\n');
    assert.doesNotMatch(combinedLogs, /no Lootables builtin/i);
    assert.doesNotMatch(combinedLogs, /suppressLoot/i);

    const stopHandlers = ctx.eventHandlers.get('resourceStop') || [];
    for (const fn of stopHandlers) fn('hmp-loot');
});

test('hmp-loot carrega server/data/hmp-loot.json real sem erro e sem aviso de builtin ausente', async () => {
    const realConfig = JSON.parse(fs.readFileSync(HMP_LOOT_DATA, 'utf8'));
    const ctx = loadHmpLootServer({
        includeLootables: true,
        includeSuppressLoot: false,
        configOverride: realConfig,
    });

    for (const fn of ctx.eventHandlers.get('resourceStart') || []) await fn('hmp-loot');
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));

    const status = ctx.exportsMap.get('status')();
    assert.equal(status.state, 'ready');
    const combinedLogs = [...ctx.infos, ...ctx.warnings].join('\n');
    assert.doesNotMatch(combinedLogs, /no Lootables builtin/i);
    assert.equal(ctx.placed.length, realConfig.lootables.length);
});

test('hmp-loot dist/client.js registra worldLootRequest e recusa familias bloqueadas pelo servidor', () => {
    const listeners = new Map();
    const emitted = [];
    let refreshed = 0;
    const sandbox = {
        Events: {
            on: (name, fn) => listeners.set(name, fn),
            emitServer: (name, payload) => emitted.push({ name, payload }),
        },
        WorldLoot: { refresh: () => { refreshed += 1; } },
    };
    const clientSrc = fs.readFileSync(HMP_LOOT_CLIENT, 'utf8');
    vm.runInNewContext(clientSrc, sandbox, { filename: HMP_LOOT_CLIENT });

    assert.equal(typeof listeners.get('worldLootRequest'), 'function');
    assert.equal(typeof listeners.get('hmp-loot:world-loot'), 'function');
    assert.deepEqual(emitted, [{ name: 'hmp-loot:ready', payload: '{}' }]);

    listeners.get('hmp-loot:world-loot')({ refuse: ['chest', 'pouch'] });
    assert.equal(refreshed, 1);
    assert.equal(listeners.get('worldLootRequest')({ kind: 'chest' }), false);
    assert.equal(listeners.get('worldLootRequest')({ kind: 'pouch' }), false);
    assert.equal(listeners.get('worldLootRequest')({ kind: 'coins' }), true);
    listeners.get('resourceStop')('hmp-loot');
    assert.equal(listeners.get('worldLootRequest')({ kind: 'chest' }), true);
    assert.equal(refreshed, 2);
});

