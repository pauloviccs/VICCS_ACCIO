'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const {
    listManifests,
    loadWithManifest,
    isOverrideFileAllowed,
    DENYLIST_OVERRIDE_FILES,
} = require('../server/balanceManifest');
const { loadXpConfig } = require('../server/xpService');

test('sincronia cruzada A <-> B: descoberta, denylist e round-trip de escrita -> leitura', async () => {
    const serverRoot = path.resolve(__dirname, '..', '..', '..');
    const resourcesDir = path.join(serverRoot, 'resources');
    const dashboardEngineUrl = pathToFileURL(
        path.resolve(serverRoot, '..', 'web_accio_adminDashboard', 'server', 'manifestEngine.mjs')
    ).href;
    const { createManifestEngine, isDeniedFile } = await import(dashboardEngineUrl);

    const tmpOverrides = fs.mkdtempSync(path.join(os.tmpdir(), 'accio-sync-rt-'));
    const prevEnv = process.env.ACCIO_OVERRIDES_DIR;
    process.env.ACCIO_OVERRIDES_DIR = tmpOverrides;

    try {
        const coreList = listManifests(resourcesDir);
        const engine = createManifestEngine({ serverRoot, overridesDir: tmpOverrides });
        const dashList = engine.listResourcesSummary();

        const coreIds = coreList.map((m) => m.resource).sort();
        const dashIds = dashList.map((r) => r.resource).sort();

        assert.deepEqual(dashIds, coreIds, 'Painel e viccs-core devem descobrir exatamente os mesmos recursos');
        assert.deepEqual(coreIds, [
            'viccs-characters',
            'viccs-classes',
            'viccs-collectibles',
            'viccs-core',
            'viccs-economy',
            'viccs-housing',
            'viccs-items',
            'viccs-lifeskills',
            'viccs-loading',
            'viccs-needs',
            'viccs-spells',
            'viccs-talents',
            'viccs-ui',
            'viccs-zones',
        ]);

        // Garante denylist alinhada entre servidor e painel
        for (const denied of DENYLIST_OVERRIDE_FILES) {
            assert.equal(isOverrideFileAllowed(denied, coreList), false, `viccs-core não deve permitir ${denied}`);
            assert.equal(isDeniedFile(denied), true, `painel deve bloquear ${denied}`);
        }
        assert.equal(isDeniedFile('viccs-core.json'), true);
        assert.equal(isDeniedFile('hmp-mysql.json'), true);
        assert.equal(isDeniedFile('viccs-xp.json'), false);

        // Garante que viccs-core (overrideFile: viccs-xp.json) carrega e expõe as 6 fontes de XP e maxLevel 60
        const xpResource = engine.getResource('viccs-core');
        assert.ok(xpResource, 'viccs-core (XP) deve aparecer no painel');
        assert.ok(xpResource.fields.length >= 17, `Esperado >= 17 campos de XP, obtido ${xpResource.fields.length}`);
        assert.equal(xpResource.fields.find((f) => f.path === 'curve.maxLevel')?.defaultValue, 60);

        // Round-trip REAL: grava no painel -> projeta viccs-xp.json (NUNCA viccs-core.json) -> lê em xpService + balanceManifest
        const actor = { discordId: '2002', username: 'IntegratorQA', role: 'super_admin' };
        const res = engine.setOverride({
            resourceId: 'viccs-core',
            fieldPath: 'sources.mob_defeated.defaultAmount',
            value: 45,
            reason: 'Teste de sincronia A<->B',
            actor,
        });
        assert.ok(res.historyEntry?.id, 'Deve gerar entrada de histórico');
        assert.equal(fs.existsSync(path.join(tmpOverrides, 'viccs-xp.json')), true, 'Deve projetar viccs-xp.json');
        assert.equal(fs.existsSync(path.join(tmpOverrides, 'viccs-core.json')), false, 'NUNCA deve criar viccs-core.json');

        const xpCfg = loadXpConfig();
        assert.equal(xpCfg.sources.mob_defeated.defaultAmount, 45);
        assert.equal(xpCfg.sources.mob_defeated.ready, true);

        const coreManifest = coreList.find((m) => m.resource === 'viccs-core');
        const loaded = loadWithManifest({
            manifest: coreManifest.manifest || coreManifest,
            defaultConfig: JSON.parse(fs.readFileSync(path.join(serverRoot, 'data', 'viccs-xp.example.json'), 'utf8')),
            overridesDir: tmpOverrides,
            serverRoot,
        });
        assert.equal(loaded.effective.sources.mob_defeated.defaultAmount, 45);

        // Undo funciona inclusive para viccs-core (viccs-xp.json)
        const history = engine.listHistory('viccs-core');
        assert.equal(history.length, 1);
        engine.undoHistory({
            resourceId: 'viccs-core',
            historyId: history[0].id,
            reason: 'Reverter teste',
            actor,
        });
        assert.equal(loadXpConfig().sources.mob_defeated.defaultAmount, 25);

        // Denylist ainda bloqueia arquivos sensíveis e recursos sem overrideFile seguro
        assert.equal(isDeniedFile('viccs-characters.json'), true);
        assert.throws(() => engine.getResource('hmp-webhooks'), /bloqueado/);
        assert.throws(() => engine.getResource('hmp-mysql'), /bloqueado/);
    } finally {
        if (prevEnv === undefined) delete process.env.ACCIO_OVERRIDES_DIR;
        else process.env.ACCIO_OVERRIDES_DIR = prevEnv;
        fs.rmSync(tmpOverrides, { recursive: true, force: true });
    }
});
