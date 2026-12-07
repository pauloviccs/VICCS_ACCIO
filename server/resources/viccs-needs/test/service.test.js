'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    clampStat,
    createDefaultNeedsState,
    normalizeNeedsRow,
    applyNeedsTick,
    applyConsumableEffects,
    evaluateNeedsWarnings,
    tryConsumeMana,
    buildNeedsHudPayload,
} = require('../server/service');

test('createDefaultNeedsState initializes full hunger, thirst and mana', () => {
    const state = createDefaultNeedsState(42, { hungerMax: 100, thirstMax: 100, manaMax: 120 });
    assert.equal(state.characterId, 42);
    assert.equal(state.hunger, 100);
    assert.equal(state.thirst, 100);
    assert.equal(state.mana, 120);
    assert.equal(state.manaMax, 120);
});

test('applyNeedsTick decays hunger/thirst without dropping below 0 and regenerates mana without exceeding manaMax', () => {
    const initial = { characterId: 7, hunger: 1, hungerMax: 100, thirst: 0.5, thirstMax: 100, mana: 98, manaMax: 100 };
    const next = applyNeedsTick(initial, {
        hungerDecayPerTick: 2,
        thirstDecayPerTick: 2,
        manaRegenPerTick: 5,
    });
    assert.equal(next.hunger, 0);
    assert.equal(next.thirst, 0);
    assert.equal(next.mana, 100);
});

test('applyConsumableEffects supports balanced cross-effects and clamps bounds', () => {
    const start = { characterId: 7, hunger: 50, hungerMax: 100, thirst: 40, thirstMax: 100, mana: 95, manaMax: 100 };
    const res = applyConsumableEffects(start, {
        hungerDelta: 25,
        thirstDelta: -5,
        manaDelta: 12,
    });
    assert.equal(res.ok, true);
    assert.equal(res.state.hunger, 75);
    assert.equal(res.state.thirst, 35);
    assert.equal(res.state.mana, 100);
    assert.equal(clampStat(150, 0, 100), 100);
});

test('tryConsumeMana rejects cast when mana is insufficient and deducts accurately when sufficient', () => {
    const low = { characterId: 10, hunger: 100, hungerMax: 100, thirst: 100, thirstMax: 100, mana: 3, manaMax: 100 };
    const fail = tryConsumeMana(low, 8);
    assert.equal(fail.ok, false);

    const enough = { ...low, mana: 20 };
    const ok = tryConsumeMana(enough, 8);
    assert.equal(ok.ok, true);
    assert.equal(ok.spent, 8);
    assert.equal(ok.state.mana, 12);
});

test('evaluateNeedsWarnings and buildNeedsHudPayload flag critical thresholds', () => {
    const state = normalizeNeedsRow(9, { hunger: 15, thirst: 80, mana: 10, max_mana: 100 });
    const warnings = evaluateNeedsWarnings(state, { criticalThreshold: 20 });
    assert.equal(warnings.hungerCritical, true);
    assert.equal(warnings.thirstCritical, false);
    assert.equal(warnings.manaLow, true);

    const hud = buildNeedsHudPayload(state, { hp: 88, max: 100 }, { criticalThreshold: 20 });
    assert.equal(hud.health, 88);
    assert.equal(hud.maxHealth, 100);
    assert.equal(hud.warnings.hungerCritical, true);
});

test('All consumable icons configured in default.json exist in viccs-ui assets', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const cfg = require('../config/default.json');
    for (const item of cfg.consumables) {
        assert.ok(item.icon.startsWith('fw://resources/viccs-ui/'), `Unexpected icon URL: ${item.icon}`);
        const rel = item.icon.replace('fw://resources/viccs-ui/', '');
        const abs = path.resolve(__dirname, '../../viccs-ui', rel);
        assert.equal(fs.existsSync(abs), true, `Missing icon file: ${abs}`);
    }
});

test('1.62.1.0.0.5q tryDrainMana drena mana continuamente ate esgotar e buildNeedsHudPayload expoe manaExact', () => {
    const {
        createDefaultNeedsState,
        tryDrainMana,
        buildNeedsHudPayload,
    } = require('../server/service');

    const start = { ...createDefaultNeedsState(1, { manaMax: 100 }), mana: 4.5 };
    const step1 = tryDrainMana(start, 2.5);
    assert.equal(step1.ok, true);
    assert.equal(step1.spent, 2.5);
    assert.equal(step1.remaining, 2);
    assert.equal(step1.depleted, false);

    const hud1 = buildNeedsHudPayload(step1.state);
    assert.equal(hud1.mana, 2);
    assert.equal(hud1.manaExact, 2);

    const step2 = tryDrainMana(step1.state, 5);
    assert.equal(step2.ok, true);
    assert.equal(step2.spent, 2);
    assert.equal(step2.remaining, 0);
    assert.equal(step2.depleted, true);
    assert.equal(step2.state.mana, 0);

    const step3 = tryDrainMana(step2.state, 1);
    assert.equal(step3.ok, false);
    assert.equal(step3.depleted, true);
});


