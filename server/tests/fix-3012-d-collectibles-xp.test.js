'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const PROGRESSION_SERVER_PATH = path.join(REPO_ROOT, 'server', 'resources', 'hmp-progression', 'dist', 'server.js');
const COLLECTIBLES_ROOT = path.join(REPO_ROOT, 'server', 'resources', 'viccs-collectibles');
const COLLECTIBLES_MAIN_PATH = path.join(COLLECTIBLES_ROOT, 'server', 'main.js');

const defaultConfig = require(path.join(COLLECTIBLES_ROOT, 'config', 'default.json'));
const { createDatabase } = require(path.join(COLLECTIBLES_ROOT, 'server', 'database.js'));
const { buildCatalog } = require(path.join(COLLECTIBLES_ROOT, 'server', 'catalog.js'));
const { computeCompletionSnapshot, createCollectiblesService } = require(path.join(COLLECTIBLES_ROOT, 'server', 'service.js'));

function makeSnapshot({ investigated = [], collections = [], challenges = [] } = {}) {
    return {
        version: 1,
        collections,
        challenges,
        locks: [],
        pages: {
            investigated,
            beacons: [],
            keys: [],
        },
    };
}

function createFakeMariaDb() {
    const progress = new Map();
    const challengeClaims = new Map();
    const chestClaims = new Map();

    const mysql = {
        migrate: async (resource, list) => ({
            resource,
            applied: list.map((m) => m.version),
            skipped: [],
            currentVersion: 1,
        }),
        single: async (sql, params = []) => {
            if (sql.includes('FROM viccs_collectible_progress')) {
                const row = progress.get(`${params[0]}|${params[1]}|${params[2]}`);
                return row ? { ...row } : null;
            }
            if (sql.includes('FROM viccs_chest_claims')) {
                const row = chestClaims.get(`${params[0]}|${params[1]}`);
                return row ? { ...row } : null;
            }
            return null;
        },
        query: async (sql, params = []) => {
            if (sql.includes('FROM viccs_collectible_progress')) {
                const charId = Number(params[0]);
                return Array.from(progress.values()).filter((r) => r.character_id === charId).map((r) => ({ ...r }));
            }
            if (sql.includes('FROM viccs_challenge_claims')) {
                const charId = Number(params[0]);
                return Array.from(challengeClaims.values()).filter((r) => r.character_id === charId).map((r) => ({ ...r }));
            }
            if (sql.includes('FROM viccs_chest_claims')) {
                const charId = Number(params[0]);
                return Array.from(chestClaims.values()).filter((r) => r.character_id === charId).map((r) => ({ ...r }));
            }
            return [];
        },
        update: async (sql, params = []) => {
            if (sql.includes('INSERT INTO viccs_collectible_progress')) {
                const [charId, cat, entryKey, inc, source, metaJson] = params;
                const k = `${charId}|${cat}|${entryKey}`;
                const existing = progress.get(k);
                if (existing) {
                    existing.count += Number(inc);
                    return 2;
                }
                progress.set(k, {
                    character_id: Number(charId),
                    category: String(cat),
                    entry_key: String(entryKey),
                    count: Number(inc),
                    first_source: String(source),
                    metadata_json: metaJson,
                });
                return 1;
            }
            if (sql.includes('INSERT IGNORE INTO viccs_challenge_claims')) {
                const [charId, challengeId, xpAwarded, xpReference] = params;
                const k = `${charId}|${challengeId}`;
                if (challengeClaims.has(k)) return 0;
                challengeClaims.set(k, {
                    character_id: Number(charId),
                    challenge_id: String(challengeId),
                    xp_awarded: Number(xpAwarded),
                    xp_reference: String(xpReference),
                });
                return 1;
            }
            if (sql.includes('INSERT IGNORE INTO viccs_chest_claims')) {
                const [charId, chestKey, sourceKind, xpAwarded, xpReference] = params;
                const k = `${charId}|${chestKey}`;
                if (chestClaims.has(k)) return 0;
                chestClaims.set(k, {
                    character_id: Number(charId),
                    chest_key: String(chestKey),
                    source_kind: String(sourceKind),
                    xp_awarded: Number(xpAwarded),
                    xp_reference: String(xpReference),
                });
                return 1;
            }
            return 0;
        },
    };

    return { mysql, progress, challengeClaims, chestClaims };
}

function createFakeXpApi() {
    const grants = [];
    const refs = new Set();
    return {
        grants,
        api: {
            grant: async (opts) => {
                if (refs.has(opts.reference)) {
                    return { ok: true, duplicate: true, granted: false, amount: 0 };
                }
                refs.add(opts.reference);
                grants.push(opts);
                return { ok: true, duplicate: false, granted: true, amount: opts.amount };
            },
        },
    };
}

function createEventBus() {
    const listeners = new Map();
    const clientListeners = new Map();
    return {
        listeners,
        clientListeners,
        on(name, fn) {
            if (!listeners.has(name)) listeners.set(name, []);
            listeners.get(name).push(fn);
        },
        onClient(name, fn) {
            if (!clientListeners.has(name)) clientListeners.set(name, []);
            clientListeners.get(name).push(fn);
        },
        emit(name, payload) {
            const list = listeners.get(name) || [];
            for (const fn of list) fn(payload);
        },
        triggerClient(name, player, payload) {
            const list = clientListeners.get(name) || [];
            for (const fn of list) fn(player, payload);
        },
    };
}

function loadProgressionHarness(bus, initialSnapshots = new Map()) {
    const storedSnapshots = new Map(initialSnapshots);
    const activeChars = new Map();
    const progressionEvents = [];
    const origEmit = bus.emit.bind(bus);

    const busProxy = {
        on: (n, fn) => bus.on(n, fn),
        onClient: (n, fn) => bus.onClient(n, fn),
        emit: (n, p) => {
            progressionEvents.push({ name: n, payload: p });
            origEmit(n, p);
        },
    };

    const fakeMysql = {
        migrate: async () => ({ applied: [], skipped: [] }),
        transaction: async (fn) => fn(fakeMysql),
        query: async (sql, params = []) => {
            if (sql.includes('hmp_progression_field_guide') && sql.includes('SELECT')) {
                const json = storedSnapshots.get(Number(params[0]));
                return json ? [{ snapshot_json: json }] : [];
            }
            if (sql.includes('hmp_progression_floo_flames')) return [];
            if (sql.includes('hmp_progression_rewards')) return [];
            if (sql.includes('hmp_progression_talents')) return [];
            return [];
        },
        single: async (sql, params = []) => {
            if (sql.includes('hmp_progression_field_guide')) {
                const json = storedSnapshots.get(Number(params[0]));
                return json ? { snapshot_json: json } : null;
            }
            if (sql.includes('hmp_progression_profiles')) {
                return {
                    character_id: Number(params[0]),
                    revision: 0,
                    applied_revision: 0,
                    experience_points: 0,
                    talent_points: 0,
                };
            }
            return null;
        },
        update: async (sql, params = []) => {
            if (sql.includes('hmp_progression_field_guide')) {
                storedSnapshots.set(Number(params[0]), String(params[1]));
                return 1;
            }
            return 0;
        },
    };

    const importsMap = new Map([
        ['hmp-lib', {
            logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) },
            config: {
                load: (_path, { defaults }) => ({ ...defaults, enableCommands: false }),
                env: { boolean: (v, d) => (v === undefined ? d : Boolean(v)) },
            },
            player: { find: () => null },
        }],
        ['hmp-mysql', fakeMysql],
        ['hmp-core', {
            characters: { active: (p) => activeChars.get(Number(p.id)) || null },
            sessions: { all: () => [] },
            groups: { has: async () => false },
        }],
    ]);

    const sandbox = {
        require: (id) => require(id),
        console,
        process,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        Imports: { get: (n) => importsMap.get(n) },
        Exports: { register: () => {} },
        Events: busProxy,
    };

    vm.runInNewContext(fs.readFileSync(PROGRESSION_SERVER_PATH, 'utf8'), sandbox, {
        filename: PROGRESSION_SERVER_PATH,
    });

    async function loginAndWatch(player, characterId) {
        const received = [];
        const p = {
            ...player,
            emit: (ev, data) => {
                received.push({ ev, data: typeof data === 'string' ? JSON.parse(data) : data });
            },
        };
        activeChars.set(Number(p.id), { id: characterId });
        bus.emit('hmp:character:loaded', { session: { player: p } });
        await new Promise((r) => setTimeout(r, 25));
        const loadMsg = received.find((m) => m.ev === 'hmp-progression:field-guide');
        assert.ok(loadMsg, 'Expected hmp-progression:field-guide restore message');
        const token = loadMsg.data.token;
        bus.triggerClient('hmp-progression:field-guide-result', p, JSON.stringify({
            characterId,
            token,
            ok: true,
        }));
        return { player: p, token };
    }

    function sendSave(player, characterId, token, snapshot) {
        bus.triggerClient('hmp-progression:field-guide-save', player, JSON.stringify({
            characterId,
            token,
            snapshot,
        }));
    }

    return {
        storedSnapshots,
        progressionEvents,
        loginAndWatch,
        sendSave,
        start: async () => {
            await new Promise((r) => setTimeout(r, 15));
            bus.emit('resourceStart', 'hmp-progression');
            await new Promise((r) => setTimeout(r, 25));
        },
        disconnect: (player) => {
            bus.emit('playerDisconnect', player);
            activeChars.delete(Number(player.id));
        },
    };
}

function loadCollectiblesMainHarness(bus, fakeDb, xp, notifications) {
    const exportsMap = new Map();
    const importsMap = new Map([
        ['hmp-lib', {
            logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) },
            rateLimit: { create: () => ({ allow: () => true }) },
        }],
        ['hmp-mysql', fakeDb.mysql],
        ['hmp-core', {
            characters: { active: (p) => (p?.characterId ? { id: p.characterId } : null) },
        }],
        ['viccs-core', {
            config: { load: (_name, defaults) => defaults },
            registry: { register: () => {}, setReady: () => {} },
            ecosystem: {
                getApi: (name) => {
                    if (name === 'viccs-ui') {
                        return {
                            notify: (player, payload) => {
                                notifications.push({ playerId: player?.id, ...payload });
                                return true;
                            },
                        };
                    }
                    return null;
                },
            },
            safeImport: () => null,
            xp: xp.api,
        }],
    ]);

    const sandbox = {
        require: (id) => require(id.startsWith('.') ? path.resolve(path.dirname(COLLECTIBLES_MAIN_PATH), id) : id),
        console,
        process,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        Imports: { get: (n) => importsMap.get(n) },
        Exports: { register: (n, v) => exportsMap.set(n, v) },
        Events: bus,
        PlayerManager: { getById: () => null, getAll: () => [] },
    };

    vm.runInNewContext(fs.readFileSync(COLLECTIBLES_MAIN_PATH, 'utf8'), sandbox, {
        filename: COLLECTIBLES_MAIN_PATH,
    });

    return { exportsMap };
}

test('default.json define xp.fieldGuidePage=45 e xp.fieldGuideCollection=50 preservando chaves existentes', () => {
    assert.equal(defaultConfig.xp.fieldGuidePage, 45);
    assert.equal(defaultConfig.xp.fieldGuideCollection, 50);
    assert.equal(defaultConfig.xp.chestOpened, 100);
    assert.equal(defaultConfig.xp.challengeCompleteBonus, 150);
    assert.equal(defaultConfig.xp.itemCollected, 10);
    assert.equal(defaultConfig.xp.mobDefeated, 25);
    assert.equal(defaultConfig.xp.beastCaptured, 30);
});

test('Integração real hmp-progression -> viccs-collectibles: baseline 0 XP, nova página/coleção 1x, relog/replay 0 duplicata e bloqueio cliente', async () => {
    const bus = createEventBus();
    const fakeDb = createFakeMariaDb();
    const xp = createFakeXpApi();
    const notifications = [];
    const rewardEvents = [];

    bus.on('viccs:collectibles:reward', (payload) => rewardEvents.push(payload));

    const initialStored = new Map([
        [777, JSON.stringify(makeSnapshot({
            investigated: [{ id: 'Página Antiga', count: 1 }],
            collections: [{ id: 'Col_Antiga', category: 'Revelio', subcategory: 'Hogwarts', state: 'Obtained', updated: 1 }],
            challenges: [{ id: 'Ch_Antigo', instances: 1, goal: 1, complete: true, counted: [], unclaimedRewards: 0 }],
        }))],
    ]);

    const progression = loadProgressionHarness(bus, initialStored);
    loadCollectiblesMainHarness(bus, fakeDb, xp, notifications);

    await progression.start();
    bus.emit('resourceStart', 'viccs-collectibles');
    await new Promise((r) => setTimeout(r, 30));

    // 1. Login com baseline salvo -> salvar o MESMO snapshot emite 0 XP e 0 eventos
    const session1 = await progression.loginAndWatch({ id: 10, characterId: 777 }, 777);
    progression.sendSave(session1.player, 777, session1.token, makeSnapshot({
        investigated: [{ id: 'Página Antiga', count: 1 }],
        collections: [{ id: 'Col_Antiga', category: 'Revelio', subcategory: 'Hogwarts', state: 'Obtained', updated: 1 }],
        challenges: [{ id: 'Ch_Antigo', instances: 1, goal: 1, complete: true, counted: [], unclaimedRewards: 0 }],
    }));
    await new Promise((r) => setTimeout(r, 35));

    assert.equal(xp.grants.length, 0, 'Baseline no login não deve conceder XP');
    assert.equal(progression.progressionEvents.filter((e) => e.name === 'hmp:progression:fieldGuideUpdated').length, 0);

    // 2. Descoberta de nova página (Fudge de Aliquente) + item Known (ainda não Obtained) + página count=0
    progression.sendSave(session1.player, 777, session1.token, makeSnapshot({
        investigated: [
            { id: 'Página Antiga', count: 1 },
            { id: 'Fudge de Aliquente', count: 1 },
            { id: 'Ignorada Zero', count: 0 },
        ],
        collections: [
            { id: 'Col_Antiga', category: 'Revelio', subcategory: 'Hogwarts', state: 'Obtained', updated: 1 },
            { id: 'Col_Nova', category: 'Revelio', subcategory: 'Hogwarts', state: 'Known', updated: 2 },
        ],
        challenges: [{ id: 'Ch_Antigo', instances: 1, goal: 1, complete: true, counted: [], unclaimedRewards: 0 }],
    }));
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(xp.grants.length, 1);
    assert.equal(xp.grants[0].source, 'item_collected');
    assert.equal(xp.grants[0].amount, 45);
    assert.equal(xp.grants[0].reference, 'fgpage:Fudge_de_Aliquente:777');
    assert.equal(xp.grants[0].reason, 'Página do Guia descoberta: Fudge de Aliquente');

    assert.equal(fakeDb.progress.get('777|collectibles|fgpage:Fudge_de_Aliquente')?.first_source, 'field_guide_page');
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].tone, 'reward');
    assert.equal(notifications[0].title, 'Guia de Campo');
    assert.equal(notifications[0].description, '+45 XP · Nova página descoberta');
    assert.equal(rewardEvents.length, 1);
    assert.equal(rewardEvents[0].tone, 'reward');

    // 3. Replay imediato da mesma página -> 0 XP duplicado
    progression.sendSave(session1.player, 777, session1.token, makeSnapshot({
        investigated: [
            { id: 'Página Antiga', count: 1 },
            { id: 'Fudge de Aliquente', count: 2 },
        ],
        collections: [
            { id: 'Col_Antiga', category: 'Revelio', subcategory: 'Hogwarts', state: 'Obtained', updated: 1 },
            { id: 'Col_Nova', category: 'Revelio', subcategory: 'Hogwarts', state: 'Known', updated: 2 },
        ],
        challenges: [{ id: 'Ch_Antigo', instances: 1, goal: 1, complete: true, counted: [], unclaimedRewards: 0 }],
    }));
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(xp.grants.length, 1, 'Replay de página não deve duplicar XP');

    // 4. Coleção transiciona Known -> Obtained + nova página Fonte de Unicórnio
    progression.sendSave(session1.player, 777, session1.token, makeSnapshot({
        investigated: [
            { id: 'Página Antiga', count: 1 },
            { id: 'Fudge de Aliquente', count: 2 },
            { id: 'Fonte de Unicórnio', count: 1 },
        ],
        collections: [
            { id: 'Col_Antiga', category: 'Revelio', subcategory: 'Hogwarts', state: 'Obtained', updated: 1 },
            { id: 'Col_Nova', category: 'Revelio', subcategory: 'Hogwarts', state: 'Obtained', updated: 3 },
        ],
        challenges: [
            { id: 'Ch_Antigo', instances: 1, goal: 1, complete: true, counted: [], unclaimedRewards: 0 },
            { id: 'Ch_Novo', instances: 5, goal: 5, complete: true, counted: [], unclaimedRewards: 1 },
        ],
    }));
    await new Promise((r) => setTimeout(r, 45));

    const lastDelta = progression.progressionEvents
        .filter((e) => e.name === 'hmp:progression:fieldGuideUpdated')
        .at(-1);
    assert.equal(lastDelta.payload.newChallenges.length, 1);
    assert.equal(lastDelta.payload.newChallenges[0].id, 'Ch_Novo');

    assert.equal(xp.grants.length, 3);
    assert.ok(xp.grants.some((g) => g.reference === 'fgpage:Fonte_de_Unic_rnio:777' && g.amount === 45));
    assert.ok(xp.grants.some((g) => g.reference === 'fgcol:Col_Nova:777' && g.amount === 50));
    assert.equal(notifications.length, 3);
    assert.equal(notifications[2].tone, 'reward');
    assert.equal(notifications[2].description, '+50 XP · Nova coleção obtida');

    // 5. Relog do mesmo personagem -> baseline restaurado, 0 XP duplicado
    progression.disconnect(session1.player);
    const session2 = await progression.loginAndWatch({ id: 11, characterId: 777 }, 777);
    progression.sendSave(session2.player, 777, session2.token, JSON.parse(progression.storedSnapshots.get(777)));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(xp.grants.length, 3, 'Relog não deve conceder XP duplicado');

    // 6. Personagem novo sem snapshot salvo: primeiro save só semeia baseline (0 XP)
    const freshSession = await progression.loginAndWatch({ id: 12, characterId: 888 }, 888);
    progression.sendSave(freshSession.player, 888, freshSession.token, makeSnapshot({
        investigated: [{ id: 'Fudge de Aliquente', count: 1 }],
    }));
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(xp.grants.length, 3, 'Primeiro adopt/save sem baseline salvo deve apenas semear baseline');

    // Mas nova página descoberta depois do baseline concede XP 1x para o personagem 888
    progression.sendSave(freshSession.player, 888, freshSession.token, makeSnapshot({
        investigated: [
            { id: 'Fudge de Aliquente', count: 1 },
            { id: 'Fonte de Unicórnio', count: 1 },
        ],
    }));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(xp.grants.length, 4);
    assert.ok(xp.grants.some((g) => g.reference === 'fgpage:Fonte_de_Unic_rnio:888' && g.amount === 45));

    // 7. Mutações vindas do cliente permanecem estritamente rejeitadas
    const rejections = [];
    const attacker = {
        id: 12,
        characterId: 888,
        emit: (ev, data) => rejections.push({ ev, data: JSON.parse(data) }),
    };
    for (const evName of [
        'viccs:collectibles:claim',
        'viccs:collectibles:unlock',
        'viccs:collectibles:reportProgress',
        'viccs:collectibles:chestOpened',
    ]) {
        bus.triggerClient(evName, attacker, { id: 'Fake_Page' });
    }
    assert.equal(rejections.length, 4);
    for (const r of rejections) {
        assert.equal(r.ev, 'viccs:collectibles:rejected');
        assert.equal(r.data.ok, false);
        assert.equal(r.data.reason, 'server_authoritative');
    }
});

test('service.handleFieldGuideUpdated garante idempotência mesmo sem alreadyExisted/isNew no mock de DB e preserva 0-100%', async () => {
    const storedRows = [];
    const minimalDb = {
        recordProgress: async (args) => {
            storedRows.push(args);
            return { ok: true }; // intencionalmente omite isNew e alreadyExisted
        },
        listProgress: async () => storedRows.map((r) => ({
            category: r.category,
            entry_key: r.entryKey,
            count: 1,
        })),
        listChallengeClaims: async () => [],
        listChestClaims: async () => [],
        claimChallenge: async () => ({ claimed: false, alreadyClaimed: false }),
    };
    const xp = createFakeXpApi();
    const rewards = [];
    const catalog = buildCatalog({
        collectiblesLoader: () => [{ name: 'moonstone', label: 'Pedra da Lua' }],
        config: defaultConfig,
    });

    const svc = createCollectiblesService({
        database: minimalDb,
        catalogProvider: () => catalog,
        config: defaultConfig,
        getXpApi: () => xp.api,
        resolveCharacterId: (p) => Number(p?.characterId || p || 0),
        events: { emit: (ev, p) => { if (ev === 'viccs:collectibles:reward') rewards.push(p); } },
    });

    const first = await svc.handleFieldGuideUpdated({
        player: { id: 1, characterId: 55 },
        characterId: 55,
        newPages: [{ id: 'Fudge de Aliquente', count: 1 }],
        newCollections: [{ id: 'Col_Revelio_1', state: 'Obtained' }],
    });
    assert.equal(first.pagesAwarded.length, 1);
    assert.equal(first.collectionsAwarded.length, 1);
    assert.equal(first.xpTotalGranted, 95);
    assert.equal(rewards.length, 2);

    const replay = await svc.handleFieldGuideUpdated({
        player: { id: 1, characterId: 55 },
        characterId: 55,
        newPages: [{ id: 'Fudge de Aliquente', count: 1 }],
        newCollections: [{ id: 'Col_Revelio_1', state: 'Obtained' }],
    });
    assert.equal(replay.pagesAwarded.length, 0);
    assert.equal(replay.collectionsAwarded.length, 0);
    assert.equal(replay.duplicatesSkipped, 2);
    assert.equal(replay.xpTotalGranted, 0);
    assert.equal(xp.grants.length, 2);

    const snap = computeCompletionSnapshot({
        catalog,
        progressRows: await minimalDb.listProgress(55),
    });
    assert.equal(snap.fieldGuide.pages, 1);
    assert.equal(snap.fieldGuide.collections, 1);
    assert.equal(snap.fieldGuide.total, 2);
    assert.ok(snap.overall.pct >= 0 && snap.overall.pct <= 100);
});
