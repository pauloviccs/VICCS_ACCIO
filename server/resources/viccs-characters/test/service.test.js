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
    resolveHeightPreset,
    listHeightPresets,
    isEphemeralCreatorWorld,
    resolveRestoreVirtualWorld,
    shouldConvergeToSharedLondonWorld,
    buildCharacterSheetViewModel,
    buildCreatorPrefillFromApplication,
    planCreatorBackdropMove,
    planHouseRobePatch,
    normalizeIngameWandModel,
    GEAR_SLOTS,
    buildGearSnapshotFromState,
    planGearRestorePatch,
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
        { op: 'give', itemId: 'Neck_001_Basic', identified: true, equipped: true },
    ]);

    const customWorn = planHouseRobePatch({
        house: 'ravenclaw',
        nativeRows: [
            { itemId: 'Outfit_020_Fancy', holder: 'Outfit', equipped: true, count: 1 },
            { itemId: 'Back_001_Basic', holder: 'Back', equipped: false, count: 1 },
            { itemId: 'Neck_001_Basic', holder: 'Neck', equipped: true, count: 1 },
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
            { itemId: 'Neck_001_Basic', holder: 'Neck', equipped: true, count: 1 },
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
        { op: 'give', itemId: 'Outfit_003_Basic', identified: true, equipped: true },
    ]);

    const unaffiliatedCustom = planHouseRobePatch({
        house: 'unaffiliated',
        outfitItemId: 'Outfit_009_Basic',
        backItemId: 'Back_004_Basic',
        nativeRows: [],
        force: false,
    });
    assert.deepEqual(unaffiliatedCustom.operations, [
        { op: 'give', itemId: 'Outfit_009_Basic', identified: true, equipped: true },
        { op: 'give', itemId: 'Back_004_Basic', identified: true, equipped: true },
    ]);

    const unaffiliatedNullAllow = planHouseRobePatch({
        house: null,
        allowUnaffiliated: true,
        nativeRows: [],
    });
    assert.equal(unaffiliatedNullAllow.ok, true);
    assert.equal(unaffiliatedNullAllow.house, 'unaffiliated');
});

test('Character Creator exposes 4th Vestes stage, previews gear live without presets, enforces wardrobe config blocklist + zero stats, and persists viccs:starterWardrobe', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const {
        loadWardrobeConfig,
        filterWardrobeCatalog,
        sanitizeCreatorWardrobeSelection,
    } = require('../server/wardrobeService');
    const creatorHtml = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/creator.html'), 'utf8');
    const creatorJs = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/creator.js'), 'utf8');
    const charClient = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/client.js'), 'utf8');
    const charServer = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/server.js'), 'utf8');
    const charHandlers = fs.readFileSync(path.join(__dirname, '../server/handlers.js'), 'utf8');

    assert.match(creatorHtml, /repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(creatorHtml, /ETAPA 1 DE 4/);
    assert.match(creatorJs, /id:\s*'wardrobe',\s*numeral:\s*'3',\s*label:\s*'Vestes'/);
    assert.match(creatorJs, /buildWardrobeStage/);
    assert.doesNotMatch(creatorJs, /Sortear Vestes/i);
    assert.doesNotMatch(creatorJs, /Outfit_001_Basic/);
    assert.doesNotMatch(creatorJs, /Back_001_Basic/);
    assert.match(charClient, /Web\.on\(creatorView,\s*"creator:wardrobe"/);
    assert.match(charClient, /Events\.on\("viccs:creator:wardrobeConfig"/);
    assert.match(charClient, /var applyCreatorWardrobe =|function applyCreatorWardrobe\(/);
    assert.match(creatorJs, /buildWardrobeCard/);
    assert.match(creatorJs, /className = `tile-btn/);
    assert.match(creatorJs, /tile-grid/);
    assert.doesNotMatch(creatorJs, /Alfaiataria Civil/);
    assert.match(charClient, /Events\.emitServer\("viccs:characters:creator:previewWardrobe"/);
    assert.doesNotMatch(charClient, /Creator\.importLook\(\{\s*\.\.\.baseLook,\s*faceGear/s);
    assert.match(charServer, /viccs:starterWardrobe/);
    assert.match(charHandlers, /shouldForceHouseUniform/);
    assert.doesNotMatch(charHandlers, /&&\s*termsAccepted\s*\n\s*&&\s*String\(currentArea\)/);

    const wardrobeCfg = loadWardrobeConfig({ cwd: path.resolve(__dirname, '../../..') });
    // Inject house uniform, professor clothing & stat-boosted gear to prove blocklist + zero-stat enforcement
    const testCfg = {
        ...wardrobeCfg,
        slots: [
            {
                slot: 'outfit',
                label: 'Roupa',
                clearable: false,
                options: [
                    ...wardrobeCfg.slots[0].options,
                    { id: 'Outfit_001_Basic', label: 'Uniforme Casa', tags: ['house', 'uniform'], stats: { offense: 0, defense: 0 } },
                    { id: 'Outfit_Professor_01', label: 'Traje Professor', tags: ['civil'], stats: { offense: 0, defense: 0 } },
                    { id: 'Outfit_Strong_Basic', label: 'Traje Forte', tags: ['civil'], stats: { offense: 10, defense: 5 } },
                ],
            },
            ...wardrobeCfg.slots.slice(1),
        ],
    };
    const filtered = filterWardrobeCatalog(testCfg);
    const outfitIds = filtered.categories.find((c) => c.slot === 'outfit').options.map((o) => o.id);
    assert.equal(outfitIds.length, 30);
    assert.equal(filtered.categories.find((c) => c.slot === 'back').options.length, 26);
    assert.equal(filtered.categories.find((c) => c.slot === 'neck').options.length, 14);
    assert.equal(filtered.categories.find((c) => c.slot === 'head').options.length, 26);
    assert.equal(filtered.categories.find((c) => c.slot === 'hand').options.length, 10);
    assert.equal(filtered.categories.find((c) => c.slot === 'face').options.length, 15);
    assert.equal(outfitIds.includes('Outfit_001_Basic'), false);
    assert.equal(outfitIds.includes('Outfit_Professor_01'), false);
    assert.equal(outfitIds.includes('Outfit_Strong_Basic'), false);
    assert.equal(filtered.initialStats.enforceZeroBonusStats, true);
    assert.equal(filtered.initialStats.maxGearOffense, 0);
    assert.equal(filtered.initialStats.maxGearDefense, 0);

    const sanitized = sanitizeCreatorWardrobeSelection({ outfit: 'Outfit_001_Basic', back: 'Back_001_Basic', head: 'Head_010_Basic' }, filtered);
    assert.equal(sanitized.outfit, 'Outfit_003_Basic');
    assert.equal(sanitized.back, '');
    assert.equal(sanitized.head, 'Head_010_Basic');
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
        assert.equal(patchCalls[0][0].itemId, 'Outfit_003_Basic');
        assert.equal(equipCalls.length, 0);
        assert.equal(currentProfile.robes_house, 'unaffiliated');
        assert.equal(currentProfile.robes_applied, 1);
        assert.equal(emittedEvents.some((e) => e.ev === 'viccs:characters:onboardingReady'), true);

        // Sorting completed -> transitions from unaffiliated clothes to Ravenclaw House uniform
        await eventMap.get('viccs:sorting:completed')({ playerId: 77, characterId: 501, primaryHouse: 'ravenclaw', hatstall: false });
        assert.equal(currentProfile.house, 'ravenclaw');
        assert.equal(currentProfile.robes_house, 'ravenclaw');
        assert.equal(equipCalls.some((c) => c.itemId === 'Outfit_001_Basic'), true);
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

    // Avança Etapa 1 -> Etapa 2 -> Etapa 3 (Vestes) -> Etapa 4 (História)
    elements.get('btn-next-step').click();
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
    assert.deepEqual(confirmed?.payload, {
        first: 'Minerva',
        last: 'McGonagall',
        dorm: 'witch',
        wardrobe: {
            outfit: 'Outfit_003_Basic',
            back: '',
            neck: '',
            head: '',
            hand: '',
            face: '',
            hoodUp: false,
        },
        customColors: {
            hairColour: '',
            browColour: '',
            eyeColour: '',
            facialHairColor: '',
        },
    });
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

test('planCreatorBackdropMove travels cross-map to London and isolates virtual world', () => {
    const londonBackdrop = {
        ...defaultConfig.creatorBackdrop,
        map: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
        areaId: 'Sil_LondonDungeon_DungeonMap',
        x: 305.65,
        y: -1162.27,
        z: 308.65,
        yaw: 109.96,
    };
    const crossMapPlan = planCreatorBackdropMove({
        currentPosition: { x: 1000, y: 2000, z: 500 },
        currentLocation: { areaId: 'Overland', yaw: 45 },
        currentVirtualWorld: 0,
        playerId: 7,
        backdropConfig: londonBackdrop,
    });

    assert.equal(crossMapPlan.shouldTravelToMap, true);
    assert.equal(crossMapPlan.shouldTeleport, false);
    assert.equal(crossMapPlan.creatorVirtualWorld, 10007);
    assert.equal(crossMapPlan.destination.areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(crossMapPlan.destination.x, londonBackdrop.x);
    assert.equal(crossMapPlan.saved.yaw, 45);

    const sameAreaFar = planCreatorBackdropMove({
        currentPosition: { x: 1000, y: 2000, z: 500 },
        currentLocation: { areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 15 },
        currentVirtualWorld: 0,
        playerId: 7,
        backdropConfig: londonBackdrop,
    });
    assert.equal(sameAreaFar.shouldTravelToMap, false);
    assert.equal(sameAreaFar.shouldTeleport, true);

    const alreadyAtBackdrop = planCreatorBackdropMove({
        currentPosition: {
            x: londonBackdrop.x + 20,
            y: londonBackdrop.y - 15,
            z: londonBackdrop.z,
        },
        currentLocation: { areaId: 'Sil_LondonDungeon_DungeonMap' },
        playerId: 7,
        backdropConfig: londonBackdrop,
    });
    assert.equal(alreadyAtBackdrop.shouldTravelToMap, false);
    assert.equal(alreadyAtBackdrop.shouldTeleport, false);
});

test('creator:opened travels to London, hides other players, swaps native gear without overlap and restores on cancel', async () => {
    const londonBackdrop = {
        ...defaultConfig.creatorBackdrop,
        map: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
        areaId: 'Sil_LondonDungeon_DungeonMap',
        x: 305.65,
        y: -1162.27,
        z: 308.65,
        yaw: 109.96,
    };
    const londonConfig = { ...defaultConfig, creatorBackdrop: londonBackdrop };
    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const travels = [];
    const vwChanges = [];
    const cosmetics = [];
    const replacedInventories = [];
    const gearApplies = [];
    const visibilitySelf = [];
    const visibilityFor = [];
    const initialSavedRows = [{ itemId: 'Outfit_010_Basic', holder: 'ActorBackpack', count: 1, equipped: true }];

    const player = {
        id: 14,
        connected: true,
        position: { x: 355000, y: -451200, z: -80700 },
        virtualWorld: 0,
        location: () => ({ areaId: 'Overland', yaw: 12 }),
        travelToMap: (map, opts) => {
            travels.push({ map, opts });
            return 1;
        },
        setVirtualWorld: (vw) => vwChanges.push(vw),
        setCosmetic: (slot, val) => cosmetics.push({ slot, val }),
        setVisible: (v) => visibilitySelf.push(v),
        inventory: {
            list: () => initialSavedRows,
            replace: (rows, cb) => {
                replacedInventories.push(rows);
                cb(null, { revision: replacedInventories.length });
            },
            waitForRevision: async () => true,
        },
        gear: {
            apply: (slotMap, cb) => {
                gearApplies.push(slotMap);
                cb(null, { ok: true });
            },
        },
        emit: () => {},
    };

    const otherPlayer = {
        id: 22,
        connected: true,
        setVisibleFor: (viewer, vis) => visibilityFor.push({ viewerId: viewer.id, vis }),
    };
    const prevPM = global.PlayerManager;
    global.PlayerManager = { getAll: () => [player, otherPlayer] };

    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: { sessions: { get: () => null }, characters: { active: () => ({ id: 55, name: 'Test' }) } },
            houses: null,
            viccsCore: { audit: null, auth: { isTicketBridgeConfigured: () => false }, safeImport: () => null },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {},
            supabaseBridge: { isConfigured: () => false },
            config: londonConfig,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();
        eventMap.get('client:viccs:characters:creator:opened')(player);
        await new Promise((r) => setTimeout(r, 25));

        assert.equal(vwChanges[0], 10014);
        assert.equal(travels.length, 1);
        assert.equal(travels[0].map, londonBackdrop.map);
        assert.equal(travels[0].opts.position.x, londonBackdrop.x);
        assert.equal(visibilitySelf[0], false);
        assert.deepEqual(visibilityFor[0], { viewerId: 14, vis: false });
        assert.equal(cosmetics.some((c) => c.slot === 'creator_outfit' && c.val === null), true);
        assert.equal(cosmetics.some((c) => c.val !== null), false);
        assert.equal(replacedInventories[0].some((r) => r.itemId === 'Outfit_003_Basic' && r.equipped === true && Boolean(r.variation) && r.unique === true), true);
        assert.deepEqual(gearApplies[0], {
            Outfit: 'Outfit_003_Basic',
            Back: null,
            Neck: null,
            Head: null,
            Hand: null,
            Face: null,
        });

        eventMap.get('client:viccs:characters:creator:previewWardrobe')(player, JSON.stringify({
            outfit: 'Outfit_009_Basic',
            back: 'Back_004_Basic',
            face: 'Face_007_Basic',
        }));
        await new Promise((r) => setTimeout(r, 25));
        assert.deepEqual(gearApplies[1], {
            Outfit: 'Outfit_009_Basic',
            Back: 'Back_004_Basic',
            Neck: null,
            Head: null,
            Hand: null,
            Face: 'Face_007_Basic',
        });

        eventMap.get('client:hmp-characters:cancelled')(player);
        await new Promise((r) => setTimeout(r, 25));
        assert.equal(vwChanges[1], 0);
        assert.equal(visibilitySelf[1], true);
        assert.deepEqual(visibilityFor[1], { viewerId: 14, vis: null });
        assert.equal(travels.length, 2);
        assert.equal(travels[1].opts.position.x, 355000);
        assert.deepEqual(replacedInventories[replacedInventories.length - 1], initialSavedRows);
    } finally {
        global.PlayerManager = prevPM;
    }
});

test('viccs-characters creator wardrobe preview patches native inventory atomically and skips empty unequip slots', async () => {
    const { createHandlers } = require('../server/handlers');
    const cfg = { ...defaultConfig, creatorBackdrop: { ...defaultConfig.creatorBackdrop, enabled: true } };

    const eventMap = new Map();
    const patchCalls = [];
    const gearApplies = [];
    const liveRows = [];
    const equippedSlots = { Outfit: { itemId: 'Outfit_003_Basic', variation: 'var-init' } };

    const player = {
        id: 29,
        connected: true,
        position: { x: 355000, y: -451200, z: -80700 },
        virtualWorld: 0,
        location: () => ({ areaId: 'Overland', yaw: 0 }),
        travelToMap: () => 1,
        setVirtualWorld: () => {},
        setCosmetic: () => {},
        setGearStatMultiplier: () => {},
        setVisible: () => {},
        inventory: {
            list: () => liveRows.map((r) => ({ ...r })),
            patch: (ops, _opts, cb) => {
                patchCalls.push(ops);
                for (const op of ops) {
                    if (op.op === 'remove') {
                        const idx = liveRows.findIndex((r) => r.itemId === op.itemId && (!op.variation || r.variation === op.variation));
                        if (idx >= 0) {
                            liveRows.splice(idx, 1);
                            for (const [slotName, cur] of Object.entries(equippedSlots)) {
                                if (cur && cur.itemId === op.itemId) delete equippedSlots[slotName];
                            }
                        }
                    } else if (op.op === 'give') {
                        const row = {
                            itemId: op.itemId,
                            holder: 'ActorBackpack',
                            count: op.count || 1,
                            variation: `auto_${op.itemId}`,
                            unique: true,
                            identified: Boolean(op.identified),
                            equipped: Boolean(op.equipped),
                            hoodUp: Boolean(op.hoodUp),
                        };
                        liveRows.push(row);
                        const slotMatch = /^([A-Za-z]+)_/.exec(op.itemId);
                        if (op.equipped && slotMatch) {
                            equippedSlots[slotMatch[1]] = { itemId: op.itemId, variation: row.variation };
                        }
                    }
                }
                cb(null, { revision: patchCalls.length });
            },
            waitForRevision: async () => true,
        },
        gear: {
            get equipped() {
                return { ...equippedSlots };
            },
            apply: (slotMap, cb) => {
                gearApplies.push(slotMap);
                cb(null, { ok: true });
            },
        },
        emit: () => {},
    };

    const prevPM = global.PlayerManager;
    global.PlayerManager = { getAll: () => [player] };

    try {
            const { filterWardrobeCatalog } = require('../server/wardrobeService');
            const liveWardrobe = filterWardrobeCatalog(require('../../../data/viccs-creator-wardrobe.json'));
            const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: { sessions: { get: () => null }, characters: { active: () => null } },
            houses: null,
            viccsCore: { audit: null, auth: { isTicketBridgeConfigured: () => false }, safeImport: () => null },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {},
            supabaseBridge: { isConfigured: () => false },
            config: cfg,
            wardrobeCatalog: liveWardrobe,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();
        eventMap.get('client:viccs:characters:creator:opened')(player);
        await new Promise((r) => setTimeout(r, 30));

        assert.equal(patchCalls.length, 1);
        assert.equal(patchCalls[0].some((op) => op.op === 'give' && op.itemId === 'Outfit_003_Basic' && op.equipped === true), true);
        assert.equal(gearApplies.length, 0);

        eventMap.get('client:viccs:characters:creator:previewWardrobe')(player, JSON.stringify({
            outfit: 'Outfit_020_Common',
            head: 'Head_027_Basic',
        }));
        await new Promise((r) => setTimeout(r, 30));

        const ops2 = patchCalls[1];
        assert.equal(ops2.some((op) => op.op === 'remove' && op.itemId === 'Outfit_003_Basic'), true);
        assert.equal(ops2.some((op) => op.op === 'give' && op.itemId === 'Outfit_020_Common'), true);
        assert.equal(ops2.some((op) => op.op === 'give' && op.itemId === 'Head_027_Basic'), true);
        assert.equal(liveRows.some((r) => r.itemId === 'Outfit_020_Common'), true);
        assert.equal(liveRows.some((r) => r.itemId === 'Head_027_Basic'), true);
        assert.equal(gearApplies.length, 0);

        // Simulate clearing the hat when client still holds Head_027_Basic equipped
        liveRows.pop();
        equippedSlots.Head = { itemId: 'Head_027_Basic', variation: 'auto_Head_027_Basic' };
        liveRows.push({ itemId: 'Head_027_Basic', variation: 'auto_Head_027_Basic', count: 1, unique: true });

        eventMap.get('client:viccs:characters:creator:previewWardrobe')(player, JSON.stringify({
            outfit: 'Outfit_020_Common',
            head: '',
        }));
        await new Promise((r) => setTimeout(r, 30));

        assert.equal(liveRows.some((r) => r.itemId === 'Head_027_Basic'), false);
        assert.equal(gearApplies.length, 0);

        // If inventory patch left Head occupied in gear.equipped, only Head: null is applied (never Back/Neck/Hand/Face null)
        player.inventory.patch = (ops, _opts, cb) => {
            patchCalls.push(ops);
            for (const op of ops) {
                if (op.op === 'remove') {
                    const idx = liveRows.findIndex((r) => r.itemId === op.itemId);
                    if (idx >= 0) liveRows.splice(idx, 1);
                } else if (op.op === 'give') {
                    liveRows.push({ itemId: op.itemId, variation: `auto_${op.itemId}`, count: 1, unique: true, identified: true, equipped: true });
                }
            }
            cb(null, { revision: patchCalls.length });
        };
        eventMap.get('client:viccs:characters:creator:previewWardrobe')(player, JSON.stringify({
            outfit: 'Outfit_026_Common',
            head: 'Head_027_Basic',
        }));
        await new Promise((r) => setTimeout(r, 30));
        assert.deepEqual(gearApplies[0], {
            Outfit: { itemId: 'Outfit_026_Common', variation: 'auto_Outfit_026_Common' },
            Head: { itemId: 'Head_027_Basic', variation: 'auto_Head_027_Basic' },
        });
        // And when Head is cleared while still present in gear.equipped, ONLY Head: null is applied (never Back/Neck/Hand/Face null)
        equippedSlots.Outfit = { itemId: 'Outfit_026_Common', variation: 'auto_Outfit_026_Common' };
        equippedSlots.Head = { itemId: 'Head_027_Basic', variation: 'auto_Head_027_Basic' };
        eventMap.get('client:viccs:characters:creator:previewWardrobe')(player, JSON.stringify({
            outfit: 'Outfit_026_Common',
            head: '',
        }));
        await new Promise((r) => setTimeout(r, 30));
        assert.deepEqual(gearApplies[1], {
            Head: null,
        });
    } finally {
        global.PlayerManager = prevPM;
    }
});

test('creator.js Dual-Wing CAS math, calibrated framing heights and validation behave accurately', () => {
    const creatorApi = require('../../hmp-characters/dist/creator.js');

    assert.equal(creatorApi.STAGES.length, 4);
    assert.equal(creatorApi.STAGES[2].id, 'wardrobe');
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

test('resetCreationForPlayer resets local character progress, keeps Supabase application active and pre-links creator', async () => {
    const { createHandlers } = require('../server/handlers');
    const emittedEvents = [];
    const clientEmits = [];
    const deletedAccountMeta = [];
    const supabaseMarkDeletedCalls = [];
    const supabaseUnlinkCalls = [];
    const creatorOpenCalls = [];
    const cleanups = { quests: [], spells: [], needs: [] };

    const targetPlayer = {
        id: 14,
        nickname: 'PhaseTwoTester',
        connected: true,
        emit: (ev, payload) => clientEmits.push({ ev, payload: JSON.parse(payload || '{}') }),
    };
    const activeCharacter = { id: 77, name: 'Phase Two' };
    const handlersMap = { on: new Map(), onClient: new Map() };

    const handlers = createHandlers({
        hmp: {
            command: { createRouter: () => ({ register: () => {}, handle: () => {} }) },
            rateLimit: { create: () => ({ allow: () => true }) },
        },
        core: {
            sessions: { get: (p) => (p === targetPlayer ? { account: { id: 900, displayName: 'PhaseAcc' } } : null) },
            characters: {
                active: (p) => (p === targetPlayer && !cleanups.deleted ? activeCharacter : null),
                delete: async (_p, charId) => {
                    cleanups.deleted = charId;
                    await handlers.handleCharacterDeleted({
                        session: { account: { id: 900 }, player: targetPlayer },
                        character: activeCharacter,
                    });
                    return true;
                },
            },
            metadata: {
                deleteAccount: async (accountId, key) => deletedAccountMeta.push({ accountId, key }),
            },
        },
        houses: { membership: { get: async () => null } },
        viccsCore: {
            auth: { isTicketBridgeConfigured: () => true, getVerifiedSession: () => null },
            audit: { record: async () => {} },
            ecosystem: {
                getApi: (name) => {
                    if (name === 'viccs-quests') return { quests: { resetCharacterProgress: async (id) => cleanups.quests.push(id) } };
                    if (name === 'viccs-spells') return { spells: { resetCharacterProgress: async (id) => cleanups.spells.push(id) } };
                    if (name === 'viccs-needs') return { needs: { resetCharacterProgress: async (id) => cleanups.needs.push(id) } };
                    return null;
                },
            },
            safeImport: (name) => {
                if (name === 'hmp-characters') {
                    return {
                        ui: {
                            open: async (p, opts) => creatorOpenCalls.push({ playerId: p.id, opts }),
                        },
                    };
                }
                return null;
            },
        },
        viccsUi: { notify: () => {} },
        database: {
            getProfile: async () => ({
                character_id: 77,
                supabase_application_id: 'app-linked-77',
                application_status: 'approved',
                discord_id: '999999999',
                full_name: 'Phase Two',
                dormitory: 'witch',
                blood_status: 'half-blood',
                birth_place: 'Londres',
            }),
            getWand: async () => ({ wood: 'Salgueiro', core: 'Pena de Fênix', length: '11 polegadas', flexibility: 'Maleável', handle_id: 'regal-blue' }),
            markProfileDeleted: async () => ({ previousProfile: { character_id: 77 }, deletedApplicationId: 'app-linked-77' }),
        },
        supabaseBridge: {
            isConfigured: () => true,
            fetchApplicationById: async () => ({
                id: 'app-linked-77',
                status: 'approved',
                discord_id: '999999999',
                first_name: 'Phase',
                last_name: 'Two',
                dormitory: 'witch',
                blood_status: 'half-blood',
                wand_wood: 'Salgueiro',
                wand_core: 'Pena de Fênix',
                wand_length: '11 polegadas',
                wand_flexibility: 'Maleável',
                wand_handle: 'regal-blue',
            }),
            markApplicationDeleted: async (payload) => supabaseMarkDeletedCalls.push(payload),
            unlinkGameCharacter: async (payload) => supabaseUnlinkCalls.push(payload),
        },
        config: defaultConfig,
        events: {
            on: (n, fn) => handlersMap.on.set(n, fn),
            onClient: (n, fn) => handlersMap.onClient.set(n, fn),
            emit: (name, payload) => emittedEvents.push({ name, payload }),
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    const res = await handlers.resetCreationForPlayer(targetPlayer, { actor: { id: 1, nickname: 'Admin' } });

    assert.equal(res.ok, true);
    assert.equal(res.preservedLink, true);
    assert.equal(res.applicationId, 'app-linked-77');
    assert.equal(supabaseMarkDeletedCalls.length, 0);
    assert.deepEqual(supabaseUnlinkCalls, [{ applicationId: 'app-linked-77' }]);
    assert.deepEqual(deletedAccountMeta, [{ accountId: 900, key: 'hmp-characters:last' }]);
    assert.deepEqual(cleanups.quests, [77]);
    assert.deepEqual(cleanups.spells, [77]);
    assert.deepEqual(cleanups.needs, [77]);
    assert.deepEqual(creatorOpenCalls, [{ playerId: 14, opts: { mode: 'create', autoCreate: true } }]);

    const gate = handlers.prepareCreationForPlayer(targetPlayer);
    assert.equal(gate.ok, true);
    assert.equal(gate.claim.applicationId, 'app-linked-77');
    assert.equal(gate.claim.prefill.first, 'Phase');

    const policyEvent = clientEmits.find((e) => e.ev === 'viccs:characters:creator:policy');
    assert.ok(policyEvent);
    assert.equal(policyEvent.payload.synced, true);
    assert.equal(emittedEvents.some((e) => e.name === 'viccs:characters:resetCreationCleanup' && e.payload.characterId === 77), true);
});

test('Ollivanders in-game wand model stays separate from canonical wand across migration v7, view model, and spawn restore', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    const canonical = {
        wood: 'Sabugueiro',
        core: 'Pena de Fênix',
        length: '15 polegadas',
        flexibility: 'Inflexível',
        handle_id: 'regal-black',
    };
    const normalized = normalizeIngameWandModel({
        styleId: 'Natural_Grey_Ringed',
        wood: 'Salgueiro',
        core: 'Pelo de Unicórnio',
        length: '12.5 polegadas',
        flexibility: 'Flexível',
        markCompleted: true,
    }, canonical);
    assert.equal(normalized.styleId, 'Natural_Grey_Ringed');
    assert.equal(normalized.wood, 'Salgueiro');
    assert.equal(normalized.markCompleted, true);

    const view = buildCharacterSheetViewModel({
        character: { id: 91, name: 'Garrick Ollivander Jr' },
        profile: { full_name: 'Garrick', house: 'ravenclaw' },
        wand: {
            ...canonical,
            ingame_style_id: 'Natural_Grey_Ringed',
            ingame_wood: 'Salgueiro',
            ingame_core: 'Pelo de Unicórnio',
            ingame_length: '12.5 polegadas',
            ingame_flexibility: 'Flexível',
            ollivanders_completed_at: '2026-12-03T12:00:00Z',
        },
        house: 'ravenclaw',
        handles: defaultConfig.wandHandles,
    });
    assert.equal(view.wand.wood, 'Sabugueiro', 'varinha canonica nao pode ser sobrescrita pelo modelo in-game');
    assert.equal(view.wand.core, 'Pena de Fênix');
    assert.equal(view.ingameWand.styleId, 'Natural_Grey_Ringed');
    assert.equal(view.ingameWand.wood, 'Salgueiro');
    assert.equal(view.ingameWand.ollivandersCompletedAt, '2026-12-03T12:00:00Z');

    const dbSrc = fs.readFileSync(path.join(__dirname, '../server/database.js'), 'utf8');
    assert.ok(dbSrc.includes('version: 7'));
    assert.ok(dbSrc.includes('ingame_style_id'));
    assert.ok(dbSrc.includes('ollivanders_completed_at'));
    assert.ok(dbSrc.includes('async function saveIngameWandModel'));

    const handlersSrc = fs.readFileSync(path.join(__dirname, '../server/handlers.js'), 'utf8');
    assert.ok(handlersSrc.includes('ingame_style_id'));
    assert.ok(handlersSrc.includes('player.wand.setStyle'));

    const sheetHtml = fs.readFileSync(path.join(__dirname, '../ui/index.html'), 'utf8');
    assert.ok(sheetHtml.includes('id="wand-ingame-model"'));
    assert.ok(sheetHtml.includes('Madeira (Canônica)'));
});

test('buildGearSnapshotFromState and planGearRestorePatch preserve exact equipped clothes across relogs', () => {
    assert.deepEqual(GEAR_SLOTS, ['Outfit', 'Back', 'Head', 'Neck', 'Hand', 'Face']);

    const nativeRows = [
        { itemId: 'Outfit_003_Basic', gearSlot: 'Outfit', equipped: true, variation: 'VarB' },
        { itemId: 'Back_002_Common', gearSlot: 'Back', equipped: true, hoodUp: true },
        { itemId: 'Outfit_001_Common', gearSlot: 'Outfit', equipped: false },
        { itemId: 'Head_005_Common', gearSlot: 'Head', equipped: false },
    ];

    const saved = buildGearSnapshotFromState({
        equipped: {
            Outfit: { itemId: 'Outfit_003_Basic', variation: 'VarB' },
            Back: 'Back_002_Common',
            Head: null,
            Neck: null,
            Hand: null,
            Face: null,
        },
        nativeRows,
    });

    assert.equal(saved.slots.Outfit, 'Outfit_003_Basic');
    assert.equal(saved.variations.Outfit, 'VarB');
    assert.equal(saved.slots.Back, 'Back_002_Common');
    assert.equal(saved.slots.Head, null);
    assert.equal(saved.hoodUp, true);

    // Simula relog onde ArcaneMP vestiu Outfit_001_Common e um chapéu padrão por cima
    const restorePlan = planGearRestorePatch({
        savedSnapshot: saved,
        currentEquipped: {
            Outfit: { itemId: 'Outfit_001_Common', variation: 'Default' },
            Back: null,
            Head: 'Head_005_Common',
            Neck: null,
            Hand: null,
            Face: null,
        },
        nativeRows,
    });

    assert.equal(restorePlan.hasSavedGear, true);
    assert.equal(restorePlan.shouldApply, true);
    assert.equal(restorePlan.hoodUp, true);
    assert.deepEqual(restorePlan.diff, {
        Outfit: { itemId: 'Outfit_003_Basic', variation: 'VarB' },
        Back: 'Back_002_Common',
        Head: null,
    });

    // Fallback sem objeto equipped usa apenas rows com equipped === true
    const fallbackSnap = buildGearSnapshotFromState({ equipped: null, nativeRows });
    assert.equal(fallbackSnap.slots.Outfit, 'Outfit_003_Basic');
    assert.equal(fallbackSnap.slots.Head, null);
});

test('relog gear restore hooks and custom in-DOM HEX color wheel replace broken native input[type=color]', () => {
    const fs = require('node:fs');
    const path = require('node:path');

    const handlersSrc = fs.readFileSync(path.join(__dirname, '../server/handlers.js'), 'utf8');
    assert.ok(handlersSrc.includes('async function syncPlayerGearAndLookSnapshot'));
    assert.ok(handlersSrc.includes('async function restoreSavedCharacterGearOnSpawn'));
    assert.ok(handlersSrc.includes('hmp:character:unloading'));
    assert.ok(handlersSrc.includes('!gearRestore.hasSavedGear'));

    const uiMainSrc = fs.readFileSync(path.join(__dirname, '../../viccs-ui/server/main.js'), 'utf8');
    assert.ok(uiMainSrc.includes('native.save') || uiMainSrc.includes("'save'"));
    assert.ok(uiMainSrc.includes('syncGearSnapshot'));

    const creatorJs = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/creator.js'), 'utf8');
    const creatorHtml = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/creator.html'), 'utf8');
    assert.equal(/type\s*=\s*['"]color['"]/i.test(creatorJs), false, 'nao deve criar input type="color" nativo do SO no CEF');
    assert.equal(/<input[^>]+type=["']color["']/i.test(creatorHtml), false, 'HTML nao deve conter input type="color"');
    assert.ok(creatorHtml.includes('id="hex-wheel-popover"'));
    assert.ok(creatorJs.includes('hex-wheel-popover'));
});

test('custom free HEX colors persist across hmp-characters confirmation and creator UI exposes eye/hair/brow/beard color wheel', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');

    const creatorJs = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/creator.js'), 'utf8');
    const creatorHtml = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/creator.html'), 'utf8');
    const clientJs = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/client.js'), 'utf8');
    const serverJs = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/server.js'), 'utf8');
    const handlersSrc = fs.readFileSync(path.join(__dirname, '../server/handlers.js'), 'utf8');

    assert.ok(creatorHtml.includes('.mini-nav-btn.is-active'));
    assert.ok(creatorJs.includes("hexMode: 'hair'"));
    assert.ok(creatorJs.includes("hexMode: 'brow', supportsMatchHair: true"));
    assert.ok(creatorJs.includes("hexMode: 'eye'"));
    assert.ok(creatorJs.includes("hexMode: 'beard', supportsMatchHair: true"));
    assert.ok(creatorJs.includes("const customColors = {"));

    assert.ok(clientJs.includes('browColourHex: capabilities?.browColourHex === true'));
    assert.ok(clientJs.includes('eyeColourHex: capabilities?.eyeColourHex === true'));
    assert.ok(clientJs.includes('function reapplyActiveCustomColors('));

    assert.ok(handlersSrc.includes('isHexOrHair(prevLook.presets.hairColour'));
    assert.ok(handlersSrc.includes('isHexOrHair(prevLook.presets.browColour, true)'));
    assert.ok(handlersSrc.includes('isHexOrHair(prevLook.presets.eyeColour'));

    // Teste VM do servidor hmp-characters garantindo merge de customColors em onAppearanceChanged
    const serverEvents = new Map();
    const clientEvents = new Map();
    const savedMetadata = new Map();
    const applyLookCalls = [];
    const savedEvents = [];

    const mockPlayer = {
        id: 77,
        name: 'Alvo',
        connected: true,
        appearanceRevision: 2,
        emit: (ev, raw) => savedEvents.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        setLook(look, done) {
            applyLookCalls.push(look);
            if (typeof done === 'function') done(null, look);
        },
        getTransmog() {
            return '';
        },
    };

    const createdChars = [];
    const mockCore = {
        sessions: { get: () => ({ id: 'sess-77', account: { id: 9001 }, player: mockPlayer }) },
        characters: {
            limit: () => 4,
            list: async () => [...createdChars],
            active: () => createdChars[0] || null,
            create: async (_p, { name }) => {
                const c = { id: 501, slot: 1, name };
                createdChars.push(c);
                return c;
            },
            select: async (_p, wanted) => createdChars.find((c) => c.id === wanted) || null,
            remove: async () => true,
        },
        metadata: {
            setAccount: async () => {},
            setCharacter: async (charId, key, val) => {
                savedMetadata.set(`${charId}:${key}`, val);
            },
            getCharacter: async (charId, key) => savedMetadata.get(`${charId}:${key}`) ?? null,
        },
    };

    const hmpLib = {
        config: {
            load: () => ({
                command: null,
                allowCloseWithActiveCharacter: true,
                startingGear: [],
            }),
        },
        logger: {
            create: () => ({
                info: () => {},
                warn: (m) => savedEvents.push({ ev: 'warn', payload: m }),
                error: (m) => savedEvents.push({ ev: 'err', payload: m }),
                debug: () => {},
            }),
        },
        rateLimit: {
            create: () => ({ allow: () => true }),
        },
        command: {
            createRouter: () => ({ register: () => {}, handle: () => {} }),
        },
    };

    const sandbox = {
        module: { exports: {} },
        exports: {},
        Object,
        Array,
        Map,
        Set,
        Promise,
        Math,
        Number,
        String,
        Boolean,
        Error,
        Date,
        process: { env: {}, cwd: () => '', argv: [] },
        console,
        setTimeout: () => 1,
        clearTimeout: () => {},
        Exports: { register: () => {} },
        Character: { isAllowed: () => true },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') return hmpLib;
                if (name === 'hmp-core') return mockCore;
                if (name === 'hmp-inventory') return { native: { list: () => [], grant: () => {}, equip: () => {} } };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => serverEvents.set(ev, fn),
            onClient: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
            emitClient: (_p, ev, payload) => savedEvents.push({ ev, payload }),
        },
    };

    vm.runInNewContext(serverJs, sandbox, { filename: 'hmp-characters/dist/server.js' });

    return (async () => {
        clientEvents.get('hmp-characters:create')(mockPlayer, {});
        await new Promise((r) => setImmediate(r));
        clientEvents.get('hmp-characters:confirmed')(mockPlayer, {
            first: 'Alvo',
            last: 'Snape',
            pronoun: 'he',
            customColors: {
                hairColour: '#E8955C',
                browColour: 'hair',
                eyeColour: '#3B82F6',
                facialHairColor: '#4A3022',
            },
        });

        await new Promise((r) => setImmediate(r));

        // Simula o cliente enviando look com presets do jogo após Creator.commit()
        serverEvents.get('playerAppearanceChanged')(mockPlayer, {
            format: 'arcanemp-look',
            version: 1,
            gender: 'male',
            voicePitch: 0,
            skinColor: 1,
            hairColor: 1,
            eyeColor: 1,
            eyebrowColor: 1,
            facialHairColor: 0,
            presets: {
                hairColour: 'HairColorMale021',
                browColour: 'EyebrowColor01',
                eyeColour: 'EyeColor05',
            },
            gear: [],
        }, 3);
        await new Promise((r) => setImmediate(r));

        const storedLook = savedMetadata.get('501:look');
        assert.ok(storedLook, `look final deve ser salvo em metadata; events=${JSON.stringify(savedEvents)}`);
        assert.equal(storedLook.presets.hairColour, '#e8955c');
        assert.equal(storedLook.presets.browColour, 'hair');
        assert.equal(storedLook.presets.eyeColour, '#3b82f6');
        assert.equal(storedLook.facialHairColor, '#4a3022');
        assert.ok(applyLookCalls.length >= 1, 'deve reaplicar finalLook se playerAppearanceChanged sobrescreveu hex');
        assert.equal(applyLookCalls[applyLookCalls.length - 1].presets.hairColour, '#e8955c');
        assert.ok(savedEvents.some((e) => e.ev === 'hmp-characters:saved'));
    })();
});

test('1.62.1.0.0.5p jogador sem casa sempre retorna ao ponto de logoff sem redirecionamento e hmp-spawn preserva areaId/mapa', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const { createHandlers } = require('../server/handlers');

    // 1. Garante que viccs-characters nao sobrescreve retorno de last-location mesmo sem casa e sem concluir quests
    const eventMap = new Map();
    const mapTravels = [];
    const emittedEvents = [];

    const returningPlayer = {
        id: 105,
        nickname: 'ViajanteSemCasa',
        connected: true,
        location: () => ({ areaId: 'Overland', x: 399893, y: -486100, z: -84959, yaw: -73 }),
        travelToMap: (map, opts) => mapTravels.push({ map, opts }),
        emit: () => {},
    };

    const prevPlayerManager = global.PlayerManager;
    global.PlayerManager = { getById: () => returningPlayer, getAll: () => [returningPlayer] };
    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: () => ({ player: returningPlayer, playerId: 105 }) },
                characters: { active: () => ({ id: 777, name: 'Viajante' }) },
                metadata: { getCharacter: async () => null, setCharacter: async () => {} },
            },
            houses: { membership: { get: async () => null } },
            viccsCore: {
                auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null },
                ecosystem: {
                    getApi: (name) => (name === 'viccs-quests'
                        ? {
                            quests: {
                                shouldDeferSorting: async () => true,
                                isJourneyCompleted: async () => false,
                                getLondonSpawn: () => ({
                                    areaId: 'Sil_LondonDungeon_DungeonMap',
                                    map: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
                                    position: { x: 305.65, y: -1162.27, z: 308.65 },
                                }),
                            },
                        }
                        : null),
                },
                audit: { record: async () => {} },
                safeImport: () => null,
            },
            viccsUi: { notify: () => {} },
            database: {
                getProfile: async () => ({
                    character_id: 777,
                    house: null,
                    intro_completed: 0,
                    robes_applied: 1,
                    robes_house: 'unaffiliated',
                }),
                ensureProfile: async () => ({
                    character_id: 777,
                    house: null,
                    intro_completed: 0,
                    robes_applied: 1,
                    robes_house: 'unaffiliated',
                }),
                getWand: async () => null,
                syncApplicationData: async () => {},
            },
            supabaseBridge: { isConfigured: () => false },
            config: defaultConfig,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: () => {},
                emit: (ev, payload) => emittedEvents.push({ ev, payload }),
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });

        handlers.registerEvents();
        await eventMap.get('hmp:spawn:complete')({
            session: { player: returningPlayer, playerId: 105 },
            character: { id: 777, name: 'Viajante' },
            location: { key: 'last', areaId: 'Overland', x: 399893, y: -486100, z: -84959 },
        });
        await new Promise((r) => setTimeout(r, 20));

        assert.equal(mapTravels.length, 0, 'nao deve puxar de volta para Londres quando spawn veio de hmp-spawn:last-location');
    } finally {
        global.PlayerManager = prevPlayerManager;
    }

    // 2. VM test do hmp-spawn garantindo cross-map para coordenada de Londres mesmo sem areaId legado + save via viccs:spawn:savePlayer
    const spawnServerJs = fs.readFileSync(path.join(__dirname, '../../hmp-spawn/dist/server.js'), 'utf8');
    const spawnConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../data/hmp-spawn.json'), 'utf8'));
    const spawnEvents = new Map();
    const travelCalls = [];
    const teleportCalls = [];
    const savedLocs = new Map([
        ['201:hmp-spawn:last-location', { x: 4607.25, y: 10476.75, z: 156, yaw: 12 }],
    ]);

    const londonLegacyPlayer = {
        id: 201,
        name: 'LegadoLondres',
        location: () => ({ areaId: 'Overland', regionId: 'Hogwarts', x: 366784, y: -461527, z: -82610 }),
        travelToMap: (mapPath, opts) => { travelCalls.push({ mapPath, opts }); return 1; },
        teleport: (x, y, z) => { teleportCalls.push({ x, y, z }); return 1; },
        emit: () => {},
    };

    const hmpSpawnSandbox = {
        module: { exports: {} },
        exports: {},
        require: (mod) => (mod === 'fs' ? fs : mod === 'path' ? path : null),
        Object,
        Array,
        Map,
        Set,
        WeakSet,
        Symbol,
        Promise,
        Math,
        Number,
        String,
        Boolean,
        Error,
        TypeError,
        Date,
        process: { env: {}, cwd: () => path.join(__dirname, '../../../'), argv: [] },
        console,
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 2,
        clearInterval: () => {},
        Exports: { register: () => {} },
        PlayerManager: { getAll: () => [] },
        World: undefined,
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        config: { load: () => spawnConfig },
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-core') {
                    return {
                        sessions: { get: (p) => ({ id: 's-201', player: p }) },
                        characters: { active: () => ({ id: 201, name: 'LegadoLondres' }) },
                        metadata: {
                            getCharacter: async (cid, k) => savedLocs.get(`${cid}:${k}`) ?? null,
                            setCharacter: async (cid, k, v) => { savedLocs.set(`${cid}:${k}`, v); },
                        },
                    };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => spawnEvents.set(ev, fn),
            onClient: (ev, fn) => spawnEvents.set(`client:${ev}`, fn),
            emit: async () => {},
        },
    };

    vm.runInNewContext(spawnServerJs, hmpSpawnSandbox, { filename: 'hmp-spawn/dist/server.js' });

    await spawnEvents.get('loadingFinished')(londonLegacyPlayer);
    await spawnEvents.get('hmp:character:selected')({
        session: { player: londonLegacyPlayer },
        character: { id: 201, name: 'LegadoLondres' },
    });

    assert.equal(teleportCalls.length, 0, 'nao deve teleportar coordenada de Londres dentro de Overland');
    assert.equal(travelCalls.length, 1, 'deve fazer cross-map travel para Sil_LondonDungeon_DungeonMap');
    assert.equal(travelCalls[0].mapPath, '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap');
    assert.deepEqual(JSON.parse(JSON.stringify(travelCalls[0].opts.position)), { x: 4607.25, y: 10476.75, z: 156 });

    // Verifica que viccs:spawn:savePlayer salva exatamente o ponto atual + areaId
    londonLegacyPlayer.location = () => ({ areaId: 'Sil_LondonDungeon_DungeonMap', regionId: 'Hogwarts', x: 5120, y: 9800, z: 210, yaw: 45 });
    await spawnEvents.get('viccs:spawn:savePlayer')({ player: londonLegacyPlayer, character: { id: 201, name: 'LegadoLondres' } });
    const updatedLoc = savedLocs.get('201:hmp-spawn:last-location');
    assert.equal(updatedLoc.areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(updatedLoc.x, 5120);
    assert.equal(updatedLoc.y, 9800);
});

test('1.62.1.0.0.5q coat hot-fix: buildGearSnapshotFromState e planGearRestorePatch removem Back/Coat fantasma quando player.gear.equipped e metodo e look contem capa default', async () => {
    const vm = require('node:vm');
    const fs = require('node:fs');
    const path = require('node:path');
    const { buildGearSnapshotFromState, planGearRestorePatch, extractGhostGearSlotsFromLook } = require('../server/service');

    // 1. buildGearSnapshotFromState nao deve persistir Back fantasma nao possuido no inventario
    const snap = buildGearSnapshotFromState({
        equipped: {
            Outfit: { itemId: 'Outfit_028_Common', variation: 'Default' },
            Back: { itemId: 'Back_001_DefaultCoat' },
        },
        nativeRows: [{ itemId: 'Outfit_028_Common', slot: 'Outfit', equipped: true, variation: 'Default' }],
    });
    assert.equal(snap.slots.Outfit, 'Outfit_028_Common');
    assert.equal(snap.slots.Back, null, 'capa padrao nao possuida nao pode contaminar o snapshot salvo');

    // 2. extractGhostGearSlotsFromLook + planGearRestorePatch detectam capa no look e forcam Back: null mesmo sem equipped.Back preenchido
    const ghostSlots = extractGhostGearSlotsFromLook({ gear: ['GA_Outfit_028_M', 'Back_001_M'] });
    assert.equal(ghostSlots.has('Back'), true);

    const patch = planGearRestorePatch({
        savedSnapshot: snap,
        currentEquipped: { Outfit: 'Outfit_028_Common' },
        nativeRows: [{ itemId: 'Outfit_028_Common', slot: 'Outfit', equipped: true, variation: 'Default' }],
        currentLook: { gear: ['GA_Outfit_028_M', 'Back_001_M'] },
    });
    assert.equal(patch.shouldApply, true);
    assert.equal(patch.diff.Back, null, 'deve incluir diff.Back = null para remover o coat fantasma no spawn');

    // 3. Verifica que hmp-characters/dist/server.js trata player.gear.equipped() como funcao e evita GEAR_SLOT_EMPTY
    const hmpCharJs = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/server.js'), 'utf8');
    const events = new Map();
    const applyCalls = [];
    const charSandbox = {
        module: { exports: {} },
        exports: {},
        require: (id) => {
            if (id === 'node:path') return path;
            if (id === 'node:fs') return fs;
            throw new Error(`Unexpected require in hmp-characters test: ${id}`);
        },
        Buffer,
        JSON,
        Promise,
        Math,
        Number,
        String,
        Boolean,
        Error,
        Date,
        Map,
        Set,
        process: { env: {}, cwd: () => path.resolve(__dirname, '../../../'), argv: [] },
        console,
        setTimeout,
        clearTimeout,
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        config: { load: () => ({ startingGear: { Outfit: 'Outfit_028_Common', Back: null } }) },
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-core') {
                    return {
                        sessions: { get: (p) => ({ id: 'sess-23', player: p }) },
                        characters: { active: () => ({ id: 23, name: 'Teste E' }) },
                        metadata: {
                            getCharacter: async (_cid, key) => (key === 'viccs:starterWardrobe' ? { outfit: 'Outfit_028_Common', back: null } : null),
                            setCharacter: async () => {},
                        },
                    };
                }
                if (name === 'hmp-inventory') {
                    return { native: { grant: async () => {}, attach: () => {}, detach: () => {} } };
                }
                if (name === 'hmp-mysql') {
                    return { query: async () => [], execute: async () => ({ affectedRows: 0 }) };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            onClient: () => {},
            emit: async () => {},
        },
    };
    vm.runInNewContext(hmpCharJs, charSandbox, { filename: 'hmp-characters/dist/server.js' });

    const playerWithFnEquipped = {
        id: 23,
        gear: {
            equipped: () => ({ Outfit: 'Outfit_028_Common', Back: 'Back_001_DefaultCoat', Head: null, Neck: null, Hand: null, Face: null }),
            apply: (diff, cb) => {
                applyCalls.push(diff);
                cb?.(null);
            },
        },
        inventory: {
            list: () => [{ itemId: 'Outfit_028_Common', slot: 'Outfit' }],
            patch: (_ops, _opts, cb) => cb?.(null, { revision: 1 }),
            waitForRevision: async () => {},
        },
        getLook: () => ({}),
        applyLook: () => {},
    };

    events.get('hmp:character:created')?.({ character: { id: 23, name: 'Teste E' } });
    await events.get('hmp:character:loaded')?.({
        session: { player: playerWithFnEquipped },
        character: { id: 23, name: 'Teste E' },
    });

    const hasBackUnequip = applyCalls.some((d) => Object.prototype.hasOwnProperty.call(d, 'Back') && d.Back === null);
    const hasEmptyHeadNull = applyCalls.some((d) => Object.prototype.hasOwnProperty.call(d, 'Head') && d.Head === null);
    assert.equal(hasBackUnequip, true, 'hmp-characters deve remover Back equipado como metodo equipped()');
    assert.equal(hasEmptyHeadNull, false, 'hmp-characters nao deve enviar null para slots ja vazios (evita GEAR_SLOT_EMPTY)');
});

test('1.64.1.0.0.6a coat hot-fix: handlers.registerEvents remove Sobretudo reequipado no spawn sem GEAR_SLOTS is not defined e limpa look.gear', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const { createHandlers } = require('../server/handlers');
    const { sanitizeLookGearWithSnapshot, planHouseRobePatch } = require('../server/service');
    const defaultConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));

    // 1. planHouseRobePatch com defaultConfig para unaffiliated (unaffiliatedBackItemId = '') nao equipa Back_001_Basic
    const unaffiliatedPlan = planHouseRobePatch({
        nativeRows: [],
        house: null,
        allowUnaffiliated: true,
        outfitItemId: defaultConfig.houseRobes.outfitItemId,
        unaffiliatedOutfitItemId: defaultConfig.houseRobes.unaffiliatedOutfitItemId,
        backItemId: defaultConfig.houseRobes.unaffiliatedBackItemId,
    });
    assert.deepEqual(unaffiliatedPlan.items, ['Outfit_003_Basic']);

    // 2. sanitizeLookGearWithSnapshot remove entradas fantasmas de Back_* mantendo Outfit
    const sanitizedLook = sanitizeLookGearWithSnapshot(
        { gear: ['GA_Outfit_028_M', 'GA_Back_001_M'], hoodUp: true, presets: { hairColour: '#112233' } },
        { Outfit: 'Outfit_028_Common', Back: null, Head: null, Neck: null, Hand: null, Face: null },
    );
    assert.equal(sanitizedLook.changed, true);
    assert.deepEqual(sanitizedLook.look.gear, ['GA_Outfit_028_M']);
    assert.equal(sanitizedLook.look.hoodUp, false);

    // 3. Testa o fluxo real de handlers.registerEvents() -> hmp:spawn:complete (como no char #23 dos logs/21)
    const eventMap = new Map();
    const unequipCalls = [];
    const applyCalls = [];
    const errorLogs = [];
    const metadataStore = new Map([
        ['23:viccs:lastEquippedGear', { version: 1, slots: { Outfit: 'Outfit_028_Common', Back: 'Back_001_Common' }, variations: {}, hoodUp: true }],
        ['23:look', { format: 'arcanemp-look', version: 5, gender: 'male', gear: ['GA_Outfit_028_M', 'GA_Back_001_M'], hoodUp: true, presets: { hairColour: '#112233' } }],
    ]);

    const player = {
        id: 5,
        connected: true,
        nickname: 'Teste E',
        gear: {
            equipped: () => ({ Outfit: 'Outfit_028_Common', Back: 'Back_001_Common' }),
            apply: (diff, cb) => { applyCalls.push(diff); cb?.(null); },
            unequip: (slot, cb) => { unequipCalls.push(slot); cb?.(null); },
        },
        inventory: {
            list: () => [{ itemId: 'Outfit_028_Common', holder: 'Outfit', equipped: true, count: 1 }],
        },
        getLook: () => ({ version: 5, gear: ['GA_Outfit_028_M'], presets: { hairColour: '#112233' } }),
    };

    const prevPM = global.PlayerManager;
    global.PlayerManager = { getById: () => player, getAll: () => [player] };
    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: () => ({ id: 's-23', player }) },
                characters: { active: () => ({ id: 23, name: 'Teste E' }) },
                metadata: {
                    getCharacter: async (cid, k) => metadataStore.get(`${cid}:${k}`) ?? null,
                    setCharacter: async (cid, k, v) => { metadataStore.set(`${cid}:${k}`, v); },
                },
            },
            houses: { membership: { get: async () => null, sync: async () => true } },
            viccsCore: {
                audit: { record: async () => true },
                auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null },
                safeImport: () => null,
            },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {
                getProfile: async () => ({ character_id: 23, full_name: 'Teste E', house: null, intro_completed: 1, robes_applied: 1, robes_house: 'unaffiliated' }),
                getWand: async () => ({ wood: 'Freixo', core: 'Pelo de Unicórnio', length: '11', flexibility: 'Flexível', handle_id: 'imperial-brown-gold' }),
                upsertProfile: async (_id, data) => data,
                upsertWand: async (_id, w) => w,
                updateRobesState: async () => ({}),
                markIntroCompleted: async () => {},
            },
            supabaseBridge: { isConfigured: () => false },
            config: defaultConfig,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: () => {},
                emit: () => {},
            },
            logger: {
                info: () => {},
                warn: () => {},
                error: (msg) => errorLogs.push(String(msg)),
            },
        });

        handlers.registerEvents();
        eventMap.get('hmp:spawn:complete')?.({
            session: { player, playerId: 5 },
            character: { id: 23, name: 'Teste E' },
            location: { key: 'last', kind: 'last', areaId: 'Overland', x: 400018, y: -490612, z: -84960 },
        });
        await new Promise((r) => setTimeout(r, 30));

        assert.equal(errorLogs.length, 0, `Nao pode ocorrer erro no onboarding pos-spawn: ${errorLogs.join('; ')}`);
        assert.equal(applyCalls.some((d) => Object.prototype.hasOwnProperty.call(d, 'Back') && d.Back === null), true);
        assert.equal(unequipCalls.includes('Back'), true, 'deve chamar gear.unequip(Back) como salvaguarda contra o Sobretudo padrao');
        const cleanedLookDb = metadataStore.get('23:look');
        assert.deepEqual(cleanedLookDb.gear, ['GA_Outfit_028_M'], 'look.gear persistido deve ficar livre de GA_Back_*');
        assert.equal(Boolean(cleanedLookDb.hoodUp), false);

        eventMap.get('playerDisconnect')?.(player);
    } finally {
        global.PlayerManager = prevPM;
    }

    // 4. Verifica que criacao de personagem novo (hmp-characters onAppearanceChanged) nunca persiste GA_Back_* quando wardrobe.back esta vazio
    const hmpCharJs = fs.readFileSync(path.join(__dirname, '../../hmp-characters/dist/server.js'), 'utf8');
    const cEvents = new Map();
    const cActions = new Map();
    const createdMeta = new Map();
    const newPlayer = {
        id: 88,
        appearanceRevision: 1,
        setLook: (_look, cb) => cb?.(null),
        setTransmog: () => {},
        getTransmog: () => '',
        emit: () => {},
    };
    const sandbox = {
        module: { exports: {} }, exports: {},
        require: (id) => (id === 'node:path' ? path : id === 'node:fs' ? fs : null),
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date, Map, Set,
        process: { env: {}, cwd: () => path.resolve(__dirname, '../../../'), argv: [] },
        console, setTimeout, clearTimeout,
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        config: { load: () => ({ startingGear: [] }) },
                        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }) },
                        rateLimit: { create: () => ({ allow: () => true }) },
                    };
                }
                if (name === 'hmp-core') {
                    return {
                        sessions: { get: (p) => ({ id: 's-88', account: { id: 1 }, player: p }) },
                        characters: {
                            limit: () => 5,
                            create: async () => ({ id: 99, slot: 1, name: 'NovoBruxo' }),
                            select: async () => ({ id: 99, slot: 1, name: 'NovoBruxo' }),
                            active: () => null,
                            list: async () => [{ id: 99, slot: 1, name: 'NovoBruxo' }],
                        },
                        metadata: {
                            getAccount: async () => null,
                            setAccount: async () => {},
                            getCharacter: async (cid, k) => createdMeta.get(`${cid}:${k}`) ?? null,
                            setCharacter: async (cid, k, v) => { createdMeta.set(`${cid}:${k}`, v); },
                        },
                    };
                }
                if (name === 'hmp-inventory') return { native: { grant: async () => {}, save: async () => true } };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => cEvents.set(ev, fn),
            onClient: (ev, fn) => cActions.set(ev, fn),
            emit: async () => {},
        },
    };
    vm.runInNewContext(hmpCharJs, sandbox, { filename: 'hmp-characters/dist/server.js' });
    await cEvents.get('hmp:session:ready')?.({ id: 's-88', account: { id: 1 }, player: newPlayer });
    cActions.get('hmp-characters:create')?.(newPlayer, {});
    await new Promise((r) => setTimeout(r, 15));
    cActions.get('hmp-characters:confirmed')?.(newPlayer, {
        first: 'Novo',
        last: 'Bruxo',
        pronoun: 'wizard',
        wardrobe: { outfit: 'Outfit_003_Basic', back: '', hoodUp: true },
    });
    await new Promise((r) => setTimeout(r, 15));
    cEvents.get('playerAppearanceChanged')?.(newPlayer, {
        format: 'arcanemp-look',
        version: 5,
        gender: 'male',
        gear: ['GA_Outfit_003_M', 'GA_Back_001_M'],
        hoodUp: true,
        presets: { hairColour: '#112233' },
    }, 2);
    await new Promise((r) => setTimeout(r, 25));
    const savedNewLook = createdMeta.get('99:look');
    assert.deepEqual(savedNewLook.gear, ['GA_Outfit_003_M'], 'criacao de personagem novo nao pode salvar GA_Back_* sem sobretudo selecionado');
    assert.equal(savedNewLook.hoodUp, false);
});

test('1.64.1.0.0.6h gear snapshot tracks empty/unequipped slots, appearanceOverrides, playerGearChanged, hmp:spawn:failed restore, and hmp-spawn retry', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { buildGearSnapshotFromState, sanitizeLookGearWithSnapshot } = require('../server/service');
    const { createHandlers } = require('../server/handlers');

    const emptySnap = buildGearSnapshotFromState({
        equipped: { Outfit: { itemId: 'Outfit_028_Common', variation: 'v1' }, Back: null },
        nativeRows: [{ itemId: 'Outfit_028_Common', holder: 'Outfit', equipped: true, appearanceOverride: 'Outfit_003_Basic' }],
    });
    assert.equal(emptySnap.hasExplicitState, true);
    assert.equal(emptySnap.slots.Back, null);
    assert.equal(emptySnap.appearanceOverrides.Outfit, 'Outfit_003_Basic');

    const cleanedLook = sanitizeLookGearWithSnapshot({
        format: 'arcanemp-look',
        gear: ['GA_Outfit_028_M', 'Overcoat_01_M'],
        hoodUp: true,
    }, emptySnap.slots);
    assert.equal(cleanedLook.changed, true);
    assert.deepEqual(cleanedLook.look.gear, ['GA_Outfit_028_M']);
    assert.equal(cleanedLook.look.hoodUp, false);

    // Handlers register playerGearChanged & hmp:spawn:failed recovery, restoring gear even when teleport fails
    const metaStore = new Map([
        ['12:viccs:lastEquippedGear', { version: 1, slots: { Outfit: 'Outfit_003_Basic', Back: null }, variations: {}, hoodUp: false, hasExplicitState: true }],
    ]);
    const events = new Map();
    const applyCalls = [];
    const saveCalls = [];
    const fakePlayer = {
        id: 41,
        connected: true,
        gear: {
            equipped: () => ({ Outfit: { itemId: 'Outfit_028_Common' }, Back: { itemId: 'Back_001_Basic' } }),
            apply: (diff, cb) => { applyCalls.push(diff); cb?.(null, { appliedRevision: 1 }); },
            unequip: (_slot, cb) => { cb?.(null, { ok: true }); },
            setHood: () => {},
        },
        inventory: {
            list: () => [{ itemId: 'Outfit_003_Basic', holder: 'Outfit', equipped: false }],
        },
        getLook: () => ({ format: 'arcanemp-look', gear: ['GA_Outfit_003_M'], presets: { hairStyle: 'H1' } }),
    };
    const prevPM = global.PlayerManager;
    global.PlayerManager = { getById: (id) => (id === 41 ? fakePlayer : null), getAll: () => [fakePlayer] };
    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: () => ({ id: 's-41', player: fakePlayer }) },
                characters: { active: () => ({ id: 12, name: 'Teste E' }) },
                metadata: {
                    getCharacter: async (cid, k) => metaStore.get(`${cid}:${k}`) ?? null,
                    setCharacter: async (cid, k, v) => { metaStore.set(`${cid}:${k}`, v); },
                },
            },
            houses: { membership: { get: async () => null } },
            viccsCore: {
                auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null },
                ecosystem: { getApi: (n) => (n === 'hmp-inventory' ? { native: { save: async (p, c) => { saveCalls.push(c.id); return true; } } } : null) },
                audit: null,
            },
            viccsUi: { notify: () => {} },
            database: {
                getProfile: async () => ({ character_id: 12, robes_applied: 1, robes_house: 'unaffiliated', intro_completed: 1 }),
                upsertProfile: async (_id, p) => p,
                ensureProfile: async () => ({ character_id: 12, robes_applied: 1, robes_house: 'unaffiliated', intro_completed: 1 }),
                getWand: async () => ({ ingame_style_id: '' }),
                upsertWand: async (_id, w) => w,
                updateRobesState: async () => ({}),
            },
            supabaseBridge: { isConfigured: () => false },
            config: { ...defaultConfig, houseRobes: { ...defaultConfig.houseRobes, restoreOnCharacterLoaded: true } },
            events: {
                on: (ev, fn) => events.set(ev, fn),
                onClient: () => {},
                emit: () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });
        handlers.registerEvents();
        assert.ok(events.has('playerGearChanged'));
        assert.ok(events.has('hmp:spawn:failed'));

        await events.get('hmp:spawn:failed')({ session: { player: fakePlayer }, character: { id: 12, name: 'Teste E' }, status: 4 });
        await new Promise((r) => setTimeout(r, 30));
        assert.ok(applyCalls.some((d) => d.Outfit === 'Outfit_003_Basic' && d.Back === null));
        assert.ok(saveCalls.includes(12));
    } finally {
        global.PlayerManager = prevPM;
    }

    // Also verify hmp-spawn contains retry & fallback handling for transient status 4
    const hmpSpawnSrc = fs.readFileSync(path.join(__dirname, '../../hmp-spawn/dist/server.js'), 'utf8');
    assert.match(hmpSpawnSrc, /context\.retryCount < 2/);
    assert.match(hmpSpawnSrc, /numericStatus === 4/);
});







test('1.64.1.0.0.6r captureStealthAppearance + restoreStealthAppearance preservam roupas, slots vazios, capuz e varinha apos noclip', async () => {
    const { createHandlers } = require('../server/handlers');
    const applyCalls = [];
    const setLookCalls = [];
    const wandCalls = [];
    const hoodCalls = [];
    const savedMetadata = new Map();

    let liveEquipped = {
        Outfit: { itemId: 'Outfit_028_Common', variation: 'var_a' },
        Back: { itemId: 'Back_012_Basic', variation: 'var_b' },
        Head: null,
        Neck: { itemId: 'Neck_014_Basic', variation: null },
        Hand: null,
        Face: null,
    };
    let liveLook = {
        format: 'arcanemp-look',
        version: 5,
        gender: 'male',
        gear: ['GA_Outfit_028_M', 'GA_Back_012_M', 'GA_Neck_014_M'],
        hoodUp: true,
        presets: { hairColour: '#1a2b3c' },
    };
    let liveWandStyle = 'wand_style_07';

    const fakePlayer = {
        id: 55,
        connected: true,
        nickname: 'StaffTeste',
        emit: () => {},
        inventory: {
            list: () => [
                { itemId: 'Outfit_028_Common', variation: 'var_a', equipped: true },
                { itemId: 'Back_012_Basic', variation: 'var_b', equipped: true },
                { itemId: 'Neck_014_Basic', variation: null, equipped: true },
            ],
        },
        gear: {
            equipped: () => liveEquipped,
            hoodUp: true,
            setHood: (v) => {
                hoodCalls.push(v);
                liveEquipped = { ...liveEquipped };
                liveLook = { ...liveLook, hoodUp: Boolean(v) };
            },
            apply: (diff, cb) => {
                applyCalls.push(diff);
                const next = { ...liveEquipped };
                for (const [slot, val] of Object.entries(diff)) {
                    next[slot] = val ? (typeof val === 'string' ? { itemId: val, variation: null } : val) : null;
                }
                liveEquipped = next;
                cb?.(null);
            },
            unequip: (slot, cb) => {
                liveEquipped = { ...liveEquipped, [slot]: null };
                cb?.(null);
            },
        },
        getLook: () => liveLook,
        setLook: (lk, cb) => {
            setLookCalls.push(lk);
            liveLook = JSON.parse(JSON.stringify(lk));
            cb?.(null);
        },
        wand: {
            style: () => liveWandStyle,
            setStyle: (st, cb) => {
                wandCalls.push(st);
                liveWandStyle = st;
                cb?.(null);
            },
            isEquipped: () => true,
            equip: () => {},
            unequip: () => {},
        },
    };

    const handlers = createHandlers({
        hmp: {
            command: { createRouter: () => ({ register: () => {}, handle: () => {} }) },
            rateLimit: { create: () => ({ allow: () => true }) },
        },
        core: {
            sessions: { get: () => ({ player: fakePlayer, account: { id: 5 } }) },
            characters: { active: () => ({ id: 88, name: 'StaffTeste' }) },
            metadata: {
                getCharacter: async (_cid, key) => savedMetadata.get(key) || null,
                setCharacter: async (_cid, key, val) => savedMetadata.set(key, val),
            },
        },
        houses: { membership: { get: async () => null } },
        viccsCore: { auth: { getVerifiedSession: () => null }, audit: null },
        viccsUi: { notify: () => {} },
        database: {},
        supabaseBridge: { isConfigured: () => false },
        config: defaultConfig,
        events: { on: () => {}, onClient: () => {}, emit: () => {} },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    const snap = handlers.captureStealthAppearance(fakePlayer, { reason: 'noclip:viccs-builder' });
    assert.equal(snap.snapshot.slots.Outfit, 'Outfit_028_Common');
    assert.equal(snap.snapshot.slots.Back, 'Back_012_Basic');
    assert.equal(snap.wandStyle, 'wand_style_07');

    // Simula perda/reset de roupas, capuz e varinha durante invisibilidade/respawn
    liveEquipped = {
        Outfit: { itemId: 'Outfit_001_Basic', variation: null },
        Back: null,
        Head: { itemId: 'Head_008_Basic', variation: null },
        Neck: null,
        Hand: null,
        Face: null,
    };
    liveLook = { format: 'arcanemp-look', version: 5, gear: ['GA_Outfit_001_M'], hoodUp: false, presets: { hairColour: '#000000' } };
    fakePlayer.gear.hoodUp = false;
    liveWandStyle = 'wand_default';

    const restored = await handlers.restoreStealthAppearance(fakePlayer, { immediate: true });
    assert.equal(restored, true);
    assert.ok(applyCalls.length >= 1);
    assert.equal(liveEquipped.Outfit.itemId, 'Outfit_028_Common');
    assert.equal(liveEquipped.Outfit.variation, 'var_a');
    assert.equal(liveEquipped.Back.itemId, 'Back_012_Basic');
    assert.equal(liveEquipped.Head, null);
    assert.equal(liveEquipped.Neck.itemId, 'Neck_014_Basic');
    assert.equal(liveWandStyle, 'wand_style_07');
    assert.ok(setLookCalls.length >= 1);
    assert.equal(liveLook.presets.hairColour, '#1a2b3c');
    assert.ok(hoodCalls.includes(true));

    // Regressao logs/30: Back null no snapshot aciona extractGhostGearSlotsFromLook sem ReferenceError
    let nullBackEquipped = {
        Outfit: { itemId: 'Outfit_028_Common', variation: 'var_a' },
        Back: null,
        Head: null,
        Neck: null,
        Hand: null,
        Face: null,
    };
    let nullBackLook = {
        format: 'arcanemp-look',
        version: 5,
        gender: 'male',
        gear: ['GA_Outfit_028_M', 'GA_Back_001_M'],
        hoodUp: false,
        presets: {},
    };
    const fakeNoBackPlayer = {
        id: 56,
        connected: true,
        nickname: 'StaffSemCapa',
        emit: () => {},
        inventory: { list: () => [{ itemId: 'Outfit_028_Common', variation: 'var_a', equipped: true }] },
        gear: {
            equipped: () => nullBackEquipped,
            hoodUp: false,
            setHood: () => {},
            apply: (diff, cb) => {
                for (const [slot, val] of Object.entries(diff)) {
                    nullBackEquipped[slot] = val ? (typeof val === 'string' ? { itemId: val, variation: null } : val) : null;
                }
                cb?.(null);
            },
            unequip: (slot, cb) => { nullBackEquipped[slot] = null; cb?.(null); },
        },
        getLook: () => nullBackLook,
        setLook: (lk, cb) => { nullBackLook = JSON.parse(JSON.stringify(lk)); cb?.(null); },
        wand: { style: () => 'wand_default', setStyle: (_s, cb) => cb?.(null), isEquipped: () => false, equip: () => {}, unequip: () => {} },
    };
    const noBackSnap = handlers.captureStealthAppearance(fakeNoBackPlayer, { reason: 'noclip:viccs-builder' });
    assert.equal(noBackSnap.snapshot.slots.Back, null);
    nullBackLook = { format: 'arcanemp-look', version: 5, gear: ['GA_Outfit_028_M', 'GA_Back_001_M'], hoodUp: false };
    const noBackRestored = await handlers.restoreStealthAppearance(fakeNoBackPlayer, { immediate: true });
    assert.equal(noBackRestored, true);
    assert.equal(nullBackLook.gear.includes('GA_Back_001_M'), false);
});

test('frente-f Parte 1: resolveRestoreVirtualWorld, isEphemeralCreatorWorld e shouldConvergeToSharedLondonWorld garantem convergencia em Londres', () => {
    const backdropCfg = defaultConfig.creatorBackdrop;

    // Nunca herda mundo isolado efemero (>= 10000) como destino de retorno
    assert.equal(resolveRestoreVirtualWorld(0, backdropCfg), 0);
    assert.equal(resolveRestoreVirtualWorld(10007, backdropCfg), 0);
    assert.equal(resolveRestoreVirtualWorld(10021, backdropCfg), 0);
    assert.equal(resolveRestoreVirtualWorld(20007, backdropCfg), 0);
    assert.equal(resolveRestoreVirtualWorld(-5, backdropCfg), 0);
    assert.equal(resolveRestoreVirtualWorld(Number.NaN, backdropCfg), 0);

    // Faixa efemera do creatorBackdrop = 10000..19999
    assert.equal(isEphemeralCreatorWorld(0, backdropCfg), false);
    assert.equal(isEphemeralCreatorWorld(9999, backdropCfg), false);
    assert.equal(isEphemeralCreatorWorld(10007, backdropCfg), true);
    assert.equal(isEphemeralCreatorWorld(10021, backdropCfg), true);
    assert.equal(isEphemeralCreatorWorld(19999, backdropCfg), true);
    assert.equal(isEphemeralCreatorWorld(20007, backdropCfg), false);

    // planCreatorBackdropMove sanitiza previousVirtualWorld contaminado
    const contaminatedPlan = planCreatorBackdropMove({
        currentPosition: { x: 305.65, y: -1162.27, z: 308.65 },
        currentLocation: { areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 110 },
        currentVirtualWorld: 10007,
        playerId: 7,
        backdropConfig: backdropCfg,
    });
    assert.equal(contaminatedPlan.saved.virtualWorld, 0);
    assert.equal(contaminatedPlan.creatorVirtualWorld, 10007);

    // Convergencia em Londres quando fora do creator
    assert.deepEqual(
        shouldConvergeToSharedLondonWorld({
            areaId: 'Sil_LondonDungeon_DungeonMap',
            currentVirtualWorld: 10021,
            inCreator: false,
            inPrivateStage: false,
            backdropConfig: backdropCfg,
        }),
        { shouldConverge: true, targetVirtualWorld: 0, reason: 'stale_creator_virtual_world' },
    );

    // Nao interfere durante creator ativo
    assert.equal(
        shouldConvergeToSharedLondonWorld({
            areaId: 'Sil_LondonDungeon_DungeonMap',
            currentVirtualWorld: 10021,
            inCreator: true,
            backdropConfig: backdropCfg,
        }).shouldConverge,
        false,
    );

    // Nao interfere no palco privado de Olivaras (20000+, propriedade de viccs-quests)
    assert.equal(
        shouldConvergeToSharedLondonWorld({
            areaId: 'Sil_LondonDungeon_DungeonMap',
            currentVirtualWorld: 20007,
            inCreator: false,
            backdropConfig: backdropCfg,
        }).shouldConverge,
        false,
    );

    // Nao interfere em Overland
    assert.equal(
        shouldConvergeToSharedLondonWorld({
            areaId: 'Overland',
            currentVirtualWorld: 10007,
            inCreator: false,
            backdropConfig: backdropCfg,
        }).shouldConverge,
        false,
    );
});

test('frente-f Parte 1: exitCreatorBackdrop e playerMapTravelComplete garantem liveness e convergem Aysha e Jubu para PlayerWorld compartilhado (0)', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const handlersSrc = fs.readFileSync(path.join(__dirname, '..', 'server', 'handlers.js'), 'utf8');
    assert.equal(handlersSrc.includes("events.on('playerMapTravelCompleted'"), false, 'nao deve usar evento com typo playerMapTravelCompleted');
    assert.equal(handlersSrc.includes("events.on('playerMapTravelComplete'"), true, 'deve escutar playerMapTravelComplete');

    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const logs = [];

    const makePlayer = (id, nickname, initialVw = 0, options = {}) => {
        const p = {
            id,
            nickname,
            connected: true,
            virtualWorld: initialVw,
            position: { x: 305.65, y: -1162.27, z: 308.65 },
            visibilitySelfCalls: [],
            visibilityForCalls: [],
            location: () => ({ areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 109.96 }),
            travelToMap: () => 1,
            teleport: () => 1,
            setVirtualWorld: (vw) => {
                if (options.throwOnVwEnter && vw >= 10000) {
                    throw new Error('vw_enter_failed');
                }
                p.virtualWorld = vw;
            },
            setCosmetic: () => {
                if (options.throwOnCosmetic) throw new Error('cosmetic_error');
            },
            setGearStatMultiplier: () => {
                if (options.throwOnCosmetic) throw new Error('mult_error');
            },
            setVisible: (val) => { p.visibilitySelfCalls.push(val); },
            setVisibleFor: (viewer, val) => {
                p.visibilityForCalls.push({ viewerId: viewer?.id, val });
                if (options.throwOnRestoreVisibleFor && val === null) {
                    throw new Error('visible_for_error');
                }
            },
            inventory: { list: () => [], patch: (_ops, _opts, cb) => cb?.(null, { revision: 1 }), waitForRevision: async () => true },
            emit: () => {},
        };
        return p;
    };

    const aysha = makePlayer(7, 'Aysha', 10007, { throwOnCosmetic: true });
    const jubu = makePlayer(21, 'Jubu', 0, { throwOnVwEnter: true });
    const bystander = makePlayer(33, 'Bystander', 0, { throwOnRestoreVisibleFor: true });
    const prevPM = global.PlayerManager;
    global.PlayerManager = { getAll: () => [aysha, jubu, bystander] };

    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: (p) => ({ player: p, playerId: p.id }) },
                characters: { active: () => null },
                metadata: {},
            },
            houses: null,
            viccsCore: { audit: null, auth: { isTicketBridgeConfigured: () => false }, safeImport: () => null },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: { getProfile: async () => null, getWand: async () => null },
            supabaseBridge: { isConfigured: () => false },
            config: defaultConfig,
            events: {
                on: (ev, fn) => eventMap.set(ev, fn),
                onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
                emit: () => {},
            },
            logger: {
                info: (m) => logs.push(m),
                warn: (m) => logs.push(m),
                error: (m) => logs.push(m),
            },
        });

        handlers.registerEvents();

        // Aysha entra no creator mesmo vindo com vw contaminado (10007)
        eventMap.get('client:viccs:characters:creator:opened')(aysha);
        assert.equal(aysha.virtualWorld, 10007);

        // Excecoes em setCosmetic/bystander.setVisibleFor nao podem travar restauracao de visibilidade nem vw=0
        eventMap.get('client:hmp-characters:cancelled')(aysha);
        assert.equal(aysha.virtualWorld, 0, 'Aysha deve convergir para vw=0 mesmo com previousVirtualWorld contaminado e excecoes parciais');
        assert.equal(aysha.visibilitySelfCalls.at(-1), true);
        assert.equal(jubu.visibilityForCalls.some((c) => c.viewerId === aysha.id && c.val === null), true);

        // Jubu sofre falha de vw na entrada (vwChanged=false), mas acaba em vw=10021 em Londres
        eventMap.get('client:viccs:characters:creator:opened')(jubu);
        jubu.virtualWorld = 10021;
        // hmp:character:loading deve limpar creatorBackdrop e convergir para 0
        eventMap.get('hmp:character:loading')({ session: { player: jubu } });
        assert.equal(jubu.virtualWorld, 0);

        // Mesmo sem estado de creator, playerMapTravelComplete para Londres deve convergir vw=10021 -> 0
        jubu.virtualWorld = 10021;
        eventMap.get('playerMapTravelComplete')(jubu, 253, 0, { areaId: 'Sil_LondonDungeon_DungeonMap' });
        assert.equal(jubu.virtualWorld, 0);

        // resourceStop limpa todos os criadores ativos
        eventMap.get('client:viccs:characters:creator:opened')(aysha);
        assert.equal(aysha.virtualWorld, 10007);
        const cleaned = handlers.cleanupAllCreatorBackdrops('resourceStop');
        assert.equal(cleaned, 1);
        assert.equal(aysha.virtualWorld, 0);

        // Desconexao tambem limpa estado e restaura setVisibleFor dos demais conectados
        eventMap.get('client:viccs:characters:creator:opened')(aysha);
        aysha.connected = false;
        eventMap.get('playerDisconnect')(aysha);
        assert.equal(jubu.visibilityForCalls.filter((c) => c.viewerId === aysha.id && c.val === null).length >= 2, true);
        assert.equal(aysha.virtualWorld, 0);
        assert.equal(logs.some((m) => /\[PlayerWorld\]/.test(m)), true);
    } finally {
        global.PlayerManager = prevPM;
    }
});

test('frente-f Parte 2: presets de altura (aluno/adulto), migration v8 incremental, persistencia e guarda de player.setScale', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const dbSrc = fs.readFileSync(path.join(__dirname, '..', 'server', 'database.js'), 'utf8');
    assert.ok(dbSrc.includes('version: 7'), 'migration v7 deve permanecer intacta');
    assert.ok(dbSrc.includes('version: 8'), 'migration v8 deve existir para altura');
    assert.ok(dbSrc.includes('height_preset'));
    assert.ok(dbSrc.includes('height_scale'));

    const presets = listHeightPresets(defaultConfig.heightPresets);
    assert.equal(presets.some((p) => p.id === 'aluno' && p.scale === 0.85), true);
    assert.equal(presets.some((p) => p.id === 'adulto' && p.scale === 1.0), true);
    assert.deepEqual(resolveHeightPreset('student', defaultConfig.heightPresets), { id: 'aluno', label: 'Aluno', scale: 0.85 });
    assert.deepEqual(resolveHeightPreset('adulto', defaultConfig.heightPresets), { id: 'adulto', label: 'Adulto', scale: 1.0 });
    assert.equal(resolveHeightPreset(0.2, defaultConfig.heightPresets).scale, 0.7);
    assert.equal(resolveHeightPreset(2.5, defaultConfig.heightPresets).scale, 1.25);

    const vm = buildCharacterSheetViewModel({
        character: { id: 42, name: 'Lucas' },
        profile: { full_name: 'Lucas Silva', height_preset: 'aluno', height_scale: 0.85 },
        wand: { wood: 'Sabugueiro', core: 'Pena', length: '11', flexibility: 'Firme', handle_id: 'imperial-brown-gold' },
        house: 'gryffindor',
        handles: defaultConfig.wandHandles,
        heightConfig: defaultConfig.heightPresets,
    });
    assert.equal(vm.heightPreset, 'aluno');
    assert.equal(vm.heightScale, 0.85);
    assert.equal(vm.heightLabel, 'Aluno');

    const { createHandlers } = require('../server/handlers');
    const eventMap = new Map();
    const emitted = [];
    const metadataStore = new Map();
    let storedProfile = { character_id: 42, full_name: 'Lucas', height_preset: 'adulto', height_scale: 1.0 };
    const scaleCalls = [];

    const playerWithScale = {
        id: 42,
        connected: true,
        virtualWorld: 0,
        position: { x: 305.65, y: -1162.27, z: 308.65 },
        location: () => ({ areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 0 }),
        setScale: (s) => scaleCalls.push(s),
        setVirtualWorld: (vw) => { playerWithScale.virtualWorld = vw; },
        emit: (ev, payload) => emitted.push({ ev, payload: JSON.parse(payload || '{}') }),
        inventory: { list: () => [] },
    };

    const playerWithoutScale = {
        id: 43,
        connected: true,
        virtualWorld: 0,
        location: () => ({ areaId: 'Sil_LondonDungeon_DungeonMap', yaw: 0 }),
        emit: (ev, payload) => emitted.push({ ev, payload: JSON.parse(payload || '{}') }),
        inventory: { list: () => [] },
    };

    const prevPM = global.PlayerManager;
    global.PlayerManager = { getAll: () => [playerWithScale, playerWithoutScale] };

    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                sessions: { get: (p) => ({ player: p, playerId: p.id }) },
                characters: { active: (p) => ({ id: p.id, name: `Char${p.id}` }) },
                metadata: {
                    getCharacter: async (cid, k) => metadataStore.get(`${cid}:${k}`) || null,
                    setCharacter: async (cid, k, v) => { metadataStore.set(`${cid}:${k}`, v); },
                },
            },
            houses: null,
            viccsCore: { audit: null, auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null }, safeImport: () => null },
            viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
            database: {
                getProfile: async () => storedProfile,
                getWand: async () => null,
                upsertProfile: async (_id, data) => { storedProfile = { ...storedProfile, ...data }; return storedProfile; },
                upsertWand: async (_id, data) => data,
                updateHeightPreset: async (_cid, { heightPreset, heightScale }) => {
                    storedProfile = { ...storedProfile, height_preset: heightPreset, height_scale: heightScale };
                    return storedProfile;
                },
            },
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

        // creator:opened envia heightConfig
        eventMap.get('client:viccs:characters:creator:opened')(playerWithScale);
        assert.equal(scaleCalls.at(-1), 1.0, 'creator backdrop deve manter escala 1.0');
        assert.equal(emitted.some((e) => e.ev === 'viccs:characters:creator:heightConfig' && e.payload.defaultPreset === 'adulto'), true);
        eventMap.get('client:hmp-characters:cancelled')(playerWithScale);

        // Alterar para aluno com host que suporta setScale
        await eventMap.get('client:viccs:characters:height:set')(playerWithScale, JSON.stringify({ preset: 'aluno' }));
        assert.equal(storedProfile.height_preset, 'aluno');
        assert.equal(storedProfile.height_scale, 0.85);
        assert.equal(scaleCalls.at(-1), 0.85);
        assert.equal(emitted.some((e) => e.ev === 'viccs:characters:height:result' && e.payload.applied === true && e.payload.scale === 0.85), true);

        // Reaplicacao automatica no spawn/character:loaded
        scaleCalls.length = 0;
        await eventMap.get('hmp:character:loaded')({ session: { player: playerWithScale, playerId: 42 }, character: { id: 42, name: 'Lucas' } });
        assert.equal(scaleCalls.includes(0.85), true, 'deve reaplicar altura salva no character:loaded');

        // Sem player.setScale nativo -> persiste sem crash e informa native_setScale_unavailable
        const noScaleRes = await handlers.setCharacterHeightPreset(playerWithoutScale, 'aluno');
        assert.equal(noScaleRes.ok, true);
        assert.equal(noScaleRes.applied, false);
        assert.equal(noScaleRes.applyReason, 'native_setScale_unavailable');
        assert.equal(metadataStore.get('43:viccs:heightPreset').scale, 0.85);

        // Regressao QA #35: null / '' / false NAO podem virar 0 ou 0.7 sobrescrevendo aluno (0.85)
        for (const badOverride of [
            { height_scale: null },
            { height_scale: '' },
            { height_scale: '   ' },
            { height_scale: false },
            { height_preset: '', height_scale: '' },
            { height_preset: null, height_scale: null },
        ]) {
            const kept = await handlers.readCharacterHeightPreset(42, badOverride);
            assert.deepEqual(kept, { id: 'aluno', label: 'Aluno', scale: 0.85 });
        }

        // Database upsertProfile e updateHeightPreset tambem tratam null/''/false como ausentes (COALESCE preserva 0.85)
        const { createDatabase } = require('../server/database');
        const dbCalls = [];
        const db = createDatabase({
            mysql: {
                query: async (sql, params) => { dbCalls.push({ op: 'query', sql, params }); return []; },
                update: async (sql, params) => { dbCalls.push({ op: 'update', sql, params }); return 1; },
                single: async () => ({ character_id: 42, height_preset: 'aluno', height_scale: 0.85 }),
                migrate: async () => {},
            },
            logger: { info: () => {}, warn: () => {}, error: () => {} },
        });
        for (const badScale of [null, '', '   ', false, undefined, 0, -1]) {
            dbCalls.length = 0;
            await db.upsertProfile(42, { heightPreset: '', heightScale: badScale });
            const q = dbCalls.find((c) => c.op === 'query');
            // Insert params indices 8,9 e ON DUPLICATE params indices 20,21
            assert.equal(q.params[8], null, `insert heightPreset deve ser null para ${String(badScale)}`);
            assert.equal(q.params[9], null, `insert heightScale deve ser null para ${String(badScale)}`);
            assert.equal(q.params[20], null, `update heightPreset deve ser null para ${String(badScale)}`);
            assert.equal(q.params[21], null, `update heightScale deve ser null para ${String(badScale)}`);
        }
        dbCalls.length = 0;
        await db.updateHeightPreset(42, { heightPreset: '', heightScale: null });
        assert.equal(dbCalls.filter((c) => c.op === 'update').length, 0, 'updateHeightPreset com preset/scale vazios nao deve sobrescrever');
        await db.updateHeightPreset(42, { heightPreset: 'aluno', heightScale: '' });
        const upd = dbCalls.find((c) => c.op === 'update');
        assert.equal(upd.params[0], 'aluno');
        assert.equal(upd.params[1], null);
    } finally {
        global.PlayerManager = prevPM;
    }
});

test('estúdio de personagem oculta seletor de modelo de varinha e bloqueia wand:setStyle após concluir Olivaras', () => {
    const fsLocal = require('node:fs');
    const pathLocal = require('node:path');
    const clientSrc = fsLocal.readFileSync(pathLocal.join(__dirname, '..', 'client', 'main.js'), 'utf8');
    const uiAppSrc = fsLocal.readFileSync(pathLocal.join(__dirname, '..', 'ui', 'app.js'), 'utf8');
    const uiHtmlSrc = fsLocal.readFileSync(pathLocal.join(__dirname, '..', 'ui', 'index.html'), 'utf8');

    assert.match(clientSrc, /sheetWandLocked\s*=\s*Boolean\(data\?\.ingameWand\?\.ollivandersCompletedAt\)/);
    assert.match(clientSrc, /if\s*\(sheetWandLocked\)\s*return;/);
    assert.match(clientSrc, /locked:\s*sheetWandLocked/);
    assert.match(uiHtmlSrc, /id="wand-styles-locked-note"/);
    assert.match(uiAppSrc, /function isWandAppearanceLocked\(\)/);
    assert.match(uiAppSrc, /if \(isWandAppearanceLocked\(\)\) \{\s*wandStylesBox\.classList\.add\('hidden'\)/);
    assert.match(uiAppSrc, /if \(isWandAppearanceLocked\(\)\) return;/);
    assert.match(uiAppSrc, /renderWandStyles\(\);/);
});
