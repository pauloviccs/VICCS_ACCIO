// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Characters Tests
// Arquivo: test/service.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const defaultConfig = require('../config/default.json');
const {
    resolveWandHandle,
    normalizeApplicationToProfile,
    buildCharacterSheetViewModel,
    buildCreatorPrefillFromApplication,
    planCreatorBackdropMove,
    planHouseRobePatch,
} = require('../server/service');

test('resolveWandHandle returns exact handle or falls back safely', () => {
    const exact = resolveWandHandle('celestial-blue', defaultConfig.wandHandles);
    const fallback = resolveWandHandle('does-not-exist', defaultConfig.wandHandles);

    assert.equal(exact.family, 'Celestial');
    assert.equal(fallback.id, 'arrow-black');
});

test('normalizeApplicationToProfile maps Supabase application to VICCS character profile', () => {
    const profile = normalizeApplicationToProfile({
        id: 'uuid-123',
        discord_id: '149567984597466064',
        first_name: 'Albus',
        last_name: 'Diggory',
        birth_date: '1989-07-31',
        birth_place: 'Londres',
        blood_status: 'half-blood',
        preferred_house: 'ravenclaw',
        wand_wood: 'Teixo',
        wand_core: 'Pena de Fênix',
        wand_length: '12 polegadas',
        wand_flexibility: 'Maleável',
        wand_handle: 'botanical-gold',
        patronus: 'Fênix',
    }, defaultConfig.defaults, defaultConfig.wandHandles);

    assert.equal(profile.fullName, 'Albus Diggory');
    assert.equal(profile.preferredHouse, 'ravenclaw');
    assert.equal(profile.wand.handleId, 'botanical-gold');
    assert.equal(profile.characterBackstory, '');
});

test('buildCharacterSheetViewModel formats labels and wand URLs cleanly', () => {
    const vm = buildCharacterSheetViewModel({
        character: { id: 7, name: 'Elena Vance' },
        profile: { academic_year: 3, blood_status: 'muggle-born', birth_place: 'Edimburgo' },
        wand: { wood: 'Videira', core: 'Pelo de Unicórnio', length: '10¾ polegadas', flexibility: 'Dócil', handle_id: 'regal-blue' },
        house: 'slytherin',
        handles: defaultConfig.wandHandles,
        initialTab: 'wand',
    });

    assert.equal(vm.initialTab, 'wand');
    assert.equal(vm.houseLabel, 'Sonserina');
    assert.equal(vm.bloodStatusLabel, 'Nascido Trouxa');
    assert.equal(vm.wand.handleFamily, 'Régio');
    assert.ok(vm.wand.cutoutUrl.endsWith('/regal-blue.png'));
});

test('normalizeApplicationToProfile preserves full long backstory (>24k chars), dormitory, and wordCount', () => {
    const longBackstory = `${'Palavra '.repeat(3500)}fim.`;
    assert.ok(longBackstory.length > 24000);

    const profile = normalizeApplicationToProfile({
        id: 'uuid-long',
        discord_id: '149567984597466064',
        first_name: 'Astro',
        last_name: 'Gowdie',
        dormitory: 'witch',
        character_backstory: longBackstory,
        word_count: 3501,
    }, defaultConfig.defaults, defaultConfig.wandHandles);

    assert.equal(profile.dormitory, 'witch');
    assert.equal(profile.wordCount, 3501);
    assert.equal(profile.characterBackstory.length, longBackstory.length);
    assert.ok(profile.characterBackstory.endsWith('fim.'));
});

test('buildCreatorPrefillFromApplication prioritizes first_name/last_name and supports character_name fallback', () => {
    const modern = buildCreatorPrefillFromApplication({
        id: 'app-modern-1',
        first_name: 'Hermione',
        last_name: 'Granger',
        dormitory: 'witch',
        preferred_house: 'gryffindor',
        blood_status: 'muggle-born',
        birth_date: '1979-09-19',
        birth_place: 'Londres',
        patronus: 'Lontra',
        word_count: 3104,
        wand_wood: 'Videira',
        wand_core: 'Coração de Dragão',
        wand_length: '10¾ polegadas',
        wand_flexibility: 'Flexível',
        wand_handle: 'botanical-gold',
    }, defaultConfig.wandHandles);
    assert.equal(modern.applicationId, 'app-modern-1');
    assert.equal(modern.first, 'Hermione');
    assert.equal(modern.last, 'Granger');
    assert.equal(modern.dormitory, 'witch');
    assert.equal(modern.preferredHouse, 'gryffindor');
    assert.equal(modern.preferredHouseLabel, 'Grifinória');
    assert.equal(modern.bloodStatusLabel, 'Nascido Trouxa');
    assert.equal(modern.wordCount, 3104);
    assert.equal(modern.wand.handleFamily, 'Botânico');

    const legacy = buildCreatorPrefillFromApplication({
        character_name: 'Draco Malfoy',
        preferred_house: 'slytherin',
    }, defaultConfig.wandHandles);
    assert.equal(legacy.first, 'Draco');
    assert.equal(legacy.last, 'Malfoy');
    assert.equal(legacy.dormitory, 'wizard');
    assert.equal(legacy.preferredHouse, 'slytherin');
    assert.equal(legacy.preferredHouseLabel, 'Sonserina');

    assert.equal(buildCreatorPrefillFromApplication({}), null);
});

test('planHouseRobePatch grants uniform cleanly and preserves custom equipped gear unless forced', () => {
    const fresh = planHouseRobePatch({
        house: 'gryffindor',
        nativeRows: [],
        force: false,
    });
    assert.equal(fresh.ok, true);
    assert.deepEqual(fresh.operations, [
        { op: 'give', itemId: 'Outfit_001_Basic', identified: true, equipped: true },
        { op: 'give', itemId: 'Back_001_Basic', identified: true, equipped: true },
    ]);

    const customWorn = planHouseRobePatch({
        house: 'ravenclaw',
        nativeRows: [
            { itemId: 'Outfit_020_Fancy', holder: 'Outfit', equipped: true, count: 1 },
            { itemId: 'Back_001_Basic', holder: 'Back', equipped: false, count: 1 },
        ],
        force: false,
    });
    assert.equal(customWorn.preservedCustomGear, true);
    assert.deepEqual(customWorn.operations, [
        { op: 'give', itemId: 'Outfit_001_Basic', identified: true, equipped: false },
        { op: 'equip', itemId: 'Back_001_Basic' },
    ]);

    const forced = planHouseRobePatch({
        house: 'ravenclaw',
        nativeRows: [
            { itemId: 'Outfit_020_Fancy', holder: 'Outfit', equipped: true, count: 1 },
            { itemId: 'Outfit_001_Basic', holder: 'Outfit', equipped: false, count: 1 },
            { itemId: 'Back_001_Basic', holder: 'Back', equipped: true, count: 1 },
        ],
        force: true,
    });
    assert.deepEqual(forced.operations, [
        { op: 'equip', itemId: 'Outfit_001_Basic' },
    ]);

    const noHouse = planHouseRobePatch({ house: null });
    assert.equal(noHouse.ok, false);

    const unaffiliated = planHouseRobePatch({
        house: 'unaffiliated',
        nativeRows: [],
        force: false,
    });
    assert.equal(unaffiliated.ok, true);
    assert.equal(unaffiliated.house, 'unaffiliated');
    assert.deepEqual(unaffiliated.operations, [
        { op: 'give', itemId: 'Outfit_001_Basic', identified: true, equipped: true },
        { op: 'give', itemId: 'Back_001_Basic', identified: true, equipped: true },
    ]);

    const unaffiliatedNullAllow = planHouseRobePatch({
        house: null,
        allowUnaffiliated: true,
        nativeRows: [],
    });
    assert.equal(unaffiliatedNullAllow.ok, true);
    assert.equal(unaffiliatedNullAllow.house, 'unaffiliated');
});

test('viccs-characters handlers dress unaffiliated students via inventory.patch + gear.equip and use PlayerManager.getById', async () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const emittedEvents = [];
    const clientEmits = [];
    const patchCalls = [];
    const equipCalls = [];

    const inventoryRows = [
        { itemId: 'Outfit_001_Basic', holder: 'Outfit', equipped: false, variation: 'var-outfit-1' },
    ];

    const player = {
        id: 77,
        nickname: 'Calouro',
        connected: true,
        inventory: {
            list: () => inventoryRows.map((r) => ({ ...r })),
            patch: (ops, _opts, cb) => {
                patchCalls.push(ops);
                for (const op of ops) {
                    if (op.op !== 'give') return cb(new Error('Unknown inventory patch operation'));
                    inventoryRows.push({ itemId: op.itemId, holder: 'ActorBackpack', equipped: Boolean(op.equipped), variation: 'var-new' });
                }
                cb(null, { revision: 3 });
            },
            waitForRevision: async () => true,
        },
        gear: {
            equip: (itemId, opts, cb) => {
                equipCalls.push({ itemId, opts });
                const target = inventoryRows.find((r) => r.itemId === itemId);
                if (target) target.equipped = true;
                cb(null, { ok: true });
            },
        },
        emit: (ev, raw) => clientEmits.push({ ev, raw }),
    };

    const prevPlayerManager = global.PlayerManager;
    global.PlayerManager = {
        getById: (id) => (Number(id) === 77 ? player : null),
        getAll: () => [player],
    };

    try {
        let currentProfile = {
            character_id: 501,
            full_name: 'Helena Raven',
            blood_status: 'half-blood',
            academic_year: 1,
            house: null,
            intro_completed: 0,
            robes_house: null,
            robes_applied: 0,
        };
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: () => ({ player, playerId: 77 }) },
                characters: { active: () => ({ id: 501, name: 'Helena Raven' }) },
            },
            houses: {
                membership: { get: async () => (currentProfile.house ? { house: currentProfile.house } : null), sync: async () => true },
            },
            viccsCore: { audit: { record: async () => true }, auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null }, safeImport: () => null },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {
                getProfile: async () => ({ ...currentProfile }),
                getWand: async () => ({ wood: 'Teixo', core: 'Pena de Fênix', length: '11', flexibility: 'Firme', handle_id: 'imperial-brown-gold' }),
                upsertProfile: async (_id, data) => ({ ...currentProfile, ...data }),
                upsertWand: async (_id, w) => w,
                updateRobesState: async (_id, s) => {
                    currentProfile = { ...currentProfile, robes_house: s.robesHouse, robes_applied: s.robesApplied ? 1 : 0 };
                    return currentProfile;
                },
                updateSortingResult: async (_id, s) => {
                    currentProfile = { ...currentProfile, house: s.primaryHouse, secondary_house: s.secondaryHouse, hatstall: s.hatstall ? 1 : 0 };
                    return currentProfile;
                },
                markIntroCompleted: async () => {},
            },
            supabaseBridge: { isConfigured: () => false },
            config: defaultConfig,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
                emit: (ev, payload) => emittedEvents.push({ ev, payload }),
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();

        // Spawn complete -> equips unassigned Hogwarts robes BEFORE sorting and emits onboardingReady
        const onSpawnComplete = eventMap.get('hmp:spawn:complete');
        await onSpawnComplete({ session: { player, playerId: 77 }, character: { id: 501, name: 'Helena Raven' } });
        // wait microtasks cleanly
        await new Promise((r) => setTimeout(r, 20));

        assert.equal(patchCalls.length, 1);
        assert.deepEqual(patchCalls[0].map((op) => op.op), ['give']);
        assert.equal(patchCalls[0][0].itemId, 'Back_001_Basic');
        assert.equal(equipCalls.length, 1);
        assert.equal(equipCalls[0].itemId, 'Outfit_001_Basic');
        assert.equal(equipCalls[0].opts.variation, 'var-outfit-1');
        assert.equal(currentProfile.robes_house, 'unaffiliated');
        assert.equal(currentProfile.robes_applied, 1);
        assert.equal(emittedEvents.some((e) => e.ev === 'viccs:characters:onboardingReady'), true);

        // Sorting completed -> resolved via PlayerManager.getById and updates robes_house
        await eventMap.get('viccs:sorting:completed')({ playerId: 77, characterId: 501, primaryHouse: 'ravenclaw', hatstall: false });
        assert.equal(currentProfile.house, 'ravenclaw');
        assert.equal(currentProfile.robes_house, 'ravenclaw');
    } finally {
        global.PlayerManager = prevPlayerManager;
    }
});

test('viccs-characters creator code gate verifies, survives cancel without burning code, and commits on hmp:character:created', async () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const emittedEvents = [];
    const clientEmits = [];
    const consumedCodes = [];
    const linkedApps = [];
    const auditLogs = [];
    let upsertedProfile = null;
    let upsertedWand = null;

    const fullLongStory = `${'Crônica ancestral de Astro Gowdie em Hogwarts. '.repeat(650)}Final da jornada.`;
    assert.ok(fullLongStory.length > 24000);

    const player = {
        id: 88,
        nickname: 'AstroG',
        connected: true,
        emit: (ev, raw) => clientEmits.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
    };

    const appRows = {
        'app-pending': {
            id: 'app-pending',
            status: 'pending',
            discord_id: '149567984597466064',
            first_name: 'Astro',
            last_name: 'Pendente',
            dormitory: 'wizard',
            character_backstory: 'Ainda em revisão.',
            word_count: 3,
            game_character_id: null,
        },
        'app-approved': {
            id: 'app-approved',
            status: 'approved',
            discord_id: '149567984597466064',
            first_name: 'Astro',
            last_name: 'Gowdie',
            birth_date: '1989-03-14',
            birth_place: 'Edimburgo',
            blood_status: 'half-blood',
            dormitory: 'wizard',
            preferred_house: 'slytherin',
            patronus: 'Corvo Negro',
            wand_wood: 'Ébano',
            wand_core: 'Fibra de Coração de Dragão',
            wand_length: '12 polegadas',
            wand_flexibility: 'Inflexível',
            wand_handle: 'regal-blue',
            character_backstory: fullLongStory,
            word_count: 4553,
            game_character_id: null,
        },
    };

    const handlers = createHandlers({
        hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
        core: { sessions: { get: () => ({ player, playerId: 88 }) }, characters: { active: () => null } },
        houses: null,
        viccsCore: {
            audit: { record: async (entry) => auditLogs.push(entry) },
            auth: {
                isTicketBridgeConfigured: () => true,
                getVerifiedSession: () => null,
                previewLinkCode: async (_p, rawCode) => {
                    const normalized = String(rawCode || '').trim().toUpperCase();
                    if (normalized === 'VICCS-PEN-111') return { ok: true, code: normalized, discordId: '149567984597466064', applicationId: 'app-pending' };
                    if (normalized === 'VICCS-AST-999') return { ok: true, code: normalized, discordId: '149567984597466064', applicationId: 'app-approved' };
                    return { ok: false, reason: 'Código inválido.' };
                },
                consumeLinkCode: async (_p, code, opts) => {
                    consumedCodes.push({ code, opts });
                    return { ok: true, discordId: '149567984597466064', applicationId: 'app-approved' };
                },
            },
            safeImport: () => null,
        },
        viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
        database: {
            getProfile: async () => null,
            getWand: async () => null,
            isApplicationClaimedElsewhere: async () => false,
            upsertProfile: async (charId, data) => {
                upsertedProfile = { characterId: charId, ...data };
                return upsertedProfile;
            },
            upsertWand: async (charId, data) => {
                upsertedWand = { characterId: charId, ...data };
                return upsertedWand;
            },
            updateRobesState: async () => ({}),
            updateSortingResult: async () => ({}),
            markIntroCompleted: async () => {},
        },
        supabaseBridge: {
            isConfigured: () => true,
            fetchApplicationById: async (id) => appRows[id] || null,
            linkGameCharacter: async (payload) => {
                linkedApps.push(payload);
                return true;
            },
        },
        config: defaultConfig,
        events: {
            on: (ev, fn) => eventMap.set(ev, fn),
            onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
            emit: (ev, payload) => emittedEvents.push({ ev, payload }),
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    handlers.registerEvents();

    // 1. Sem código validado, criação deve ser barrada pelo gate autoritativo
    const blocked = handlers.prepareCreationForPlayer(player);
    assert.equal(blocked.ok, false);
    assert.equal(consumedCodes.length, 0);

    // 2. Ficha pending deve ser rejeitada quando requireApprovedApplication = true
    const pendingRes = await handlers.verifyCreatorCodeForPlayer(player, 'VICCS-PEN-111');
    assert.equal(pendingRes.ok, false);
    assert.match(pendingRes.reason, /aprovação/i);
    assert.equal(consumedCodes.length, 0);

    // 3. Ficha approved valida com sucesso e retorna prefill completo, sem queimar o código
    const okRes = await handlers.verifyCreatorCodeForPlayer(player, 'viccs-ast-999');
    assert.equal(okRes.ok, true);
    assert.equal(okRes.prefill.first, 'Astro');
    assert.equal(okRes.prefill.last, 'Gowdie');
    assert.equal(okRes.prefill.dormitory, 'wizard');
    assert.equal(okRes.prefill.preferredHouse, 'slytherin');
    assert.equal(okRes.prefill.wand.handleFamily, 'Régio');
    assert.equal(consumedCodes.length, 0);

    // 4. Cancelamento limpa estado pendente sem queimar o código, permitindo revalidar depois
    eventMap.get('client:hmp-characters:cancelled')(player);
    assert.equal(handlers.prepareCreationForPlayer(player).ok, false);
    assert.equal(consumedCodes.length, 0);

    const reverified = await handlers.verifyCreatorCodeForPlayer(player, 'VICCS-AST-999');
    assert.equal(reverified.ok, true);
    const prepared = handlers.prepareCreationForPlayer(player);
    assert.equal(prepared.ok, true);
    assert.equal(prepared.claim.prefill.first, 'Astro');

    // 5. Confirmação real em hmp:character:created consome atomicamente, grava full backstory e vincula Supabase
    await eventMap.get('hmp:character:created')({
        session: { player, playerId: 88 },
        character: { id: 902, name: 'Astro Gowdie' },
    });

    assert.equal(consumedCodes.length, 1);
    assert.equal(consumedCodes[0].code, 'VICCS-AST-999');
    assert.equal(consumedCodes[0].opts.expectedDiscordId, '149567984597466064');
    assert.equal(upsertedProfile.characterId, 902);
    assert.equal(upsertedProfile.dormitory, 'wizard');
    assert.equal(upsertedProfile.preferredHouse, 'slytherin');
    assert.equal(upsertedProfile.wordCount, 4553);
    assert.equal(upsertedProfile.characterBackstory.length, fullLongStory.length);
    assert.equal(upsertedWand.handleId, 'regal-blue');
    assert.equal(linkedApps.length, 1);
    assert.deepEqual(linkedApps[0], { applicationId: 'app-approved', gameCharacterId: 902 });
    assert.equal(auditLogs.some((a) => a.action === 'character.synced_on_create'), true);
    assert.equal(emittedEvents.some((e) => e.ev === 'viccs:auth:linked'), true);
});

test('viccs-characters syncs hmp:houses:changed updates and clears bidirectionally to Supabase', async () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const syncCalls = [];
    let profileRow = {
        character_id: 7,
        supabase_application_id: 'app-7',
        full_name: 'Yester Alastair',
        preferred_house: 'gryffindor',
        house: 'slytherin',
        secondary_house: 'ravenclaw',
        hatstall: 0,
        robes_house: 'slytherin',
        robes_applied: 1,
    };

    const player = {
        id: 21,
        nickname: 'viccs',
        connected: true,
        inventory: { list: () => [] },
    };

    const prevPlayerManager = global.PlayerManager;
    global.PlayerManager = { getById: () => player, getAll: () => [player] };

    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: { sessions: { get: () => ({ player, playerId: 21 }) }, characters: { active: () => ({ id: 7, name: 'Yester Alastair' }) } },
            houses: { membership: { get: async () => (profileRow.house ? { house: profileRow.house } : null), sync: async () => true } },
            viccsCore: { audit: { record: async () => true }, auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null }, safeImport: () => null },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {
                getProfile: async () => ({ ...profileRow }),
                getWand: async () => ({ wood: 'Videira', core: 'Pena de Fênix', length: '13½ polegadas', flexibility: 'Firme', handle_id: 'imperial-brown-gold' }),
                upsertProfile: async (_id, data) => ({ ...profileRow, ...data }),
                upsertWand: async (_id, w) => w,
                updateRobesState: async (_id, s) => {
                    profileRow = { ...profileRow, robes_house: s.robesHouse, robes_applied: s.robesApplied ? 1 : 0 };
                    return profileRow;
                },
                updateSortingResult: async (_id, s) => {
                    profileRow = {
                        ...profileRow,
                        house: s.primaryHouse,
                        secondary_house: s.secondaryHouse,
                        hatstall: s.hatstall ? 1 : 0,
                    };
                    return profileRow;
                },
                markIntroCompleted: async () => {},
            },
            supabaseBridge: {
                isConfigured: () => true,
                fetchApplicationById: async () => ({
                    id: 'app-7',
                    preferred_house: 'gryffindor',
                    sorted_house: 'slytherin',
                    game_character_id: 7,
                }),
                syncSortingOutcome: async (payload) => {
                    syncCalls.push(payload);
                    return true;
                },
            },
            config: {
                ...defaultConfig,
                featureToggles: { ...defaultConfig.featureToggles, supabaseSync: true },
            },
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();

        // Admin altera casa para hufflepuff via /house
        await eventMap.get('hmp:houses:changed')({
            player,
            character: { id: 7, name: 'Yester Alastair' },
            membership: { characterId: 7, house: 'hufflepuff' },
            previousHouse: 'slytherin',
        });

        await new Promise((r) => setTimeout(r, 200));
        assert.equal(profileRow.house, 'hufflepuff');
        assert.equal(syncCalls.length, 1);
        assert.equal(syncCalls[0].sortedHouse, 'hufflepuff');
        assert.equal(syncCalls[0].gameCharacterId, 7);

        // /resorting limpa a casa -> reflete NULL no Supabase
        await eventMap.get('hmp:houses:changed')({
            player,
            character: { id: 7, name: 'Yester Alastair' },
            membership: null,
            previousHouse: 'hufflepuff',
        });

        await new Promise((r) => setTimeout(r, 200));
        assert.equal(profileRow.house, null);
        assert.equal(syncCalls.length, 2);
        assert.equal(syncCalls[1].sortedHouse, null);
    } finally {
        global.PlayerManager = prevPlayerManager;
    }
});

test('statusWebhookService builds themed Discord messages for pending, approved, and rejected statuses', () => {
    const {
        buildServerApplicationWebhookMessage,
        resolveServerWebhookTarget,
        createApplicationWebhookDispatcher,
    } = require('../server/statusWebhookService');

    const sampleApp = {
        id: 'app-webhook-1',
        registration_number: 12,
        discord_id: '181406123390271488',
        discord_username: 'viccs',
        first_name: 'Yester',
        last_name: 'Alastair',
        blood_status: 'half-blood',
        dormitory: 'wizard',
        preferred_house: 'gryffindor',
        sorted_house: 'slytherin',
        wand_wood: 'Videira',
        wand_core: 'Pena de Fênix',
        wand_length: '13½ polegadas',
        wand_flexibility: 'Firme',
        word_count: 3420,
        reviewed_by: 'Gabinete Ministerial',
        reviewer_notes: 'Excelente construção narrativa.',
    };

    const approvedMsg = buildServerApplicationWebhookMessage(sampleApp, { status: 'approved' });
    assert.equal(approvedMsg.username, 'Expresso de Hogwarts');
    assert.match(approvedMsg.title, /EMBARQUE AUTORIZADO.*#ACCIO-0012/);
    assert.match(approvedMsg.content, /<@181406123390271488>/);

    const rejectedMsg = buildServerApplicationWebhookMessage(sampleApp, {
        status: 'rejected',
        reviewer_notes: 'Faltou contextualizar a idade canônica.',
    });
    assert.equal(rejectedMsg.username, 'Ministério da Magia');
    assert.match(rejectedMsg.title, /INDEFERIDA.*#ACCIO-0012/);
    assert.ok(rejectedMsg.fields.some((f) => /Motivo/i.test(f.name)));

    const pendingReturnMsg = buildServerApplicationWebhookMessage(sampleApp, {
        status: 'pending',
        previousStatus: 'approved',
    });
    assert.equal(pendingReturnMsg.username, 'Ministério da Magia');
    assert.match(pendingReturnMsg.title, /RETORNADA PARA ANÁLISE.*#ACCIO-0012/);

    const resolvedTarget = resolveServerWebhookTarget(
        'approved',
        {
            webhooks: {
                enabled: true,
                destinations: { approved: 'application_approved' },
                urls: { approved: 'https://discord.com/api/webhooks/1/local' },
            },
        },
        { VICCS_WEBHOOK_APPROVED_URL: 'https://discord.com/api/webhooks/2/env' },
    );
    assert.equal(resolvedTarget.url, 'https://discord.com/api/webhooks/2/env');
    assert.equal(resolvedTarget.destination, 'application_approved');

    // Testa despacho via hmp-webhooks vs HTTP fallback
    const hmpSent = [];
    const dispatcherHmp = createApplicationWebhookDispatcher({
        viccsCore: {
            ecosystem: {
                getApi: (name) => (name === 'hmp-webhooks' ? {
                    status: () => ({
                        enabled: true,
                        state: 'ready',
                        destinations: [{ id: 'application_approved', enabled: true, configured: true }],
                    }),
                    send: (dest, msg) => {
                        hmpSent.push({ dest, msg });
                        return true;
                    },
                } : null),
            },
        },
        config: {
            webhooks: {
                enabled: true,
                destinations: { approved: 'application_approved' },
            },
        },
        logger: { warn: () => {} },
    });

    return Promise.resolve()
        .then(() => dispatcherHmp.dispatch(sampleApp, { status: 'approved' }))
        .then((res) => {
            assert.equal(res.ok, true);
            assert.equal(res.method, 'hmp-webhooks');
            assert.equal(hmpSent.length, 1);
            assert.equal(hmpSent[0].dest, 'application_approved');
        });
});

test('syncApplicationStatusesAndWebhooks claims unnotified status changes, syncs MariaDB, notifies online player, and prevents duplicates', async () => {
    const { createHandlers } = require('../server/handlers');
    const prevPlayerManager = global.PlayerManager;
    const player = { id: 22, nickname: 'Yester', connected: true };
    global.PlayerManager = { getAll: () => [player] };

    try {
        const notifications = [];
        const eventsEmitted = [];
        const auditRows = [];
        const dbUpdates = [];
        const hmpSent = [];
        let webhookNotifiedStatus = null;
        const appRow = {
            id: 'app-poll-1',
            registration_number: 15,
            discord_id: '181406123390271488',
            discord_username: 'viccs',
            first_name: 'Yester',
            last_name: 'Alastair',
            blood_status: 'half-blood',
            dormitory: 'wizard',
            preferred_house: 'gryffindor',
            wand_wood: 'Videira',
            wand_core: 'Pena de Fênix',
            wand_length: '13½ polegadas',
            wand_flexibility: 'Firme',
            word_count: 3500,
            status: 'approved',
            reviewed_by: 'Gabinete Ministerial',
            reviewer_notes: 'Bem-vindo a Hogwarts!',
            game_character_id: 7,
        };

        const profileRow = {
            character_id: 7,
            supabase_application_id: 'app-poll-1',
            application_status: 'pending',
            application_reviewed_by: null,
            application_reviewer_notes: null,
        };

        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: () => ({ account: { id: 1 }, player }) },
                characters: { active: () => ({ id: 7, name: 'Yester Alastair' }) },
            },
            houses: {},
            viccsCore: {
                auth: { getVerifiedSession: () => null },
                audit: { record: async (entry) => auditRows.push(entry) },
                ecosystem: {
                    getApi: (name) => (name === 'hmp-webhooks' ? {
                        status: () => ({
                            enabled: true,
                            state: 'ready',
                            destinations: [{ id: 'application_approved', enabled: true, configured: true }],
                        }),
                        send: (dest, msg) => {
                            hmpSent.push({ dest, msg });
                            return true;
                        },
                    } : null),
                },
            },
            viccsUi: {
                notify: (_p, payload) => notifications.push(payload),
            },
            database: {
                getProfile: async () => profileRow,
                findProfileByApplicationId: async () => profileRow,
                updateApplicationStatus: async (_charId, patch) => {
                    dbUpdates.push(patch);
                    profileRow.application_status = patch.status;
                    profileRow.application_reviewed_by = patch.reviewedBy;
                    profileRow.application_reviewer_notes = patch.reviewerNotes;
                    return profileRow;
                },
            },
            supabaseBridge: {
                isConfigured: () => true,
                listPendingWebhookApplications: async () => (
                    webhookNotifiedStatus === appRow.status ? [] : [appRow]
                ),
                claimWebhookDispatch: async () => {
                    if (webhookNotifiedStatus === appRow.status) return { claimed: false };
                    const prev = webhookNotifiedStatus;
                    webhookNotifiedStatus = appRow.status;
                    return { claimed: true, previous_status: prev || 'pending', application: appRow };
                },
                fetchApplicationsByIds: async () => [appRow],
            },
            config: {
                ...defaultConfig,
                featureToggles: { ...defaultConfig.featureToggles, supabaseSync: true },
            },
            events: {
                on: () => {},
                onClient: () => {},
                emit: (name, payload) => eventsEmitted.push({ name, payload }),
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        const firstRun = await handlers.syncApplicationStatusesAndWebhooks({ source: 'test' });
        assert.equal(firstRun.processed, 1);
        assert.equal(hmpSent.length, 1);
        assert.equal(hmpSent[0].dest, 'application_approved');
        assert.equal(profileRow.application_status, 'approved');
        assert.equal(dbUpdates.length, 1);
        assert.equal(notifications.length, 1);
        assert.match(notifications[0].title, /Aprovado/i);
        assert.equal(eventsEmitted.some((e) => e.name === 'viccs:characters:applicationStatusChanged'), true);
        assert.equal(auditRows.length, 1);

        // Segunda rodada nao deve reenviar webhook duplicado
        const secondRun = await handlers.syncApplicationStatusesAndWebhooks({ source: 'test' });
        assert.equal(secondRun.processed, 0);
        assert.equal(hmpSent.length, 1);
    } finally {
        global.PlayerManager = prevPlayerManager;
    }
});

test('buildServerSortingWebhookMessage and viccs:sorting:completed dispatch official Sorting Hat webhook with final decision details', async () => {
    const { createHandlers } = require('../server/handlers');
    const { buildServerSortingWebhookMessage } = require('../server/statusWebhookService');

    const msg = buildServerSortingWebhookMessage({
        profile: {
            character_id: 7,
            full_name: 'Yester Alastair',
            discord_id: '181406123390271488',
            blood_status: 'half-blood',
            dormitory: 'wizard',
            preferred_house: 'hufflepuff',
        },
        wand: {
            wood: 'Videira',
            core: 'Pena de Fênix',
            length: '13½ polegadas',
            flexibility: 'Firme',
        },
        sorting: {
            characterId: 7,
            primaryHouse: 'hufflepuff',
            secondaryHouse: 'slytherin',
            preferredHouse: 'hufflepuff',
            playerChoice: 'portal_preference',
            hatstall: false,
        },
    });

    assert.equal(msg.username, 'Chapéu Seletor');
    assert.match(msg.title, /LUFA-LUFA/);
    assert.match(msg.content, /<@181406123390271488>/);
    assert.ok(msg.fields.some((f) => /Deliberação/i.test(f.name) && /Preferência/i.test(f.value)));

    const prevPlayerManager = global.PlayerManager;
    const player = { id: 12, nickname: 'Yester', connected: true };
    global.PlayerManager = { getById: () => player, getAll: () => [player] };

    try {
        const eventMap = new Map();
        const hmpSent = [];
        const auditRows = [];
        const profileRow = {
            character_id: 7,
            supabase_application_id: 'app-sort-7',
            discord_id: '181406123390271488',
            full_name: 'Yester Alastair',
            blood_status: 'half-blood',
            dormitory: 'wizard',
            preferred_house: 'gryffindor',
            house: null,
        };

        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: () => ({ account: { id: 1 }, player }) },
                characters: { active: () => ({ id: 7, name: 'Yester Alastair' }) },
            },
            houses: {},
            viccsCore: {
                auth: { getVerifiedSession: () => null },
                audit: { record: async (entry) => auditRows.push(entry) },
                ecosystem: {
                    getApi: (name) => (name === 'hmp-webhooks' ? {
                        status: () => ({
                            enabled: true,
                            state: 'ready',
                            destinations: [{ id: 'sorting_hat', enabled: true, configured: true }],
                        }),
                        send: (dest, payload) => {
                            hmpSent.push({ dest, payload });
                            return true;
                        },
                    } : null),
                },
            },
            viccsUi: { notify: () => {} },
            database: {
                updateSortingResult: async (_charId, patch) => ({
                    ...profileRow,
                    house: patch.primaryHouse,
                    secondary_house: patch.secondaryHouse,
                    hatstall: patch.hatstall ? 1 : 0,
                }),
                getWand: async () => ({
                    wood: 'Videira',
                    core: 'Pena de Fênix',
                    length: '13½ polegadas',
                    flexibility: 'Firme',
                }),
            },
            supabaseBridge: {
                isConfigured: () => true,
                syncSortingOutcome: async () => true,
            },
            config: {
                ...defaultConfig,
                featureToggles: { ...defaultConfig.featureToggles, supabaseSync: true },
                houseRobes: { autoApplyOnSorting: false },
            },
            events: {
                on: (name, fn) => eventMap.set(name, fn),
                onClient: () => {},
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();
        await eventMap.get('viccs:sorting:completed')({
            characterId: 7,
            playerId: 12,
            primaryHouse: 'slytherin',
            secondaryHouse: 'gryffindor',
            preferredHouse: 'gryffindor',
            playerChoice: 'sorting_result',
            hatstall: false,
        });

        assert.equal(hmpSent.length, 1);
        assert.equal(hmpSent[0].dest, 'sorting_hat');
        assert.match(hmpSent[0].payload.title, /SONSERINA/);
        assert.equal(auditRows.some((r) => r.action === 'sorting.webhook.completed'), true);
    } finally {
        global.PlayerManager = prevPlayerManager;
    }
});

test('hmp-characters/dist/creator.js handles Dual-Wing CAS IPC, centered camera framing, lighting and ACCIO code sync', () => {
    const fs = require('node:fs');
    const vm = require('node:vm');
    const path = require('node:path');

    const sentEvents = [];
    const windowListeners = new Map();
    const elements = new Map();

    function makeEl(id = '') {
        const classes = new Set();
        const attrs = {};
        const listeners = new Map();
        const el = {
            id,
            tagName: id.includes('inp') || id.includes('textarea') ? 'INPUT' : 'DIV',
            textContent: '',
            innerHTML: '',
            value: '',
            disabled: false,
            readOnly: false,
            checked: true,
            dataset: {},
            children: [],
            style: { setProperty: () => {} },
            classList: {
                add: (...c) => c.forEach((x) => classes.add(x)),
                remove: (...c) => c.forEach((x) => classes.delete(x)),
                toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
                contains: (c) => classes.has(c),
            },
            setAttribute: (k, v) => { attrs[k] = String(v); },
            getAttribute: (k) => attrs[k] ?? null,
            appendChild: (c) => { el.children.push(c); return c; },
            append: (...c) => { el.children.push(...c); },
            prepend: (...c) => { el.children.unshift(...c); },
            replaceChildren: (...c) => { el.children.splice(0, el.children.length, ...c); },
            addEventListener: (ev, fn) => listeners.set(ev, fn),
            click: () => listeners.get('click')?.({ stopPropagation: () => {} }),
            querySelectorAll: () => [],
            focus: () => {},
        };
        if (id) elements.set(id, el);
        return el;
    }

    const sandbox = {
        console,
        Math,
        JSON,
        Date,
        setTimeout,
        clearTimeout,
        document: {
            getElementById: (id) => elements.get(id) || makeEl(id),
            createElement: (tag) => makeEl(tag),
            querySelectorAll: () => [],
            body: makeEl('body'),
        },
        navigator: {},
    };
    sandbox.window = {
        innerWidth: 1920,
        __VICCS_VM_TEST__: true,
        ViccsOrnaments: { injectFrameCorners: () => {}, applyHouseTheme: () => {} },
        callEvent: (ev, raw) => sentEvents.push({ ev, payload: JSON.parse(raw || '{}') }),
        addEventListener: (ev, fn) => windowListeners.set(ev, fn),
    };
    sandbox.self = sandbox.window;

    const code = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/creator.js'), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: 'hmp-characters/dist/creator.js' });

    assert.equal(sentEvents.some((e) => e.ev === 'creator:ready'), true);

    windowListeners.get('hmp-creator:open')?.({
        detail: {
            canReset: true,
            schema: {
                version: 1,
                gender: 1,
                categories: {
                    preset: { options: ['p1', 'p2'] },
                    hairStyle: { options: ['h1', 'h2', 'h3'] },
                },
            },
            state: {
                gender: 1,
                selections: { preset: 'p1', hairStyle: 'h2' },
                voice: { tone: 0, pitch: 0 },
                name: { first: '', last: '' },
            },
            capabilities: { pronoun: true, hairColourHex: true },
        },
    });

    const camCall = sentEvents.find((e) => e.ev === 'creator:camera');
    assert.ok(camCall);
    assert.equal(camCall.payload.shift, 0);
    assert.equal(sentEvents.some((e) => e.ev === 'creator:lighting'), true);

    // Avança Etapa 1 -> Etapa 2 -> Etapa 3 (História)
    elements.get('btn-next-step').click();
    elements.get('btn-next-step').click();

    windowListeners.get('hmp-creator:policy')?.({ detail: { requireCode: true, synced: false } });
    assert.equal(elements.get('btn-next-step').disabled, true);

    windowListeners.get('hmp-creator:code-result')?.({
        detail: {
            ok: true,
            code: 'ACCIO-A1B2C3D4',
            prefill: { first: 'Minerva', last: 'McGonagall', dormitory: 'witch', wordCount: 920 },
        },
    });
    assert.equal(elements.get('btn-next-step').disabled, false);

    elements.get('btn-next-step').click();
    const confirmed = sentEvents.find((e) => e.ev === 'creator:confirm');
    assert.deepEqual(confirmed?.payload, { first: 'Minerva', last: 'McGonagall', dorm: 'witch' });
});

test('viccs-characters auto-claims approved application when player joins via verified Launcher ticket', async () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const clientEmits = [];
    const consumedCodes = [];
    const linkedApps = [];
    let upsertedProfile = null;

    const player = {
        id: 99,
        nickname: 'LunaL',
        connected: true,
        emit: (ev, raw) => clientEmits.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
    };

    const approvedApp = {
        id: 'app-ticket-01',
        status: 'approved',
        discord_id: '777888999',
        first_name: 'Luna',
        last_name: 'Lovegood',
        birth_date: '1989-02-13',
        birth_place: 'Ottery St. Catchpole',
        blood_status: 'pure-blood',
        dormitory: 'witch',
        preferred_house: 'ravenclaw',
        wand_wood: 'Salgueiro',
        wand_core: 'Pelo de Unicórnio',
        wand_length: '11 polegadas',
        wand_flexibility: 'Flexível',
        wand_handle: 'celestial-blue',
        character_backstory: 'Crônica verificada via Launcher.',
        word_count: 3200,
        game_character_id: null,
    };

    const handlers = createHandlers({
        hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
        core: { sessions: { get: () => ({ player, playerId: 99 }) }, characters: { active: () => null } },
        houses: null,
        viccsCore: {
            audit: { record: async () => {} },
            auth: {
                isTicketBridgeConfigured: () => true,
                getVerifiedSession: () => ({ discordId: '777888999', applicationId: 'app-ticket-01' }),
                consumeLinkCode: async (...args) => consumedCodes.push(args),
            },
            safeImport: () => null,
        },
        viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
        database: {
            getProfile: async () => null,
            getWand: async () => null,
            isApplicationClaimedElsewhere: async () => false,
            upsertProfile: async (charId, data) => {
                upsertedProfile = { characterId: charId, ...data };
                return upsertedProfile;
            },
            upsertWand: async (_charId, data) => data,
            updateRobesState: async () => ({}),
            updateSortingResult: async () => ({}),
            markIntroCompleted: async () => {},
        },
        supabaseBridge: {
            isConfigured: () => true,
            fetchApplicationById: async (id) => (id === 'app-ticket-01' ? approvedApp : null),
            linkGameCharacter: async (payload) => {
                linkedApps.push(payload);
                return true;
            },
        },
        config: defaultConfig,
        events: {
            on: (ev, fn) => eventMap.set(ev, fn),
            onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
            emit: () => {},
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    handlers.registerEvents();
    await eventMap.get('hmp:session:ready')({ player, playerId: 99 });

    const policyEmit = clientEmits.find((e) => e.ev === 'viccs:characters:creator:policy');
    assert.equal(policyEmit?.payload?.synced, true);
    assert.equal(handlers.prepareCreationForPlayer(player).ok, true);

    await eventMap.get('hmp:character:created')({
        session: { player, playerId: 99 },
        character: { id: 903, name: 'Luna Lovegood' },
    });

    assert.equal(consumedCodes.length, 0);
    assert.equal(upsertedProfile?.supabaseApplicationId, 'app-ticket-01');
    assert.deepEqual(linkedApps, [{ applicationId: 'app-ticket-01', gameCharacterId: 903 }]);
});

test('planCreatorBackdropMove moves away from dark spawn rooms and isolates virtual world', () => {
    const plan = planCreatorBackdropMove({
        currentPosition: { x: 1000, y: 2000, z: 500 },
        currentLocation: { areaId: 'Overland', yaw: 45 },
        currentVirtualWorld: 0,
        playerId: 7,
        backdropConfig: defaultConfig.creatorBackdrop,
    });

    assert.equal(plan.shouldTeleport, true);
    assert.equal(plan.creatorVirtualWorld, 10007);
    assert.equal(plan.destination.x, defaultConfig.creatorBackdrop.x);
    assert.equal(plan.saved.yaw, 45);

    const alreadyOutside = planCreatorBackdropMove({
        currentPosition: {
            x: defaultConfig.creatorBackdrop.x + 20,
            y: defaultConfig.creatorBackdrop.y - 15,
            z: defaultConfig.creatorBackdrop.z,
        },
        currentLocation: { areaId: 'Overland' },
        playerId: 7,
        backdropConfig: defaultConfig.creatorBackdrop,
    });
    assert.equal(alreadyOutside.shouldTeleport, false);
});

test('creator:opened moves player to creatorBackdrop and cancel restores prior world/coords when active', () => {
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const teleports = [];
    const vwChanges = [];

    const player = {
        id: 14,
        position: { x: 355000, y: -451200, z: -80700 },
        virtualWorld: 0,
        location: () => ({ areaId: 'Overland', yaw: 12 }),
        teleport: (x, y, z, opts) => {
            teleports.push({ x, y, z, opts });
            return 1;
        },
        setVirtualWorld: (vw) => vwChanges.push(vw),
        emit: () => {},
    };

    const handlers = createHandlers({
        hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
        core: { sessions: { get: () => null }, characters: { active: () => ({ id: 55, name: 'Test' }) } },
        houses: null,
        viccsCore: { audit: null, auth: { isTicketBridgeConfigured: () => false }, safeImport: () => null },
        viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
        database: {},
        supabaseBridge: { isConfigured: () => false },
        config: defaultConfig,
        events: {
            on: (ev, fn) => eventMap.set(ev, fn),
            onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
            emit: () => {},
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    handlers.registerEvents();
    eventMap.get('client:viccs:characters:creator:opened')(player);

    assert.equal(vwChanges[0], 10014);
    assert.equal(teleports.length, 1);
    assert.equal(teleports[0].x, defaultConfig.creatorBackdrop.x);

    eventMap.get('client:hmp-characters:cancelled')(player);
    assert.equal(vwChanges[1], 0);
    assert.equal(teleports.length, 2);
    assert.equal(teleports[1].x, 355000);
});

test('creator.js Dual-Wing CAS math, calibrated framing heights and validation behave accurately', () => {
    const creatorApi = require('../../hmp-characters/dist/creator.js');

    assert.equal(creatorApi.STAGES.length, 3);
    assert.ok(creatorApi.CAMERA_PRESETS.head.height <= 64);
    assert.ok(creatorApi.CAMERA_PRESETS.bust.height <= 60);
    assert.ok(creatorApi.CAMERA_PRESETS.body.height <= 50);

    const midZoom = creatorApi.distToZoomPct(creatorApi.zoomPctToDist(65));
    assert.ok(Math.abs(midZoom - 65) <= 1);

    assert.equal(creatorApi.normalizeAngle(270), -90);
    assert.equal(creatorApi.normalizeAngle(-190), 170);

    const blocked = creatorApi.computeValidation({
        firstName: 'Albus',
        lastName: 'Vance',
        dorm: 'wizard',
        needsPronoun: true,
        requireCode: true,
        hasSync: false,
    });
    assert.equal(blocked.ready, false);
    assert.match(blocked.reason, /ACCIO/i);

    const ok = creatorApi.computeValidation({
        firstName: 'Albus',
        lastName: 'Vance',
        dorm: 'wizard',
        needsPronoun: true,
        requireCode: true,
        hasSync: true,
    });
    assert.equal(ok.ready, true);
});

test('openSheetForPlayer tolerates supabase errors gracefully and emits valid view-model', async () => {
    const { createHandlers } = require('../server/handlers');
    const emitted = [];
    const notifications = [];
    const handlers = createHandlers({
        hmp: {
            command: { createRouter: () => ({ register: () => {}, handle: () => {} }) },
            rateLimit: { create: () => ({ allow: () => true }) },
        },
        core: {
            sessions: { get: () => ({ id: 'sess-1', player: { id: 77 }, principal: { subject: '123' } }) },
            characters: { active: () => ({ id: 9, name: 'Aju Liacosta' }) },
        },
        houses: {
            membership: { get: async () => ({ house: 'hufflepuff' }) },
        },
        viccsCore: {
            auth: { getVerifiedSession: () => ({ discordId: '123', applicationId: 'app-1' }) },
            ecosystem: { getApi: () => null },
            era: { isAvailable: () => true },
        },
        viccsUi: {
            notify: (p, msg) => notifications.push({ p, msg }),
            audioCue: () => true,
        },
        database: {
            getProfile: async () => null,
            getWand: async () => null,
            upsertProfile: async (_id, data) => ({ character_id: 9, ...data }),
            upsertWand: async (_id, data) => ({ character_id: 9, ...data }),
        },
        supabaseBridge: {
            isConfigured: () => true,
            fetchApplicationById: async () => { throw new Error('network timeout'); },
        },
        config: defaultConfig,
        events: { on: () => {}, onClient: () => {}, emit: () => {} },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    const player = { id: 77, emit: (ev, payload) => emitted.push({ ev, payload: JSON.parse(payload) }) };
    const opened = await handlers.openSheetForPlayer(player, 'sheet');

    assert.equal(opened, true);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].ev, 'viccs:characters:sheet:open');
    assert.equal(emitted[0].payload.house, 'hufflepuff');
    assert.equal(notifications.length, 0);
});

test('hmp-characters dist/index.html bounds card shot height so selection never overflows 720p', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const html = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/index.html'), 'utf8');
    assert.match(html, /\.shot\s*\{[^}]*height:\s*clamp\(165px,\s*34vh,\s*276px\)/s);
    assert.match(html, /\.outer-frame\s*\{[^}]*height:\s*100%/s);
});

test('viccs-characters sheet styles keep frame fixed while tab-panel scrolls native wand styles cleanly', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '../ui/styles.css'), 'utf8');
    assert.match(css, /\.sheet-shell\s*\{[^}]*overflow:\s*hidden/s);
    assert.match(css, /\.tab-panel\s*\{[^}]*overflow-y:\s*auto/s);
});

test('buildCreatorPrefillFromApplication returns null for deleted applications', () => {
    assert.equal(
        buildCreatorPrefillFromApplication({
            id: 'app-del',
            first_name: 'Tom',
            last_name: 'Riddle',
            status: 'deleted',
            deleted_at: '2026-12-01T12:00:00Z',
        }, defaultConfig.wandHandles),
        null,
    );
});

test('handleCharacterDeleted cleans local profile, emits viccs:characters:deleted, and syncs deletion to Supabase', async () => {
    const { createHandlers } = require('../server/handlers');
    const emittedEvents = [];
    const auditLogs = [];
    const deletedProfiles = [];
    const supabaseDeletedCalls = [];

    const handlers = createHandlers({
        hmp: {
            command: { createRouter: () => ({ register: () => {}, handle: () => {} }) },
            rateLimit: { create: () => ({ allow: () => true }) },
        },
        core: {
            sessions: { get: () => null },
            characters: { active: () => null },
        },
        houses: { membership: { get: async () => null } },
        viccsCore: {
            auth: { getVerifiedSession: () => null },
            audit: { record: async (entry) => auditLogs.push(entry) },
        },
        viccsUi: { notify: () => {} },
        database: {
            markProfileDeleted: async (charId, meta) => {
                deletedProfiles.push({ charId, meta });
                return {
                    previousProfile: {
                        character_id: charId,
                        supabase_application_id: 'app-uuid-77',
                        discord_id: '181406123390271488',
                        full_name: 'Yester Alastair',
                        house: 'slytherin',
                    },
                    deletedApplicationId: 'app-uuid-77',
                };
            },
        },
        supabaseBridge: {
            isConfigured: () => true,
            markApplicationDeleted: async (payload) => {
                supabaseDeletedCalls.push(payload);
                return true;
            },
        },
        config: defaultConfig,
        events: {
            on: () => {},
            onClient: () => {},
            emit: (name, payload) => emittedEvents.push({ name, payload }),
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    const ok = await handlers.handleCharacterDeleted({
        session: { account: { displayName: 'Yester' }, player: { id: 1, nickname: 'Yester' } },
        character: { id: 7, name: 'Yester Alastair' },
    });

    assert.equal(ok, true);
    assert.equal(deletedProfiles.length, 1);
    assert.equal(deletedProfiles[0].charId, 7);
    assert.equal(supabaseDeletedCalls.length, 1);
    assert.deepEqual(supabaseDeletedCalls[0], {
        applicationId: 'app-uuid-77',
        gameCharacterId: 7,
        deletedBy: 'Yester',
        reason: 'Personagem deletado no jogo',
    });
    assert.equal(emittedEvents.length, 1);
    assert.equal(emittedEvents[0].name, 'viccs:characters:deleted');
    assert.equal(emittedEvents[0].payload.characterId, 7);
    assert.equal(emittedEvents[0].payload.source, 'ingame');
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].action, 'character.deleted_synced');
});

test('syncApplicationStatusesAndWebhooks deletes offline local character when Supabase marks it deleted', async () => {
    const { createHandlers } = require('../server/handlers');
    const emittedEvents = [];
    const hmpDeletedIds = [];
    const profileDeletedIds = [];
    const supabaseMarkCalls = [];

    const handlers = createHandlers({
        hmp: {
            command: { createRouter: () => ({ register: () => {}, handle: () => {} }) },
            rateLimit: { create: () => ({ allow: () => true }) },
        },
        core: {
            sessions: { get: () => null },
            characters: { active: () => null },
        },
        houses: { membership: { get: async () => null } },
        viccsCore: {
            auth: { getVerifiedSession: () => null },
            audit: { record: async () => {} },
        },
        viccsUi: { notify: () => {} },
        database: {
            listUnreconciledDeletedCharacters: async () => [],
            listActiveLinkedProfiles: async () => [{ character_id: 8, supabase_application_id: 'app-88' }],
            getProfile: async (id) => (id === 8 ? { character_id: 8, supabase_application_id: 'app-88', discord_id: 'disc-8' } : null),
            markHmpCharacterDeleted: async (id) => {
                hmpDeletedIds.push(id);
                return true;
            },
            markProfileDeleted: async (id) => {
                profileDeletedIds.push(id);
                return { previousProfile: { character_id: id }, deletedApplicationId: 'app-88' };
            },
        },
        supabaseBridge: {
            isConfigured: () => true,
            listPendingWebhookApplications: async () => [],
            fetchApplicationsByIds: async () => [{
                id: 'app-88',
                status: 'deleted',
                deleted_at: '2026-12-01T15:00:00Z',
                deleted_by: 'PauloViccs',
                deleted_reason: 'Deletado via Portal Web',
                last_game_character_id: 8,
                game_character_id: null,
            }],
            markApplicationDeleted: async (payload) => {
                supabaseMarkCalls.push(payload);
                return true;
            },
        },
        config: defaultConfig,
        events: {
            on: () => {},
            onClient: () => {},
            emit: (name, payload) => emittedEvents.push({ name, payload }),
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    const res = await handlers.syncApplicationStatusesAndWebhooks({ source: 'test' });

    assert.equal(res.processed, 1);
    assert.deepEqual(hmpDeletedIds, [8]);
    assert.deepEqual(profileDeletedIds, [8]);
    assert.equal(supabaseMarkCalls.length, 0);
    assert.equal(emittedEvents.some((e) => e.name === 'viccs:characters:deleted' && e.payload.characterId === 8 && e.payload.source === 'remote'), true);
});


