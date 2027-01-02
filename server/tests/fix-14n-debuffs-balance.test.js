'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const balanceManifest = require('../resources/viccs-spells/config/balance.manifest.json');
const balanceDefault = require('../resources/viccs-spells/config/balance.default.json');
const { validateManifest } = require('../resources/viccs-core/server/balanceManifest');
const {
    DEBUFF_CATALOG,
    TARGET_DEBUFF_VFX_RANGE_CM,
    createSpellEffects,
} = require('../resources/viccs-spells/server/spell-effects');

function makeFakeClock(start = 100_000) {
    let now = start;
    let nextId = 1;
    const timeouts = new Map();
    const intervals = new Map();

    return {
        now: () => now,
        setTimeoutFn(fn, ms) {
            const id = nextId++;
            timeouts.set(id, { fn, at: now + ms });
            return id;
        },
        clearTimeoutFn(id) {
            timeouts.delete(id);
        },
        setIntervalFn(fn, ms) {
            const id = nextId++;
            intervals.set(id, { fn, every: ms, nextAt: now + ms });
            return id;
        },
        clearIntervalFn(id) {
            intervals.delete(id);
        },
        activeIntervals: () => intervals.size,
        advance(ms) {
            const target = now + ms;
            while (true) {
                let earliest = null;
                for (const [id, t] of timeouts.entries()) {
                    if (t.at <= target && (!earliest || t.at < earliest.at)) {
                        earliest = { kind: 'timeout', id, at: t.at, fn: t.fn };
                    }
                }
                for (const [id, iv] of intervals.entries()) {
                    if (iv.nextAt <= target && (!earliest || iv.nextAt < earliest.at)) {
                        earliest = { kind: 'interval', id, at: iv.nextAt, iv };
                    }
                }
                if (!earliest) break;
                now = earliest.at;
                if (earliest.kind === 'timeout') {
                    timeouts.delete(earliest.id);
                    earliest.fn();
                } else {
                    earliest.iv.nextAt = now + earliest.iv.every;
                    earliest.iv.fn();
                }
            }
            now = target;
        },
    };
}

function makePlayer({ id, charId = id, name = `P${id}`, vw = 0, x = 0, y = 0, z = 0, yaw = 0, hp = 250, maxHp = 250 }) {
    const ragdollCalls = [];
    const scaleCalls = [];
    const crouchCalls = [];
    const emitted = [];
    let currentHp = hp;
    return {
        id,
        characterId: charId,
        nickname: name,
        connected: true,
        virtualWorld: vw,
        position: { x, y, z },
        rotation: { yaw },
        maxHealth: maxHp,
        getCurrentHp: () => currentHp,
        location: () => ({ x, y, z, yaw, areaId: 'Overland', virtualWorld: vw }),
        setRagdoll: (v) => ragdollCalls.push(Boolean(v)),
        setScale: (v) => scaleCalls.push(Number(v)),
        setCrouching: (v) => crouchCalls.push(Boolean(v)),
        setHealth: (v) => { currentHp = v; },
        emit: (ev, raw) => emitted.push({ ev, payload: typeof raw === 'string' ? JSON.parse(raw) : raw }),
        _ragdollCalls: ragdollCalls,
        _scaleCalls: scaleCalls,
        _crouchCalls: crouchCalls,
        _emitted: emitted,
    };
}

test('14n-A: balance.manifest.json e balance.default.json declaram colecao debuffs com os 16 debuffs e Imperius = Mente Controlada', () => {
    assert.doesNotThrow(() => validateManifest(balanceManifest), 'balance.manifest.json deve ser valido');

    const debuffsCol = (balanceManifest.collections || []).find((c) => c.mapPath === 'debuffs');
    assert.ok(debuffsCol, 'manifest deve declarar collection debuffs');

    const fieldsByKey = Object.fromEntries(debuffsCol.itemFields.map((f) => [f.key, f]));
    const expectedKeys = [
        'enabled',
        'label',
        'durationMs',
        'damagePerTick',
        'tickIntervalMs',
        'moveSpeedMultiplier',
        'scaleMultiplier',
        'silenceCast',
        'ragdoll',
        'vfxPreset',
        'vfxColor',
        'screenIntensity',
    ];
    for (const k of expectedKeys) {
        assert.ok(fieldsByKey[k], `itemField "${k}" deve existir na colecao debuffs`);
    }
    assert.equal(fieldsByKey.enabled.type, 'boolean');
    assert.equal(fieldsByKey.label.type, 'string');
    assert.equal(fieldsByKey.durationMs.min, 500);
    assert.equal(fieldsByKey.durationMs.max, 60000);
    assert.equal(fieldsByKey.damagePerTick.min, 0);
    assert.equal(fieldsByKey.damagePerTick.max, 200);
    assert.equal(fieldsByKey.tickIntervalMs.min, 0);
    assert.equal(fieldsByKey.tickIntervalMs.max, 10000);
    assert.equal(fieldsByKey.moveSpeedMultiplier.min, 0.1);
    assert.equal(fieldsByKey.moveSpeedMultiplier.max, 2);
    assert.equal(fieldsByKey.scaleMultiplier.min, 0.3);
    assert.equal(fieldsByKey.scaleMultiplier.max, 2.5);
    assert.equal(fieldsByKey.silenceCast.type, 'boolean');
    assert.equal(fieldsByKey.ragdoll.type, 'boolean');
    assert.equal(fieldsByKey.vfxPreset.type, 'string');
    assert.equal(fieldsByKey.vfxColor.type, 'string');
    assert.equal(fieldsByKey.screenIntensity.min, 0);
    assert.equal(fieldsByKey.screenIntensity.max, 1);

    const catalogIds = Object.keys(DEBUFF_CATALOG).sort();
    const defaultIds = Object.keys(balanceDefault.debuffs || {}).sort();
    assert.equal(catalogIds.length, 16);
    assert.deepEqual(defaultIds, catalogIds, 'balance.default.json.debuffs deve conter todos os 16 debuffs de DEBUFF_CATALOG');

    const impDefault = balanceDefault.debuffs.control_curse;
    assert.equal(DEBUFF_CATALOG.control_curse.label, 'Mente Controlada');
    assert.equal(DEBUFF_CATALOG.control_curse.defaultDurationMs, 9000);
    assert.equal(impDefault.label, 'Mente Controlada');
    assert.equal(impDefault.durationMs, 9000);
    assert.equal(impDefault.damagePerTick, 12);
    assert.equal(impDefault.tickIntervalMs, 1500);
    assert.equal(impDefault.vfxPreset, 'violet_mind');
    assert.equal(impDefault.vfxColor, '#9B5DE5');
    assert.equal(impDefault.screenIntensity, 0.9);
    assert.equal(impDefault.moveSpeedMultiplier, 0.55);
    assert.equal(impDefault.silenceCast, false);
    assert.equal(impDefault.ragdoll, false);
    assert.equal(impDefault.enabled, true);

    assert.equal(balanceDefault.debuffs.torture_curse.durationMs, 7500);
    assert.equal(balanceDefault.debuffs.torture_curse.damagePerTick, 28);
    assert.equal(balanceDefault.debuffs.torture_curse.ragdoll, true);
    assert.equal(balanceDefault.debuffs.memory_wipe.durationMs, 8500);
    assert.equal(balanceDefault.debuffs.memory_wipe.silenceCast, true);
    assert.equal(balanceDefault.debuffs.shrink.scaleMultiplier, 0.55);
    assert.equal(balanceDefault.debuffs.enlarge.scaleMultiplier, 1.55);
    assert.equal(balanceDefault.debuffs.transform.scaleMultiplier, 0.6);
    assert.equal(balanceDefault.debuffs.transform.silenceCast, true);
    assert.equal(TARGET_DEBUFF_VFX_RANGE_CM, 4500);
});

test('14n-B: spell-effects.js aplica overrides dinamicos de debuffs e faz broadcast targetDebuffVfx (apply + clear) no mesmo VW', async () => {
    const clock = makeFakeClock(300_000);
    let liveBalance = {
        debuffs: {
            ...JSON.parse(JSON.stringify(balanceDefault.debuffs)),
        },
    };

    const caster = makePlayer({ id: 1, charId: 101, name: 'Caster', vw: 0, x: 0, y: 0, z: 0, yaw: 0, hp: 250, maxHp: 250 });
    const target = makePlayer({ id: 2, charId: 102, name: 'Target', vw: 0, x: 400, y: 0, z: 0, yaw: 180, hp: 250, maxHp: 250 });
    const obsNear = makePlayer({ id: 3, charId: 103, name: 'ObsNear', vw: 0, x: 1800, y: 0, z: 0, hp: 250, maxHp: 250 });
    const obsFar = makePlayer({ id: 4, charId: 104, name: 'ObsFar', vw: 0, x: 6000, y: 0, z: 0, hp: 250, maxHp: 250 });
    const obsOtherVw = makePlayer({ id: 5, charId: 105, name: 'ObsOtherVw', vw: 7, x: 450, y: 0, z: 0, hp: 250, maxHp: 250 });

    const targetEntry = { silencedUntil: 0 };
    const entries = new Map([[102, targetEntry]]);

    const effects = createSpellEffects({
        getCharId: (p) => p.characterId,
        getEntryForPlayer: (p) => entries.get(p.characterId) || null,
        readHealth: (p) => ({ hp: p.getCurrentHp(), maxHp: p.maxHealth }),
        getAllPlayers: () => [caster, target, obsNear, obsFar, obsOtherVw],
        getBalanceConfig: () => liveBalance,
        canApplyDamage: () => ({ allowed: true, damageMultiplier: 1 }),
        nowFn: clock.now,
        setTimeoutFn: clock.setTimeoutFn,
        clearTimeoutFn: clock.clearTimeoutFn,
        setIntervalFn: clock.setIntervalFn,
        clearIntervalFn: clock.clearIntervalFn,
    });

    // 1) Imperius com default balance: label "Mente Controlada", 9000ms, DoT 12/1500ms, VFX broadcast no mesmo VW <= 4500cm
    const impRes = await effects.applyEffect(
        caster,
        { id: 'Imperius', name: 'Imperio', effectType: 'control_curse', damage: 0, rangeMeters: 24 },
        { isNativeTrigger: true },
    );
    assert.equal(impRes.debuffState[0].label, 'Mente Controlada');
    assert.equal(impRes.debuffState[0].durationMs, 9000);

    const applyForTarget = target._emitted.find((e) => e.ev === 'viccs:spells:targetDebuffVfx' && e.payload.action === 'apply');
    const applyForObsNear = obsNear._emitted.find((e) => e.ev === 'viccs:spells:targetDebuffVfx' && e.payload.action === 'apply');
    const applyForObsFar = obsFar._emitted.find((e) => e.ev === 'viccs:spells:targetDebuffVfx');
    const applyForOtherVw = obsOtherVw._emitted.find((e) => e.ev === 'viccs:spells:targetDebuffVfx');

    assert.ok(applyForTarget, 'alvo deve receber targetDebuffVfx apply');
    assert.ok(applyForObsNear, 'observador proximo no mesmo VW deve receber targetDebuffVfx apply');
    assert.equal(applyForObsNear.payload.label, 'Mente Controlada');
    assert.equal(applyForObsNear.payload.vfxPreset, 'violet_mind');
    assert.equal(applyForObsNear.payload.targetId, 2);
    assert.equal(applyForObsFar, undefined, 'observador acima de 4500cm NAO deve receber targetDebuffVfx');
    assert.equal(applyForOtherVw, undefined, 'observador em outro VW NAO deve receber targetDebuffVfx');

    // Avanca 3100ms -> 2 ticks de 12 = 24 de dano
    clock.advance(3100);
    assert.equal(target.getCurrentHp(), 226, 'Imperius deve aplicar ticks de 12 HP a cada 1500ms');

    // Avanca ate expirar (total > 9000ms) -> broadcast clear
    clock.advance(6500);
    const clearForObsNear = obsNear._emitted.find((e) => e.ev === 'viccs:spells:targetDebuffVfx' && e.payload.action === 'clear' && e.payload.debuffId === 'control_curse');
    const clearForTarget = target._emitted.find((e) => e.ev === 'viccs:spells:targetDebuffVfx' && e.payload.action === 'clear' && e.payload.debuffId === 'control_curse');
    assert.ok(clearForTarget, 'alvo deve receber clear ao expirar debuff');
    assert.ok(clearForObsNear, 'observador deve receber clear ao expirar debuff');

    // 2) Override dinamico ao vivo (hot-reload): control_curse com ragdoll=true, silenceCast=true, durationMs=4000, damagePerTick=20, tickIntervalMs=1000
    target.setHealth(250);
    target._ragdollCalls.length = 0;
    obsNear._emitted.length = 0;
    targetEntry.silencedUntil = 0;
    liveBalance = {
        debuffs: {
            ...liveBalance.debuffs,
            control_curse: {
                ...liveBalance.debuffs.control_curse,
                label: 'Dominado (Teste)',
                durationMs: 4000,
                damagePerTick: 20,
                tickIntervalMs: 1000,
                ragdoll: true,
                silenceCast: true,
                vfxPreset: 'crimson_curse',
            },
        },
    };
    effects.setBalanceConfig(liveBalance);

    const impOverrideRes = await effects.applyEffect(
        caster,
        { id: 'Imperius', name: 'Imperio', effectType: 'control_curse', damage: 0, rangeMeters: 24 },
        { isNativeTrigger: true },
    );
    assert.equal(impOverrideRes.debuffState[0].label, 'Dominado (Teste)');
    assert.equal(impOverrideRes.debuffState[0].durationMs, 4000);
    assert.equal(target._ragdollCalls.at(-1), true, 'override ragdoll=true deve ativar ragdoll');
    assert.ok(targetEntry.silencedUntil >= clock.now() + 4000, 'override silenceCast=true deve silenciar alvo');
    assert.equal(
        obsNear._emitted.find((e) => e.ev === 'viccs:spells:targetDebuffVfx')?.payload?.vfxPreset,
        'crimson_curse',
    );
    clock.advance(2100);
    assert.equal(target.getCurrentHp(), 210, 'override damagePerTick=20/1000ms deve causar 40 HP em 2.1s');

    // clearAllDebuffs dispara clear para observadores e reseta ragdoll/silence
    obsNear._emitted.length = 0;
    effects.clearAllDebuffs(target);
    assert.equal(target._ragdollCalls.at(-1), false);
    assert.equal(targetEntry.silencedUntil, 0);
    assert.ok(
        obsNear._emitted.some((e) => e.ev === 'viccs:spells:targetDebuffVfx' && e.payload.action === 'clear' && e.payload.debuffId === 'control_curse'),
    );

    // 3) Override enabled=false impede aplicacao do debuff
    obsNear._emitted.length = 0;
    liveBalance.debuffs.control_curse.enabled = false;
    const disabledRes = await effects.applyEffect(
        caster,
        { id: 'Imperius', name: 'Imperio', effectType: 'control_curse', damage: 0, rangeMeters: 24 },
        { isNativeTrigger: true },
    );
    assert.equal(disabledRes.debuffState.length, 0);
    assert.equal(obsNear._emitted.length, 0);

    effects.dispose();
});

test('14n-C: debuffs/app.js aplica viccs:spells:debuffLayout (leftPct, topPct, scale, opacity, hidden)', () => {
    const appSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-spells/ui/debuffs/app.js'), 'utf8');
    const listeners = new Map();

    function makeEl() {
        const classes = new Set();
        return {
            className: '',
            innerHTML: '',
            textContent: '',
            style: {},
            classList: {
                add: (...names) => names.forEach((n) => classes.add(n)),
                remove: (...names) => names.forEach((n) => classes.delete(n)),
                toggle: (n, force) => {
                    if (force === undefined) classes.has(n) ? classes.delete(n) : classes.add(n);
                    else if (force) classes.add(n);
                    else classes.delete(n);
                },
                contains: (n) => classes.has(n),
            },
            appendChild: () => {},
        };
    }

    const elements = {
        debuffVignette: makeEl(),
        debuffStrip: makeEl(),
        spellNotice: makeEl(),
        spellNoticeText: makeEl(),
    };

    const sandbox = {
        document: {
            getElementById: (id) => elements[id] || makeEl(),
            createElement: () => makeEl(),
        },
        window: {
            addEventListener: (ev, fn) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev).push(fn);
            },
        },
        Date, Math, Number, String, Boolean, JSON, Array, Object,
        setInterval, clearInterval, setTimeout, clearTimeout,
    };

    vm.runInNewContext(appSrc, sandbox, { filename: 'viccs-spells/ui/debuffs/app.js' });

    const handlers = listeners.get('viccs:spells:debuffLayout') || [];
    assert.ok(handlers.length >= 1, 'app.js deve registrar listener para viccs:spells:debuffLayout');

    for (const fn of handlers) {
        fn({
            detail: {
                leftPct: 12.5,
                topPct: 34,
                scale: 1.25,
                opacity: 0.8,
                hidden: true,
            },
        });
    }

    assert.equal(elements.debuffStrip.style.left, '12.5%');
    assert.equal(elements.debuffStrip.style.right, 'auto');
    assert.equal(elements.debuffStrip.style.top, '34%');
    assert.equal(elements.debuffStrip.style.transform, 'scale(1.25)');
    assert.equal(elements.debuffStrip.style.opacity, '0.8');
    assert.equal(elements.debuffStrip.classList.contains('layout-hidden'), true);
    assert.equal(elements.debuffStrip.classList.contains('layout-positioned'), true);

    for (const fn of handlers) {
        fn({ detail: { hidden: false, leftPct: 120, opacity: -1, scale: 5 } });
    }
    assert.equal(elements.debuffStrip.classList.contains('layout-hidden'), false);
    assert.equal(elements.debuffStrip.style.left, '100%');
    assert.equal(elements.debuffStrip.style.opacity, '0');
    assert.equal(elements.debuffStrip.style.transform, 'scale(2.5)');
});

test('14n-D: client/main.js reproduz VFX periodico em alvo remoto e encaminha viccs:ui:debuffLayout para debuffView', () => {
    const clientSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-spells/client/main.js'), 'utf8');
    const clock = makeFakeClock(400_000);
    const events = new Map();
    const webHandlers = new Map();
    const webEmitted = [];
    const fxSpawns = [];

    const sandbox = {
        module: { exports: {} },
        exports: {},
        globalThis: {},
        Date: class FakeDate extends Date { static now() { return clock.now(); } },
        Math, Number, String, Boolean, JSON, Array, Object, Map, Set,
        console,
        setTimeout: clock.setTimeoutFn,
        clearTimeout: clock.clearTimeoutFn,
        setInterval: clock.setIntervalFn,
        clearInterval: clock.clearIntervalFn,
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) },
                        input: { controls: { held: () => false }, shortcuts: { register: () => () => {} } },
                    };
                }
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: {
            createView: (url) => (url.includes('debuffs') ? 2 : 1),
            on: (viewId, ev, fn) => webHandlers.set(`${viewId}:${ev}`, fn),
            emit: (viewId, ev, payload) => webEmitted.push({ viewId, ev, payload }),
            showView: () => {},
            hideView: () => {},
            focusView: () => {},
            destroyView: () => {},
        },
        PlayerManager: {
            getById: (id) => (Number(id) === 9 ? { id: 9, position: { x: 1000, y: 2000, z: 300 } } : null),
        },
        Fx: {
            spawn: (assetPath, opts) => {
                fxSpawns.push({ assetPath, opts });
                return 1;
            },
        },
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'viccs-spells/client/main.js' });

    // Marca debuffView como pronto
    webHandlers.get('2:viccs:spells:debuffs:ready')?.();

    // Encaminhamento de layout da HUD
    const layoutPayload = { leftPct: 20, topPct: 15, scale: 1.1, opacity: 0.9, hidden: false };
    events.get('viccs:ui:debuffLayout')(JSON.stringify(layoutPayload));
    assert.deepEqual(
        webEmitted.find((e) => e.viewId === 2 && e.ev === 'viccs:spells:debuffLayout')?.payload,
        layoutPayload,
    );

    // VFX periodico em alvo remoto
    events.get('viccs:spells:targetDebuffVfx')(JSON.stringify({
        action: 'apply',
        targetId: 9,
        targetName: 'Alvo',
        debuffId: 'control_curse',
        spellId: 'Imperius',
        label: 'Mente Controlada',
        theme: 'violet-gold',
        vfxPreset: 'violet_mind',
        vfxColor: '#9B5DE5',
        durationMs: 2000,
        expiresAt: clock.now() + 2000,
    }));
    assert.equal(clock.activeIntervals(), 1, 'timer periodico deve iniciar ao aplicar VFX');

    clock.advance(1000);
    assert.ok(fxSpawns.length >= 2, 'Fx.spawn deve disparar periodicamente na posicao do alvo remoto');
    assert.ok(fxSpawns[0].opts.z > 300, 'VFX deve aparecer acima/em volta do alvo');

    events.get('viccs:spells:targetDebuffVfx')(JSON.stringify({
        action: 'clear',
        targetId: 9,
        debuffId: 'control_curse',
    }));
    assert.equal(clock.activeIntervals(), 0, 'timer periodico deve parar ao limpar ultimo VFX');
});
