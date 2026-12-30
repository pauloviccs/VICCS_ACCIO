// ═══════════════════════════════════════════════════════════════
// Pós-deploy fb07b9b — Frente D:
// - Loot procedural sem #undefined (killer netId/inválido/sem char)
// - Crédito real de galeões (viccs-economy / hmp-banking)
// - resourceStop limpo de mobHealthState + resolveNpcPos/MaxHp em viccs-core
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const { createZoneManager } = require('../resources/viccs-zones/server/zone-manager');
const { createProceduralEngine } = require('../resources/viccs-zones/server/procedural-engine');
const { registerServerEvents } = require('../resources/viccs-zones/server/events');
const zonesDefaultConfig = require('../resources/viccs-zones/config/default.json');

function createLoggerSpy() {
    const entries = { debug: [], info: [], warn: [], error: [] };
    return {
        entries,
        debug: (msg) => entries.debug.push(String(msg)),
        info: (msg) => entries.info.push(String(msg)),
        warn: (msg) => entries.warn.push(String(msg)),
        error: (msg) => entries.error.push(String(msg)),
    };
}

function createEventBus() {
    const listeners = new Map();
    const emitted = [];
    return {
        emitted,
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
        },
        onClient(name, fn) {
            if (!listeners.has(`client:${name}`)) listeners.set(`client:${name}`, new Set());
            listeners.get(`client:${name}`).add(fn);
        },
        off(name, fn) {
            listeners.get(name)?.delete(fn);
        },
        emit(name, ...args) {
            emitted.push({ name, args });
            const set = listeners.get(name);
            if (!set) return;
            for (const fn of [...set]) fn(...args);
        },
        listenerCount(name) {
            return listeners.get(name)?.size || 0;
        },
    };
}

function createFakeZonesHarness({
    playerInZone = true,
    activeCharacterId = 101,
    economyApi = null,
    bankingApi = null,
    inventoryApi = null,
    withHmpCore = true,
    resolveOnlinePlayer = null,
    lootTable = [{ itemId: 'galleons', chance: 1.0, min: 12, max: 12 }],
} = {}) {
    const logger = createLoggerSpy();
    const events = createEventBus();
    const spawnedNpcs = [];
    const notifications = [];
    const inventoryCalls = [];
    const bankingCalls = [];
    const economyCalls = [];

    const zones = {
        rookwood_camp: {
            label: 'Acampamento de Rookwood',
            type: 'sphere',
            virtualWorld: 0,
            center: { x: -41000, y: 20500, z: -85296 },
            radius: 2000,
            minZ: -86000,
            maxZ: -84000,
            proceduralMobs: [{
                spawnerId: 'extortionist_grunt',
                displayName: 'Extorsionário de Rookwood',
                archetypeId: 'Extortionist_Grunt',
                maxAlive: 1,
                lootTable,
            }],
        },
    };

    const zm = createZoneManager({
        config: zonesDefaultConfig,
        events,
        database: null,
        logger: null,
    });
    zm.loadInitialZones(zones);

    const player = {
        id: 7,
        netId: 4294967302,
        characterId: activeCharacterId,
        nickname: 'Bruxo Teste',
        connected: true,
        virtualWorld: 0,
        position: { x: -41000, y: 20500, z: -85296 },
        emit: () => {},
        inventory: {
            patch: (ops, _opts, cb) => {
                inventoryCalls.push({ via: 'native:patch', ops });
                cb?.(null, { revision: 1, rows: ops.length });
            },
        },
    };

    zm.tickPlayers([player]);

    const defaultInventory = inventoryApi || {
        items: {
            get: (raw) => {
                const key = String(raw || '').toLowerCase();
                if (key === 'galleons' || key === 'native:galleons') {
                    return { name: 'native:galleons', nativeId: 'Knuts', native: true, holder: 'ResourceInventory' };
                }
                if (key === 'spider_fang') {
                    return { name: 'spider_fang', nativeId: null, native: false, holder: null };
                }
                return null;
            },
        },
        inventory: {
            add: async (target, itemName, count) => {
                inventoryCalls.push({ via: 'hmp-inventory:add', target, itemName, count });
                return count;
            },
        },
    };

    const getOptApi = (name) => {
        if (name === 'hmp-core' && withHmpCore) {
            return {
                characters: {
                    active: (p) => {
                        if (!p || typeof p !== 'object') return null;
                        return p.characterId > 0 ? { id: p.characterId, name: p.nickname || 'Char' } : null;
                    },
                },
            };
        }
        if (name === 'viccs-economy') return economyApi;
        if (name === 'hmp-banking') return bankingApi;
        if (name === 'hmp-inventory') return defaultInventory;
        if (name === 'hmp-npcs') {
            return {
                catalog: { has: () => true },
                spawn: (input) => {
                    const npc = { id: 4294967314 + spawnedNpcs.length, ...input };
                    spawnedNpcs.push(npc);
                    return npc;
                },
                destroy: () => true,
                setVirtualWorld: () => true,
                movement: { along: () => true, setIdle: () => true },
            };
        }
        if (name === 'hmp-world') return { environment: { state: () => ({ hour: 22 }) } };
        if (name === 'viccs-ui') {
            return {
                notify: (_p, payload) => notifications.push(payload),
                audioCue: () => {},
            };
        }
        return null;
    };

    const resolver = resolveOnlinePlayer || ((id) => (Number(id) === player.id ? player : null));

    const engine = createProceduralEngine({
        resourceName: 'viccs-zones',
        config: {
            ...zonesDefaultConfig,
            engine: {
                ...zonesDefaultConfig.engine,
                groundTraceTimeoutMs: 40,
            },
        },
        zoneManager: zm,
        events,
        getOptApi,
        resolveOnlinePlayer: resolver,
        logger,
        rng: () => 0.1,
    });

    const eventsApi = registerServerEvents({
        resourceName: 'viccs-zones',
        events,
        hmp: {
            rateLimit: { create: () => ({ allow: () => true }) },
            commands: { register: () => {} },
        },
        zoneManager: zm,
        proceduralEngine: engine,
        hasDashboardAccess: async () => ({ allowed: false }),
        resolveOnlinePlayer: resolver,
        getOptApi,
        logger,
    });

    async function spawnOneMob() {
        await engine.tickProcedural([player]);
        assert.ok(spawnedNpcs.length >= 1, 'esperava mob procedural spawnado');
        if (!playerInZone) {
            zm.clearPlayer(player.id);
        }
        return spawnedNpcs[0].id;
    }

    return {
        engine,
        events,
        eventsApi,
        zm,
        player,
        logger,
        notifications,
        inventoryCalls,
        bankingCalls,
        economyCalls,
        spawnOneMob,
    };
}

function withGlobalPlayerManager(mock, fn) {
    const prev = global.PlayerManager;
    global.PlayerManager = mock;
    return Promise.resolve()
        .then(fn)
        .finally(() => {
            if (prev === undefined) delete global.PlayerManager;
            else global.PlayerManager = prev;
        });
}

test('grantInventoryItems rejeita recipients inválidos sem chamar banking/inventory nem logar #undefined', async () => {
    let bankingTouched = false;
    let invTouched = false;
    const h = createFakeZonesHarness({
        bankingApi: {
            accounts: { personal: async () => { bankingTouched = true; return { id: 1 }; } },
            transactions: { credit: async () => { bankingTouched = true; return { id: 1 }; } },
        },
        inventoryApi: {
            items: { get: () => ({ name: 'native:galleons', nativeId: 'Knuts', native: true }) },
            inventory: { add: async () => { invTouched = true; return 1; } },
        },
    });

    const invalidCases = [
        4294967302,
        {},
        { id: undefined },
        { id: 0, connected: true, characterId: 101 },
        null,
        undefined,
        { id: 7, connected: false, characterId: 101 },
        { id: 7, connected: true, characterId: 0 },
    ];

    for (const invalidTarget of invalidCases) {
        const res = await h.engine.grantInventoryItems(invalidTarget, 'galleons', 14, 'Extorsionário de Rookwood');
        assert.equal(res.ok, false);
        assert.equal(res.skipped, true);
        assert.equal(res.reason, 'no_valid_recipient');
    }

    assert.equal(bankingTouched, false, 'não deve chamar hmp-banking para recipient inválido');
    assert.equal(invTouched, false, 'não deve chamar hmp-inventory para recipient inválido');
    assert.equal(h.logger.entries.error.length, 0, 'não deve logar error para recipient inválido');
    assert.ok(h.logger.entries.debug.length >= invalidCases.length);
    assert.ok(h.logger.entries.debug.every((line) => line.includes('no_valid_recipient')));
});

test('onNpcDied via evento npcDied resolve killer numérico por netId (4294967302) e credita galeões no hmp-banking', async () => {
    const bankCalls = [];
    const h = createFakeZonesHarness({
        bankingApi: {
            accounts: {
                personal: async (target, currency) => {
                    bankCalls.push({ step: 'personal', targetId: target?.id, charId: target?.characterId, currency });
                    return { id: 55, characterId: target.characterId, currency, balance: 100 };
                },
            },
            transactions: {
                credit: async (acc, amount, opts) => {
                    bankCalls.push({ step: 'credit', accId: acc.id, amount, resource: opts.resource, actorId: opts.actor?.id });
                    return { id: 901, status: 'completed' };
                },
            },
        },
    });

    const mobId = await h.spawnOneMob();

    await withGlobalPlayerManager({
        getById: () => null,
        getAll: () => [h.player],
    }, async () => {
        h.events.emit('npcDied', mobId, 4294967302);
        await new Promise((r) => setTimeout(r, 40));
    });

    assert.equal(bankCalls.length, 2);
    assert.deepEqual(bankCalls[0], { step: 'personal', targetId: 7, charId: 101, currency: 'galleons' });
    assert.equal(bankCalls[1].step, 'credit');
    assert.equal(bankCalls[1].accId, 55);
    assert.equal(bankCalls[1].amount, 12);
    assert.equal(bankCalls[1].actorId, 7);
    assert.equal(h.logger.entries.error.length, 0);
    assert.equal(h.inventoryCalls.length, 0, 'galleons deve creditar no cofre quando hmp-banking está disponível');
    const killEvents = h.events.emitted.filter((e) => e.name === 'viccs:zones:proceduralMobKilled');
    assert.equal(killEvents.length, 1);
    assert.equal(killEvents[0].args[0].playerId, 7);
    assert.deepEqual(killEvents[0].args[0].drops, [{ itemId: 'galleons', amount: 12, via: 'hmp-banking:credit' }]);
    h.eventsApi.cleanup();
});

test('onNpcDied credita galeões via viccs-economy.policy.creditWithGuardrail quando disponível', async () => {
    const ecoCalls = [];
    const h = createFakeZonesHarness({
        economyApi: {
            policy: {
                creditWithGuardrail: async (target, amount, opts) => {
                    ecoCalls.push({ playerId: target?.id, amount, resource: opts.resource, characterId: opts.characterId, reference: opts.reference });
                    return { ok: true, amount };
                },
            },
        },
        bankingApi: {
            accounts: { personal: async () => { throw new Error('não deveria pular viccs-economy'); } },
            transactions: { credit: async () => { throw new Error('não deveria pular viccs-economy'); } },
        },
    });

    const mobId = await h.spawnOneMob();
    h.events.emit('npcDied', mobId, h.player);
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(ecoCalls.length, 1);
    assert.equal(ecoCalls[0].playerId, 7);
    assert.equal(ecoCalls[0].amount, 12);
    assert.equal(ecoCalls[0].characterId, 101);
    assert.equal(ecoCalls[0].resource, 'viccs-zones');
    assert.match(ecoCalls[0].reference, /^viccs-zones:loot:101:/);
    assert.equal(h.logger.entries.error.length, 0);
    h.eventsApi.cleanup();
});

test('onNpcDied com killer numérico não resolvido, {} ou null/undefined sem jogador na zona faz skip silencioso (sem #undefined)', async () => {
    const bankCalls = [];
    const h = createFakeZonesHarness({
        playerInZone: false,
        bankingApi: {
            accounts: { personal: async () => { bankCalls.push('personal'); return { id: 1 }; } },
            transactions: { credit: async () => { bankCalls.push('credit'); return { id: 1 }; } },
        },
    });

    const cases = [4294967302, {}, null, undefined];
    for (const rawKiller of cases) {
        const mobId = await h.spawnOneMob();
        await withGlobalPlayerManager({
            getById: () => null,
            getAll: () => [],
        }, async () => {
            h.events.emit('npcDied', mobId, rawKiller);
            await new Promise((r) => setTimeout(r, 25));
        });
    }

    assert.equal(bankCalls.length, 0);
    assert.equal(h.inventoryCalls.length, 0);
    assert.equal(h.logger.entries.error.length, 0, 'nenhum erro #undefined deve ser logado');
    assert.ok(h.logger.entries.debug.some((line) => line.includes('no_valid_recipient')));
    assert.equal(h.events.emitted.filter((e) => e.name === 'viccs:zones:proceduralMobKilled').length, 0);
    h.eventsApi.cleanup();
});

test('onNpcDied usa lastDamager registrado via npcDamaged quando killer chega como netId desconhecido', async () => {
    const bankCalls = [];
    const h = createFakeZonesHarness({
        bankingApi: {
            accounts: { personal: async (p) => ({ id: 88, characterId: p.characterId }) },
            transactions: {
                credit: async (acc, amount) => {
                    bankCalls.push({ accId: acc.id, amount });
                    return { id: 1 };
                },
            },
        },
    });

    const mobId = await h.spawnOneMob();
    h.events.emit('npcDamaged', mobId, h.player.id, 45);
    h.events.emit('npcDied', mobId, 8589934599); // netId não mapeado
    await new Promise((r) => setTimeout(r, 40));

    assert.deepEqual(bankCalls, [{ accId: 88, amount: 12 }]);
    assert.equal(h.logger.entries.error.length, 0);
    h.eventsApi.cleanup();
});

test('viccs-core resourceStop encerra mobHealthState sem TypeError (stopPruneTimer fallback + disposer + resolveNpcPos/MaxHp)', async () => {
    const coreMainPath = path.resolve(__dirname, '../resources/viccs-core/server/main.js');
    const origLoad = Module._load;
    const origGlobals = {
        Imports: global.Imports,
        Events: global.Events,
        Exports: global.Exports,
        PlayerManager: global.PlayerManager,
        NpcManager: global.NpcManager,
        World: global.World,
    };

    const events = createEventBus();
    const exportsMap = new Map();
    const calls = {
        stopPruneTimer: 0,
        startPruneTimer: 0,
        attachEvents: 0,
        detachEvents: 0,
        trackerOptions: null,
    };
    const logger = createLoggerSpy();

    global.Imports = {
        get: (name) => {
            if (name === 'hmp-lib') return { logger: { create: () => logger } };
            if (name === 'hmp-mysql') return {};
            if (name === 'hmp-core') return { characters: { active: () => null } };
            return null;
        },
    };
    global.Events = events;
    global.Exports = { register: (k, v) => exportsMap.set(k, v) };
    global.PlayerManager = { getAll: () => [], getById: () => null };
    global.NpcManager = {
        getById: (id) => (Number(id) === 999 ? {
            getPosition: () => ({ x: 10, y: 20, z: 30 }),
            getMaxHealth: () => 250,
        } : null),
    };
    global.World = undefined;

    Module._load = function patchedLoad(request, parent, isMain) {
        if (parent?.filename === coreMainPath) {
            if (request === './service') {
                return {
                    loadLayeredConfig: (_r, def) => def,
                    loadCentralLocations: (def) => def,
                    safeImportWith: () => null,
                    createEraGate: () => ({ getState: () => ({ eraId: '1890', academicYear: 1890 }), setEra: () => ({}), isAvailable: () => true }),
                    createRegistry: () => ({ register: () => {}, unregister: () => {}, setReady: () => {}, count: () => 1, snapshot: () => [] }),
                };
            }
            if (request === './database') {
                return {
                    createDatabase: () => ({
                        init: async () => {},
                        loadOrSeedEra: async (s) => s,
                        saveEra: async () => {},
                        recordAudit: async () => null,
                        listRecentAudit: async () => [],
                    }),
                };
            }
            if (request === './events') {
                return {
                    createEventsBridge: () => ({ register: () => {}, startTick: () => {}, stopTick: () => {}, getTickCount: () => 0 }),
                };
            }
            if (request === './commands') return { registerCommands: () => {} };
            if (request === './ticketBridge') {
                return {
                    createTicketBridge: () => ({
                        isConfigured: () => false,
                        registerWithCore: () => {},
                        clearPlayer: () => {},
                    }),
                };
            }
            if (request === './roleBridge') {
                return {
                    createRoleBridge: () => ({
                        isSupabaseConfigured: () => false,
                        syncPlayerRole: async () => {},
                        clearPlayer: () => {},
                        getPlayerRoleInfo: async () => ({}),
                    }),
                };
            }
            if (request === './ecosystemBridge') {
                return {
                    createEcosystemBridge: () => ({
                        refresh: () => {},
                        getApi: () => null,
                        capabilities: () => ({}),
                        getPlayerContext: () => ({}),
                        getPlayerBookSnapshot: () => ({}),
                        openService: async () => ({}),
                        summary: () => ({}),
                        registerListeners: () => {},
                    }),
                };
            }
            if (request === './noclipBridge') {
                return {
                    createNoclipBridge: () => ({ registerListeners: () => {}, cleanupAll: () => {} }),
                };
            }
            if (request === './xpService') return { createXpService: () => ({}) };
            if (request === './nativeAdoptionBridge') {
                return {
                    createNativeAdoptionBridge: () => ({ registerListeners: () => {}, clearPlayer: () => {}, cleanupAll: () => {}, getStats: () => ({}) }),
                };
            }
            if (request === './balanceManifest') {
                return {
                    createBalanceApi: () => ({
                        resolveOverridesDir: () => '',
                        createOverrideWatcher: () => ({ start: () => {}, stop: () => {} }),
                    }),
                };
            }
            if (request === './restartControl') {
                return { createRestartControl: () => ({ start: () => {}, stop: () => {} }) };
            }
            if (request === './downedService') {
                return {
                    createMysqlDownedRepository: () => ({}),
                    createDownedService: () => ({
                        init: async () => {},
                        registerEvents: () => {},
                        startTimer: () => {},
                        stop: () => {},
                        applyPlayerDefaults: () => {},
                        handleLogin: async () => {},
                    }),
                };
            }
            if (request === './mobHealthState') {
                return {
                    createMobHealthStateTracker: (opts) => {
                        calls.trackerOptions = opts;
                        // Simula tracker sem método .stop() (exatamente como em produção fb07b9b)
                        return {
                            attachEvents: () => {
                                calls.attachEvents += 1;
                                return () => { calls.detachEvents += 1; };
                            },
                            startPruneTimer: () => { calls.startPruneTimer += 1; },
                            stopPruneTimer: () => { calls.stopPruneTimer += 1; },
                        };
                    },
                };
            }
        }
        return origLoad.call(this, request, parent, isMain);
    };

    try {
        delete require.cache[coreMainPath];
        require(coreMainPath);

        assert.equal(typeof calls.trackerOptions?.resolveNpcPos, 'function');
        assert.equal(typeof calls.trackerOptions?.resolveNpcMaxHp, 'function');
        assert.deepEqual(calls.trackerOptions.resolveNpcPos(999), { x: 10, y: 20, z: 30 });
        assert.equal(calls.trackerOptions.resolveNpcMaxHp(999), 250);
        assert.equal(calls.trackerOptions.resolveNpcPos(123), null);
        assert.equal(calls.trackerOptions.resolveNpcMaxHp(123), null);

        // Simula falha interna de NpcManager.getById sem vazar exceção
        global.NpcManager = { getById: () => { throw new Error('boom'); } };
        assert.equal(calls.trackerOptions.resolveNpcPos(999), null);
        assert.equal(calls.trackerOptions.resolveNpcMaxHp(999), null);

        // Executa resourceStart e aguarda promises assíncronas
        events.emit('resourceStart', 'viccs-core');
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(calls.attachEvents, 1);
        assert.equal(calls.startPruneTimer, 1);

        // Executa resourceStop — não pode lançar TypeError
        assert.doesNotThrow(() => events.emit('resourceStop', 'viccs-core'));
        assert.equal(calls.detachEvents, 1, 'disposer de attachEvents deve ser chamado no resourceStop');
        assert.equal(calls.stopPruneTimer, 1, 'fallback stopPruneTimer deve ser chamado quando stop não existe');
    } finally {
        Module._load = origLoad;
        delete require.cache[coreMainPath];
        for (const [key, val] of Object.entries(origGlobals)) {
            if (val === undefined) delete global[key];
            else global[key] = val;
        }
    }
});
