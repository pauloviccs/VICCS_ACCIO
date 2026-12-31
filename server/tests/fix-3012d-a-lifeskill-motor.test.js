'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SERVER_ROOT = path.resolve(__dirname, '..');
const LS_ROOT = path.join(SERVER_ROOT, 'resources', 'viccs-lifeskills');

const pkg = require(path.join(LS_ROOT, 'package.json'));
const defaultConfig = require(path.join(LS_ROOT, 'config', 'default.json'));
const balanceManifest = require(path.join(LS_ROOT, 'config', 'balance.manifest.json'));
const { validateManifest, resolveManifestConfig } = require(path.join(SERVER_ROOT, 'resources', 'viccs-core', 'server', 'balanceManifest.js'));

const {
    SKILL_IDS,
    SKILL_META,
    xpRequiredForLevel,
    getTierForLevel,
    getLevelCapForYear,
    applyXp,
    computeCraftQuality,
    getProfessionBonus,
} = require(path.join(LS_ROOT, 'server', 'scale.js'));
const { createLifeSkillsDatabase } = require(path.join(LS_ROOT, 'server', 'database.js'));
const { createLifeSkillService } = require(path.join(LS_ROOT, 'server', 'service.js'));

function createHarness({
    academicYear = 6,
    profession = null,
    initialGalleons = 500,
    initialItems = {},
    equippedTool = null,
    catalogItems = {},
    creditShouldFail = false,
    addShouldFailFor = null,
    nowStart = 1700000000000,
    rngValue = 0.5,
} = {}) {
    let clock = nowStart;
    const eventsLog = [];
    const blipsCalls = [];
    const debitCalls = [];
    const creditCalls = [];
    const wearCalls = [];
    const inventoryCounts = new Map(Object.entries(initialItems));
    const addedEntries = [];
    let balance = initialGalleons;
    let currentTool = equippedTool ? { ...equippedTool } : null;
    const toolSet = new Set();

    const events = {
        emit(name, payload) {
            eventsLog.push({ name, payload });
        },
    };

    const database = createLifeSkillsDatabase({ mysql: null, now: () => clock });

    const inventoryApi = {
        inventory: {
            async count(_player, itemId) {
                return inventoryCounts.get(itemId) || 0;
            },
            async add(_player, itemId, qty, opts = {}) {
                if (addShouldFailFor && addShouldFailFor === itemId) {
                    throw new Error('Inventário cheio');
                }
                const prev = inventoryCounts.get(itemId) || 0;
                inventoryCounts.set(itemId, prev + qty);
                addedEntries.push({ itemId, qty, metadata: opts.metadata || null });
                return true;
            },
            async remove(_player, itemId, qty) {
                const prev = inventoryCounts.get(itemId) || 0;
                if (prev < qty) return 0;
                inventoryCounts.set(itemId, prev - qty);
                return qty;
            },
        },
    };

    const economyApi = {
        policy: {
            async debitWithGuardrail(_player, amount, opts = {}) {
                debitCalls.push({ amount, opts });
                if (opts.currency && opts.currency !== 'galleons') {
                    return { ok: false, reason: 'invalid_currency', error: 'Apenas Galeões.' };
                }
                if (balance < amount) {
                    return { ok: false, reason: 'insufficient_funds', error: 'Saldo insuficiente.' };
                }
                balance -= amount;
                return { ok: true, amount, reference: opts.reference };
            },
            async creditWithGuardrail(_player, amount, opts = {}) {
                creditCalls.push({ amount, opts });
                if (creditShouldFail) {
                    return { ok: false, reason: 'daily_cap_exceeded' };
                }
                balance += amount;
                return { ok: true, amount, reference: opts.reference };
            },
        },
    };

    const charactersApi = {
        profiles: {
            async get() {
                return { academic_year: academicYear };
            },
        },
    };

    const classesApi = {
        professions: {
            async get() {
                return profession;
            },
        },
    };

    const toolsApi = {
        async getEquippedTool(_player, _slot) {
            return currentTool ? { ...currentTool } : null;
        },
        async getEquippedTools() {
            return currentTool ? { main: { ...currentTool } } : {};
        },
        async wearTool(_player, id, amount) {
            wearCalls.push({ id, amount });
            if (!currentTool) return { ok: false, code: 'TOOL_NOT_FOUND' };
            currentTool.durability = Math.max(0, currentTool.durability - amount);
            currentTool.broken = currentTool.durability <= 0;
            toolSet.add(id);
            return {
                ok: true,
                itemId: currentTool.itemId,
                instanceId: currentTool.instanceId,
                durability: currentTool.durability,
                maxDurability: currentTool.maxDurability,
                broken: currentTool.broken,
            };
        },
    };

    const catalogApi = {
        get(id) {
            return catalogItems[id] || null;
        },
        resolve(id) {
            return catalogItems[id] || null;
        },
        price(id) {
            const it = catalogItems[id];
            if (!it) return null;
            return {
                id,
                buyPrice: it.buyPrice ?? 0,
                sellPrice: it.sellPrice ?? 0,
                currency: 'galleons',
                crystalAllowed: false,
            };
        },
    };

    const blipsApi = {
        markers: {
            async upsert(def) {
                blipsCalls.push(def);
                return def;
            },
        },
    };

    const service = createLifeSkillService({
        database,
        getCatalogApi: () => catalogApi,
        getInventoryApi: () => inventoryApi,
        getEconomyApi: () => economyApi,
        getCharactersApi: () => charactersApi,
        getClassesApi: () => classesApi,
        getToolsApi: () => toolsApi,
        getBlipsApi: () => blipsApi,
        events,
        config: defaultConfig,
        now: () => clock,
        rng: () => rngValue,
    });

    const player = { id: 10, characterId: 42 };

    return {
        player,
        database,
        service,
        eventsLog,
        blipsCalls,
        debitCalls,
        creditCalls,
        wearCalls,
        inventoryCounts,
        addedEntries,
        getBalance: () => balance,
        getTool: () => currentTool,
        advanceMs: (ms) => { clock += ms; },
        setAcademicYear: (y) => { academicYear = y; },
        setProfession: (p) => { profession = p; },
        setCreditShouldFail: (v) => { creditShouldFail = v; },
    };
}

test('package.json e manifesto de balanceamento seguem o contrato viccs-core', () => {
    assert.equal(pkg.name, 'viccs-lifeskills');
    assert.equal(pkg.version, '1.0.0');
    assert.equal(pkg.mafiahub.priority, 32);
    assert.deepEqual(pkg.mafiahub.serverScripts, ['server/main.js']);
    assert.deepEqual(pkg.mafiahub.clientScripts, ['client/gather-vfx.js', 'client/main.js', 'client/procedural-nodes.js']);
    assert.deepEqual(pkg.mafiahub.files, ['client/gather-vfx.js', 'client/main.js', 'client/procedural-nodes.js', 'ui/**/*']);
    assert.deepEqual(pkg.mafiahub.exports, ['skills', 'stations', 'recipes', 'potions', 'furniture', 'getDiscoveredNodeIds', 'status']);

    const deps = new Map(pkg.mafiahub.resourceDependencies.map((d) => [d.name, d.version]));
    for (const [dep, ver] of [
        ['hmp-lib', '0.12.0'],
        ['hmp-mysql', '0.12.0'],
        ['hmp-inventory', '0.12.0'],
        ['hmp-blips', '0.12.0'],
        ['viccs-core', '1.0.0'],
        ['viccs-items', '1.0.0'],
        ['viccs-economy', '1.0.0'],
        ['viccs-characters', '1.0.0'],
        ['viccs-classes', '1.0.0'],
        ['viccs-ui', '1.0.0'],
    ]) {
        assert.equal(deps.get(dep), ver, `dependência ausente ou versão divergente: ${dep}`);
    }

    assert.equal(balanceManifest.$schema, 'viccs-balance-manifest');
    assert.equal(balanceManifest.resource, 'viccs-lifeskills');
    assert.equal(balanceManifest.overrideFile, 'viccs-lifeskills.json');
    assert.equal(balanceManifest.defaultFile, 'config/default.json');
    assert.equal(balanceManifest.hotReload, true);
    assert.equal(balanceManifest.restartRequired, false);

    assert.doesNotThrow(() => validateManifest(balanceManifest));
    const resolved = resolveManifestConfig({ manifest: balanceManifest, defaultConfig, overrideData: null });
    assert.equal(resolved.effective.scale.maxLevel, 50);
    assert.equal(resolved.effective.scale.maxTopSpecializations, 2);
    assert.equal(resolved.effective.economy.npcSellMultiplier, 0.65);
});

test('scale.js: 6 ofícios, curva 1..50, tiers T1..T5, cap por ano e Aptitude pós-teto', () => {
    assert.deepEqual(SKILL_IDS, ['herbology', 'potions', 'mining', 'blacksmithing', 'woodcutting', 'carpentry']);
    for (const id of SKILL_IDS) {
        assert.match(SKILL_META[id].icon, /^fw:\/\/resources\/viccs-ui\/ui\/assets\/hl\/lifeskills\//);
    }

    // Curva crescente suave 1..49 e 0 em 50
    let totalXp = 0;
    let prev = 0;
    for (let lv = 1; lv < 50; lv += 1) {
        const req = xpRequiredForLevel(lv);
        assert.ok(req > prev, `XP deve crescer do nível ${lv - 1} para ${lv}`);
        prev = req;
        totalXp += req;
    }
    assert.equal(xpRequiredForLevel(50), 0);
    assert.ok(totalXp > 10000 && totalXp < 1000000, `XP total inesperado: ${totalXp}`);

    // Tiers
    assert.equal(getTierForLevel(1), 'T1');
    assert.equal(getTierForLevel(15), 'T1');
    assert.equal(getTierForLevel(16), 'T2');
    assert.equal(getTierForLevel(24), 'T2');
    assert.equal(getTierForLevel(25), 'T3');
    assert.equal(getTierForLevel(34), 'T3');
    assert.equal(getTierForLevel(35), 'T4');
    assert.equal(getTierForLevel(44), 'T4');
    assert.equal(getTierForLevel(45), 'T5');
    assert.equal(getTierForLevel(50), 'T5');

    // Tetos anuais
    assert.equal(getLevelCapForYear(1, defaultConfig.yearCaps), 15);
    assert.equal(getLevelCapForYear(2, defaultConfig.yearCaps), 22);
    assert.equal(getLevelCapForYear(3, defaultConfig.yearCaps), 30);
    assert.equal(getLevelCapForYear(4, defaultConfig.yearCaps), 38);
    assert.equal(getLevelCapForYear(5, defaultConfig.yearCaps), 44);
    assert.equal(getLevelCapForYear(6, defaultConfig.yearCaps), 50);
    assert.equal(getLevelCapForYear(7, defaultConfig.yearCaps), 50);

    // Trava no teto de ano 1 (15)
    const y1 = applyXp({ level: 1, xp: 0, amount: 500000, academicYear: 1, specialized: true, config: defaultConfig });
    assert.equal(y1.level, 15);
    assert.equal(y1.capped, true);
    assert.equal(y1.cappedReason, 'year_cap');

    // Trava em 30 sem especialização mesmo no ano 6
    const noSpec = applyXp({ level: 28, xp: 0, amount: 500000, academicYear: 6, specialized: false, config: defaultConfig });
    assert.equal(noSpec.level, 30);
    assert.equal(noSpec.capped, true);
    assert.equal(noSpec.cappedReason, 'specialization_required');

    // Pós-teto (50) alimenta Aptitude
    const apt = applyXp({ level: 50, xp: 0, aptitudeLevel: 0, aptitudeXp: 200, amount: 2100, academicYear: 6, specialized: true, config: defaultConfig });
    assert.equal(apt.level, 50);
    assert.equal(apt.aptitudeLevel, 2);
    assert.equal(apt.aptitudeXp, 300);
    assert.equal(apt.aptitudeUp, true);

    // Qualidade de craft
    const lowQ = computeCraftQuality({ skillLevel: 1, aptitudeLevel: 0, toolTier: 1, recipeTier: 1, stationTier: 1, rng: () => 0 });
    const highQ = computeCraftQuality({ skillLevel: 50, aptitudeLevel: 5, toolTier: 5, recipeTier: 4, stationTier: 5, rng: () => 1 });
    assert.equal(lowQ.quality, 'common');
    assert.equal(highQ.quality, 'masterwork');
    assert.ok(highQ.score > lowQ.score);

    // Bônus de profissão
    assert.equal(getProfessionBonus('herbologist', 'herbology', defaultConfig).matched, true);
    assert.equal(getProfessionBonus('herbologist', 'herbology', defaultConfig).xpBonusPct, 15);
    assert.equal(getProfessionBonus('herbologist', 'mining', defaultConfig).matched, false);
    assert.equal(getProfessionBonus({ profession_id: 'wandmaker' }, 'carpentry', defaultConfig).matched, true);
});

test('cap anual de viccs-characters e bônus de profissão de viccs-classes (sem duplicar estado)', async () => {
    const h = createHarness({
        academicYear: 1,
        profession: { profession_id: 'herbologist', profession_label: 'Herbologista' },
    });

    const snap = await h.service.getSnapshot(h.player);
    assert.equal(snap.ok, true);
    assert.equal(snap.academicYear, 1);
    assert.equal(snap.skillsById.herbology.capForYear, 15);
    assert.equal(snap.skillsById.herbology.bonus.matched, true);
    assert.equal(snap.skillsById.herbology.bonus.xpBonusPct, 15);
    assert.equal(snap.skillsById.mining.bonus.matched, false);

    // Bônus de +15% aplicado ao XP de herbologia
    const xpHerb = await h.service.grantSkillXp(h.player, 'herbology', 100);
    assert.equal(xpHerb.ok, true);
    assert.equal(xpHerb.amount, 115);

    // Mining sem bônus
    const xpMine = await h.service.grantSkillXp(h.player, 'mining', 100);
    assert.equal(xpMine.ok, true);
    assert.equal(xpMine.amount, 100);

    // Mesmo dando muito XP no ano 1, trava em 15
    const capped = await h.service.grantSkillXp(h.player, 'herbology', 500000);
    assert.equal(capped.level, 15);
    assert.equal(capped.capped, true);

    // Sobe ano escolar para 6 e continua até 50 + Aptitude com especialização
    h.setAcademicYear(6);
    await h.service.activateSpecialization(h.player, 'herbology');
    const toMax = await h.service.grantSkillXp(h.player, 'herbology', 500000);
    assert.equal(toMax.level, 50);
    assert.ok(toMax.aptitudeLevel > 0);
    assert.ok(h.eventsLog.some((e) => e.name === 'viccs:lifeskill:levelUp'));
    assert.ok(h.eventsLog.some((e) => e.name === 'viccs:lifeskill:aptitudeUp'));
});

test('limite de 2 especializações de topo e respec com taxa (150 G) e cooldown (72h)', async () => {
    const h = createHarness({ academicYear: 6, initialGalleons: 400 });

    const s1 = await h.service.activateSpecialization(h.player, 'herbology');
    assert.equal(s1.ok, true);
    const s2 = await h.service.activateSpecialization(h.player, 'potions');
    assert.equal(s2.ok, true);

    // 3ª especialização bloqueada!
    const s3 = await h.service.activateSpecialization(h.player, 'mining');
    assert.equal(s3.ok, false);
    assert.equal(s3.code, 'MAX_SPECIALIZATIONS_REACHED');

    // Simula nível 35 em herbology para confirmar preservação histórica
    await h.database.upsertProgress(42, 'herbology', { level: 35, xp: 100, aptitude_level: 0, aptitude_xp: 0, specialized: true });

    // Respec cobra 150 G e troca herbology -> mining
    const r1 = await h.service.respecSpecialization(h.player, 'herbology', 'mining');
    assert.equal(r1.ok, true);
    assert.equal(r1.feeGalleons, 150);
    assert.equal(h.getBalance(), 250);
    assert.equal(r1.preservedLevel, 35);

    const herbAfter = await h.database.getProgress(42, 'herbology');
    const mineAfter = await h.database.getProgress(42, 'mining');
    assert.equal(herbAfter.specialized, false);
    assert.equal(herbAfter.level, 35);
    assert.equal(mineAfter.specialized, true);

    // Novo respec antes de 72h bloqueado por cooldown
    h.advanceMs(10 * 3600 * 1000);
    const rBlocked = await h.service.respecSpecialization(h.player, 'potions', 'carpentry');
    assert.equal(rBlocked.ok, false);
    assert.equal(rBlocked.code, 'RESPEC_COOLDOWN');

    // Após 72h permite respec novamente
    h.advanceMs(63 * 3600 * 1000);
    const r2 = await h.service.respecSpecialization(h.player, 'potions', 'carpentry');
    assert.equal(r2.ok, true);
    assert.equal(h.getBalance(), 100);
});

test('gatherFromNode valida ferramenta, desgasta durabilidade, descobre nó e é idempotente', async () => {
    const h = createHarness({
        academicYear: 6,
        equippedTool: {
            toolSlot: 'main',
            instanceId: 'tool_sickle_1',
            itemId: 'ls_sickle_t1',
            toolType: 'sickle',
            tier: 1,
            durability: 1,
            maxDurability: 20,
            broken: false,
        },
        catalogItems: {
            ls_sickle_t1: { id: 'ls_sickle_t1', toolType: 'sickle', tier: 1 },
        },
    });

    const node = {
        id: 'herb_dittany_01',
        skillId: 'herbology',
        label: 'Dittany Silvestre',
        toolType: 'sickle',
        tier: 1,
        minLevel: 1,
        xp: 25,
        position: { x: 100, y: 200, z: 300 },
        drops: [{ itemId: 'ls_dittany_raw', min: 2, max: 2, tier: 1, stage: 'raw' }],
    };

    const g1 = await h.service.gatherFromNode(h.player, node, { ref: 'gather:test:1' });
    assert.equal(g1.ok, true);
    assert.equal(g1.newlyDiscovered, true);
    assert.equal(h.inventoryCounts.get('ls_dittany_raw'), 2);
    assert.equal(h.wearCalls.length, 1);
    assert.equal(h.getTool().durability, 0);
    assert.equal(h.getTool().broken, true);

    // Blip privado registrado para o jogador!
    const nodeBlip = h.blipsCalls.find((b) => b.id === 'ls_node_herb_dittany_01');
    assert.ok(nodeBlip);
    assert.deepEqual(nodeBlip.audience, [h.player]);
    assert.equal(nodeBlip.ttl, 0);

    // Repetição com mesmo ref é idempotente
    const gDup = await h.service.gatherFromNode(h.player, node, { ref: 'gather:test:1' });
    assert.equal(gDup.ok, true);
    assert.equal(gDup.idempotent, true);
    assert.equal(h.inventoryCounts.get('ls_dittany_raw'), 2);

    // Nova coleta com ferramenta quebrada é rejeitada
    const gBroken = await h.service.gatherFromNode(h.player, node, { ref: 'gather:test:2' });
    assert.equal(gBroken.ok, false);
    assert.equal(gBroken.code, 'TOOL_BROKEN');
});

test('executeRecipe: Hogwarts (0 G) vs Hogsmeade (>0 G via debitWithGuardrail) + estorno em falha', async () => {
    const h = createHarness({
        academicYear: 6,
        initialGalleons: 100,
        initialItems: { ls_dittany_raw: 10 },
    });

    const hogwartsStation = { id: 'hog_potions_1', label: 'Bancada de Poções (Hogwarts)', skillId: 'potions', hub: 'hogwarts', tier: 1, feeGalleons: 10, position: { x: 1, y: 2, z: 3 } };
    const hogsmeadeStation = { id: 'hm_potions_3', label: 'Caldeirão J. Pippin (Hogsmeade)', skillId: 'potions', hub: 'hogsmeade', tier: 4, feeGalleons: 20, position: { x: 4, y: 5, z: 6 } };

    h.service.registerStations([hogwartsStation, hogsmeadeStation]);
    const pub = await h.service.publishStationBlips();
    assert.equal(pub.ok, true);
    assert.equal(pub.published, 2);
    assert.ok(h.blipsCalls.every((b) => b.audience === 'all' && b.ttl === 0));

    // Hogwarts cobra 0 G mesmo se feeGalleons > 0 no objeto da estação
    const recipeT1 = {
        id: 'pot_wiggenweld_t1',
        skillId: 'potions',
        tier: 1,
        minLevel: 1,
        stage: 'final',
        xp: 30,
        ingredients: [{ itemId: 'ls_dittany_raw', qty: 2 }],
        output: { itemId: 'wiggenweld_potion', qty: 1, stage: 'final' },
    };

    const cHog = await h.service.executeRecipe(h.player, recipeT1, hogwartsStation, { ref: 'craft:hog:1' });
    assert.equal(cHog.ok, true);
    assert.equal(cHog.feeGalleons, 0);
    assert.equal(h.getBalance(), 100);
    assert.equal(h.debitCalls.length, 0);
    assert.equal(h.inventoryCounts.get('ls_dittany_raw'), 8);
    assert.equal(h.inventoryCounts.get('wiggenweld_potion'), 1);
    assert.ok(cHog.output.metadata.instanceId);
    assert.ok(['common', 'fine', 'superior', 'masterwork'].includes(cHog.output.metadata.quality));

    // Hogsmeade cobra 20 G via debitWithGuardrail
    const cHm = await h.service.executeRecipe(h.player, recipeT1, hogsmeadeStation, { ref: 'craft:hm:1' });
    assert.equal(cHm.ok, true);
    assert.equal(cHm.feeGalleons, 20);
    assert.equal(h.getBalance(), 80);
    assert.equal(h.debitCalls.length, 1);
    assert.equal(h.debitCalls[0].opts.sink, 'station_fee');

    // Tier da estação insuficiente
    const recipeT4 = {
        id: 'pot_master_t4',
        skillId: 'potions',
        tier: 4,
        minLevel: 1,
        stage: 'final',
        ingredients: [{ itemId: 'ls_dittany_raw', qty: 1 }],
        output: { itemId: 'master_elixir', qty: 1 },
    };
    const lowStation = await h.service.executeRecipe(h.player, recipeT4, hogwartsStation, { ref: 'craft:lowst:1' });
    assert.equal(lowStation.ok, false);
    assert.equal(lowStation.code, 'STATION_TIER_TOO_LOW');

    // Receita Tier 4 exige especialização ativa
    const noSpec = await h.service.executeRecipe(h.player, recipeT4, hogsmeadeStation, { ref: 'craft:nospec:1' });
    assert.equal(noSpec.ok, false);
    assert.equal(noSpec.code, 'SPECIALIZATION_REQUIRED');

    // Estorno completo de taxa e ingredientes se entrega do produto falhar
    const hFail = createHarness({
        academicYear: 6,
        initialGalleons: 100,
        initialItems: { ls_dittany_raw: 5 },
        addShouldFailFor: 'wiggenweld_potion',
    });
    const failed = await hFail.service.executeRecipe(hFail.player, recipeT1, hogsmeadeStation, { ref: 'craft:fail:1' });
    assert.equal(failed.ok, false);
    assert.equal(failed.code, 'OUTPUT_DELIVERY_FAILED');
    assert.equal(hFail.getBalance(), 100); // estornou 20 G
    assert.equal(hFail.inventoryCounts.get('ls_dittany_raw'), 5); // devolveu 2 ingredientes
});

test('sellToNpc com preço canônico, rollback em falha e bloqueio total de Cristais', async () => {
    const h = createHarness({
        academicYear: 6,
        initialGalleons: 50,
        initialItems: { ls_dittany_raw: 5, crystal_relic: 1 },
        catalogItems: {
            ls_dittany_raw: { id: 'ls_dittany_raw', buyPrice: 20, sellPrice: 10, crystalAllowed: false },
            crystal_relic: { id: 'crystal_relic', buyPrice: 100, sellPrice: 50, crystalAllowed: true },
        },
    });

    // Venda normal: 10 * 0.65 = 6.5 -> round 7 G/un * 2 = 14 G
    const sOk = await h.service.sellToNpc(h.player, 'ls_dittany_raw', 2, { ref: 'sell:1' });
    assert.equal(sOk.ok, true);
    assert.equal(sOk.unitPrice, 7);
    assert.equal(sOk.totalGalleons, 14);
    assert.equal(h.getBalance(), 64);
    assert.equal(h.inventoryCounts.get('ls_dittany_raw'), 3);

    // Rollback quando creditWithGuardrail falha
    h.setCreditShouldFail(true);
    const sFail = await h.service.sellToNpc(h.player, 'ls_dittany_raw', 2, { ref: 'sell:fail' });
    assert.equal(sFail.ok, false);
    assert.equal(sFail.code, 'CREDIT_FAILED');
    assert.equal(h.getBalance(), 64);
    assert.equal(h.inventoryCounts.get('ls_dittany_raw'), 3); // itens devolvidos!
    h.setCreditShouldFail(false);

    // Bloqueio estrito de Cristais em todos os pontos
    const cItem = await h.service.sellToNpc(h.player, 'crystal_relic', 1);
    assert.equal(cItem.ok, false);
    assert.equal(cItem.code, 'CRYSTALS_FORBIDDEN');

    const cOpt = await h.service.sellToNpc(h.player, 'ls_dittany_raw', 1, { currency: 'crystals' });
    assert.equal(cOpt.ok, false);
    assert.equal(cOpt.code, 'CRYSTALS_FORBIDDEN');

    const cXp = await h.service.grantSkillXp(h.player, 'herbology', 10, { useCrystals: true });
    assert.equal(cXp.ok, false);
    assert.equal(cXp.code, 'CRYSTALS_FORBIDDEN');

    const cSpec = await h.service.activateSpecialization(h.player, 'herbology', { crystalAllowed: true });
    assert.equal(cSpec.ok, false);
    assert.equal(cSpec.code, 'CRYSTALS_FORBIDDEN');

    const cCraft = await h.service.executeRecipe(h.player, { id: 'r1', skillId: 'potions', crystals: 5 }, { id: 's1', tier: 1 });
    assert.equal(cCraft.ok, false);
    assert.equal(cCraft.code, 'CRYSTALS_FORBIDDEN');

    // Payload do livro
    const book = await h.service.buildBookPayload(h.player);
    assert.equal(book.ok, true);
    assert.equal(book.skills.length, 6);
    assert.ok(Array.isArray(book.recentActivity));
    assert.ok(book.recentActivity.length >= 1);
});

test('database.js executa migration idempotente com 4 tabelas MySQL quando disponível', async () => {
    const migrations = [];
    const mockMysql = {
        async migrate(resource, list) {
            migrations.push({ resource, list });
        },
        async query() { return []; },
        async single() { return null; },
    };

    const db = createLifeSkillsDatabase({ mysql: mockMysql });
    const res = await db.ensureSchema();
    assert.equal(res.ok, true);
    assert.equal(res.mode, 'mysql');
    assert.equal(db.isMemoryMode(), false);
    assert.equal(migrations.length, 1);
    assert.equal(migrations[0].resource, 'viccs-lifeskills');
    const stmts = migrations[0].list[0].statements.join('\n');
    assert.match(stmts, /viccs_lifeskill_progress/);
    assert.match(stmts, /viccs_lifeskill_discoveries/);
    assert.match(stmts, /viccs_lifeskill_ledger/);
    assert.match(stmts, /viccs_lifeskill_furniture/);

    // Chamada repetida é no-op idempotente
    await db.ensureSchema();
    assert.equal(migrations.length, 1);
});
