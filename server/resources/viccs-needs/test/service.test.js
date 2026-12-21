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
    tryRefundMana,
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



test('1.17.4.0.0.7e viccs-needs: fome e sede aplicam debuff na regeneracao de mana, escudo arcano e dano ate morte', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const cfg = require('../config/default.json');
    const {
        createDefaultNeedsState,
        computeManaRegenMultiplier,
        computeStarvationHealthDelta,
        absorbDamageWithShield,
        applyNeedsTick,
        buildNeedsHudPayload,
    } = require('../server/service');

    assert.equal(cfg.featureToggles.starvationEnabled, true);
    assert.equal(cfg.featureToggles.shieldEnabled, true);
    assert.ok(cfg.vitals.manaRegenMinMultiplier > 0 && cfg.vitals.manaRegenMinMultiplier < 1);
    assert.ok(cfg.vitals.shieldMax > 0);
    assert.ok(cfg.vitals.starvationDamagePerTick > 0);
    assert.ok(cfg.vitals.dehydrationDamagePerTick > 0);

    // 5a. Debuff progressivo na regeneracao de mana
    const fullState = createDefaultNeedsState(10, cfg.vitals);
    assert.equal(computeManaRegenMultiplier(fullState, cfg.vitals), 1);

    const hungryState = { ...fullState, hunger: 30, thirst: 40 };
    const multMedium = computeManaRegenMultiplier(hungryState, cfg.vitals);
    assert.ok(multMedium > cfg.vitals.manaRegenMinMultiplier && multMedium < 1);

    const zeroState = { ...fullState, hunger: 0, thirst: 0 };
    assert.equal(computeManaRegenMultiplier(zeroState, cfg.vitals), cfg.vitals.manaRegenMinMultiplier);

    const regenZero = applyNeedsTick({ ...zeroState, mana: 10 }, cfg.vitals, { decayNeeds: false, regenMana: true });
    assert.ok(regenZero.mana < 10 + cfg.vitals.manaRegenPerTick);

    // 5b. Saciedade plena carrega escudo e absorve dano antes da vida real
    const almostShield = { ...fullState, shield: 32 };
    const recharged = applyNeedsTick(almostShield, cfg.vitals, { decayNeeds: false, regenMana: true });
    assert.equal(recharged.shield, 36);

    const hitRes = absorbDamageWithShield(recharged, 25);
    assert.equal(hitRes.absorbed, 25);
    assert.equal(hitRes.remaining, 0);
    assert.equal(hitRes.shieldRemaining, 11);

    const heavyHit = absorbDamageWithShield(hitRes.state, 20);
    assert.equal(heavyHit.absorbed, 11);
    assert.equal(heavyHit.remaining, 9);
    assert.equal(heavyHit.shieldRemaining, 0);

    // 6. Fome ou sede zeradas drenam HP ate a morte e sinalizam HUD
    const starvingDelta = computeStarvationHealthDelta({ hunger: 0, thirst: 50 }, cfg.vitals);
    assert.equal(starvingDelta.starving, true);
    assert.equal(starvingDelta.dehydrated, false);
    assert.equal(starvingDelta.damage, cfg.vitals.starvationDamagePerTick);

    const bothZeroDelta = computeStarvationHealthDelta({ hunger: 0, thirst: 0 }, cfg.vitals);
    assert.equal(bothZeroDelta.starving, true);
    assert.equal(bothZeroDelta.dehydrated, true);
    assert.equal(bothZeroDelta.damage, cfg.vitals.starvationDamagePerTick + cfg.vitals.dehydrationDamagePerTick);

    const hudPayload = buildNeedsHudPayload(recharged, { hp: 200, max: 200 }, cfg.vitals);
    assert.equal(hudPayload.shieldActive, true);
    assert.equal(hudPayload.shield, 36);
    assert.equal(hudPayload.shieldMax, cfg.vitals.shieldMax);

    // Verifica integracao de dano de feiticos com escudo no viccs-spells
    const spellsMain = fs.readFileSync(path.resolve(__dirname, '../../viccs-spells/server/main.js'), 'utf8');
    assert.match(spellsMain, /absorbDamage/);

    // Verifica re-registro resiliente de consumiveis ao reiniciar hmp-inventory
    const needsMain = fs.readFileSync(path.resolve(__dirname, '../server/main.js'), 'utf8');
    assert.match(needsMain, /if\s*\(name\s*===\s*'hmp-inventory'\)\s*\{\s*registerConsumableItems\(\)/);
});

test('tryRefundMana restaura mana respeitando manaMax e needsApi expoe refundMana nativo', () => {
    const base = { characterId: 12, hunger: 100, hungerMax: 100, thirst: 100, thirstMax: 100, mana: 82, manaMax: 100 };

    const normal = tryRefundMana(base, 10);
    assert.equal(normal.ok, true);
    assert.equal(normal.refunded, 10);
    assert.equal(normal.previous, 82);
    assert.equal(normal.remaining, 92);
    assert.equal(normal.state.mana, 92);

    const clamped = tryRefundMana(normal.state, 25);
    assert.equal(clamped.ok, true);
    assert.equal(clamped.refunded, 8);
    assert.equal(clamped.remaining, 100);
    assert.equal(clamped.state.mana, 100);

    const zero = tryRefundMana(base, 0);
    assert.equal(zero.ok, true);
    assert.equal(zero.refunded, 0);
    assert.equal(zero.remaining, 82);

    const missing = tryRefundMana(null, 10);
    assert.equal(missing.ok, false);
    assert.equal(missing.refunded, 0);

    const fs = require('node:fs');
    const path = require('node:path');
    const needsMain = fs.readFileSync(path.resolve(__dirname, '../server/main.js'), 'utf8');
    assert.match(needsMain, /async refundMana\(player,\s*amount/);
    assert.match(needsMain, /tryRefundMana\(state,\s*amount\)/);
    assert.match(needsMain, /syncNeedsToPlayer\(player,\s*res\.state\)/);
});
