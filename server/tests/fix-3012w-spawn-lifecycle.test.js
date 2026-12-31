'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SERVER_ROOT = path.resolve(__dirname, '..');
const LOCATIONS_PATH = path.join(SERVER_ROOT, 'data', 'viccs-locations.json');
const UI_MAIN_PATH = path.join(SERVER_ROOT, 'resources', 'viccs-ui', 'server', 'main.js');
const defaultInventoryGridConfig = require('../resources/viccs-ui/config/inventory-grid.default.json');
const { buildOnboardingSeed } = require('../resources/viccs-quests/server/quest-editor-service');
const { createInventoryGridService } = require('../resources/viccs-ui/server/inventory-grid-service');
const { createHandlers } = require('../resources/viccs-characters/server/handlers');

function createVaultTestHarness({
    items = [],
    safePins = [],
    placements = {},
    bonusRows = 0,
    bonusWeightKg = 0,
    nativePatchImpl = null,
    nativeWaitImpl = null,
    customRemoveImpl = null,
    customAddImpl = null,
    gridConfigOverride = null,
} = {}) {
    const emitted = [];
    const savedLayouts = [];
    const nativeSaves = [];
    const waitedRevisions = [];
    const patchCalls = [];
    let currentItems = items.map((it) => ({ ...it, metadata: it.metadata ? { ...it.metadata } : undefined }));
    let layoutState = {
        characterId: 42,
        bonusRows,
        bonusWeightKg,
        placements: { ...placements },
        safePins: [...safePins],
    };

    const player = {
        id: 7,
        connected: true,
        nickname: 'BruxoTeste',
        house: 'gryffindor',
        emit(event, data) {
            emitted.push({ event, data });
        },
        inventory: {
            revision: 10,
            patch(ops, opts, cb) {
                patchCalls.push({ ops, opts });
                if (nativePatchImpl) {
                    return nativePatchImpl(ops, opts, cb);
                }
                player.inventory.revision += 1;
                cb(null, { revision: player.inventory.revision });
            },
            waitForRevision(rev) {
                waitedRevisions.push(rev);
                if (nativeWaitImpl) return nativeWaitImpl(rev);
                return Promise.resolve({ revision: rev, applyErrors: [] });
            },
        },
    };

    const invApi = {
        inventory: {
            get: async () => ({ items: currentItems }),
            remove: async (_p, name, qty, opts) => {
                if (customRemoveImpl) return customRemoveImpl(name, qty, opts);
                const idx = currentItems.findIndex((it) => it.source !== 'native' && it.name === name);
                if (idx < 0) return 0;
                const avail = Number(currentItems[idx].amount ?? currentItems[idx].count ?? 0);
                if (avail < qty) return 0;
                if (avail === qty) currentItems.splice(idx, 1);
                else currentItems[idx].amount = avail - qty;
                return qty;
            },
            add: async (_p, name, qty, opts) => {
                if (customAddImpl) return customAddImpl(name, qty, opts);
                const existing = currentItems.find((it) => it.source !== 'native' && it.name === name);
                if (existing) {
                    existing.amount = Number(existing.amount || 0) + qty;
                } else {
                    currentItems.push({
                        source: 'custom',
                        name,
                        label: name,
                        amount: qty,
                        metadata: opts?.metadata || {},
                    });
                }
                return qty;
            },
        },
        native: {
            save: async (p, ch) => {
                nativeSaves.push({ playerId: p.id, charId: ch.id });
            },
        },
    };

    const db = {
        getInventoryLayout: async () => ({
            ...layoutState,
            placements: { ...layoutState.placements },
            safePins: [...layoutState.safePins],
        }),
        saveInventoryLayout: async (_cid, patch) => {
            savedLayouts.push(patch);
            layoutState = { ...layoutState, ...patch };
        },
    };

    const service = createInventoryGridService({
        defaultConfig: gridConfigOverride || defaultInventoryGridConfig,
        getDatabase: () => db,
        getInventoryApi: () => invApi,
        getCoreApi: () => ({ characters: { active: () => ({ id: 42, name: 'Alvo Teste' }) } }),
        logger: { info() {}, warn() {}, error() {} },
    });

    return {
        service,
        player,
        emitted,
        savedLayouts,
        nativeSaves,
        waitedRevisions,
        patchCalls,
        getItems: () => currentItems,
        setItems: (next) => { currentItems = next; },
    };
}

test('viccs-locations.json is UTF-8 without BOM and updates spawns.londonDiagonAlley', () => {
    const rawBuf = fs.readFileSync(LOCATIONS_PATH);
    const hasBom = rawBuf.length >= 3 && rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf;
    assert.equal(hasBom, false, 'viccs-locations.json must not have UTF-8 BOM');

    const data = JSON.parse(rawBuf.toString('utf8'));
    const spawn = data.spawns.londonDiagonAlley;
    assert.deepEqual(spawn.position, { x: 244.48, y: -561.85, z: 302.82 });
    assert.equal(spawn.yaw, 99.42);
    assert.equal(spawn.areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(spawn.regionId, 'Hogwarts');
    assert.equal(spawn.virtualWorld, 0);
    assert.deepEqual(spawn.camera, {
        position: { x: 216.38, y: -888.39, z: 356.28 },
        rotation: { pitch: -5.63, yaw: 99.4, roll: 0.03 },
    });
});

test('quest-editor-service onboarding seed fallback uses new Diagon Alley spawn coordinates', () => {
    const seed = buildOnboardingSeed({}, null);
    assert.equal(seed.marker.x, 244.48);
    assert.equal(seed.marker.y, -561.85);
    assert.equal(seed.marker.z, 302.82);
    assert.equal(seed.steps[0].marker.x, 244.48);
    assert.equal(seed.steps[0].marker.y, -561.85);
    assert.equal(seed.steps[0].marker.z, 302.82);
});

test('vault bridge lists sanitized items and enforces pin/equipped/strict-revision invariants on remove', async () => {
    const harness = createVaultTestHarness({
        items: [
            {
                source: 'native',
                itemId: 'WoundCleaning',
                name: 'native:wiggenweld_potion',
                label: 'Poção Wiggenweld',
                variation: '',
                amount: 3,
                category: 'Poções',
                metadata: { batch: 'A1' },
            },
            {
                source: 'custom',
                name: 'quest_letter',
                label: 'Carta de Hogwarts',
                amount: 1,
                category: 'Missão',
                metadata: { quest: true },
            },
            {
                source: 'native',
                itemId: 'Mount_Broom_Comet',
                name: 'Mount_Broom_Comet',
                label: 'Cometa',
                holder: 'ActiveBroom',
                amount: 1,
                equipped: true,
            },
            {
                source: 'custom',
                name: 'pinned_amulet',
                label: 'Amuleto Seguro',
                amount: 1,
                slot: 1,
            },
        ],
        safePins: ['c:pinned_amulet:1'],
    });

    const list = await harness.service.listItemsForVault(harness.player);
    assert.equal(list.length, 4);
    for (const entry of list) {
        for (const field of ['key', 'source', 'itemId', 'name', 'label', 'variation', 'quantity', 'category', 'icon', 'metadata', 'isPinned', 'equipped', 'isQuest']) {
            assert.ok(field in entry, `missing field ${field}`);
        }
    }
    const questItem = list.find((it) => it.name === 'quest_letter');
    assert.equal(questItem.isQuest, true);
    const broomItem = list.find((it) => it.itemId === 'Mount_Broom_Comet');
    assert.equal(broomItem.equipped, true);
    const pinnedItem = list.find((it) => it.name === 'pinned_amulet');
    assert.equal(pinnedItem.isPinned, true);

    const pinnedRes = await harness.service.removeItemForVault(harness.player, 'c:pinned_amulet:1', 1);
    assert.equal(pinnedRes.ok, false);
    assert.equal(pinnedRes.removed, 0);

    const equippedRes = await harness.service.removeItemForVault(harness.player, 'n:Mount_Broom_Comet:', 1);
    assert.equal(equippedRes.ok, false);
    assert.equal(equippedRes.removed, 0);

    const tooManyRes = await harness.service.removeItemForVault(harness.player, 'n:WoundCleaning:', 5);
    assert.equal(tooManyRes.ok, false);
    assert.equal(tooManyRes.removed, 0);

    const removeNative = await harness.service.removeItemForVault(harness.player, 'n:WoundCleaning:', 2);
    assert.equal(removeNative.ok, true);
    assert.equal(removeNative.removed, 2);
    assert.equal(removeNative.item.quantity, 2);
    assert.equal(removeNative.item.itemId, 'WoundCleaning');
    assert.equal(harness.patchCalls.length, 1);
    assert.equal(harness.patchCalls[0].opts.expectedRevision, 10);
    assert.deepEqual(harness.waitedRevisions, [11]);
    assert.equal(harness.nativeSaves.length, 1);

    // Strict revision error must return ok: false without mutating vault
    const failingHarness = createVaultTestHarness({
        items: [{ source: 'native', itemId: 'WoundCleaning', name: 'native:wiggenweld_potion', amount: 1 }],
        nativeWaitImpl: () => Promise.reject(Object.assign(new Error('stale'), { code: 'STALE_REVISION' })),
    });
    const staleRes = await failingHarness.service.removeItemForVault(failingHarness.player, 'n:WoundCleaning:', 1);
    assert.equal(staleRes.ok, false);
    assert.equal(staleRes.removed, 0);
    assert.equal(staleRes.item, null);
});

test('vault bridge validates weight/grid space on giveItemForVault and emits refresh', async () => {
    const heavyConfig = {
        ...defaultInventoryGridConfig,
        grid: { ...(defaultInventoryGridConfig.grid || {}), cols: 6, baseRows: 3, maxRows: 3 },
        weight: { ...(defaultInventoryGridConfig.weight || {}), baseMaxKg: 10, maxCapKg: 10 },
        items: {
            ...(defaultInventoryGridConfig.items || {}),
            heavy_cauldron: { w: 2, h: 2, weightKg: 6, rotatable: false, category: 'Materiais' },
            light_quill: { w: 1, h: 1, weightKg: 0.2, rotatable: false, category: 'Materiais' },
        },
    };

    const harness = createVaultTestHarness({
        items: [{ source: 'custom', name: 'heavy_cauldron', amount: 1 }],
        gridConfigOverride: heavyConfig,
    });

    const overWeight = await harness.service.giveItemForVault(
        harness.player,
        { source: 'custom', name: 'heavy_cauldron', label: 'Caldeirão Pesado' },
        1,
    );
    assert.equal(overWeight.ok, false);
    assert.equal(overWeight.added, 0);
    assert.match(overWeight.message, /pesad|peso/i);

    const okAdd = await harness.service.giveItemForVault(
        harness.player,
        { source: 'custom', name: 'light_quill', label: 'Pena Leve' },
        2,
    );
    assert.equal(okAdd.ok, true);
    assert.equal(okAdd.added, 2);

    // Fill every cell of a 6x3 grid so a new unique 1x1 item is refused
    const fullItems = [];
    for (let i = 0; i < 18; i++) {
        fullItems.push({ source: 'custom', name: `filler_${i}`, amount: 1, slot: i });
    }
    const fullHarness = createVaultTestHarness({
        items: fullItems,
        gridConfigOverride: {
            ...heavyConfig,
            weight: { baseMaxKg: 100, maxCapKg: 100 },
        },
    });
    const fullRes = await fullHarness.service.giveItemForVault(
        fullHarness.player,
        { source: 'custom', name: 'light_quill', label: 'Pena Leve' },
        1,
    );
    assert.equal(fullRes.ok, false);
    assert.equal(fullRes.added, 0);
    assert.match(fullRes.message, /cheia|espaço/i);

    const refreshState = await harness.service.emitVaultRefresh(harness.player);
    assert.ok(refreshState);
    assert.ok(harness.emitted.some((e) => e.event === 'viccs:inventory:grid:state'));

    const uiMainSrc = fs.readFileSync(UI_MAIN_PATH, 'utf8');
    assert.match(uiMainSrc, /Exports\.register\('inventoryGrid'/);
    assert.match(uiMainSrc, /vaultBridge/);
    assert.match(uiMainSrc, /listItemsForVault/);
    assert.match(uiMainSrc, /removeItemForVault/);
    assert.match(uiMainSrc, /giveItemForVault/);
    assert.match(uiMainSrc, /emitVaultRefresh/);
});

test('viccs-characters remote online deletion warns about Gringottes and emits numeric characterId', async () => {
    const notifications = [];
    const emittedEvents = [];
    const deletedChars = [];
    const origPlayerManager = global.PlayerManager;

    const onlinePlayer = { id: 55, connected: true, nickname: 'Harry' };
    global.PlayerManager = {
        getAll: () => [onlinePlayer],
        getById: (id) => (Number(id) === 55 ? onlinePlayer : null),
    };

    try {
        const handlers = createHandlers({
            hmp: { rateLimit: { create: () => ({ allow: () => true }) } },
            core: {
                characters: {
                    active: () => ({ id: 123, name: 'Harry Potter' }),
                    delete: async (_p, cid) => {
                        deletedChars.push(cid);
                        return true;
                    },
                },
            },
            houses: {},
            viccsCore: {
                auth: {},
                audit: { record: async () => {} },
            },
            viccsUi: {
                notify: (_p, payload) => notifications.push(payload),
            },
            database: {
                getProfile: async (cid) => ({
                    character_id: cid,
                    full_name: 'Harry Potter',
                    supabase_application_id: 'app-123',
                    discord_id: 'discord-1',
                }),
                markProfileDeleted: async () => ({
                    previousProfile: { character_id: 123, full_name: 'Harry Potter', discord_id: 'discord-1' },
                    deletedApplicationId: 'app-123',
                }),
                markHmpCharacterDeleted: async () => true,
            },
            supabaseBridge: { isConfigured: () => false },
            config: { featureToggles: {} },
            wardrobeCatalog: null,
            events: {
                emit: (name, payload) => emittedEvents.push({ name, payload }),
                on: () => {},
            },
            logger: { info() {}, warn() {}, error() {} },
        });

        const synced = await handlers.syncRemoteDeletionToLocal({
            id: 'app-123',
            status: 'deleted',
            game_character_id: 123,
            deleted_by: 'Admin',
            deleted_reason: 'Violação grave de RP',
        }, { notifyPlayer: true });

        assert.equal(synced, true);
        assert.deepEqual(deletedChars, [123]);
        assert.equal(notifications.length, 1);
        assert.match(notifications[0].description, /gringottes/i);
        assert.match(notifications[0].description, /permanentemente/i);

        // Also test handleCharacterDeleted event emission with numeric characterId
        await handlers.handleCharacterDeleted({ characterId: 123, character: { id: 123, name: 'Harry Potter' } });
        const deletedEvt = emittedEvents.find((e) => e.name === 'viccs:characters:deleted');
        assert.ok(deletedEvt, 'viccs:characters:deleted must be emitted');
        assert.equal(deletedEvt.payload.characterId, 123);
        assert.equal(typeof deletedEvt.payload.characterId, 'number');
        assert.ok(Number.isSafeInteger(deletedEvt.payload.characterId) && deletedEvt.payload.characterId > 0);
    } finally {
        global.PlayerManager = origPlayerManager;
    }
});
