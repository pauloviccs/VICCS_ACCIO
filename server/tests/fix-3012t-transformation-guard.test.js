'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SPELLS_DIR = path.resolve(__dirname, '../resources/viccs-spells');
const defaultCfg = JSON.parse(fs.readFileSync(path.join(SPELLS_DIR, 'config/default.json'), 'utf8'));
const balanceLive = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../data/viccs-spells-balance.json'), 'utf8'),
);
const serverSrc = fs.readFileSync(path.join(SPELLS_DIR, 'server/main.js'), 'utf8');
const clientSrc = fs.readFileSync(path.join(SPELLS_DIR, 'client/main.js'), 'utf8');
const spellsService = require(path.join(SPELLS_DIR, 'server/service'));
const loadoutServiceMod = require(path.join(SPELLS_DIR, 'server/loadout-service'));
const pvpGateMod = require(path.join(SPELLS_DIR, 'server/pvp-gate'));
const healReviveMod = require(path.join(SPELLS_DIR, 'server/heal-revive'));
const accioProtegoMod = require(path.join(SPELLS_DIR, 'server/accio-protego-repro'));

function bootServerHarness({ initialNow = 1_000_000, characterId = 3012, learned = ['Accio', 'Transformation', 'Lumos'] } = {}) {
    let fakeNow = initialNow;
    class FakeDate extends Date {
        static now() { return fakeNow; }
    }

    const events = new Map();
    const clientEvents = new Map();
    const emittedClient = [];
    const notifications = [];
    const infoLogs = [];
    const warnLogs = [];
    let manaState = 100;
    let manaConsumeCalls = 0;

    const loadoutRows = new Map([
        [0, ['Accio', 'Lumos', null, null]],
        [1, ['Transformation', 'Accio', null, null]],
        [2, [null, null, null, null]],
        [3, [null, null, null, null]],
    ]);
    let activeLoadoutIndex = 0;

    const player = {
        id: 700,
        nickname: 'Tester3012t',
        connected: true,
        position: { x: 0, y: 0, z: 0 },
        rotation: { yaw: 0 },
        virtualWorld: 0,
        emit: (ev, raw) => emittedClient.push({ ev, payload: JSON.parse(raw) }),
    };

    const sandbox = {
        module: { exports: {} },
        exports: {},
        require: (id) => {
            if (id === '../config/default.json') return defaultCfg;
            if (id === '../config/balance.default.json') return balanceLive;
            if (id === './service') return spellsService;
            if (id === './database') {
                return {
                    createDatabase: () => ({
                        init: async () => {},
                        listLearned: async () => learned.map((spell_id) => ({ spell_id })),
                        getSlots: async () => ({
                            slot_1: loadoutRows.get(activeLoadoutIndex)[0],
                            slot_2: loadoutRows.get(activeLoadoutIndex)[1],
                            slot_3: loadoutRows.get(activeLoadoutIndex)[2],
                            slot_4: loadoutRows.get(activeLoadoutIndex)[3],
                            slot_5: null,
                        }),
                        getLoadouts: async () => ([0, 1, 2, 3].map((idx) => {
                            const r = loadoutRows.get(idx);
                            return {
                                loadout_index: idx,
                                slot_1: r[0],
                                slot_2: r[1],
                                slot_3: r[2],
                                slot_4: r[3],
                                is_active: idx === activeLoadoutIndex ? 1 : 0,
                            };
                        })),
                        saveLoadout: async (_cid, idx, slots) => {
                            loadoutRows.set(idx, [...slots]);
                        },
                        setActiveLoadout: async (_cid, idx) => {
                            activeLoadoutIndex = idx;
                        },
                        learnSpell: async () => {},
                        unlearnSpell: async () => {},
                        saveSlots: async () => {},
                        deleteCharacterSpells: async () => {},
                    }),
                };
            }
            if (id === './loadout-service') return loadoutServiceMod;
            if (id === './pvp-gate') return pvpGateMod;
            if (id === './heal-revive') return healReviveMod;
            if (id === './accio-protego-repro') return accioProtegoMod;
            throw new Error(`Unexpected require: ${id}`);
        },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error,
        Date: FakeDate,
        Map, Set, Array, Object,
        console,
        setTimeout: (fn) => {
            const h = { fn };
            return h;
        },
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        PlayerManager: { getById: () => player, getAll: () => [player] },
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: {
                            create: () => ({
                                info: (msg) => infoLogs.push(String(msg)),
                                warn: (msg) => warnLogs.push(String(msg)),
                                error: (msg) => warnLogs.push(`ERROR:${String(msg)}`),
                                debug: () => {},
                            }),
                        },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-mysql') return {};
                if (name === 'hmp-core') {
                    return { characters: { active: () => ({ id: characterId, name: 'Tester3012t' }) } };
                }
                if (name === 'hmp-spells') {
                    return {
                        catalog: { resolve: (sp) => `Spell_${sp}` },
                        grants: { list: async () => learned, grant: async () => true, revoke: async () => true },
                        loadouts: { setAssignments: async () => true },
                        policy: { sync: async () => ({}) },
                    };
                }
                if (name === 'viccs-core') {
                    return {
                        config: { load: (k, fb) => (k === 'viccs-spells-balance' ? balanceLive : fb) },
                        registry: { register: () => {} },
                        ecosystem: {
                            getApi: (mod) => {
                                if (mod === 'viccs-needs') {
                                    return {
                                        needs: {
                                            consumeMana: async (_p, cost) => {
                                                manaConsumeCalls++;
                                                manaState = Math.round((manaState - cost) * 100) / 100;
                                                return { ok: true, spent: cost, remaining: manaState };
                                            },
                                            setManaRegenPaused: () => {},
                                        },
                                    };
                                }
                                return null;
                            },
                        },
                    };
                }
                if (name === 'viccs-ui') {
                    return { notify: (_p, note) => notifications.push(note) };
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

    const flush = async () => {
        for (let i = 0; i < 40; i++) await Promise.resolve();
    };

    return {
        player,
        events,
        clientEvents,
        emittedClient,
        notifications,
        infoLogs,
        warnLogs,
        flush,
        getMana: () => manaState,
        getManaConsumeCalls: () => manaConsumeCalls,
        getCastDiagLogs: () => infoLogs.filter((l) => l.includes('[cast-diag]')),
        advanceTime: (ms) => { fakeNow += ms; },
        getLastSpellState: () => emittedClient.filter((e) => e.ev === 'viccs:spells:state').at(-1)?.payload || null,
        getCooldownMs: (spellId) => {
            const state = emittedClient.filter((e) => e.ev === 'viccs:spells:state').at(-1)?.payload;
            const slot = state?.slots?.find((s) => s?.spellId?.toLowerCase() === spellId.toLowerCase());
            return Number(slot?.cooldownRemainingMs || 0);
        },
    };
}

function bootClientHarness({ initialNow = 2_000_000, diamondSlots = ['Accio', 'Lumos', null, null], nativeCooldowns = [] } = {}) {
    let fakeNow = initialNow;
    class FakeDate extends Date {
        static now() { return fakeNow; }
    }

    const clientEvents = new Map();
    const emitted = [];
    const castCalls = [];
    const infoLogs = [];
    let currentDiamondSlots = [...diamondSlots];
    let currentNativeCooldowns = [...nativeCooldowns];

    const sandbox = {
        console,
        Date: FakeDate,
        Math, JSON, Number, String, Boolean, Error, Array, Object, Map, Set,
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: {
            get: () => ({
                logger: {
                    create: () => ({
                        info: (msg) => infoLogs.push(String(msg)),
                        warn: () => {},
                    }),
                },
                input: {
                    shortcuts: { register: () => () => {} },
                    controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: (ev, raw) => emitted.push({ ev, data: typeof raw === 'string' ? JSON.parse(raw) : raw }),
            emitServer: () => {},
        },
        Web: { createView: () => -1, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {} },
        Spells: {
            currentLoadout: () => 0,
            loadout: () => ({ slots: currentDiamondSlots }),
            cast: (idx) => castCalls.push(idx),
            cooldowns: () => currentNativeCooldowns,
        },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-spells/client/main.js' });

    return {
        clientEvents,
        emitted,
        castCalls,
        infoLogs,
        getCastDiagLogs: () => infoLogs.filter((l) => l.includes('[cast-diag]')),
        advanceTime: (ms) => { fakeNow += ms; },
        setDiamondSlots: (s) => { currentDiamondSlots = [...s]; },
        setNativeCooldowns: (cds) => { currentNativeCooldowns = [...cds]; },
        getLastHudSync: () => [...emitted].reverse().find((e) => e.ev === 'viccs:spells:hudSync')?.data || null,
    };
}

test('3012t: hmp:spells:cast de Transformation logo apos loadout:cycle e suprimido sem mana/cooldown/toast', async () => {
    const env = bootServerHarness();
    await env.flush();

    env.events.get('hmp:character:loaded')?.({ session: { player: env.player }, character: { id: 3012 } });
    await env.flush();

    // Avança alem da janela de sync inicial
    env.advanceTime(1500);
    await env.clientEvents.get('viccs:spells:loadout:cycle')?.(env.player, JSON.stringify({ delta: 1 }));
    await env.flush();

    const manaBefore = env.getMana();
    const consumeBefore = env.getManaConsumeCalls();
    const notifBefore = env.notifications.length;

    // 100ms apos loadout:cycle -> dentro da janela de 700ms
    env.advanceTime(100);
    env.events.get('hmp:spells:cast')?.({ player: env.player, character: { id: 3012 }, spell: 'Transformation' });
    await env.flush();

    assert.equal(env.getMana(), manaBefore, 'nao deve gastar mana durante loadout_sync_window');
    assert.equal(env.getManaConsumeCalls(), consumeBefore, 'nao deve chamar consumeMana');
    assert.equal(env.notifications.length, notifBefore, 'nao deve emitir toast');
    assert.equal(env.getCooldownMs('Transformation'), 0, 'nao deve gravar cooldown');
    assert.ok(
        env.getCastDiagLogs().some((l) => l.includes('spellId=Transformation') && l.includes('suppressed=true') && l.includes('reason=loadout_sync_window')),
        'deve registrar [cast-diag] de loadout_sync_window',
    );
});

test('3012t: hmp:spells:cast de Transformation durante coleta ativa e suprimido', async () => {
    const env = bootServerHarness();
    await env.flush();

    env.events.get('hmp:character:loaded')?.({ session: { player: env.player }, character: { id: 3012 } });
    await env.flush();
    env.advanceTime(1500);

    // Inicia coleta via evento real do viccs-lifeskills
    env.events.get('viccs:lifeskill:gatherStarted')?.({
        player: env.player,
        characterId: 3012,
        nodeId: 'herb_1',
        durationMs: 2500,
    });

    env.advanceTime(200);
    const manaBefore = env.getMana();
    const notifBefore = env.notifications.length;

    env.events.get('hmp:spells:cast')?.({ player: env.player, character: { id: 3012 }, spell: 'Transformation' });
    await env.flush();

    assert.equal(env.getMana(), manaBefore, 'nao deve gastar mana durante coleta');
    assert.equal(env.notifications.length, notifBefore, 'nao deve emitir toast durante coleta');
    assert.equal(env.getCooldownMs('Transformation'), 0, 'nao deve gravar cooldown durante coleta');
    assert.ok(
        env.getCastDiagLogs().some((l) => l.includes('spellId=Transformation') && l.includes('gathering=true') && l.includes('suppressed=true') && l.includes('reason=gathering_active')),
        'deve registrar [cast-diag] de gathering_active',
    );

    // Ao cancelar/terminar coleta, Transformation manual volta a funcionar
    env.events.get('viccs:lifeskill:gatherCancelled')?.({
        player: env.player,
        nodeId: 'herb_1',
        reason: 'moved',
    });
    env.advanceTime(500);
    env.events.get('hmp:spells:cast')?.({ player: env.player, character: { id: 3012 }, spell: 'Transformation' });
    await env.flush();

    assert.ok(env.getMana() < manaBefore, 'apos coleta encerrada, Transformation manual deve gastar mana normalmente');
});

test('3012t: hmp:spells:cast manual de Transformation fora das janelas funciona e eco duplicado (<450ms) e suprimido', async () => {
    const env = bootServerHarness();
    await env.flush();

    env.events.get('hmp:character:loaded')?.({ session: { player: env.player }, character: { id: 3012 } });
    await env.flush();

    // Vai para o loadout 1 (onde Transformation esta no slot 1) e espera janela expirar
    env.advanceTime(1500);
    await env.clientEvents.get('viccs:spells:loadout:set')?.(env.player, JSON.stringify({ loadoutIndex: 1 }));
    await env.flush();
    env.advanceTime(1000);

    const manaBefore = env.getMana();
    env.events.get('hmp:spells:cast')?.({ player: env.player, character: { id: 3012 }, spell: 'Transformation' });
    await env.flush();

    const manaAfterFirst = env.getMana();
    assert.ok(manaAfterFirst < manaBefore, 'uso manual legitimo de Transformation deve consumir mana');
    assert.ok(env.getCooldownMs('Transformation') > 0, 'uso manual legitimo deve aplicar cooldown');
    assert.ok(
        env.getCastDiagLogs().some((l) => l.includes('spellId=Transformation') && l.includes('suppressed=false') && l.includes('reason=activated')),
        'deve logar [cast-diag] da ativacao manual',
    );

    const notifAfterFirst = env.notifications.length;
    const consumeAfterFirst = env.getManaConsumeCalls();

    // Eco nativo duplicado 150ms depois (<450ms) -> suprimido!
    env.advanceTime(150);
    env.events.get('hmp:spells:cast')?.({ player: env.player, character: { id: 3012 }, spell: 'Transformation' });
    await env.flush();

    assert.equal(env.getMana(), manaAfterFirst, 'eco duplicado nao deve gastar mana');
    assert.equal(env.getManaConsumeCalls(), consumeAfterFirst, 'eco duplicado nao deve chamar consumeMana');
    assert.equal(env.notifications.length, notifAfterFirst, 'eco duplicado nao deve gerar toast de cooldown');
    assert.ok(
        env.getCastDiagLogs().some((l) => l.includes('spellId=Transformation') && l.includes('suppressed=true') && l.includes('reason=native_duplicate_echo')),
        'deve logar [cast-diag] de native_duplicate_echo',
    );
});

test('3012t: client castApproved com diamondSlot === -1 NAO chama Spells.cast(fallbackSlot)', () => {
    const client = bootClientHarness({
        diamondSlots: ['Transformation', 'Accio', null, null],
    });

    // Servidor aprovou 'Incendio' no slot 1, mas no diamante nativo slot 0 esta 'Transformation'!
    client.clientEvents.get('viccs:spells:castApproved')?.(JSON.stringify({
        spellId: 'Incendio',
        slot: 1,
        nativeCast: true,
        active: true,
        cooldownMs: 4000,
    }));

    assert.equal(client.castCalls.length, 0, 'NAO deve chamar Spells.cast(0) quando diamondSlot === -1');
    assert.ok(
        client.getCastDiagLogs().some((l) => l.includes('spellId=Incendio') && l.includes('suppressed=true') && l.includes('reason=diamond_slot_not_found')),
        'deve logar [cast-diag] com diamond_slot_not_found',
    );

    // Quando o feitico EXISTE no diamante nativo (ex.: Transformation no slot 0), uso manual continua funcionando
    client.clientEvents.get('viccs:spells:castApproved')?.(JSON.stringify({
        spellId: 'Transformation',
        slot: 1,
        nativeCast: true,
        active: true,
        cooldownMs: 8000,
    }));
    assert.deepEqual(client.castCalls, [0], 'deve chamar Spells.cast(0) quando Transformation esta realmente no slot 0');
});

test('3012t: syncHudWithNativeCooldowns nao ressuscita cooldown fantasma na janela pos-troca de loadout e loga localSpellCast', () => {
    const client = bootClientHarness({
        diamondSlots: ['Transformation', 'Accio', null, null],
        nativeCooldowns: [],
    });

    // Estado inicial: loadout 0 sem cooldown
    client.clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        activeLoadoutIndex: 0,
        slots: [
            { slot: 1, spellId: 'Accio', name: 'Accio', cooldownRemainingMs: 0, cooldownEndsAt: 0 },
            { slot: 2, spellId: 'Lumos', name: 'Lumos', cooldownRemainingMs: 0, cooldownEndsAt: 0 },
        ],
    }));

    // Troca para loadout 1 trazendo Transformation
    client.advanceTime(1000);
    client.setNativeCooldowns([
        { spell: '/Game/Gameplay/Phoenix/Spells/Transformation/BP_Transformation', remaining: 12, total: 15 },
    ]);
    client.clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        activeLoadoutIndex: 1,
        slots: [
            { slot: 1, spellId: 'Transformation', name: 'Transformation', cooldownRemainingMs: 0, cooldownEndsAt: 0 },
            { slot: 2, spellId: 'Accio', name: 'Accio', cooldownRemainingMs: 0, cooldownEndsAt: 0 },
        ],
    }));

    // 200ms apos troca (<700ms): cooldown nativo novo NAO pode ser importado
    client.advanceTime(200);
    client.clientEvents.get('spellCooldownChanged')?.();
    let hud = client.getLastHudSync();
    assert.equal(Number(hud.slots[0].cooldownRemainingMs || 0), 0, 'cooldown fantasma de Transformation deve ser ignorado na janela de 700ms');
    assert.ok(
        client.getCastDiagLogs().some((l) => l.includes('source=sync_hud_native_cd') && l.includes('spellId=Transformation') && l.includes('suppressed=true') && l.includes('reason=loadout_sync_window')),
        'deve logar [cast-diag] da supressao de cooldown na janela pos-loadout',
    );

    // Apos passar da janela (>700ms), cooldown nativo real E mesclado normalmente
    client.advanceTime(700);
    client.clientEvents.get('spellCooldownChanged')?.();
    hud = client.getLastHudSync();
    assert.equal(hud.slots[0].cooldownRemainingMs, 12000, 'apos a janela de 700ms cooldown nativo legitimo deve ser mesclado');

    // localSpellCast durante coleta loga [cast-diag] com gathering=true sem bloquear
    client.clientEvents.get('viccs:lifeskill:gatherStarted')?.(JSON.stringify({ durationMs: 2000 }));
    client.clientEvents.get('localSpellCast')?.('/Game/Gameplay/Phoenix/Spells/Transformation/BP_Transformation');
    assert.ok(
        client.getCastDiagLogs().some((l) => l.includes('source=local_spell_cast') && l.includes('spellId=Transformation') && l.includes('gathering=true') && l.includes('suppressed=false')),
        'localSpellCast deve registrar [cast-diag] com gathering=true',
    );
});
