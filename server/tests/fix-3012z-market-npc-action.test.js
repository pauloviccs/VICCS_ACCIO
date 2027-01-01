'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const questsService = require('../resources/viccs-quests/server/service');
const { createCatalogService } = require('../resources/viccs-builder/server/catalogs');

function loadQuestsMainForDispatch({ marketApi = null, ecoViaEcosystem = false } = {}) {
    const mainPath = path.resolve(__dirname, '../resources/viccs-quests/server/main.js');
    const source = fs.readFileSync(mainPath, 'utf8');
    const notifications = [];
    const exportsMap = new Map();

    const economyModule = marketApi ? { market: marketApi } : {};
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

test('buildLocationInteractionsCatalog inclui market_open logo após gringottes_issue_key', () => {
    const withLocations = questsService.buildLocationInteractionsCatalog({
        locations: {
            ollivandersStage: { label: 'Palco Olivaras', areaId: 'Sil_LondonDungeon_DungeonMap' },
            gringottsCounter: { label: 'Balcão de Gringotts', areaId: 'Custom_Market_Area' },
        },
    });
    const ids = withLocations.map((e) => e.id);
    const issueKeyIdx = ids.indexOf('gringottes_issue_key');
    const marketIdx = ids.indexOf('market_open');
    assert.ok(issueKeyIdx >= 0);
    assert.equal(marketIdx, issueKeyIdx + 1);

    const market = withLocations[marketIdx];
    assert.equal(market.id, 'market_open');
    assert.equal(market.source, 'viccs-economy.market.open');
    assert.equal(market.category, 'Comércio & Mercado Global');
    assert.equal(market.label, 'Mercado Global · Abrir Balcão de Comércio');
    assert.equal(
        market.description,
        'Abre o Mercado Global entre jogadores (escrow, order book, compra atômica e entregas em Galeões).',
    );
    assert.equal(market.areaId, 'Custom_Market_Area');
    assert.equal(market.suggestedPrompt, 'Acessar o Mercado Global');

    const withoutLocations = questsService.buildLocationInteractionsCatalog({ locations: {} });
    const byIdEmpty = new Map(withoutLocations.map((e) => [e.id, e]));
    assert.equal(byIdEmpty.get('market_open')?.areaId, 'Sil_LondonDungeon_DungeonMap');
});

test('viccs-builder readLocationInteractionsFallback inclui market_open logo após gringottes_issue_key', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-builder-market-'));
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
        const ids = list.map((e) => e.id);
        const issueKeyIdx = ids.indexOf('gringottes_issue_key');
        const marketIdx = ids.indexOf('market_open');

        assert.ok(issueKeyIdx >= 0);
        assert.equal(marketIdx, issueKeyIdx + 1);

        const market = list[marketIdx];
        assert.equal(market.source, 'viccs-economy.market.open');
        assert.equal(market.category, 'Comércio & Mercado Global');
        assert.equal(market.label, 'Mercado Global · Abrir Balcão de Comércio');
        assert.equal(market.areaId, 'Sil_LondonDungeon_DungeonMap');
        assert.equal(market.suggestedPrompt, 'Acessar o Mercado Global');
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('viccs-quests/server/main.js despacha market_open e market para viccs-economy.market.openMarketForNpc', async () => {
    const calls = [];
    const marketApi = {
        openMarketForNpc: async (player, opts) => {
            calls.push({ fn: 'openMarketForNpc', playerId: player.id, opts: { npcId: opts?.npcId, fromNpc: opts?.fromNpc } });
            return { ok: true };
        },
    };
    const harness = loadQuestsMainForDispatch({ marketApi, ecoViaEcosystem: true });
    const player = { id: 77, connected: true };

    const r1 = await harness.triggerLocationInteraction(player, 'market_open', { npcId: 'npc_broker' });
    assert.equal(r1.ok, true);
    const r2 = await harness.triggerLocationInteraction(player, 'market', { npcId: 'npc_stall' });
    assert.equal(r2.ok, true);

    assert.deepEqual(calls, [
        { fn: 'openMarketForNpc', playerId: 77, opts: { npcId: 'npc_broker', fromNpc: true } },
        { fn: 'openMarketForNpc', playerId: 77, opts: { npcId: 'npc_stall', fromNpc: true } },
    ]);
    assert.equal(harness.notifications.length, 0);

    // Também funciona quando viccs-economy vem via safeImport / Imports.get
    const callsFallback = [];
    const harnessFallback = loadQuestsMainForDispatch({
        marketApi: {
            openMarketForNpc: async (p, opts) => {
                callsFallback.push({ playerId: p.id, opts: { npcId: opts?.npcId, fromNpc: opts?.fromNpc } });
                return { ok: true };
            },
        },
        ecoViaEcosystem: false,
    });
    const r3 = await harnessFallback.triggerLocationInteraction(player, 'market_open', { npcId: 'npc_fb' });
    assert.equal(r3.ok, true);
    assert.deepEqual(callsFallback, [{ playerId: 77, opts: { npcId: 'npc_fb', fromNpc: true } }]);
});

test('viccs-quests/server/main.js trata API indisponível e suprime toast duplicado quando res.notified === true', async () => {
    const player = { id: 13, connected: true };

    const missing = loadQuestsMainForDispatch({ marketApi: null });
    const m1 = await missing.triggerLocationInteraction(player, 'market_open', { npcId: 'npc_a' });
    assert.equal(m1.ok, false);
    assert.ok(m1.reason);
    assert.equal(missing.notifications.length, 1);
    assert.equal(missing.notifications[0].title, 'Mercado Global');
    assert.equal(missing.notifications[0].message, m1.reason);

    const notified = loadQuestsMainForDispatch({
        marketApi: {
            openMarketForNpc: async () => ({ ok: false, message: 'Mercado fechado.', notified: true }),
        },
    });
    const n1 = await notified.triggerLocationInteraction(player, 'market_open', { npcId: 'npc_b' });
    assert.equal(n1.ok, false);
    assert.equal(notified.notifications.length, 0);

    const unnotified = loadQuestsMainForDispatch({
        marketApi: {
            openMarketForNpc: async () => ({ ok: false, message: 'Falha ao abrir mercado.', notified: false }),
        },
    });
    const n2 = await unnotified.triggerLocationInteraction(player, 'market', { npcId: 'npc_c' });
    assert.equal(n2.ok, false);
    assert.equal(unnotified.notifications.length, 1);
    assert.equal(unnotified.notifications[0].title, 'Mercado Global');
    assert.equal(unnotified.notifications[0].message, 'Falha ao abrir mercado.');
});
