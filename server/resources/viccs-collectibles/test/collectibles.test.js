'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { createDatabase } = require('../server/database');
const {
    buildCatalog,
    FIELD_GUIDE_PAGE_ENTRIES,
    COMBAT_ENTRIES,
    EXPLORATION_VEIN_ENTRIES,
    BEAST_ENTRIES,
    getCollectibleMeta,
    inferFieldGuideRegion,
    inferFieldGuideMethod,
} = require('../server/catalog');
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
    assert.ok(paths.has('xp.fieldGuidePage'));
    assert.ok(paths.has('xp.fieldGuideCollection'));
    assert.ok(paths.has('antiFarm.harvestCooldownMs'));
    assert.ok(paths.has('antiFarm.maxHarvestXpPerMinute'));
    const fgPageField = manifest.fields.find((f) => f.path === 'xp.fieldGuidePage');
    const fgColField = manifest.fields.find((f) => f.path === 'xp.fieldGuideCollection');
    assert.equal(fgPageField.default, 45);
    assert.equal(fgColField.default, 50);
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
    assert.equal(byId.get('field_guide').entries.length, FIELD_GUIDE_PAGE_ENTRIES.length);
    assert.ok(FIELD_GUIDE_PAGE_ENTRIES.some((e) => e.method === 'revelio'));
    assert.ok(FIELD_GUIDE_PAGE_ENTRIES.some((e) => e.method === 'accio'));
    assert.equal(getCollectibleMeta('demiguise_moon').region, 'Hogwarts');
    assert.ok(getCollectibleMeta('demiguise_moon').hint);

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
    // 1.20.3.0.0.12o: 5ª categoria `field_guide` adicionada ao catálogo
    assert.equal(isolated.categories.length, 5);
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

test('field_guide: páginas curadas Revelio/Accio, dinâmicas sem perda e metadados propagados', () => {
    const catalog = buildCatalog({
        collectiblesLoader: () => [
            { name: 'demiguise_moon', label: 'Lua de Demiguise', description: 'Estátua lunar.' },
        ],
        config: defaultConfig,
    });

    const firstDiscovered = '2026-12-30T15:30:00.000Z';
    const snap = computeCompletionSnapshot({
        catalog,
        progressRows: [
            {
                category: 'collectibles',
                entry_key: 'demiguise_moon',
                count: 2,
                first_source: 'chest',
                first_discovered_at: firstDiscovered,
                metadata_json: JSON.stringify({ chestKey: 'hw_01' }),
            },
            {
                category: 'collectibles',
                entry_key: 'fgpage:HW_GreatHall_Lectern',
                count: 1,
                first_source: 'field_guide_page',
                first_discovered_at: firstDiscovered,
                metadata_json: JSON.stringify({ pageId: 'HW_GreatHall_Lectern' }),
            },
            {
                category: 'collectibles',
                entry_key: 'fgpage:HM_Flying_CustomSecret',
                count: 1,
                first_source: 'field_guide_page',
                first_discovered_at: firstDiscovered,
                metadata_json: JSON.stringify({ pageId: 'HM_Flying_CustomSecret' }),
            },
            {
                category: 'collectibles',
                entry_key: 'fgcol:Beast_GoldenSnidget',
                count: 1,
                first_source: 'field_guide_collection',
                first_discovered_at: firstDiscovered,
                metadata_json: '{json-invalido',
            },
        ],
    });

    const colCat = snap.categories.find((c) => c.id === 'collectibles');
    const demi = colCat.entries.find((e) => e.key === 'demiguise_moon');
    assert.equal(demi.unlocked, true);
    assert.equal(demi.kind, 'collectible');
    assert.equal(demi.method, null);
    assert.equal(demi.region, 'Hogwarts');
    assert.ok(demi.hint);
    assert.equal(demi.firstDiscoveredAt, firstDiscovered);
    assert.equal(demi.source, 'chest');
    assert.equal(demi.description, 'Estátua lunar.');
    assert.equal(colCat.completed, true);

    const fgCat = snap.categories.find((c) => c.id === 'field_guide');
    assert.ok(fgCat);
    assert.equal(fgCat.total, FIELD_GUIDE_PAGE_ENTRIES.length + 2);
    assert.equal(fgCat.done, 3);
    assert.equal(fgCat.completed, false);

    const lectern = fgCat.entries.find((e) => e.key === 'fgpage:HW_GreatHall_Lectern');
    assert.equal(lectern.unlocked, true);
    assert.equal(lectern.kind, 'revelio');
    assert.equal(lectern.method, 'revelio');
    assert.equal(lectern.region, 'Hogwarts');
    assert.equal(lectern.firstDiscoveredAt, firstDiscovered);
    assert.equal(lectern.source, 'field_guide_page');

    const accioMissing = fgCat.entries.find((e) => e.key === 'fgpage:HW_Flying_ViaductPage');
    assert.equal(accioMissing.unlocked, false);
    assert.equal(accioMissing.kind, 'accio');
    assert.equal(accioMissing.method, 'accio');
    assert.equal(accioMissing.firstDiscoveredAt, null);
    assert.equal(accioMissing.source, null);
    assert.ok(accioMissing.hint);

    const dynPage = fgCat.entries.find((e) => e.key === 'fgpage:HM_Flying_CustomSecret');
    assert.ok(dynPage, 'Página dinâmica do cliente nativo não pode ser perdida');
    assert.equal(dynPage.unlocked, true);
    assert.equal(dynPage.region, 'Hogsmeade');
    assert.equal(dynPage.method, 'accio');
    assert.equal(dynPage.kind, 'accio');
    assert.equal(dynPage.firstDiscoveredAt, firstDiscovered);

    const dynCol = fgCat.entries.find((e) => e.key === 'fgcol:Beast_GoldenSnidget');
    assert.ok(dynCol, 'Coleção dinâmica com metadata_json inválido deve sobreviver');
    assert.equal(dynCol.unlocked, true);
    assert.equal(dynCol.kind, 'field_guide');
    assert.equal(dynCol.method, null);
    assert.match(dynCol.icon, /UI_T_Collections_.*\.png$/);

    assert.equal(inferFieldGuideRegion('HW_Clocktower_Bell'), 'Hogwarts');
    assert.equal(inferFieldGuideRegion('HM_Zonkos_JokeShop'), 'Hogsmeade');
    assert.equal(inferFieldGuideRegion('OL_Feldcroft_Ruins'), 'Terras Altas');
    assert.equal(inferFieldGuideMethod('HW_Flying_Bridge'), 'accio');
    assert.equal(inferFieldGuideMethod('HW_GreatHall_Statues'), 'revelio');

    assert.equal(snap.fieldGuide.pages, 2);
    assert.equal(snap.fieldGuide.collections, 1);
    assert.equal(snap.fieldGuide.total, 3);
});

test('toast isNew (sem spam), toast fgpage/fgcol enriquecido e categoryCompleted idempotente 1x/char', async () => {
    const fakeDb = createFakeMariaDb();
    const db = createDatabase({ mysql: fakeDb.mysql });
    await db.init();
    const xp = createFakeXpApi();
    const emitted = [];
    const toasts = [];
    let fakeNow = 1_700_000_100_000;

    // Catálogo compacto para testar 100% de categoria com segurança
    const catalog = buildCatalog({
        collectiblesLoader: () => [{ name: 'moonstone', label: 'Pedra da Lua' }],
        config: defaultConfig,
    });

    const createSvc = () => createCollectiblesService({
        database: db,
        catalogProvider: () => catalog,
        config: defaultConfig,
        getXpApi: () => xp.api,
        resolveCharacterId: (p) => Number(p?.characterId || p || 0),
        events: { emit: (name, payload) => emitted.push({ name, payload }) },
        notify: (_player, toast) => toasts.push(toast),
        nowFn: () => fakeNow,
    });

    const svc = createSvc();
    const player = { id: 7, characterId: 707 };

    // Primeira coleta: moonstone é nova -> toast collectible_new + categoria collectibles 1/1 completa -> categoryCompleted!
    await svc.handleResourceHarvest({ player, zoneId: 'z1', nodeId: 'n1', itemId: 'moonstone', amount: 1 });
    assert.equal(toasts.filter((t) => t.kind === 'collectible_new' && t.entryKey === 'moonstone').length, 1);
    assert.equal(toasts.filter((t) => t.kind === 'collectible_new' && t.entryKey === 'vein:moonstone').length, 1);
    assert.equal(emitted.filter((e) => e.name === 'viccs:collectibles:categoryCompleted' && e.payload.categoryId === 'collectibles').length, 1);
    assert.equal(toasts.filter((t) => t.kind === 'category_completed' && t.categoryId === 'collectibles').length, 1);
    assert.ok(fakeDb.challengeClaims.has('707|catcomplete:collectibles'));

    // Segunda coleta do mesmo item: NÃO dispara toast collectible_new nem categoryCompleted de novo
    fakeNow += 5000;
    await svc.handleResourceHarvest({ player, zoneId: 'z1', nodeId: 'n2', itemId: 'moonstone', amount: 1 });
    assert.equal(toasts.filter((t) => t.kind === 'collectible_new' && t.entryKey === 'moonstone').length, 1);
    assert.equal(emitted.filter((e) => e.name === 'viccs:collectibles:categoryCompleted').length, 1);

    // Simula restart criando nova instância do service com o mesmo DB
    const svcAfterRestart = createSvc();
    fakeNow += 5000;
    await svcAfterRestart.handleResourceHarvest({ player, zoneId: 'z1', nodeId: 'n3', itemId: 'moonstone', amount: 1 });
    assert.equal(emitted.filter((e) => e.name === 'viccs:collectibles:categoryCompleted').length, 1);

    // Toast enriquecido para fgpage/fgcol (com icon e method)
    await svcAfterRestart.handleFieldGuideUpdated({
        player,
        newPages: [{ id: 'HW_Flying_ViaductPage' }],
        newCollections: [{ id: 'Potion_Wiggenweld', subcategory: 'potions' }],
    });
    const fgPageToast = toasts.find((t) => t.title === 'Guia de Campo' && String(t.description).includes('página'));
    const fgColToast = toasts.find((t) => t.title === 'Guia de Campo' && String(t.description).includes('coleção'));
    assert.ok(fgPageToast);
    assert.equal(fgPageToast.method, 'accio');
    assert.match(fgPageToast.icon, /UI_T_FGC_Pages_Hogwarts\.png$/);
    assert.ok(fgColToast);
    assert.equal(fgColToast.method, null);
    assert.match(fgColToast.icon, /UI_T_Collections_Potions\.png$/);

    // buildBookPayload pronto para UI
    const bookPayload = await svcAfterRestart.buildBookPayload(player);
    assert.equal(bookPayload.characterId, 707);
    assert.ok(bookPayload.generatedAt > 0);
    assert.equal(bookPayload.categories.length, 5);
});

test('server/main.js registra book page provider collectibles e reage a restart do viccs-ui', async () => {
    const fakeDb = createFakeMariaDb();
    const xp = createFakeXpApi();
    const serverHandlers = new Map();
    const registeredPages = [];
    const unregisteredPages = [];

    const viccsUiMock = {
        book: {
            registerPageProvider: (spec) => { registeredPages.push(spec); return () => {}; },
            unregisterPageProvider: (id, resource) => { unregisteredPages.push({ id, resource }); },
        },
        notify: () => {},
    };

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
            ecosystem: { getApi: (name) => (name === 'viccs-ui' ? viccsUiMock : null) },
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
        Exports: { register: () => {} },
        Events: {
            on: (n, fn) => serverHandlers.set(n, fn),
            onClient: () => {},
            emit: () => {},
        },
        PlayerManager: { getById: () => null, getAll: () => [] },
    };

    vm.runInNewContext(fs.readFileSync(mainPath, 'utf8'), sandbox, { filename: mainPath });
    await serverHandlers.get('resourceStart')('viccs-collectibles');

    assert.equal(registeredPages.length, 1);
    const spec = registeredPages[0];
    assert.equal(spec.id, 'collectibles');
    assert.equal(spec.resource, 'viccs-collectibles');
    assert.equal(spec.title, 'Guia de Colecionáveis');
    assert.equal(spec.order, 34);
    assert.equal(spec.hubDestination.label, 'Guia de Colecionáveis');
    assert.equal(spec.hubDestination.group, 'collections');
    assert.equal(spec.hubDestination.order, 54);
    assert.equal(spec.hubDestination.icon, 'fw://resources/viccs-ui/ui/assets/hl/icons/UI_T_FG_Collections.png');

    const resolved = await spec.resolve({ id: 9, characterId: 909 });
    assert.equal(resolved.id, 'collectibles');
    assert.equal(resolved.providerId, 'viccs-collectibles:collectibles');
    assert.ok(resolved.collectiblesView);
    assert.equal(resolved.collectiblesView.categories.length, 5);

    // Simula restart do viccs-ui -> deve re-registrar
    await serverHandlers.get('resourceStart')('viccs-ui');
    assert.equal(registeredPages.length, 2);

    // Stop deve chamar unregisterPageProvider
    serverHandlers.get('resourceStop')('viccs-collectibles');
    assert.deepEqual(unregisteredPages, [{ id: 'collectibles', resource: 'viccs-collectibles' }]);
});
