'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const defaultCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
const balanceLive = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../../data/viccs-spells-balance.json'), 'utf8'),
);
const serverSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
const spellsService = require('../server/service');

// Conjunto estrito de spell records nativos existentes em ArcaneMPServer.exe 1.19.3.
// 'Bombarda' NAO possui DA_BombardaSpellRecord no host (apenas Recipe_GearTrait_SpecDam_Bombarda_*);
// o record nativo correspondente no host e 'Expulso' (DA_ExpulsoSpellRecord).
const STRICT_NATIVE_LOADOUT_SPELLS = new Set([
    'Accio',
    'ArrestoMomentum',
    'AvadaKedavra',
    'Confringo',
    'Crucio',
    'Depulso',
    'Descendo',
    'Diffindo',
    'Disillusionment',
    'Expelliarmus',
    'Expulso',
    'Firestorm',
    'Flipendo',
    'Glacius',
    'Imperius',
    'Incendio',
    'Levioso',
    'Lumos',
    'Reparo',
    'Transformation',
    'Wingardium',
]);

function createStrictHmpSpellsMock() {
    const restoreErrors = [];
    const setAssignmentsCalls = [];
    const setLoadoutSlotCalls = [];
    const grantedSpells = new Set();
    let policySyncCalls = 0;

    function validateLoadoutCell(val, setIdx, slotIdx) {
        if (val === null || val === undefined) return;
        const clean = String(val).trim();
        if (!STRICT_NATIVE_LOADOUT_SPELLS.has(clean)) {
            restoreErrors.push({
                setIdx,
                slotIdx,
                spell: clean,
                message: `could not restore 1 native slot(s): rejected '${clean}'`,
            });
            throw new Error(`hmp-spells strict mock rejected native slot '${clean}' at [${setIdx}][${slotIdx}]`);
        }
    }

    const mock = {
        catalog: {
            resolve: (sp) => {
                const raw = String(sp || '').trim();
                return raw.toLowerCase() === 'bombarda' ? 'Spell_Expulso' : `Spell_${raw}`;
            },
        },
        grants: {
            list: async () => [...grantedSpells],
            grant: async (_p, sp) => {
                grantedSpells.add(String(sp));
                return true;
            },
            revoke: async (_p, sp) => grantedSpells.delete(String(sp)),
        },
        loadouts: {
            setLoadoutSlot: async (_p, slotIdx, spell) => {
                setLoadoutSlotCalls.push({ slotIdx, spell });
                if (slotIdx < 0 || slotIdx > 3) {
                    throw new Error(`invalid native diamond slot index ${slotIdx}`);
                }
                validateLoadoutCell(spell, 0, slotIdx);
                return true;
            },
            setAssignments: async (_p, matrix) => {
                assert.equal(Array.isArray(matrix), true);
                assert.equal(matrix.length, 4, 'loadouts matrix must have exactly 4 sets');
                for (let s = 0; s < matrix.length; s++) {
                    assert.equal(matrix[s].length, 4, `loadout set ${s} must have exactly 4 native diamond slots`);
                    for (let i = 0; i < 4; i++) {
                        validateLoadoutCell(matrix[s][i], s, i);
                    }
                }
                setAssignmentsCalls.push(matrix.map((row) => [...row]));
                return true;
            },
        },
        policy: {
            sync: async () => {
                policySyncCalls++;
                return {};
            },
        },
    };

    return {
        mock,
        restoreErrors,
        setAssignmentsCalls,
        setLoadoutSlotCalls,
        getPolicySyncCalls: () => policySyncCalls,
    };
}

function bootServerHarness({ characterId, characterName, learned, dbSlots }) {
    const strict = createStrictHmpSpellsMock();
    const events = new Map();
    const clientEvents = new Map();
    const emittedClient = [];
    const notifications = [];
    const fxCreated = [];
    const soundsPlayed = [];
    const warnings = [];
    let manaState = 100;

    const player = {
        id: characterId + 1000,
        nickname: characterName,
        connected: true,
        position: { x: 100, y: 200, z: 300 },
        rotation: { yaw: 0 },
        virtualWorld: 0,
        emit: (ev, raw) => emittedClient.push({ ev, payload: JSON.parse(raw) }),
    };

    const dbCalls = [];
    let currentDbSlots = { ...dbSlots };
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
                        getSlots: async () => ({ ...currentDbSlots }),
                        learnSpell: async () => {},
                        unlearnSpell: async () => {},
                        saveSlots: async (cid, nextSlots) => {
                            dbCalls.push({ cid, slots: [...nextSlots] });
                            currentDbSlots = {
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
        console,
        setTimeout,
        clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        PlayerManager: { getById: () => player, getAll: () => [player] },
        Exports: { register: () => {} },
        Fx: {
            create: (id, assetPath, opts) => {
                fxCreated.push({ id, assetPath, opts });
                return { setVirtualWorld: () => {} };
            },
        },
        Audio: {
            playSoundAt: (sfx, x, y, z, opts) => {
                soundsPlayed.push({ sfx, x, y, z, opts });
                return true;
            },
        },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: {
                            create: () => ({
                                info: () => {},
                                warn: (msg) => warnings.push(String(msg)),
                                error: (msg) => warnings.push(`ERROR:${String(msg)}`),
                                debug: () => {},
                            }),
                        },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-mysql') return {};
                if (name === 'hmp-core') {
                    return { characters: { active: () => ({ id: characterId, name: characterName }) } };
                }
                if (name === 'hmp-spells') return strict.mock;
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

    return {
        player,
        strict,
        events,
        clientEvents,
        emittedClient,
        notifications,
        fxCreated,
        soundsPlayed,
        warnings,
        dbCalls,
        getDbSlots: () => ({ ...currentDbSlots }),
        getMana: () => manaState,
        setMana: (v) => { manaState = v; },
    };
}

const flush = (ms = 20) => new Promise((r) => setTimeout(r, ms));

test('closure-expulso: mock estrito hmp-spells NAO e vacuously true (rejeita Bombarda cru)', async () => {
    const strict = createStrictHmpSpellsMock();
    await assert.rejects(
        () => strict.mock.loadouts.setAssignments({}, [
            ['Bombarda', 'Crucio', 'Firestorm', 'Accio'],
            [null, null, null, null],
            [null, null, null, null],
            [null, null, null, null],
        ]),
        /rejected native slot 'Bombarda'/,
    );
    assert.equal(strict.restoreErrors.length, 1);
    assert.equal(strict.restoreErrors[0].spell, 'Bombarda');
    assert.equal(strict.setAssignmentsCalls.length, 0);

    await assert.rejects(
        () => strict.mock.loadouts.setLoadoutSlot({}, 4, 'Expulso'),
        /invalid native diamond slot index 4/,
    );
});

test('closure-expulso: chars 20, 24 e 28 de logs/53 restauram loadout0 com Expulso e zero erros', async () => {
    const cases = [
        {
            label: 'char 20 (ArcaneMP_1.log:23791-23795)',
            characterId: 20,
            characterName: 'Char20',
            learned: ['Bombarda', 'Crucio', 'Firestorm', 'Accio'],
            dbSlots: { slot_1: 'bombarda', slot_2: 'crucio', slot_3: 'firestorm', slot_4: 'accio', slot_5: null },
            expectedLoadout0: ['Expulso', 'Crucio', 'Firestorm', 'Accio'],
        },
        {
            label: 'char 24 (ArcaneMP_4.log:16196-16200)',
            characterId: 24,
            characterName: 'Char24',
            learned: ['AvadaKedavra', 'Accio', 'Bombarda'],
            dbSlots: { slot_1: 'avadakedavra', slot_2: 'accio', slot_3: 'bombarda', slot_4: null, slot_5: null },
            expectedLoadout0: ['AvadaKedavra', 'Accio', 'Expulso', null],
        },
        {
            label: 'char 28 (ArcaneMP_4.log:62551-62559)',
            characterId: 28,
            characterName: 'Char28',
            learned: ['AvadaKedavra', 'Bombarda', 'Diffindo', 'Revelio'],
            dbSlots: { slot_1: 'avadakedavra', slot_2: 'bombarda', slot_3: 'diffindo', slot_4: 'revelio', slot_5: null },
            expectedLoadout0: ['AvadaKedavra', 'Expulso', 'Diffindo', null], // Revelio tem nativeCastable: false
        },
    ];

    for (const tc of cases) {
        const env = bootServerHarness(tc);
        await flush();
        await env.events.get('hmp:character:loaded')?.({
            session: { player: env.player },
            character: { id: tc.characterId },
        });
        await flush();

        assert.equal(env.strict.restoreErrors.length, 0, `${tc.label}: zero restore errors`);
        assert.equal(env.warnings.length, 0, `${tc.label}: zero warnings (${env.warnings.join('; ')})`);
        assert.equal(env.strict.setAssignmentsCalls.length, 1, `${tc.label}: exatamente 1 setAssignments no load`);
        const loadout0 = env.strict.setAssignmentsCalls[0][0];
        assert.deepEqual(loadout0, tc.expectedLoadout0, `${tc.label}: loadout0 deve usar Expulso`);
        assert.equal(loadout0.includes('Bombarda'), false, `${tc.label}: loadout0 nunca deve conter 'Bombarda'`);
        assert.equal(env.strict.setLoadoutSlotCalls.length, 0, `${tc.label}: nunca chama setLoadoutSlot diretamente`);
    }
});

test('closure-expulso: slot 5 legado com 1..4 cheios migra para Grimorio (slot_5 = NULL) e recusa slotIndex 4', async () => {
    const env = bootServerHarness({
        characterId: 20,
        characterName: 'Char20Slot5',
        learned: ['Accio', 'Crucio', 'Firestorm', 'Diffindo', 'Bombarda'],
        dbSlots: { slot_1: 'Accio', slot_2: 'Crucio', slot_3: 'Firestorm', slot_4: 'Diffindo', slot_5: 'Bombarda' },
    });
    await flush();
    await env.events.get('hmp:character:loaded')?.({
        session: { player: env.player },
        character: { id: 20 },
    });
    await flush();

    // Migracao preguiçosa: 1 escrita no DB limpando slot_5, sem vazar para o diamante 0..3
    assert.equal(env.dbCalls.length, 1, 'deve persistir migracao exatamente 1 vez');
    assert.equal(env.getDbSlots().slot_5, null, 'slot_5 deve ficar NULL no DB');
    assert.equal(env.notifications.length, 1, 'deve notificar jogador uma unica vez');
    assert.ok(String(env.notifications[0].message || '').includes('Bombarda'));
    assert.ok(String(env.notifications[0].message || '').includes('Grimório'));
    assert.equal(env.strict.restoreErrors.length, 0);
    assert.deepEqual(env.strict.setAssignmentsCalls[0][0], ['Accio', 'Crucio', 'Firestorm', 'Diffindo']);
    assert.equal(env.strict.setLoadoutSlotCalls.length, 0);

    // Tentativa direta de conjurar slotIndex 4 (antigo slot 5) e recusada pelo teto rigido 4
    env.clientEvents.get('viccs:spells:slot:cast')?.(env.player, JSON.stringify({
        slotIndex: 4,
        origin: { x: 100, y: 200, z: 300 },
        aimYaw: 0,
    }));
    await flush();

    assert.equal(env.emittedClient.some((e) => e.ev === 'viccs:spells:castApproved'), false);
    assert.equal(env.fxCreated.length, 0);
    assert.equal(env.soundsPlayed.length, 0);
    assert.equal(env.getMana(), 100);
    assert.equal(
        env.strict.setLoadoutSlotCalls.some((c) => c.slotIdx === 4),
        false,
        'nunca deve tentar setLoadoutSlot(4, ...)',
    );
});

test('closure-expulso: toggles nativos (Lumos e Disillusionment) em slot_5 legado migram para slot livre em 1..4', async () => {
    for (const toggleSpell of ['Lumos', 'Disillusionment']) {
        const env = bootServerHarness({
            characterId: 24,
            characterName: `Char24_${toggleSpell}`,
            learned: ['Accio', toggleSpell],
            dbSlots: { slot_1: 'Accio', slot_2: null, slot_3: null, slot_4: null, slot_5: toggleSpell },
        });
        await flush();
        await env.events.get('hmp:character:loaded')?.({
            session: { player: env.player },
            character: { id: 24 },
        });
        await flush();

        assert.equal(env.dbCalls.length, 1, `${toggleSpell}: migracao deve escrever 1x`);
        assert.deepEqual(env.getDbSlots(), {
            slot_1: 'Accio',
            slot_2: toggleSpell,
            slot_3: null,
            slot_4: null,
            slot_5: null,
        });
        assert.deepEqual(
            env.strict.setAssignmentsCalls[0][0],
            ['Accio', toggleSpell, null, null],
            `${toggleSpell}: syncHmpSpellsState deve receber estado ja migrado para slot_2`,
        );
        assert.equal(env.notifications.length, 0, `${toggleSpell}: mover para vaga livre nao exige aviso de perda`);
        assert.equal(env.strict.restoreErrors.length, 0);
        assert.equal(
            env.strict.setLoadoutSlotCalls.some((c) => c.slotIdx === 4),
            false,
            `${toggleSpell}: nunca deve tentar setLoadoutSlot(4, ...)`,
        );
    }
});
