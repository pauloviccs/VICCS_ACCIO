'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const { DEFAULT_DROP_EXPIRE_MS, computeMobilityFromWeight } = require(path.join(ROOT, 'resources/viccs-ui/server/inventory-grid-service.js'));
const { normalizeZoneDefinition } = require(path.join(ROOT, 'resources/viccs-zones/shared/geometry.js'));
const { HOUSING_TIERS } = require(path.join(ROOT, 'resources/viccs-housing/shared/constants.js'));
const { VERIFIED_LEGACY_INTERIOR_ANCHOR } = require(path.join(ROOT, 'resources/viccs-housing/server/instances.js'));

test('Wave 14p: TTL de drop = 190s e faixas de peso -> mobilidade (mochila cheia não corre)', () => {
    assert.equal(DEFAULT_DROP_EXPIRE_MS, 190000);
    assert.deepEqual(computeMobilityFromWeight({ usedKg: 10, maxKg: 35, ratio: 10 / 35, overloaded: false }).mobilityTier, 'normal');
    assert.equal(computeMobilityFromWeight({ usedKg: 26, maxKg: 35, ratio: 26 / 35, overloaded: false }).canSprint, false);
    assert.equal(computeMobilityFromWeight({ usedKg: 26, maxKg: 35, ratio: 26 / 35, overloaded: false }).canJog, true);
    assert.equal(computeMobilityFromWeight({ usedKg: 33, maxKg: 35, ratio: 33 / 35, overloaded: false }).canJog, false);
    const full = computeMobilityFromWeight({ usedKg: 36, maxKg: 35, ratio: 36 / 35, overloaded: true });
    assert.equal(full.mobilityTier, 'overloaded');
    assert.equal(full.canJog, false);
    assert.equal(full.canSprint, false);
    assert.equal(full.speedMultiplier, 0.5);
});

test('Wave 14p: preços de moradia balanceados e âncora legada real (Três Vassouras)', () => {
    assert.equal(HOUSING_TIERS.cottage_entry.rentGalleons, 1500);
    assert.equal(HOUSING_TIERS.cottage_entry.buyGalleons, 18000);
    assert.equal(HOUSING_TIERS.hogsmeade_home.rentGalleons, 4500);
    assert.equal(HOUSING_TIERS.hogsmeade_home.buyGalleons, 55000);
    assert.equal(HOUSING_TIERS.manor_prestige.rentGalleons, 12000);
    assert.equal(HOUSING_TIERS.manor_prestige.buyGalleons, 150000);
    assert.equal(VERIFIED_LEGACY_INTERIOR_ANCHOR.regionId, 'M_FT_OLI_3Broomsticks');
    assert.ok(VERIFIED_LEGACY_INTERIOR_ANCHOR.x > 380000 && VERIFIED_LEGACY_INTERIOR_ANCHOR.y < -500000);
});

test('Wave 14p: front-end de moradia sem termos que quebram imersão (instância / Dashboard / housinganchor)', () => {
    for (const rel of ['ui/hub/index.html', 'ui/hub/app.js', 'ui/shop/app.js']) {
        const text = fs.readFileSync(path.join(ROOT, 'resources/viccs-housing', rel), 'utf8');
        const visibleBad = text.match(/ENTRAR NA INSTÂNCIA|SAIR DA INSTÂNCIA|Instância sob demanda|Dentro da instância|entrou na instância|saiu da instância|Dashboard → Moradias|\/housinganchor/gi);
        assert.equal(visibleBad, null, `Termo técnico encontrado em ${rel}: ${visibleBad}`);
    }
});

test('Wave 14p: polyzone preserva cor hex e Hogwarts possui polígono real baseado em viccs-worldmaps.json', () => {
    const z = normalizeZoneDefinition('test_color', {
        label: 'Teste',
        type: 'poly',
        color: '#2e7d5b',
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }],
    });
    assert.equal(z.color, '#2E7D5B');

    const worldMaps = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/viccs-worldmaps.json'), 'utf8'));
    const gf = worldMaps.maps.hogwarts.geofence;
    const zonesData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/viccs-zones.json'), 'utf8'));
    const hw = Array.isArray(zonesData.zones)
        ? zonesData.zones.find((item) => item.id === 'hogwarts_castle_area')
        : zonesData.zones?.hogwarts_castle_area;
    assert.ok(hw, 'hogwarts_castle_area deve existir em server/data/viccs-zones.json');
    assert.equal(hw.color, '#D89B35');
    const xs = hw.points.map((p) => p.x);
    const ys = hw.points.map((p) => p.y);
    assert.equal(Math.min(...xs), gf.minX);
    assert.equal(Math.max(...xs), gf.maxX);
    assert.equal(Math.min(...ys), gf.minY);
    assert.equal(Math.max(...ys), gf.maxY);
});

test('Wave 14p: HUD minimalista, pilar de luz, anel de voz 3D, dropUnsafeItemsToGround e hmp-pvp emitindo viccs:combat:pvpDamage', () => {
    const hudCss = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/ui/hud/styles.css'), 'utf8');
    const dropsCss = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/ui/hud/world-drops.css'), 'utf8');
    const clientMain = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/client/main.js'), 'utf8');
    const coreMain = fs.readFileSync(path.join(ROOT, 'resources/viccs-core/server/main.js'), 'utf8');
    const hmpPvp = fs.readFileSync(path.join(ROOT, 'resources/hmp-pvp/dist/server.js'), 'utf8');
    assert.ok(hudCss.includes('.hud-root.is-housing-mode'));
    assert.ok(dropsCss.includes('.viccs-drop-beam'));
    assert.equal(/backdrop-filter/i.test(dropsCss), false);
    assert.ok(clientMain.includes('showVoiceRangeRing'));
    assert.ok(clientMain.includes('viccs:voice:range_ring'));
    assert.ok(coreMain.includes('dropUnsafeItemsToGround'));
    assert.ok(hmpPvp.includes('viccs:combat:pvpDamage'));
});
