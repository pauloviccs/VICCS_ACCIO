// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Fase 1 Frente A (Integridade, Bugs Críticos e Logs)
// Arquivo: server/tests/fase1-frente-a-integrity.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SERVER_ROOT = path.resolve(__dirname, '..');
const RESOURCES_ROOT = path.join(SERVER_ROOT, 'resources');

const { createQuestManager } = require('../resources/viccs-quests/server/quest-editor-service');
const { applyCentralLocationsToQuestConfig } = require('../resources/viccs-quests/server/service');
const questDefaultConfig = require('../resources/viccs-quests/config/default.json');
const { hasWand, checkWandOwnership, WAND_ITEM_ID } = require('../resources/viccs-ui/server/wand-guard');
const { createRadialService } = require('../resources/viccs-ui/server/radial-service');
const { createNativeAdoptionBridge, DEFAULT_ENTRIES } = require('../resources/viccs-core/server/nativeAdoptionBridge');

function createInMemoryQuestDb() {
    const quests = new Map();
    const steps = new Map();
    return {
        async getQuest(id) { return quests.get(id) || null; },
        async upsertQuest(q) { quests.set(q.questId, q); return q; },
        async countQuestProgress() { return 0; },
        async getQuestStepProgress(cid, qid, sid) { return steps.get(`${cid}:${qid}:${sid}`) || null; },
        async markQuestStepCompleted(cid, qid, sid) {
            steps.set(`${cid}:${qid}:${sid}`, { character_id: cid, quest_id: qid, step_id: sid });
        },
        async listQuestStepsForCharacter(cid, qid) {
            const prefix = `${cid}:${qid}:`;
            return [...steps.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v);
        },
    };
}

test('1. Quest strict sequence: completeStepForCharacter rejects out-of-order steps and accepts in-order', async () => {
    const db = createInMemoryQuestDb();
    await db.upsertQuest({
        questId: 'seq_test',
        title: 'Sequência Estrita',
        status: 'active',
        steps: [
            { id: 's1', order: 1, title: 'Passo 1', rewards: [{ type: 'xp', amount: 10 }] },
            { id: 's2', order: 2, title: 'Passo 2', rewards: [{ type: 'xp', amount: 20 }] },
            { id: 's3', order: 3, title: 'Passo 3', rewards: [{ type: 'xp', amount: 30 }] },
        ],
        totalRewards: [],
    });

    const mgr = createQuestManager({ database: db, config: questDefaultConfig });

    const outOfOrder2 = await mgr.completeStepForCharacter({ player: { id: 1 }, characterId: 10, questId: 'seq_test', stepId: 's2' });
    assert.equal(outOfOrder2.ok, false);
    assert.equal(outOfOrder2.code, 'STEP_OUT_OF_ORDER');
    assert.deepEqual(outOfOrder2.missingSteps, ['s1']);
    assert.match(outOfOrder2.message, /Passo 1/);

    const outOfOrder3 = await mgr.completeStepForCharacter({ player: { id: 1 }, characterId: 10, questId: 'seq_test', stepId: 's3' });
    assert.equal(outOfOrder3.ok, false);
    assert.deepEqual(outOfOrder3.missingSteps, ['s1', 's2']);

    const ok1 = await mgr.completeStepForCharacter({ player: { id: 1 }, characterId: 10, questId: 'seq_test', stepId: 's1' });
    assert.equal(ok1.ok, true);

    const stillOutOfOrder3 = await mgr.completeStepForCharacter({ player: { id: 1 }, characterId: 10, questId: 'seq_test', stepId: 's3' });
    assert.equal(stillOutOfOrder3.ok, false);
    assert.deepEqual(stillOutOfOrder3.missingSteps, ['s2']);

    const ok2 = await mgr.completeStepForCharacter({ player: { id: 1 }, characterId: 10, questId: 'seq_test', stepId: 's2' });
    assert.equal(ok2.ok, true);
    const ok3 = await mgr.completeStepForCharacter({ player: { id: 1 }, characterId: 10, questId: 'seq_test', stepId: 's3' });
    assert.equal(ok3.ok, true);
    assert.equal(ok3.allDone, true);
});

test('2. applyCentralLocationsToQuestConfig merges diagonShops by id without wiping missing base shops', () => {
    const centralLocs = require('../data/viccs-locations.json');
    const baseIds = (questDefaultConfig.diagonShops || []).map((s) => s.id);
    assert.ok(baseIds.length >= 2, 'default config deve ter múltiplas lojas do Beco Diagonal');

    const merged = applyCentralLocationsToQuestConfig(questDefaultConfig, centralLocs);
    const mergedIds = merged.diagonShops.map((s) => s.id);

    for (const id of baseIds) {
        if (centralLocs.diagonShops?.[id]?.enabled === false) {
            assert.equal(mergedIds.includes(id), false);
        } else {
            assert.ok(mergedIds.includes(id), `Loja base ${id} não pode ser apagada no merge`);
        }
    }

    const withOverride = applyCentralLocationsToQuestConfig(questDefaultConfig, {
        diagonShops: {
            ollivanders_diagon: { position: { x: 1, y: 2, z: 3 }, label: 'Olivaras Custom' },
            potages_diagon: { enabled: false },
            nova_loja: { label: 'Nova Loja', position: { x: 9, y: 8, z: 7 }, areaId: 'Sil_LondonDungeon_DungeonMap' },
        },
    });
    const ovOlli = withOverride.diagonShops.find((s) => s.id === 'ollivanders_diagon');
    assert.deepEqual(ovOlli.position, { x: 1, y: 2, z: 3 });
    assert.equal(ovOlli.label, 'Olivaras Custom');
    assert.ok(Array.isArray(ovOlli.offers) && ovOlli.offers.length > 0, 'Merge deve preservar offers da loja base');
    assert.equal(withOverride.diagonShops.some((s) => s.id === 'potages_diagon'), false, 'enabled: false deve remover loja');
    assert.equal(withOverride.diagonShops.some((s) => s.id === 'nova_loja'), true, 'Loja nova central deve ser adicionada');
});

test('3. gringotts_counter_blip is restricted per-player to post-Q1/Q2 state (not audience: all)', () => {
    const src = fs.readFileSync(path.join(RESOURCES_ROOT, 'viccs-quests/server/main.js'), 'utf8');
    assert.equal(/id:\s*['"]gringotts_counter_blip['"][\s\S]{0,400}audience:\s*['"]all['"]/.test(src), false);
    assert.match(src, /function syncGringottsBlipForPlayer\(player, fullState\)/);
    assert.match(src, /const blipId = `gringotts_counter_blip_\$\{player\.id\}`/);
    assert.match(src, /fullState\?\.termsAccepted[\s\S]*fullState\?\.q1Done[\s\S]*fullState\?\.q2Done[\s\S]*fullState\?\.materialsReady[\s\S]*!fullState\?\.q3Done/);
    assert.match(src, /syncGringottsBlipForPlayer\(player, fullState\);/);
    assert.match(src, /Blips\.markers\.remove\(`gringotts_counter_blip_\$\{pid\}`\)/);
});

test('4. wand-guard verifies diagon_apprentice_wand / ollivanders_completed_at and fails closed when unavailable', async () => {
    const player = { id: 7, connected: true };

    // Sem APIs nem estado -> nega (fail-closed)
    const unavail = await checkWandOwnership({ characterId: 70, player });
    assert.equal(unavail.ok, false);
    assert.equal(unavail.reason, 'api_unavailable');
    assert.equal(await hasWand({ characterId: 70, player }), false);

    // Inventário presente mas sem varinha -> nega
    assert.equal(await hasWand({
        characterId: 70,
        player,
        inventoryApi: { inventory: { has: async (_p, item) => item === 'other_item' } },
    }), false);

    // Com diagon_apprentice_wand via inventoryApi.inventory.has -> permite
    assert.equal(await hasWand({
        characterId: 70,
        player,
        inventoryApi: { inventory: { has: async (_p, item) => item === WAND_ITEM_ID } },
    }), true);

    // Com diagon_apprentice_wand via inventoryApi.inventory.get -> permite
    assert.equal(await hasWand({
        characterId: 70,
        player,
        inventoryApi: { inventory: { get: async () => ({ items: [{ name: WAND_ITEM_ID, quantity: 1 }] }) } },
    }), true);

    // Com ollivanders_completed_at em character -> permite
    assert.equal(await hasWand({
        characterId: 70,
        character: { id: 70, ollivanders_completed_at: '2026-12-01T00:00:00Z' },
        player,
    }), true);

    // Com ollivanders_completed_at em questState -> permite
    assert.equal(await hasWand({
        characterId: 70,
        player,
        questState: { canonicalWand: { ollivanders_completed_at: '2026-12-01T00:00:00Z' } },
    }), true);

    // radial-service slot 1 bloqueia sem varinha e libera com varinha
    let equipped = false;
    const radialNoWand = createRadialService({
        getCoreApi: () => ({ characters: { active: () => ({ id: 70 }) } }),
        getDatabase: () => ({ getRadialBindings: async () => [] }),
        getWandApi: () => ({ isEquipped: () => equipped, isManaLocked: () => false }),
        getInventoryApi: () => ({ inventory: { has: async () => false } }),
    });
    const blockedState = await radialNoWand.buildState(player);
    assert.equal(blockedState.slots[0].owned, false);
    assert.equal(blockedState.slots[0].available, false);
    const blockedUse = await radialNoWand.handleUse(player, { slot: 1 });
    assert.equal(blockedUse.ok, false);
    assert.equal(blockedUse.reason, 'WAND_NOT_OWNED');

    const radialWithWand = createRadialService({
        getCoreApi: () => ({ characters: { active: () => ({ id: 70 }) } }),
        getDatabase: () => ({ getRadialBindings: async () => [] }),
        getWandApi: () => ({ isEquipped: () => equipped, isManaLocked: () => false }),
        getInventoryApi: () => ({ inventory: { has: async (_p, item) => item === WAND_ITEM_ID } }),
    });
    const allowedUse = await radialWithWand.handleUse(player, { slot: 1 });
    assert.equal(allowedUse.ok, true);
    assert.equal(allowedUse.action, 'wand:toggle');

    // viccs-characters/server/handlers.js usa checkWandOwnership antes de player.wand.equip()
    const handlersSrc = fs.readFileSync(path.join(RESOURCES_ROOT, 'viccs-characters/server/handlers.js'), 'utf8');
    assert.match(handlersSrc, /require\('\.\.\/\.\.\/viccs-ui\/server\/wand-guard'\)/);
    assert.match(handlersSrc, /const ownership = await checkWandOwnership\([\s\S]*if \(ownership\.ok\) \{[\s\S]*player\.wand\.equip\(\)/);
});

test('5. BroomDarkWizard1@BroomStorage and @ActiveBroom are disabled in nativeAdoptionBridge DEFAULT_ENTRIES', () => {
    const storageEntry = DEFAULT_ENTRIES.find((e) => e.itemId === 'BroomDarkWizard1' && e.holder === 'BroomStorage');
    const activeEntry = DEFAULT_ENTRIES.find((e) => e.itemId === 'BroomDarkWizard1' && e.holder === 'ActiveBroom');
    assert.ok(storageEntry);
    assert.ok(activeEntry);
    assert.equal(storageEntry.enabled, false);
    assert.equal(activeEntry.enabled, false);

    const bridge = createNativeAdoptionBridge({ config: {} });
    const mockPlayer = {
        id: 5,
        connected: true,
        inventory: { revision: 1, list: () => [], has: () => false, adoptNative: () => { throw new Error('must not adopt'); } },
    };
    const r1 = bridge.handleDelta(mockPlayer, {
        adoptionId: 'a1',
        sequence: 1,
        item: { itemId: 'BroomDarkWizard1', holder: 'BroomStorage', count: 1 },
        change: 1,
    });
    const r2 = bridge.handleDelta(mockPlayer, {
        adoptionId: 'a2',
        sequence: 2,
        item: { itemId: 'BroomDarkWizard1', holder: 'ActiveBroom', count: 1 },
        change: 1,
    });
    assert.equal(r1.accepted, false);
    assert.equal(r1.reason, 'not_allowlisted');
    assert.equal(r2.accepted, false);
    assert.equal(r2.reason, 'not_allowlisted');
});

test('6. viccs-talents registers t toggle shortcut, uses handler for escape, sets zIndex 222 and exposes rebind hook', () => {
    const src = fs.readFileSync(path.join(RESOURCES_ROOT, 'viccs-talents/client/main.js'), 'utf8');
    assert.match(src, /id:\s*'talents-toggle'/);
    assert.match(src, /let currentToggleKey = 't'/);
    assert.match(src, /id:\s*'talents-close-esc'[\s\S]*key:\s*'escape'[\s\S]*handler:/);
    assert.equal(src.includes('onPress:'), false, 'escape shortcut must not use onPress');
    assert.match(src, /zIndex:\s*222/);
    assert.equal(src.includes('zOrder: 48'), false, 'must replace zOrder: 48 with zIndex: 222');
    assert.match(src, /Events\.on\('viccs:keybinds:changed'/);
    assert.match(src, /Events\.on\('viccs:talents:setKeybind'/);
    assert.match(src, /Exports\.register\('rebindToggleKey',\s*registerToggleShortcut\)/);
});

test('7. hmp-blips client caches setHouseTint and logs warning at most once per session', () => {
    const code = fs.readFileSync(path.join(RESOURCES_ROOT, 'hmp-blips/dist/client.js'), 'utf8');
    const events = new Map();
    const warnings = [];
    let houseTintCalls = 0;

    const sandbox = {
        Imports: {
            get: () => ({
                logger: {
                    create: () => ({
                        info() {},
                        warn: (m) => warnings.push(String(m)),
                        error() {},
                    }),
                },
            }),
        },
        Exports: { register() {} },
        Events: {
            on: (name, fn) => { events.set(name, fn); },
            emitServer() {},
        },
        Blips: {
            setMarker: () => true,
            setCircle: () => true,
            remove: () => true,
            clear: () => {},
            pulseCircle: () => true,
            setHouseTint: () => {
                houseTintCalls += 1;
                return false;
            },
            setBlipScale: () => {},
            hideBaseIcon: () => {},
            trackAllPlayers: () => {},
            setTrackedPlayers: () => {},
            setPlayerColor: () => {},
        },
        console,
    };
    vm.runInNewContext(code, sandbox, { filename: 'hmp-blips/dist/client.js' });

    const onPlayers = events.get('hmp-blips:players');
    assert.equal(typeof onPlayers, 'function');

    onPlayers(JSON.stringify({ all: true, houseTint: true }));
    onPlayers(JSON.stringify({ all: true, houseTint: true }));
    onPlayers(JSON.stringify({ all: true, houseTint: true }));
    onPlayers(JSON.stringify({ all: true, houseTint: false }));
    onPlayers(JSON.stringify({ all: true, houseTint: false }));

    assert.equal(houseTintCalls, 2, 'setHouseTint deve ser chamado no máximo 1x por valor distinto (cache)');
    assert.equal(warnings.length, 1, 'Aviso de setHouseTint sem widget deve ser logado no máximo 1x por sessão');
});

test('8. HMP package.json manifests declare required runtime exports and LOCAL_HMP_PATCHES.md documents them', () => {
    const prog = JSON.parse(fs.readFileSync(path.join(RESOURCES_ROOT, 'hmp-progression/package.json'), 'utf8'));
    const inter = JSON.parse(fs.readFileSync(path.join(RESOURCES_ROOT, 'hmp-interact/package.json'), 'utf8'));
    const doors = JSON.parse(fs.readFileSync(path.join(RESOURCES_ROOT, 'hmp-doors/package.json'), 'utf8'));

    assert.ok(prog.mafiahub.exports.includes('clientStatus'));
    assert.ok(inter.mafiahub.exports.includes('setStandalonePrompt'));
    assert.ok(doors.mafiahub.exports.includes('list'));
    assert.ok(doors.mafiahub.exports.includes('labels'));

    const docPath = path.join(RESOURCES_ROOT, 'LOCAL_HMP_PATCHES.md');
    assert.ok(fs.existsSync(docPath));
    const doc = fs.readFileSync(docPath, 'utf8');
    assert.match(doc, /1\.20\.3/);
    assert.match(doc, /clientStatus/);
    assert.match(doc, /setStandalonePrompt/);
    assert.match(doc, /list/);
    assert.match(doc, /labels/);
});
