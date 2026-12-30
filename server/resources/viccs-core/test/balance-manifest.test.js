// ═══════════════════════════════════════════════════════════════
// VICCS Accio — Testes do Manifesto de Balanceamento e Fase 0
// Arquivo: server/resources/viccs-core/test/balance-manifest.test.js
// ═══════════════════════════════════════════════════════════════

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
    BALANCE_MANIFEST_SCHEMA,
    BALANCE_MANIFEST_VERSION,
    DENYLIST_OVERRIDE_FILES,
    resolveOverridesDir,
    isOverrideFileAllowed,
    validateManifest,
    resolveManifestConfig,
    loadManifest,
    loadWithManifest,
    listManifests,
    createOverrideWatcher,
} = require('../server/balanceManifest');
const { loadXpConfig, createXpService } = require('../server/xpService');
const { mergeSpellBalanceConfig, getSpellMeta } = require('../../viccs-spells/server/service');

const SERVER_ROOT = path.resolve(__dirname, '..', '..', '..');
const RESOURCES_DIR = path.join(SERVER_ROOT, 'resources');

function makeTempDir(prefix = 'viccs-balance-') {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('todos os 6 manifestos do escopo são válidos, únicos e livres de denylist', () => {
    const expectedResources = [
        'viccs-classes',
        'viccs-core',
        'viccs-economy',
        'viccs-needs',
        'viccs-spells',
        'viccs-zones',
    ];
    const manifests = expectedResources.map((resource) => {
        const manifestPath = path.join(RESOURCES_DIR, resource, 'config', 'balance.manifest.json');
        return { resource, manifestPath, manifest: loadManifest(manifestPath) };
    });

    const seenOverrides = new Set();
    for (const entry of manifests) {
        const m = entry.manifest;
        assert.equal(m.$schema, BALANCE_MANIFEST_SCHEMA);
        assert.equal(m.$version, BALANCE_MANIFEST_VERSION);
        assert.equal(isOverrideFileAllowed(m.overrideFile, m), true);
        assert.equal(seenOverrides.has(m.overrideFile), false, `overrideFile duplicado: ${m.overrideFile}`);
        seenOverrides.add(m.overrideFile);
    }

    // viccs-spells NÃO pode expor slotCount (teto rígido MAX_SPELL_SLOTS = 4)
    const spellsManifest = manifests.find((m) => m.resource === 'viccs-spells').manifest;
    assert.equal(spellsManifest.fields.some((f) => String(f.path).includes('slotCount')), false);
    assert.equal(spellsManifest.collections.some((c) => c.mapPath === 'spells'), true);

    // viccs-economy deve expor collection de items
    const ecoManifest = manifests.find((m) => m.resource === 'viccs-economy').manifest;
    assert.equal(ecoManifest.collections.some((c) => c.mapPath === 'items'), true);

    // listManifests descobre manifestos em diretório isolado
    const tmpResources = makeTempDir('viccs-list-');
    try {
        for (const entry of manifests) {
            const destDir = path.join(tmpResources, entry.resource, 'config');
            fs.mkdirSync(destDir, { recursive: true });
            fs.copyFileSync(entry.manifestPath, path.join(destDir, 'balance.manifest.json'));
        }
        const discovered = listManifests(tmpResources);
        assert.deepEqual(discovered.map((m) => m.resource), expectedResources);
    } finally {
        fs.rmSync(tmpResources, { recursive: true, force: true });
    }
});

test('resolveOverridesDir usa ACCIO_OVERRIDES_DIR ou fallback <serverRoot>/data/overrides', () => {
    const prev = process.env.ACCIO_OVERRIDES_DIR;
    try {
        delete process.env.ACCIO_OVERRIDES_DIR;
        assert.equal(
            resolveOverridesDir('/srv/accio'),
            path.resolve('/srv/accio', 'data', 'overrides'),
        );

        process.env.ACCIO_OVERRIDES_DIR = path.join(os.tmpdir(), 'custom-accio-ov');
        assert.equal(
            resolveOverridesDir('/srv/accio'),
            path.resolve(process.env.ACCIO_OVERRIDES_DIR),
        );
    } finally {
        if (prev === undefined) delete process.env.ACCIO_OVERRIDES_DIR;
        else process.env.ACCIO_OVERRIDES_DIR = prev;
    }
});

test('allowlist e denylist estritas bloqueiam arquivos sensíveis, não declarados e traversal', () => {
    const validManifest = {
        $schema: BALANCE_MANIFEST_SCHEMA,
        $version: BALANCE_MANIFEST_VERSION,
        resource: 'viccs-test',
        label: 'Teste',
        overrideFile: 'viccs-test-balance.json',
        defaultFile: 'config/default.json',
        hotReload: true,
        restartRequired: false,
        fields: [
            { path: 'rate', type: 'number', label: 'Taxa', category: 'Geral', min: 0, max: 10, step: 1, default: 2, unit: 'x' },
        ],
    };

    for (const blocked of DENYLIST_OVERRIDE_FILES) {
        assert.equal(isOverrideFileAllowed(blocked, [blocked]), false, `Denylist deve bloquear ${blocked}`);
        assert.throws(() => validateManifest({ ...validManifest, overrideFile: blocked }), /denylist/i);
    }

    assert.equal(isOverrideFileAllowed('outro-arquivo.json', validManifest), false);
    assert.equal(isOverrideFileAllowed('../viccs-test-balance.json', validManifest), false);
    assert.equal(isOverrideFileAllowed('sub/viccs-test-balance.json', validManifest), false);
    assert.equal(isOverrideFileAllowed('viccs-test-balance.json', validManifest), true);
});

test('resolução 3 vias trata default novo, override válido, clamp com WARN, conflito e órfãs', () => {
    const warns = [];
    const logger = { warn: (m) => warns.push(String(m)) };

    const manifest = {
        $schema: BALANCE_MANIFEST_SCHEMA,
        $version: BALANCE_MANIFEST_VERSION,
        resource: 'viccs-demo',
        label: 'Demo',
        overrideFile: 'viccs-demo.json',
        defaultFile: 'config/default.json',
        hotReload: true,
        restartRequired: false,
        fields: [
            { path: 'alpha', type: 'number', label: 'Alpha', category: 'Base', min: 1, max: 10, step: 1, default: 5, unit: 'u' },
            { path: 'beta', type: 'number', label: 'Beta', category: 'Base', min: 0, max: 100, step: 1, default: 20, unit: 'u' },
            { path: 'gamma', type: 'number', label: 'Gamma', category: 'Base', min: 0, max: 50, step: 1, default: 12, unit: 'u' },
            { path: 'delta', type: 'number', label: 'Delta', category: 'Base', min: 0, max: 100, step: 1, default: 30, unit: 'u' },
        ],
        collections: [
            {
                mapPath: 'items',
                label: 'Itens',
                category: 'Itens',
                itemFields: [
                    { key: 'buyPrice', type: 'number', label: 'Compra', min: 0, max: 500, step: 1, unit: 'G' },
                ],
            },
        ],
    };

    const defaultConfig = {
        alpha: 5,   // sem override -> usa default novo
        beta: 20,   // override válido -> vence
        gamma: 12,  // override acima de max -> clamp para 50 + WARN
        delta: 40,  // default mudou desde snapshot (30 -> 40) -> conflito sem apagar override (25)
        items: {
            wand: { buyPrice: 12 },
        },
    };

    const overrideData = {
        $defaultSnapshot: {
            delta: 30,
        },
        beta: 33,
        gamma: 999,
        delta: 25,
        legacyRemovedKey: 'keep-on-disk',
        items: {
            wand: { buyPrice: 18, removedItemField: true },
            ghost_item: { buyPrice: 10 },
        },
    };

    const res = resolveManifestConfig({ manifest, defaultConfig, overrideData, logger });

    assert.equal(res.effective.alpha, 5);
    assert.equal(res.effective.beta, 33);
    assert.equal(res.effective.gamma, 50);
    assert.equal(res.effective.delta, 25);
    assert.equal(res.effective.items.wand.buyPrice, 18);
    assert.equal(res.effective.items.wand.removedItemField, undefined);
    assert.equal(res.effective.items.ghost_item, undefined);
    assert.equal(res.effective.legacyRemovedKey, undefined);

    assert.equal(res.hasConflicts, true);
    assert.equal(res.conflicts.length, 1);
    assert.equal(res.conflicts[0].path, 'delta');
    assert.equal(res.conflicts[0].conflict, true);
    assert.equal(res.conflicts[0].defaultSnapshotValue, 30);
    assert.equal(res.conflicts[0].defaultValue, 40);
    assert.equal(res.clamped.length, 1);
    assert.equal(res.clamped[0].path, 'gamma');
    assert.ok(res.orphans.includes('legacyRemovedKey'));
    assert.ok(res.orphans.includes('items.wand.removedItemField'));
    assert.ok(res.orphans.includes('items.ghost_item'));
    assert.ok(warns.some((w) => w.includes('clamp')));
    assert.ok(warns.some((w) => w.includes('Conflito 3 vias')));
});

test('loadWithManifest lê overrides externos e faz fallback seguro para legacy apenas se permitido', () => {
    const tmp = makeTempDir();
    const overridesDir = path.join(tmp, 'overrides');
    const legacyDir = path.join(tmp, 'data');
    fs.mkdirSync(overridesDir, { recursive: true });
    fs.mkdirSync(legacyDir, { recursive: true });

    const manifest = {
        $schema: BALANCE_MANIFEST_SCHEMA,
        $version: BALANCE_MANIFEST_VERSION,
        resource: 'viccs-spells',
        label: 'Spells',
        overrideFile: 'viccs-spells-balance.json',
        defaultFile: 'config/balance.default.json',
        hotReload: true,
        restartRequired: false,
        fields: [
            { path: 'global.damageMultiplier', type: 'number', label: 'Dano', category: 'Mult', min: 0, max: 5, step: 0.1, default: 1, unit: 'x' },
        ],
    };

    const legacyPath = path.join(legacyDir, 'viccs-spells-balance.json');
    fs.writeFileSync(legacyPath, JSON.stringify({ global: { damageMultiplier: 1.5 } }), 'utf8');

    const fromLegacy = loadWithManifest({
        manifest,
        defaultConfig: { global: { damageMultiplier: 1.0 } },
        overridesDir,
        legacyOverridePath: legacyPath,
    });
    assert.equal(fromLegacy.sourceLayer, 'legacy');
    assert.equal(fromLegacy.effective.global.damageMultiplier, 1.5);

    const extPath = path.join(overridesDir, 'viccs-spells-balance.json');
    fs.writeFileSync(extPath, JSON.stringify({ global: { damageMultiplier: 2.0 } }), 'utf8');
    const fromOverrides = loadWithManifest({
        manifest,
        defaultConfig: { global: { damageMultiplier: 1.0 } },
        overridesDir,
        legacyOverridePath: legacyPath,
    });
    assert.equal(fromOverrides.sourceLayer, 'overrides');
    assert.equal(fromOverrides.effective.global.damageMultiplier, 2.0);

    // legacyOverridePath com arquivo na denylist é ignorado
    const badLegacy = path.join(legacyDir, 'viccs-core.json');
    fs.writeFileSync(badLegacy, JSON.stringify({ global: { damageMultiplier: 4.9 } }), 'utf8');
    fs.rmSync(extPath);
    const blocked = loadWithManifest({
        manifest,
        defaultConfig: { global: { damageMultiplier: 1.0 } },
        overridesDir,
        legacyOverridePath: badLegacy,
    });
    assert.equal(blocked.sourceLayer, 'default');
    assert.equal(blocked.effective.global.damageMultiplier, 1.0);

    fs.rmSync(tmp, { recursive: true, force: true });
});

test('createOverrideWatcher detecta criação, mudança de mtime, JSON inválido e remoção', () => {
    const tmp = makeTempDir();
    const target = path.join(tmp, 'viccs-xp.json');
    const events = [];
    const errors = [];

    const watcher = createOverrideWatcher({
        overridesDir: tmp,
        overrideFile: 'viccs-xp.json',
        intervalMs: 5000,
        allowlist: ['viccs-xp.json'],
        onReload: (ev) => events.push(ev),
        logger: { error: (m) => errors.push(String(m)) },
    });

    // Inicialização sem arquivo
    assert.equal(watcher.checkNow().changed, false);

    // Criação
    fs.writeFileSync(target, JSON.stringify({ curve: { baseLevelXp: 120 } }), 'utf8');
    const now1 = new Date(Date.now() + 2000);
    fs.utimesSync(target, now1, now1);
    assert.equal(watcher.checkNow().changed, true);
    assert.equal(events.at(-1).exists, true);
    assert.equal(events.at(-1).data.curve.baseLevelXp, 120);

    // JSON malformado -> não dispara onReload nem quebra
    fs.writeFileSync(target, '{broken', 'utf8');
    const now2 = new Date(Date.now() + 4000);
    fs.utimesSync(target, now2, now2);
    assert.equal(watcher.checkNow().changed, false);
    assert.equal(events.length, 1);
    assert.equal(errors.length, 1);

    // Remoção
    fs.rmSync(target);
    assert.equal(watcher.checkNow().changed, true);
    assert.equal(events.at(-1).exists, false);
    assert.equal(events.at(-1).data, null);

    fs.rmSync(tmp, { recursive: true, force: true });
});

test('Fase 0: xpService faz deepMergePlain, bloqueia ready:false e lê ACCIO_OVERRIDES_DIR', async () => {
    const tmp = makeTempDir();
    const prev = process.env.ACCIO_OVERRIDES_DIR;
    try {
        process.env.ACCIO_OVERRIDES_DIR = tmp;
        fs.writeFileSync(
            path.join(tmp, 'viccs-xp.json'),
            JSON.stringify({
                sources: {
                    spell_learned: { defaultAmount: 77 },
                    mob_defeated: { defaultAmount: 30, ready: false },
                },
            }),
            'utf8',
        );

        const cfg = loadXpConfig();
        // Partial override preserva label/enabled/ready!
        assert.equal(cfg.sources.spell_learned.defaultAmount, 77);
        assert.equal(cfg.sources.spell_learned.label, 'Feitiço aprendido no minigame');
        assert.equal(cfg.sources.spell_learned.enabled, true);
        assert.equal(cfg.sources.spell_learned.ready, true);
        assert.equal(cfg.sources.mob_defeated.ready, false);

        const xpSvc = createXpService({
            database: {
                getCharacterXp: async () => null,
                getXpLedgerByReference: async () => null,
                recordXpGrantAtomic: async () => { throw new Error('não deveria gravar'); },
            },
            config: cfg,
            logger: { info() {}, warn() {}, debug() {} },
        });

        const blockedMob = await xpSvc.grant({
            characterId: 10,
            source: 'mob_defeated',
            reason: 'Teste',
            reference: 'mob:10:test',
        });
        assert.equal(blockedMob.ok, false);
        assert.equal(blockedMob.reason, 'source_not_ready');
    } finally {
        if (prev === undefined) delete process.env.ACCIO_OVERRIDES_DIR;
        else process.env.ACCIO_OVERRIDES_DIR = prev;
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('Fase 0: multiplicador 0 em viccs-spells não vira 1, examples e defaults estão consistentes', () => {
    const merged = mergeSpellBalanceConfig(
        [{ id: 'Stupefy', manaCost: 10, manaDrainPerSecond: 0, cooldownSeconds: 4, damage: 20 }],
        { global: { manaMultiplier: 0, cooldownMultiplier: 0, damageMultiplier: 0 } },
    );
    assert.equal(merged[0].manaCost, 0);
    assert.equal(merged[0].cooldownSeconds, 0);
    assert.equal(merged[0].damage, 0);

    const meta = getSpellMeta('CustomSpell', [], {
        global: { manaMultiplier: 0, cooldownMultiplier: 0, damageMultiplier: 0 },
        spells: { CustomSpell: { manaCost: 10, cooldownSeconds: 5, damage: 15 } },
    });
    assert.equal(meta.manaCost, 0);
    assert.equal(meta.cooldownSeconds, 0);
    assert.equal(meta.damage, 0);

    // viccs-spells.example.json
    const spellsExample = JSON.parse(fs.readFileSync(path.join(SERVER_ROOT, 'data', 'viccs-spells.example.json'), 'utf8'));
    assert.equal(spellsExample.panel.slotCount, 4);
    assert.equal(spellsExample.starter.initialSlots.length, 4);

    // viccs-needs/config/default.json sem chaves duplicadas
    const needsDefaultRaw = fs.readFileSync(path.join(RESOURCES_DIR, 'viccs-needs', 'config', 'default.json'), 'utf8');
    assert.equal((needsDefaultRaw.match(/"starvationIntervalMs"/g) || []).length, 1);
    assert.equal((needsDefaultRaw.match(/"starvationEnabled"/g) || []).length, 1);
    assert.equal((needsDefaultRaw.match(/"shieldEnabled"/g) || []).length, 1);

    // viccs-needs.example.json alinhado ao schema real
    const needsExample = JSON.parse(fs.readFileSync(path.join(SERVER_ROOT, 'data', 'viccs-needs.example.json'), 'utf8'));
    assert.ok('manaMax' in needsExample.vitals);
    assert.ok('hungerDecayPerTick' in needsExample.vitals);
    assert.ok('thirstDecayPerTick' in needsExample.vitals);
    assert.ok('criticalHungerThreshold' in needsExample.vitals);
    assert.ok('criticalThirstThreshold' in needsExample.vitals);

    // viccs-classes/server/main.js usa ViccsCore.config.load e mantém spell-paths.json separado
    const classesMain = fs.readFileSync(path.join(RESOURCES_DIR, 'viccs-classes', 'server', 'main.js'), 'utf8');
    assert.match(classesMain, /ViccsCore\?\.config\?\.load/);
    assert.match(classesMain, /spell-paths\.json/);

    // viccs-core exporta balance
    const corePkg = JSON.parse(fs.readFileSync(path.join(RESOURCES_DIR, 'viccs-core', 'package.json'), 'utf8'));
    assert.ok(corePkg.mafiahub.exports.includes('balance'));
    const coreMain = fs.readFileSync(path.join(RESOURCES_DIR, 'viccs-core', 'server', 'main.js'), 'utf8');
    assert.match(coreMain, /Exports\.register\('balance',\s*balanceApi\)/);
});
