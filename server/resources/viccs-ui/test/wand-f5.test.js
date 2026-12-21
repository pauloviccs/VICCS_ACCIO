'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const uiServerSrc = fs.readFileSync(path.join(__dirname, '../server/main.js'), 'utf8');
const uiCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/default.json'), 'utf8'));
const spellsDefaultCfg = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../viccs-spells/config/default.json'), 'utf8'),
);
const spellsClientSrc = fs.readFileSync(
    path.resolve(__dirname, '../../viccs-spells/client/main.js'),
    'utf8',
);

function createFakeClock(startMs = 100000) {
    let nowMs = startMs;
    let nextId = 1;
    const timers = new Map();

    class FakeDate extends Date {
        static now() {
            return nowMs;
        }
    }

    const setTimeoutFake = (fn, ms = 0) => {
        const id = nextId++;
        timers.set(id, { fn, runAt: nowMs + Math.max(0, Number(ms) || 0) });
        return id;
    };

    const clearTimeoutFake = (id) => {
        timers.delete(id);
    };

    const advance = (ms) => {
        const target = nowMs + ms;
        while (true) {
            let earliestId = null;
            let earliest = null;
            for (const [id, entry] of timers.entries()) {
                if (entry.runAt <= target && (!earliest || entry.runAt < earliest.runAt)) {
                    earliest = entry;
                    earliestId = id;
                }
            }
            if (!earliest) break;
            nowMs = earliest.runAt;
            timers.delete(earliestId);
            earliest.fn();
        }
        nowMs = target;
    };

    return {
        FakeDate,
        setTimeout: setTimeoutFake,
        clearTimeout: clearTimeoutFake,
        advance,
        activeTimerCount: () => timers.size,
    };
}

function loadUiServerSandbox({ charsApi = null, coreApi = null, rateLimitAllow = () => true } = {}) {
    const clock = createFakeClock();
    const serverEvents = new Map();
    const clientEvents = new Map();
    const warnings = [];
    const infos = [];
    const debugs = [];

    const addHandler = (map, key, fn) => {
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(fn);
    };

    const sandbox = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Set,
        Map,
        JSON,
        Promise,
        Error,
        Date: clock.FakeDate,
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        setInterval: () => 1,
        clearInterval: () => {},
        require: (id) => require(id.startsWith('.') ? path.resolve(__dirname, '../server', id) : id),
        Imports: {
            get: (name) => {
                if (name === 'hmp-lib') {
                    return {
                        logger: {
                            create: () => ({
                                info: (m) => infos.push(String(m)),
                                warn: (m) => warnings.push(String(m)),
                                debug: (m) => debugs.push(String(m)),
                            }),
                        },
                        rateLimit: { create: () => ({ allow: rateLimitAllow }) },
                    };
                }
                if (name === 'hmp-ui') return {};
                return {
                    config: { load: () => uiCfg },
                    registry: { register: () => {}, setReady: () => {} },
                    ecosystem: {
                        getApi: (mod) => {
                            if (mod === 'viccs-characters') return charsApi;
                            if (mod === 'hmp-core') return coreApi;
                            return null;
                        },
                    },
                    safeImport: () => null,
                };
            },
        },
        Exports: { register: () => {} },
        Events: {
            on: (ev, fn) => addHandler(serverEvents, ev, fn),
            onClient: (ev, fn) => addHandler(clientEvents, ev, fn),
            emit: () => {},
        },
    };

    vm.runInNewContext(uiServerSrc, sandbox, { filename: 'viccs-ui/server/main.js' });

    return {
        clock,
        serverEvents,
        clientEvents,
        warnings,
        infos,
        debugs,
        emitClient: (ev, player, raw) => {
            for (const fn of clientEvents.get(ev) || []) fn(player, raw);
        },
        emitServer: (ev, payload) => {
            for (const fn of serverEvents.get(ev) || []) fn(payload);
        },
    };
}

test('invariant: viccs-ui/server/main.js bloqueia troca de aparência de varinha pós-Olivaras sem chamar setStyle/saveIngameModel', async () => {
    let setStyleCalls = 0;
    let saveIngameCalls = 0;
    const emitted = [];

    const env = loadUiServerSandbox({
        coreApi: { characters: { active: () => ({ id: 77 }) } },
        charsApi: {
            wands: {
                saveIngameModel: async () => {
                    saveIngameCalls++;
                    return true;
                },
            },
        },
    });

    const player = {
        id: 10,
        connected: true,
        wand: {
            isEquipped: () => true,
            setStyle: () => {
                setStyleCalls++;
            },
        },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    env.emitClient('viccs:ui:equipment:apply', player, JSON.stringify({
        kind: 'wand',
        style: 'Spiral_Grey',
    }));
    await new Promise((r) => setImmediate(r));

    assert.equal(setStyleCalls, 0, 'player.wand.setStyle jamais deve ser chamado pós-Olivaras');
    assert.equal(saveIngameCalls, 0, 'saveIngameModel jamais deve ser chamado pós-Olivaras');
    assert.equal(uiServerSrc.includes('player.wand.setStyle'), false, 'handler server-side não deve conter chamada a player.wand.setStyle');

    const res = emitted.find((e) => e.ev === 'viccs:ui:equipment:result');
    assert.ok(res, 'servidor deve responder ao cliente');
    assert.equal(res.data.ok, false);
    assert.equal(res.data.blocked, true);
    assert.equal(res.data.code, 'WAND_APPEARANCE_LOCKED');
    assert.match(res.data.reason, /Olivaras/i);
});

test('invariant: clientApplied=true evita segundo round-trip de equip/unequip no servidor', () => {
    let equipCalls = 0;
    let unequipCalls = 0;
    const emitted = [];
    const env = loadUiServerSandbox();

    const player = {
        id: 11,
        connected: true,
        wand: {
            isEquipped: () => true,
            equip: () => { equipCalls++; },
            unequip: () => { unequipCalls++; },
        },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({
        equipped: false,
        clientApplied: true,
    }));
    assert.equal(equipCalls, 0);
    assert.equal(unequipCalls, 0, 'não deve disparar unequip duplicado quando o client já aplicou');

    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({
        equipped: false,
        clientApplied: true,
        reverted: true,
    }));
    assert.equal(unequipCalls, 0);
    const last = emitted.at(-1);
    assert.equal(last.ev, 'viccs:ui:wand:toggle:result');
    assert.equal(last.data.ok, false);
    assert.equal(last.data.code, 'WAND_REVERTED');
    assert.equal(last.data.equipped, true);
    assert.ok(last.data.retryAfterMs > 0);
});

test('input buffering: rajada de toggles com round-trip em voo mantém single-flight e aplica apenas o desejo mais recente', () => {
    const callbacks = [];
    let equipped = true;
    const ops = [];
    const emitted = [];
    const env = loadUiServerSandbox();

    const player = {
        id: 12,
        connected: true,
        wand: {
            isEquipped: () => equipped,
            equip: (cb) => {
                ops.push('equip');
                callbacks.push({ op: 'equip', cb });
            },
            unequip: (cb) => {
                ops.push('unequip');
                callbacks.push({ op: 'unequip', cb });
            },
        },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: true }));
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));

    assert.deepEqual(ops, ['unequip'], 'apenas 1 round-trip deve ficar em voo');

    // Conclui o primeiro unequip com sucesso (estado agora é false = último desejo do buffer)
    equipped = false;
    callbacks.shift().cb(null);
    assert.deepEqual(ops, ['unequip'], 'não deve re-disparar unequip se estado atual já coincide com buffer');
    assert.equal(emitted.at(-1).data.ok, true);
    assert.equal(emitted.at(-1).data.equipped, false);

    // Nova rajada: equip -> unequip -> equip
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: true }));
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.deepEqual(ops, ['unequip', 'equip']);

    equipped = true;
    callbacks.shift().cb(null);
    assert.deepEqual(ops, ['unequip', 'equip', 'unequip'], 'buffer mais recente (false) deve ser drenado após settle');
    equipped = false;
    callbacks.shift().cb(null);
    assert.equal(emitted.at(-1).data.equipped, false);
    assert.equal(env.clock.activeTimerCount(), 0);
});

test('liveness: WAND_REVERTED não gera retry loop, ativa backoff, sincroniza HUD e volta a responder após cooldown', () => {
    const callbacks = [];
    let unequipCalls = 0;
    const emitted = [];
    const env = loadUiServerSandbox();

    const player = {
        id: 13,
        connected: true,
        wand: {
            isEquipped: () => true,
            equip: (cb) => callbacks.push(cb),
            unequip: (cb) => {
                unequipCalls++;
                callbacks.push(cb);
            },
        },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    // Enfileira outro desejo enquanto está em voo
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.equal(unequipCalls, 1);

    // Jogo reverte (Behaviour Tree em combate)
    callbacks.shift()('WAND_REVERTED');
    assert.equal(unequipCalls, 1, 'buffer pendente deve ser descartado em WAND_REVERTED (zero retry loop)');
    assert.equal(env.clock.activeTimerCount(), 0);

    const revEvt = emitted.at(-1);
    assert.equal(revEvt.ev, 'viccs:ui:wand:toggle:result');
    assert.equal(revEvt.data.ok, false);
    assert.equal(revEvt.data.code, 'WAND_REVERTED');
    assert.equal(revEvt.data.equipped, true);
    assert.equal(revEvt.data.retryAfterMs, 1800);

    // Durante o backoff, não reenvia request ao jogo
    env.clock.advance(500);
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.equal(unequipCalls, 1, 'backoff deve impedir spam contra a Behaviour Tree');

    // Após o backoff, permite tentar novamente
    env.clock.advance(1400);
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.equal(unequipCalls, 2);
});

test('liveness: safety timeout destrava single-flight e disconnect/unloading/resourceStop limpam timers', () => {
    let unequipCalls = 0;
    const emitted = [];
    const env = loadUiServerSandbox();

    const player = {
        id: 14,
        connected: true,
        wand: {
            isEquipped: () => true,
            equip: () => {},
            unequip: () => { unequipCalls++; }, // nunca chama callback
        },
        emit: (ev, raw) => emitted.push({ ev, data: JSON.parse(raw) }),
    };

    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.equal(unequipCalls, 1);
    assert.equal(env.clock.activeTimerCount(), 1);

    env.clock.advance(3600);
    assert.equal(env.clock.activeTimerCount(), 0);
    assert.equal(emitted.at(-1).data.code, 'WAND_TIMEOUT');

    // Depois do timeout, nova tentativa é aceita
    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.equal(unequipCalls, 2);
    assert.equal(env.clock.activeTimerCount(), 1);

    env.emitServer('hmp:character:unloading', { session: { player } });
    assert.equal(env.clock.activeTimerCount(), 0);

    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.equal(env.clock.activeTimerCount(), 1);
    env.emitServer('playerDisconnect', player);
    assert.equal(env.clock.activeTimerCount(), 0);

    env.emitClient('viccs:ui:wand:toggle', player, JSON.stringify({ equipped: false }));
    assert.equal(env.clock.activeTimerCount(), 1);
    env.emitServer('resourceStop', 'viccs-ui');
    assert.equal(env.clock.activeTimerCount(), 0);
});

test('AccioPage: catálogo viccs-spells usa ABL_WandCast válido e client faz fallback único se playAbility falhar', () => {
    const accio = spellsDefaultCfg.catalog.find((s) => s.id === 'Accio');
    assert.ok(accio, 'Accio deve existir no catálogo');
    assert.equal(accio.castAbility, '/Game/Pawn/Student/Abilities/Attacks/ABL_WandCast.ABL_WandCast');
    assert.equal(
        JSON.stringify(spellsDefaultCfg).includes('ABL_WandCast_Casual_AccioPage'),
        false,
        'viccs-spells/config/default.json não deve referenciar ABL_WandCast_Casual_AccioPage',
    );

    const clientEvents = new Map();
    const played = [];
    const sandbox = {
        console, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date,
        setTimeout: () => 1,
        clearTimeout: () => {},
        Imports: {
            get: () => ({
                logger: { create: () => ({ info: () => {}, warn: () => {}, debug: () => {} }) },
                input: {
                    shortcuts: { register: () => () => {} },
                    controls: { held: () => false, acquire: () => ({ release: () => {} }) },
                },
            }),
        },
        Events: {
            on: (ev, fn) => clientEvents.set(ev, fn),
            emit: () => {},
            emitServer: () => {},
        },
        Web: { createView: () => 1, on: () => {}, emit: () => {}, showView: () => {}, hideView: () => {}, focusView: () => {} },
        LocalPlayer: {
            getPosition: () => ({ x: 0, y: 0, z: 0 }),
            getRotation: () => ({ yaw: 0 }),
            playAbility: (ability, channel) => {
                played.push({ ability, channel });
                return ability.endsWith('/ABL_WandCast.ABL_WandCast');
            },
        },
        Fx: { spawn: () => {} },
    };

    vm.runInNewContext(spellsClientSrc, sandbox, { filename: 'viccs-spells/client/main.js' });
    clientEvents.get('viccs:spells:castApproved')(JSON.stringify({
        spellId: 'Accio',
        nativeCast: false,
        active: true,
        castAbility: '/Game/Pawn/Student/Abilities/Attacks/ABL_WandCast_Casual_AccioPage.ABL_WandCast_Casual_AccioPage',
        effectType: 'pull_force',
    }));

    assert.deepEqual(played, [
        { ability: '/Game/Pawn/Student/Abilities/Attacks/ABL_WandCast_Casual_AccioPage.ABL_WandCast_Casual_AccioPage', channel: 'PartialBody' },
        { ability: '/Game/Pawn/Student/Abilities/Attacks/ABL_WandCast.ABL_WandCast', channel: 'PartialBody' },
    ]);
});
