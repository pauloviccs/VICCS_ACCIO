'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { createDatabase } = require('../server/database');
const { buildCatalog, COMBAT_ENTRIES, EXPLORATION_VEIN_ENTRIES, BEAST_ENTRIES } = require('../server/catalog');
const {
    clampPct,
    computeCompletionSnapshot,
    createCollectiblesService,
} = require('../server/service');
const defaultConfig = require('../config/default.json');
const manifest = require('../config/balance.manifest.json');
const pkg = require('../package.json');

const RESOURCE_ROOT = path.resolve(__dirname, '..');
const RESOURCES_ROOT = path.resolve(__dirname, '..', '..');
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

function resolveFwUrl(fwUrl) {
    assert.ok(typeof fwUrl === 'string' && fwUrl.startsWith('fw://resources/'), `URL inválida: ${fwUrl}`);
    return path.join(RESOURCES_ROOT, fwUrl.replace(/^fw:\/\/resources\//, ''));
}

function createFakeMariaDb() {
    const migrations = [];
    const progress = new Map(); // key: `${charId}|${cat}|${entryKey}`
    const challengeClaims = new Map(); // key: `${charId}|${challengeId}`
    const chestClaims = new Map(); // key: `${charId}|${chestKey}`

    const mysql = {
        migrate: async (resource, list) => {
            migrations.push({ resource, list });
            return { resource, applied: list.map((m) => m.version), skipped: [], currentVersion: 1 };
        },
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

    return { mysql, migrations, progress, challengeClaims, chestClaims };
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

const { validateManifest } = require('../../viccs-core/server/balanceManifest');

test('package.json, config/default.json e balance.manifest.json seguem contrato da Frente C', () => {
    assert.equal(pkg.name, 'viccs-collectibles');
    assert.equal(pkg.version, '1.0.0');
    assert.equal(pkg.mafiahub.priority, 54);
    assert.deepEqual(pkg.mafiahub.exports, ['collectibles', 'status']);
    const deps = pkg.mafiahub.resourceDependencies.map((d) => d.name);
    for (const required of ['hmp-lib', 'hmp-core', 'hmp-mysql', 'hmp-loot', 'viccs-core', 'viccs-zones']) {
        assert.ok(deps.includes(required), `Dependência ausente: ${required}`);
    }

    assert.equal(manifest.$schema, 'viccs-balance-manifest');
    assert.equal(manifest.$version, '1.0.0');
    assert.equal(manifest.overrideFile, 'viccs-collectibles.json');
    assert.doesNotThrow(() => validateManifest(manifest));
    const paths = new Set(manifest.fields.map((f) => f.path));
    assert.ok(paths.has('xp.chestOpened'));
    assert.ok(paths.has('xp.challengeCompleteBonus'));
    assert.ok(paths.has('antiFarm.harvestCooldownMs'));
    assert.ok(paths.has('antiFarm.maxHarvestXpPerMinute'));
    assert.equal(defaultConfig.xp.chestOpened, 100);
    assert.equal(defaultConfig.xp.challengeCompleteBonus, 150);
});

test('database.js cria as 3 tabelas MariaDB com PKs compostas idempotentes', async () => {
    const fake = createFakeMariaDb();
    const db = createDatabase({ mysql: fake.mysql });
    await db.init();
    assert.equal(db.isReady(), true);
    assert.equal(fake.migrations.length, 1);
    const statements = fake.migrations[0].list[0].statements.join('\n');
    assert.match(statements, /CREATE TABLE IF NOT EXISTS viccs_collectible_progress/);
    assert.match(statements, /PRIMARY KEY \(character_id, category, entry_key\)/);
    assert.match(statements, /CREATE TABLE IF NOT EXISTS viccs_challenge_claims/);
    assert.match(statements, /PRIMARY KEY \(character_id, challenge_id\)/);
    assert.match(statements, /CREATE TABLE IF NOT EXISTS viccs_chest_claims/);
    assert.match(statements, /PRIMARY KEY \(character_id, chest_key\)/);
});

test('catalog.js carrega 46 coletáveis, ícones raw existentes no disco e acromantula_venom sem duplicata', () => {
    const catalog = buildCatalog({
        config: {
            ...defaultConfig,
            officialChests: [{ key: 'hogwarts.courtyard_01', label: 'Baú do Pátio' }],
        },
    });

    const byId = new Map(catalog.categories.map((c) => [c.id, c]));
    assert.equal(byId.get('collectibles').entries.length, 46);
    assert.equal(byId.get('combat').entries.length, COMBAT_ENTRIES.length);
    assert.equal(byId.get('exploration').entries.length, EXPLORATION_VEIN_ENTRIES.length + 1);
    assert.equal(byId.get('beasts').entries.length, BEAST_ENTRIES.length);

    const venom = byId.get('collectibles').entries.find((e) => e.key === 'acromantula_venom');
    const troll = byId.get('collectibles').entries.find((e) => e.key === 'troll_bogeys');
    assert.ok(venom && troll);
    assert.match(venom.icon, /UI_T_COL_SpiderAccromantula_Drawing\.png$/);
    assert.notEqual(venom.icon, troll.icon);

    // Verifica que todos os ícones das 4 categorias e desafios existem no disco
    for (const cat of catalog.categories) {
        assert.equal(fs.existsSync(resolveFwUrl(cat.icon)), true, `Ícone categoria ausente: ${cat.icon}`);
        for (const entry of cat.entries) {
            assert.equal(fs.existsSync(resolveFwUrl(entry.icon)), true, `Ícone entry ausente (${cat.id}/${entry.key}): ${entry.icon}`);
        }
    }
    for (const ch of catalog.challenges) {
        assert.equal(fs.existsSync(resolveFwUrl(ch.icon)), true, `Ícone desafio ausente (${ch.id}): ${ch.icon}`);
    }

    // Teste isolado sem viccs-ui: degradação segura sem lançar exceção
    const isolated = buildCatalog({
        collectiblesLoader: () => { throw new Error('offline'); },
        getOptApi: () => null,
        config: defaultConfig,
    });
    assert.ok(Array.isArray(isolated.categories));
    assert.equal(isolated.categories.length, 4);
});

test('server/data/hmp-loot.json liga suppressGameLoot.chests e viccs-zones remove listener morto hmp:npcs:death', () => {
    const hmpLootData = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'server', 'data', 'hmp-loot.json'), 'utf8'));
    assert.equal(hmpLootData.suppressGameLoot.chests, true);

    const zonesEventsSrc = fs.readFileSync(path.join(RESOURCES_ROOT, 'viccs-zones', 'server', 'events.js'), 'utf8');
    assert.equal(zonesEventsSrc.includes('hmp:npcs:death'), false, 'Listener morto hmp:npcs:death deve ser removido');
    assert.equal(zonesEventsSrc.includes("events.on('npcDied'"), true, 'Listener real npcDied deve ser preservado');
});

test('computeCompletionSnapshot calcula 0-100% corretamente e ignora duplicatas', () => {
    const catalog = buildCatalog({
        collectiblesLoader: () => [
            { name: 'demiguise_moon', label: 'Lua de Demiguise' },
            { name: 'moonstone', label: 'Pedra da Lua' },
        ],
        config: {
            ...defaultConfig,
            officialChests: [{ key: 'chest_1', label: 'Baú 1' }],
        },
    });

    const empty = computeCompletionSnapshot({ catalog });
    assert.equal(empty.overall.done, 0);
    assert.equal(empty.overall.pct, 0);
    assert.equal(clampPct(0, 0), 0);
    assert.equal(clampPct(10, 5), 100);

    const partial = computeCompletionSnapshot({
        catalog,
        progressRows: [
            { category: 'collectibles', entry_key: 'demiguise_moon', count: 5 },
            { category: 'collectibles', entry_key: 'demiguise_moon', count: 2 },
            { category: 'combat', entry_key: 'Wolf', count: 1 },
        ],
        chestClaims: [{ chest_key: 'chest_1' }],
    });
    const colCat = partial.categories.find((c) => c.id === 'collectibles');
    assert.equal(colCat.done, 1);
    assert.equal(colCat.total, 2);
    assert.equal(colCat.pct, 50);
    assert.equal(partial.chestsOpened, 1);
    assert.equal(partial.categories.find((c) => c.id === 'exploration').done, 1);
});

test('service.js: coleta, abate, baú idempotente (1x/char), feras, desafios e bloqueio anti-farm', async () => {
    let fakeNow = 1_700_000_000_000;
    const fakeDb = createFakeMariaDb();
    const db = createDatabase({ mysql: fakeDb.mysql });
    await db.init();
    const xp = createFakeXpApi();
    const emitted = [];

    const catalog = buildCatalog({
        config: {
            ...defaultConfig,
            officialChests: [{ key: 'chest.forbidden_01', label: 'Baú da Floresta' }],
        },
    });
    const svc = createCollectiblesService({
        database: db,
        catalogProvider: () => catalog,
        config: defaultConfig,
        getXpApi: () => xp.api,
        resolveCharacterId: (p) => Number(p?.characterId || p || 0),
        resolveOnlinePlayer: (id) => ({ id, characterId: 100 + id }),
        events: { emit: (name, payload) => emitted.push({ name, payload }) },
        nowFn: () => fakeNow,
    });

    // 1. Coleta de recurso -> collectible + exploration + XP com reference harvest:...
    const h1 = await svc.handleResourceHarvest({
        player: { id: 1, characterId: 101 },
        zoneId: 'forest_a',
        nodeId: 'node_7',
        itemId: 'moonstone',
        amount: 2,
    });
    assert.equal(h1.ok, true);
    assert.equal(h1.xpGranted, true);
    assert.equal(xp.grants[0].source, 'item_collected');
    assert.equal(xp.grants[0].reference, `harvest:forest_a:node_7:${fakeNow}:101`);

    // Anti-farm cooldown imediato (mesmo timestamp)
    const h2 = await svc.handleResourceHarvest({
        player: { id: 1, characterId: 101 },
        zoneId: 'forest_a',
        nodeId: 'node_8',
        itemId: 'moonstone',
        amount: 1,
    });
    assert.equal(h2.xpThrottled, true);
    assert.equal(h2.xpGranted, false);

    // 2. Abate de Wolf -> combat + XP + desafio combat_wolves (1x/char)
    fakeNow += 5000;
    const m1 = await svc.handleMobKilled({
        player: { id: 1, characterId: 101 },
        zoneId: 'forest_a',
        npcId: 42,
        archetypeId: 'Wolf',
        drops: [{ itemId: 'mongrel_fur', amount: 1 }],
    });
    assert.equal(m1.xpGranted, true);
    assert.ok(xp.grants.some((g) => g.source === 'mob_defeated' && g.reference === `mob:forest_a:42:${fakeNow}:101`));
    assert.ok(xp.grants.some((g) => g.source === 'milestone_completed' && g.reference === 'challenge:combat_wolves:101' && g.amount === 150));

    // Segundo abate de Wolf NÃO reclama o desafio novamente
    fakeNow += 5000;
    const m2 = await svc.handleMobKilled({
        player: { id: 1, characterId: 101 },
        zoneId: 'forest_a',
        npcId: 43,
        archetypeId: 'Wolf',
    });
    assert.equal(m2.challengesCompleted.length, 0);
    assert.equal(xp.grants.filter((g) => g.reference === 'challenge:combat_wolves:101').length, 1);

    // 3. Baú oficial idempotente: 1x por personagem
    const c1 = await svc.handleChestTaken({
        player: { id: 1, characterId: 101 },
        chestKey: 'chest.forbidden_01',
        sourceKind: 'chest',
        items: [{ itemId: 'demiguise_moon', count: 1 }],
    });
    assert.equal(c1.duplicate, false);
    assert.equal(c1.xpGranted, true);
    assert.ok(xp.grants.some((g) => g.reference === 'chest:chest.forbidden_01:101' && g.amount === 100));
    assert.ok(xp.grants.some((g) => g.reference === 'challenge:exploration_chests:101' && g.amount === 150));

    // Reabertura pelo mesmo personagem -> duplicate, SEM XP extra
    const cDup = await svc.handleChestTaken({
        player: { id: 1, characterId: 101 },
        chestKey: 'chest.forbidden_01',
        sourceKind: 'chest',
    });
    assert.equal(cDup.duplicate, true);
    assert.equal(cDup.xpGranted, false);
    assert.equal(xp.grants.filter((g) => g.reference === 'chest:chest.forbidden_01:101').length, 1);

    // Outro personagem PODE abrir o mesmo baú e ganhar XP 1x
    const cOther = await svc.handleChestTaken({
        player: { id: 2, characterId: 202 },
        chestKey: 'chest.forbidden_01',
        sourceKind: 'chest',
    });
    assert.equal(cOther.duplicate, false);
    assert.equal(cOther.xpGranted, true);
    assert.ok(xp.grants.some((g) => g.reference === 'chest:chest.forbidden_01:202'));

    // 4. Feras capturadas: 3 espécies distintas disparam desafio beasts_first_trio
    for (const [idx, species] of ['Niffler', 'Puffskein', 'Mooncalf'].entries()) {
        fakeNow += 5000;
        await svc.handleBeastCaptured({
            player: { id: 1, characterId: 101 },
            characterId: 101,
            beast: { uid: `b_${idx}`, species },
        });
    }
    assert.equal(xp.grants.filter((g) => g.reference === 'challenge:beasts_first_trio:101').length, 1);

    // 5. Rejeição de progresso vindo do cliente
    const rej = svc.rejectClientMutation({ id: 1 }, 'viccs:collectibles:unlock');
    assert.equal(rej.ok, false);
    assert.equal(rej.reason, 'server_authoritative');

    // Snapshot final válido
    const snap = await svc.getProgress(101);
    assert.ok(snap.overall.pct > 0 && snap.overall.pct <= 100);
    assert.equal(snap.chestsOpened, 1);
    assert.ok(emitted.some((e) => e.name === 'viccs:collectibles:challengeCompleted'));
});

test('server/main.js inicializa, inscreve em hmp-loot.onTaken e rejeita mutações do cliente', async () => {
    const fakeDb = createFakeMariaDb();
    const xp = createFakeXpApi();
    const exportsMap = new Map();
    const serverHandlers = new Map();
    const clientHandlers = new Map();
    let lootTakenCb = null;
    let readyFlag = false;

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
            registry: {
                register: () => {},
                setReady: (_name, val) => { readyFlag = val; },
            },
            ecosystem: {
                getApi: (name) => {
                    if (name === 'hmp-loot') {
                        return {
                            lootables: {
                                list: () => [{ key: 'hogwarts.secret_01', kind: 'chest' }],
                                get: (k) => (k === 'hogwarts.secret_01' ? { key: k, kind: 'chest' } : null),
                                onTaken: (cb) => { lootTakenCb = cb; return () => { lootTakenCb = null; }; },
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

    const mainPath = path.join(RESOURCE_ROOT, 'server', 'main.js');
    const sandbox = {
        require: (id) => require(id.startsWith('.') ? path.resolve(path.dirname(mainPath), id) : id),
        console,
        process,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        Imports: { get: (n) => importsMap.get(n) },
        Exports: { register: (n, v) => exportsMap.set(n, v) },
        Events: {
            on: (n, fn) => serverHandlers.set(n, fn),
            onClient: (n, fn) => clientHandlers.set(n, fn),
            emit: () => {},
        },
        PlayerManager: { getById: () => null, getAll: () => [] },
    };

    vm.runInNewContext(fs.readFileSync(mainPath, 'utf8'), sandbox, { filename: mainPath });
    await serverHandlers.get('resourceStart')('viccs-collectibles');

    assert.equal(readyFlag, true);
    assert.equal(typeof exportsMap.get('collectibles')?.getProgress, 'function');
    assert.equal(typeof lootTakenCb, 'function');
    assert.equal(exportsMap.get('status')().lootSubscribed, true);

    // Dispara onTaken do hmp-loot e confirma grant único
    lootTakenCb({ player: { id: 5, characterId: 501 }, characterId: 501, key: 'hogwarts.secret_01', items: [] });
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(xp.grants.filter((g) => g.reference === 'chest:hogwarts.secret_01:501').length, 1);

    // Tentativa de fraude do cliente é rejeitada com viccs:collectibles:rejected
    const clientEmits = [];
    clientHandlers.get('viccs:collectibles:unlock')({
        id: 5,
        characterId: 501,
        emit: (ev, data) => clientEmits.push({ ev, data: JSON.parse(data) }),
    });
    assert.equal(clientEmits.length, 1);
    assert.equal(clientEmits[0].ev, 'viccs:collectibles:rejected');
    assert.equal(clientEmits[0].data.reason, 'server_authoritative');

    // Stop limpa assinatura
    serverHandlers.get('resourceStop')('viccs-collectibles');
    assert.equal(readyFlag, false);
    assert.equal(lootTakenCb, null);
});
