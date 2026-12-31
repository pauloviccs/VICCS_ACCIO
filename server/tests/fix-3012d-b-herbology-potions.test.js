'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    HERBOLOGY_POTIONS_DATA,
    computeWiggenweldBonus,
    resolvePotionEffect,
    getStations,
    getNodes,
    getRecipes,
    getItems,
    getTools,
} = require('../resources/viccs-lifeskills/server/chains/herbology-potions');

const ASSETS_DIR = path.resolve(__dirname, '../resources/viccs-ui/ui/assets/hl/lifeskills');
const FW_PREFIX = 'fw://resources/viccs-ui/ui/assets/hl/lifeskills/';

const REQUIRED_ICONS = [
    'UI_T_HerbologyStationClassroom.png',
    'UI_T_PotionStationClassroom.png',
    'UI_T_Sanc_PotionStationSmall.png',
    'UI_T_Sanc_PotionStationMedium.png',
    'UI_T_Sanc_PotionStationLarge.png',
    'UI_T_Sanc_GardenerTools_Wall_01.png',
    'UI_T_Sanc_PotioneerTools_Walls_01.png',
    'UI_T_Fluxweed_Byproduct_Refined.png',
    'UI_T_Mandrake_Byproduct_Refined.png',
    'UI_T_Bitterroot_Byproduct.png',
    'UI_T_Toad_Byproduct_Refined.png',
    'UI_T_WoundCleaning.png',
    'UI_T_EssenceOfDittany.png',
    'UI_T_Edurus.png',
    'UI_T_Maxima.png',
    'UI_T_Sun_Syrup.png',
    'UI_T_Girding.png',
    'UI_T_Dittany.png',
    'UI_T_Mallowsweet_Plant.png',
    'UI_T_Icons_Fluxweed.png',
    'UI_T_Collections_Plants.png',
    'UI_T_Collections_Potions.png',
];

function collectIconUrls(obj, out = new Set()) {
    if (!obj || typeof obj !== 'object') return out;
    if (Array.isArray(obj)) {
        for (const el of obj) collectIconUrls(el, out);
        return out;
    }
    for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string' && v.startsWith(FW_PREFIX)) {
            out.add(v);
        } else if (v && typeof v === 'object') {
            collectIconUrls(v, out);
        }
    }
    return out;
}

test('Frente B: crystalAllowed=false e alt+f/standalonePrompt=false em toda a cadeia', () => {
    assert.equal(HERBOLOGY_POTIONS_DATA.crystalAllowed, false);
    assert.equal(HERBOLOGY_POTIONS_DATA.interactionKey, 'alt+f');
    assert.equal(HERBOLOGY_POTIONS_DATA.standalonePrompt, false);

    for (const item of getItems()) {
        assert.equal(item.crystalAllowed, false, `item ${item.id} deve ter crystalAllowed=false`);
    }
    for (const st of getStations()) {
        assert.equal(st.crystalAllowed, false, `estação ${st.id} deve ter crystalAllowed=false`);
        assert.equal(st.interactionKey, 'alt+f', `estação ${st.id} deve usar alt+f`);
        assert.equal(st.standalonePrompt, false, `estação ${st.id} deve ter standalonePrompt=false`);
    }
    for (const node of getNodes()) {
        assert.equal(node.crystalAllowed, false, `nó ${node.id} deve ter crystalAllowed=false`);
        assert.equal(node.interactionKey, 'alt+f', `nó ${node.id} deve usar alt+f`);
        assert.equal(node.standalonePrompt, false, `nó ${node.id} deve ter standalonePrompt=false`);
    }
    for (const rec of getRecipes()) {
        assert.equal(rec.crystalAllowed, false, `receita ${rec.id} deve ter crystalAllowed=false`);
    }
});

test('Frente B: todos os ícones HL raw declarados existem no disco e os 22 requeridos estão mapeados', () => {
    const urls = collectIconUrls(HERBOLOGY_POTIONS_DATA);
    assert.ok(urls.size >= REQUIRED_ICONS.length);

    const usedNames = new Set();
    for (const url of urls) {
        const filename = url.slice(FW_PREFIX.length);
        usedNames.add(filename);
        const fullPath = path.join(ASSETS_DIR, filename);
        assert.ok(fs.existsSync(fullPath), `Ícone ausente no disco: ${filename} (${fullPath})`);
    }

    for (const reqIcon of REQUIRED_ICONS) {
        assert.ok(usedNames.has(reqIcon), `Ícone requerido não referenciado na cadeia: ${reqIcon}`);
        assert.ok(fs.existsSync(path.join(ASSETS_DIR, reqIcon)), `Ícone requerido não existe: ${reqIcon}`);
    }
});

test('Frente B: ferramentas Foices T1..T4 com equipSlot Tool, durabilidades e neverBreak corretos', () => {
    const tools = getTools();
    assert.equal(tools.length, 4);
    const expected = [
        { id: 'ls_sickle_t1', rarity: 'common', dur: 60, neverBreak: false },
        { id: 'ls_sickle_t2', rarity: 'uncommon', dur: 90, neverBreak: false },
        { id: 'ls_sickle_t3', rarity: 'rare', dur: 140, neverBreak: true },
        { id: 'ls_sickle_t4', rarity: 'arcane', dur: 200, neverBreak: true },
    ];
    for (const exp of expected) {
        const found = tools.find((t) => t.id === exp.id);
        assert.ok(found, `Ferramenta ausente: ${exp.id}`);
        assert.equal(found.kind, 'tool');
        assert.equal(found.equipSlot, 'Tool');
        assert.equal(found.rarity, exp.rarity);
        assert.equal(found.durabilityMax, exp.dur);
        assert.equal(found.neverBreak, exp.neverBreak);
        assert.equal(found.crystalAllowed, false);
    }
});

test('Frente B: estações Hogwarts (0 G, T1-T2) e Hogsmeade (>0 G, T3-T5) com coords reais', () => {
    const stations = getStations();
    assert.equal(stations.length, 4);

    const byId = new Map(stations.map((s) => [s.id, s]));
    assert.equal(byId.get('hogwarts_herbology_bench').feeGalleons, 0);
    assert.equal(byId.get('hogwarts_herbology_bench').minTier, 1);
    assert.equal(byId.get('hogwarts_herbology_bench').maxTier, 2);
    assert.deepEqual(byId.get('hogwarts_herbology_bench').position, { x: 366880, y: -461480, z: -82610 });

    assert.equal(byId.get('hogwarts_potions_basic').feeGalleons, 0);
    assert.equal(byId.get('hogwarts_potions_basic').minTier, 1);
    assert.equal(byId.get('hogwarts_potions_basic').maxTier, 2);
    assert.deepEqual(byId.get('hogwarts_potions_basic').position, { x: 352043, y: -458242, z: -88652.6 });

    assert.ok(byId.get('hogsmeade_apothecary_prep').feeGalleons > 0);
    assert.equal(byId.get('hogsmeade_apothecary_prep').feeGalleons, 6);
    assert.equal(byId.get('hogsmeade_apothecary_prep').minTier, 3);
    assert.equal(byId.get('hogsmeade_apothecary_prep').maxTier, 5);
    assert.deepEqual(byId.get('hogsmeade_apothecary_prep').position, { x: 387190, y: -513840, z: -83219.8 });

    assert.ok(byId.get('hogsmeade_potions_master').feeGalleons > 0);
    assert.equal(byId.get('hogsmeade_potions_master').feeGalleons, 12);
    assert.equal(byId.get('hogsmeade_potions_master').minTier, 3);
    assert.equal(byId.get('hogsmeade_potions_master').maxTier, 5);
    assert.deepEqual(byId.get('hogsmeade_potions_master').position, { x: 387240, y: -513920, z: -83219.8 });
});

test('Frente B: fluxo ponta a ponta coleta -> secar/moer/destilar -> craft de poção', () => {
    const nodes = getNodes();
    assert.equal(nodes.length, 4);
    assert.ok(nodes.some((n) => n.position.x === -7194.08 && n.position.y === 871.59 && n.position.z === 793.63));
    for (const n of nodes) {
        assert.match(n.requiredTool, /^ls_sickle_t/);
        assert.ok(n.respawnSec > 0);
        assert.ok(n.xp > 0);
    }

    // Coleta de todas as 5 ervas brutas está coberta pelos nós
    const droppedItemIds = new Set(nodes.flatMap((n) => n.drops.map((d) => d.itemId)));
    const rawHerbs = ['ls_dittany_raw', 'ls_mallowsweet_raw', 'ls_fluxweed_raw', 'ls_mandrake_raw', 'ls_bitterroot_raw'];
    for (const herb of rawHerbs) {
        assert.ok(droppedItemIds.has(herb), `Erva bruta ${herb} não dropa em nenhum nó`);
    }

    const itemIds = new Set(getItems().map((i) => i.id));
    const stationById = new Map(getStations().map((s) => [s.id, s]));

    // Processos de preparo (secar/moer/destilar)
    const refineRecipes = getRecipes({ kind: 'refine' });
    const processes = new Set(refineRecipes.map((r) => r.process));
    assert.ok(processes.has('dry'));
    assert.ok(processes.has('grind'));
    assert.ok(processes.has('distill'));

    // Simulação de inventário ponta a ponta: coleta -> refino -> craft de todas as poções
    const inv = new Map();
    const add = (id, qty) => inv.set(id, (inv.get(id) || 0) + qty);
    for (const herb of rawHerbs) add(herb, 40);

    for (const rec of refineRecipes) {
        assert.ok(stationById.has(rec.stationId), `Estação inválida em ${rec.id}`);
        assert.ok(itemIds.has(rec.output.itemId), `Output inválido em ${rec.id}`);
        for (let batch = 0; batch < 10; batch++) {
            for (const inp of rec.inputs) {
                assert.ok((inv.get(inp.itemId) || 0) >= inp.amount, `Falta insumo ${inp.itemId} para ${rec.id}`);
                add(inp.itemId, -inp.amount);
            }
            add(rec.output.itemId, rec.output.amount);
        }
    }

    const craftRecipes = getRecipes({ kind: 'craft' });
    const craftedPotions = new Set();
    for (const rec of craftRecipes) {
        assert.ok(stationById.has(rec.stationId), `Estação inválida em ${rec.id}`);
        assert.ok(itemIds.has(rec.output.itemId), `Output inválido em ${rec.id}`);
        if (rec.tier >= 4) {
            assert.equal(rec.requiresSpecialization, true, `Receita T${rec.tier} (${rec.id}) deve exigir especialização`);
        }
        for (const inp of rec.inputs) {
            assert.ok((inv.get(inp.itemId) || 0) >= inp.amount, `Falta preparado ${inp.itemId} para ${rec.id}`);
            add(inp.itemId, -inp.amount);
        }
        add(rec.output.itemId, rec.output.amount);
        craftedPotions.add(rec.output.itemId);
    }

    for (const expectedPotion of [
        'ls_wiggenweld_refined_t2',
        'ls_wiggenweld_refined_t3',
        'ls_edurus_elixir_t2',
        'ls_maxima_draught_t3',
        'ls_sun_syrup_t4',
        'ls_phoenix_tonic_t5',
    ]) {
        assert.ok(craftedPotions.has(expectedPotion), `Poção esperada não craftada: ${expectedPotion}`);
    }
});

test('Frente B: computeWiggenweldBonus escala por tier/qualidade e respeita teto seguro de PvP', () => {
    const t1Common = computeWiggenweldBonus({ itemId: 'native:wiggenweld_potion', tier: 1, quality: 'common' });
    assert.equal(t1Common.healMultiplier, 0.5);
    assert.equal(t1Common.reviveHealth, 35);
    assert.equal(t1Common.bonusPct, 0);
    assert.equal(t1Common.qualityLabel, 'Comum');

    const t2Fine = computeWiggenweldBonus({ itemId: 'ls_wiggenweld_refined_t2', tier: 2, quality: 'fine' });
    assert.ok(t2Fine.healMultiplier > t1Common.healMultiplier);
    assert.ok(t2Fine.reviveHealth > t1Common.reviveHealth);
    assert.equal(t2Fine.qualityLabel, 'Refinada');

    const t3Superior = computeWiggenweldBonus({ itemId: 'ls_wiggenweld_refined_t3', tier: 3, quality: 'superior' });
    assert.ok(t3Superior.healMultiplier > t2Fine.healMultiplier);
    assert.ok(t3Superior.reviveHealth > t2Fine.reviveHealth);
    assert.equal(t3Superior.qualityLabel, 'Superior');

    // Por string ID apenas
    const byId = computeWiggenweldBonus('ls_wiggenweld_refined_t3');
    assert.equal(byId.tier, 3);
    assert.equal(byId.quality, 'superior');

    // Teto PvP: T5 masterwork não ultrapassa healMultiplier=1.0 nem reviveHealth=85
    const t5Master = computeWiggenweldBonus({ itemId: 'ls_phoenix_tonic_t5', tier: 5, quality: 'masterwork' });
    assert.equal(t5Master.healMultiplier, 1.0);
    assert.equal(t5Master.reviveHealth, 85);
    assert.equal(t5Master.qualityLabel, 'Obra-Prima');
    assert.equal(t5Master.pvpCapped, true);

    // Qualidade inválida cai para common
    const fallback = computeWiggenweldBonus({ itemId: 'native:wiggenweld_potion', tier: 1, quality: 'invalid' });
    assert.equal(fallback.quality, 'common');
    assert.equal(fallback.healMultiplier, 0.5);
    assert.equal(fallback.reviveHealth, 35);
});

test('Frente B: resolvePotionEffect resolve Wiggenweld, Edurus, Maxima, Xarope Solar e Tônico Supremo', () => {
    const wig = resolvePotionEffect('ls_wiggenweld_refined_t2');
    assert.equal(wig.isWiggenweld, true);
    assert.ok(wig.healMultiplier > 0.5 && wig.healMultiplier <= 1.0);
    assert.ok(wig.reviveHealth >= 35 && wig.reviveHealth <= 85);

    const edurus = resolvePotionEffect({ itemId: 'ls_edurus_elixir_t2', quality: 'superior' });
    assert.equal(edurus.type, 'armor_buff');
    assert.ok(edurus.buffs.defenseBonusPct > 22);
    assert.ok(edurus.durationSec > 0);

    const maxima = resolvePotionEffect('ls_maxima_draught_t3');
    assert.equal(maxima.type, 'spell_power_buff');
    assert.equal(maxima.buffs.shieldBreak, true);

    const sun = resolvePotionEffect('ls_sun_syrup_t4');
    assert.equal(sun.type, 'regen_stamina_buff');
    assert.ok(sun.buffs.regenHpPerSec > 0);

    const phoenix = resolvePotionEffect('ls_phoenix_tonic_t5');
    assert.equal(phoenix.isPhoenixTonic, true);
    assert.equal(phoenix.isWiggenweld, true);
    assert.equal(phoenix.healMultiplier, 1.0);
    assert.equal(phoenix.reviveHealth, 85);
    assert.ok(phoenix.buffs.defenseBonusPct > 0);
    assert.ok(phoenix.buffs.spellPowerPct > 0);

    assert.equal(resolvePotionEffect('ls_dittany_raw'), null);
});
