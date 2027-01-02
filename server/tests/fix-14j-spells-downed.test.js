'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { createDownedService } = require('../resources/viccs-core/server/downedService');
const spellsService = require('../resources/viccs-spells/server/service');
const { createLoadoutService, NON_EQUIPPABLE_SLOT_SPELLS } = require('../resources/viccs-spells/server/loadout-service');
const {
    createSpellEffects,
    computeSpellDamage,
    applyShieldIfNeeded,
    isNativeServerEffectSpell,
} = require('../resources/viccs-spells/server/spell-effects');
const defaultCfg = require('../resources/viccs-spells/config/default.json');
const balanceDefault = require('../resources/viccs-spells/config/balance.default.json');
const balanceLive = require('../data/viccs-spells-balance.json');

const flush = (ms = 20) => new Promise((r) => setTimeout(r, ms));

function createEventBus() {
    const map = new Map();
    return {
        on(ev, fn) {
            if (!map.has(ev)) map.set(ev, new Set());
            map.get(ev).add(fn);
        },
        off(ev, fn) {
            map.get(ev)?.delete(fn);
        },
        emit(ev, ...args) {
            for (const fn of map.get(ev) || []) fn(...args);
        },
        listenerCount(ev) {
            return map.get(ev)?.size || 0;
        },
    };
}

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

function makePlayer({ id, charId = id, name = `P${id}`, x = 0, y = 0, z = 0, yaw = 0, hp = 200, maxHp = 200 }) {
    const ragdollCalls = [];
    const crouchCalls = [];
    const scaleCalls = [];
    const teleportCalls = [];
    const setHealthCalls = [];
    const emitted = [];
    let currentHp = hp;
    return {
        id,
        characterId: charId,
        nickname: name,
        connected: true,
        virtualWorld: 0,
        position: { x, y, z },
        rotation: { yaw },
        maxHealth: maxHp,
        getCurrentHp: () => currentHp,
        location: () => ({ x, y, z, yaw, areaId: 'Overland', virtualWorld: 0 }),
        setRagdoll: (v) => ragdollCalls.push(Boolean(v)),
        setCrouching: (v) => crouchCalls.push(Boolean(v)),
        setScale: (v) => scaleCalls.push(Number(v)),
        teleport: async (tx, ty, tz, opts) => {
            teleportCalls.push({ x: tx, y: ty, z: tz, opts });
        },
        setHealth: (v) => {
            currentHp = v;
            setHealthCalls.push(v);
        },
        emit: (ev, raw) => emitted.push({ ev, payload: JSON.parse(raw) }),
        endKneel: () => {},
        revive: () => {},
        setHealthRecovery: () => {},
        _ragdollCalls: ragdollCalls,
        _crouchCalls: crouchCalls,
        _scaleCalls: scaleCalls,
        _teleportCalls: teleportCalls,
        _setHealthCalls: setHealthCalls,
        _emitted: emitted,
    };
}

test('14j-A: downedService ativa ragdoll true/false, fallback crouch em playerDied e escuta playerDownedEnded', async () => {
    const events = createEventBus();
    const svc = createDownedService({
        events,
        getCharacterId: (p) => p.characterId,
    });
    const dispose = svc.registerEvents();

    assert.ok(events.listenerCount('playerDownedEnded') === 1, 'deve registrar playerDownedEnded');
    assert.ok(events.listenerCount('playerDownedEnd') === 1, 'deve manter alias playerDownedEnd');

    const p1 = makePlayer({ id: 1, charId: 101 });
    await svc.enterDowned(p1, { reason: 'combat' });
    assert.equal(p1._ragdollCalls.at(-1), true, 'enterDowned deve ativar setRagdoll(true)');

    events.emit('playerDownedEnded', p1);
    await flush(10);
    assert.equal(p1._ragdollCalls.at(-1), false, 'playerDownedEnded deve desativar setRagdoll(false)');
    assert.equal(p1._crouchCalls.at(-1), false, 'playerDownedEnded deve desativar setCrouching(false)');
    assert.equal(svc.isDowned(p1), false);

    // Fallback crouch quando setRagdoll falha/inexistente em playerDied
    const p2 = makePlayer({ id: 2, charId: 102 });
    p2.setRagdoll = () => { throw new Error('mounted'); };
    events.emit('playerDied', p2, { reason: 'fall' });
    await flush(10);
    assert.equal(p2._crouchCalls.at(-1), true, 'playerDied sem ragdoll deve chamar setCrouching(true)');

    await svc.reviveByHelper(p2, p1, 'episkey');
    assert.equal(p2._crouchCalls.at(-1), false, 'revive deve levantar personagem (setCrouching(false))');

    dispose();
    assert.equal(events.listenerCount('playerDownedEnded'), 0, 'dispose deve limpar playerDownedEnded');
    assert.equal(events.listenerCount('playerDownedEnd'), 0, 'dispose deve limpar playerDownedEnd');
});

test('14j-B: Expulso/Protego/Stupefy/Revelio sao barrados dos slots 1-4, sanitizados no load e expoem metadados', async () => {
    const blocked = ['Expulso', 'Protego', 'Stupefy', 'Revelio'];
    assert.deepEqual([...NON_EQUIPPABLE_SLOT_SPELLS].sort(), [...blocked].sort());

    for (const sp of blocked) {
        const res = spellsService.assignSpellSlot({
            slots: [null, null, null, null],
            learned: ['Lumos', ...blocked],
            slotIndex: 0,
            spellId: sp,
            catalog: defaultCfg.catalog,
        });
        assert.equal(res.ok, false, `${sp} deve ser rejeitado`);
        assert.equal(res.code, 'spell_not_equippable_in_slot');
    }

    const sanitized = spellsService.normalizeSlotsRow(
        { slot_1: 'Expulso', slot_2: 'Protego', slot_3: 'Stupefy', slot_4: 'Revelio' },
        ['Lumos', ...blocked],
        defaultCfg.starter,
        4,
        defaultCfg.catalog,
    );
    assert.deepEqual(sanitized, [null, null, null, null]);

    const payload = spellsService.buildSpellsPayload({
        learned: ['Lumos', 'Expulso', 'Protego', 'Stupefy', 'Revelio'],
        slots: ['Lumos', 'Protego', 'Stupefy', 'Revelio'],
        catalog: defaultCfg.catalog,
        balanceConfig: balanceLive,
    });
    assert.equal(payload.slots[1].empty, true);
    assert.equal(payload.slots[2].empty, true);
    assert.equal(payload.slots[3].empty, true);
    const byId = Object.fromEntries(payload.learned.map((s) => [s.id, s]));
    assert.equal(byId.Lumos.equippable, true);
    assert.equal(byId.Revelio.equippable, false);
    assert.equal(byId.Revelio.nativeShortcut, 'R');
    assert.equal(byId.Protego.equippable, false);
    assert.equal(byId.Protego.nativeShortcut, 'Q');
    assert.equal(byId.Stupefy.equippable, false);
    assert.equal(byId.Stupefy.nativeShortcut, 'LMB');
    assert.equal(byId.Expulso.equippable, false);
    assert.equal(byId.Expulso.nativeShortcut, 'Fixo');

    const loadoutSvc = createLoadoutService({
        database: {
            getLoadouts: async () => [{ loadout_index: 0, slot_1: 'Expulso', slot_2: 'Lumos', slot_3: 'Protego', slot_4: 'Revelio' }],
            getActiveLoadoutIndex: async () => 0,
            saveLoadout: async () => {},
        },
    });
    const loaded = await loadoutSvc.getLoadouts(55);
    assert.deepEqual(loaded.activeSlots, [null, 'Lumos', null, null]);
    const rejectSet = await loadoutSvc.setLoadoutSlot(55, 0, 2, 'Stupefy', { learned: ['Lumos', 'Stupefy'] });
    assert.equal(rejectSet.ok, false);
    assert.equal(rejectSet.code, 'spell_not_equippable_in_slot');

    // Balanceamentos solicitados
    for (const cfg of [balanceLive, balanceDefault]) {
        assert.equal(cfg.spells.Stupefy.cooldownSeconds, 2.5);
        assert.equal(cfg.spells.AvadaKedavra.damage, 9999);
        assert.equal(cfg.spells.Crucio.damage, 75);
        assert.equal(cfg.spells.Imperius.damage, 45);
        assert.equal(cfg.spells.Expulso.damage, 40);
        assert.equal(cfg.spells.ExpectoPatronum.healAmount, 25);
        assert.equal(cfg.spells.Episkey.healAmount, 35);
        assert.equal(cfg.spells.Incarcerous.damage, 18);
        assert.equal(cfg.spells.FiendFyre.damage, 65);
        assert.equal(cfg.spells.Oppugno.damage, 38);
        assert.equal(cfg.spells.Petrificus.damage, 24);
        assert.equal(cfg.spells.Transformation.damage, 22);
        assert.equal(cfg.spells.Descendo.damage, 30);
        assert.equal(cfg.spells.Aguamenti.damage, 20);
        assert.equal(cfg.spells.Confundo.damage, 14);
        assert.equal(cfg.spells.Depulso.damage, 22);
    }
});

test('14j-C: zero pvp², zero double shield, efeitos reais dos feiticos e debuffState', async () => {
    // Bug A: pvpDamageMultiplier aplicado uma unica vez; overrideDamage nunca remultiplicado
    assert.equal(computeSpellDamage({ gate: { allowed: true, damageMultiplier: 0.5 }, meta: { damage: 40, pvpDamageMultiplier: 0.5 } }), 20);
    assert.equal(computeSpellDamage({ gate: { allowed: true, damageMultiplier: 0.5, overrideDamage: 18 }, meta: { damage: 40, pvpDamageMultiplier: 0.5 } }), 18);

    // Bug B: double shield skip
    let absorbCalls = 0;
    const fakeNeeds = {
        absorbDamage: (_t, dmg) => {
            absorbCalls++;
            return { absorbed: 10, remaining: Math.max(0, dmg - 10) };
        },
        addShield: () => {},
    };
    assert.deepEqual(
        applyShieldIfNeeded({ target: {}, rawDmg: 40, gate: { shieldAlreadyAbsorbed: true }, needsApi: fakeNeeds }),
        { dmg: 40, shieldAbsorbed: 0 },
    );
    assert.deepEqual(
        applyShieldIfNeeded({ target: {}, rawDmg: 40, gate: { overrideDamage: 40 }, needsApi: fakeNeeds }),
        { dmg: 40, shieldAbsorbed: 0 },
    );
    assert.equal(absorbCalls, 0);
    assert.deepEqual(
        applyShieldIfNeeded({ target: {}, rawDmg: 40, gate: {}, needsApi: fakeNeeds }),
        { dmg: 30, shieldAbsorbed: 10 },
    );
    assert.equal(absorbCalls, 1);

    // Lista nativa com efeitos server-side
    for (const s of ['AvadaKedavra', 'Crucio', 'Imperius', 'Descendo', 'Depulso', 'ArrestoMomentum', 'Transformation']) {
        assert.equal(isNativeServerEffectSpell(s), true);
    }

    const clock = makeFakeClock(200_000);
    const caster = makePlayer({ id: 1, charId: 1001, name: 'Caster', x: 0, y: 0, z: 0, yaw: 0, hp: 120, maxHp: 200 });
    const target = makePlayer({ id: 2, charId: 1002, name: 'Target', x: 400, y: 0, z: 0, yaw: 180, hp: 200, maxHp: 200 });
    const target2 = makePlayer({ id: 3, charId: 1003, name: 'Target2', x: 900, y: 100, z: 0, yaw: 180, hp: 200, maxHp: 200 });
    const entryMap = new Map([[1002, { silencedUntil: 0 }]]);
    const downedEntered = [];
    const defeatCalls = [];
    const shields = [];

    const effects = createSpellEffects({
        getCharId: (p) => p.characterId,
        getEntryForPlayer: (p) => entryMap.get(p.characterId) || null,
        readHealth: (p) => ({ hp: p.getCurrentHp(), maxHp: p.maxHealth }),
        getAllPlayers: () => [caster, target, target2],
        getPvpApi: () => ({ defeat: (v, a) => defeatCalls.push({ v: v.id, a: a.id }) }),
        getDownedService: () => ({ enterDowned: async (t, opts) => downedEntered.push({ id: t.id, opts }) }),
        getNeedsApi: () => ({
            addShield: (p, amt) => shields.push({ id: p.id, amt }),
        }),
        canApplyDamage: ({ spellMeta }) => ({
            allowed: true,
            damageMultiplier: spellMeta.pvpDamageMultiplier !== undefined ? Number(spellMeta.pvpDamageMultiplier) : 1,
        }),
        nowFn: clock.now,
        setTimeoutFn: clock.setTimeoutFn,
        clearTimeoutFn: clock.clearTimeoutFn,
        setIntervalFn: clock.setIntervalFn,
        clearIntervalFn: clock.clearIntervalFn,
    });

    // Crucio (14n): 75 burst + DoT 28 a cada 1250ms (2 ticks em 3.1s = 56 -> HP 69)
    const crucioRes = await effects.applyEffect(caster, { id: 'Crucio', name: 'Crucio', effectType: 'torture_curse', damage: 75, pvpDamageMultiplier: 1, rangeMeters: 26 }, { isNativeTrigger: true });
    assert.equal(crucioRes.appliedDamage, 75);
    assert.equal(target.getCurrentHp(), 125);
    assert.equal(crucioRes.debuffState[0].label, 'Dor Atroz');
    clock.advance(3100);
    assert.equal(target.getCurrentHp(), 69, 'Crucio (14n) deve aplicar 75 burst + 2x28 DoT em 3.1s');

    // ExpectoPatronum: cura propria (25) + escudo (30) SEM alvo
    caster.setHealth(100);
    const farCaster = makePlayer({ id: 9, charId: 1009, x: 50000, y: 50000, z: 0, hp: 100, maxHp: 200 });
    const patronusRes = await effects.applyEffect(farCaster, { id: 'ExpectoPatronum', name: 'Expecto Patronum', effectType: 'patronus_ward', healAmount: 25, rangeMeters: 16 });
    assert.equal(patronusRes.selfHeal, 25);
    assert.equal(farCaster.getCurrentHp(), 125);
    assert.equal(patronusRes.shieldAmount, 30);
    assert.deepEqual(shields.at(-1), { id: 9, amt: 30 });

    // Silencio grava silencedUntil
    await effects.applyEffect(caster, { id: 'Silencio', name: 'Silencio', effectType: 'silence', rangeMeters: 20 });
    assert.ok(entryMap.get(1002).silencedUntil > clock.now(), 'Silencio deve gravar silencedUntil no servidor');

    // Depulso knockback +420cm com snapToGround: true
    const depRes = await effects.applyEffect(caster, { id: 'Depulso', name: 'Depulso', effectType: 'push_force', damage: 22, pvpDamageMultiplier: 0.9, rangeMeters: 20 }, { isNativeTrigger: true });
    assert.ok(depRes.knockback);
    assert.equal(target._teleportCalls.at(-1).x, 820);
    assert.equal(target._teleportCalls.at(-1).opts.snapToGround, true);

    // Debuffs de Obliviate / Imperius / Confundo
    const obRes = await effects.applyEffect(caster, { id: 'Obliviate', name: 'Obliviate', effectType: 'memory_wipe', rangeMeters: 14 });
    assert.ok(obRes.debuffState.some((d) => d.id === 'memory_wipe' && d.label === 'Memória Apagada'));
    const impRes = await effects.applyEffect(caster, { id: 'Imperius', name: 'Imperio', effectType: 'control_curse', damage: 45, pvpDamageMultiplier: 1, rangeMeters: 24 }, { isNativeTrigger: true });
    assert.ok(impRes.debuffState.some((d) => d.id === 'control_curse' && d.label === 'Mente Controlada'));
    const confRes = await effects.applyEffect(caster, { id: 'Confundo', name: 'Confundo', effectType: 'confuse', damage: 14, pvpDamageMultiplier: 0.85, rangeMeters: 20 });
    assert.ok(confRes.debuffState.some((d) => d.id === 'confuse' && d.label === 'Confuso'));

    // FiendFyre AoE atingindo 2 jogadores + Aguamenti limpando cursed_flame
    target.setHealth(200);
    target2.setHealth(200);
    const ffRes = await effects.applyEffect(caster, { id: 'FiendFyre', name: 'Fogomaldito', effectType: 'cursed_flame', damage: 65, pvpDamageMultiplier: 1, rangeMeters: 22 });
    assert.equal(ffRes.aoeCount, 2, 'FiendFyre deve atingir multiplos jogadores em 1200cm');
    await effects.applyEffect(caster, { id: 'Aguamenti', name: 'Aguamenti', effectType: 'water_jet', damage: 20, pvpDamageMultiplier: 0.85, rangeMeters: 18 });
    assert.equal(effects.getDebuffList(target).some((d) => d.id === 'cursed_flame'), false, 'Aguamenti deve apagar cursed_flame');

    // AvadaKedavra letal (floorHp = 0, enterDowned, ragdoll = true)
    target.setHealth(200);
    const akRes = await effects.applyEffect(caster, { id: 'AvadaKedavra', name: 'Avada Kedavra', effectType: 'unforgivable_curse', damage: 9999, pvpDamageMultiplier: 1, rangeMeters: 30 }, { isNativeTrigger: true });
    assert.equal(akRes.lethal, true);
    assert.equal(akRes.floorHp, 0);
    assert.equal(target.getCurrentHp(), 0);
    assert.equal(downedEntered.at(-1).id, 2);
    assert.equal(downedEntered.at(-1).opts.lethal, true);
    assert.equal(defeatCalls.at(-1).v, 2);
    assert.equal(target._ragdollCalls.at(-1), true);

    effects.dispose();
});

test('14j-D: server/main.js bloqueia native por cooldown/mana/silencio, emite nativeBlock e manaLock', async () => {
    const serverSrc = fs.readFileSync(path.join(__dirname, '../resources/viccs-spells/server/main.js'), 'utf8');
    const events = new Map();
    const emitted = [];
    const targetEmitted = [];
    const player = makePlayer({ id: 42, charId: 420, hp: 200, maxHp: 200 });
    const target = makePlayer({ id: 43, charId: 430, x: 350, y: 0, z: 0, hp: 200, maxHp: 200 });
    let mana = 100;
    let fakeNow = 500_000;
    class FakeDate extends Date {
        static now() { return fakeNow; }
    }

    const sandbox = {
        module: { exports: {} },
        exports: {},
        require: (id) => {
            if (id === '../config/default.json') return defaultCfg;
            if (id === '../config/balance.default.json') return balanceLive;
            if (id === './service') return spellsService;
            if (id === './database') {
                return {
                    createDatabase: () => ({
                        init: async () => {},
                        listLearned: async () => [{ spell_id: 'Lumos' }, { spell_id: 'Stupefy' }, { spell_id: 'Silencio' }, { spell_id: 'AvadaKedavra' }],
                        getSlots: async () => ({ slot_1: 'Lumos', slot_2: 'Silencio', slot_3: null, slot_4: null, slot_5: null }),
                        learnSpell: async () => {},
                        unlearnSpell: async () => {},
                        saveSlots: async () => {},
                        deleteCharacterSpells: async () => {},
                    }),
                };
            }
            if (id === './loadout-service') return require('../resources/viccs-spells/server/loadout-service');
            if (id === './pvp-gate') return require('../resources/viccs-spells/server/pvp-gate');
            if (id === './heal-revive') return require('../resources/viccs-spells/server/heal-revive');
            if (id === './accio-protego-repro') return require('../resources/viccs-spells/server/accio-protego-repro');
            if (id === './spell-effects') return require('../resources/viccs-spells/server/spell-effects');
            throw new Error(`Unexpected require: ${id}`);
        },
        Buffer, JSON, Promise, Math, Number, String, Boolean, Error, Date: FakeDate, Map, Set, Array, Object,
        console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
        PlayerManager: {
            getById: (id) => [player, target].find((p) => p.id === id) || null,
            getAll: () => [player, target],
        },
        Pvp: { getVitals: (id) => ({ hp: id === 42 ? player.getCurrentHp() : target.getCurrentHp(), max: 200 }) },
        Exports: { register: () => {} },
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') return { logger: { create: () => ({ info() {}, warn() {}, error() {}, debug() {} }) }, rateLimit: { create: () => ({ allow: () => true }) } };
                if (name === 'hmp-mysql') return {};
                if (name === 'hmp-core') return { characters: { active: (p) => (p.id === 42 ? { id: 420 } : { id: 430 }) } };
                if (name === 'hmp-spells') return { grants: { list: async () => [], grant: async () => true, revoke: async () => false }, loadouts: { setAssignments: async () => true } };
                if (name === 'viccs-core') {
                    return {
                        config: { load: (k, fb) => (k === 'viccs-spells-balance' ? balanceLive : fb) },
                        registry: { register: () => {} },
                        ecosystem: {
                            getApi: (mod) => mod === 'viccs-needs'
                                ? {
                                    needs: {
                                        consumeMana: async (_p, cost) => {
                                            if (mana < cost) return { ok: false, reason: 'Sem mana' };
                                            mana -= cost;
                                            return { ok: true, spent: cost, remaining: mana };
                                        },
                                        setManaRegenPaused: () => {},
                                    },
                                }
                                : null,
                        },
                    };
                }
                if (name === 'viccs-ui') return { notify: () => {} };
                return null;
            },
        },
        Events: {
            on: (ev, fn) => events.set(ev, fn),
            onClient: (ev, fn) => events.set(`client:${ev}`, fn),
            emit: () => {},
        },
    };
    const origEmit = player.emit;
    player.emit = (ev, raw) => {
        emitted.push({ ev, payload: JSON.parse(raw) });
        origEmit(ev, raw);
    };
    const origTargetEmit = target.emit;
    target.emit = (ev, raw) => {
        targetEmitted.push({ ev, payload: JSON.parse(raw) });
        origTargetEmit(ev, raw);
    };

    vm.runInNewContext(serverSrc, sandbox, { filename: 'viccs-spells/server/main.js' });
    await flush();
    await events.get('hmp:character:loaded')({ session: { player }, character: { id: 420 } });
    await events.get('hmp:character:loaded')({ session: { player: target }, character: { id: 430 } });
    await flush();

    // Avanca alem da janela suppressNativeUntil (700ms apos syncHmpSpellsState no login)
    fakeNow += 1000;

    // 1) Cast nativo Stupefy dispara e entra em cooldown (2.5s); apos 800ms -> nativeBlock (cooldown) + forceStop
    events.get('hmp:spells:cast')({ player, character: { id: 420 }, spell: 'Stupefy' });
    await flush(15);
    emitted.length = 0;
    fakeNow += 800;
    events.get('hmp:spells:cast')({ player, character: { id: 420 }, spell: 'Stupefy' });
    await flush(15);
    const cdBlock = emitted.find((e) => e.ev === 'viccs:spells:nativeBlock');
    assert.ok(cdBlock, 'cast nativo em cooldown deve emitir viccs:spells:nativeBlock');
    assert.equal(cdBlock.payload.reason, 'cooldown');
    assert.equal(cdBlock.payload.spellId, 'Stupefy');
    assert.ok(emitted.some((e) => e.ev === 'viccs:spells:forceStop' && e.payload.spellId === 'Stupefy'));

    // 2) manaDepleted -> manaLock true + bloqueio em slot e native
    events.get('viccs:needs:manaDepleted')({ player, characterId: 420 });
    await flush(10);
    assert.equal(emitted.filter((e) => e.ev === 'viccs:spells:manaLock').at(-1)?.payload?.locked, true);

    emitted.length = 0;
    events.get('client:viccs:spells:slot:cast')(player, JSON.stringify({ slotIndex: 1 }));
    await flush(15);
    assert.equal(emitted.some((e) => e.ev === 'viccs:spells:castFailed' && e.payload.code === 'insufficient_mana'), true);

    fakeNow += 3000;
    emitted.length = 0;
    events.get('hmp:spells:cast')({ player, character: { id: 420 }, spell: 'Stupefy' });
    await flush(15);
    assert.equal(emitted.some((e) => e.ev === 'viccs:spells:nativeBlock' && e.payload.reason === 'insufficient_mana'), true);

    events.get('viccs:needs:manaRecovered')({ player, characterId: 420 });
    await flush(10);
    assert.equal(emitted.filter((e) => e.ev === 'viccs:spells:manaLock').at(-1)?.payload?.locked, false);

    // 3) Silencio aplicado no alvo bloqueia casts slot E native do alvo
    events.get('client:viccs:spells:slot:cast')(player, JSON.stringify({ slotIndex: 1, aimYaw: 0, origin: { x: 0, y: 0, z: 0 } }));
    await flush(20);
    targetEmitted.length = 0;
    events.get('client:viccs:spells:slot:cast')(target, JSON.stringify({ slotIndex: 0 }));
    await flush(15);
    assert.equal(targetEmitted.some((e) => e.ev === 'viccs:spells:castFailed' && e.payload.code === 'silenced'), true);

    targetEmitted.length = 0;
    events.get('hmp:spells:cast')({ player: target, character: { id: 430 }, spell: 'Stupefy' });
    await flush(15);
    assert.equal(targetEmitted.some((e) => e.ev === 'viccs:spells:nativeBlock' && e.payload.reason === 'silenced'), true);

    // Confirma zero backdrop-filter nos CSS de viccs-spells
    const modalCss = fs.readFileSync(path.join(__dirname, '../resources/viccs-spells/ui/styles.css'), 'utf8');
    const debuffCss = fs.readFileSync(path.join(__dirname, '../resources/viccs-spells/ui/debuffs/styles.css'), 'utf8');
    assert.equal(/backdrop-filter/i.test(modalCss), false);
    assert.equal(/backdrop-filter/i.test(debuffCss), false);
});
