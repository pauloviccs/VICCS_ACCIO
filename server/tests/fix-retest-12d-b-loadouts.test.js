// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Retest 12D Frente B: Persistent 4×4 Spell Loadouts
// Arquivo: server/tests/fix-retest-12d-b-loadouts.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const defaultCfg = require('../resources/viccs-spells/config/default.json');
const balanceLive = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../data/viccs-spells-balance.json'), 'utf8'),
);
const spellsService = require('../resources/viccs-spells/server/service');
const { createDatabase } = require('../resources/viccs-spells/server/database');
const { createLoadoutService, LOADOUT_ROMAN } = require('../resources/viccs-spells/server/loadout-service');

const flush = (ms = 20) => new Promise((r) => setTimeout(r, ms));

function createInMemorySpellsMysql({ delayMs = 0 } = {}) {
    const migrations = [];
    const learnedTable = new Map(); // charId -> Map(lowerSpell -> { spell_id, source })
    const slotsTable = new Map(); // charId -> { character_id, slot_1..5, active_loadout_index }
    const loadoutsTable = new Map(); // `${charId}:${idx}` -> { character_id, loadout_index, slot_1..4 }
    const counters = {
        getLoadouts: 0,
        getSlots: 0,
        saveSlots: 0,
        saveActiveLoadoutIndex: 0,
        saveLoadout: 0,
    };

    const maybeDelay = () => (delayMs > 0 ? new Promise((r) => setTimeout(r, delayMs)) : Promise.resolve());

    const mysql = {
        async migrate(stream, list) {
            migrations.push({
                stream,
                versions: list.map((m) => m.version),
                statements: list.map((m) => m.statements),
            });
        },
        async single(sql, params = []) {
            await maybeDelay();
            if (sql.includes('SELECT active_loadout_index FROM viccs_character_spell_slots')) {
                const row = slotsTable.get(Number(params[0]));
                return row ? { active_loadout_index: row.active_loadout_index ?? 0 } : null;
            }
            if (sql.includes('FROM viccs_character_spell_slots')) {
                counters.getSlots += 1;
                const row = slotsTable.get(Number(params[0]));
                return row ? { ...row } : null;
            }
            return null;
        },
        async query(sql, params = []) {
            await maybeDelay();
            if (sql.includes('FROM viccs_character_spells')) {
                const cid = Number(params[0]);
                const m = learnedTable.get(cid);
                return m ? [...m.values()].map((r) => ({ ...r })) : [];
            }
            if (sql.includes('INSERT INTO viccs_character_spells')) {
                const [cidRaw, spellId, source] = params;
                const cid = Number(cidRaw);
                if (!learnedTable.has(cid)) learnedTable.set(cid, new Map());
                learnedTable.get(cid).set(String(spellId).toLowerCase(), { spell_id: spellId, source });
                return [];
            }
            if (sql.includes('DELETE FROM viccs_character_spells WHERE character_id = ? AND LOWER(spell_id)')) {
                const cid = Number(params[0]);
                learnedTable.get(cid)?.delete(String(params[1]).toLowerCase());
                return [];
            }
            if (sql.includes('DELETE FROM viccs_character_spells WHERE character_id = ?')) {
                learnedTable.delete(Number(params[0]));
                return [];
            }
            if (sql.includes('ON DUPLICATE KEY UPDATE') && sql.includes('active_loadout_index = VALUES(active_loadout_index)')) {
                counters.saveActiveLoadoutIndex += 1;
                const [cidRaw, activeIdx] = params;
                const cid = Number(cidRaw);
                const prev = slotsTable.get(cid) || {
                    character_id: cid,
                    slot_1: null,
                    slot_2: null,
                    slot_3: null,
                    slot_4: null,
                    slot_5: null,
                    active_loadout_index: 0,
                };
                // Nunca sobrescreve slot_1..slot_4!
                slotsTable.set(cid, { ...prev, active_loadout_index: Number(activeIdx) });
                return [];
            }
            if (sql.includes('INSERT INTO viccs_character_spell_slots')) {
                counters.saveSlots += 1;
                const [cidRaw, s1, s2, s3, s4] = params;
                const cid = Number(cidRaw);
                const prev = slotsTable.get(cid);
                // Preserva active_loadout_index!
                slotsTable.set(cid, {
                    character_id: cid,
                    slot_1: s1,
                    slot_2: s2,
                    slot_3: s3,
                    slot_4: s4,
                    slot_5: null,
                    active_loadout_index: prev ? Number(prev.active_loadout_index ?? 0) : 0,
                });
                return [];
            }
            if (sql.trimStart().startsWith('DELETE FROM viccs_character_spell_slots')) {
                slotsTable.delete(Number(params[0]));
                return [];
            }
            if (sql.trimStart().startsWith('DELETE FROM viccs_character_spell_loadouts')) {
                const cid = Number(params[0]);
                for (const k of [...loadoutsTable.keys()]) {
                    if (k.startsWith(`${cid}:`)) loadoutsTable.delete(k);
                }
                return [];
            }
            if (sql.includes('FROM viccs_character_spell_loadouts')) {
                counters.getLoadouts += 1;
                const cid = Number(params[0]);
                return [...loadoutsTable.values()]
                    .filter((r) => r.character_id === cid)
                    .sort((a, b) => a.loadout_index - b.loadout_index)
                    .map((r) => ({ ...r }));
            }
            if (sql.includes('INSERT INTO viccs_character_spell_loadouts')) {
                counters.saveLoadout += 1;
                const [cidRaw, idx, s1, s2, s3, s4] = params;
                const cid = Number(cidRaw);
                loadoutsTable.set(`${cid}:${Number(idx)}`, {
                    character_id: cid,
                    loadout_index: Number(idx),
                    slot_1: s1,
                    slot_2: s2,
                    slot_3: s3,
                    slot_4: s4,
                });
                return [];
            }
            return [];
        },
    };

    return { mysql, migrations, learnedTable, slotsTable, loadoutsTable, counters };
}

function bootServerWithRealDb({ dbBundle, characterId, configOverride = null, rateLimitAllow = true }) {
    const serverSrc = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-spells/server/main.js'), 'utf8');
    const events = new Map();
    const clientEvents = new Map();
    const emittedClient = [];
    const logs = { info: [], warn: [], error: [], debug: [] };
    const setAssignmentsCalls = [];
    let bookProvider = null;
    const exportsMap = new Map();
    const cfg = configOverride ? { ...defaultCfg, ...configOverride } : defaultCfg;

    const player = {
        id: characterId + 200,
        nickname: `Char${characterId}`,
        connected: true,
        emit: (ev, raw) => emittedClient.push({ ev, payload: JSON.parse(raw) }),
    };

    const db = createDatabase({ mysql: dbBundle.mysql, logger: { info: (m) => logs.info.push(String(m)) } });

    const sandbox = {
        module: { exports: {} },
        exports: {},
        require: (id) => {
            if (id === '../config/default.json') return cfg;
            if (id === '../config/balance.default.json') return balanceLive;
            if (id === './service') return spellsService;
            if (id === './database') return { createDatabase: () => db };
            if (id === './loadout-service') return require('../resources/viccs-spells/server/loadout-service');
            if (id === './pvp-gate') return require('../resources/viccs-spells/server/pvp-gate');
            if (id === './heal-revive') return require('../resources/viccs-spells/server/heal-revive');
            if (id === './accio-protego-repro') return require('../resources/viccs-spells/server/accio-protego-repro');
            throw new Error(`Unexpected require: ${id}`);
        },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
        console,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        PlayerManager: { getById: () => player, getAll: () => [player] },
        Exports: { register: (name, api) => exportsMap.set(name, api) },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: {
                            create: () => ({
                                info: (m) => logs.info.push(String(m)),
                                warn: (m) => logs.warn.push(String(m)),
                                error: (m) => logs.error.push(String(m)),
                                debug: (m) => logs.debug.push(String(m)),
                            }),
                        },
                        rateLimit: { create: () => ({ allow: () => (typeof rateLimitAllow === 'function' ? rateLimitAllow() : rateLimitAllow) }) },
                    };
                }
                if (name === 'hmp-mysql') return dbBundle.mysql;
                if (name === 'hmp-core') return { characters: { active: () => ({ id: characterId, name: `Char${characterId}` }) } };
                if (name === 'hmp-spells') {
                    return {
                        catalog: { resolve: (sp) => (String(sp).toLowerCase() === 'bombarda' ? 'Spell_Expulso' : `Spell_${sp}`) },
                        grants: {
                            list: async () => [],
                            grant: async () => true,
                            revoke: async () => true,
                        },
                        loadouts: {
                            setAssignments: async (_p, matrix, meta) => {
                                setAssignmentsCalls.push({
                                    matrix: matrix.map((r) => [...r]),
                                    meta,
                                });
                                return true;
                            },
                        },
                        policy: { sync: async () => ({}) },
                    };
                }
                if (name === 'viccs-core') {
                    return {
                        config: { load: (k, fb) => (k === 'viccs-spells-balance' ? balanceLive : fb) },
                        registry: { register: () => {} },
                        ecosystem: { getApi: () => null },
                    };
                }
                if (name === 'viccs-ui') {
                    return {
                        notify: () => {},
                        book: { registerPageProvider: (p) => { bookProvider = p; } },
                    };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            onClient: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
        },
    };

    vm.runInNewContext(serverSrc, sandbox, { filename: 'viccs-spells/server/main.js' });

    return {
        player,
        events,
        clientEvents,
        emittedClient,
        logs,
        setAssignmentsCalls,
        getBookProvider: () => bookProvider,
        getSpellsApi: () => exportsMap.get('spells'),
    };
}

test('1. Migration v3 adiciona active_loadout_index e saveActiveLoadoutIndex/saveSlots se preservam mutuamente', async () => {
    const dbBundle = createInMemorySpellsMysql();
    const db = createDatabase({ mysql: dbBundle.mysql, logger: { info() {} } });
    await db.init();

    assert.deepEqual(dbBundle.migrations[0].versions, [1, 2, 3]);
    assert.match(dbBundle.migrations[0].statements[2][0], /active_loadout_index\s+TINYINT UNSIGNED NOT NULL DEFAULT 0/i);

    await db.saveSlots(32, ['Lumos', 'Accio', 'Bombarda', null]);
    await db.saveActiveLoadoutIndex(32, 2);

    assert.equal(await db.getActiveLoadoutIndex(32), 2);
    const slotRowAfterIdx = await db.getSlots(32);
    assert.equal(slotRowAfterIdx.slot_1, 'Lumos');
    assert.equal(slotRowAfterIdx.slot_2, 'Accio');
    assert.equal(slotRowAfterIdx.slot_3, 'Bombarda');
    assert.equal(slotRowAfterIdx.active_loadout_index, 2);

    await db.saveSlots(32, ['Incendio', 'Confringo', null, null]);
    assert.equal(await db.getActiveLoadoutIndex(32), 2, 'saveSlots deve preservar active_loadout_index');
});

test('2. Troca I->II->III->IV projeta grid[activeIdx] no diamante nativo 0 sem perder os 4 conjuntos reais', async () => {
    const dbBundle = createInMemorySpellsMysql();
    const db = createDatabase({ mysql: dbBundle.mysql, logger: { info() {} } });
    await db.init();

    const assignments = [];
    const svc = createLoadoutService({
        database: db,
        hmpSpells: {
            loadouts: {
                setAssignments: async (_p, matrix, meta) => {
                    assignments.push({ matrix, meta });
                    return true;
                },
            },
        },
        isNativeSpell: (id) => String(id).toLowerCase() !== 'episkey' && String(id).toLowerCase() !== 'revelio',
        resolveNativeName: spellsService.resolveNativeLoadoutSpellName,
    });

    const player = { id: 10, connected: true };
    await svc.setLoadout(35, 0, ['Lumos', 'Bombarda', 'Episkey', 'Accio'], { player });
    await svc.setLoadout(35, 1, ['Levioso', 'Depulso', 'Revelio', 'Descendo'], { player });
    await svc.setLoadout(35, 2, ['Incendio', 'Confringo', 'Glacius', 'Diffindo'], { player });
    await svc.setLoadout(35, 3, ['AvadaKedavra', 'Crucio', 'Imperius', 'Expelliarmus'], { player });

    // snapshot antes do ciclo
    const saveSlotsBefore = dbBundle.counters.saveSlots;
    assignments.length = 0;

    // I (0) -> II (1) -> III (2) -> IV (3) -> I (0)
    const expectedRows = [
        ['Levioso', 'Depulso', null, 'Descendo'],
        ['Incendio', 'Confringo', 'Glacius', 'Diffindo'],
        ['AvadaKedavra', 'Crucio', 'Imperius', 'Expelliarmus'],
        ['Lumos', 'Expulso', null, 'Accio'],
    ];

    for (let step = 0; step < 4; step++) {
        const res = await svc.cycleLoadout(35, 1, { player });
        const last = assignments[assignments.length - 1];
        assert.deepEqual(last.matrix[0], expectedRows[step], `ciclo ${step + 1} deve projetar conjunto ativo no diamante 0`);
        assert.deepEqual(last.matrix[1], [null, null, null, null]);
        assert.deepEqual(last.matrix[2], [null, null, null, null]);
        assert.deepEqual(last.matrix[3], [null, null, null, null]);
        assert.equal(res.activeLoadoutRoman, LOADOUT_ROMAN[(step + 1) % 4]);
    }

    assert.equal(dbBundle.counters.saveSlots, saveSlotsBefore, 'setActiveLoadout/cycleLoadout nunca deve sobrescrever viccs_character_spell_slots');

    // Confirma que os 4 conjuntos reais continuam intactos no DB
    const all = await svc.getLoadouts(35);
    assert.deepEqual(all.loadouts[0], ['Lumos', 'Bombarda', 'Episkey', 'Accio']);
    assert.deepEqual(all.loadouts[1], ['Levioso', 'Depulso', 'Revelio', 'Descendo']);
    assert.deepEqual(all.loadouts[2], ['Incendio', 'Confringo', 'Glacius', 'Diffindo']);
    assert.deepEqual(all.loadouts[3], ['AvadaKedavra', 'Crucio', 'Imperius', 'Expelliarmus']);

    // syncNativeLoadouts NUNCA sobrescreve grid[0] com fallbackSlots
    await svc.syncNativeLoadouts(player, 35, { reason: 'ignore-fallback', fallbackSlots: ['Wingardium', null, null, null] });
    const afterFallback = await svc.getLoadouts(35);
    assert.deepEqual(afterFallback.loadouts[0], ['Lumos', 'Bombarda', 'Episkey', 'Accio']);
    assert.deepEqual(assignments[assignments.length - 1].matrix[0], ['Lumos', 'Expulso', null, 'Accio']);
});

test('3. In-flight deduplication em loadForCharacter migra chars #32/#35 apenas 1x em chamadas simultaneas', async () => {
    const dbBundle = createInMemorySpellsMysql({ delayMs: 25 });
    const db = createDatabase({ mysql: dbBundle.mysql, logger: { info() {} } });
    await db.init();
    await db.saveSlots(32, ['Lumos', 'Accio', null, null]);

    const infoLogs = [];
    const svc = createLoadoutService({
        database: db,
        logger: { info: (m) => infoLogs.push(String(m)), warn() {}, debug() {} },
    });

    const [a, b, c] = await Promise.all([
        svc.loadForCharacter(32),
        svc.loadForCharacter(32),
        svc.loadForCharacter(32),
    ]);

    assert.deepEqual(a, b);
    assert.deepEqual(b, c);
    assert.deepEqual(a[0], ['Lumos', 'Accio', null, null]);
    assert.equal(dbBundle.counters.getLoadouts, 1, 'deve consultar viccs_character_spell_loadouts 1x');
    assert.equal(dbBundle.counters.getSlots, 1, 'deve consultar viccs_character_spell_slots legado 1x');
    assert.equal(dbBundle.counters.saveLoadout, 4, 'deve migrar e salvar os 4 rows exatamente 1x');
    assert.equal(infoLogs.filter((l) => l.includes('Migração suave')).length, 1, 'log de migração deve ocorrer 1x');
});

test('4. Persistencia de active_loadout_index + 4x4 atraves de unload/relog/restart sem corromper grid[0]', async () => {
    const dbBundle = createInMemorySpellsMysql();
    const db = createDatabase({ mysql: dbBundle.mysql, logger: { info() {} } });
    await db.init();

    // Seed personagem 32
    for (const s of ['Lumos', 'Accio', 'Levioso', 'Depulso', 'Bombarda', 'Incendio']) {
        await db.learnSpell(32, s, 'lesson');
    }
    await db.saveSlots(32, ['Lumos', 'Accio', null, null]);
    await db.saveLoadout(32, 0, ['Lumos', 'Accio', null, null]);
    await db.saveLoadout(32, 1, ['Levioso', 'Depulso', null, null]);
    await db.saveLoadout(32, 2, ['Bombarda', 'Incendio', null, null]);
    await db.saveLoadout(32, 3, [null, null, null, null]);

    // Sessão 1
    const env1 = bootServerWithRealDb({ dbBundle, characterId: 32 });
    await flush(30);
    await env1.events.get('hmp:character:loaded')?.({ session: { player: env1.player }, character: { id: 32 } });
    await flush(30);

    // Ativa conjunto III (idx 2) via evento de cliente
    await env1.clientEvents.get('viccs:spells:loadout:set')?.(env1.player, JSON.stringify({ loadoutIndex: 2 }));
    await flush(30);

    assert.equal(await db.getActiveLoadoutIndex(32), 2);
    const slotRowAfterSwitch = await db.getSlots(32);
    assert.deepEqual(
        [slotRowAfterSwitch.slot_1, slotRowAfterSwitch.slot_2, slotRowAfterSwitch.slot_3, slotRowAfterSwitch.slot_4],
        ['Lumos', 'Accio', null, null],
        'trocar para conjunto III não pode corromper slots de I',
    );
    const lastState1 = env1.emittedClient.filter((e) => e.ev === 'viccs:spells:state').at(-1)?.payload;
    assert.equal(lastState1.activeLoadoutIndex, 2);
    assert.equal(lastState1.activeLoadoutRoman, 'III');
    assert.equal(lastState1.loadouts.length, 4);
    assert.equal(lastState1.slots[0].spellId, 'Bombarda');
    assert.deepEqual(env1.setAssignmentsCalls.at(-1).matrix[0], ['Expulso', 'Incendio', null, null]);

    // Simula unload + restart total (nova VM + nova memória)
    env1.events.get('hmp:character:unloading')?.({ character: { id: 32 } });
    const env2 = bootServerWithRealDb({ dbBundle, characterId: 32 });
    await flush(30);
    await env2.events.get('hmp:character:loaded')?.({ session: { player: env2.player }, character: { id: 32 } });
    await flush(30);

    const lastState2 = env2.emittedClient.filter((e) => e.ev === 'viccs:spells:state').at(-1)?.payload;
    assert.equal(lastState2.activeLoadoutIndex, 2, 'relog deve restaurar conjunto III');
    assert.equal(lastState2.activeLoadoutRoman, 'III');
    assert.deepEqual(lastState2.loadouts[0], ['Lumos', 'Accio', null, null], 'grid[0] intacto após relog');
    assert.deepEqual(lastState2.loadouts[2], ['Bombarda', 'Incendio', null, null], 'grid[2] intacto após relog');
    assert.deepEqual(env2.setAssignmentsCalls.at(-1).matrix[0], ['Expulso', 'Incendio', null, null]);
});

test('5. assignSlotForPlayer faz 1x setAssignments, respeita allowDuplicateSlots, unlearn limpa 4 conjuntos, reset chama forgetCharacter', async () => {
    const dbBundle = createInMemorySpellsMysql();
    const db = createDatabase({ mysql: dbBundle.mysql, logger: { info() {} } });
    await db.init();

    for (const s of ['Lumos', 'Accio', 'Bombarda']) {
        await db.learnSpell(35, s, 'lesson');
    }
    await db.saveSlots(35, ['Lumos', 'Bombarda', null, null]);
    await db.saveLoadout(35, 0, ['Lumos', 'Bombarda', null, null]);
    await db.saveLoadout(35, 1, ['Bombarda', 'Accio', null, null]);
    await db.saveLoadout(35, 2, ['Accio', null, 'Bombarda', null]);
    await db.saveLoadout(35, 3, [null, null, null, 'Bombarda']);

    const env = bootServerWithRealDb({
        dbBundle,
        characterId: 35,
        configOverride: { featureToggles: { ...defaultCfg.featureToggles, allowDuplicateSlots: true } },
    });
    await flush(30);
    await env.events.get('hmp:character:loaded')?.({ session: { player: env.player }, character: { id: 35 } });
    await flush(30);

    // assignSlotForPlayer deve sincronizar exatamente 1x e respeitar allowDuplicateSlots=true
    env.setAssignmentsCalls.length = 0;
    const api = env.getSpellsApi();
    const assignRes = await api.assignSlot(env.player, 2, 'Lumos');
    assert.equal(assignRes.ok, true);
    assert.equal(env.setAssignmentsCalls.length, 1, 'assignSlotForPlayer deve chamar setAssignments exatamente 1x');
    assert.deepEqual(env.setAssignmentsCalls[0].matrix[0], ['Lumos', 'Expulso', 'Lumos', null]);

    // unlearnSpell limpa Bombarda de todos os 4 loadouts!
    await api.unlearnSpell(env.player, 'Bombarda', 'test');
    const afterUnlearn = await db.getLoadouts(35);
    for (const row of afterUnlearn) {
        const vals = [row.slot_1, row.slot_2, row.slot_3, row.slot_4];
        assert.equal(vals.some((v) => String(v || '').toLowerCase() === 'bombarda'), false, `loadout ${row.loadout_index} ainda tinha Bombarda`);
    }

    // canUseLearnedSpell mantém voz fora dos slots
    const lSvc = createLoadoutService({ database: db });
    assert.equal(lSvc.canUseLearnedSpell(['Lumos', 'Reparo'], 'Reparo'), true);
    assert.equal(lSvc.canUseLearnedSpell(['Lumos'], 'AvadaKedavra'), false);

    // resetCharacterProgress limpa DB e esquece cache (forgetCharacter)
    await api.resetCharacterProgress(35);
    assert.equal((await db.getLoadouts(35)).length, 0);
    assert.equal(await db.getSlots(35), null);
});

test('6. Book provider e UI (K + Livro) removem "(sem conjuntos)", expõem seletor I-IV e ação set-loadout', async () => {
    const dbBundle = createInMemorySpellsMysql();
    const db = createDatabase({ mysql: dbBundle.mysql, logger: { info() {} } });
    await db.init();
    await db.learnSpell(40, 'Lumos', 'starter');
    await db.learnSpell(40, 'Accio', 'lesson');
    await db.saveSlots(40, ['Lumos', null, null, null]);
    await db.saveLoadout(40, 0, ['Lumos', null, null, null]);
    await db.saveLoadout(40, 1, ['Accio', null, null, null]);

    const env = bootServerWithRealDb({ dbBundle, characterId: 40 });
    await flush(30);
    const provider = env.getBookProvider();
    assert.ok(provider);

    const resolved1 = await provider.resolve(env.player);
    assert.equal(resolved1.statusText.includes('sem conjuntos'), false);
    assert.match(resolved1.statusText, /Conjunto I ativo/i);

    const switchRes = await provider.onAction(env.player, { actionId: 'set-loadout', loadoutIndex: 1 });
    assert.equal(switchRes.ok, true);
    assert.match(switchRes.message, /Conjunto II ativado/i);
    assert.equal(await db.getActiveLoadoutIndex(40), 1);

    const resolved2 = await provider.resolve(env.player);
    assert.equal(resolved2.grimoire.activeLoadoutIndex, 1);
    assert.equal(resolved2.grimoire.activeLoadoutRoman, 'II');

    // Checa rate limit no evento de cliente viccs:spells:loadout:cycle
    const limitedEnv = bootServerWithRealDb({ dbBundle, characterId: 40, rateLimitAllow: false });
    await flush(30);
    limitedEnv.setAssignmentsCalls.length = 0;
    await limitedEnv.clientEvents.get('viccs:spells:loadout:cycle')?.(limitedEnv.player, JSON.stringify({ delta: 1 }));
    assert.equal(limitedEnv.setAssignmentsCalls.length, 0, 'rate limit deve bloquear ciclo');

    // Checa arquivos de UI
    const spellsHtml = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-spells/ui/index.html'), 'utf8');
    const spellsJs = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-spells/ui/app.js'), 'utf8');
    const bookJs = fs.readFileSync(path.resolve(__dirname, '../resources/viccs-ui/ui/book/app.js'), 'utf8');

    assert.match(spellsHtml, /id="loadoutSelector"/);
    assert.match(spellsJs, /Equipar no Conjunto \$\{activeLoadoutRoman\} · Espaço \$\{selectedSlotIndex \+ 1\}/);
    assert.match(spellsJs, /viccs:spells:ui:loadout:set/);
    assert.equal(bookJs.includes('sem conjuntos'), false);
    assert.match(bookJs, /actionId:\s*'set-loadout'/);
    assert.match(bookJs, /Equipar no Conjunto \$\{activeLoadoutRoman\} · Espaço \$\{grimoireSelectedSlotIndex \+ 1\}/);
});
