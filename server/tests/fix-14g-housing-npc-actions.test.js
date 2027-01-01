'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { buildLocationInteractionsCatalog } = require('../resources/viccs-quests/server/service.js');
const { createCatalogService } = require('../resources/viccs-builder/server/catalogs.js');

const REQUIRED_BUILDER_IDS = [
    'gringottes_vault',
    'gringottes_issue_key',
    'market_open',
    'housing_shop',
    'housing_broker',
];

function countById(list) {
    const counts = new Map();
    for (const entry of list) {
        const id = String(entry?.id || '');
        counts.set(id, (counts.get(id) || 0) + 1);
    }
    return counts;
}

test('viccs-quests buildLocationInteractionsCatalog inclui housing_shop e housing_broker', () => {
    const list = buildLocationInteractionsCatalog({});
    const byId = new Map(list.map((entry) => [entry.id, entry]));

    assert.ok(byId.has('housing_shop'), 'deve incluir housing_shop');
    assert.ok(byId.has('housing_broker'), 'deve incluir housing_broker');

    const shop = byId.get('housing_shop');
    assert.equal(shop.source, 'viccs-housing.shop.open');
    assert.equal(shop.category, 'Housing & Moradias');
    assert.equal(shop.areaId, 'Overland');

    const broker = byId.get('housing_broker');
    assert.equal(broker.source, 'viccs-housing.hub.open');
    assert.equal(broker.category, 'Housing & Moradias');
    assert.equal(broker.areaId, 'Overland');

    const counts = countById(list);
    for (const [id, count] of counts.entries()) {
        assert.equal(count, 1, `id duplicado em viccs-quests: ${id}`);
    }
});

test('viccs-builder preserva acoes locais mesmo quando questsApi.listLocationInteractions omite elas', () => {
    const catalogService = createCatalogService({
        getQuestsApi: () => ({
            listLocationInteractions: () => ([
                {
                    id: 'gringotts_counter',
                    source: 'viccs-locations.interactions.gringottsCounter',
                    category: 'Experiências do Beco Diagonal',
                    label: 'Balcão de Gringotts',
                    areaId: 'Custom_Bank_Map',
                },
                {
                    id: 'letter_intro',
                    source: 'viccs-quests.letter',
                    category: 'Viagem & Onboarding HL',
                    label: 'Carta de Instruções',
                    areaId: 'Sil_LondonDungeon_DungeonMap',
                },
            ]),
        }),
    });

    const list = catalogService.getLocationInteractionsCatalog();
    const byId = new Map(list.map((entry) => [entry.id, entry]));

    assert.ok(byId.has('gringotts_counter'), 'deve manter entradas retornadas pelo viccs-quests');
    assert.ok(byId.has('letter_intro'), 'deve manter letter_intro retornado pelo viccs-quests');

    for (const requiredId of REQUIRED_BUILDER_IDS) {
        assert.ok(byId.has(requiredId), `deve preservar ${requiredId} no merge`);
    }

    assert.equal(byId.get('gringottes_vault').areaId, 'Custom_Bank_Map');
    assert.equal(byId.get('gringottes_issue_key').areaId, 'Custom_Bank_Map');
    assert.equal(byId.get('market_open').areaId, 'Custom_Bank_Map');
    assert.equal(byId.get('housing_shop').areaId, 'Overland');
    assert.equal(byId.get('housing_shop').category, 'Housing & Moradias');
    assert.equal(byId.get('housing_broker').areaId, 'Overland');
    assert.equal(byId.get('housing_broker').category, 'Housing & Moradias');

    const counts = countById(list);
    for (const [id, count] of counts.entries()) {
        assert.equal(count, 1, `id duplicado após merge em viccs-builder: ${id}`);
    }
});

test('viccs-builder nao duplica entradas ja presentes em questsApi.listLocationInteractions', () => {
    const liveList = buildLocationInteractionsCatalog({}).map((entry) => (
        entry.id === 'housing_shop'
            ? { ...entry, label: 'Housing · Loja Live (Quests)' }
            : entry
    ));

    const catalogService = createCatalogService({
        getQuestsApi: () => ({
            listLocationInteractions: () => liveList,
        }),
    });

    const merged = catalogService.getLocationInteractionsCatalog();
    const counts = countById(merged);

    for (const [id, count] of counts.entries()) {
        assert.equal(count, 1, `id duplicado quando live já inclui ${id}`);
    }
    const shop = merged.find((e) => e.id === 'housing_shop');
    assert.equal(shop.label, 'Housing · Loja Live (Quests)', 'entrada live deve ter precedência');
});

test('viccs-builder mantem as 5 entradas locais quando questsApi falha e fallback nao existe', () => {
    const catalogService = createCatalogService({
        locationsFilePath: 'C:/nao-existe/viccs-locations.json',
        getQuestsApi: () => ({
            listLocationInteractions: () => { throw new Error('quests offline'); },
        }),
    });

    const merged = catalogService.getLocationInteractionsCatalog();
    const byId = new Map(merged.map((entry) => [entry.id, entry]));

    for (const requiredId of REQUIRED_BUILDER_IDS) {
        assert.ok(byId.has(requiredId), `deve expor ${requiredId} mesmo em falha total`);
    }

    const counts = countById(merged);
    for (const [id, count] of counts.entries()) {
        assert.equal(count, 1, `id duplicado no fallback: ${id}`);
    }
});
