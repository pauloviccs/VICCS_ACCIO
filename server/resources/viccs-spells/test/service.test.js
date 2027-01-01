'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const defaultConfig = require('../config/default.json');
const {
    MAX_SPELL_SLOTS,
    clampSlotCount,
    normalizeSpellId,
    createInitialSlots,
    normalizeLearnedList,
    normalizeSlotsRow,
    migrateLegacySlot5,
    assignSpellSlot,
    buildSpellsPayload,
} = require('../server/service');

test('Starter configuration grants ONLY Lumos and puts Lumos in slot 1 with slots 2-4 empty (MAX_SPELL_SLOTS = 4)', () => {
    assert.equal(MAX_SPELL_SLOTS, 4);
    assert.equal(defaultConfig.panel.slotCount, 4);
    assert.deepEqual(defaultConfig.starter.initialSpells, ['Lumos']);
    assert.deepEqual(defaultConfig.starter.initialSlots, ['Lumos', null, null, null]);
    const learned = normalizeLearnedList([], defaultConfig.starter, defaultConfig.catalog);
    assert.deepEqual(learned, ['Lumos']);

    const slots = createInitialSlots(defaultConfig.starter, 5, defaultConfig.catalog);
    assert.deepEqual(slots, ['Lumos', null, null, null]);
    assert.equal(clampSlotCount(5), 4);
    assert.equal(clampSlotCount(99), 4);
});

test('assignSpellSlot rejects unlearned spells and duplicate slots when allowDuplicateSlots is false', () => {
    const learned = ['Lumos', 'Accio', 'Revelio'];
    const currentSlots = ['Lumos', null, null, null];

    const unlearnedRes = assignSpellSlot({
        slots: currentSlots,
        learned,
        slotIndex: 1,
        spellId: 'Incendio',
        allowDuplicateSlots: false,
        catalog: defaultConfig.catalog,
    });
    assert.equal(unlearnedRes.ok, false);

    const dupRes = assignSpellSlot({
        slots: currentSlots,
        learned,
        slotIndex: 2,
        spellId: 'Lumos',
        allowDuplicateSlots: false,
        catalog: defaultConfig.catalog,
    });
    assert.equal(dupRes.ok, false);

    const fixedRes = assignSpellSlot({
        slots: currentSlots,
        learned,
        slotIndex: 1,
        spellId: 'revelio',
        allowDuplicateSlots: false,
        catalog: defaultConfig.catalog,
    });
    assert.equal(fixedRes.ok, false);
    assert.equal(fixedRes.code, 'spell_not_equippable_in_slot');

    const validRes = assignSpellSlot({
        slots: currentSlots,
        learned,
        slotIndex: 1,
        spellId: 'accio',
        allowDuplicateSlots: false,
        catalog: defaultConfig.catalog,
    });
    assert.equal(validRes.ok, true);
    assert.deepEqual(validRes.slots, ['Lumos', 'Accio', null, null]);
});

test('assignSpellSlot rejects invalid slot indices (including legacy slot 5 / index 4) and supports clearing slots', () => {
    const invalid4 = assignSpellSlot({
        slots: ['Lumos', null, null, null],
        learned: ['Lumos'],
        slotIndex: 4,
        spellId: 'Lumos',
        slotCount: 5,
        catalog: defaultConfig.catalog,
    });
    assert.equal(invalid4.ok, false);

    const invalid5 = assignSpellSlot({
        slots: ['Lumos', null, null, null],
        learned: ['Lumos'],
        slotIndex: 5,
        spellId: 'Lumos',
        catalog: defaultConfig.catalog,
    });
    assert.equal(invalid5.ok, false);

    const cleared = assignSpellSlot({
        slots: ['Lumos', null, null, null],
        learned: ['Lumos'],
        slotIndex: 0,
        spellId: null,
        catalog: defaultConfig.catalog,
    });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.slots[0], null);
});

test('normalizeSlotsRow strips unlearned spells and buildSpellsPayload caps strictly at 4 HUD slots', () => {
    const learned = ['Lumos'];
    const row = { slot_1: 'Lumos', slot_2: 'Incendio', slot_3: null, slot_4: null, slot_5: 'Accio' };
    const sanitized = normalizeSlotsRow(row, learned, defaultConfig.starter, 5, defaultConfig.catalog);
    assert.deepEqual(sanitized, ['Lumos', null, null, null]);

    assert.equal(normalizeSpellId('lumos', defaultConfig.catalog), 'Lumos');
    const payload = buildSpellsPayload({
        learned,
        slots: ['Lumos', null, null, null, 'Bombarda'],
        activeSpell: 'Lumos',
        catalog: defaultConfig.catalog,
    });
    assert.equal(payload.learnedCount, 1);
    assert.equal(payload.slots.length, 4);
    assert.equal(payload.slots[0].active, true);
    assert.equal(payload.slots[3].empty, true);
});

test('Grimoire shortcut (K) uses object registration compatible with hmp-lib', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const spellsClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    assert.match(spellsClient, /shortcuts\.register\(\{\s*resource:\s*RESOURCE_NAME/s);
    assert.match(spellsClient, /fw:\/\/resources\/viccs-spells\/ui\/index\.html/);
});

test('Spell dialogue policy mutes character verbal incantations while keeping spell SFX active', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    assert.equal(defaultConfig.dialoguePolicy?.enabled, true);
    assert.equal(defaultConfig.dialoguePolicy?.player, 'nonverbal');
    assert.equal(defaultConfig.dialoguePolicy?.players, 'nonverbal');

    const hmpAudioCfg = JSON.parse(
        fs.readFileSync(path.join(__dirname, '../../../data/hmp-audio.json'), 'utf8'),
    );
    assert.equal(hmpAudioCfg.dialogue?.player, 'nonverbal');
    assert.equal(hmpAudioCfg.dialogue?.players, 'nonverbal');

    const serverMain = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    assert.ok(serverMain.includes('function applySpellDialoguePolicy'));
    assert.ok(serverMain.includes('setDialoguePolicy'));
});

test('1.62.1.0.0.5q config viccs-spells-balance, dreno continuo de Lumos e cooldown ao desativar funcionam no server e client', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const { mergeSpellBalanceConfig } = require('../server/service');

    const defaultCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
    const balanceDefault = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/balance.default.json'), 'utf8'));
    const balanceExample = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-spells-balance.example.json'), 'utf8'));
    const balanceLive = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-spells-balance.json'), 'utf8'));

    assert.equal(balanceDefault.spells.Lumos.isToggle, true);
    assert.equal(balanceDefault.spells.Lumos.cooldownOnDeactivate, true);
    assert.ok(balanceDefault.spells.Lumos.manaDrainPerSecond > 0);
    assert.deepEqual(Object.keys(balanceLive.spells).length, Object.keys(balanceExample.spells).length);

    const merged = mergeSpellBalanceConfig(defaultCfg.catalog, {
        global: { manaMultiplier: 2, cooldownMultiplier: 1.5, damageMultiplier: 1 },
        spells: { Lumos: { manaCost: 3, manaDrainPerSecond: 2.5, cooldownSeconds: 4, isToggle: true, cooldownOnDeactivate: true } },
    });
    const mergedLumos = merged.find((s) => s.id === 'Lumos');
    assert.equal(mergedLumos.manaCost, 6);
    assert.equal(mergedLumos.manaDrainPerSecond, 5);
    assert.equal(mergedLumos.cooldownSeconds, 6);

    // Testa runtime de viccs-spells/server/main.js em VM
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const events = new Map();
    const clientEvents = new Map();
    const emittedClient = [];
    let manaState = 3.5;
    const regenPauseCalls = [];
    const intervals = [];

    const player = {
        id: 77,
        connected: true,
        emit: (ev, raw) => emittedClient.push({ ev, payload: JSON.parse(raw) }),
    };

    const serverSandbox = {
        module: { exports: {} },
        exports: {},
        require: (id) => {
            if (id === '../config/default.json') return defaultCfg;
            if (id === '../config/balance.default.json') return balanceLive;
            if (id === './service') return require('../server/service');
            if (id === './database') {
                return {
                    createDatabase: () => ({
                        init: async () => {},
                        listLearned: async () => [{ spell_id: 'Lumos' }, { spell_id: 'Accio' }],
                        getSlots: async () => ({ slot_1: 'Lumos', slot_2: 'Accio', slot_3: null, slot_4: null, slot_5: null }),
                        learnSpell: async () => {},
                        saveSlots: async () => {},
                        deleteCharacterSpells: async () => {},
                    }),
                };
            }
            if (id === './loadout-service') return require('../server/loadout-service');
            if (id === './pvp-gate') return require('../server/pvp-gate');
            if (id === './heal-revive') return require('../server/heal-revive');
            if (id === './accio-protego-repro') return require('../server/accio-protego-repro');
            throw new Error(`Unexpected require: ${id}`);
        },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
        console,
        setTimeout,
        clearTimeout,
        setInterval: (fn, ms) => {
            const handle = { fn, ms };
            intervals.push(handle);
            return handle;
        },
        clearInterval: () => {},
        PlayerManager: { getById: () => player, getAll: () => [player] },
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-mysql') return {};
                if (name === 'hmp-core') return { characters: { active: () => ({ id: 501, name: 'BruxoTeste' }) } };
                if (name === 'hmp-spells') {
                    return {
                        grant: async () => {},
                        slots: { load: async () => ['Lumos', 'Accio', null, null], set: async () => {} },
                    };
                }
                if (name === 'viccs-core') {
                    return {
                        config: { load: (nameKey, fb) => (nameKey === 'viccs-spells-balance' ? balanceLive : fb) },
                        registry: { register: () => {} },
                        ecosystem: {
                            getApi: (mod) => {
                                if (mod === 'viccs-needs') {
                                    return {
                                        needs: {
                                            consumeMana: async (_p, cost) => {
                                                if (manaState < cost) return { ok: false, reason: 'Mana insuficiente.' };
                                                manaState = Math.round((manaState - cost) * 100) / 100;
                                                return { ok: true, spent: cost, remaining: manaState, depleted: manaState <= 0.01 };
                                            },
                                            drainMana: async (_p, cost) => {
                                                if (manaState <= 0.01) return { ok: false, spent: 0, remaining: 0, depleted: true };
                                                const spent = Math.min(manaState, cost);
                                                manaState = Math.round((manaState - spent) * 100) / 100;
                                                const depleted = manaState <= 0.01;
                                                if (depleted) manaState = 0;
                                                return { ok: true, spent, remaining: manaState, depleted };
                                            },
                                            setManaRegenPaused: (_p, paused) => regenPauseCalls.push(Boolean(paused)),
                                        },
                                    };
                                }
                                return null;
                            },
                        },
                    };
                }
                if (name === 'viccs-ui') return { notify: () => {} };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            onClient: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
        },
    };

    vm.runInNewContext(serverSrc, serverSandbox, { filename: 'viccs-spells/server/main.js' });
    await new Promise((r) => setTimeout(r, 20));

    // Carrega personagem e simula conjuracao nativa de Lumos
    await events.get('hmp:character:loaded')?.({ session: { player }, character: { id: 501 } });
    await new Promise((r) => setTimeout(r, 10));

    events.get('hmp:spells:cast')?.({ player, character: { id: 501 }, spell: 'Lumos' });
    await new Promise((r) => setTimeout(r, 10));

    assert.ok(manaState < 10, 'conjurar Lumos deve consumir mana inicial');
    assert.equal(regenPauseCalls.at(-1), true, 'conjurar Lumos deve pausar regeneracao de mana');
    let latestState = emittedClient.filter((e) => e.ev === 'viccs:spells:state').at(-1)?.payload;
    const lumosWhileLit = latestState.slots.find((s) => s.spellId === 'Lumos');
    assert.equal(lumosWhileLit.active, true);
    assert.equal(lumosWhileLit.draining, true);
    assert.equal(Number(lumosWhileLit.cooldownRemainingMs || 0), 0, 'enquanto Lumos estiver aceso, cooldown nao comeca');

    // Simula ticks de dreno ate esgotar mana (interval wrapper usa void, entao aguarda microtask/timer)
    const drainFn = intervals.at(-1)?.fn;
    assert.equal(typeof drainFn, 'function');
    for (let i = 0; i < 8 && manaState > 0; i++) {
        drainFn();
        await new Promise((r) => setTimeout(r, 15));
    }
    assert.equal(manaState, 0, 'mana deve zerar mantendo Lumos aceso');
    drainFn();
    await new Promise((r) => setTimeout(r, 15));

    const forceStopEvt = emittedClient.find((e) => e.ev === 'viccs:spells:forceStop');
    assert.ok(forceStopEvt, 'ao acabar a mana, deve emitir forceStop para apagar Lumos no cliente');
    assert.equal(forceStopEvt.payload.spellId, 'Lumos');
    latestState = emittedClient.filter((e) => e.ev === 'viccs:spells:state').at(-1)?.payload;
    const lumosAfterOut = latestState.slots.find((s) => s.spellId === 'Lumos');
    assert.equal(lumosAfterOut.active, false);
    assert.ok(Number(lumosAfterOut.cooldownRemainingMs) > 0, 'ao desativar Lumos, cooldown entra na hora');
    assert.equal(regenPauseCalls.at(-1), false, 'ao desativar Lumos, regeneracao de mana volta a ficar livre');

    // Verifica tambem client/main.js mapeando slot do diamante via Spells.loadout + Spells.cast(idx)
    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const cEvents = new Map();
    const castCalls = [];
    const clientSandbox = {
        JSON, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
        console,
        setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
        Imports: { get: () => ({ logger: { create: () => ({ info: () => {}, warn: () => {} }) } }) },
        Events: {
            on: (ev, fn) => cEvents.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Keybind: { register: () => ({}), release: () => {} },
        Web: { createView: () => 1, on: () => {}, emit: () => {}, show: () => {}, focusView: () => {}, destroyView: () => {} },
        Spells: {
            currentLoadout: () => 0,
            loadout: () => ({ slots: ['Accio', 'Lumos', null, null] }),
            cast: (idx) => castCalls.push(idx),
            cooldowns: () => [],
        },
    };
    vm.runInNewContext(clientSrc, clientSandbox, { filename: 'viccs-spells/client/main.js' });
    cEvents.get('viccs:spells:castApproved')?.(JSON.stringify({ spellId: 'Lumos', slot: 1 }));
    cEvents.get('localSpellCast')?.('/Game/Gameplay/Phoenix/Spells/Lumos/BP_LumosSpellTool');
    cEvents.get('viccs:spells:forceStop')?.(JSON.stringify({ spellId: 'Lumos', reason: 'mana_depleted' }));
    assert.equal(castCalls.filter((x) => x === 1).length, 2, 'client deve encontrar Lumos no indice 1 do loadout tanto em castApproved quanto em forceStop');
});

test('1.64.1.0.0.6b normalizeSpellId extrai slug de caminhos Unreal e notificacao de cooldown nunca exibe path bruto', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const { normalizeSpellId, getSpellMeta } = require('../server/service');

    const defaultCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
    const balanceLive = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-spells-balance.json'), 'utf8'));

    assert.equal(normalizeSpellId('/Game/Gameplay/ToolSet/Spells/Lumos/DA_LumosSpellTool', defaultCfg.catalog), 'Lumos');
    assert.equal(normalizeSpellId('/Game/Gameplay/Phoenix/Spells/Accio/BP_AccioSpellTool', defaultCfg.catalog), 'Accio');
    assert.equal(normalizeSpellId('Spells:Revelio', defaultCfg.catalog), 'Revelio');

    const lumosMeta = getSpellMeta('/Game/Gameplay/ToolSet/Spells/Lumos/DA_LumosSpellTool', defaultCfg.catalog, balanceLive);
    assert.equal(lumosMeta.id, 'Lumos');
    assert.equal(lumosMeta.name, 'Lumos');

    // Testa runtime completo: conjura via path Unreal, apaga, tenta novamente em cooldown -> toast limpo e sem spam
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const events = new Map();
    const notifications = [];
    const player = { id: 88, connected: true, emit: () => {} };

    const serverSandbox = {
        module: { exports: {} }, exports: {},
        require: (id) => {
            if (id === '../config/default.json') return defaultCfg;
            if (id === '../config/balance.default.json') return balanceLive;
            if (id === './service') return require('../server/service');
            if (id === './database') {
                return {
                    createDatabase: () => ({
                        init: async () => {},
                        listLearned: async () => [{ spell_id: 'Lumos' }],
                        getSlots: async () => ({ slot_1: 'Lumos' }),
                        learnSpell: async () => {},
                        saveSlots: async () => {},
                        deleteCharacterSpells: async () => {},
                    }),
                };
            }
            if (id === './loadout-service') return require('../server/loadout-service');
            if (id === './pvp-gate') return require('../server/pvp-gate');
            if (id === './heal-revive') return require('../server/heal-revive');
            if (id === './accio-protego-repro') return require('../server/accio-protego-repro');
            if (id === './spell-effects') return require('../server/spell-effects');
            throw new Error(`Unexpected require: ${id}`);
        },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
        console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
        PlayerManager: { getById: () => player, getAll: () => [player] },
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-mysql') return {};
                if (name === 'hmp-core') return { characters: { active: () => ({ id: 601, name: 'TesteCooldown' }) } };
                if (name === 'hmp-spells') return { grant: async () => {}, slots: { load: async () => ['Lumos', null, null, null], set: async () => {} } };
                if (name === 'viccs-core') {
                    return {
                        config: { load: (k, fb) => (k === 'viccs-spells-balance' ? balanceLive : fb) },
                        registry: { register: () => {} },
                        ecosystem: { getApi: () => ({ needs: { consumeMana: async () => ({ ok: true, remaining: 80 }), setManaRegenPaused: () => {} } }) },
                    };
                }
                if (name === 'viccs-ui') return { notify: (_p, payload) => notifications.push(payload) };
                return null;
            },
        },
        Events: { on: (ev, fn) => events.set(ev, fn), onClient: () => {}, emit: () => {} },
    };

    vm.runInNewContext(serverSrc, serverSandbox, { filename: 'viccs-spells/server/main.js' });
    await new Promise((r) => setTimeout(r, 15));
    await events.get('hmp:character:loaded')?.({ session: { player }, character: { id: 601 } });
    await new Promise((r) => setTimeout(r, 10));

    events.get('hmp:spells:cast')?.({ player, character: { id: 601 }, spell: '/Game/Gameplay/ToolSet/Spells/Lumos/DA_LumosSpellTool' });
    await new Promise((r) => setTimeout(r, 10));
    events.get('hmp:spells:stopped')?.({ player, character: { id: 601 }, spell: '/Game/Gameplay/ToolSet/Spells/Lumos/DA_LumosSpellTool' });
    await new Promise((r) => setTimeout(r, 10));

    // Duas tentativas rapidas durante cooldown -> deve gerar apenas 1 toast limpo com "Lumos"
    events.get('hmp:spells:cast')?.({ player, character: { id: 601 }, spell: '/Game/Gameplay/ToolSet/Spells/Lumos/DA_LumosSpellTool' });
    events.get('hmp:spells:cast')?.({ player, character: { id: 601 }, spell: '/Game/Gameplay/ToolSet/Spells/Lumos/DA_LumosSpellTool' });
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(notifications.length, 1, 'notificacao de cooldown deve deduplicar spam em <1200ms');
    assert.equal(notifications[0].title, 'Lumos');
    assert.equal(notifications[0].message.includes('/Game/'), false, 'mensagem de cooldown nunca deve expor caminho Unreal bruto');
    assert.ok(notifications[0].message.includes('Lumos'));
});

test('1.64.1.0.0.6c viccs-spells client prunes expired cooldownEndsAt and server emits expiry state refresh', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    assert.ok(serverSrc.includes('scheduleCooldownExpirySync'), 'servidor deve agendar refresh ao expirar cooldown');

    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const clientEvents = new Map();
    const emitted = [];
    let fakeNow = 200000;

    class FakeDate extends Date {
        static now() { return fakeNow; }
    }

    const sandbox = {
        console,
        Date: FakeDate,
        Math,
        JSON,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        setTimeout: () => 1,
        clearTimeout: () => {},
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                input: {
                    shortcuts: { register: () => () => {} },
                    controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            onServer: (ev, fn) => clientEvents.set(`server:${ev}`, fn),
            emit: (ev, raw) => emitted.push({ ev, data: typeof raw === 'string' ? JSON.parse(raw) : raw }),
            emitServer: () => {},
        },
        Web: { createView: () => -1, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {} },
        Spells: { cooldowns: () => [] },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-spells/client/main.js' });
    clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        slots: [
            { slot: 1, spellId: 'Lumos', name: 'Lumos', cooldownRemainingMs: 4000, cooldownTotalMs: 4000, cooldownEndsAt: 204000 },
        ],
    }));

    fakeNow = 204500;
    clientEvents.get('spellCooldownChanged')?.();
    const lastHudSync = [...emitted].reverse().find((e) => e.ev === 'viccs:spells:hudSync')?.data;
    assert.ok(lastHudSync);
    assert.equal(lastHudSync.slots[0].cooldownRemainingMs, 0);
    assert.equal(lastHudSync.slots[0].cooldownEndsAt, 0);
});

test('1.64.1.0.0.6f triggers Spells.fizzle VFX/SFX on insufficient mana / cooldown cast failures and supports unlearnSpell', async () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const dbSrc = fs.readFileSync(path.join(__dirname, '../server/database.js'), 'utf8');
    assert.match(dbSrc, /async function unlearnSpell/);
    assert.match(serverSrc, /unlearnSpellForCharacter/);
    assert.match(serverSrc, /viccs:spells:castFailed/);

    const clientSrc = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const clientEvents = new Map();
    let fizzleCalls = 0;
    let fakeNow = 500000;
    const playedAbilities = [];
    const playedSounds = [];
    const spawnedFx = [];

    class FakeDate extends Date {
        static now() { return fakeNow; }
    }

    const sandbox = {
        console,
        Date: FakeDate,
        Math,
        JSON,
        Number,
        String,
        Array,
        Object,
        Map,
        Set,
        setTimeout: () => 1,
        clearTimeout: () => {},
        Imports: {
            get: (name) => {
                if (name === 'hmp-audio') {
                    return { sounds: { play: (_src, cue) => { playedSounds.push(cue); return true; } } };
                }
                return {
                    logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                    input: {
                        shortcuts: { register: () => () => {} },
                        controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                    },
                };
            },
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: { createView: () => -1, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {} },
        Spells: {
            cooldowns: () => [],
            fizzle: () => {
                fizzleCalls++;
                return true;
            },
        },
        LocalPlayer: {
            playAbility: (a, ch) => { playedAbilities.push({ a, ch }); return true; },
            getPosition: () => ({ x: 0, y: 0, z: 100 }),
        },
        Fx: { spawn: (a) => { spawnedFx.push(a); return 1; } },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-spells/client/main.js' });
    clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        slots: [{ slot: 1, spellId: 'Incendio', name: 'Incendio', manaCost: 14, isToggle: false }],
    }));

    // 1) Mana esgotada + tentativa de conjurar dispara Spells.fizzle()
    clientEvents.get('viccs:needs:state')?.(JSON.stringify({ manaExact: 0 }));
    clientEvents.get('localSpellCast')?.('/Game/Gameplay/ToolSet/Spells/Incendio/DA_IncendioSpellTool');
    assert.equal(fizzleCalls, 1);

    // 2) Servidor emite castFailed (mana insuficiente / cooldown) -> tambem chama Spells.fizzle()
    fakeNow += 400;
    clientEvents.get('viccs:spells:castFailed')?.(JSON.stringify({ spellId: 'Incendio', code: 'insufficient_mana' }));
    assert.equal(fizzleCalls, 2);

    // 3) Fallback (quando Spells.fizzle nao existe) toca ABL_WandCastFail + SFX + VFX
    fakeNow += 400;
    sandbox.Spells.fizzle = () => false;
    clientEvents.get('viccs:spells:castFailed')?.(JSON.stringify({ spellId: 'Incendio', code: 'insufficient_mana' }));
    assert.ok(playedAbilities.some((x) => x.a.includes('ABL_WandCastFail')));
    assert.ok(playedSounds.includes('close'));
    assert.ok(spawnedFx.length >= 1);
});

test('1.64.1.0.0.6g All 39 spells have valid metadata, FX/SFX, and existing PNG icons on disk', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const defaultCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
    const balanceCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/balance.default.json'), 'utf8'));
    const dataBalance = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../data/viccs-spells-balance.json'), 'utf8'));
    const hmpSpells = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../data/hmp-spells.json'), 'utf8'));
    const assetsRoot = path.join(__dirname, '../../');

    assert.equal(defaultCfg.catalog.length, 39);
    assert.equal(Object.keys(balanceCfg.spells).length, 39);
    assert.equal(Object.keys(dataBalance.spells).length, 39);
    assert.equal(defaultCfg.catalog.find((s) => s.id === 'Firestorm')?.icon, 'fw://resources/viccs-ui/ui/assets/hl/spells/firestorm.png');
    assert.equal(hmpSpells.definitions.find((s) => s.id === 'Firestorm')?.icon, 'viccs-ui/ui/assets/hl/spells/firestorm.png');
    assert.ok(balanceCfg.spells.Stupefy.cooldownSeconds > 0);
    assert.equal(dataBalance.spells.Stupefy.cooldownSeconds, 2.5);

    for (const s of defaultCfg.catalog) {
        assert.ok(s.name && s.name.length >= 3, `missing name for ${s.id}`);
        assert.ok(s.description && s.description.length >= 12, `missing description for ${s.id}`);
        assert.ok(s.castSfx, `missing castSfx for ${s.id}`);
        assert.ok(s.muzzleVfx, `missing muzzleVfx for ${s.id}`);
        if (s.nativeCastable === false) {
            assert.ok(s.castAbility, `missing castAbility for custom spell ${s.id}`);
            if (s.effectType !== 'shield') {
                assert.ok(s.impactVfx, `missing impactVfx for custom spell ${s.id}`);
            }
        }
        assert.ok(s.icon && s.icon.startsWith('fw://resources/viccs-ui/ui/assets/hl/spells/'), `bad icon path for ${s.id}: ${s.icon}`);
        const relPath = s.icon.replace(/^fw:\/\/resources\//, '');
        assert.ok(fs.existsSync(path.join(assetsRoot, relPath)), `icon file missing on disk: ${s.icon}`);
    }
});

test('1.64.1.0.0.6g Grimoire (K) equips spells with 1-arg JSON payload, avoids Input API, and casts custom spells in slots 1-4 with FX', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const src = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    assert.equal(/\bInput\./.test(src), false, 'client/main.js must not call non-existent Input.* global');

    const clientEvents = new Map();
    const uiEvents = new Map();
    const emittedServer = [];
    const playedAbilities = [];
    const spawnedFx = [];
    const playedSounds = [];
    const shortcuts = new Map();

    const hmpLib = {
        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
        input: {
            controls: { hold: () => {}, release: () => {}, held: () => false },
            shortcuts: {
                register: (def) => {
                    shortcuts.set(def.id, def);
                    return () => shortcuts.delete(def.id);
                },
            },
        },
    };
    const sandbox = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Set,
        Map,
        Date: { now: () => 100000 },
        JSON,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        Imports: { get: (name) => (name === 'hmp-lib' ? hmpLib : null), hmpLib },
        Events: {
            onServer: (ev, fn) => clientEvents.set(ev, fn),
            on: (ev, fn) => clientEvents.set(ev, fn),
            emitServer: (ev, ...args) => emittedServer.push({ ev, args }),
            emit: () => {},
        },
        Web: {
            createView: () => 77,
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            emit: () => {},
            on: (_viewId, ev, fn) => uiEvents.set(ev, fn),
            destroyView: () => {},
        },
        Game: { isHUDReady: () => true },
        Key: { isDown: () => false },
        Camera: {
            capture: () => ({
                position: { x: 100, y: 200, z: 160 },
                rotation: { pitch: 0, yaw: 0, roll: 0 },
            }),
        },
        Hmp: hmpLib,
        LocalPlayer: {
            getPosition: () => ({ x: 100, y: 200, z: 50 }),
            getRotation: () => ({ pitch: 0, yaw: 0, roll: 0 }),
            playAbility: (a) => { playedAbilities.push(a); return true; },
        },
        Fx: { spawn: (vfx, pos) => spawnedFx.push({ vfx, pos }) },
        World: { lineTrace: () => ({ hit: true, position: { x: 400, y: 200, z: 60 }, distance: 300 }) },
        Audio: { playSound: (s) => playedSounds.push(s) },
        UI: { playSound: (s) => playedSounds.push(s) },
        Spells: {
            getLearned: () => ['Lumos', 'Episkey'],
            getLoadout: () => ({ activeSet: 0, slots: [{ spell: 'Lumos' }, { spell: '' }, { spell: '' }, { spell: '' }] }),
            cast: () => true,
        },
    };
    vm.runInNewContext(src, sandbox, { filename: 'viccs-spells/client/main.js' });

    clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        shortcutKey: 'k',
        learned: [
            { id: 'Lumos', name: 'Lumos', nativeCastable: true },
            { id: 'Episkey', name: 'Episkey', nativeCastable: false },
        ],
        slots: [
            { slotIndex: 0, spellId: 'Lumos', nativeCastable: true, empty: false },
            { slotIndex: 1, spellId: null, empty: true },
            { slotIndex: 2, spellId: 'Episkey', nativeCastable: false, empty: false },
            { slotIndex: 3, spellId: null, empty: true },
            { slotIndex: 4, spellId: 'Bombarda', nativeCastable: true, empty: false },
        ],
        mana: 100,
        maxMana: 100,
    }));

    // Equip click must send exactly ONE JSON payload argument
    uiEvents.get('viccs:spells:ui:assign')?.(JSON.stringify({ slotIndex: 2, spellId: 'Episkey' }));
    const assignEmit = emittedServer.find((e) => e.ev === 'viccs:spells:slot:assign');
    assert.ok(assignEmit);
    assert.equal(assignEmit.args.length, 1);
    assert.deepEqual(JSON.parse(assignEmit.args[0]), { slotIndex: 2, spellId: 'Episkey' });

    // Key '5' shortcut must NOT exist; key '3' triggers custom spell cast event with single JSON payload
    assert.equal(shortcuts.get('cast-custom-slot-5'), undefined);
    const key3 = shortcuts.get('cast-custom-slot-3');
    assert.ok(key3 && key3.when() === true);
    key3.handler();
    const castEmit = emittedServer.find((e) => e.ev === 'viccs:spells:slot:cast');
    assert.ok(castEmit);
    assert.equal(castEmit.args.length, 1);
    const castPayload = JSON.parse(castEmit.args[0]);
    assert.equal(castPayload.slotIndex, 2);

    // Approved custom spell triggers wand ability, VFX, and SFX
    clientEvents.get('viccs:spells:castApproved')?.(JSON.stringify({
        spellId: 'Episkey',
        slot: 3,
        nativeCast: false,
        castAbility: '/Game/Gameplay/ToolSet/Spells/Protego/ABL_Protego_Cast.ABL_Protego_Cast',
        muzzleVfx: 'VFX_P_Protego_Cast',
        impactVfx: 'VFX_P_Healing_Burst',
        castSfx: 'ui_spell_cast',
        impactSfx: 'ui_heal_tick',
    }));
    assert.ok(playedAbilities.some((a) => a.includes('ABL_Protego_Cast')));
    assert.ok(spawnedFx.some((f) => f.vfx === 'VFX_P_Protego_Cast'));
    assert.ok(spawnedFx.some((f) => f.vfx === 'VFX_P_Healing_Burst'));
    assert.ok(playedSounds.includes('ui_spell_cast'));
});

test('frente-a: Bombarda->Expulso alias, sem policy.sync duplicado, e metadados dos 4 slots', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const {
        resolveNativeLoadoutSpellName,
        requiresNativeDiamondMechanic,
        buildSpellsPayload,
    } = require('../server/service');

    assert.equal(resolveNativeLoadoutSpellName('Bombarda'), 'Expulso');
    assert.equal(resolveNativeLoadoutSpellName('bombarda'), 'Expulso');
    assert.equal(resolveNativeLoadoutSpellName('Accio'), 'Accio');
    assert.equal(requiresNativeDiamondMechanic({ nativeCastable: true, isToggle: true }), true);
    assert.equal(requiresNativeDiamondMechanic({ nativeCastable: true, isToggle: false, effectType: 'pull_force' }), true);
    assert.equal(requiresNativeDiamondMechanic({ nativeCastable: false, isToggle: true }), false);

    const payload = buildSpellsPayload({
        learned: ['Accio', 'Bombarda', 'Episkey', 'Lumos', 'Confringo'],
        slots: ['Accio', 'Bombarda', 'Episkey', 'Confringo', 'Lumos'],
        catalog: defaultConfig.catalog,
    });
    assert.equal(payload.slots.length, 4);
    assert.equal(payload.slots[0].slotExecutionMode, 'native');
    assert.equal(payload.slots[1].slotExecutionMode, 'native');
    assert.equal(payload.slots[2].slotExecutionMode, 'custom');
    assert.equal(payload.slots[3].slotExecutionMode, 'native');

    const defaultCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
    const balanceLive = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-spells-balance.json'), 'utf8'));
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
    const events = new Map();
    const setAssignmentsCalls = [];
    const grantedSpells = new Set();
    let policySyncCalls = 0;
    let grantCalls = 0;
    let assignmentsReturnValue = true;
    const notifications = [];
    const fxCreated = [];
    const soundsPlayed = [];
    const emittedClient = [];
    let manaState = 100;

    const player = {
        id: 202,
        connected: true,
        position: { x: 0, y: 0, z: 100 },
        rotation: { yaw: 0 },
        virtualWorld: 0,
        emit: (ev, raw) => emittedClient.push({ ev, payload: JSON.parse(raw) }),
    };

    const saveSlotsCalls = [];
    const serverSandbox = {
        module: { exports: {} }, exports: {},
        require: (id) => {
            if (id === '../config/default.json') return { ...defaultCfg, panel: { ...defaultCfg.panel, slotCount: 5 } };
            if (id === '../config/balance.default.json') return balanceLive;
            if (id === './service') return require('../server/service');
            if (id === './database') {
                return {
                    createDatabase: () => ({
                        init: async () => {},
                        listLearned: async () => [
                            { spell_id: 'Bombarda' },
                            { spell_id: 'Accio' },
                            { spell_id: 'Episkey' },
                            { spell_id: 'Lumos' },
                        ],
                        getSlots: async () => ({
                            slot_1: 'Bombarda',
                            slot_2: 'Accio',
                            slot_3: 'Episkey',
                            slot_4: null,
                            slot_5: 'Lumos',
                        }),
                        learnSpell: async () => {},
                        unlearnSpell: async () => {},
                        saveSlots: async (cid, nextSlots) => { saveSlotsCalls.push({ cid, slots: [...nextSlots] }); },
                        deleteCharacterSpells: async () => {},
                    }),
                };
            }
            if (id === './loadout-service') return require('../server/loadout-service');
            if (id === './pvp-gate') return require('../server/pvp-gate');
            if (id === './heal-revive') return require('../server/heal-revive');
            if (id === './accio-protego-repro') return require('../server/accio-protego-repro');
            if (id === './spell-effects') return require('../server/spell-effects');
            throw new Error(`Unexpected require: ${id}`);
        },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
        console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
        PlayerManager: { getById: () => player, getAll: () => [player] },
        Exports: { register: () => {} },
        Fx: { create: (id, pathAsset) => { fxCreated.push({ id, pathAsset }); return { setVirtualWorld: () => {} }; } },
        Audio: { playSoundAt: (s) => soundsPlayed.push(s) },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-mysql') return {};
                if (name === 'hmp-core') return { characters: { active: () => ({ id: 20, name: 'Noxiel' }) } };
                if (name === 'hmp-spells') {
                    return {
                        catalog: {
                            resolve: (sp) => (String(sp).toLowerCase() === 'bombarda' ? 'Spell_Expulso' : `Spell_${sp}`),
                        },
                        grants: {
                            list: async () => [...grantedSpells],
                            grant: async (_p, sp) => { grantedSpells.add(String(sp)); grantCalls++; return true; },
                            revoke: async (_p, sp) => grantedSpells.delete(String(sp)),
                        },
                        loadouts: {
                            setAssignments: async (_p, matrix) => {
                                setAssignmentsCalls.push(matrix);
                                return assignmentsReturnValue;
                            },
                        },
                        policy: {
                            sync: async () => { policySyncCalls++; return {}; },
                        },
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
                                                manaState -= cost;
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
                if (name === 'viccs-ui') return { notify: (_p, note) => notifications.push(note) };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            onClient: (ev, fn) => events.set(`client:${ev}`, fn),
            emit: () => {},
        },
    };

    vm.runInNewContext(serverSrc, serverSandbox, { filename: 'viccs-spells/server/main.js' });
    await new Promise((r) => setTimeout(r, 20));
    await events.get('hmp:character:loaded')?.({ session: { player }, character: { id: 20 } });
    await new Promise((r) => setTimeout(r, 20));

    // Bombarda no slot 1 deve ser enviada como 'Expulso' ao hmp-spells; Episkey (custom) como null;
    // slot_5 ('Lumos') e migrado automaticamente para o slot_4 (primeiro livre), mesmo com config.panel.slotCount=5!
    assert.equal(saveSlotsCalls.length, 1, 'migracao preguiçosa deve persistir 1 unica vez');
    assert.deepEqual(saveSlotsCalls[0].slots, ['Bombarda', 'Accio', 'Episkey', 'Lumos']);
    assert.equal(setAssignmentsCalls.length, 1);
    assert.deepEqual([...setAssignmentsCalls[0][0]], ['Expulso', 'Accio', null, 'Lumos']);
    assert.deepEqual([...setAssignmentsCalls[0][1]], [null, null, null, null]);
    assert.ok(grantCalls > 0);
    assert.equal(policySyncCalls, 0, 'nao deve duplicar policy.sync quando grants/setAssignments ja sincronizaram');

    // Conjurar slotIndex 4 (antigo slot 5) e recusado sem drenar mana
    manaState = 100;
    events.get('client:viccs:spells:slot:cast')?.(player, JSON.stringify({ slotIndex: 4 }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(manaState, 100, 'slotIndex 4 nao deve consumir mana');
    assert.equal(emittedClient.some((e) => e.ev === 'viccs:spells:castApproved'), false);

    // Tambem valida que quando nenhuma mutacao sincroniza (assignmentsReturnValue=false), policy.sync dispara exatamente 1x
    notifications.length = 0;
    fxCreated.length = 0;
    soundsPlayed.length = 0;
    emittedClient.length = 0;
    policySyncCalls = 0;
    assignmentsReturnValue = false;
    events.get('client:viccs:spells:slot:assign')?.(player, JSON.stringify({ slotIndex: 0, spellId: null }));
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(policySyncCalls, 1, 'deve chamar policy.sync exatamente 1x quando grants e setAssignments nao mutaram');

    // Equipar no slot 4 (antigo 5) e rejeitado
    assignmentsReturnValue = true;
    events.get('client:viccs:spells:slot:assign')?.(player, JSON.stringify({ slotIndex: 4, spellId: 'Bombarda' }));
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(policySyncCalls, 1, 'nao deve chamar policy.sync extra quando slot 4 (5) e rejeitado');

    // Episkey (custom) continua conjurando normalmente no slot 3 (indice 2) com effectType heal + VFX + SFX
    fxCreated.length = 0;
    soundsPlayed.length = 0;
    emittedClient.length = 0;
    events.get('client:viccs:spells:slot:cast')?.(player, JSON.stringify({ slotIndex: 2 }));
    await new Promise((r) => setTimeout(r, 20));
    const episkeyApproved = emittedClient.find((e) => e.ev === 'viccs:spells:castApproved' && e.payload.spellId === 'Episkey');
    assert.ok(episkeyApproved);
    assert.equal(episkeyApproved.payload.slot, 3);
    assert.equal(episkeyApproved.payload.nativeCast, false);
    assert.ok(fxCreated.length >= 2);
    assert.ok(soundsPlayed.length >= 1);
});

test('frente-a: client findDiamondSlotForSpell alias Bombarda->Expulso, ignora VFX em active=false, input buffering em slots 1-4 e UI 4 colunas', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const src = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');
    const uiApp = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8');
    const uiHtml = fs.readFileSync(path.join(__dirname, '../ui/index.html'), 'utf8');
    const uiCss = fs.readFileSync(path.join(__dirname, '../ui/styles.css'), 'utf8');

    assert.equal(uiApp.includes('Slot 5: efeito rápido / sem mecânica nativa'), false);
    assert.equal(uiApp.includes('Requer espaços 1–4'), false);
    assert.ok(uiHtml.includes('4 Espaços Ativos da Barra (Teclas 1–4)'));
    assert.ok(uiHtml.includes('1–4 sincronizam com o diamante nativo'));
    assert.match(uiCss, /\.slots-row\s*\{[^}]*repeat\(4,\s*minmax\(0,\s*1fr\)\)/s);

    const clientEvents = new Map();
    const emittedServer = [];
    const castCalls = [];
    const playedAbilities = [];
    const spawnedFx = [];
    const playedSounds = [];
    const shortcuts = new Map();
    const timers = [];
    let fakeNow = 100000;

    class FakeDate extends Date {
        static now() { return fakeNow; }
    }

    const hmpLib = {
        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
        input: {
            controls: { hold: () => {}, release: () => {}, held: () => false },
            shortcuts: {
                register: (def) => {
                    shortcuts.set(def.id, def);
                    return () => shortcuts.delete(def.id);
                },
            },
        },
    };

    const sandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON,
        Date: FakeDate,
        setTimeout: (fn, ms) => {
            const entry = { fn, ms, cleared: false };
            timers.push(entry);
            return entry;
        },
        clearTimeout: (entry) => { if (entry) entry.cleared = true; },
        setInterval: () => 1,
        clearInterval: () => {},
        Imports: { get: (name) => (name === 'hmp-lib' ? hmpLib : null) },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emitServer: (ev, ...args) => emittedServer.push({ ev, args }),
            emit: () => {},
        },
        Web: { createView: () => -1, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {} },
        LocalPlayer: {
            getPosition: () => ({ x: 0, y: 0, z: 100 }),
            getRotation: () => ({ pitch: 0, yaw: 0, roll: 0 }),
            playAbility: (a) => { playedAbilities.push(a); return true; },
        },
        Fx: { spawn: (vfx) => spawnedFx.push(vfx) },
        Audio: { playSound: (s) => { playedSounds.push(s); return true; } },
        Spells: {
            currentLoadout: () => 0,
            loadout: () => ({ slots: ['Accio', 'Expulso', null, null] }),
            cast: (idx) => castCalls.push(idx),
            cooldowns: () => [],
        },
    };

    vm.runInNewContext(src, sandbox, { filename: 'viccs-spells/client/main.js' });

    // Alias Bombarda -> Expulso encontra indice 1 no diamante nativo
    clientEvents.get('viccs:spells:castApproved')?.(JSON.stringify({ spellId: 'Bombarda', slot: 1, nativeCast: true, active: true }));
    assert.deepEqual(castCalls, [1]);

    // active: false em custom slot 3 NAO re-toca ability/VFX/SFX
    clientEvents.get('viccs:spells:castApproved')?.(JSON.stringify({
        spellId: 'Lumos',
        slot: 3,
        nativeCast: false,
        active: false,
        castAbility: 'ABL_Test',
        muzzleVfx: 'VFX_Test',
        castSfx: 'sfx_test',
    }));
    assert.equal(playedAbilities.length, 0);
    assert.equal(spawnedFx.length, 0);
    assert.equal(playedSounds.length, 0);

    // Input buffering: tecla 3 (custom) com 100ms restantes de cooldown bufferiza sem emitir imediatamente
    clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        shortcutKey: 'k',
        slots: [
            { slot: 1, spellId: null, empty: true },
            { slot: 2, spellId: null, empty: true },
            { slot: 3, spellId: 'Episkey', nativeCastable: false, empty: false, cooldownEndsAt: fakeNow + 100 },
            { slot: 4, spellId: null, empty: true },
        ],
    }));
    assert.equal(shortcuts.get('cast-custom-slot-5'), undefined);
    const key3 = shortcuts.get('cast-custom-slot-3');
    key3.handler();
    key3.handler(); // segundo toque substitui buffer sem spammar
    assert.equal(emittedServer.filter((e) => e.ev === 'viccs:spells:slot:cast').length, 0);
    const activeTimers = timers.filter((t) => !t.cleared);
    assert.equal(activeTimers.length, 1);

    // Quando o timer do buffer dispara, emite exatamente 1 conjuracao para o slot 3
    fakeNow += 120;
    activeTimers[0].fn();
    const bufferedEmits = emittedServer.filter((e) => e.ev === 'viccs:spells:slot:cast');
    assert.equal(bufferedEmits.length, 1);
    assert.equal(JSON.parse(bufferedEmits[0].args[0]).slotIndex, 2);

    // Se o slot 3 for limpo enquanto bufferizado, cancela o cast pendente
    clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        shortcutKey: 'k',
        slots: [
            { slot: 1, spellId: null, empty: true },
            { slot: 2, spellId: null, empty: true },
            { slot: 3, spellId: 'Episkey', nativeCastable: false, empty: false, cooldownEndsAt: fakeNow + 80 },
            { slot: 4, spellId: null, empty: true },
        ],
    }));
    key3.handler();
    const cancelTarget = timers.at(-1);
    clientEvents.get('viccs:spells:state')?.(JSON.stringify({
        shortcutKey: 'k',
        slots: [
            { slot: 1, spellId: null, empty: true },
            { slot: 2, spellId: null, empty: true },
            { slot: 3, spellId: null, empty: true },
            { slot: 4, spellId: null, empty: true },
        ],
    }));
    assert.equal(cancelTarget.cleared, true);
});

test('frente-r: migracao preguiçosa do slot_5 cobre os 4 casos, mantem aprendidos e respeita graceful degradation', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    // Caso 1: slot_5 vazio/null/whitespace -> nada a migrar
    const c1 = migrateLegacySlot5(
        { slot_1: 'Lumos', slot_2: null, slot_3: null, slot_4: null, slot_5: '   ' },
        ['Lumos', 'Episkey'],
        defaultConfig.starter,
        defaultConfig.catalog,
    );
    assert.equal(c1.migrated, false);
    assert.equal(c1.action, 'none');
    assert.equal(c1.shouldNotify, false);
    assert.deepEqual(c1.slots, ['Lumos', null, null, null]);

    // Caso 2a: slot_5 nao aprendido -> limpa slot_5 = NULL e loga motivo
    const c2a = migrateLegacySlot5(
        { slot_1: 'Lumos', slot_2: null, slot_3: null, slot_4: null, slot_5: 'AvadaKedavra' },
        ['Lumos'],
        defaultConfig.starter,
        defaultConfig.catalog,
    );
    assert.equal(c2a.migrated, true);
    assert.equal(c2a.action, 'dropped_unlearned');
    assert.equal(c2a.reason, 'unlearned');
    assert.equal(c2a.shouldNotify, false);
    assert.deepEqual(c2a.slots, ['Lumos', null, null, null]);
    assert.ok(c2a.logMessage.includes('não aprendido'));

    // Caso 2b: slot_5 duplicata (case-insensitive) de slot_1..slot_4 -> limpa slot_5 = NULL e loga motivo
    const c2b = migrateLegacySlot5(
        { slot_1: 'Lumos', slot_2: 'Bombarda', slot_3: null, slot_4: null, slot_5: 'bombarda' },
        ['Lumos', 'Bombarda'],
        defaultConfig.starter,
        defaultConfig.catalog,
    );
    assert.equal(c2b.migrated, true);
    assert.equal(c2b.action, 'dropped_duplicate');
    assert.equal(c2b.reason, 'duplicate');
    assert.equal(c2b.shouldNotify, false);
    assert.deepEqual(c2b.slots, ['Lumos', 'Bombarda', null, null]);
    assert.ok(c2b.logMessage.includes('duplicado'));

    // Caso 3: slot_5 aprendido e unico com espaco livre -> move para o primeiro espaco livre (1..4)
    const c3 = migrateLegacySlot5(
        { slot_1: 'Lumos', slot_2: 'Accio', slot_3: null, slot_4: 'Incendio', slot_5: 'Episkey' },
        ['Lumos', 'Accio', 'Incendio', 'Episkey'],
        defaultConfig.starter,
        defaultConfig.catalog,
    );
    assert.equal(c3.migrated, true);
    assert.equal(c3.action, 'moved');
    assert.equal(c3.targetSlot, 3);
    assert.equal(c3.shouldNotify, false);
    assert.deepEqual(c3.slots, ['Lumos', 'Accio', 'Episkey', 'Incendio']);

    // Caso 4: slot_5 aprendido e unico com 1..4 cheios -> desequipa para Grimorio + notifica 1x
    const c4 = migrateLegacySlot5(
        { slot_1: 'Lumos', slot_2: 'Accio', slot_3: 'Incendio', slot_4: 'Diffindo', slot_5: 'Episkey' },
        ['Lumos', 'Accio', 'Incendio', 'Diffindo', 'Episkey'],
        defaultConfig.starter,
        defaultConfig.catalog,
    );
    assert.equal(c4.migrated, true);
    assert.equal(c4.action, 'unequipped_to_grimoire');
    assert.equal(c4.spellId, 'Episkey');
    assert.equal(c4.shouldNotify, true);
    assert.deepEqual(c4.slots, ['Lumos', 'Accio', 'Incendio', 'Diffindo']);

    // Verifica database.js: migration v1 mantem coluna slot_5 dormente e saveSlots sempre grava NULL em slot_5
    const dbSrc = fs.readFileSync(path.join(__dirname, '../server/database.js'), 'utf8');
    assert.match(dbSrc, /slot_5 VARCHAR\(64\) NULL/);
    assert.doesNotMatch(dbSrc, /DROP\s+COLUMN\s+slot_5/i);
    assert.match(dbSrc, /VALUES \(\?, \?, \?, \?, \?, NULL\)/);
    assert.match(dbSrc, /slot_5 = NULL/);

    // Verifica graceful degradation quando saveSlots falha + idempotencia no 2o load + slotCount:5 ignorado
    const balanceLive = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-spells-balance.json'), 'utf8'));
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');

    async function runLoadScenario({ dbSlots, failSaveOnce = false }) {
        const events = new Map();
        const logs = [];
        const notes = [];
        const writes = [];
        let shouldFail = failSaveOnce;
        let currentRow = { ...dbSlots };
        const player = { id: 901, connected: true, emit: () => {} };

        const sb = {
            module: { exports: {} }, exports: {},
            require: (id) => {
                if (id === '../config/default.json') return defaultConfig;
                if (id === '../config/balance.default.json') return balanceLive;
                if (id === './service') return require('../server/service');
                if (id === './database') {
                    return {
                        createDatabase: () => ({
                            init: async () => {},
                            listLearned: async () => [
                                { spell_id: 'Lumos' },
                                { spell_id: 'Accio' },
                                { spell_id: 'Incendio' },
                                { spell_id: 'Diffindo' },
                                { spell_id: 'Episkey' },
                            ],
                            getSlots: async () => ({ ...currentRow }),
                            learnSpell: async () => {},
                            unlearnSpell: async () => {},
                            saveSlots: async (_cid, nextSlots) => {
                                if (shouldFail) {
                                    shouldFail = false;
                                    throw new Error('DB temporary error');
                                }
                                writes.push([...nextSlots]);
                                currentRow = {
                                    slot_1: nextSlots[0] || null,
                                    slot_2: nextSlots[1] || null,
                                    slot_3: nextSlots[2] || null,
                                    slot_4: nextSlots[3] || null,
                                    slot_5: null,
                                };
                            },
                            deleteCharacterSpells: async () => {},
                        }),
                    };
                }
                if (id === './loadout-service') return require('../server/loadout-service');
            if (id === './pvp-gate') return require('../server/pvp-gate');
            if (id === './heal-revive') return require('../server/heal-revive');
            if (id === './accio-protego-repro') return require('../server/accio-protego-repro');
            throw new Error(`Unexpected require: ${id}`);
            },
            Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
            console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
            PlayerManager: { getById: () => player, getAll: () => [player] },
            Exports: { register: () => {} },
            Imports: {
                get: (name) => {
                    if (name === 'hmp-lib') {
                        return {
                            logger: {
                                create: () => ({
                                    info: (m) => logs.push(`INFO:${m}`),
                                    warn: (m) => logs.push(`WARN:${m}`),
                                    error: (m) => logs.push(`ERROR:${m}`),
                                    debug: () => {},
                                }),
                            },
                            rateLimit: { create: () => ({ allow: () => true }) },
                        };
                    }
                    if (name === 'hmp-mysql') return {};
                    if (name === 'hmp-core') return { characters: { active: () => ({ id: 777, name: 'MigTest' }) } };
                    if (name === 'hmp-spells') {
                        return {
                            grants: { list: async () => [], grant: async () => true, revoke: async () => false },
                            loadouts: { setAssignments: async () => true },
                            policy: { sync: async () => ({}) },
                        };
                    }
                    if (name === 'viccs-core') {
                        return {
                            // Simula override legado com slotCount: 5 em server/data/viccs-spells.json
                            config: {
                                load: (k, fb) => (k === 'viccs-spells-balance'
                                    ? balanceLive
                                    : { ...fb, panel: { ...(fb.panel || {}), slotCount: 5 } }),
                            },
                            registry: { register: () => {} },
                            ecosystem: { getApi: () => null },
                        };
                    }
                    if (name === 'viccs-ui') return { notify: (_p, n) => notes.push(n) };
                    return null;
                },
            },
            Events: { on: (ev, fn) => events.set(ev, fn), onClient: () => {}, emit: () => {} },
        };

        vm.runInNewContext(serverSrc, sb, { filename: 'viccs-spells/server/main.js' });
        await new Promise((r) => setTimeout(r, 15));
        await events.get('hmp:character:loaded')?.({ session: { player }, character: { id: 777 } });
        await new Promise((r) => setTimeout(r, 15));
        return { logs, notes, writes, getRow: () => ({ ...currentRow }), events, player };
    }

    // 1) Falha no saveSlots -> graceful degradation (nao crasha, avisa no log, nao notifica falso)
    const degraded = await runLoadScenario({
        dbSlots: { slot_1: 'Lumos', slot_2: 'Accio', slot_3: 'Incendio', slot_4: 'Diffindo', slot_5: 'Episkey' },
        failSaveOnce: true,
    });
    assert.ok(degraded.logs.some((l) => l.includes('slotCount=5 ignorado')), 'deve logar warning ignorando slotCount: 5');
    assert.ok(degraded.logs.some((l) => l.includes('Falha ao persistir migracao')), 'deve logar falha de persistencia');
    assert.equal(degraded.notes.length, 0, 'nao deve notificar perda definitiva se saveSlots falhou');

    // 2) Sucesso no 1o load -> escreve 1x e notifica 1x; 2o load (apos unload) com slot_5=NULL -> 0 writes e 0 novas notificacoes
    const first = await runLoadScenario({
        dbSlots: { slot_1: 'Lumos', slot_2: 'Accio', slot_3: 'Incendio', slot_4: 'Diffindo', slot_5: 'Episkey' },
    });
    assert.equal(first.writes.length, 1);
    assert.equal(first.getRow().slot_5, null);
    assert.equal(first.notes.length, 1);
    assert.ok(first.notes[0].message.includes('Episkey'));
    assert.ok(first.notes[0].message.includes('Grimório'));

    const second = await runLoadScenario({ dbSlots: first.getRow() });
    assert.equal(second.writes.length, 0, 'recarregar apos migracao deve ser no-op idempotente');
    assert.equal(second.notes.length, 0, 'nao deve repetir notificacao no 2o load');
});

test('1.19.3 viccs-spells usa Pvp.getVitals/hmp-pvp.vitals nos 3 caminhos (heal, dano e patronus_ward) sem ler player.health/getHealth', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const defaultCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
    const balanceLive = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-spells-balance.json'), 'utf8'));
    const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');

    const makeStrictPlayer = ({ id, name, x, y, z, yaw = 0, hp, maxHealth = 200 }) => {
        const setHealthCalls = [];
        const emitted = [];
        return {
            id,
            nickname: name,
            connected: true,
            virtualWorld: 0,
            position: { x, y, z },
            rotation: { yaw },
            maxHealth,
            location: () => ({ x, y, z, yaw, areaId: 'Overland', virtualWorld: 0 }),
            get health() { throw new Error('player.health não existe no ArcaneMPServer 1.19.3'); },
            get getHealth() { throw new Error('player.getHealth não existe no ArcaneMPServer 1.19.3'); },
            setHealth: (val) => setHealthCalls.push(val),
            emit: (ev, raw) => emitted.push({ ev, raw }),
            _hp: hp,
            _setHealthCalls: setHealthCalls,
            _emitted: emitted,
        };
    };

    const caster = makeStrictPlayer({ id: 10, name: 'Caster', x: 0, y: 0, z: 0, yaw: 0, hp: 100, maxHealth: 200 });
    const target = makeStrictPlayer({ id: 11, name: 'Target', x: 250, y: 0, z: 0, yaw: 180, hp: 150, maxHealth: 200 });
    const players = [caster, target];
    const vitalsMap = new Map([
        [10, { hp: 100, max: 200 }],
        [11, { hp: 150, max: 200 }],
    ]);
    const events = new Map();
    const clientEvents = new Map();
    const spellCatalog = [
        { id: 'Episkey', name: 'Episkey', nativeCastable: false, effectType: 'heal', healAmount: 30, manaCost: 0, cooldownSeconds: 0, rangeMeters: 18 },
        { id: 'Incendio', name: 'Incendio', nativeCastable: false, effectType: 'fire_burst', damage: 40, pvpDamageMultiplier: 1, manaCost: 0, cooldownSeconds: 0, rangeMeters: 18 },
        { id: 'ExpectoPatronum', name: 'Patronus', nativeCastable: false, effectType: 'patronus_ward', damage: 10, healAmount: 25, pvpDamageMultiplier: 1, manaCost: 0, cooldownSeconds: 0, rangeMeters: 18 },
    ];
    const slotsByChar = new Map([
        [910, { slot_1: 'Episkey', slot_2: 'Incendio', slot_3: 'ExpectoPatronum', slot_4: null, slot_5: null }],
    ]);

    const sb = {
        module: { exports: {} }, exports: {},
        require: (id) => {
            if (id === '../config/default.json') return { ...defaultCfg, catalog: spellCatalog };
            if (id === '../config/balance.default.json') return { overrides: {} };
            if (id === './service') return require('../server/service');
            if (id === './database') {
                return {
                    createDatabase: () => ({
                        init: async () => {},
                        listLearned: async () => spellCatalog.map((s) => ({ spell_id: s.id })),
                        getSlots: async (cid) => slotsByChar.get(cid) || null,
                        learnSpell: async () => {},
                        saveSlots: async () => {},
                        deleteCharacterSpells: async () => {},
                    }),
                };
            }
            if (id === './loadout-service') return require('../server/loadout-service');
            if (id === './pvp-gate') return require('../server/pvp-gate');
            if (id === './heal-revive') return require('../server/heal-revive');
            if (id === './accio-protego-repro') return require('../server/accio-protego-repro');
            if (id === './spell-effects') return require('../server/spell-effects');
            throw new Error(`Unexpected require: ${id}`);
        },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date, Map, Set, Array, Object,
        console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
        PlayerManager: {
            getById: (id) => players.find((p) => p.id === id) || null,
            getAll: () => players,
        },
        Pvp: {
            getVitals: (id) => vitalsMap.get(id) || null,
        },
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-mysql') return {};
                if (name === 'hmp-core') return { characters: { active: (p) => (p.id === 10 ? { id: 910, name: 'Caster' } : null) } };
                if (name === 'hmp-spells') return { grants: { list: async () => [], grant: async () => true, revoke: async () => false }, loadouts: { setAssignments: async () => true } };
                if (name === 'viccs-core') {
                    return {
                        config: {
                            load: (k, fb) => (k === 'viccs-spells-balance' ? { overrides: {} } : { ...fb, catalog: spellCatalog }),
                        },
                        registry: { register: () => {} },
                        ecosystem: { getApi: () => null },
                    };
                }
                if (name === 'viccs-ui') return { notify: () => {} };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            onClient: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
        },
    };

    vm.runInNewContext(serverSrc, sb, { filename: 'viccs-spells/server/main.js' });
    await new Promise((r) => setTimeout(r, 20));
    await events.get('hmp:character:loaded')?.({ session: { player: caster }, character: { id: 910 } });
    await new Promise((r) => setTimeout(r, 20));

    // 1) Cura (heal) no alvo via Pvp.getVitals (150 + 30 = 180)
    await clientEvents.get('viccs:spells:slot:cast')?.(caster, JSON.stringify({ slotIndex: 0, aimYaw: 0, origin: { x: 0, y: 0, z: 0 } }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(target._setHealthCalls.at(-1), 180, 'heal deve ler target via Pvp.getVitals e aplicar 150 + 30 = 180');

    // 2) Dano no alvo via Pvp.getVitals (150 - 40 = 110)
    await clientEvents.get('viccs:spells:slot:cast')?.(caster, JSON.stringify({ slotIndex: 1, aimYaw: 0, origin: { x: 0, y: 0, z: 0 } }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(target._setHealthCalls.at(-1), 110, 'dano deve ler target via Pvp.getVitals e aplicar 150 - 40 = 110');

    // 3) Auto-cura do Patronus no conjurador via Pvp.getVitals (100 + 25 = 125)
    await clientEvents.get('viccs:spells:slot:cast')?.(caster, JSON.stringify({ slotIndex: 2, aimYaw: 0, origin: { x: 0, y: 0, z: 0 } }));
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(caster._setHealthCalls.at(-1), 125, 'patronus_ward deve ler caster via Pvp.getVitals e aplicar 100 + 25 = 125');

    // Remove a variável não usada e verifica que apenas o helper readServerHealthSnapshot tem fallback legado
    void balanceLive;
    const spellEffectsSrc = fs.readFileSync(path.join(__dirname, '../server/spell-effects.js'), 'utf8');
    const legacyHits = (serverSrc + spellEffectsSrc).match(/player\?\.(?:health\s*\?\?|getHealth\?\.)/g) || [];
    assert.equal(legacyHits.length, 2, 'Somente o fallback dentro de readServerHealthSnapshot pode citar player?.health/getHealth');
    assert.equal((spellEffectsSrc.match(/readHealth\(/g) || []).length >= 3, true, 'Os 3 caminhos em spell-effects.js devem usar readHealth (readServerHealthSnapshot)');
});






