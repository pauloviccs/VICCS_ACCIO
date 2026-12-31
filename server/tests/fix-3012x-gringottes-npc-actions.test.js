'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const questsService = require('../resources/viccs-quests/server/service');
const { createCatalogService } = require('../resources/viccs-builder/server/catalogs');

function loadQuestsMainForDispatch({ gringottesApi = null, ecoViaEcosystem = false } = {}) {
    const mainPath = path.resolve(__dirname, '../resources/viccs-quests/server/main.js');
    const source = fs.readFileSync(mainPath, 'utf8');
    const notifications = [];
    const exportsMap = new Map();

    const economyModule = gringottesApi ? { gringottes: gringottesApi } : {};
    const viccsCore = {
        safeImport: (name) => (name === 'viccs-economy' && !ecoViaEcosystem ? economyModule : null),
        config: { load: (_name, defaults) => defaults },
        locations: { load: () => ({}) },
        registry: { register: () => {} },
        ecosystem: {
            getApi: (name) => (name === 'viccs-economy' && ecoViaEcosystem ? economyModule : null),
        },
    };
    const viccsUi = {
        notify: (_player, payload) => notifications.push(payload),
    };
    const hmpLib = {
        logger: { create: () => ({ info: () => {}, warn: () => {}, error: () => {} }) },
        rateLimit: { create: () => ({ allow: () => true }) },
        config: { load: (_p, opts) => opts?.defaults || {} },
    };

    const importsMap = new Map([
        ['hmp-lib', hmpLib],
        ['hmp-mysql', {}],
        ['hmp-core', { characters: { active: () => null } }],
        ['hmp-inventory', {}],
        ['hmp-banking', {}],
        ['hmp-shops', {}],
        ['hmp-interact', {}],
        ['hmp-blips', {}],
        ['viccs-core', viccsCore],
        ['viccs-ui', viccsUi],
        ['viccs-economy', economyModule],
    ]);

    const realService = require('../resources/viccs-quests/server/service');
    const defaultConfig = require('../resources/viccs-quests/config/default.json');

    const sandbox = {
        require: (id) => {
            if (id === '../config/default.json') return defaultConfig;
            if (id === './service') return realService;
            if (id === './database') {
                return { createDatabase: () => ({ init: async () => {} }) };
            }
            if (id === './quest-editor-service') {
                return { createQuestManager: () => ({ seedOnboardingIfMissing: async () => {} }) };
            }
            return require(id);
        },
        Imports: { get: (name) => importsMap.get(name) || null },
        Exports: { register: (name, value) => exportsMap.set(name, value) },
        Events: { on: () => {}, onClient: () => {}, emit: () => {} },
        console,
        process,
        Buffer,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        Date,
        Map,
        Set,
        Promise,
        JSON,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
    };

    vm.runInNewContext(source, sandbox, { filename: mainPath });

    return {
        triggerLocationInteraction: exportsMap.get('triggerLocationInteraction'),
        listLocationInteractions: exportsMap.get('listLocationInteractions'),
        notifications,
    };
}

test('buildLocationInteractionsCatalog inclui gringottes_vault e gringottes_issue_key mantendo ollivanders_stage e gringotts_counter', () => {
    const withLocations = questsService.buildLocationInteractionsCatalog({
        locations: {
            ollivandersStage: { label: 'Palco Olivaras', areaId: 'Sil_LondonDungeon_DungeonMap' },
            gringottsCounter: { label: 'Balcão de Gringotts', areaId: 'Custom_Gringotts_Map' },
        },
    });
    const byId = new Map(withLocations.map((e) => [e.id, e]));

    assert.ok(byId.has('ollivanders_stage'));
    assert.ok(byId.has('gringotts_counter'));
    assert.ok(byId.has('gringottes_vault'));
    assert.ok(byId.has('gringottes_issue_key'));

    const vault = byId.get('gringottes_vault');
    assert.equal(vault.source, 'viccs-economy.gringottes.vault');
    assert.equal(vault.category, 'Gringotts · Cofre Pessoal');
    assert.equal(vault.label, 'Gringottes · Abrir Cofre Pessoal (Baú)');
    assert.equal(vault.areaId, 'Custom_Gringotts_Map');
    assert.equal(vault.suggestedPrompt, 'Acessar meu Cofre em Gringottes');

    const issueKey = byId.get('gringottes_issue_key');
    assert.equal(issueKey.source, 'viccs-economy.gringottes.issueKey');
    assert.equal(issueKey.category, 'Gringotts · Cofre Pessoal');
    assert.equal(issueKey.label, 'Gringottes · Emitir Chave do Cofre (Soulbound)');
    assert.equal(issueKey.areaId, 'Custom_Gringotts_Map');
    assert.equal(issueKey.suggestedPrompt, 'Retirar Chave do Cofre de Gringottes');

    // Sem gringottsCounter configurado ainda deve expor ambas as ações com areaId padrão
    const withoutLocations = questsService.buildLocationInteractionsCatalog({ locations: {} });
    const byIdEmpty = new Map(withoutLocations.map((e) => [e.id, e]));
    assert.equal(byIdEmpty.get('gringottes_vault')?.areaId, 'Sil_LondonDungeon_DungeonMap');
    assert.equal(byIdEmpty.get('gringottes_issue_key')?.areaId, 'Sil_LondonDungeon_DungeonMap');
});

test('viccs-builder readLocationInteractionsFallback inclui gringottes_vault e gringottes_issue_key', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-builder-gringottes-'));
    const locFile = path.join(tmpDir, 'viccs-locations.json');
    try {
        fs.writeFileSync(locFile, JSON.stringify({
            interactions: {
                ollivandersStage: { label: 'Palco Olivaras', areaId: 'Sil_LondonDungeon_DungeonMap' },
            },
            spawns: {},
        }), 'utf8');

        const catalogSvc = createCatalogService({
            locationsFilePath: locFile,
            getQuestsApi: () => null,
        });
        const list = catalogSvc.getLocationInteractionsCatalog();
        const byId = new Map(list.map((e) => [e.id, e]));

        assert.ok(byId.has('ollivanders_stage'));
        assert.ok(byId.has('gringottes_vault'));
        assert.ok(byId.has('gringottes_issue_key'));
        assert.equal(byId.get('gringottes_vault').source, 'viccs-economy.gringottes.vault');
        assert.equal(byId.get('gringottes_issue_key').source, 'viccs-economy.gringottes.issueKey');
        assert.equal(byId.get('gringottes_vault').areaId, 'Sil_LondonDungeon_DungeonMap');
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('viccs-quests/server/main.js despacha gringottes_vault e gringottes_issue_key para viccs-economy.gringottes', async () => {
    const calls = [];
    const gringottesApi = {
        openVaultForNpc: async (player, opts) => {
            calls.push({ fn: 'openVaultForNpc', playerId: player.id, opts: { npcId: opts?.npcId, fromNpc: opts?.fromNpc } });
            return { ok: true };
        },
        issueKeyForNpc: async (player, opts) => {
            calls.push({ fn: 'issueKeyForNpc', playerId: player.id, opts: { npcId: opts?.npcId, fromNpc: opts?.fromNpc } });
            return { ok: true };
        },
    };
    const harness = loadQuestsMainForDispatch({ gringottesApi, ecoViaEcosystem: true });
    const player = { id: 42, connected: true };

    const r1 = await harness.triggerLocationInteraction(player, 'gringottes_vault', { npcId: 'npc_griphook' });
    assert.equal(r1.ok, true);
    const r2 = await harness.triggerLocationInteraction(player, 'gringottes_issue_key', { npcId: 'npc_griphook' });
    assert.equal(r2.ok, true);
    const r3 = await harness.triggerLocationInteraction(player, 'gringottes_key', { npcId: 'npc_teller' });
    assert.equal(r3.ok, true);

    assert.deepEqual(calls, [
        { fn: 'openVaultForNpc', playerId: 42, opts: { npcId: 'npc_griphook', fromNpc: true } },
        { fn: 'issueKeyForNpc', playerId: 42, opts: { npcId: 'npc_griphook', fromNpc: true } },
        { fn: 'issueKeyForNpc', playerId: 42, opts: { npcId: 'npc_teller', fromNpc: true } },
    ]);
    assert.equal(harness.notifications.length, 0);
});

test('viccs-quests/server/main.js trata API indisponível e evita toast duplicado quando res.notified === true', async () => {
    const player = { id: 9, connected: true };

    const missing = loadQuestsMainForDispatch({ gringottesApi: null });
    const m1 = await missing.triggerLocationInteraction(player, 'gringottes_vault', { npcId: 'npc_a' });
    const m2 = await missing.triggerLocationInteraction(player, 'gringottes_issue_key', { npcId: 'npc_a' });
    assert.equal(m1.ok, false);
    assert.equal(m2.ok, false);
    assert.equal(missing.notifications.length, 2);

    const notified = loadQuestsMainForDispatch({
        gringottesApi: {
            openVaultForNpc: async () => ({ ok: false, message: 'Sem chave do cofre.', notified: true }),
            issueKeyForNpc: async () => ({ ok: false, message: 'Falha ao emitir chave.', notified: false }),
        },
    });
    const n1 = await notified.triggerLocationInteraction(player, 'gringottes_vault', { npcId: 'npc_b' });
    assert.equal(n1.ok, false);
    assert.equal(notified.notifications.length, 0);

    const n2 = await notified.triggerLocationInteraction(player, 'gringottes_issue_key', { npcId: 'npc_b' });
    assert.equal(n2.ok, false);
    assert.equal(notified.notifications.length, 1);
    assert.equal(notified.notifications[0].message, 'Falha ao emitir chave.');
});
