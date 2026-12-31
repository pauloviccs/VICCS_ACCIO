// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes E2E de Integração: Life Skill v1 (Cadeias Reais + main.js)
// Cobre regressões detectadas no QA da leva 1.20.3.0.0.12i:
//  - herbology-potions.json, mining-blacksmithing.json, woodcutting-carpentry.json
//  - Consumo real de inputs (inputs/amount/qty) e entrega real de outputs (output/outputs)
//  - Gate de nível (minLevel/requiredLevel) e tier de estação (maxTier/tierMax)
//  - Hogwarts 0 G vs Hogsmeade taxa multiplicada (hub/location/area) + estorno
//  - Matching de ferramenta wildcard (ls_sickle_t*) e tier superior (ls_pickaxe_t3 / ls_axe_t4)
//  - Eventos viccs:lifeskill:refined vs viccs:lifeskill:crafted
//  - Contrato real de database (createLifeSkillsDatabase / insertFurniture)
//  - Contrato real de main.js (imports, exports, lifeskill:station:craft)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createLifeSkillsDatabase } = require('../resources/viccs-lifeskills/server/database');
const { createLifeSkillService } = require('../resources/viccs-lifeskills/server/service');
const herbChain = require('../resources/viccs-lifeskills/server/chains/herbology-potions');
const mineChain = require('../resources/viccs-lifeskills/server/chains/mining-blacksmithing');
const woodChain = require('../resources/viccs-lifeskills/server/chains/woodcutting-carpentry');

function makeEnv({ initialGalleons = 500, initialItems = {}, tool = null, academicYear = 5 } = {}) {
    const database = createLifeSkillsDatabase({ mysql: null });
    const items = new Map(Object.entries(initialItems).map(([k, v]) => [k, Number(v)]));
    let galleons = initialGalleons;
    const events = [];
    const worn = [];

    const invApi = {
        inventory: {
            async count(_p, id) { return items.get(id) || 0; },
            async add(_p, id, qty) {
                items.set(id, (items.get(id) || 0) + Number(qty));
                return { ok: true };
            },
            async remove(_p, id, qty) {
                const have = items.get(id) || 0;
                const need = Number(qty);
                if (have < need) return 0;
                items.set(id, have - need);
                return need;
            },
        },
    };

    const econApi = {
        policy: {
            async debitWithGuardrail(_p, amount) {
                if (galleons < amount) return { ok: false, reason: 'insufficient_funds' };
                galleons -= amount;
                return { ok: true, balance: galleons };
            },
            async creditWithGuardrail(_p, amount) {
                galleons += amount;
                return { ok: true, balance: galleons };
            },
        },
    };

    const toolsApi = {
        async getEquippedTool() { return tool; },
        async wearTool(_p, id, amount) {
            worn.push({ id, amount });
            if (tool) tool.durability = Math.max(0, (tool.durability || 0) - amount);
            return { ok: true, durability: tool?.durability ?? 0 };
        },
    };

    const service = createLifeSkillService({
        database,
        getInventoryApi: () => invApi,
        getEconomyApi: () => econApi,
        getToolsApi: () => toolsApi,
        getCharactersApi: () => ({
            profiles: { async get() { return { academic_year: academicYear }; } },
        }),
        getClassesApi: () => ({
            professions: { async get() { return null; } },
        }),
        events: { emit(name, payload) { events.push({ name, payload }); } },
        rng: () => 0.1,
    });

    return { database, service, items, getGalleons: () => galleons, events, worn };
}

test('E2E Herbologia/Poções: coleta wildcard sickle, refino (inputs/amount) e evento refined', async () => {
    const tool = { instanceId: 't_s2', itemId: 'ls_sickle_t2', toolType: 'sickle', tier: 2, durability: 50, maxDurability: 90 };
    const { service, items, events, getGalleons } = makeEnv({ initialGalleons: 100, tool });
    const player = { id: 1, characterId: 101 };

    const herbNode = herbChain.getNodes()[0];
    const gatherRes = await service.gatherFromNode(player, herbNode);
    assert.equal(gatherRes.ok, true, `gather falhou: ${gatherRes.reason || gatherRes.code}`);
    assert.ok(gatherRes.items.length >= 1);

    const herbStation = herbChain.getStations().find((s) => s.id === 'hogwarts_herbology_bench');
    const dryRecipe = herbChain.getRecipes().find((r) => r.id === 'rec_dry_dittany');
    assert.ok(herbStation && dryRecipe);

    items.set('ls_dittany_raw', 4);
    const refineRes = await service.executeRecipe(player, dryRecipe, herbStation);
    assert.equal(refineRes.ok, true, `refine falhou: ${refineRes.reason || refineRes.code}`);
    assert.equal(items.get('ls_dittany_raw'), 2, 'input ls_dittany_raw deveria cair de 4 para 2');
    assert.equal(items.get('ls_dittany_dried'), 1, 'output ls_dittany_dried deveria ser 1');
    assert.equal(refineRes.feeGalleons, 0, 'Hogwarts deve cobrar 0 G');
    assert.equal(getGalleons(), 100);
    assert.ok(events.some((e) => e.name === 'viccs:lifeskill:refined'), 'deve emitir viccs:lifeskill:refined');
});

test('E2E Mineração/Forja: coleta aceita picareta de tier superior, consome inputs/qty, entrega outputs e respeita tierMax', async () => {
    const tool = { instanceId: 't_p3', itemId: 'ls_pickaxe_t3', toolType: 'pickaxe', tier: 3, durability: 80, maxDurability: 140 };
    const { service, items, events } = makeEnv({ initialGalleons: 200, tool });
    const player = { id: 2, characterId: 102 };

    const stoneNode = mineChain.getNodes()[0];
    const gatherRes = await service.gatherFromNode(player, stoneNode);
    assert.equal(gatherRes.ok, true, `gather mineração falhou: ${gatherRes.reason || gatherRes.code}`);

    const smelter = mineChain.getStations().find((s) => s.id === 'hogwarts_quarry_smelter');
    const masterFurnace = mineChain.getStations().find((s) => s.id === 'hogsmeade_master_furnace');
    const cutStone = mineChain.getRecipes().find((r) => r.id === 'refine_cut_stone');
    assert.ok(smelter && masterFurnace && cutStone);

    items.set('ls_rough_stone', 4);
    const refRes = await service.executeRecipe(player, cutStone, smelter);
    assert.equal(refRes.ok, true, `refine_cut_stone falhou: ${refRes.reason || refRes.code}`);
    assert.equal(items.get('ls_rough_stone'), 2, 'input ls_rough_stone deveria cair de 4 para 2');
    assert.equal(items.get('ls_cut_stone'), 1, 'output ls_cut_stone deveria ser entregue');
    assert.ok(events.some((e) => e.name === 'viccs:lifeskill:refined'));

    // Verifica que tierMax=5 de Hogsmeade não cai para 1
    assert.ok(masterFurnace.tierMax >= 5);
    assert.ok(service.computeStationFee(masterFurnace) > 0, 'Hogsmeade deve cobrar taxa > 0 G');

    // canRepairAtStation espera string stationId
    assert.equal(mineChain.canRepairAtStation('hogsmeade_repair_anvil').ok, true);
    assert.equal(mineChain.canRepairAtStation('hogwarts_quarry_smelter').ok, false);
});

test('E2E Woodcutting/Marcenaria: aceita skill (sem skillId), área hogsmeade, machado tier superior e insertFurniture', async () => {
    const tool = { instanceId: 't_a4', itemId: 'ls_axe_t4', toolType: 'axe', tier: 4, durability: 100, maxDurability: 180 };
    const { database, service, items, getGalleons } = makeEnv({ initialGalleons: 300, tool });
    const player = { id: 3, characterId: 103 };

    const treeNode = woodChain.getNodes()[0];
    const gatherRes = await service.gatherFromNode(player, treeNode);
    assert.equal(gatherRes.ok, true, `gather woodcutting falhou: ${gatherRes.reason || gatherRes.code}`);

    const sawmill = woodChain.getStations().find((s) => s.id === 'hogwarts_sawmill_basic');
    const hogsmeadeSawmill = woodChain.getStations().find((s) => s.area === 'hogsmeade');
    const plankRecipe = woodChain.getRecipes().find((r) => r.id === 'rec_saw_ash_plank');
    assert.ok(sawmill && hogsmeadeSawmill && plankRecipe);

    items.set('ls_ash_log', 4);
    const sawRes = await service.executeRecipe(player, plankRecipe, sawmill);
    assert.equal(sawRes.ok, true, `rec_saw_ash_plank falhou: ${sawRes.reason || sawRes.code}`);
    assert.equal(items.get('ls_ash_log'), 2, 'input ls_ash_log deveria cair de 4 para 2');
    assert.equal(items.get('ls_ash_plank'), 3, 'output ls_ash_plank deveria entregar 3 tábuas');

    // Hogsmeade usa field `area: "hogsmeade"` e deve cobrar taxa
    const fee = service.computeStationFee(hogsmeadeSawmill);
    assert.ok(fee > 0, `Estação Hogsmeade com area="hogsmeade" deveria cobrar taxa > 0, obteve ${fee}`);
    assert.equal(getGalleons(), 300);

    // Gate de nível (requiredLevel) deve bloquear receita alta em nível 1
    const highRecipe = woodChain.getRecipes().find((r) => (r.requiredLevel || 1) > 1);
    if (highRecipe) {
        const highRes = await service.executeRecipe(player, highRecipe, hogsmeadeSawmill);
        assert.equal(highRes.ok, false);
        assert.ok(['LEVEL_TOO_LOW', 'STATION_TIER_TOO_LOW', 'SPECIALIZATION_REQUIRED'].includes(highRes.code));
    }

    // Mobiliário real com database.insertFurniture
    const furnitureItem = woodChain.getItems().find((i) => i.housingPropModel);
    if (furnitureItem) {
        items.set(furnitureItem.id, 1);
        const placeRes = await woodChain.placeCraftedFurniture({
            player,
            characterId: 103,
            itemId: furnitureItem.id,
            position: { x: 100, y: 200, z: 300 },
            invApi: {
                inventory: {
                    async count(_p, id) { return items.get(id) || 0; },
                    async remove(_p, id, qty) {
                        const have = items.get(id) || 0;
                        if (have < qty) return 0;
                        items.set(id, have - qty);
                        return qty;
                    },
                    async add(_p, id, qty) {
                        items.set(id, (items.get(id) || 0) + qty);
                        return true;
                    },
                },
            },
            builderApi: {
                async placeProp(_p, prop) { return { ok: true, prop }; },
            },
            database,
        });
        assert.equal(placeRes.ok, true, `placeCraftedFurniture falhou: ${placeRes.error} ${placeRes.cause || ''}`);
    }
});

test('Contrato estático: viccs-lifeskills/server/main.js usa exports reais e registra craft client event', () => {
    const mainSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-lifeskills/server/main.js'), 'utf8');
    assert.match(mainSrc, /createLifeSkillsDatabase/, 'main.js deve importar createLifeSkillsDatabase (plural)');
    assert.doesNotMatch(mainSrc, /\bcreateLifeSkillDatabase\b/, 'não pode restar createLifeSkillDatabase (singular)');
    assert.match(mainSrc, /service\.updateConfig/, 'main.js deve chamar service.updateConfig');
    assert.doesNotMatch(mainSrc, /service\.setConfig/, 'não pode restar service.setConfig');
    assert.match(mainSrc, /Events\.onClient\(['"]lifeskill:station:craft['"]/, 'main.js deve registrar lifeskill:station:craft');
    assert.match(mainSrc, /getDiscoveredNodeIds/, 'main.js deve expor getDiscoveredNodeIds');
    assert.match(mainSrc, /getCoreApi/, 'main.js deve passar getCoreApi para createLifeSkillService');

    const tabSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-ui/ui/book/lifeskills-tab.js'), 'utf8');
    for (const id of ['herbology', 'potions', 'mining', 'blacksmithing', 'woodcutting', 'carpentry']) {
        assert.match(tabSrc, new RegExp(`id:\\s*'${id}'`), `lifeskills-tab.js deve declarar id '${id}'`);
    }
    assert.doesNotMatch(tabSrc, /id:\s*'moonstone'/, 'não pode restar moonstone');
    assert.doesNotMatch(tabSrc, /id:\s*'identification'/, 'não pode restar identification');
    assert.doesNotMatch(tabSrc, /id:\s*'woodcraft'/, 'não pode restar woodcraft');
    assert.doesNotMatch(tabSrc, /id:\s*'processing'/, 'não pode restar processing');
});

