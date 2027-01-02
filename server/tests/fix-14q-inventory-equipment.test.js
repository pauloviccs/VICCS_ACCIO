'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const gearLink = require(path.join(ROOT, 'resources/viccs-ui/server/gear-link-service.js'));
const { normalizeEquipmentRequest } = require(path.join(ROOT, 'resources/viccs-ui/server/service.js'));
const { buildGearSnapshotFromState } = require(path.join(ROOT, 'resources/viccs-characters/server/service.js'));

test('Wave 14q: normalizeEquipmentRequest preserva sourceKey sanitizado e omite quando ausente', () => {
    const withSrc = normalizeEquipmentRequest({
        kind: 'gear',
        slot: 'Back',
        itemId: 'Back_001_Basic',
        sourceKey: '  diagon_school_robes\n',
    });
    assert.equal(withSrc.sourceKey, 'diagon_school_robes');

    const withoutSrc = normalizeEquipmentRequest({
        kind: 'gear',
        slot: 'Back',
        itemId: 'Back_001_Basic',
    });
    assert.equal('sourceKey' in withoutSrc, false);
});

test('Wave 14q: gear-link-service não usa hack fn.length < 2 e exige confirmação pós-condição', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/server/gear-link-service.js'), 'utf8');
    assert.equal(/\.apply\.length\s*<\s*2/.test(src), false, 'Hack apply.length < 2 deve ter sido removido');

    // Simula binding C++/V8 variádico (length === 0) que não altera o slot real
    const fakePlayer = {
        id: 77,
        gear: {
            apply: function () { return undefined; },
            equipped: () => ({}),
        },
        inventory: {
            list: () => [{ itemId: 'Back_001_Basic', variation: null, quantity: 1 }],
        },
    };
    const res = await gearLink.applyWearableItem(fakePlayer, {
        slot: 'Back',
        itemId: 'Back_001_Basic',
    }, { invPayload: { items: [] } });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'GEAR_APPLY_NOT_CONFIRMED');
});

test('Wave 14q: buildGearSnapshotFromState preserva item com allowUnverified=true', () => {
    const strict = buildGearSnapshotFromState({
        equipped: { Back: 'Back_001_Basic', Outfit: 'Outfit_Phantom' },
        nativeRows: [{ itemId: 'Back_001_Basic', kind: 'gear', quantity: 1 }],
        allowUnverified: false,
    });
    assert.equal(strict.slots.Back, 'Back_001_Basic');
    assert.equal(strict.slots.Outfit, null);

    const allowed = buildGearSnapshotFromState({
        equipped: { Back: 'Back_001_Basic', Outfit: 'Outfit_Phantom' },
        nativeRows: [{ itemId: 'Back_001_Basic', kind: 'gear', quantity: 1 }],
        allowUnverified: true,
    });
    assert.equal(allowed.slots.Back, 'Back_001_Basic');
    assert.equal(allowed.slots.Outfit, 'Outfit_Phantom');
});

test('Wave 14q: 8 ícones raw UI_T_Empty_*.png existem em ui/assets/hl/icons e zero backdrop-filter em ui/inventory', () => {
    const iconsDir = path.join(ROOT, 'resources/viccs-ui/ui/assets/hl/icons');
    for (const file of [
        'UI_T_Empty_Back.png',
        'UI_T_Empty_Face.png',
        'UI_T_Empty_Headwear.png',
        'UI_T_Empty_Jewelry.png',
        'UI_T_Empty_Neck.png',
        'UI_T_Empty_Outfit.png',
        'UI_T_Empty_Broom.png',
        'UI_T_Empty_Wand.png',
    ]) {
        assert.ok(fs.existsSync(path.join(iconsDir, file)), `Ícone HL ausente: ${file}`);
    }

    const invCss = fs.readFileSync(path.join(ROOT, 'resources/viccs-ui/ui/inventory/styles.css'), 'utf8');
    assert.equal(/backdrop-filter/i.test(invCss), false);
    assert.ok(invCss.includes('eqSlotEquipFlash'));
    assert.ok(invCss.includes('eqErrorShake'));
    assert.ok(invCss.includes('.is-drop-compatible'));
});
