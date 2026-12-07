// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Sorting Hat Fail-Proof Tests
// Arquivo: test/service.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const defaultConfig = require('../config/default.json');
const {
    shuffleArray,
    resolveHouseKey,
    startCeremonySession,
    submitAnswer,
    submitFinalChoice,
    buildClientPrompt,
} = require('../server/service');

test('shuffleArray preserves all elements without mutating input', () => {
    const original = [1, 2, 3, 4, 5, 6];
    const shuffled = shuffleArray(original, () => 0.25);

    assert.deepEqual(original, [1, 2, 3, 4, 5, 6]);
    assert.deepEqual([...shuffled].sort((a, b) => a - b), original);
});

test('startCeremonySession selects 8 unique questions and hides weights in client prompt', () => {
    const session = startCeremonySession({
        characterId: 101,
        questionBank: defaultConfig.questionBank,
        questionsPerSession: 8,
    });

    assert.equal(session.questionIds.length, 8);
    assert.equal(new Set(session.questionIds).size, 8);
    assert.equal(session.currentOptions.length, 4);

    const prompt = buildClientPrompt({
        session,
        questionBank: defaultConfig.questionBank,
        hatstallQuestion: defaultConfig.hatstallQuestion,
        housesMeta: defaultConfig.houses,
        whispers: defaultConfig.whispers,
    });

    const serialized = JSON.stringify(prompt);
    assert.equal(serialized.includes('weights'), false);
    assert.equal(serialized.includes('scores'), false);
    assert.equal(prompt.question.options.length, 4);
    assert.ok(prompt.question.options[0].token.length >= 8);
});

test('submitAnswer triggers Hatstall when top-2 difference is below threshold 1.6', () => {
    // Cria banco mínimo determinístico para forçar empate técnico < 1.6 após 8 respostas
    const tieBank = Array.from({ length: 8 }, (_, idx) => ({
        id: `q_${idx}`,
        category: 'Teste',
        text: `Pergunta ${idx}`,
        options: [
            { text: 'Opção A', weights: { G: 1.0, R: 0.95, H: 0.0, S: 0.0 } },
            { text: 'Opção B', weights: { G: 1.0, R: 0.95, H: 0.0, S: 0.0 } },
            { text: 'Opção C', weights: { G: 1.0, R: 0.95, H: 0.0, S: 0.0 } },
            { text: 'Opção D', weights: { G: 1.0, R: 0.95, H: 0.0, S: 0.0 } },
        ],
    }));

    let session = startCeremonySession({
        characterId: 7,
        questionBank: tieBank,
        questionsPerSession: 8,
    });

    for (let i = 0; i < 8; i++) {
        session = submitAnswer({
            session,
            token: session.currentOptions[0].token,
            questionBank: tieBank,
            hatstallQuestion: defaultConfig.hatstallQuestion,
            hatstallThreshold: 1.6,
        });
    }

    assert.equal(session.status, 'HATSTALL');
    assert.equal(session.isHatstallTriggered, true);
    assert.equal(session.questionIds.length, 9);

    // Responde a pergunta de desempate e verifica transição para DELIBERATING
    session = submitAnswer({
        session,
        token: session.currentOptions[0].token,
        questionBank: tieBank,
        hatstallQuestion: defaultConfig.hatstallQuestion,
        hatstallThreshold: 1.6,
    });

    assert.equal(session.status, 'DELIBERATING');
    assert.ok(['G', 'R', 'H', 'S'].includes(session.primaryHouse));
    assert.ok(['G', 'R', 'H', 'S'].includes(session.secondaryHouse));
});

test('submitAnswer rejects invalid/replayed option tokens', () => {
    const session = startCeremonySession({
        characterId: 9,
        questionBank: defaultConfig.questionBank,
        questionsPerSession: 8,
    });

    assert.throws(() => submitAnswer({
        session,
        token: 'forged-token-000',
        questionBank: defaultConfig.questionBank,
        hatstallQuestion: defaultConfig.hatstallQuestion,
    }), TypeError);
});

test('sorting session state can pause mid-quiz and resume without reroll', () => {
    let session = startCeremonySession({
        characterId: 55,
        questionBank: defaultConfig.questionBank,
        questionsPerSession: 8,
    });
    const originalQuestionIds = [...session.questionIds];

    for (let i = 0; i < 3; i++) {
        session = submitAnswer({
            session,
            token: session.currentOptions[0].token,
            questionBank: defaultConfig.questionBank,
            hatstallQuestion: defaultConfig.hatstallQuestion,
            hatstallThreshold: 1.6,
        });
    }

    const persistedSnapshot = JSON.parse(JSON.stringify(session));
    assert.equal(persistedSnapshot.status, 'IN_PROGRESS');
    assert.equal(persistedSnapshot.currentIndex, 3);
    assert.deepEqual(persistedSnapshot.questionIds, originalQuestionIds);

    let resumed = persistedSnapshot;
    while (resumed.status === 'IN_PROGRESS' || resumed.status === 'HATSTALL') {
        resumed = submitAnswer({
            session: resumed,
            token: resumed.currentOptions[0].token,
            questionBank: defaultConfig.questionBank,
            hatstallQuestion: defaultConfig.hatstallQuestion,
            hatstallThreshold: 1.6,
        });
    }

    assert.equal(resumed.status, 'DELIBERATING');
    assert.ok(['G', 'R', 'H', 'S'].includes(resumed.primaryHouse));
});

test('viccs-sorting auto-teleports unsorted player to FT_HW_GreatHall and opens Sorting Hat via PlayerManager.getById', async () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const fastTravels = [];
    const clientEmits = [];
    const fades = [];

    const player = {
        id: 88,
        nickname: 'Novato',
        connected: true,
        position: { x: 366784, y: -461527, z: -82610 },
        location: () => ({ destinationId: null, x: 366784, y: -461527, z: -82610 }),
        setFastTravelUnlocked: () => {},
        fastTravel: (dest) => {
            fastTravels.push(dest);
            setTimeout(() => {
                player.position = { x: 401000, y: -441000, z: -80000 };
                eventMap.get('playerFastTravelComplete')?.(player, 901, 0);
            }, 15);
            return 901;
        },
        emit: (ev, raw) => clientEmits.push({ ev, raw }),
    };

    const prevPlayerManager = global.PlayerManager;
    global.PlayerManager = {
        getById: (id) => (Number(id) === 88 ? player : null),
        getAll: () => [player],
    };

    try {
        let savedSession = null;
        const handlers = createHandlers({
            hmp: {
                rateLimit: { create: () => ({ allow: () => true }) },
                validation: { string: (v) => String(v) },
            },
            core: { characters: { active: () => ({ id: 601, name: 'Novato' }) } },
            houses: { membership: { get: async () => null, set: async () => true, clear: async () => true } },
            viccsCore: { audit: { record: async () => true }, safeImport: () => null },
            viccsUi: { fade: async (_p, d) => fades.push(d), notify: () => {}, audioCue: () => {} },
            database: {
                getSession: async () => savedSession,
                saveSession: async (s) => { savedSession = s; return s; },
                deleteSession: async () => {},
            },
            config: {
                ...defaultConfig,
                featureToggles: { ...defaultConfig.featureToggles, autoStartOnOnboarding: true },
                ceremonyLocation: { enabled: true, fastTravelId: 'FT_HW_GreatHall', timeoutMs: 2000, settleMs: 10 },
            },
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();
        await eventMap.get('viccs:characters:onboardingReady')({
            playerId: 88,
            characterId: 601,
            house: null,
            introCompleted: false,
        });

        assert.deepEqual(fastTravels, ['FT_HW_GreatHall']);
        assert.equal(fades.some((f) => f.direction === 'in'), true);
        assert.equal(fades.some((f) => f.direction === 'out'), true);
        assert.equal(clientEmits.some((e) => e.ev === 'viccs:sorting:state'), true);
        handlers.stopAll();
    } finally {
        global.PlayerManager = prevPlayerManager;
    }
});

test('viccs-sorting integrates website preferred_house via AWAITING_CHOICE when quiz result differs and respects student choice', () => {
    // Cria banco que sempre leva para Sonserina ('S')
    const slythBank = Array.from({ length: 8 }, (_, idx) => ({
        id: `qs_${idx}`,
        category: 'Ambição',
        text: `Dilema ${idx}`,
        options: [
            { text: 'Busco poder', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
            { text: 'Busco poder 2', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
            { text: 'Busco poder 3', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
            { text: 'Busco poder 4', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
        ],
    }));

    // Jogador escolheu Grifinória previamente no website
    let session = startCeremonySession({
        characterId: 7,
        questionBank: slythBank,
        questionsPerSession: 8,
        preferredHouse: 'gryffindor',
        housesMeta: defaultConfig.houses,
    });
    assert.equal(resolveHouseKey('gryffindor', defaultConfig.houses), 'G');
    assert.equal(session.preferredHouse, 'G');

    const firstPrompt = buildClientPrompt({
        session,
        questionBank: slythBank,
        hatstallQuestion: defaultConfig.hatstallQuestion,
        housesMeta: defaultConfig.houses,
        whispers: defaultConfig.whispers,
    });
    assert.equal(firstPrompt.preferredHouse.slug, 'gryffindor');
    assert.equal(firstPrompt.preferredHouse.name, 'Grifinória');

    for (let i = 0; i < 8; i++) {
        session = submitAnswer({
            session,
            token: session.currentOptions[0].token,
            questionBank: slythBank,
            hatstallQuestion: defaultConfig.hatstallQuestion,
            hatstallThreshold: 1.6,
        });
    }

    // Como quiz deu S e portal era G, entra em AWAITING_CHOICE com ambas opções
    assert.equal(session.status, 'AWAITING_CHOICE');
    assert.equal(session.suggestedHouse, 'S');
    assert.equal(session.preferredHouse, 'G');

    const choicePrompt = buildClientPrompt({
        session,
        questionBank: slythBank,
        hatstallQuestion: defaultConfig.hatstallQuestion,
        housesMeta: defaultConfig.houses,
        whispers: defaultConfig.whispers,
    });
    assert.equal(choicePrompt.status, 'AWAITING_CHOICE');
    assert.equal(choicePrompt.choicePrompt.suggestedHouse.slug, 'slytherin');
    assert.equal(choicePrompt.choicePrompt.preferredHouse.slug, 'gryffindor');

    // Rejeita escolha inventada
    assert.throws(() => submitFinalChoice({ session, choice: 'INVALID', housesMeta: defaultConfig.houses }), TypeError);

    // Jogador decide manter a escolha do Website (Grifinória)
    const finalized = submitFinalChoice({ session, choice: 'WEBSITE', housesMeta: defaultConfig.houses });
    assert.equal(finalized.status, 'DELIBERATING');
    assert.equal(finalized.primaryHouse, 'G');
    assert.equal(finalized.secondaryHouse, 'S');
    assert.equal(finalized.playerChoice, 'WEBSITE');

    const delibPrompt = buildClientPrompt({
        session: finalized,
        questionBank: slythBank,
        hatstallQuestion: defaultConfig.hatstallQuestion,
        housesMeta: defaultConfig.houses,
        whispers: defaultConfig.whispers,
    });
    assert.equal(delibPrompt.overrodeQuiz, true);
    assert.equal(delibPrompt.suggestedHouseName, 'Sonserina');
});

test('viccs-sorting auto-deliberates with matchedPreference when quiz matches website preferred_house', () => {
    const gryffBank = Array.from({ length: 8 }, (_, idx) => ({
        id: `qg_${idx}`,
        category: 'Coragem',
        text: `Dilema ${idx}`,
        options: [
            { text: 'Ajo com coragem', weights: { G: 3.0, H: 0.1, R: 0.0, S: 0.0 } },
            { text: 'Ajo com coragem 2', weights: { G: 3.0, H: 0.1, R: 0.0, S: 0.0 } },
            { text: 'Ajo com coragem 3', weights: { G: 3.0, H: 0.1, R: 0.0, S: 0.0 } },
            { text: 'Ajo com coragem 4', weights: { G: 3.0, H: 0.1, R: 0.0, S: 0.0 } },
        ],
    }));

    let session = startCeremonySession({
        characterId: 8,
        questionBank: gryffBank,
        questionsPerSession: 8,
        preferredHouse: 'gryffindor',
        housesMeta: defaultConfig.houses,
    });

    for (let i = 0; i < 8; i++) {
        session = submitAnswer({
            session,
            token: session.currentOptions[0].token,
            questionBank: gryffBank,
            hatstallQuestion: defaultConfig.hatstallQuestion,
            hatstallThreshold: 1.6,
        });
    }

    assert.equal(session.status, 'DELIBERATING');
    assert.equal(session.primaryHouse, 'G');
    assert.equal(session.playerChoice, 'MATCHED');
});

test('viccs-sorting handlers read preferred_house from viccs-characters, pause on AWAITING_CHOICE and finalize player decision', async () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const clientEmits = [];
    const emittedEvents = [];
    const setHouseCalls = [];
    let savedSession = null;

    const slythBank = Array.from({ length: 8 }, (_, idx) => ({
        id: `qh_${idx}`,
        category: 'Astúcia',
        text: `Pergunta ${idx}`,
        options: [
            { text: 'Opção A', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
            { text: 'Opção B', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
            { text: 'Opção C', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
            { text: 'Opção D', weights: { S: 3.0, R: 0.1, G: 0.0, H: 0.0 } },
        ],
    }));

    const player = {
        id: 42,
        nickname: 'Yester',
        connected: true,
        emit: (ev, raw) => clientEmits.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        sendChat: () => {},
    };

    const handlers = createHandlers({
        hmp: {
            rateLimit: { create: () => ({ allow: () => true }) },
            validation: { string: (v) => String(v) },
        },
        core: { characters: { active: () => ({ id: 7, name: 'Yester Alastair' }) } },
        houses: {
            membership: {
                get: async () => null,
                set: async (_p, slug) => {
                    setHouseCalls.push(slug);
                    return { house: slug };
                },
                clear: async () => true,
            },
        },
        viccsCore: {
            audit: { record: async () => true },
            ecosystem: {
                getApi: (name) => {
                    if (name === 'viccs-characters') {
                        return {
                            profiles: {
                                get: async () => ({ character_id: 7, preferred_house: 'gryffindor' }),
                            },
                            sync: { reapplyHouseRobes: async () => ({ ok: true }) },
                        };
                    }
                    return null;
                },
            },
            safeImport: () => null,
        },
        viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
        database: {
            getSession: async () => savedSession,
            saveSession: async (s) => {
                savedSession = s;
                return s;
            },
            deleteSession: async () => {},
        },
        config: {
            ...defaultConfig,
            rules: { ...defaultConfig.rules, deliberationMs: 10 },
            questionBank: slythBank,
        },
        events: {
            on: (ev, fn) => eventMap.set(ev, fn),
            onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
            emit: (ev, payload) => emittedEvents.push({ ev, payload }),
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    handlers.registerEvents();
    await handlers.startOrResumeForPlayer(player, { silent: true });

    const answerHandler = eventMap.get('client:viccs:sorting:answer');
    for (let i = 0; i < 8; i++) {
        await answerHandler(player, JSON.stringify({ token: savedSession.currentOptions[0].token }));
    }

    assert.equal(savedSession.status, 'AWAITING_CHOICE');
    const awaitingEmit = clientEmits.filter((e) => e.ev === 'viccs:sorting:state').at(-1);
    assert.equal(awaitingEmit.payload.status, 'AWAITING_CHOICE');
    assert.equal(awaitingEmit.payload.choicePrompt.suggestedHouse.slug, 'slytherin');
    assert.equal(awaitingEmit.payload.choicePrompt.preferredHouse.slug, 'gryffindor');

    // Jogador decide manter Grifinória (pré-seleção do website)
    await eventMap.get('client:viccs:sorting:chooseHouse')(player, JSON.stringify({ choice: 'WEBSITE' }));
    await new Promise((r) => setTimeout(r, 2500));

    assert.equal(savedSession.status, 'COMPLETED');
    assert.deepEqual(setHouseCalls, ['gryffindor']);
    const completedEv = emittedEvents.find((e) => e.ev === 'viccs:sorting:completed');
    assert.ok(completedEv);
    assert.equal(completedEv.payload.primaryHouse, 'gryffindor');
    assert.equal(completedEv.payload.playerChoice, 'WEBSITE');
    handlers.stopAll();
});

test('sorting handlers clean up sorting sessions on hmp:character:deleted and viccs:characters:deleted', async () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const deletedSessionIds = [];

    const handlers = createHandlers({
        hmp: {
            rateLimit: { create: () => ({ allow: () => true }) },
            validation: { string: (v) => String(v) },
        },
        core: { characters: { active: () => null } },
        houses: { membership: { get: async () => null } },
        viccsCore: {
            audit: { record: async () => true },
            ecosystem: { getApi: () => null },
            safeImport: () => null,
        },
        viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
        database: {
            getSession: async () => null,
            saveSession: async (s) => s,
            deleteSession: async (id) => deletedSessionIds.push(id),
        },
        config: defaultConfig,
        events: {
            on: (ev, fn) => eventMap.set(ev, fn),
            onClient: () => {},
            emit: () => {},
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    handlers.registerEvents();
    await eventMap.get('hmp:character:deleted')({ character: { id: 12 } });
    await eventMap.get('viccs:characters:deleted')({ characterId: 13 });

    assert.deepEqual(deletedSessionIds, [12, 13]);
    handlers.stopAll();
});

test('1.62.1.0.0.5p defaultConfig nunca teleporta jogador sem casa para Hogwarts nem abre Chapeu Seletor no relog', async () => {
    assert.equal(defaultConfig.featureToggles.autoStartOnOnboarding, false);

    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const fastTravels = [];
    const clientEmits = [];

    const player = {
        id: 89,
        nickname: 'SemCasaRelog',
        connected: true,
        position: { x: 399893.84, y: -486100.7, z: -84959.85 },
        location: () => ({ areaId: 'Overland', x: 399893.84, y: -486100.7, z: -84959.85 }),
        fastTravel: (dest) => { fastTravels.push(dest); return 1; },
        emit: (ev, raw) => clientEmits.push({ ev, raw }),
    };

    const prevPlayerManager = global.PlayerManager;
    global.PlayerManager = { getById: () => player, getAll: () => [player] };

    try {
        const handlers = createHandlers({
            hmp: {
                rateLimit: { create: () => ({ allow: () => true }) },
                validation: { string: (v) => String(v) },
            },
            core: { characters: { active: () => ({ id: 602, name: 'Sem Casa' }) } },
            houses: { membership: { get: async () => null, set: async () => true, clear: async () => true } },
            viccsCore: {
                audit: { record: async () => true },
                ecosystem: { getApi: () => null },
                safeImport: () => null,
            },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {
                getSession: async () => null,
                saveSession: async (s) => s,
                deleteSession: async () => {},
            },
            config: defaultConfig,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: () => {},
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();
        await eventMap.get('viccs:characters:onboardingReady')({
            playerId: 89,
            characterId: 602,
            house: null,
            introCompleted: false,
            deferSortingForQuests: false,
        });

        assert.deepEqual(fastTravels, [], 'nao deve puxar jogador sem casa para FT_HW_GreatHall no login');
        assert.equal(clientEmits.some((e) => e.ev === 'viccs:sorting:state'), false, 'nao deve forcar UI do Chapeu Seletor no spawn');
        handlers.stopAll();
    } finally {
        global.PlayerManager = prevPlayerManager;
    }
});

