'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const { createTicketBridge } = require('../resources/viccs-core/server/ticketBridge');
const {
    createDownedService,
    createMemoryDownedRepository,
    DEFAULT_PVP_CONFIG,
} = require('../resources/viccs-core/server/downedService');
const { createModifiersController } = require('../resources/viccs-zones/server/modifiers');
const { createHandlers } = require('../resources/viccs-characters/server/handlers');

function makeEventBus() {
    const map = new Map();
    return {
        on(name, fn) {
            if (!map.has(name)) map.set(name, []);
            map.get(name).push(fn);
        },
        off(name, fn) {
            const list = map.get(name);
            if (!list) return;
            const idx = list.indexOf(fn);
            if (idx >= 0) list.splice(idx, 1);
        },
        emit(name, ...args) {
            const list = (map.get(name) || []).slice();
            for (const fn of list) fn(...args);
        },
        listenerCount(name) {
            return (map.get(name) || []).length;
        },
    };
}

function makePlayer({ id = 1, characterId = 101, nickname = 'BruxoTeste' } = {}) {
    const emits = [];
    let recovery = null;
    let health = 1;
    let dead = false;
    let teleports = 0;
    let endKneels = 0;
    let revives = 0;
    return {
        id,
        characterId,
        nickname,
        connected: true,
        position: { x: 100, y: 200, z: 300 },
        getPosition() { return { ...this.position }; },
        emit(ev, payload) { emits.push({ ev, payload: typeof payload === 'string' ? JSON.parse(payload) : payload }); },
        setAutoRespawn() {},
        setHealthRecovery(v) { recovery = v; },
        setHealth(v) { health = v; },
        endKneel() { endKneels += 1; },
        revive() { revives += 1; dead = false; return true; },
        isDead() { return dead; },
        teleport() { teleports += 1; return Promise.resolve(true); },
        restoreVitals() { health = 100; },
        _state: () => ({ emits, recovery, health, dead, teleports, endKneels, revives }),
    };
}

function makeDummyLogger() {
    const logs = { info: [], warn: [], error: [], debug: [] };
    return {
        logs,
        info: (m) => logs.info.push(String(m)),
        warn: (m) => logs.warn.push(String(m)),
        error: (m) => logs.error.push(String(m)),
        debug: (m) => logs.debug.push(String(m)),
    };
}

// ═══════════════════════════════════════════════════════════════
// ITEM 3A: viccs-characters/server/main.js override & env vars
// ═══════════════════════════════════════════════════════════════
test('Item 3A: viccs-characters/server/main.js mescla data/viccs-characters.json e env vars sem vazar segredos', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-chars-cfg-'));
    const dataDir = path.join(tmpDir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const fakeSecret = 'super-secret-service-role-key-xyz987';
    const fakeUrl = 'https://override.supabase.co';
    fs.writeFileSync(path.join(dataDir, 'viccs-characters.json'), JSON.stringify({
        featureToggles: {
            supabaseSync: true,
            requireCreationCode: true,
            requireWhitelistVerification: true,
            allowAssertedDiscordInDev: false,
        },
        supabase: {
            url: fakeUrl,
            serviceRoleKey: fakeSecret,
            timeoutMs: 9000,
        },
        whitelist: {
            mode: 'strict',
        },
    }));

    const origCwd = process.cwd();
    const origEnvUrl = process.env.VICCS_SUPABASE_URL;
    const origEnvKey = process.env.VICCS_SUPABASE_SERVICE_KEY;
    const mainPath = path.resolve(__dirname, '../resources/viccs-characters/server/main.js');
    const mainSource = fs.readFileSync(mainPath, 'utf8');
    const logger = makeDummyLogger();
    const captured = { supabaseCfg: null, exports: {} };

    try {
        process.chdir(tmpDir);
        delete process.env.VICCS_SUPABASE_URL;
        delete process.env.VICCS_SUPABASE_SERVICE_KEY;

        const baseDir = path.dirname(mainPath);
        const stubRequire = (id) => {
            if (id === 'fs' || id === 'path') return require(id);
            if (id === '../config/default.json') {
                return {
                    featureToggles: {
                        enabled: true,
                        supabaseSync: false,
                        requireCreationCode: true,
                        requireWhitelistVerification: false,
                        allowAssertedDiscordInDev: true,
                    },
                    supabase: { url: '', serviceRoleKey: '', timeoutMs: 6000 },
                    wandHandles: [],
                };
            }
            if (id === '../config/balance.manifest.json') return { overrideFile: 'viccs-characters.json' };
            if (id === './service') {
                return { resolveWandHandle: () => ({}), normalizeIngameWandModel: (m) => m, resolveHeightPreset: (p) => p };
            }
            if (id === './wardrobeService') {
                return { loadWardrobeConfig: () => ({}), filterWardrobeCatalog: () => ({ initialStats: {}, defaults: {}, categories: [] }), sanitizeCreatorWardrobeSelection: (x) => x };
            }
            if (id === './database') return { createDatabase: () => ({ init: async () => {} }) };
            if (id === './supabaseBridge') {
                return {
                    createSupabaseBridge: ({ config }) => {
                        captured.supabaseCfg = config;
                        return { isConfigured: () => Boolean(config.featureToggles?.supabaseSync && config.supabase?.url && config.supabase?.serviceRoleKey) };
                    },
                };
            }
            if (id === './handlers') {
                return {
                    createHandlers: () => ({
                        isCreationCodeRequired: () => true,
                        checkCanCreate: () => ({ ok: true }),
                        prepareCreationForPlayer: () => ({ ok: false }),
                        registerEvents: () => {},
                    }),
                };
            }
            if (id === './commands') return { registerCommands: () => {} };
            return require(path.resolve(baseDir, id));
        };

        const makeSandbox = () => ({
            require: stubRequire,
            __dirname: baseDir,
            process,
            console,
            Date,
            Buffer,
            Set,
            Map,
            Object,
            Array,
            Boolean,
            String,
            Number,
            Error,
            Imports: {
                get(name) {
                    if (name === 'hmp-lib') return { logger: { create: () => logger } };
                    if (name === 'viccs-core') {
                        return {
                            // Simula curto-circuito do balance.manifest.json (ignora data/viccs-characters.json)
                            config: { load: (_res, def) => JSON.parse(JSON.stringify(def)) },
                            balance: { loadWithManifest: () => ({ effective: {} }) },
                            registry: { register: () => {}, setReady: () => {} },
                        };
                    }
                    return {};
                },
            },
            Exports: { register: (k, v) => { captured.exports[k] = v; } },
            Events: makeEventBus(),
        });
        vm.runInNewContext(mainSource, makeSandbox(), { filename: mainPath });

        assert.equal(captured.supabaseCfg.featureToggles.supabaseSync, true);
        assert.equal(captured.supabaseCfg.featureToggles.requireWhitelistVerification, true);
        assert.equal(captured.supabaseCfg.featureToggles.requireCreationCode, true);
        assert.equal(captured.supabaseCfg.featureToggles.allowAssertedDiscordInDev, false);
        assert.equal(captured.supabaseCfg.supabase.url, fakeUrl);
        assert.equal(captured.supabaseCfg.supabase.serviceRoleKey, fakeSecret);
        assert.equal(captured.supabaseCfg.whitelist.mode, 'strict');
        assert.equal(captured.exports.sync.isConfigured(), true);
        assert.equal(typeof captured.exports.sync.checkCanCreate, 'function');

        const allLogs = [...logger.logs.info, ...logger.logs.warn, ...logger.logs.error].join('\n');
        assert.ok(!allLogs.includes(fakeSecret), 'Não pode vazar serviceRoleKey nos logs');
        assert.ok(!allLogs.includes(fakeUrl), 'Não pode vazar URL do Supabase nos logs');

        // Testa precedência das env vars
        process.env.VICCS_SUPABASE_URL = 'https://env.supabase.co';
        process.env.VICCS_SUPABASE_SERVICE_KEY = 'env-secret-key-123';
        vm.runInNewContext(mainSource, makeSandbox(), { filename: mainPath });
        assert.equal(captured.supabaseCfg.supabase.url, 'https://env.supabase.co');
        assert.equal(captured.supabaseCfg.supabase.serviceRoleKey, 'env-secret-key-123');
        const allLogs2 = [...logger.logs.info, ...logger.logs.warn, ...logger.logs.error].join('\n');
        assert.ok(!allLogs2.includes('env-secret-key-123'), 'Não pode vazar env secret nos logs');
    } finally {
        process.chdir(origCwd);
        if (origEnvUrl === undefined) delete process.env.VICCS_SUPABASE_URL;
        else process.env.VICCS_SUPABASE_URL = origEnvUrl;
        if (origEnvKey === undefined) delete process.env.VICCS_SUPABASE_SERVICE_KEY;
        else process.env.VICCS_SUPABASE_SERVICE_KEY = origEnvKey;
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

// ═══════════════════════════════════════════════════════════════
// ITEM 3B: viccs-characters/server/handlers.js fail-closed
// ═══════════════════════════════════════════════════════════════
test('Item 3B: handlers fail-closed quando Supabase/ticketBridge indisponível e exige criação', () => {
    const logger = makeDummyLogger();
    const handlers = createHandlers({
        hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
        core: { sessions: { get: () => null }, characters: { active: () => null } },
        houses: null,
        viccsCore: { auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null } },
        viccsUi: {},
        database: {},
        supabaseBridge: { isConfigured: () => false },
        config: {
            featureToggles: {
                requireCreationCode: true,
                requireWhitelistVerification: true,
                requireApprovedApplication: true,
            },
            defaults: {},
            wandHandles: [],
        },
        wardrobeCatalog: null,
        events: makeEventBus(),
        logger,
    });

    assert.equal(handlers.isCreationCodeRequired(), true);
    const player = makePlayer({ id: 7 });
    const can = handlers.checkCanCreate(player);
    assert.equal(can.ok, false);
    const prep = handlers.prepareCreationForPlayer(player);
    assert.equal(prep.ok, false);
    assert.ok(prep.reason.length > 0);
});

// ═══════════════════════════════════════════════════════════════
// ITEM 3C: hmp-characters fail-closed + creator.js default
// ═══════════════════════════════════════════════════════════════
test('Item 3C: hmp-characters/dist/server.js é fail-closed e creator.js inicia com requireCode=true', async () => {
    const creatorSrc = fs.readFileSync(path.resolve(__dirname, '../resources/hmp-characters/dist/creator.js'), 'utf8');
    assert.match(creatorSrc, /policy:\s*\{\s*requireCode:\s*true,\s*synced:\s*false\s*\}/);

    const serverSrc = fs.readFileSync(path.resolve(__dirname, '../resources/hmp-characters/dist/server.js'), 'utf8');
    let importedMode = 'throw';
    const fakeImports = {
        get(name) {
            if (name === 'viccs-characters') {
                if (importedMode === 'throw') throw new Error('resource not found');
                if (importedMode === 'missing-api') return {};
                if (importedMode === 'reject') {
                    return {
                        sync: {
                            checkCanCreate: () => ({ ok: false, reason: 'Verificação offline' }),
                            prepareCreate: () => ({ ok: false, reason: 'Sem código validado' }),
                        },
                    };
                }
                if (importedMode === 'throw-gate') {
                    return {
                        sync: {
                            checkCanCreate: () => ({ ok: true }),
                            prepareCreate: () => { throw new Error('database not loaded'); },
                        },
                    };
                }
                return {
                    sync: {
                        checkCanCreate: () => ({ ok: true }),
                        prepareCreate: () => ({ ok: true, claim: { code: 'ACCIO-12345678' } }),
                    },
                };
            }
            return {};
        },
    };

    const flowExports = {};
    const sandbox = {
        require,
        Imports: fakeImports,
        Events: makeEventBus(),
        console,
        Buffer,
        Date,
        setTimeout,
        clearTimeout,
        module: { exports: flowExports },
        exports: flowExports,
        process,
    };
    // Carrega apenas o módulo interno require_characters do bundle
    const cutIdx = serverSrc.indexOf('// server/starting-gear.ts');
    assert.ok(cutIdx > 0, 'Deve encontrar fronteira de require_characters em hmp-characters/dist/server.js');
    const fnSrc = `${serverSrc.slice(0, cutIdx)}\nmodule.exports = require_characters();`;
    vm.runInNewContext(fnSrc, sandbox, { filename: 'hmp-characters/dist/server.js' });

    const player = makePlayer({ id: 9, characterId: 0 });
    const flow = sandbox.module.exports.createCharacterFlow({
        core: {
            sessions: { get: () => ({ account: { id: 1 } }) },
            characters: { list: async () => [], limit: () => 2, active: () => null },
            metadata: {},
        },
        events: makeEventBus(),
        logger: makeDummyLogger(),
        config: {},
    });

    // beginCreate: bloqueia se viccs-characters der throw ou checkCanCreate negar
    importedMode = 'throw';
    await assert.rejects(() => flow.beginCreate(player), /viccs-characters|indispon/i);

    importedMode = 'reject';
    await assert.rejects(() => flow.beginCreate(player), /Verifica/);

    // Permite abrir o criador quando checkCanCreate ok
    importedMode = 'allow';
    assert.equal(await flow.beginCreate(player), true);

    // confirmCreate: fail-closed em TODOS os cenários de erro
    importedMode = 'throw';
    await assert.rejects(() => flow.confirmCreate(player, { first: 'A', last: 'B' }), /indispon/i);

    importedMode = 'missing-api';
    await assert.rejects(() => flow.confirmCreate(player, { first: 'A', last: 'B' }), /pronto|bloqueada/i);

    importedMode = 'throw-gate';
    await assert.rejects(() => flow.confirmCreate(player, { first: 'A', last: 'B' }), /database not loaded/i);

    importedMode = 'reject';
    await assert.rejects(() => flow.confirmCreate(player, { first: 'A', last: 'B' }), /Sem c/);

    importedMode = 'allow';
    assert.equal(await flow.confirmCreate(player, { first: 'Harry', last: 'Potter' }), true);
});

// ═══════════════════════════════════════════════════════════════
// ITEM 3D: ticketBridge bloqueia ficha não approved
// ═══════════════════════════════════════════════════════════════
test('Item 3D: ticketBridge bloqueia redeemJoinTicket e previewLinkCode quando ficha não está approved', async () => {
    const futureIso = new Date(Date.now() + 600_000).toISOString();
    let appRow = { id: 'app-1', status: 'pending', deleted_at: null };
    let patchedTicket = false;
    const origFetch = global.fetch;

    global.fetch = async (url, opts = {}) => {
        const u = String(url);
        if (opts.method === 'PATCH' && u.includes('server_join_tickets')) {
            patchedTicket = true;
            return { ok: true, json: async () => [{ id: 'tkt-1', discord_id: '123', application_id: 'app-1' }] };
        }
        if (u.includes('server_join_tickets')) {
            return { ok: true, json: async () => [{ id: 'tkt-1', discord_id: '123', application_id: 'app-1', used_at: null, expires_at: futureIso }] };
        }
        if (u.includes('server_link_codes')) {
            return { ok: true, json: async () => [{ code: 'ACCIO-ABCD1234', discord_id: '123', application_id: 'app-1', used_at: null, expires_at: futureIso }] };
        }
        if (u.includes('character_applications')) {
            return { ok: true, json: async () => (appRow ? [appRow] : []) };
        }
        return { ok: false, json: async () => null };
    };

    try {
        const bridge = createTicketBridge({
            core: {
                sessions: { get: () => ({ account: { id: 1 } }) },
                tickets: { register() {} },
                identity: { register() {} },
            },
            config: {
                identity: {
                    supabaseTicketValidation: true,
                    supabaseUrl: 'https://test.supabase.co',
                    supabaseServiceKey: 'test-key',
                },
            },
            logger: makeDummyLogger(),
        });

        const player = makePlayer({ id: 3 });

        // Pending -> bloqueia ticket e código (sem consumir ticket!)
        appRow = { id: 'app-1', status: 'pending', deleted_at: null };
        const ticketPending = await bridge.previewLinkCode(player, 'ACCIO-ABCD1234');
        assert.equal(ticketPending.ok, false);
        assert.match(ticketPending.reason, /aprovad/i);

        let redeemResult = null;
        bridge.registerWithCore = undefined;
        // Usa o caminho interno de redeem via core.tickets.register
        let capturedRedeemer = null;
        const bridge2 = createTicketBridge({
            core: {
                sessions: { get: () => ({ account: { id: 1 } }) },
                tickets: { register(r) { capturedRedeemer = r; } },
                identity: { register() {} },
            },
            config: {
                identity: {
                    supabaseTicketValidation: true,
                    supabaseUrl: 'https://test.supabase.co',
                    supabaseServiceKey: 'test-key',
                },
            },
            logger: makeDummyLogger(),
        });
        bridge2.registerWithCore();

        redeemResult = await capturedRedeemer.redeem({ ticket: 'raw-ticket-1' });
        assert.equal(redeemResult, null);
        assert.equal(patchedTicket, false, 'Não deve marcar ticket como usado quando ficha está pending');

        // Rejected -> bloqueia
        appRow = { id: 'app-1', status: 'rejected', deleted_at: null };
        assert.equal((await bridge2.previewLinkCode(player, 'ACCIO-ABCD1234')).ok, false);
        assert.equal(await capturedRedeemer.redeem({ ticket: 'raw-ticket-1' }), null);

        // Deleted -> bloqueia
        appRow = { id: 'app-1', status: 'approved', deleted_at: futureIso };
        assert.equal((await bridge2.previewLinkCode(player, 'ACCIO-ABCD1234')).ok, false);
        assert.equal(await capturedRedeemer.redeem({ ticket: 'raw-ticket-1' }), null);

        // Missing -> bloqueia (fail-closed)
        appRow = null;
        assert.equal((await bridge2.previewLinkCode(player, 'ACCIO-ABCD1234')).ok, false);
        assert.equal(await capturedRedeemer.redeem({ ticket: 'raw-ticket-1' }), null);

        // Approved -> libera
        appRow = { id: 'app-1', status: 'approved', deleted_at: null };
        const okPreview = await bridge2.previewLinkCode(player, 'ACCIO-ABCD1234');
        assert.equal(okPreview.ok, true);
        assert.equal(okPreview.applicationId, 'app-1');

        const okRedeem = await capturedRedeemer.redeem({ ticket: 'raw-ticket-1' });
        assert.deepEqual(okRedeem, { discordId: '123', applicationId: 'app-1' });
        assert.equal(patchedTicket, true);
    } finally {
        global.fetch = origFetch;
    }
});

// ═══════════════════════════════════════════════════════════════
// ITEM 4: downedService limpa estado em revive / heal / playerDownedEnd
// ═══════════════════════════════════════════════════════════════
test('Item 4: downedService limpa estado em viccs:admin:playerRevived, viccs:admin:playerHealed e playerDownedEnd', async () => {
    const events = makeEventBus();
    let clock = 1_000_000;
    let purgeCalls = 0;
    let tpCalls = 0;
    const playersById = new Map();
    const repo = createMemoryDownedRepository();

    const service = createDownedService({
        pvpGlobal: { configure() {} },
        repository: repo,
        events,
        now: () => clock,
        downedDurationMs: 90_000,
        getCharacterId: (p) => p?.characterId || 0,
        resolvePlayer: (id) => playersById.get(Number(id)) || null,
        getPlayerByCharId: (cid) => [...playersById.values()].find((p) => p.characterId === cid) || null,
        inventoryService: { purgeUnsafeItems: async () => { purgeCalls += 1; return { ok: true }; } },
        teleportToLocation: async () => { tpCalls += 1; },
        logger: makeDummyLogger(),
    });
    service.registerEvents();

    const p1 = makePlayer({ id: 11, characterId: 501 });
    playersById.set(11, p1);

    // Caso 1: viccs:admin:playerRevived
    await service.enterDowned(p1, { reason: 'pvp_defeat' });
    assert.equal(service.isDowned(p1), true);
    events.emit('viccs:admin:playerRevived', { playerId: 11, characterId: 501, source: 'viccs-admin' });
    await new Promise((r) => setImmediate(r));
    assert.equal(service.isDowned(p1), false);
    assert.equal(await repo.get(501), null);
    assert.equal(p1._state().recovery, true);
    assert.equal(p1._state().emits.at(-1).ev, 'viccs:ui:downed:state');
    assert.equal(p1._state().emits.at(-1).payload.visible, false);

    // Passa 120s e roda tick: NÃO deve teleportar nem purgar!
    clock += 120_000;
    const ticks1 = await service.tick();
    assert.equal(ticks1.length, 0);
    assert.equal(purgeCalls, 0);
    assert.equal(tpCalls, 0);

    // Caso 2: playerDownedEnd
    await service.enterDowned(p1, { reason: 'pvp_defeat' });
    assert.equal(service.isDowned(p1), true);
    events.emit('playerDownedEnd', p1);
    await new Promise((r) => setImmediate(r));
    assert.equal(service.isDowned(p1), false);
    assert.equal(await repo.get(501), null);

    // Passa 120s: sem Ala Hospitalar
    clock += 120_000;
    await service.tick();
    assert.equal(purgeCalls, 0);
    assert.equal(tpCalls, 0);

    // Caso 3: viccs:admin:playerHealed (apenas playerId)
    await service.enterDowned(p1, { reason: 'pvp_defeat' });
    events.emit('viccs:admin:playerHealed', { playerId: 11, source: 'viccs-admin' });
    await new Promise((r) => setImmediate(r));
    assert.equal(service.isDowned(p1), false);
    assert.equal(await repo.get(501), null);

    // Caso 4: reviveByHelper por playerId numérico e por options.characterId
    await service.enterDowned(p1, { reason: 'pvp_defeat' });
    const revRes1 = await service.reviveByHelper(11, null, 'admin');
    assert.equal(revRes1.ok, true);
    assert.equal(service.isDowned(p1), false);

    await service.enterDowned(p1, { reason: 'pvp_defeat' });
    const revRes2 = await service.reviveByHelper(null, null, 'admin', { characterId: 501 });
    assert.equal(revRes2.ok, true);
    assert.equal(service.isDowned(p1), false);

    service.stop();
});

test('Item 4B: viccs-admin e hmp-admin acionam limpeza no downedService / emitem viccs:admin:playerRevived', () => {
    const viccsAdminSrc = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-admin/server/main.js'), 'utf8');
    assert.match(viccsAdminSrc, /function applyReviveAndNeeds[\s\S]*ViccsCore\?\.downed\?\.clearDowned/);
    assert.match(viccsAdminSrc, /function applyHealAndNeeds[\s\S]*ViccsCore\?\.downed\?\.clearDowned/);

    const hmpAdminSrc = fs.readFileSync(path.resolve(__dirname, '../resources/hmp-admin/dist/server.js'), 'utf8');
    assert.match(hmpAdminSrc, /Events\.emit\("viccs:admin:playerRevived",\s*\{\s*playerId:\s*player\.id,\s*player,\s*source:\s*"hmp-admin"\s*\}\)/);
    assert.match(hmpAdminSrc, /Imports\.get\("viccs-core"\)/);
});

// ═══════════════════════════════════════════════════════════════
// ITEM 6: PvP ON padrão com aim='skillshot' e curses='crosshair'
// ═══════════════════════════════════════════════════════════════
test('Item 6: downedService e viccs-zones configuram aim=skillshot e curses=crosshair', () => {
    assert.equal(DEFAULT_PVP_CONFIG.who, 'everyone');
    assert.equal(DEFAULT_PVP_CONFIG.defeat, 'kneel');
    assert.equal(DEFAULT_PVP_CONFIG.aim, 'skillshot');
    assert.equal(DEFAULT_PVP_CONFIG.curses, 'crosshair');

    const downedCalls = [];
    const ds = createDownedService({
        pvpGlobal: { configure: (cfg) => downedCalls.push(cfg) },
        repository: createMemoryDownedRepository(),
        logger: makeDummyLogger(),
    });
    const dsCfg = ds.configurePvp();
    assert.equal(dsCfg.configured, true);
    assert.equal(downedCalls.length, 1);
    assert.equal(downedCalls[0].who, 'everyone');
    assert.equal(downedCalls[0].defeat, 'kneel');
    assert.equal(downedCalls[0].aim, 'skillshot');
    assert.equal(downedCalls[0].curses, 'crosshair');

    let currentRules = { who: 'everyone', defeat: 'kneel', kneelHp: 1, kneelSeconds: 0, aim: 'lock', curses: 'auto' };
    const zoneCalls = [];
    const mod = createModifiersController({
        resourceName: 'viccs-zones',
        config: { pvp: { defaultDecision: 'allow', lethalMode: false, openWorldAllowed: true } },
        zoneManager: { buildEffectivePlayerRules: () => ({ pvpAllowed: true, blockedSpellCategories: [] }) },
        events: makeEventBus(),
        getOptApi: () => null,
        resolveOnlinePlayer: () => null,
        pvpGlobal: {
            getRules: () => currentRules,
            configure: (cfg) => {
                zoneCalls.push(cfg);
                currentRules = { ...currentRules, ...cfg };
            },
        },
        logger: makeDummyLogger(),
    });

    const changed = mod.applyPvpMode();
    assert.equal(changed, true);
    assert.equal(zoneCalls.length, 1);
    assert.equal(zoneCalls[0].who, 'everyone');
    assert.equal(zoneCalls[0].defeat, 'kneel');
    assert.equal(zoneCalls[0].aim, 'skillshot');
    assert.equal(zoneCalls[0].curses, 'crosshair');

    // Segunda chamada não deve reconfigurar quando já bate
    assert.equal(mod.applyPvpMode(), false);
    assert.equal(zoneCalls.length, 1);
});
