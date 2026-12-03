'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const defaultConfig = require('../config/default.json');
const {
    normalizeSpellId,
    createInitialSlots,
    normalizeLearnedList,
    normalizeSlotsRow,
    assignSpellSlot,
    buildSpellsPayload,
} = require('../server/service');

test('Starter configuration grants ONLY Lumos and puts Lumos in slot 1 with slots 2-5 empty', () => {
    assert.deepEqual(defaultConfig.starter.initialSpells, ['Lumos']);
    const learned = normalizeLearnedList([], defaultConfig.starter, defaultConfig.catalog);
    assert.deepEqual(learned, ['Lumos']);

    const slots = createInitialSlots(defaultConfig.starter, 5, defaultConfig.catalog);
    assert.deepEqual(slots, ['Lumos', null, null, null, null]);
});

test('assignSpellSlot rejects unlearned spells and duplicate slots when allowDuplicateSlots is false', () => {
    const learned = ['Lumos', 'Revelio'];
    const currentSlots = ['Lumos', null, null, null, null];

    const unlearnedRes = assignSpellSlot({
        slots: currentSlots,
        learned,
        slotIndex: 1,
        spellId: 'Incendio',
        allowDuplicateSlots: false,
        catalog: defaultConfig.catalog,
    });
    assert.equal(unlearnedRes.ok, false);

    const dupRes = assignSpellSlot({
        slots: currentSlots,
        learned,
        slotIndex: 2,
        spellId: 'Lumos',
        allowDuplicateSlots: false,
        catalog: defaultConfig.catalog,
    });
    assert.equal(dupRes.ok, false);

    const validRes = assignSpellSlot({
        slots: currentSlots,
        learned,
        slotIndex: 1,
        spellId: 'revelio',
        allowDuplicateSlots: false,
        catalog: defaultConfig.catalog,
    });
    assert.equal(validRes.ok, true);
    assert.deepEqual(validRes.slots, ['Lumos', 'Revelio', null, null, null]);
});

test('assignSpellSlot rejects invalid slot indices and supports clearing slots', () => {
    const invalid = assignSpellSlot({
        slots: ['Lumos', null, null, null, null],
        learned: ['Lumos'],
        slotIndex: 5,
        spellId: 'Lumos',
        catalog: defaultConfig.catalog,
    });
    assert.equal(invalid.ok, false);

    const cleared = assignSpellSlot({
        slots: ['Lumos', null, null, null, null],
        learned: ['Lumos'],
        slotIndex: 0,
        spellId: null,
        catalog: defaultConfig.catalog,
    });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.slots[0], null);
});

test('normalizeSlotsRow strips unlearned spells and buildSpellsPayload builds 5 HUD slots', () => {
    const learned = ['Lumos'];
    const row = { slot_1: 'Lumos', slot_2: 'Incendio', slot_3: null, slot_4: null, slot_5: null };
    const sanitized = normalizeSlotsRow(row, learned, defaultConfig.starter, 5, defaultConfig.catalog);
    assert.deepEqual(sanitized, ['Lumos', null, null, null, null]);

    assert.equal(normalizeSpellId('lumos', defaultConfig.catalog), 'Lumos');
    const payload = buildSpellsPayload({
        learned,
        slots: sanitized,
        activeSpell: 'Lumos',
        catalog: defaultConfig.catalog,
    });
    assert.equal(payload.learnedCount, 1);
    assert.equal(payload.slots.length, 5);
    assert.equal(payload.slots[0].active, true);
    assert.equal(payload.slots[4].empty, true);
});

test('Grimoire shortcut (K) uses object registration compatible with hmp-lib', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const spellsClient = fs.readFileSync(path.join(__dirname, '../client/main.js'), 'utf8');

    assert.match(spellsClient, /shortcuts\.register\(\{\s*resource:\s*RESOURCE_NAME/s);
    assert.match(spellsClient, /fw:\/\/resources\/viccs-spells\/ui\/index\.html/);
});

