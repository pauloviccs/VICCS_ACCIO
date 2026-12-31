// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Creator Exit Diagnostics & Height Onboarding Tests
// Arquivo: test/creator-exit-height.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const defaultConfig = require('../config/default.json');
const { createHandlers } = require('../server/handlers');

function createBaseHarness({ players = [], activeCharByPlayerId = new Map(), dbOverrides = {}, metadataStore = new Map(), creatorBackdropOverride = null } = {}) {
    const eventMap = new Map();
    const emittedEvents = [];
    const logs = { info: [], warn: [], error: [] };

    const prevPM = global.PlayerManager;
    global.PlayerManager = {
        getAll: () => players.slice(),
        getById: (id) => players.find((p) => Number(p.id) === Number(id)) || null,
    };

    const database = {
        getProfile: async () => null,
        getWand: async () => null,
        upsertProfile: async (charId, data) => ({ character_id: charId, ...data }),
        upsertWand: async (charId, data) => ({ character_id: charId, ...data }),
        updateRobesState: async () => ({}),
        updateSortingResult: async () => ({}),
        updateHeightPreset: async () => ({}),
        markIntroCompleted: async () => {},
        ...dbOverrides,
    };

    const handlers = createHandlers({
        hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
        core: {
            sessions: {
                get: (p) => (p ? { player: p, playerId: p.id } : null),
            },
            characters: {
                active: (p) => (p ? activeCharByPlayerId.get(p.id) || null : null),
            },
            metadata: {
                getCharacter: async (cid, key) => metadataStore.get(`${cid}:${key}`) || null,
                setCharacter: async (cid, key, val) => {
                    metadataStore.set(`${cid}:${key}`, val);
                    return true;
                },
            },
        },
        houses: null,
        viccsCore: {
            audit: { record: async () => true },
            auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null },
            ecosystem: { getApi: () => null },
            locations: { load: () => ({}) },
        },
        viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
        database,
        supabaseBridge: { isConfigured: () => false },
        config: {
            ...defaultConfig,
            creatorBackdrop: { ...defaultConfig.creatorBackdrop, ...(creatorBackdropOverride || {}), enabled: true },
            featureToggles: {
                ...defaultConfig.featureToggles,
                requireCreationCode: false,
                requireWhitelistVerification: false,
            },
        },
        events: {
            on: (ev, fn) => eventMap.set(ev, fn),
            onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
            emit: (ev, payload) => emittedEvents.push({ ev, payload }),
        },
        logger: {
            info: (m) => logs.info.push(String(m)),
            warn: (m) => logs.warn.push(String(m)),
            error: (m) => logs.error.push(String(m)),
        },
    });
    handlers.registerEvents();

    return {
        handlers,
        eventMap,
        emittedEvents,
        logs,
        restore: () => {
            global.PlayerManager = prevPM;
        },
    };
}

function makeStrictHostPlayer(id, { position = { x: 100, y: 200, z: 300 }, areaId = 'Overland', virtualWorld = 0, includeSetScale = false } = {}) {
    const clientEmits = [];
    const calls = {
        setVisible: [],
        setVisibleFor: [],
        setVirtualWorld: [],
        travelToMap: [],
        teleport: [],
        setCosmetic: [],
        setGearStatMultiplier: [],
        setScale: [],
    };
    const player = {
        id,
        nickname: `Player${id}`,
        connected: true,
        virtualWorld,
        position: { ...position },
        location: () => ({ areaId, ...player.position, yaw: 0 }),
        emit: (ev, raw) => clientEmits.push({
            ev,
            payload: typeof raw === 'string' ? JSON.parse(raw) : raw,
        }),
        setVisible: (visible) => {
            // Contrato real do ArcaneMPServer.exe 1.19.3: boolean estrito (rejeita null!)
            if (typeof visible !== 'boolean') {
                throw new TypeError('setVisible requires a boolean');
            }
            calls.setVisible.push(visible);
        },
        setVisibleFor: (viewer, visible) => {
            if (visible !== null && typeof visible !== 'boolean') {
                throw new TypeError('setVisibleFor(viewer, visible) takes a Player and a boolean or null');
            }
            calls.setVisibleFor.push({ viewerId: viewer?.id, visible });
        },
        setVirtualWorld: (vw) => {
            player.virtualWorld = vw;
            calls.setVirtualWorld.push(vw);
        },
        travelToMap: (map, opts) => {
            calls.travelToMap.push({ map, opts });
        },
        teleport: (x, y, z, opts) => {
            calls.teleport.push({ x, y, z, opts });
        },
        setCosmetic: (slot, val) => {
            calls.setCosmetic.push({ slot, val });
        },
        setGearStatMultiplier: (val) => {
            calls.setGearStatMultiplier.push(val);
        },
        inventory: {
            list: () => [],
            patch: (_ops, _opts, cb) => cb(null, { revision: 1 }),
            replace: (_rows, cb) => cb(null, { revision: 2 }),
            waitForRevision: async () => true,
        },
        gear: {
            equipped: () => ({}),
            apply: (_map, cb) => cb(null, { ok: true }),
        },
        clientEmits,
        calls,
    };
    if (includeSetScale) {
        player.setScale = (scale) => {
            calls.setScale.push(scale);
        };
    }
    return player;
}

test('Parte P: reproduz logs/54 (player=4 solo, cancelled) com mock estrito de setVisible(boolean) e fecha com errors=0', () => {
    const testeF = makeStrictHostPlayer(4, { areaId: 'Overland', virtualWorld: 0 });
    const h = createBaseHarness({ players: [testeF] });

    try {
        h.eventMap.get('client:viccs:characters:creator:opened')(testeF);
        assert.equal(testeF.virtualWorld, 10004);
        assert.deepEqual(testeF.calls.setVisible, [false]);

        h.eventMap.get('client:hmp-characters:cancelled')(testeF);

        assert.deepEqual(testeF.calls.setVisible, [false, true], 'exitCreatorBackdrop deve restaurar visibilidade com true (boolean), nunca null');
        assert.equal(testeF.virtualWorld, 0);
        assert.equal(h.logs.warn.length, 0, `Nao deve haver erro silencioso ou warning: ${h.logs.warn.join(' | ')}`);

        const exitLog = h.logs.info.find((l) => /creator exit player=4/.test(l));
        assert.ok(exitLog, 'Deve registrar log resumo de exitCreatorBackdrop');
        assert.match(exitLog, /reason=cancelled/);
        assert.match(exitLog, /vw 10004 -> 0/);
        assert.match(exitLog, /errors=0/);
        assert.match(exitLog, /restoreSelfVisible/);
        assert.match(exitLog, /restoreVirtualWorld:10004->0/);
        assert.match(exitLog, /failed=\[none\]/);
    } finally {
        h.restore();
    }
});

test('Parte P: cada etapa que falha em exitCreatorBackdrop loga step e message exatos sem silenciar erros e mantém liveness', async () => {
    const creator = makeStrictHostPlayer(4, {
        areaId: 'Overland',
        position: { x: 10, y: 20, z: 30 },
        virtualWorld: 0,
    });
    const bystander = makeStrictHostPlayer(9, { areaId: 'Overland', virtualWorld: 0 });
    const activeChar = new Map([[4, { id: 40, name: 'Teste F' }]]);
    const h = createBaseHarness({
        players: [creator, bystander],
        activeCharByPlayerId: activeChar,
        // Força cenário cross-map legado para exercitar falha de restorePosition:travelToMap
        creatorBackdropOverride: {
            map: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
            areaId: 'Sil_LondonDungeon_DungeonMap',
            x: 305.65,
            y: -1162.27,
            z: 308.65,
            yaw: 109.96,
        },
    });

    try {
        h.eventMap.get('client:viccs:characters:creator:opened')(creator);

        // Injeta falhas em TODAS as etapas de saída para provar observabilidade total + liveness
        creator.setCosmetic = (slot) => {
            if (slot === 'creator_outfit') throw new Error('cosmetic_boom_outfit');
        };
        creator.setGearStatMultiplier = () => {
            throw new Error('multiplier_boom');
        };
        creator.inventory.replace = (_rows, cb) => cb(new Error('inv_replace_boom'));
        bystander.setVisibleFor = (_viewer, val) => {
            if (val === null) throw new Error('visible_for_boom');
        };
        creator.setVisible = (val) => {
            if (val === true) throw new Error('self_visible_boom');
        };
        creator.setVirtualWorld = () => {
            throw new Error('vw_restore_boom');
        };
        creator.travelToMap = () => {
            throw new Error('travel_restore_boom');
        };

        h.eventMap.get('client:hmp-characters:cancelled')(creator);
        await new Promise((r) => setTimeout(r, 20));

        const allWarns = h.logs.warn.join('\n');
        const expectedFailures = [
            ['clearCosmetics:creator_outfit', 'cosmetic_boom_outfit'],
            ['clearCosmetics:gearStatMultiplier', 'multiplier_boom'],
            ['restoreVisibleFor:9', 'visible_for_boom'],
            ['restoreSelfVisible', 'self_visible_boom'],
            ['restoreVirtualWorld:10004->0', 'vw_restore_boom'],
            ['restorePosition:travelToMap:/Game/Levels/Overland/Overland', 'travel_restore_boom'],
            ['restoreInventory:async', 'inventory.replace_returned_null'],
        ];
        for (const [step, msg] of expectedFailures) {
            assert.match(allWarns, new RegExp(step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Etapa faltando no log: ${step}`);
            assert.match(allWarns, new RegExp(msg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Causa faltando no log: ${msg}`);
        }

        const exitLog = h.logs.info.find((l) => /creator exit player=4/.test(l));
        assert.ok(exitLog);
        assert.match(exitLog, /errors=6/);
        assert.match(exitLog, /clearCosmetics:creator_outfit:cosmetic_boom_outfit/);
        assert.match(exitLog, /restoreSelfVisible:self_visible_boom/);
    } finally {
        h.restore();
    }
});

test('Parte P: cleanupAllCreatorBackdrops e disconnect nunca engolem erros em silêncio', async () => {
    const p1 = makeStrictHostPlayer(11, { areaId: 'Overland', virtualWorld: 0 });
    const p2 = makeStrictHostPlayer(12, { areaId: 'Overland', virtualWorld: 0 });
    const activeChar = new Map([[11, { id: 110, name: 'Bruxo Onze' }]]);
    const h = createBaseHarness({
        players: [p1, p2],
        activeCharByPlayerId: activeChar,
    });

    try {
        h.eventMap.get('client:viccs:characters:creator:opened')(p1);
        h.eventMap.get('client:viccs:characters:creator:opened')(p2);

        const cleaned = h.handlers.cleanupAllCreatorBackdrops('resourceStop');
        assert.equal(cleaned, 2);
        assert.ok(h.logs.info.some((l) => /creator cleanup summary reason=resourceStop total=2 cleaned=2 failed=0/.test(l)));
        assert.deepEqual(p1.calls.setVisible, [false, true]);
        assert.deepEqual(p2.calls.setVisible, [false, true]);

        // Disconnect também limpa sem erro silencioso
        h.eventMap.get('client:viccs:characters:creator:opened')(p2);
        p2.connected = false;
        h.eventMap.get('playerDisconnect')(p2);
        assert.ok(h.logs.info.some((l) => /creator exit player=12 .* reason=disconnect .* errors=0/.test(l)));

        // Cancelamento com personagem ativo restaura visibilidade com true (boolean)
        h.eventMap.get('client:viccs:characters:creator:opened')(p1);
        h.eventMap.get('client:hmp-characters:cancelled')(p1);
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(p1.calls.setVisible.at(-1), true);
    } finally {
        h.restore();
    }
});

test('Parte P: falha em clearCreatorWardrobeCosmetics durante hmp:character:created é logada explicitamente', async () => {
    const p = makeStrictHostPlayer(21, { areaId: 'Overland', virtualWorld: 0 });
    const h = createBaseHarness({ players: [p] });

    try {
        p.setCosmetic = (slot) => {
            if (slot === 'creator_head') throw new Error('head_cosmetic_clear_failed');
        };
        await h.eventMap.get('hmp:character:created')({
            session: { player: p, playerId: p.id },
            character: { id: 210, name: 'Nova Bruxa' },
        });
        assert.ok(
            h.logs.warn.some((w) => /creator created step error .* step=clearCosmetics:creator_head message=head_cosmetic_clear_failed/.test(w)),
            `Esperava log explícito em hmp:character:created, obtido: ${h.logs.warn.join(' | ')}`,
        );
    } finally {
        h.restore();
    }
});

test('Parte O: criação -> spawn abre seletor de altura uma vez, informa ausência real de player.setScale e persiste DB v8', async () => {
    const savedDb = [];
    const metadataStore = new Map();
    const p = makeStrictHostPlayer(31, { areaId: 'Sil_LondonDungeon_DungeonMap', virtualWorld: 0, includeSetScale: false });
    const char = { id: 310, name: 'Helena Nova' };
    const activeChar = new Map([[31, char]]);
    const h = createBaseHarness({
        players: [p],
        activeCharByPlayerId: activeChar,
        metadataStore,
        dbOverrides: {
            getProfile: async () => ({
                character_id: 310,
                full_name: 'Helena Nova',
                house: null,
                intro_completed: 0,
                robes_house: 'unaffiliated',
                robes_applied: 1,
                height_preset: savedDb.at(-1)?.heightPreset || 'adulto',
                height_scale: savedDb.at(-1)?.heightScale || 1.0,
            }),
            updateHeightPreset: async (cid, data) => {
                savedDb.push({ cid, ...data });
                return { character_id: cid, height_preset: data.heightPreset, height_scale: data.heightScale };
            },
        },
    });

    try {
        // 1. Creator opened continua emitindo heightConfig para compatibilidade
        h.eventMap.get('client:viccs:characters:creator:opened')(p);
        const cfgEvt = p.clientEmits.find((e) => e.ev === 'viccs:characters:creator:heightConfig');
        assert.ok(cfgEvt);
        assert.equal(cfgEvt.payload.presets.some((x) => x.id === 'aluno' && x.scale === 0.85), true);
        assert.equal(cfgEvt.payload.presets.some((x) => x.id === 'adulto' && x.scale === 1.0), true);

        // 2. hmp:character:created agenda etapa de altura
        await h.eventMap.get('hmp:character:created')({
            session: { player: p, playerId: p.id },
            character: char,
        });

        // 3. Primeiro spawn abre o seletor de altura automaticamente com hostSupportsSetScale=false
        h.eventMap.get('hmp:spawn:complete')({
            session: { player: p, playerId: p.id },
            character: char,
            location: { areaId: 'Sil_LondonDungeon_DungeonMap' },
        });
        await new Promise((r) => setTimeout(r, 30));

        const openEvts = p.clientEmits.filter((e) => e.ev === 'viccs:characters:height:open');
        assert.equal(openEvts.length, 1);
        assert.equal(openEvts[0].payload.hostSupportsSetScale, false);
        assert.equal(openEvts[0].payload.characterId, 310);

        // 4. Escolha "aluno" (0.85x) persiste em DB v8 + metadata chosenAt e reporta honestamente native_setScale_unavailable
        await h.eventMap.get('client:viccs:characters:height:set')(p, JSON.stringify({ preset: 'aluno' }));
        assert.equal(savedDb.length, 1);
        assert.deepEqual(savedDb[0], { cid: 310, heightPreset: 'aluno', heightScale: 0.85 });
        assert.ok(metadataStore.get('310:viccs:heightPreset')?.chosenAt);

        const resEvt = p.clientEmits.find((e) => e.ev === 'viccs:characters:height:result');
        assert.ok(resEvt);
        assert.equal(resEvt.payload.ok, true);
        assert.equal(resEvt.payload.preset, 'aluno');
        assert.equal(resEvt.payload.scale, 0.85);
        assert.equal(resEvt.payload.applied, false);
        assert.equal(resEvt.payload.applyReason, 'native_setScale_unavailable');

        // 5. Novo spawn não reabre seletor (liveness: sem loop de onboarding)
        h.eventMap.get('hmp:spawn:complete')({
            session: { player: p, playerId: p.id },
            character: char,
            location: { areaId: 'Sil_LondonDungeon_DungeonMap' },
        });
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(p.clientEmits.filter((e) => e.ev === 'viccs:characters:height:open').length, 1);
    } finally {
        h.restore();
    }
});

test('Parte O: quando player.setScale existe no servidor, aplica 0.85x no save e no próximo spawn (e trata erro honestamente)', async () => {
    const savedDb = [];
    const p = makeStrictHostPlayer(41, { areaId: 'Overland', virtualWorld: 0, includeSetScale: true });
    const char = { id: 410, name: 'Lucas Alto' };
    const h = createBaseHarness({
        players: [p],
        activeCharByPlayerId: new Map([[41, char]]),
        dbOverrides: {
            getProfile: async () => ({
                character_id: 410,
                full_name: 'Lucas Alto',
                height_preset: savedDb.at(-1)?.heightPreset || 'adulto',
                height_scale: savedDb.at(-1)?.heightScale || 1.0,
            }),
            updateHeightPreset: async (cid, data) => {
                savedDb.push({ cid, ...data });
                return { character_id: cid, ...data };
            },
        },
    });

    try {
        await h.handlers.openHeightPickerForPlayer(p, { isOnboarding: true });
        const openEvt = p.clientEmits.find((e) => e.ev === 'viccs:characters:height:open');
        assert.equal(openEvt.payload.hostSupportsSetScale, true);

        const okRes = await h.handlers.setCharacterHeightPreset(p, 'aluno');
        assert.equal(okRes.applied, true);
        assert.equal(okRes.applyReason, 'ok');
        assert.deepEqual(p.calls.setScale, [0.85]);

        // Se setScale lançar erro no host, não quebra e retorna setScale_error honesto
        p.setScale = () => { throw new Error('scale_rejected'); };
        const errRes = await h.handlers.setCharacterHeightPreset(p, 'adulto');
        assert.equal(errRes.ok, true);
        assert.equal(errRes.persistedDb, true);
        assert.equal(errRes.applied, false);
        assert.equal(errRes.applyReason, 'setScale_error');
        assert.ok(h.logs.warn.some((w) => /scale_rejected/.test(w)));
    } finally {
        h.restore();
    }
});

test('Parte O: criação com viagem para Londres adia seletor até playerMapTravelComplete e fecha no closed', async () => {
    const p = makeStrictHostPlayer(51, { areaId: 'Overland', virtualWorld: 0, includeSetScale: false });
    const char = { id: 510, name: 'Iris Viagem' };
    const eventMap = new Map();
    const prevPM = global.PlayerManager;
    global.PlayerManager = { getAll: () => [p], getById: () => p };

    const handlers = createHandlers({
        hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
        core: {
            sessions: { get: () => ({ player: p, playerId: 51 }) },
            characters: { active: () => char },
            metadata: { getCharacter: async () => null, setCharacter: async () => true },
        },
        houses: null,
        viccsCore: {
            audit: { record: async () => true },
            auth: { isTicketBridgeConfigured: () => false, getVerifiedSession: () => null },
            ecosystem: {
                getApi: (name) => (name === 'viccs-quests'
                    ? {
                        quests: {
                            shouldDeferSorting: async () => true,
                            isJourneyCompleted: async () => false,
                            getLondonSpawn: () => ({
                                map: '/Sil_LondonDungeon/Maps/Sil_LondonDungeon_DungeonMap',
                                areaId: 'Sil_LondonDungeon_DungeonMap',
                                position: { x: 3686, y: 5043, z: 206 },
                                yaw: -20,
                                virtualWorld: 0,
                            }),
                        },
                    }
                    : null),
            },
            locations: { load: () => ({}) },
        },
        viccsUi: { fade: async () => true, notify: () => {}, audioCue: () => {} },
        database: {
            getProfile: async () => ({ character_id: 510, full_name: 'Iris Viagem', house: null, intro_completed: 0, robes_house: 'unaffiliated', robes_applied: 1 }),
            getWand: async () => null,
            upsertProfile: async (cid, d) => ({ character_id: cid, ...d }),
            upsertWand: async (cid, d) => ({ character_id: cid, ...d }),
            updateRobesState: async () => ({}),
            updateSortingResult: async () => ({}),
            updateHeightPreset: async () => ({}),
            markIntroCompleted: async () => {},
        },
        supabaseBridge: { isConfigured: () => false },
        config: {
            ...defaultConfig,
            featureToggles: { ...defaultConfig.featureToggles, requireCreationCode: false, requireWhitelistVerification: false },
        },
        events: {
            on: (ev, fn) => eventMap.set(ev, fn),
            onClient: (ev, fn) => eventMap.set(`client:${ev}`, fn),
            emit: () => {},
        },
        logger: { info: () => {}, warn: () => {}, error: () => {} },
    });
    handlers.registerEvents();

    try {
        await eventMap.get('hmp:character:created')({ session: { player: p, playerId: 51 }, character: char });
        eventMap.get('hmp:spawn:complete')({ session: { player: p, playerId: 51 }, character: char, location: { areaId: 'Overland' } });
        await new Promise((r) => setTimeout(r, 30));

        assert.equal(p.calls.travelToMap.length, 1);
        assert.equal(p.clientEmits.filter((e) => e.ev === 'viccs:characters:height:open').length, 0, 'Não deve abrir overlay antes da chegada em Londres');

        eventMap.get('playerMapTravelComplete')(p, 10, 0, { areaId: 'Sil_LondonDungeon_DungeonMap' });
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(p.clientEmits.filter((e) => e.ev === 'viccs:characters:height:open').length, 1, 'Deve abrir overlay ao concluir chegada em Londres');

        eventMap.get('client:viccs:characters:height:closed')(p, JSON.stringify({ reason: 'skipped' }));
        eventMap.get('playerMapTravelComplete')(p, 11, 0, { areaId: 'Sil_LondonDungeon_DungeonMap' });
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(p.clientEmits.filter((e) => e.ev === 'viccs:characters:height:open').length, 1, 'Não deve reabrir após fechamento');
    } finally {
        global.PlayerManager = prevPM;
    }
});

test('Parte O: UI ui/height e client/main aplicam silhouette readability, progressive disclosure e cleanup de controles', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'ui', 'height', 'index.html'), 'utf8');
    const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'height', 'app.js'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, '..', 'ui', 'height', 'styles.css'), 'utf8');
    const client = fs.readFileSync(path.join(__dirname, '..', 'client', 'main.js'), 'utf8');
    const sheetApp = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8');

    // Silhouette readability
    assert.match(js, /createSilhouetteSvg/);
    assert.match(js, /ruler-mark/);
    assert.match(css, /transform-origin:\s*bottom center/);
    assert.match(css, /align-items:\s*flex-end/);

    // Progressive disclosure + aviso honesto do host
    assert.match(html, /<details[^>]*id="tech-details"/);
    assert.match(html, /player\.setScale/);
    assert.match(js, /native_setScale_unavailable/);
    assert.match(js, /setScale_error/);
    assert.match(sheetApp, /setScale_error/);

    // Liveness no client/main.js
    assert.match(client, /HEIGHT_URL\s*=\s*'fw:\/\/resources\/viccs-characters\/ui\/height\/index\.html'/);
    assert.match(client, /closeHeightPicker\(\);/);
    assert.match(client, /viccs:characters:height:closed/);
    assert.match(client, /heightView >= 0\) Web\.destroyView\(heightView\)/);
});

test('stealth appearance capture/restore usa player.wand.equipped() e nunca isEquipped()', async () => {
    const equippedById = new Map([[81, true], [82, false]]);
    const wandCalls = [];
    const makeWandPlayer = (id) => ({
        id,
        nickname: `WandUser${id}`,
        connected: true,
        virtualWorld: 0,
        position: { x: 0, y: 0, z: 0 },
        location: () => ({ areaId: 'Overland', x: 0, y: 0, z: 0, yaw: 0 }),
        inventory: { list: () => [] },
        gear: { equipped: () => ({}) },
        look: () => null,
        wand: {
            style: () => 'wand_01',
            equipped: () => {
                wandCalls.push({ id, op: 'equipped' });
                return equippedById.get(id);
            },
            get isEquipped() {
                throw new Error('player.wand.isEquipped não existe no ArcaneMPServer 1.19.3');
            },
            equip: () => {
                wandCalls.push({ id, op: 'equip' });
                equippedById.set(id, true);
            },
            unequip: () => {
                wandCalls.push({ id, op: 'unequip' });
                equippedById.set(id, false);
            },
        },
        emit: () => {},
    });

    const p1 = makeWandPlayer(81);
    const p2 = makeWandPlayer(82);
    const charMap = new Map([
        [81, { id: 810, name: 'Ana' }],
        [82, { id: 820, name: 'Bia' }],
    ]);
    const h = createBaseHarness({
        players: [p1, p2],
        activeCharByPlayerId: charMap,
        dbOverrides: { getWand: async () => ({ ollivanders_completed_at: '2026-12-01T00:00:00Z' }) },
    });
    try {
        // Caso 1: capturou sacada (true), mudou para false -> restore deve chamar equip()
        const snap1 = h.handlers.captureStealthAppearance(p1, { reason: 'test-draw' });
        assert.equal(snap1.wandEquipped, true);
        equippedById.set(81, false);
        await h.handlers.restoreStealthAppearance(p1, { immediate: true });
        assert.equal(equippedById.get(81), true);
        assert.ok(wandCalls.some((c) => c.id === 81 && c.op === 'equip'));

        // Caso 2: capturou guardada (false), mudou para true -> restore deve chamar unequip()
        const snap2 = h.handlers.captureStealthAppearance(p2, { reason: 'test-stow' });
        assert.equal(snap2.wandEquipped, false);
        equippedById.set(82, true);
        await h.handlers.restoreStealthAppearance(p2, { immediate: true });
        assert.equal(equippedById.get(82), false);
        assert.ok(wandCalls.some((c) => c.id === 82 && c.op === 'unequip'));
    } finally {
        h.restore();
    }
});
