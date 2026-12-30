'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const defaultConfig = require('../config/default.json');
const balanceManifest = require('../config/balance.manifest.json');
const {
    ALLOWED_EFFECT_HOOKS,
    ALLOWED_EFFECT_HOOK_SET,
    SECTORS,
    TALENT_NODES,
    NODE_MAP,
    getCountsBySector,
    validateCatalogIntegrity,
} = require('../server/catalog');
const { createDatabase } = require('../server/database');
const {
    computeAvailablePoints,
    computeModifiersFromUnlocked,
    computePersonality,
    createTalentService,
} = require('../server/service');

const ASSETS_DIR = path.resolve(__dirname, '..', 'ui', 'assets', 'hl', 'talents');

test('manifest & config enforce confirmed 60-point cap (lvl 1 = 1, lvl 60 = 60)', () => {
    assert.equal(balanceManifest.$schema, 'viccs-balance-manifest');
    assert.equal(balanceManifest.$version, '1.0.0');
    assert.equal(balanceManifest.overrideFile, 'viccs-talents.json');
    assert.equal(defaultConfig.progression.startingPointsAtLevel1, 1);
    assert.equal(defaultConfig.progression.pointsPerLevelUp, 1);
    assert.equal(defaultConfig.progression.maxLevel, 60);
    assert.equal(defaultConfig.progression.maxTalentPoints, 60);
    assert.equal(defaultConfig.respec.allowCrystals, false);

    assert.equal(computeAvailablePoints(1, defaultConfig.progression), 1);
    assert.equal(computeAvailablePoints(2, defaultConfig.progression), 2);
    assert.equal(computeAvailablePoints(30, defaultConfig.progression), 30);
    assert.equal(computeAvailablePoints(60, defaultConfig.progression), 60);
    // Mesmo se um sistema externo passar nível 100, teto permanece 60
    assert.equal(computeAvailablePoints(100, defaultConfig.progression), 60);
});

test('catalog has 50 nodes across 5 HL sectors, valid DAG reachability and ZERO placebo nodes', () => {
    const integrity = validateCatalogIntegrity();
    assert.equal(integrity.ok, true, `Erros no catálogo: ${integrity.errors.join('; ')}`);

    assert.equal(SECTORS.length, 5);
    assert.ok(TALENT_NODES.length >= 45 && TALENT_NODES.length <= 55, `Esperado 45..55 nós, recebido ${TALENT_NODES.length}`);

    const counts = getCountsBySector();
    for (const s of SECTORS) {
        assert.ok(counts[s.id] >= 9, `Setor ${s.id} com poucos nós: ${counts[s.id]}`);
    }

    const usedHooks = new Set();
    for (const node of TALENT_NODES) {
        const keys = Object.keys(node.effects);
        assert.ok(keys.length > 0, `Nó placebo encontrado: ${node.id}`);
        for (const k of keys) {
            assert.ok(ALLOWED_EFFECT_HOOK_SET.has(k), `Hook fora da allowlist em ${node.id}: ${k}`);
            usedHooks.add(k);
        }
    }

    // Confirma que todos os 19 hooks reais da allowlist estão efetivamente cobertos
    for (const hook of ALLOWED_EFFECT_HOOKS) {
        assert.ok(usedHooks.has(hook), `Hook real não utilizado em nenhum talento: ${hook}`);
    }
});

test('every talent icon PNG and UI asset exists on disk in ui/assets/hl/talents/', () => {
    const required = new Set(TALENT_NODES.map((n) => n.icon));
    required.add('UI_T_TalentPointIcon.png');
    required.add('UI_T_FG_Talents.png');

    for (const file of required) {
        const full = path.join(ASSETS_DIR, file);
        assert.equal(fs.existsSync(full), true, `PNG ausente em disco: ${file}`);
        const stat = fs.statSync(full);
        assert.ok(stat.size > 0, `PNG vazio: ${file}`);
    }
});

test('path validation blocks disconnected nodes, duplicates and overspending', async () => {
    const db = createDatabase();
    const service = createTalentService({ database: db, config: defaultConfig });

    // Tenta pular raiz no nível 1
    const skipRoot = await service.unlockNode(10, 'spells_levioso', { level: 1 });
    assert.equal(skipRoot.ok, false);
    assert.equal(skipRoot.code, 'prerequisite_missing');

    // Desbloqueia raiz válida no nível 1
    const rootOk = await service.unlockNode(10, 'spells_accio_root', { level: 1 });
    assert.equal(rootOk.ok, true);
    assert.equal(rootOk.state.pointsSpent, 1);
    assert.equal(rootOk.state.pointsRemaining, 0);

    // Duplicado rejeitado
    const dup = await service.unlockNode(10, 'spells_accio_root', { level: 5 });
    assert.equal(dup.ok, false);
    assert.equal(dup.code, 'already_unlocked');

    // Sem pontos suficientes
    const noPts = await service.unlockNode(10, 'spells_levioso', { level: 1 });
    assert.equal(noPts.ok, false);
    assert.equal(noPts.code, 'insufficient_points');

    // Desbloqueia keystone direto sem pré-requisitos
    const skipKey = await service.unlockNode(10, 'spells_archmage_keystone', { level: 60 });
    assert.equal(skipKey.ok, false);
    assert.equal(skipKey.code, 'prerequisite_missing');

    // Caminho válido completo até keystone de Feitiços
    for (const id of ['spells_levioso', 'spells_depulso', 'spells_incendio', 'spells_confringo', 'spells_diffindo', 'spells_glacius', 'spells_bombarda', 'spells_archmage_keystone']) {
        const res = await service.unlockNode(10, id, { level: 20 });
        assert.equal(res.ok, true, `Falha ao desbloquear ${id}: ${res.reason}`);
    }

    const mods = await service.getPlayerModifiers(10);
    assert.ok(mods.spells.damageMult > 1.3, `Esperado dano elevado, obtido ${mods.spells.damageMult}`);
    assert.ok(mods.needs.shieldMaxBonus < 0, 'Keystone Transmutação Suprema deve aplicar trade-off real de escudo');
    assert.ok(mods.spells.manaCostMult > 1.0, 'Trade-off de custo de mana deve refletir nos modificadores');
});

test('emergent personality reflects sector distribution and hybrid builds', () => {
    const empty = computePersonality([]);
    assert.equal(empty.archetypeId, 'awakening_apprentice');
    assert.equal(empty.pointsSpent, 0);

    const scholar = computePersonality(['sanc_av_root', 'sanc_edurus', 'sanc_maxima', 'sanc_cabbage']);
    assert.equal(scholar.dominantSector, 'sanctuary');
    assert.equal(scholar.archetypeId, 'sanctuary_scholar');
    assert.equal(scholar.distribution.sanctuary, 100);

    const hybrid = computePersonality(['spells_accio_root', 'spells_levioso', 'curses_jinx_root', 'curses_long']);
    assert.equal(hybrid.isHybrid, true);
    assert.equal(hybrid.archetypeId, 'tempest_warlock');
    const sum = Object.values(hybrid.distribution).reduce((a, b) => a + b, 0);
    assert.equal(sum, 100);
});

test('respec enforces Galeões only and blocks Cristais', async () => {
    const db = createDatabase();
    const service = createTalentService({ database: db, config: defaultConfig });

    await service.unlockNode(77, 'core_focus_root', { level: 5 });
    await service.unlockNode(77, 'core_dodge_flow', { level: 5 });

    const crystalTry = await service.respec(77, {
        level: 5,
        paymentCurrency: 'crystals',
        debitGalleons: async () => ({ ok: true }),
    });
    assert.equal(crystalTry.ok, false);
    assert.equal(crystalTry.code, 'ERR_TALENT_RESPEC_GALLEONS_ONLY');

    let charged = 0;
    const okRespec = await service.respec(77, {
        level: 5,
        paymentCurrency: 'galleons',
        debitGalleons: async (amount) => {
            charged = amount;
            return { ok: true, balanceAfter: 200 - amount };
        },
    });
    assert.equal(okRespec.ok, true);
    assert.equal(charged, 30);
    assert.equal(okRespec.refundedPoints, 2);
    assert.equal(okRespec.state.unlockedIds.length, 0);
    assert.equal(okRespec.state.pointsRemaining, 5);
    assert.equal(okRespec.state.galleons, 170);
    assert.equal(okRespec.state.respecCount, 1);

    const modsAfter = computeModifiersFromUnlocked(okRespec.state.unlockedIds, defaultConfig.limits);
    assert.equal(modsAfter.needs.manaMaxBonus, 0);
    assert.equal(modsAfter.spells.damageMult, 1);
    assert.ok(NODE_MAP.core_focus_root);
});

test('UI CSS contains ZERO backdrop-filter', () => {
    const cssPath = path.resolve(__dirname, '..', 'ui', 'styles.css');
    const css = fs.readFileSync(cssPath, 'utf8');
    assert.equal(/backdrop-filter/i.test(css), false, 'styles.css NÃO pode usar backdrop-filter (CEF performance)');
});
