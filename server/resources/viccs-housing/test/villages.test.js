'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { HOUSING_TIERS } = require('../shared/constants.js');
const {
    SCHEMA_ID,
    DEFAULT_VILLAGES_PATH,
    DEFAULT_OVERRIDE_PATH,
    createVillagesCatalog,
} = require('../server/villages.js');

function makeTempOverridePath(t) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viccs-housing-villages-'));
    t.after(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });
    return path.join(tmpDir, 'viccs-housing-villages.json');
}

test('default catalog matches closed contract: hub verified, 7 villages, 27 lots pending_capture', (t) => {
    const overridePath = makeTempOverridePath(t);
    const catalog = createVillagesCatalog({
        defaultPath: DEFAULT_VILLAGES_PATH,
        overridePath,
    });

    const sum = catalog.summary();
    assert.equal(sum.schema, SCHEMA_ID);
    assert.equal(sum.source, 'default');
    assert.equal(sum.hubVerified, true);
    assert.equal(sum.hubRegionId, 'FT_CentralHogsmeade');
    assert.equal(sum.villagesTotal, 7);
    assert.equal(sum.villagesVerified, 0);
    assert.equal(sum.villagesPendingCapture, 7);
    assert.equal(sum.lotsTotal, 27);
    assert.equal(sum.lotsVerified, 0);
    assert.equal(sum.lotsPendingCapture, 27);

    // Hub exact coordinates and NPCs
    const hub = catalog.getHub();
    assert.equal(hub.id, 'hogsmeade_hub');
    assert.equal(hub.areaId, 'Overland');
    assert.equal(hub.regionId, 'FT_CentralHogsmeade');
    assert.equal(hub.coordsStatus, 'verified');
    assert.deepEqual(hub.position, { x: 385297, y: -521734, z: -81896.8, yaw: 0 });
    assert.equal(hub.npcs.length, 2);
    assert.deepEqual(
        hub.npcs.map((n) => n.behaviorId),
        ['housing_shop', 'housing_broker'],
    );
    assert.deepEqual(hub.npcs[0].position, { x: 385297, y: -521734, z: -81896.8, yaw: 0 });
    assert.deepEqual(hub.npcs[1].position, { x: 385647, y: -521734, z: -81896.8, yaw: 180 });

    // Villages exact structure and lot counts
    const expectedVillages = [
        { id: 'vila_ribeirinha', pdfNumber: 1, lots: 4 },
        { id: 'casa_campo_isolada', pdfNumber: 2, lots: 1 },
        { id: 'vila_do_moinho', pdfNumber: 3, lots: 4 },
        { id: 'vila_junto_ruinas', pdfNumber: 4, lots: 5 },
        { id: 'vilarejo_floresta', pdfNumber: 5, lots: 4 },
        { id: 'vilarejo_lago', pdfNumber: 6, lots: 5 },
        { id: 'vila_da_torre', pdfNumber: 7, lots: 4 },
    ];

    const villages = catalog.listVillages();
    assert.equal(villages.length, 7);

    for (const exp of expectedVillages) {
        const v = catalog.getVillage(exp.id);
        assert.ok(v, `missing village ${exp.id}`);
        assert.equal(v.pdfNumber, exp.pdfNumber);
        assert.equal(v.areaId, 'Overland');
        assert.equal(v.coordsStatus, 'pending_capture');
        assert.equal(v.position, null);
        assert.equal(v.lots.length, exp.lots);

        for (const lot of v.lots) {
            const tier = HOUSING_TIERS[lot.tierId];
            assert.ok(tier, `invalid tier ${lot.tierId} in ${lot.id}`);
            assert.equal(lot.maxProps, tier.maxProps);
            assert.equal(lot.rentGalleons, tier.rentGalleons);
            assert.equal(lot.buyGalleons, tier.buyGalleons);
            assert.equal(lot.coordsStatus, 'pending_capture');
            assert.equal(lot.position, null);
            assert.equal(lot.status, 'available');
        }
    }

    // Specific tier distribution checks
    assert.equal(sum.lotsByTier.cottage_entry, 10);
    assert.equal(sum.lotsByTier.hogsmeade_home, 16);
    assert.equal(sum.lotsByTier.manor_prestige, 1);

    const lake = catalog.getVillage('vilarejo_lago');
    assert.ok(lake.candidateHlHamlet.includes('Pitt-Upon-Ford'));
    assert.equal(lake.lots.filter((l) => l.tierId === 'manor_prestige').length, 1);
    assert.equal(lake.lots.filter((l) => l.tierId === 'hogsmeade_home').length, 4);

    // confirmedOnly filter starts empty
    assert.equal(catalog.listLots().length, 27);
    assert.equal(catalog.listLots({ confirmedOnly: true }).length, 0);
    assert.equal(catalog.listLots({ villageId: 'vilarejo_lago' }).length, 5);
});

test('local override file server/data/viccs-housing-villages.json loads cleanly with identical schema', () => {
    assert.ok(fs.existsSync(DEFAULT_OVERRIDE_PATH), 'override file must exist in server/data');
    const catalog = createVillagesCatalog({
        defaultPath: DEFAULT_VILLAGES_PATH,
        overridePath: DEFAULT_OVERRIDE_PATH,
    });

    const sum = catalog.summary();
    assert.equal(sum.schema, SCHEMA_ID);
    assert.equal(sum.source, 'override');
    assert.equal(sum.hubVerified, true);
    assert.equal(sum.villagesTotal, 7);
    assert.equal(sum.lotsTotal, 27);
    assert.equal(sum.villagesPendingCapture, 7);
    assert.equal(sum.lotsPendingCapture, 27);
});

test('pinPosition verifies finite coords, blocks Hogwarts/dormitories, and persists atomically', (t) => {
    const overridePath = makeTempOverridePath(t);
    const catalog = createVillagesCatalog({
        defaultPath: DEFAULT_VILLAGES_PATH,
        overridePath,
    });

    // Rejects Hogwarts & dorms
    assert.throws(
        () => catalog.pinPosition({
            villageId: 'vilarejo_lago',
            position: { x: 1, y: 2, z: 3 },
            areaId: 'Overland',
            regionId: 'FT_HW_Courtyard',
        }),
        (err) => err.code === 'inside_hogwarts_forbidden',
    );
    assert.throws(
        () => catalog.pinPosition({
            villageId: 'vilarejo_lago',
            position: { x: 1, y: 2, z: 3 },
            areaId: 'gryffindor_commonroom',
            regionId: 'Overland',
        }),
        (err) => err.code === 'dormitory_excluded',
    );
    assert.throws(
        () => catalog.pinPosition({
            villageId: 'vilarejo_lago',
            lotId: 'vilarejo_lago_lote_01',
            position: { x: 1, y: 2, z: 3 },
            areaId: 'Overland',
            regionId: 'student_dorm_01',
        }),
        (err) => err.code === 'dormitory_excluded',
    );

    // Rejects invalid/non-finite coords
    for (const badPos of [
        null,
        { x: NaN, y: 0, z: 0 },
        { x: 10, y: Infinity, z: 0 },
        { x: '10', y: 20, z: 30 },
        { x: 10, y: 20, z: 30, yaw: NaN },
    ]) {
        assert.throws(
            () => catalog.pinPosition({
                villageId: 'vilarejo_lago',
                position: badPos,
            }),
            (err) => err.code === 'invalid_position',
        );
    }

    // Rejects unknown village/lot
    assert.throws(
        () => catalog.pinPosition({ villageId: 'nao_existe', position: { x: 1, y: 2, z: 3 } }),
        (err) => err.code === 'village_not_found',
    );
    assert.throws(
        () => catalog.pinPosition({ villageId: 'vilarejo_lago', lotId: 'lote_inexistente', position: { x: 1, y: 2, z: 3 } }),
        (err) => err.code === 'lot_not_found',
    );

    // Nothing written after rejected attempts
    assert.equal(fs.existsSync(overridePath), false);

    // Pin village
    const vRes = catalog.pinPosition({
        villageId: 'vilarejo_lago',
        position: { x: 12345.5, y: -67890.25, z: 100.0, yaw: 90 },
        areaId: 'Overland',
        regionId: 'FT_PittUponFord',
        actor: 'admin_test',
    });
    assert.equal(vRes.ok, true);
    assert.equal(vRes.target, 'village');
    assert.equal(vRes.village.coordsStatus, 'verified');
    assert.deepEqual(vRes.village.position, { x: 12345.5, y: -67890.25, z: 100, yaw: 90 });

    // Pin lot
    const lRes = catalog.pinPosition({
        villageId: 'vilarejo_lago',
        lotId: 'vilarejo_lago_lote_05',
        position: { x: 12400, y: -67950, z: 105 },
        areaId: 'Overland',
        regionId: 'FT_PittUponFord',
        actor: 'admin_test',
    });
    assert.equal(lRes.ok, true);
    assert.equal(lRes.target, 'lot');
    assert.equal(lRes.lot.coordsStatus, 'verified');
    assert.deepEqual(lRes.lot.position, { x: 12400, y: -67950, z: 105, yaw: 0 });

    // No temp files left behind
    const leftoverFiles = fs.readdirSync(path.dirname(overridePath));
    assert.deepEqual(leftoverFiles, ['viccs-housing-villages.json']);

    // Reload in a brand new instance to prove atomic persistence
    const reloaded = createVillagesCatalog({
        defaultPath: DEFAULT_VILLAGES_PATH,
        overridePath,
    });
    const sum = reloaded.summary();
    assert.equal(sum.source, 'override');
    assert.equal(sum.villagesVerified, 1);
    assert.equal(sum.villagesPendingCapture, 6);
    assert.equal(sum.lotsVerified, 1);
    assert.equal(sum.lotsPendingCapture, 26);

    const confirmed = reloaded.listLots({ confirmedOnly: true });
    assert.equal(confirmed.length, 1);
    assert.equal(confirmed[0].id, 'vilarejo_lago_lote_05');
    assert.equal(confirmed[0].villageId, 'vilarejo_lago');
    assert.equal(confirmed[0].regionId, 'FT_PittUponFord');
});

test('corrupted override falls back gracefully to default catalog', (t) => {
    const overridePath = makeTempOverridePath(t);
    fs.writeFileSync(overridePath, '{ invalid json', 'utf8');

    const warnings = [];
    const catalog = createVillagesCatalog({
        defaultPath: DEFAULT_VILLAGES_PATH,
        overridePath,
        logger: { warn: (msg) => warnings.push(msg) },
    });

    assert.equal(warnings.length, 1);
    const sum = catalog.summary();
    assert.equal(sum.source, 'default');
    assert.equal(sum.villagesTotal, 7);
    assert.equal(sum.lotsTotal, 27);
});

test('returned objects are defensive copies and cannot mutate internal state', (t) => {
    const overridePath = makeTempOverridePath(t);
    const catalog = createVillagesCatalog({
        defaultPath: DEFAULT_VILLAGES_PATH,
        overridePath,
    });

    const hub = catalog.getHub();
    hub.position.x = 999999;
    assert.equal(catalog.getHub().position.x, 385297);

    const v = catalog.getVillage('vila_ribeirinha');
    v.coordsStatus = 'verified';
    v.lots[0].status = 'sold';
    assert.equal(catalog.getVillage('vila_ribeirinha').coordsStatus, 'pending_capture');
    assert.equal(catalog.getVillage('vila_ribeirinha').lots[0].status, 'available');
});
