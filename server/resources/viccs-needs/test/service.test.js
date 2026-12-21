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

test('1.19.3 contract helpers: resolvePlayerHealthSnapshot, isPlayerInvulnerableState e evaluateStarvationStep', () => {
    const {
        resolvePlayerHealthSnapshot,
        isPlayerInvulnerableState,
        resolveEffectiveStarvationHp,
        evaluateStarvationStep,
    } = require('../server/service');

    // Player real do ArcaneMPServer 1.19.3 NÃO tem .health, .getHealth() nem .invulnerable
    const player193 = {
        id: 7,
        maxHealth: 250,
        isInvulnerable: () => false,
    };
    assert.equal(resolvePlayerHealthSnapshot(player193), null);

    const fromHmp = resolvePlayerHealthSnapshot(player193, {
        pvpVitals: { hp: 180, max: 250, level: 5, ageMs: 250 },
    });
    assert.deepEqual(fromHmp, { hp: 180, max: 250, ageMs: 250, source: 'pvp_vitals' });

    const fromNative = resolvePlayerHealthSnapshot(player193, {
        pvpVitals: null,
        nativeVitals: { hp: 140, max: 0, level: 3, ageMs: 100 },
    });
    assert.deepEqual(fromNative, { hp: 140, max: 250, ageMs: 100, source: 'native_vitals' });

    // Invulnerabilidade via método 1.19.3
    assert.equal(isPlayerInvulnerableState(player193, false), false);
    assert.equal(isPlayerInvulnerableState({ isInvulnerable: () => true }, false), true);
    assert.equal(isPlayerInvulnerableState({ isInvulnerable: () => false }, true), true);

    // Prevenção de leitura stale de Pvp.getVitals após setHealth
    const now = 50000;
    assert.equal(
        resolveEffectiveStarvationHp({ hp: 200, source: 'native_vitals', ageMs: 10000 }, { hp: 190, at: 45000 }, now),
        190,
        'Relatório mais antigo que o último setHealth deve manter HP efetivo comandado',
    );
    assert.equal(
        resolveEffectiveStarvationHp({ hp: 220, source: 'native_vitals', ageMs: 500 }, { hp: 190, at: 45000 }, now),
        220,
        'Relatório mais recente (ex.: cura Wiggenweld) deve prevalecer imediatamente',
    );
    assert.equal(
        resolveEffectiveStarvationHp({ hp: 200, source: 'native_vitals', ageMs: 10000 }, { hp: 190, at: 10000 }, now),
        200,
        'Após janela TTL (liveness), volta a confiar no relatório do cliente',
    );

    // Fluxo graça -> dano -> pausa imediata
    const cfg = {
        starvationEnabled: true,
        starvationGraceMs: 16000,
        starvationDamagePerTick: 5,
        dehydrationDamagePerTick: 6,
        starvationNotifyCooldownMs: 24000,
    };
    const t0 = 100000;
    const s1 = evaluateStarvationStep({ hunger: 0, thirst: 50 }, null, cfg, t0);
    assert.equal(s1.active, true);
    assert.equal(s1.phase, 'grace');
    assert.equal(s1.shouldDamage, false);
    assert.equal(s1.damage, 0);
    assert.equal(s1.shouldNotify, true);
    assert.deepEqual(s1.causes, ['fome zerada']);

    // Ainda em graça, sem novo spam para mesmo eixo
    const s2 = evaluateStarvationStep({ hunger: 0, thirst: 50 }, s1.nextTracker, cfg, t0 + 8000);
    assert.equal(s2.phase, 'grace');
    assert.equal(s2.shouldDamage, false);
    assert.equal(s2.shouldNotify, false);

    // Segundo eixo zera durante a graça -> notifica atualização dos eixos
    const s3 = evaluateStarvationStep({ hunger: 0, thirst: 0 }, s2.nextTracker, cfg, t0 + 9000);
    assert.equal(s3.phase, 'grace');
    assert.equal(s3.shouldDamage, false);
    assert.equal(s3.shouldNotify, true);
    assert.deepEqual(s3.causes, ['fome zerada', 'sede zerada']);

    // Fim da graça -> causa dano combinado (5 + 6 = 11) e notifica risco mortal
    const s4 = evaluateStarvationStep({ hunger: 0, thirst: 0 }, s3.nextTracker, cfg, t0 + 16000);
    assert.equal(s4.phase, 'damage');
    assert.equal(s4.shouldDamage, true);
    assert.equal(s4.damage, 11);
    assert.equal(s4.shouldNotify, true);

    // Recuperação -> desativa imediatamente e limpa tracker
    const s5 = evaluateStarvationStep({ hunger: 25, thirst: 25 }, s4.nextTracker, cfg, t0 + 17000);
    assert.equal(s5.active, false);
    assert.equal(s5.shouldDamage, false);
    assert.equal(s5.nextTracker, null);
});

async function loadNeedsMainHarness({ useHmpPvp = false, configOverrides = {} } = {}) {
    const fs = require('node:fs');
    const path = require('node:path');
    const vm = require('node:vm');
    const baseCfg = require('../config/default.json');
    const mergedCfg = {
        ...baseCfg,
        featureToggles: { ...baseCfg.featureToggles, ...(configOverrides.featureToggles || {}) },
        vitals: { ...baseCfg.vitals, ...(configOverrides.vitals || {}) },
    };

    let fakeNow = 1_000_000;
    const realDateNow = Date.now;
    const events = new Map();
    const exportsMap = new Map();
    const intervals = [];
    const notifications = [];
    const audioCues = [];
    const emittedEvents = [];
    const registeredItems = new Map();
    const players = new Map();
    const vitalsMap = new Map();
    const dbRows = new Map();
    const logs = [];
    const godPlayers = new Set();

    const makeLogger = () => ({
        info: (m) => logs.push({ level: 'info', m }),
        warn: (m) => logs.push({ level: 'warn', m }),
        error: (m) => logs.push({ level: 'error', m }),
        debug: (m) => logs.push({ level: 'debug', m }),
    });

    const Imports = {
        get(name) {
            if (name === 'hmp-lib') return { logger: { create: makeLogger } };
            if (name === 'hmp-mysql') {
                return {
                    migrate: async () => {},
                    single: async (_q, params) => dbRows.get(Number(params[0])) || null,
                    query: async () => ({}),
                };
            }
            if (name === 'hmp-core') {
                return {
                    characters: {
                        active: (p) => (p?.charId ? { id: p.charId } : null),
                    },
                };
            }
            if (name === 'hmp-inventory') {
                return {
                    items: {
                        get: (k) => registeredItems.get(k) || null,
                        register: (def) => registeredItems.set(def.name, def),
                    },
                };
            }
            if (name === 'viccs-core') {
                return {
                    config: { load: () => mergedCfg },
                    safeImport: (n) => (n === 'hmp-pvp' && useHmpPvp ? { vitals: (id) => vitalsMap.get(id) || null } : (n === 'viccs-admin' ? { god: { isActive: (p) => godPlayers.has(p?.id) } } : null)),
                    ecosystem: {
                        getApi: (n) => {
                            if (n === 'hmp-pvp' && useHmpPvp) return { vitals: (id) => vitalsMap.get(id) || null };
                            if (n === 'viccs-admin') return { god: { isActive: (p) => godPlayers.has(p?.id) } };
                            return null;
                        },
                    },
                    registry: { register: () => {} },
                };
            }
            if (name === 'viccs-ui') {
                return {
                    notify: (p, payload) => notifications.push({ playerId: p.id, ...payload }),
                    audioCue: (p, cue) => audioCues.push({ playerId: p.id, cue }),
                };
            }
            return null;
        },
    };

    const Exports = {
        register: (k, v) => exportsMap.set(k, v),
    };
    const Events = {
        on: (ev, fn) => {
            if (!events.has(ev)) events.set(ev, []);
            events.get(ev).push(fn);
        },
        emit: (ev, payload) => {
            emittedEvents.push({ ev, payload });
            const fns = events.get(ev) || [];
            for (const fn of fns) fn(payload);
        },
    };
    const PlayerManager = {
        getById: (id) => players.get(Number(id)) || null,
        getAll: () => [...players.values()],
    };
    const Pvp = {
        getVitals: (id) => vitalsMap.get(Number(id)) || null,
    };

    const mainPath = path.resolve(__dirname, '../server/main.js');
    const code = fs.readFileSync(mainPath, 'utf8');
    const localRequire = (spec) => {
        if (spec === '../config/default.json') return mergedCfg;
        if (spec === './service') return require('../server/service');
        if (spec === './database') return require('../server/database');
        return require(spec);
    };

    const fakeDate = function (...args) {
        if (args.length === 0) return new Date(fakeNow);
        return new Date(...args);
    };
    fakeDate.now = () => fakeNow;

    const sandbox = {
        require: localRequire,
        module: { exports: {} },
        exports: {},
        console,
        Date: fakeDate,
        Map,
        Set,
        Object,
        Array,
        Number,
        String,
        Boolean,
        Math,
        JSON,
        Error,
        Promise,
        Imports,
        Exports,
        Events,
        PlayerManager,
        Pvp,
        setInterval: (fn, ms) => {
            const entry = { fn, ms, cleared: false };
            intervals.push(entry);
            return entry;
        },
        clearInterval: (entry) => {
            if (entry) entry.cleared = true;
        },
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(code, sandbox, { filename: mainPath });
    // Await bootstrap microtasks
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));

    const starvationMs = Math.max(3000, Number(mergedCfg.vitals?.starvationIntervalMs) || 8000);
    const decayMs = Math.max(10000, Number(mergedCfg.vitals?.decayIntervalMs) || 60000);
    const starvationTimer = intervals.find((i) => i.ms === starvationMs);
    const decayTimer = intervals.find((i) => i.ms === decayMs);

    function createPlayer193({ id, charId, hp = 200, maxHealth = 200, invulnerable = false }) {
        const setHealthCalls = [];
        const recoveryCalls = [];
        const clientEvents = [];
        let curHp = hp;
        let lastReportAt = fakeNow;
        let invuln = invulnerable;
        let dead = false;

        // Contrato ESTRITO ArcaneMPServer.exe 1.19.3:
        // SEM player.health, SEM player.getHealth(), SEM player.invulnerable!
        const player = {
            id,
            charId,
            connected: true,
            get maxHealth() { return maxHealth; },
            isDead: () => dead,
            isInvulnerable: () => invuln,
            setInvulnerable: (v) => { invuln = Boolean(v); },
            setHealth: (amount) => {
                if (amount !== 'max') {
                    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
                        throw new TypeError('setHealth(amount) requires a finite, non-negative amount');
                    }
                    curHp = Math.min(maxHealth, amount);
                } else {
                    curHp = maxHealth;
                }
                setHealthCalls.push({ amount, curHp, at: fakeNow });
                // Simula cliente reportando de volta (pode ser adiado se desejado)
                if (player._autoReport !== false) {
                    lastReportAt = fakeNow;
                    vitalsMap.set(id, { hp: curHp, max: maxHealth, level: 1, ageMs: 0 });
                }
                if (curHp <= 0) dead = true;
            },
            setHealthRecovery: (on) => recoveryCalls.push({ on: Boolean(on), at: fakeNow }),
            emit: (ev, data) => clientEvents.push({ ev, data }),
            _autoReport: true,
            _setHpDirect: (val, reportAt = fakeNow) => {
                curHp = val;
                lastReportAt = reportAt;
                vitalsMap.set(id, { hp: val, max: maxHealth, level: 1, ageMs: Math.max(0, fakeNow - reportAt) });
            },
            _getHp: () => curHp,
            _setHealthCalls: setHealthCalls,
            _recoveryCalls: recoveryCalls,
            _clientEvents: clientEvents,
        };
        players.set(id, player);
        vitalsMap.set(id, { hp: curHp, max: maxHealth, level: 1, ageMs: Math.max(0, fakeNow - lastReportAt) });
        return player;
    }

    return {
        needsApi: exportsMap.get('needs'),
        dbRows,
        players,
        vitalsMap,
        notifications,
        audioCues,
        emittedEvents,
        registeredItems,
        logs,
        godPlayers,
        createPlayer193,
        loadChar: async (player, row) => {
            dbRows.set(player.charId, row);
            Events.emit('hmp:character:loaded', { session: { player }, character: { id: player.charId } });
            await new Promise((r) => setImmediate(r));
            await new Promise((r) => setImmediate(r));
        },
        advance: (ms) => {
            fakeNow += ms;
            for (const [pid, v] of vitalsMap.entries()) {
                vitalsMap.set(pid, { ...v, ageMs: v.ageMs + ms });
            }
        },
        tickStarvation: () => starvationTimer.fn(),
        tickDecay: () => decayTimer.fn(),
        stop: () => Events.emit('resourceStop', 'viccs-needs'),
        _checkClock: () => assert.equal(Date.now, realDateNow),
    };
}

test('server/main.js 1.19.3: fome/sede zeradas avisam em graça, drenam vida via Pvp.getVitals + setHealth, combinam e param ao recuperar', async () => {
    const h = await loadNeedsMainHarness({ useHmpPvp: false });
    const cfg = require('../config/default.json');

    // Eixo 1: fome zerada apenas (-5/tick após graça de 16s)
    const pHunger = h.createPlayer193({ id: 1, charId: 101, hp: 100, maxHealth: 100 });
    await h.loadChar(pHunger, { hunger: 0, thirst: 80, mana: 100, max_mana: 100, shield: 10 });

    // t=0: aviso prévio diegético em PT-BR, ZERO dano
    h.tickStarvation();
    assert.equal(pHunger._setHealthCalls.length, 0, 'Não pode causar dano no 1º tick (graça)');
    const graceNote = h.notifications.find((n) => n.playerId === 1 && n.title === 'Alerta de Sobrevivência');
    assert.ok(graceNote, 'Deve emitir aviso prévio em PT-BR');
    assert.equal(graceNote.tone, 'warning');
    assert.match(graceNote.description, /fome zerada/i);
    assert.ok(h.emittedEvents.some((e) => e.ev === 'viccs:needs:starvationWarning' && e.payload.characterId === 101 && e.payload.phase === 'grace'));
    assert.equal(h.notifications.some((n) => n.playerId === 1 && n.title === 'Atenção ao Bem-Estar'), false, 'Não deve duplicar toast de fome crítica quando já está zerada');

    // t=8s: ainda dentro da graça de 16s
    h.advance(8000);
    h.tickStarvation();
    assert.equal(pHunger._setHealthCalls.length, 0, 'Não pode causar dano antes do fim da graça');

    // t=16s: 1º tick de dano (-5 HP) e pausa da regeneração natural
    h.advance(8000);
    h.tickStarvation();
    assert.equal(pHunger._setHealthCalls.length, 1);
    assert.equal(pHunger._setHealthCalls[0].amount, 100 - cfg.vitals.starvationDamagePerTick);
    assert.equal(pHunger._getHp(), 95);
    assert.deepEqual(pHunger._recoveryCalls.map((c) => c.on), [false]);
    const dmgNote = h.notifications.find((n) => n.playerId === 1 && n.tone === 'error');
    assert.ok(dmgNote, 'Deve notificar Risco Mortal ao iniciar dano');
    assert.match(dmgNote.description, /fome zerada/i);
    assert.ok(h.audioCues.some((c) => c.playerId === 1 && c.cue === 'denied'));

    // Comer recupera fome -> para imediatamente e restaura setHealthRecovery(true)
    const pasty = h.registeredItems.get('cornish_pasty');
    assert.ok(pasty, 'cornish_pasty deve estar registrado');
    const eatCtx = { player: pHunger, character: { id: 101 } };
    await pasty.use(eatCtx);
    assert.equal(eatCtx.consume, true);
    assert.equal(pHunger._recoveryCalls.at(-1).on, true, 'Deve restaurar regeneração natural ao comer');

    h.advance(20000);
    h.tickStarvation();
    assert.equal(pHunger._setHealthCalls.length, 1, 'Dano deve parar imediatamente após comer');

    // Eixo 2: sede zerada apenas (-6/tick após graça)
    const pThirst = h.createPlayer193({ id: 2, charId: 102, hp: 100, maxHealth: 100 });
    await h.loadChar(pThirst, { hunger: 80, thirst: 0, mana: 100, max_mana: 100, shield: 0 });
    h.tickStarvation();
    assert.equal(pThirst._setHealthCalls.length, 0);
    h.advance(16000);
    h.tickStarvation();
    assert.equal(pThirst._getHp(), 100 - cfg.vitals.dehydrationDamagePerTick);

    // Beber restaura sede e para imediatamente
    const water = h.registeredItems.get('spring_water_flask');
    await water.use({ player: pThirst, character: { id: 102 } });
    assert.equal(pThirst._recoveryCalls.at(-1).on, true);
    h.advance(16000);
    h.tickStarvation();
    assert.equal(pThirst._setHealthCalls.length, 1);

    // Eixo combinado: fome E sede zeradas (-11/tick)
    const pBoth = h.createPlayer193({ id: 3, charId: 103, hp: 100, maxHealth: 100 });
    await h.loadChar(pBoth, { hunger: 0, thirst: 0, mana: 100, max_mana: 100, shield: 0 });
    h.tickStarvation();
    assert.equal(pBoth._setHealthCalls.length, 0);
    h.advance(16000);
    h.tickStarvation();
    assert.equal(pBoth._getHp(), 100 - (cfg.vitals.starvationDamagePerTick + cfg.vitals.dehydrationDamagePerTick));

    // Mesmo sem auto-report do cliente (Pvp.getVitals stale), 2º tick continua drenando 89 -> 78
    pBoth._autoReport = false;
    h.vitalsMap.set(3, { hp: 100, max: 100, level: 1, ageMs: 25000 });
    h.advance(8000);
    h.tickStarvation();
    assert.equal(pBoth._setHealthCalls.at(-1).amount, 78);

    // Invulnerável (isInvulnerable() real do 1.19.3) não toma dano
    const pInv = h.createPlayer193({ id: 4, charId: 104, hp: 100, maxHealth: 100, invulnerable: true });
    await h.loadChar(pInv, { hunger: 0, thirst: 0, mana: 100, max_mana: 100, shield: 0 });
    h.tickStarvation();
    h.advance(20000);
    h.tickStarvation();
    assert.equal(pInv._setHealthCalls.length, 0, 'isInvulnerable() === true não deve sofrer dano');

    // God mode viccs-admin não toma dano
    const pGod = h.createPlayer193({ id: 5, charId: 105, hp: 100, maxHealth: 100 });
    h.godPlayers.add(5);
    await h.loadChar(pGod, { hunger: 0, thirst: 0, mana: 100, max_mana: 100, shield: 0 });
    h.tickStarvation();
    h.advance(20000);
    h.tickStarvation();
    assert.equal(pGod._setHealthCalls.length, 0, 'viccs-admin god ativo não deve sofrer dano');

    // Regressão: manaLockByChar + refundMana continuam intactos
    const pMana = h.createPlayer193({ id: 6, charId: 106, hp: 100, maxHealth: 100 });
    await h.loadChar(pMana, { hunger: 100, thirst: 100, mana: 5, max_mana: 100, shield: 0 });
    const drain = await h.needsApi.drainMana(pMana, 5);
    assert.equal(drain.depleted, true);
    assert.ok(h.emittedEvents.some((e) => e.ev === 'viccs:needs:manaDepleted' && e.payload.characterId === 106));
    const refund = await h.needsApi.refundMana(pMana, 12, 'test_fizzle');
    assert.equal(refund.ok, true);
    assert.equal(refund.refunded, 12);
    assert.equal(refund.remaining, 12);
    assert.ok(h.emittedEvents.some((e) => e.ev === 'viccs:needs:manaRecovered' && e.payload.characterId === 106));

    // Cleanup em resourceStop restaura setHealthRecovery(true) de quem estava pausado (pBoth)
    h.stop();
    assert.equal(pBoth._recoveryCalls.at(-1).on, true, 'resourceStop deve restaurar setHealthRecovery(true)');
});

test('server/main.js 1.19.3: usa hmp-pvp.vitals quando disponível e dispara aviso no decay ao zerar', async () => {
    const h = await loadNeedsMainHarness({ useHmpPvp: true });
    const p = h.createPlayer193({ id: 9, charId: 109, hp: 120, maxHealth: 120 });
    await h.loadChar(p, { hunger: 1, thirst: 80, mana: 100, max_mana: 100, shield: 0 });

    // decayTick zera hunger (1 -> 0) e já dispara o aviso prévio imediatamente
    h.tickDecay();
    const warn = h.notifications.find((n) => n.playerId === 9 && n.tone === 'warning');
    assert.ok(warn, 'Ao zerar no decayTick, deve emitir aviso prévio imediatamente');
    assert.equal(p._setHealthCalls.length, 0);

    // Após graça, drena via hmp-pvp.vitals + setHealth
    h.advance(16000);
    h.tickStarvation();
    assert.equal(p._setHealthCalls.length, 1);
    assert.equal(p._setHealthCalls[0].amount, 115);

    // Se o jogador morrer durante a pausa de fome/sede, próximo tick deve chamar setHealthRecovery(true)
    p._setHpDirect(0);
    p.isDead = () => true;
    const prevRecoveryCalls = p._recoveryCalls.length;
    h.advance(8000);
    h.tickStarvation();
    assert.equal(p._recoveryCalls.length, prevRecoveryCalls + 1, 'isDead deve restaurar setHealthRecovery(true)');
    assert.equal(p._recoveryCalls.at(-1).on, true, 'isDead deve religar regeneração natural no respawn');

    h.stop();
});
