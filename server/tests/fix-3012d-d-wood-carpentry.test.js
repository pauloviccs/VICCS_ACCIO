// ═══════════════════════════════════════════════════════════════
// Fix 3012d — Frente D (Woodcutting → Marcenaria)
// Valida:
//   - config/chains/woodcutting-carpentry.json (ferramentas,
//     itens brutos/refinados/mobiliário, estações, nós, receitas)
//   - crystalAllowed: false em 100% da cadeia
//   - Alt+F / standalonePrompt: false em estações e nós
//   - Hogwarts taxa 0 G vs Hogsmeade taxa > 0 G
//   - PNGs HL raw existem em viccs-ui/ui/assets/hl/lifeskills/
//   - housingPropModel existe em server/data/viccs-builder-catalog.json
//   - Fluxo coleta → serraria → marcenaria
//   - placeCraftedFurniture (sucesso + rollback em falha de spawn e DB)
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    WOOD_CARPENTRY_DATA,
    getStations,
    getNodes,
    getRecipes,
    getItems,
    placeCraftedFurniture,
} = require('../resources/viccs-lifeskills/server/chains/woodcutting-carpentry');

const ASSETS_DIR = path.resolve(__dirname, '../resources/viccs-ui/ui/assets/hl/lifeskills');
const BUILDER_CATALOG_PATH = path.resolve(__dirname, '../data/viccs-builder-catalog.json');
const ICON_PREFIX = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

const builderCatalog = JSON.parse(fs.readFileSync(BUILDER_CATALOG_PATH, 'utf8'));
const builderModels = new Set(builderCatalog.items.map((it) => it.model));

function createMockInventory(initialCounts = {}) {
    const counts = new Map(Object.entries(initialCounts));
    const ops = [];
    return {
        ops,
        counts,
        inventory: {
            async count(_player, itemId) {
                return counts.get(itemId) || 0;
            },
            async remove(_player, itemId, amount = 1) {
                const cur = counts.get(itemId) || 0;
                if (cur < amount) return 0;
                counts.set(itemId, cur - amount);
                ops.push({ op: 'remove', itemId, amount });
                return amount;
            },
            async add(_player, itemId, amount = 1) {
                const cur = counts.get(itemId) || 0;
                counts.set(itemId, cur + amount);
                ops.push({ op: 'add', itemId, amount });
                return true;
            },
        },
    };
}

test('Frente D: estrutura base e contagens do JSON woodcutting-carpentry', () => {
    assert.equal(WOOD_CARPENTRY_DATA.chainId, 'woodcutting-carpentry');
    assert.deepEqual(WOOD_CARPENTRY_DATA.skills, ['woodcutting', 'carpentry']);
    assert.equal(WOOD_CARPENTRY_DATA.tools.length, 4);
    assert.equal(WOOD_CARPENTRY_DATA.items.length, 13);
    assert.equal(getItems().length, 17);
    assert.equal(getItems({ includeTools: false }).length, 13);
    assert.equal(getItems({ stage: 'raw' }).length, 4);
    assert.equal(getItems({ stage: 'refined' }).length, 5);
    assert.equal(getItems({ stage: 'final' }).length, 4);
    assert.equal(getStations().length, 4);
    assert.equal(getNodes().length, 4);
    assert.equal(getRecipes().length, 9);
});

test('Frente D: ferramentas machado T1..T4 respeitam durabilidade e neverBreak', () => {
    const expected = [
        { id: 'ls_axe_t1', rarity: 'common', dur: 65, neverBreak: false },
        { id: 'ls_axe_t2', rarity: 'uncommon', dur: 95, neverBreak: false },
        { id: 'ls_axe_t3', rarity: 'rare', dur: 150, neverBreak: true },
        { id: 'ls_axe_t4', rarity: 'arcane', dur: 220, neverBreak: true },
    ];
    for (const exp of expected) {
        const tool = WOOD_CARPENTRY_DATA.tools.find((t) => t.id === exp.id);
        assert.ok(tool, `Ferramenta ausente: ${exp.id}`);
        assert.equal(tool.equipSlot, 'Tool');
        assert.equal(tool.kind, 'tool');
        assert.equal(tool.rarity, exp.rarity);
        assert.equal(tool.durabilityMax, exp.dur);
        assert.equal(tool.neverBreak, exp.neverBreak);
        assert.equal(tool.crystalAllowed, false);
    }
});

test('Frente D: crystalAllowed=false em 100% dos itens, estações, nós e receitas', () => {
    for (const entry of [
        ...getItems(),
        ...getStations(),
        ...getNodes(),
        ...getRecipes(),
    ]) {
        assert.equal(entry.crystalAllowed, false, `crystalAllowed deve ser false em ${entry.id}`);
    }
});

test('Frente D: estações e nós forçam alt+f e standalonePrompt=false; taxas Hogwarts=0 / Hogsmeade>0', () => {
    const stations = getStations();
    const hogwarts = stations.filter((s) => s.area === 'hogwarts');
    const hogsmeade = stations.filter((s) => s.area === 'hogsmeade');
    assert.equal(hogwarts.length, 2);
    assert.equal(hogsmeade.length, 2);

    for (const s of hogwarts) {
        assert.equal(s.feeGalleons, 0, `${s.id} deve ter taxa 0 G`);
        assert.equal(s.interactionKey, 'alt+f');
        assert.equal(s.standalonePrompt, false);
    }
    for (const s of hogsmeade) {
        assert.ok(s.feeGalleons > 0, `${s.id} deve cobrar taxa em Galeões`);
        assert.equal(s.interactionKey, 'alt+f');
        assert.equal(s.standalonePrompt, false);
    }

    const nodes = getNodes();
    for (const n of nodes) {
        assert.equal(n.interactionKey, 'alt+f');
        assert.equal(n.standalonePrompt, false);
        assert.match(String(n.requiredTool), /^ls_axe_t[1-4]$/);
        assert.ok(n.respawnSec > 0);
        assert.ok(n.xp > 0);
        assert.ok(n.position.x > 360000 && n.position.x < 395000, `${n.id} X fora da faixa Overland verificada`);
        assert.ok(n.position.y < -455000 && n.position.y > -530000, `${n.id} Y fora da faixa Overland verificada`);
    }
});

test('Frente D: todos os PNGs HL referenciados existem no disco', () => {
    const icons = new Set();
    for (const entry of [...getItems(), ...getStations(), ...getNodes(), ...getRecipes()]) {
        if (entry.icon) icons.add(entry.icon);
        if (entry.image) icons.add(entry.image);
    }
    assert.ok(icons.size >= 6);
    for (const uri of icons) {
        assert.ok(uri.startsWith(ICON_PREFIX), `Prefixo de ícone inválido: ${uri}`);
        const filename = uri.slice(ICON_PREFIX.length);
        const fullPath = path.join(ASSETS_DIR, filename);
        assert.ok(fs.existsSync(fullPath), `PNG não encontrado no disco: ${fullPath}`);
    }
});

test('Frente D: todos os mobiliários apontam para modelos reais do viccs-builder-catalog.json', () => {
    const furniture = getItems({ furnitureOnly: true });
    assert.equal(furniture.length, 4);
    const ids = furniture.map((f) => f.id).sort();
    assert.deepEqual(ids, [
        'ls_herb_shelf_t3',
        'ls_master_workbench_t4',
        'ls_study_chair_t2',
        'ls_wooden_bench_t1',
    ]);
    for (const f of furniture) {
        assert.equal(f.stage, 'final');
        assert.ok(
            builderModels.has(f.housingPropModel),
            `Modelo não encontrado em viccs-builder-catalog.json: ${f.housingPropModel}`,
        );
    }
});

test('Frente D: cadeia completa coleta → serraria → marcenaria é consistente', () => {
    const itemMap = new Map(getItems().map((it) => [it.id, it]));
    const stationMap = new Map(getStations().map((s) => [s.id, s]));

    // Simulação lógica de ponta a ponta (sem DB real)
    const bag = new Map();
    const add = (id, qty) => bag.set(id, (bag.get(id) || 0) + qty);
    const craft = (recipeId, times = 1) => {
        const rec = getRecipes().find((r) => r.id === recipeId);
        assert.ok(rec, `Receita ausente: ${recipeId}`);
        assert.ok(stationMap.has(rec.stationId), `Estação inválida: ${rec.stationId}`);
        for (const inp of rec.inputs) {
            assert.ok(itemMap.has(inp.itemId), `Input inválido: ${inp.itemId}`);
            const have = bag.get(inp.itemId) || 0;
            assert.ok(have >= inp.amount * times, `Falta ${inp.itemId} para ${recipeId}`);
            bag.set(inp.itemId, have - inp.amount * times);
        }
        for (const out of rec.outputs) {
            assert.ok(itemMap.has(out.itemId), `Output inválido: ${out.itemId}`);
            add(out.itemId, out.amount * times);
        }
    };

    // Todos os drops de nós são válidos
    for (const node of getNodes()) {
        assert.ok(itemMap.has(node.requiredTool));
        for (const drop of node.drops) {
            assert.ok(itemMap.has(drop.itemId));
        }
    }

    // Coleta simulada → serraria (tábuas + cabos) → marcenaria (banco + poltrona)
    add('ls_ash_log', 4);
    add('ls_oak_log', 4);
    craft('rec_saw_ash_plank', 2);       // 6 tábuas de freixo
    craft('rec_saw_oak_plank', 2);       // 6 tábuas de carvalho
    craft('rec_saw_varnished_handle', 1); // -2 freixo, -1 carvalho -> +2 cabos
    craft('rec_carp_wooden_bench_t1', 1); // -4 freixo -> +1 banco
    craft('rec_carp_study_chair_t2', 1);  // -4 carvalho, -2 cabos -> +1 poltrona

    assert.equal(bag.get('ls_wooden_bench_t1'), 1);
    assert.equal(bag.get('ls_study_chair_t2'), 1);
    assert.equal(bag.get('ls_ash_plank'), 0);
    assert.equal(bag.get('ls_oak_plank'), 1);
    assert.equal(bag.get('ls_varnished_handle'), 0);
});

test('Frente D: placeCraftedFurniture recusa item não-mobiliário e item ausente', async () => {
    const invApi = createMockInventory({ ls_ash_log: 5 });
    let spawned = 0;
    let recorded = 0;
    const builderApi = {
        async placeProp() { spawned += 1; return { ok: true, spawned: true, prop: { propId: 'p1' } }; },
    };
    const database = {
        async recordFurniture() { recorded += 1; return { ok: true }; },
    };

    const r1 = await placeCraftedFurniture({
        player: { id: 1, name: 'Teste' },
        characterId: 77,
        itemId: 'ls_ash_log',
        position: { x: 366840, y: -461590, z: -82610 },
        invApi,
        builderApi,
        database,
    });
    assert.equal(r1.ok, false);
    assert.equal(r1.error, 'not_furniture_item');

    const r2 = await placeCraftedFurniture({
        player: { id: 1, name: 'Teste' },
        characterId: 77,
        itemId: 'ls_wooden_bench_t1',
        position: { x: 366840, y: -461590, z: -82610 },
        invApi,
        builderApi,
        database,
    });
    assert.equal(r2.ok, false);
    assert.equal(r2.error, 'item_not_in_inventory');
    assert.equal(spawned, 0);
    assert.equal(recorded, 0);
});

test('Frente D: placeCraftedFurniture sucesso via builderApi + database.recordFurniture', async () => {
    const invApi = createMockInventory({ ls_wooden_bench_t1: 1 });
    const placed = [];
    const dbRows = [];

    const builderApi = {
        async placeProp(_player, propInput) {
            placed.push(propInput);
            return { ok: true, spawned: true, prop: { ...propInput } };
        },
        async removeProp() { return { ok: true }; },
    };
    const database = {
        async recordFurniture(row) {
            dbRows.push(row);
            return { ok: true, id: 101, ...row };
        },
    };

    const res = await placeCraftedFurniture({
        player: { id: 2, name: 'Artur' },
        characterId: 42,
        itemId: 'ls_wooden_bench_t1',
        position: { x: 366895, y: -461550, z: -82610 },
        rotation: { pitch: 0, yaw: 90, roll: 0 },
        mapId: 'Overland',
        invApi,
        builderApi,
        database,
    });

    assert.equal(res.ok, true);
    assert.equal(res.characterId, 42);
    assert.equal(res.itemId, 'ls_wooden_bench_t1');
    assert.equal(res.model, '/Game/Gameplay/Stations/Bench/Props/SM_HW_WoodenBench_A_2P.SM_HW_WoodenBench_A_2P');
    assert.equal(invApi.counts.get('ls_wooden_bench_t1'), 0);
    assert.equal(placed.length, 1);
    assert.equal(dbRows.length, 1);
    assert.equal(dbRows[0].characterId, 42);
    assert.equal(dbRows[0].propId, res.propId);
});

test('Frente D: placeCraftedFurniture faz rollback do item se spawn falhar', async () => {
    const invApi = createMockInventory({ ls_study_chair_t2: 1 });
    let dbCalled = false;

    const builderApi = {
        async placeProp() {
            return { ok: false, spawned: false, error: 'Célula cheia' };
        },
    };
    const database = {
        async recordFurniture() {
            dbCalled = true;
            return { ok: true };
        },
    };

    const res = await placeCraftedFurniture({
        player: { id: 3, name: 'Bia' },
        characterId: 99,
        itemId: 'ls_study_chair_t2',
        position: { x: 385340, y: -521710, z: -81896.8 },
        invApi,
        builderApi,
        database,
    });

    assert.equal(res.ok, false);
    assert.equal(res.error, 'spawn_failed');
    assert.equal(res.rolledBack, true);
    assert.equal(res.inventoryRestored, true);
    assert.equal(dbCalled, false);
    assert.equal(invApi.counts.get('ls_study_chair_t2'), 1);
});

test('Frente D: placeCraftedFurniture fallback worldObjectApi + rollback se DB falhar', async () => {
    const invApi = createMockInventory({ ls_herb_shelf_t3: 1 });
    let destroyed = false;
    const worldObjectApi = {
        create(key, model, opts) {
            assert.ok(key.startsWith('ls_furn_'));
            assert.ok(builderModels.has(model));
            assert.equal(opts.collision, true);
            return {
                id: 505,
                destroy() { destroyed = true; },
            };
        },
    };
    const database = {
        async recordFurniture() {
            throw new Error('MySQL offline');
        },
    };

    const res = await placeCraftedFurniture({
        player: { id: 4, name: 'Caio' },
        characterId: 123,
        itemId: 'ls_herb_shelf_t3',
        position: { x: 385390, y: -521680, z: -81896.8 },
        invApi,
        worldObjectApi,
        database,
    });

    assert.equal(res.ok, false);
    assert.equal(res.error, 'db_record_failed');
    assert.equal(res.rolledBack, true);
    assert.equal(res.propCleaned, true);
    assert.equal(res.inventoryRestored, true);
    assert.equal(destroyed, true);
    assert.equal(invApi.counts.get('ls_herb_shelf_t3'), 1);
});
